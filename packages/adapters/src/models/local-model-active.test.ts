import { afterEach, describe, expect, it } from "vitest";
import { activeLocalModelMatches, probeActiveLocalModel, setActiveLocalModel } from "./local-model-active.js";

describe("activeLocalModelMatches", () => {
  afterEach(() => {
    setActiveLocalModel(undefined);
  });

  it("matches across alias and catalog ids sharing a versioned model-family token", () => {
    setActiveLocalModel("Swift Qwen4 NVFP4");
    expect(activeLocalModelMatches("qwen4-35b-a3b-q5-basalt")).toBe(true);
    expect(activeLocalModelMatches("qwen3.8")).toBe(false);
  });

  it("does not match solely on shared quantization tokens like nvfp4", () => {
    setActiveLocalModel("Swift Qwen4 NVFP4");
    expect(activeLocalModelMatches("qwen3-nvfp4")).toBe(false);
  });

  it("matches by probed pin or exact/substring name", async () => {
    await probeActiveLocalModel(
      "http://local.test/health",
      (async () =>
        new Response(JSON.stringify({ ok: true, active: "swiftq4", modelName: "Swift Qwen4 NVFP4" }), {
          status: 200,
        })) as typeof fetch,
      0,
    );
    expect(activeLocalModelMatches("swiftq4")).toBe(true);
    expect(activeLocalModelMatches("qwen4-35b-a3b-q5-basalt")).toBe(true);
    expect(activeLocalModelMatches("qwen3.8")).toBe(false);
  });
});
