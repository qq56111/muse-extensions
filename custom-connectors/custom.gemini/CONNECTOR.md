# Gemini

- `custom.gemini` connects Muse to the Google Gemini API over its REST API at `generativelanguage.googleapis.com`. It authenticates with the registered `api_key` credential, sent in the `x-goog-api-key` header by the credential proxy. The key itself never appears in helpers, docs or logs.

- The helper is `~/workspace/custom-connectors/custom.gemini/bin/gemini.py`. It covers model listing and text generation, which is enough for orchestration work such as long-text summarization, first-pass processing of articles and second-opinion drafting.

## Connect

- The connection was registered with `credentials.request_api_access` and these details. Reuse them to reconnect.

```json
{
  "provider": "gemini",
  "auth_scheme": "api_key",
  "placement": "custom_header:x-goog-api-key",
  "api_hosts": ["generativelanguage.googleapis.com"]
}
```

- The user creates the API key in Google AI Studio and enters it on the hosted capture page. Never ask for the key in chat.

- On a 401 or 403, first confirm the request went through the helper so the credential was attached. Then check the key in AI Studio. Note that keys created in AI Studio since May 2026 are authorization keys bound to a service account, and a key restricted to the wrong API in Google Cloud Console (「Gemini API」 instead of 「Generative Language API」) is rejected.

## Operations

- List the models the key can use. Verified 2026-12-03, returned 50 models.

```bash
python3 ~/workspace/custom-connectors/custom.gemini/bin/gemini.py models
```

- Generate text. The default model is `gemini-3.5-flash-lite`. Verified 2026-12-03 with a short Japanese prompt.

```bash
python3 ~/workspace/custom-connectors/custom.gemini/bin/gemini.py generate --prompt "要約して" --model gemini-3.5-flash-lite --max-tokens 2048
```

- For a long prompt, pass it on stdin instead of the command line.

```bash
python3 ~/workspace/custom-connectors/custom.gemini/bin/gemini.py generate --stdin --model gemini-3.1-pro-preview < prompt.txt
```

- `gemini-2.5-flash` is no longer available to new API users (the API returns 404 and points to `gemini-3.5-flash-lite`). Prefer the current flash or pro models from the `models` output.

- Watch a public YouTube video (video understanding). The URL is passed as `file_data.file_uri` in the generateContent request, so Gemini processes the actual video and audio, not just captions. Verified 2026-12-03 on a 10-minute dialogue-free animation: the model correctly described visual-only content (scenes, the protagonist's appearance) for about 42k video tokens on `gemini-3.5-flash-lite` (roughly ¥2). Use a stronger model (`gemini-3.5-flash`, Gemini 4) when the analysis needs depth rather than a skim.

```bash
python3 ~/workspace/custom-connectors/custom.gemini/bin/gemini.py video --url "https://www.youtube.com/watch?v=..." --prompt "内容を要約して" --model gemini-3.5-flash-lite
```

- Output is JSON with `ok`, `text` and `usage` token counts. A failed call prints `ok: false` with the HTTP status and the API error detail, and exits with code 2.

## Limits

- Billing and quota belong to the user's Google AI Studio project. Watch `usage` in the output when running batch work over many articles.

- Streaming, file upload (Files API) and embeddings are not wrapped by the helper yet. YouTube URL video input is wrapped (see Operations). Add the rest when a task needs them.
