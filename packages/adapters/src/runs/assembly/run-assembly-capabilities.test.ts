import { OPENAI_COMPATIBLE_PROVIDER_ID } from "@rakazo/contracts";
import { describe, expect, it } from "vitest";
import { ORGANIZATION_MODEL_CONNECTION_PREFIX } from "../../models/model-roles.js";
import { LOCAL_PROVIDER_ID } from "../../runtime/pi/models/pi-local-provider-id.js";
import { primaryModelIsFixed } from "./run-assembly-capabilities.js";

describe("primaryModelIsFixed", () => {
  it("keeps a locked run fixed regardless of the provider", () => {
    expect(
      primaryModelIsFixed({ provider: "anthropic", fixedPersonalConnection: true }, true),
    ).toBe(true);
  });

  it("keeps a named cloud account fixed", () => {
    expect(
      primaryModelIsFixed({ provider: "anthropic", fixedPersonalConnection: true }, false),
    ).toBe(true);
  });

  it("lets a local endpoint fall through to the main-role fallback list", () => {
    expect(
      primaryModelIsFixed({ provider: LOCAL_PROVIDER_ID, fixedPersonalConnection: true }, false),
    ).toBe(false);
  });

  it("lets an openai-compatible endpoint fall through as well", () => {
    expect(
      primaryModelIsFixed(
        { provider: OPENAI_COMPATIBLE_PROVIDER_ID, fixedPersonalConnection: true },
        false,
      ),
    ).toBe(false);
  });

  it("keeps an organization connection fixed", () => {
    expect(
      primaryModelIsFixed(
        { provider: "anthropic", connectionId: ORGANIZATION_MODEL_CONNECTION_PREFIX + "c1" },
        false,
      ),
    ).toBe(true);
  });

  it("does not fix a plain configured model", () => {
    expect(primaryModelIsFixed({ provider: "anthropic" }, false)).toBe(false);
  });
});
