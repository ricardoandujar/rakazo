# Dynamic local model name

Rakazo can show the name of the local model that is actually active - the one a local
LLM router has latched to - instead of a name baked into the catalog. The app holds no
router logic; it just reads a name that an external method supplies.

## Two ways to supply the name

1. Push (recommended for a switch-driven router). The router's switch hook POSTs the
   latched name after every switch:

       POST /api/models/local-active
       Authorization: Bearer <RAKAZO_LOCAL_MODELS_ACTIVE_TOKEN>
       { "name": "qwen4-35b-a3b-q5-basalt" }

   Set RAKAZO_LOCAL_MODELS_ACTIVE_TOKEN to enable it. The hook lives in the router,
   never inside Rakazo.

2. Probe. If the router exposes an endpoint reporting the active name, set
   RAKAZO_LOCAL_MODELS_ACTIVE_URL and Rakazo probes it (cached 5s, 4s timeout) whenever
   the picker reads /api/models/local-active. It must return {"active":"<name>"}.

## Fallback

If no name is supplied - no push, no probe, or a failed probe - the picker falls back to
the catalog's static localModelName. That is the existing behavior, so nothing changes
when the interface is unconfigured.

## Setup

- RAKAZO_LOCAL_MODELS_ACTIVE_TOKEN - enables the push endpoint. Use a random value; the
  router's switch hook must send it as a Bearer token.
- RAKAZO_LOCAL_MODELS_ACTIVE_URL - optional probe source.

Neither is required. With neither set, the picker uses the static name exactly as before.
