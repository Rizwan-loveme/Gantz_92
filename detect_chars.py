#!/usr/bin/env python3
"""Auto-detect which character speaks every dialogue line.

Usage:  python3 detect_chars.py [--redo]

For every line of dialogues.json that has no "char" yet (or for ALL lines with
--redo) this asks Claude (vision) to look at the page's scene images + the
dialogue lines and to name the speaker.

  * a real name (from the dialogue / story)  -> e.g. "kurono", "izumi"
  * not detectable                           -> generic boy1, boy2 ... / girl1, girl2 ...
                                                (numbered per page / scene, see gen_tts.fallback_ids)
  * characters are remembered across pages, so the same person keeps the same id
    (and therefore the same voice in gen_tts.py)

Needs the secret ANTHROPIC_API_KEY (env). Without it, or if a request fails,
nothing is changed: gen_tts.py then uses its own numbered fallback
(boy1, boy2 ... / girl1, girl2 ..., see fallback_ids in gen_tts.py).
Lines that already have a "char" are never touched (unless --redo).

Env: ANTHROPIC_API_KEY, CLAUDE_MODEL (default claude-sonnet-5-5)
"""
import base64
import io
import json
import os
import re
import sys
import time
import urllib.request

from gen_tts import fallback_ids

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)

API = "https://api.anthropic.com/v1/messages"
MODEL = os.environ.get("CLAUDE_MODEL", "claude-sonnet-5-5")
KEY = os.environ.get("ANTHROPIC_API_KEY", "").strip()
REDO = "--redo" in sys.argv

SLUG = re.compile(r"^[a-z][a-z0-9_]{0,23}$")


def slug(s: str) -> str:
    s = re.sub(r"[^a-z0-9_]+", "_", str(s).strip().lower()).strip("_")
    return s if SLUG.match(s) else ""


def image_block(path: str) -> dict:
    data = open(path, "rb").read()
    try:  # shrink big scenes (optional, needs pillow)
        from PIL import Image

        im = Image.open(io.BytesIO(data)).convert("RGB")
        im.thumbnail((1400, 1400))
        buf = io.BytesIO()
        im.save(buf, "PNG", optimize=True)
        data = buf.getvalue()
    except Exception:  # noqa: BLE001
        pass
    return {
        "type": "image",
        "source": {"type": "base64", "media_type": "image/png",
                   "data": base64.b64encode(data).decode()},
    }


def call_claude(content: list) -> str:
    body = json.dumps({
        "model": MODEL,
        "max_tokens": 3000,
        "messages": [{"role": "user", "content": content}],
    }).encode()
    last = None
    for attempt in range(1, 4):
        try:
            req = urllib.request.Request(API, data=body, method="POST", headers={
                "x-api-key": KEY,
                "anthropic-version": "2023-06-01",
                "content-type": "application/json",
            })
            with urllib.request.urlopen(req, timeout=180) as r:
                out = json.load(r)
            return "".join(b.get("text", "") for b in out["content"] if b.get("type") == "text")
        except Exception as e:  # noqa: BLE001
            last = e
            print(f"  request attempt {attempt} failed: {e}", file=sys.stderr)
            time.sleep(3 * attempt)
    raise RuntimeError(last)


def parse_json(text: str) -> dict:
    a, b = text.find("{"), text.rfind("}")
    if a < 0 or b < a:
        raise ValueError("no JSON in reply")
    return json.loads(text[a:b + 1])


def build_prompt(page: int, scenes: list, chars: dict) -> list:
    content = []
    for sc in scenes:
        content.append({"type": "text", "text": f"Image of scene {sc['id']}:"})
        content.append(image_block(sc["image"]))
    lines = [
        {"id": f"{sc['id']}_{i}", "who": ln["who"], "kind": ln["kind"], "text": ln["text"]}
        for sc in scenes for i, ln in enumerate(sc["lines"])
    ]
    roster = [{"id": k, "name": v.get("name", k), "who": v.get("who")} for k, v in chars.items()]
    content.append({"type": "text", "text": (
        f"These are the manga scenes of page {page}, in reading order (right to left inside a scene). "
        "For every dialogue line below decide WHICH CHARACTER speaks (kind=think means a thought box of "
        "that character). Use the images (bubble tails, who is on panel) and the story context.\n\n"
        f"Known characters so far (reuse their id when it is the same person): {json.dumps(roster)}\n\n"
        f"Lines: {json.dumps(lines)}\n\n"
        "Rules:\n"
        "- If you can tell the person's real name (it is said in the dialogue or clearly shown), use it "
        "as a lowercase id (e.g. \"kurono\").\n"
        "- If the name is NOT known, use a generic id: boy1, boy2 ... for male or girl1, girl2 ... for "
        "female (reuse an existing generic id if it is the same person, otherwise the next free number).\n"
        "- The gender must match the line's \"who\" (M = male, F = female).\n"
        "- If you are really not sure, use the generic id.\n"
        "Reply with JSON ONLY, no other text:\n"
        "{\"lines\": {\"<line id>\": \"<character id>\", ...}, "
        "\"new_characters\": [{\"id\": \"...\", \"name\": \"Display Name\", \"who\": \"M|F\"}]}"
    )})
    return content


def main() -> None:
    data = json.load(open("dialogues.json", encoding="utf-8"))
    chars = data.setdefault("characters", {})
    old_chars = {k: dict(v) for k, v in chars.items()}  # keeps voices of known ids on --redo
    if REDO:
        chars.clear()

    def add_char(cid: str, name: str, who: str) -> None:
        if cid in chars:
            return
        chars[cid] = dict(old_chars[cid]) if old_chars.get(cid, {}).get("who") == who else {"name": name, "who": who}
    todo = [s for s in data["scenes"] if s["lines"] and (REDO or any(not l.get("char") for l in s["lines"]))]
    if not todo:
        print("detect_chars: every line already has a character, nothing to do")
        return
    if not KEY:
        print("detect_chars: ANTHROPIC_API_KEY not set -> skipped "
              "(gen_tts.py will use the numbered boy1, boy2 ... / girl1, girl2 ...)")
        return

    fb = fallback_ids(data)
    pages: dict[int, list] = {}
    for s in data["scenes"]:  # whole page for context
        if s["lines"]:
            pages.setdefault(s["page"], []).append(s)
    changed = 0
    for page, scenes in sorted(pages.items()):
        if not any(REDO or not l.get("char") for sc in scenes for l in sc["lines"]):
            continue
        print(f"page {page:02d}: detecting speakers ...")
        try:
            reply = parse_json(call_claude(build_prompt(page, scenes, chars)))
        except Exception as e:  # noqa: BLE001
            print(f"  page {page:02d} failed ({e}) -> left unlabeled (generic fallback)", file=sys.stderr)
            continue
        for nc in reply.get("new_characters", []):
            cid, who = slug(nc.get("id", "")), nc.get("who")
            if cid and who in ("M", "F"):
                add_char(cid, nc.get("name") or cid, who)
        for sc in scenes:
            for i, ln in enumerate(sc["lines"]):
                if ln.get("char") and not REDO:
                    continue
                cid = slug(reply.get("lines", {}).get(f"{sc['id']}_{i}", ""))
                if cid:
                    add_char(cid, cid if re.match(r"^(boy|girl)\d+$", cid) else cid.capitalize(), ln["who"])
                # detection "false": unknown id or gender mismatch -> generic boyN / girlN
                if not cid or chars[cid].get("who") != ln["who"]:
                    cid = fb[f"{sc['id']}_{i}"]
                    add_char(cid, cid, ln["who"])
                new = {"who": ln["who"], "char": cid}
                new.update({k: v for k, v in ln.items() if k not in ("who", "char")})
                ln.clear()
                ln.update(new)
                changed += 1
                print(f"  {sc['id']}_{i}: {cid:10s} {ln['text'][:50]}")

    for sc in data["scenes"]:  # pages that failed during --redo keep their old characters
        for ln in sc["lines"]:
            if ln.get("char") and ln["char"] not in chars and ln["char"] in old_chars:
                chars[ln["char"]] = old_chars[ln["char"]]
    used = {l["char"] for s in data["scenes"] for l in s["lines"] if l.get("char")}
    data["characters"] = {k: v for k, v in chars.items() if k in used or v.get("voice")}
    out = {"characters": data["characters"], "scenes": data["scenes"]}
    with open("dialogues.json", "w", encoding="utf-8") as fh:
        json.dump(out, fh, indent=1, ensure_ascii=False)
        fh.write("\n")
    print(f"detect_chars: labeled {changed} lines, {len(data['characters'])} characters")


if __name__ == "__main__":
    main()
