# Gemini Free

- `custom.gemini_free` is the free-tier twin of `custom.gemini`. It calls the same Gemini API at `generativelanguage.googleapis.com`, but with an API key from a Google AI Studio project that has **no billing account linked**, so calls run on the free tier. The user's standing policy (2026-12-03) is: routine API work goes through this free key; the paid key (`custom.gemini`) is only for special cases such as Gemini 4 models or volume beyond free quotas, and paid use needs an estimate and the user's confirmation first.

- The helper is `~/workspace/custom-connectors/custom.gemini_free/bin/gemini_free.py`. It is the same code as the paid helper with the connector id swapped, and supports `models`, `generate` and `video` (YouTube URL video understanding).

## Connect

- The connection was registered with `credentials.request_api_access` and these details. Reuse them to reconnect.

```json
{
  "provider": "gemini_free",
  "auth_scheme": "api_key",
  "placement": "custom_header:x-goog-api-key",
  "api_hosts": ["generativelanguage.googleapis.com"]
}
```

- The user creates the key in a **new, separate AI Studio project without billing setup** and enters it on the hosted capture page. A new key inside the existing billed project does not work for this purpose, because billing is per project, not per key. Never ask for the key in chat.

## Operations

- All commands mirror `custom.gemini`; use this helper instead of the paid one by default.

```bash
python3 ~/workspace/custom-connectors/custom.gemini_free/bin/gemini_free.py models
python3 ~/workspace/custom-connectors/custom.gemini_free/bin/gemini_free.py generate --prompt "要約して" --model gemini-3.5-flash-lite
python3 ~/workspace/custom-connectors/custom.gemini_free/bin/gemini_free.py video --url "https://www.youtube.com/watch?v=..." --prompt "内容を要約して"
```

- Verified 2026-12-03: text generation on `gemini-3.5-flash-lite` succeeds; the same 10-minute YouTube video test as the paid key succeeds (about 42k video tokens, no charge); `gemini-4-carbon` returns 429 with free-tier quota limit 0, which confirms this project is genuinely on the free tier.

## Limits

- Free-tier quotas (requests per day, video processing volume) are lower than the paid tier and Gemini 4 series models are not available at all (quota 0). When a task hits a free quota or needs Gemini 4, that is a "special case": estimate the paid cost and confirm with the user before switching to `custom.gemini`.

- Content sent on the free tier may be used by Google for product improvement, unlike the paid tier. Keep sensitive material (for example litigation documents) off this key; route it through the paid key or the Claude brief method instead.
