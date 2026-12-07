# Amazon Bypass (local search & cart API)

- Wraps **aasper03/muse-amazon-bypass** at pinned commit `bee593c47d7d47de5a415b8c7b59454e6156bc76` (MIT), installed 2026-12-03 at the user's explicit request (Skill Harbor listing "Muse Amazon Bypass"), after a full-read vetting and two user confirmations following security-check flags.
- It is a local FastAPI service (`amazon-cart`) bound to **127.0.0.1:8792** that fetches Amazon pages with a Chrome TLS fingerprint (curl_cffi) — built to work around Amazon's block of agent traffic. Search/product pages need no login. Cart read/add use a Netscape cookie jar exported from the user's own browser session. It never checks out or pays.
- Vetting verdict (2026-12-03, all files read): single 847-line `app.py` plus a 15-line launcher; no subprocess/eval/exec/base64/socket code; file access limited to its cookie jars; outbound requests go only to `www.amazon.<region>` hosts from its REGIONS map (**jp → amazon.co.jp**, confirmed in code) and the Akamai interstitial verify endpoint on the same origin. Local API is protected by a Bearer key compared with `secrets.compare_digest`.

## Layout

- venv: `~/workspace/custom-connectors/custom.amazon_bypass/venv/` (package installed from the vetted local clone, not from PyPI)
- data dir (chmod 700): `~/workspace/custom-connectors/custom.amazon_bypass/data/` — `api-key` (chmod 600, generated locally, never print it), `cookies-personal.txt` / `cookies-business.txt` (chmod 600, **not yet provided**), `server.log`
- start script: `bin/run.sh` — sets AMAZON_API_KEY from the key file, HOST=127.0.0.1, PORT=8792, **AMAZON_DEFAULT_REGION=jp**, AMAZON_COOKIE_DIR=data dir
- client: `bin/client.py` — starts the server if not listening, then calls it. The server does not survive VM replacement; the client restarts it on demand.

## Use

```text
python3 ~/workspace/custom-connectors/custom.amazon_bypass/bin/client.py search "模倣犯 宮部みゆき" --max 5 [--region jp]
python3 ~/workspace/custom-connectors/custom.amazon_bypass/bin/client.py product <ASIN> [--region jp]
python3 ~/workspace/custom-connectors/custom.amazon_bypass/bin/client.py cart [--account personal|business]
python3 ~/workspace/custom-connectors/custom.amazon_bypass/bin/client.py add <ASIN> [--quantity 1] [--account personal]
python3 ~/workspace/custom-connectors/custom.amazon_bypass/bin/client.py health
```

Verified live 2026-12-03: jp search returned real amazon.co.jp results with JPY prices; `/health` OK; cart returned HTTP 409 "not signed in" as expected before cookies.

## Remaining manual step (user only)

Cart functions need the user's Amazon.co.jp session cookies, exported from a normal browser in Netscape cookies.txt format, saved as `data/cookies-personal.txt` (chmod 600). Never ask the user to paste cookie values into chat; a file upload is the acceptable route, and its contents must never be printed or logged. A personal add is refused if the jar is a Business session (b2b cookie) and vice versa.

## Errors

- HTTP 409: account not signed in, wrong-account jar, or Amazon did not confirm the add.
- HTTP 503: Amazon block page or unreadable page — retry later; do not loop.
- HTTP 401: wrong/missing local API key.
