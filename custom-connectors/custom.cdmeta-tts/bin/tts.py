#!/usr/bin/env python3
"""CD Meta TTS server helper for custom.cdmeta-tts.

Usage:
  tts.py health
  tts.py tts --page-id <notion-page-uuid>
  tts.py cron [--database-id <id>]

The Notion integration token is never read here. dynamic_credentials places
a surrogate in the X-Notion-Token header and Muse swaps in the real token
on the way out. The server (app.py, 2026-12-04 revision) accepts the token
from that header.
"""
import argparse, json, sys, urllib.request, urllib.error
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

BASE = "https://tts-server-709649970105.asia-northeast1.run.app"
HOSTS = ["tts-server-709649970105.asia-northeast1.run.app"]

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")

def call(method, path, body=None, timeout=120, auth=True):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if auth:
        add_surrogate_to_request(req, "custom.cdmeta-tts", allowed_hosts=HOSTS)
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=timeout) as resp:
            return read_json_response(resp)
    except urllib.error.HTTPError as e:
        try:
            detail = e.read().decode("utf-8", "replace")[:800]
        except Exception:
            detail = ""
        print(json.dumps({"ok": False, "status": e.code, "detail": detail}, ensure_ascii=False))
        sys.exit(2)

def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    sub.add_parser("health")
    t = sub.add_parser("tts")
    t.add_argument("--page-id", required=True)
    c = sub.add_parser("cron")
    c.add_argument("--database-id")
    args = ap.parse_args()

    if args.cmd == "health":
        print(json.dumps(call("GET", "/health", auth=False), ensure_ascii=False))
    elif args.cmd == "tts":
        res = call("POST", "/tts", {"page_id": args.page_id}, timeout=900)
        print(json.dumps(res, ensure_ascii=False))
    elif args.cmd == "cron":
        body = {}
        if args.database_id:
            body["database_id"] = args.database_id
        res = call("POST", "/cron", body, timeout=900)
        print(json.dumps(res, ensure_ascii=False))

if __name__ == "__main__":
    main()
