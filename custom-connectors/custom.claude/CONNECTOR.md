# Claude

- `custom.claude` connects Muse to the Anthropic (Claude) API over its REST API at `api.anthropic.com`. It authenticates with the registered `api_key` credential, sent in the `x-api-key` header by the credential proxy. The key itself never appears in helpers, docs or logs. Every request also carries the required `anthropic-version: 2023-06-01` header, which the helper sets.

- The helper is `~/workspace/custom-connectors/custom.claude/bin/claude.py`. It covers model listing and single-turn Messages calls, which is enough for orchestration work such as second-opinion critique and alternate drafting.

## Connect

- The connection was registered with `credentials.request_api_access` and these details. Reuse them to reconnect.

```json
{
  "provider": "claude",
  "auth_scheme": "api_key",
  "placement": "custom_header:x-api-key",
  "api_hosts": ["api.anthropic.com"]
}
```

- The user creates the API key in the Anthropic Console and enters it on the hosted capture page. Never ask for the key in chat.

- A Claude subscription (Pro or Max) does not fund API use. The Console account needs its own credits under Plans & Billing. With a valid key but no credits, `GET /v1/models` succeeds while `POST /v1/messages` returns 400 with a credit balance message. That is a billing state, not a connector fault.

## Operations

- List the models the key can use. Verified 2026-12-03, returned 13 models (the Claude 5 series and the late 4 series).

```bash
python3 ~/workspace/custom-connectors/custom.claude/bin/claude.py models
```

- Send one message. The default model is `claude-sonnet-5`. As of 2026-12-03 this operation is built but not yet verified end to end, because the Console account had no credit balance at setup time. Verify it after the user adds credits.

```bash
python3 ~/workspace/custom-connectors/custom.claude/bin/claude.py message --prompt "批評して" --model claude-sonnet-5 --max-tokens 2048
```

- For a long prompt, pass it on stdin instead of the command line. A system prompt is available with `--system`.

```bash
python3 ~/workspace/custom-connectors/custom.claude/bin/claude.py message --stdin --system "あなたは批評家です" < prompt.txt
```

- Output is JSON with `ok`, `text` and `usage` token counts. A failed call prints `ok: false` with the HTTP status and the API error detail, and exits with code 2.

## Limits

- Billing, rate limits and usage tiers belong to the user's Anthropic Console organization and workspace. Watch `usage` in the output when running batch work.

- Streaming, tool use and multi-turn conversation state are not wrapped by the helper yet. Add them when a task needs them.
