import type { ModelCatalogEntry, ModelOAuthBegin } from "@rakazo/contracts";
import { waitForModelOAuthCompletion } from "@rakazo/core";
import type { RpcClient } from "../query/rpc";
import { rpc } from "../query/rpc";

export type { ModelCatalogEntry, ModelCredential, ModelOAuthBegin } from "@rakazo/contracts";
export { cancelModelOAuthAttempt, finishModelOAuthAttempt } from "@rakazo/core";

/** `client` must be the one that began the sign-in: the login belongs to its space. */
export async function waitForModelOAuth(
  { loginId, expiresInSeconds }: Pick<ModelOAuthBegin, "loginId" | "expiresInSeconds">,
  signal?: AbortSignal,
  client: RpcClient = rpc,
) {
  return waitForModelOAuthCompletion(() => client.models.completeOAuth({ loginId }, { signal }), {
    expiresInSeconds,
    signal,
  });
}

/**
 * The label a local row shows: the model name actually being served when this entry
 * is the served one, otherwise the catalog label. Remote entries always use label.
 */
export function serveLabel(entry: ModelCatalogEntry): string {
  return entry.provider === "local" && entry.servingNow && entry.servingName
    ? entry.servingName
    : entry.label;
}
