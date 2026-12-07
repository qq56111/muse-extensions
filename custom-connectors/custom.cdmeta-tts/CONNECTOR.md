# CD Meta TTS Server (custom.cdmeta-tts)

The user's own Cloud Run TTS server for the CD Meta radio channel. It reads a
Notion Articles page, synthesizes narration with Google TTS
(ja-JP-Neural2-B, 1.2x, 700-char chunks), uploads MP3 + SRT to GCS, and writes
the audio/subtitle URLs back to the Notion page.

- Service: `tts-server`, GCP project `tts-server-cd-meta`, asia-northeast1
- Base URL: https://tts-server-709649970105.asia-northeast1.run.app
- Source: `~/workspace/projects/cd-meta/app.py`
- Helper: `bin/tts.py` — `health` / `tts --page-id <uuid>` / `cron [--database-id <id>]`

## Auth

The server needs the user's Notion integration token. It is stored in the
Secure Vault as connector `custom.cdmeta-tts` and reaches the server through
dynamic-credential surrogate exchange in the `X-Notion-Token` header. The
helper never sees the real token.

The server accepts the token in this order: `X-Notion-Token` header, JSON
body `notion_token`, env var `NOTION_INTEGRATION_TOKEN`. Header support was
added to app.py on 2026-12-04; the deployed revision must include that change
for vault-based calls to work (an old revision answers
`{"error":"notion token missing"}`).

## Notes

- Generation for a full article takes minutes; the helper allows 900s.
- `/cron` processes every Articles page with TTS生成 checked and no 音声URL.
- Never print or log the token; report only success/failure.
