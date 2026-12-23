import type { Hono } from "hono";
import {
  getActiveLocalModel,
  getActiveLocalModelLimits,
  probeActiveLocalModel,
  setActiveLocalModel,
} from "@rakazo/adapters";

/**
 * The dynamic local-model-name interface. The app supplies the value either by an
 * external method pushing it in (POST - the router's switch hook) or by probing a
 * configured source (GET). No router-specific code lives here, so the router stays
 * external to Rakazo.
 */
export function mountLocalModelActiveRoute(app: Hono): void {
  app.post("/api/models/local-active", async (c) => {
    const token = process.env.RAKAZO_LOCAL_MODELS_ACTIVE_TOKEN?.trim();
    if (!token) return c.json({ error: "Push endpoint disabled" }, 403);
    const auth = c.req.header("authorization") ?? "";
    if (auth !== `Bearer ${token}`) return c.json({ error: "Unauthorized" }, 401);
    let name: string | undefined;
    try {
      const body = await c.req.text();
      if (body.trim().startsWith("{")) {
        const parsed = JSON.parse(body) as { name?: unknown };
        name = typeof parsed.name === "string" ? parsed.name : undefined;
      } else {
        name = body;
      }
    } catch {
      name = undefined;
    }
    setActiveLocalModel(name);
    return c.json({ ok: true });
  });

  app.get("/api/models/local-active", async (c) => {
    const url = process.env.RAKAZO_LOCAL_MODELS_ACTIVE_URL?.trim();
    if (url) await probeActiveLocalModel(url);
    return c.json({ active: getActiveLocalModel() ?? null, ...getActiveLocalModelLimits() });
  });
}
