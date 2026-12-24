# Dynamic local model name

Rakazo can show the name of the local model that is actually active - the one a local
LLM router has latched to - instead of a name baked into the catalog. The app holds no
router logic; it just reads a name that an external method supplies.

## Two ways to supply the name

1. Push (recommended for a switch-driven router). The router's switch
   hook POSTs the current display name to the API. The pushed name wins and survives
   restarts.
2. Probe (zero router changes). Point `RAKAZO_LOCAL_MODELS_ACTIVE_URL` at a JSON
   endpoint on the router; the app fetches it on local-catalog reads, caches it for
   15 s, and gives up after a 5 s timeout.

Push wins when both are configured. The probe also supplies the optional
`contextWindow` and `maxTokens` the picker shows alongside the name.

The router's `/health/rakazo` route serves both roles from one endpoint:

```json
{ "active": "qwen4-35b-a3b-q5-basalt", "modelName": "Qwen4 35B-A3B Q5 Basalt",
  "contextWindow": 32768, "maxTokens": 4096 }
```

- `modelName` (or `name`) is the display name, shown in the picker and chat header.
- `active` is the catalog id matched to the local-llm connection (substring match
  against the connection's `models[].id`, case-insensitive). Omit it to keep the
  existing pin behavior.
- `contextWindow` / `maxTokens` optionally override the picker's context-window
  picker and the max-tokens cap. Omit either to keep the static catalog value.

An endpoint that is unreachable, slow, or returns a non-200 simply leaves the last
known values in place, so the picker keeps working offline. With no endpoint and no
push, the picker uses the static name exactly as before.

## Setup

- RAKAZO_LOCAL_MODELS_ACTIVE_TOKEN - enables the push endpoint. Use a random value; the
  router's switch hook must send it as a Bearer token. In .env, double-quote the value.
  Dotenv treats an unquoted # as a comment, so a token that starts with # loads empty
  and the push route stays disabled (403).
- RAKAZO_LOCAL_MODELS_ACTIVE_URL - optional probe source.

Neither is required. With neither set, the picker uses the static name exactly as before.

## Deployment on the Andujar tailnet (pc-5950x router -> Nitro API)

Live since 2026-12-24. The alias router runs on pc-5950x and pushes to the API on
Nitro; both are tailnet-only.

- Router: `C:\\llm\\router\\router.py` on pc-5950x, bound to `127.0.0.1:8091`, fronted to
  the tailnet by `tailscale serve --tcp`. After every explicit latch switch
  (`POST /admin/switch` -> `admin_ensure` -> `push_active`) it POSTs the latched
  model's display name to the API. A failed push is logged to
  `C:\\llm\\router\\switches.log` as `push-failed` and never breaks the switch.
- Push target: `http://100.121.87.119:3100/api/models/local-active` (Nitro's tailnet
  IP). The API listens on `127.0.0.1:3100`; `tailscale serve --bg --tcp=3100 3100`
  exposes it to the tailnet. This exposes all API routes to the tailnet (private
  wireguard); the push route itself is bearer-token protected.
- Token: `C:\\llm\\router\\push-token.txt` on pc-5950x, mirrored as
  `RAKAZO_LOCAL_MODELS_ACTIVE_TOKEN` in Nitro's `C:\\Users\\ricar\\src\\rakazo\\.env`
  (backup `.env.bak-pushhook-20261224`). Rotating the token needs an API restart.
  The .env value must be double-quoted. An unquoted token that starts with # is parsed as a comment and the route returns 403 Push endpoint disabled.
- Probe stays configured: `RAKAZO_LOCAL_MODELS_ACTIVE_URL=http://100.126.254.68:8091/health/rakazo`.
  It still supplies the catalog pin (`active`) and `contextWindow`/`maxTokens`, and
  refreshes on catalog reads (15 s cache). Because a pushed name wins over the probed
  one until the next push, every latch switch must push - which `admin_ensure` does.
- Display names (`REAL_NAMES` in router.py): `Swift Qwen4 NVFP4` (swiftq4),
  `Basalt` (basalt), `Qwen3.8 Flash Next` (qwen3.8), `Nanbeige4.3-3B Q4_K_M`
  (nanbeige).
- Switching stays manual and Ricardo-only: `C:\\llm\\router\\llm-switch.ps1 <qwen3.8|basalt|swiftq4>`.
  The router never switches on its own; other callers may only kick the latched model.
- Restarting the API (to pick up `.env` changes) must go through Grokbot from outside;
  never restart it from a bot served by that API.
