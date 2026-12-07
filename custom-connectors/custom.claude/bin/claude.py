#!/usr/bin/env python3
"""Claude (Anthropic) API helper for custom.claude.

Usage:
  claude.py models
  claude.py message --prompt "text" [--model MODEL] [--max-tokens 2048] [--system "text"] [--temperature 0.7]
  claude.py message --stdin [--model ...]        (prompt read from stdin)

The API key is never read here. dynamic_credentials places a surrogate in the
x-api-key header and Muse swaps in the real key on the way out.
"""
import argparse, json, sys, urllib.request, urllib.error
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

BASE = "https://api.anthropic.com/v1"
HOSTS = ["api.anthropic.com"]
VERSION = "2023-06-01"

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")

def call(method, url, body=None):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    req.add_header("anthropic-version", VERSION)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    add_surrogate_to_request(req, "custom.claude", allowed_hosts=HOSTS)
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(req, timeout=180) as resp:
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
    sub.add_parser("models")
    g = sub.add_parser("message")
    g.add_argument("--prompt")
    g.add_argument("--stdin", action="store_true")
    g.add_argument("--model", default="claude-sonnet-5")
    g.add_argument("--max-tokens", type=int, default=2048)
    g.add_argument("--system")
    g.add_argument("--temperature", type=float)
    args = ap.parse_args()

    if args.cmd == "models":
        res = call("GET", f"{BASE}/models?limit=100")
        names = [m.get("id") for m in res.get("data", [])]
        print(json.dumps({"ok": True, "count": len(names), "models": names}, ensure_ascii=False, indent=1))
        return

    if args.cmd == "message":
        prompt = sys.stdin.read() if args.stdin else args.prompt
        if not prompt:
            print(json.dumps({"ok": False, "error": "prompt missing"}, ensure_ascii=False)); sys.exit(1)
        body = {"model": args.model, "max_tokens": args.max_tokens,
                "messages": [{"role": "user", "content": prompt}]}
        if args.system:
            body["system"] = args.system
        if args.temperature is not None:
            body["temperature"] = args.temperature
        res = call("POST", f"{BASE}/messages", body)
        texts = [b.get("text", "") for b in res.get("content", []) if b.get("type") == "text"]
        print(json.dumps({"ok": True, "model": res.get("model", args.model),
                          "text": "\n".join(texts), "usage": res.get("usage", {})},
                         ensure_ascii=False, indent=1))
        return

if __name__ == "__main__":
    main()
