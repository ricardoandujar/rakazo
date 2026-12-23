/**
 * The active local model name — which model the local server is actually serving
 * right now. Rakazo defines the interface; the app supplies the value either by
 * probing a configured source or by an external method pushing it in (for example
 * the router's switch hook). No router-specific code lives here, so the router
 * stays external to Rakazo.
 */

/** Last name pushed in by an external method (push mode). */
let pushedName: string | undefined;

/** Last name read from a probe (probe mode). */
let probedName: string | undefined;

/** When the probe last ran, so reads do not re-fetch on every call. */
let probedAt = 0;

/** The pin the probe source reports (`active`): the catalog-facing model id. */
let probedPin: string | undefined;

/** Context window the probe source reports for the model it is serving now. */
let probedContextWindow: number | undefined;

/** Max output tokens the probe source reports for the model it is serving now. */
let probedMaxTokens: number | undefined;

/** A positive safe integer, or undefined for anything else. */
function positiveSafeInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
}

/**
 * Records a name pushed in by an external method. An empty or missing name clears it.
 */
export function setActiveLocalModel(name: string | undefined): void {
  const trimmed = typeof name === "string" ? name.trim() : "";
  pushedName = trimmed || undefined;
}

/** The name pushed in by an external method, if any. */
export function getPushedLocalModel(): string | undefined {
  return pushedName;
}

/**
 * The current active local model name. A pushed value wins over a probed one; when
 * neither is set the caller falls back to its static config.
 */
export function getActiveLocalModel(): string | undefined {
  return pushedName ?? probedName;
}

/**
 * Probe mode: fetch the configured source and record the name it reports. The source
 * answers with JSON carrying a `modelName`, `active`, `model`, or `name` field, or with the bare
 * name as text. Returns the name, or the previous value on any failure (the caller
 * keeps its static fallback).
 */
export async function probeActiveLocalModel(
  url: string,
  fetchFn: typeof fetch = fetch,
  maxAgeMs = 15000,
): Promise<string | undefined> {
  const now = Date.now();
  if (probedName && now - probedAt < maxAgeMs) return probedName;
  try {
    const response = await fetchFn(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) return probedName;
    const text = (await response.text()).trim();
    let name = text;
    if (text.startsWith("{")) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        const candidate = parsed.modelName ?? parsed.model ?? parsed.name ?? parsed.active;
        name = typeof candidate === "string" ? candidate.trim() : "";
        const pinCandidate = typeof parsed.active === "string" ? parsed.active.trim() : "";
        if (pinCandidate) probedPin = pinCandidate;
        // A fresh JSON response replaces the limits; omitted or invalid values clear them
        // so switching to an endpoint without limits falls back to the static config.
        probedContextWindow = positiveSafeInteger(parsed.contextWindow);
        probedMaxTokens = positiveSafeInteger(parsed.maxTokens);
      } catch {
        name = "";
      }
    }
    probedAt = now;
    if (name) probedName = name;
    return probedName;
  } catch {
    return probedName;
  }
}

/**
 * The context window and max output tokens the probe source last reported for the
 * active local model. Either is undefined when the source did not report it.
 */
export function getActiveLocalModelLimits(): { contextWindow?: number; maxTokens?: number } {
  return {
    ...(probedContextWindow !== undefined ? { contextWindow: probedContextWindow } : {}),
    ...(probedMaxTokens !== undefined ? { maxTokens: probedMaxTokens } : {}),
  };
}

/** The pin the probe source reports (`active`), used to match catalog entries. */
export function getActiveLocalModelPin(): string | undefined {
  return probedPin;
}

/**
 * Whether modelId is the local model the server is serving right now. Matches the
 * probe's pin (`active` — the catalog-facing id) first, then tolerates the naming gap
 * against the served name (exact, or one contains the other, case-insensitive). False
 * when no active name is known.
 */
const QUANT_TOKEN = /^(?:(?:nv|b)?fp\d+|int\d+|q\d.*)$/;

/** Versioned model-family tokens (e.g. "qwen4", "qwen3.8") for matching across alias/catalog names. */
function familyVersionTokens(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9.]+/)
    .filter(
      (token) =>
        token.length >= 4 &&
        /[a-z]/.test(token) &&
        /\d/.test(token) &&
        !QUANT_TOKEN.test(token),
    );
}

export function activeLocalModelMatches(modelId: string): boolean {
  const a = modelId.toLowerCase();
  const pin = getActiveLocalModelPin()?.toLowerCase();
  if (pin && (a === pin || a.includes(pin) || pin.includes(a))) return true;
  const active = getActiveLocalModel();
  if (!active) return false;
  const b = active.toLowerCase();
  if (a === b || a.includes(b) || b.includes(a)) return true;
  const idTokens = new Set(familyVersionTokens(a));
  if (!idTokens.size) return false;
  return familyVersionTokens(b).some((token) => idTokens.has(token));
}
