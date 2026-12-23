import { afterEach, describe, expect, it } from "vitest";
import {
  activeLocalModelMatches,
  getActiveLocalModelLimits,
  probeActiveLocalModel,
  setActiveLocalModel,
} from "./local-model-active.js";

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

function jsonProbe(body: Record<string, unknown>) {
  return (async () => new Response(JSON.stringify(body), { status: 200 })) as typeof fetch;
}

describe("getActiveLocalModelLimits", () => {
  it("parses contextWindow and maxTokens from the probe and exposes them", async () => {
    await probeActiveLocalModel(
      "http://local.test/health",
      jsonProbe({
        ok: true,
        active: "local-llm",
        modelName: "Nanbeige4.3-3B NVFP4",
        pin: "nanbeige",
        contextWindow: 32768,
        maxTokens: 4096,
      }),
      0,
    );
    expect(getActiveLocalModelLimits()).toEqual({ contextWindow: 32768, maxTokens: 4096 });
  });

  it("clears limits when a subsequent JSON probe omits them", async () => {
    await probeActiveLocalModel(
      "http://local.test/health",
      jsonProbe({
        ok: true,
        active: "local-llm",
        modelName: "Nanbeige4.3-3B NVFP4",
        contextWindow: 32768,
        maxTokens: 4096,
      }),
      0,
    );
    await probeActiveLocalModel(
      "http://local.test/health",
      jsonProbe({
        ok: true,
        active: "swiftq4",
        modelName: "Swift Qwen4 NVFP4",
      }),
      0,
    );
    expect(getActiveLocalModelLimits()).toEqual({});
  });

  it("ignores invalid limits and keeps only the valid one", async () => {
    await probeActiveLocalModel(
      "http://local.test/health",
      jsonProbe({
        ok: true,
        active: "basalt",
        modelName: "Basalt",
        contextWindow: -1,
        maxTokens: 8192,
      }),
      0,
    );
    expect(getActiveLocalModelLimits()).toEqual({ maxTokens: 8192 });
    await probeActiveLocalModel(
      "http://local.test/health",
      jsonProbe({
        ok: true,
        active: "basalt",
        modelName: "Basalt",
        contextWindow: "196608",
        maxTokens: 1.5,
      }),
      0,
    );
    expect(getActiveLocalModelLimits()).toEqual({});
  });
});
