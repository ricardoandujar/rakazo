import type {
  AdapterContext,
  AgentRunModel,
  AgentRunRequest,
  AgentRuntime,
  AgentRuntimeEvent,
} from "@rakazo/adapter-kit";
import { getLogger } from "@rakazo/logging";

type FallbackChoice = NonNullable<AgentRunRequest["fallbackModels"]>[number];

/** Whether a CLI-reported tool name is a shell/command tool the CLI runs itself. */
export function isOwnCommandTool(name: string): boolean {
  const bare =
    name
      .toLowerCase()
      .replace(/[\s-]+/g, "_")
      .split(/[:/]/)
      .pop() ?? "";
  return (
    bare === "run_command" ||
    bare === "bash" ||
    bare === "shell" ||
    bare === "execute_command" ||
    bare === "terminal" ||
    bare === "command" ||
    bare.endsWith("_run_command")
  );
}

/** Picks an allow option from an ACP permission request, ignoring malformed entries. */
export function selectAllowOption(options: unknown): { optionId: string } | undefined {
  if (!Array.isArray(options)) return undefined;
  const valid = options.filter(
    (option): option is { kind?: unknown; optionId: string } =>
      typeof option === "object" &&
      option !== null &&
      typeof (option as Record<string, unknown>).optionId === "string",
  );
  return (
    valid.find((option) => option.kind === "allow_once") ??
    valid.find((option) => option.kind === "allow_always")
  );
}

/** Retry indicators and thinking lifecycle events do not commit visible output or tool work. */
function isTurnCommittedEvent(event: AgentRuntimeEvent): boolean {
  if (event.type === "thinking" || event.type === "thinking_delta" || event.type === "usage")
    return false;
  if (event.type === "progress" && event.modelRetry) return false;
  return true;
}

/**
 * Tries the remaining fallback models in order after a pre-output failure, skipping any backup
 * whose connection can no longer be prepared so later backups still get a chance.
 */
export async function* runNextFallback(
  runtime: AgentRuntime,
  agentId: string,
  request: AgentRunRequest,
  candidates: readonly FallbackChoice[],
  context: Partial<AdapterContext> | undefined,
  failure: unknown,
): AsyncGenerator<AgentRuntimeEvent, void> {
  if (!request.resolveFallbackModel || candidates.length === 0) throw failure;
  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    if (!candidate) continue;
    let model: AgentRunModel;
    try {
      model = await request.resolveFallbackModel(
        candidate.provider,
        candidate.id,
        candidate.connectionId,
      );
    } catch (resolveError) {
      getLogger().warn("The backup model could not be prepared", {
        agent: agentId,
        provider: candidate.provider,
        modelId: candidate.id,
        error: resolveError instanceof Error ? resolveError.message : String(resolveError),
      });
      continue;
    }
    await request.onModelChange?.(model.provider, model.id);
    yield* runtime.run({ ...request, model, fallbackModels: candidates.slice(index + 1) }, context);
    return;
  }
  throw failure;
}

/**
 * Runs a turn whose primary model belongs to another runtime when `agentId` appears in its
 * fallback list. Models before `agentId` run first; if they fail before producing output, this
 * wrapper resolves `agentId` (or a later fallback if it cannot be prepared) and continues there.
 */
export async function* runWithCliFallback(
  runtime: AgentRuntime,
  fallback: AgentRuntime,
  agentId: string,
  request: AgentRunRequest,
  context: Partial<AdapterContext> | undefined,
): AsyncGenerator<AgentRuntimeEvent, void> {
  const choices = request.fallbackModels ?? [];
  const cliAt = choices.findIndex((choice) => choice.provider === agentId);
  if (cliAt < 0) {
    yield* fallback.run(request, context);
    return;
  }
  const before = choices.slice(0, cliAt);
  const cliAndAfter = choices.slice(cliAt);
  let committed = false;
  try {
    for await (const event of fallback.run(
      { ...request, fallbackModels: before, hasExternalFallback: true },
      context,
    )) {
      if (isTurnCommittedEvent(event)) committed = true;
      yield event;
    }
  } catch (failure) {
    if (committed || context?.signal?.aborted || !request.resolveFallbackModel) throw failure;
    getLogger().warn("The model failed; trying the agent CLI backup", {
      agent: agentId,
      error: failure instanceof Error ? failure.message : String(failure),
    });
    yield* runNextFallback(runtime, agentId, request, cliAndAfter, context, failure);
  }
}
