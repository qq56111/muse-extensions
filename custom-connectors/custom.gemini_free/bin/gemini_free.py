#!/usr/bin/env python3
"""Gemini API helper for custom.gemini.

Usage:
  gemini.py models
  gemini.py generate --prompt "text" [--model gemini-2.5-flash] [--max-tokens 1024] [--temperature 0.7]
  gemini.py generate --stdin [--model ...]        (prompt read from stdin, for long texts)
  gemini.py video --url <YouTube URL> --prompt "text" [--model ...]   (video understanding)

The API key is never read here. dynamic_credentials places a surrogate in the
x-goog-api-key header and Muse swaps in the real key on the way out.
"""
import argparse, json, sys, urllib.request, urllib.error
sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import add_surrogate_to_request, read_json_response

BASE = "https://generativelanguage.googleapis.com/v1beta"
HOSTS = ["generativelanguage.googleapis.com"]

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")

def call(method, url, body=None, timeout=120):
    data = json.dumps(body).encode("utf-8") if body is not None else None
    req = urllib.request.Request(url, data=data, method=method)
    if data is not None:
        req.add_header("Content-Type", "application/json")
    add_surrogate_to_request(req, "custom.gemini_free", allowed_hosts=HOSTS)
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
    sub.add_parser("models")
    g = sub.add_parser("generate")
    g.add_argument("--prompt")
    g.add_argument("--stdin", action="store_true")
    g.add_argument("--model", default="gemini-3.5-flash-lite")
    g.add_argument("--max-tokens", type=int, default=2048)
    g.add_argument("--temperature", type=float)
    v = sub.add_parser("video")
    v.add_argument("--url", required=True)
    v.add_argument("--prompt", required=True)
    v.add_argument("--model", default="gemini-3.5-flash-lite")
    v.add_argument("--max-tokens", type=int, default=4096)
    args = ap.parse_args()

    if args.cmd == "models":
        res = call("GET", f"{BASE}/models")
        names = [m.get("name") for m in res.get("models", [])]
        print(json.dumps({"ok": True, "count": len(names), "models": names}, ensure_ascii=False, indent=1))
        return

    if args.cmd == "generate":
        prompt = sys.stdin.read() if args.stdin else args.prompt
        if not prompt:
            print(json.dumps({"ok": False, "error": "prompt missing"}, ensure_ascii=False)); sys.exit(1)
        gen = {"maxOutputTokens": args.max_tokens}
        if args.temperature is not None:
            gen["temperature"] = args.temperature
        body = {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": gen}
        res = call("POST", f"{BASE}/models/{args.model}:generateContent", body)
        texts = []
        for cand in res.get("candidates", []):
            for part in cand.get("content", {}).get("parts", []):
                if "text" in part:
                    texts.append(part["text"])
        usage = res.get("usageMetadata", {})
        print(json.dumps({"ok": True, "model": args.model, "text": "\n".join(texts), "usage": usage}, ensure_ascii=False, indent=1))
        return

    if args.cmd == "video":
        body = {"contents": [{"parts": [
                    {"file_data": {"file_uri": args.url}},
                    {"text": args.prompt}]}],
                "generationConfig": {"maxOutputTokens": args.max_tokens}}
        res = call("POST", f"{BASE}/models/{args.model}:generateContent", body, timeout=600)
        texts = []
        for cand in res.get("candidates", []):
            for part in cand.get("content", {}).get("parts", []):
                if "text" in part:
                    texts.append(part["text"])
        usage = res.get("usageMetadata", {})
        print(json.dumps({"ok": True, "model": args.model, "text": "\n".join(texts), "usage": usage}, ensure_ascii=False, indent=1))
        return

if __name__ == "__main__":
    main()
