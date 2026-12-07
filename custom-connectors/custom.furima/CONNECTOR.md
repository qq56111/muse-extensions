# Furima (Mercari / Yahoo! Auctions / Yahoo! Flea Market / Rakuma)

- `custom.furima` wraps **furima-mcp 0.3.0** (MIT, github.com/fxia0018/furima-mcp), a local stdio MCP server that reads the public pages of Mercari, Yahoo! Auctions, Yahoo! Flea Market (paypay) and Rakuma. Read-only: it never logs in, buys, lists or messages sellers. No account, no API key.
- Installed 2026-12-03 at the user's request, into this connector's own venv: `~/workspace/custom-connectors/custom.furima/venv/` (`pip install furima-mcp==0.3.0`, pinned).
- Reach it only through the client wrapper:

```text
python3 ~/workspace/custom-connectors/custom.furima/bin/client.py list-tools
python3 ~/workspace/custom-connectors/custom.furima/bin/client.py call-tool --name <tool> --arguments-file <json-file>
```

Write each call's arguments as one JSON object in a file (e.g. /tmp/furima_args.json). The client spawns the server per call, so `new_listings` cursors must be kept by the caller and passed back.

## Local patch (important on reinstall)

The stock server builds its own httpx transport and ignores the environment proxy, which fails in this VM with `SSL: WRONG_VERSION_NUMBER`. The installed copy is patched in `venv/lib/python3.12/site-packages/furima_mcp/http.py` (backup `http.py.orig`): `PoliteTransport` now passes `proxy=os.environ.get("HTTPS_PROXY") or os.environ.get("https_proxy") or None` to `httpx.AsyncHTTPTransport`. Reapply this one-line change after any reinstall/upgrade of the venv.

## Allowed tools (all read-only, verified 2026-12-03 unless noted)

- `search_listings` — items for sale now. Args: `query` (Japanese works best), `sites` (subset of mercari/yahoo/paypay/rakuma), `min_price`, `max_price`, `sort` (relevance/newest/price_asc/price_desc), `limit_per_site`, `conditions`, `exclude`, `match_all_words`. Verified live on Mercari.
- `sold_price_stats` — min/p25/median/p75/max/mean of recent sold prices, overall, per site and per condition. Args: `query`, `sites` (mercari/yahoo/rakuma), `sample`, `conditions`, `exclude`, `match_all_words`, `drop_outliers`. Verified live on Mercari.
- `check_price` — percentile and verdict for an asking `price` against recent sales of the same query/condition. Same args as sold_price_stats plus `price`. Untested.
- `new_listings` — listings since the last check; stateless, pass back the returned `cursor`. Untested.
- `get_listing` — full details of one listing URL (Mercari Shops items unsupported). Untested.

## Reading results

- Results come back as MCP `content[0].text` containing a JSON string; parse that inner JSON.
- Mercari and Rakuma prices usually include shipping; Yahoo! Auctions prices often do not.
- Site search is fuzzy: prefer model numbers / exact Japanese titles, use `exclude` (e.g. ジャンク, 箱のみ) and `match_all_words: true` for price statistics.
- Keep volume modest: one search at a time, no bulk scraping or polling (per the upstream responsible-use note).

## Related skills

- Use the built-in `marketplaces` and `shopping` skills for how to present and compare results.
