#!/usr/bin/env python3
"""Generate male/female TTS for every dialogue line in dialogues.json.

Outputs (all flat, in the repo root):
  a_<sceneId>_<lineIdx>.mp3   one audio file per line
  timing.json                 {"p01s02_0": seconds, ...}
  audio.ts                    import map used by Remotion

Voices: edge-tts (Microsoft neural). Every character listed in the top-level
"characters" map of dialogues.json has its own fixed voice, and each line picks
its voice through its "char" field, so the same character always sounds the same.
A line without "char" becomes a generic numbered character (boy1, boy2 ... /
girl1, girl2 ..., see fallback_ids); a character with no "voice" gets the next
free voice of its gender. detect_chars.py can fill in "char" automatically.
If a character voice fails after retries it falls back to the default voice of
its gender, then to espeak-ng, so the render never breaks.
"""
import asyncio
import json
import os
import shutil
import subprocess
import sys

VOICES = {"M": "en-US-GuyNeural", "F": "en-US-JennyNeural"}
RATE = {"say": "+0%", "think": "-10%"}
PITCH = {"say": "+0Hz", "think": "-2Hz"}
ESPEAK = {"M": "en-us+m3", "F": "en-us+f3"}

# Voice pools used to give every character that has no voice yet its own voice
# (in order, skipping voices that are already taken).
POOL = {
    "M": ["en-US-GuyNeural", "en-US-ChristopherNeural", "en-US-EricNeural",
          "en-US-RogerNeural", "en-US-AndrewNeural", "en-US-BrianNeural",
          "en-US-SteffanNeural"],
    "F": ["en-US-JennyNeural", "en-US-AriaNeural", "en-US-MichelleNeural",
          "en-US-EmmaNeural", "en-US-AvaNeural", "en-US-AnaNeural"],
}
ESPEAK_POOL = {
    "M": ["en-us+m3", "en-us+m2", "en-us+m4", "en-us+m6", "en-us+m1", "en-us+m5", "en-us+m7"],
    "F": ["en-us+f3", "en-us+f4", "en-us+f2", "en-us+f5", "en-us+f1", "en-us+f3"],
}

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)

try:
    from mutagen.mp3 import MP3
except ImportError:  # pragma: no cover
    MP3 = None


def fallback_ids(data: dict) -> dict:
    """Generic speaker ids (boy1, boy2 ... / girl1, girl2 ...) for every line.

    Used when a line has no "char" and nobody could detect the speaker.
    Rule: inside one page every scene starts a NEW speaker, and inside a scene
    a change of "who" (M <-> F) is also a new speaker; lines in a row from the
    same gender stay with the same speaker. Numbers restart on every page and
    wrap around after the number of available voices, so the same id always
    means the same voice.
    Returns {"<sceneId>_<lineIdx>": "boy2", ...}.
    """
    out: dict = {}
    page = None
    counter = {"M": 0, "F": 0}
    for sc in data["scenes"]:
        if sc["page"] != page:
            page = sc["page"]
            counter = {"M": 0, "F": 0}
        cur: dict = {"M": None, "F": None}
        prev = None
        for i, line in enumerate(sc["lines"]):
            who = line["who"]
            if who != prev or cur[who] is None:
                counter[who] += 1
                cur[who] = ((counter[who] - 1) % len(POOL[who])) + 1
            prev = who
            out[f"{sc['id']}_{i}"] = f"{'boy' if who == 'M' else 'girl'}{cur[who]}"
    return out


def resolve_characters(data: dict) -> dict:
    """Return {char_id: {who, voice, espeak, name}} for every character used.

    - characters listed in dialogues.json keep their voice (fixed per character)
    - a character without a voice gets the next free voice of its gender
    - a line with no "char" falls back to a generic numbered character
      (boy1, boy2 ... / girl1, girl2 ..., see fallback_ids)
    """
    chars: dict = {k: dict(v) for k, v in data.get("characters", {}).items()}
    fb = fallback_ids(data)
    for sc in data["scenes"]:
        for i, line in enumerate(sc["lines"]):
            cid = line.get("char") or fb[f"{sc['id']}_{i}"]
            line["_char"] = cid
            if cid not in chars:
                chars[cid] = {"name": cid, "who": line["who"]}
            chars[cid].setdefault("who", line["who"])
    used = {c["voice"] for c in chars.values() if c.get("voice")}
    for cid, c in chars.items():
        if c.get("voice"):
            continue
        who = c["who"]
        free = [v for v in POOL[who] if v not in used]
        idx = len(used) % len(POOL[who])
        c["voice"] = free[0] if free else POOL[who][idx]
        used.add(c["voice"])
        pool = ESPEAK_POOL[who]
        c.setdefault("espeak", pool[(list(chars).index(cid)) % len(pool)])
    return chars


def duration(path: str) -> float:
    if MP3 is not None:
        return float(MP3(path).info.length)
    out = subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration",
         "-of", "default=nw=1:nk=1", path]
    )
    return float(out.strip())


async def edge_line(text: str, voice: str, kind: str, out: str) -> None:
    import edge_tts

    com = edge_tts.Communicate(text, voice, rate=RATE[kind], pitch=PITCH[kind])
    await com.save(out)


def espeak_line(text: str, variant: str, out: str) -> None:
    wav = out.replace(".mp3", ".wav")
    subprocess.check_call(["espeak-ng", "-v", variant, "-s", "150", "-w", wav, text])
    subprocess.check_call(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, out])
    os.remove(wav)


async def make(text: str, who: str, kind: str, out: str,
               voice: str | None = None, variant: str | None = None) -> str:
    voices = [voice or VOICES[who]]
    if voices[0] != VOICES[who]:
        voices.append(VOICES[who])  # fallback: default voice of the same gender
    for v in voices:
        for attempt in range(1, 4):
            try:
                await edge_line(text, v, kind, out)
                if os.path.getsize(out) > 800:
                    return f"edge-tts:{v.split('-')[-1].replace('Neural', '')}"
            except Exception as e:  # noqa: BLE001
                print(f"  edge-tts {v} attempt {attempt} failed: {e}", file=sys.stderr)
            await asyncio.sleep(2 * attempt)
    if shutil.which("espeak-ng") and shutil.which("ffmpeg"):
        print("  -> falling back to espeak-ng", file=sys.stderr)
        espeak_line(text, variant or ESPEAK[who], out)
        return "espeak-ng"
    raise RuntimeError(f"TTS failed for: {text}")


async def main() -> None:
    data = json.load(open("dialogues.json", encoding="utf-8"))
    characters = resolve_characters(data)
    timing: dict[str, float] = {}
    audio_map: dict[str, str] = {}
    for s in data["scenes"]:
        for i, line in enumerate(s["lines"]):
            key = f'{s["id"]}_{i}'
            out = f"a_{key}.mp3"
            text = line.get("tts") or line["text"]
            ch = characters[line["_char"]]
            who = ch.get("who") or line["who"]
            engine = await make(text, who, line["kind"], out,
                                voice=ch.get("voice"), variant=ch.get("espeak"))
            timing[key] = round(duration(out), 3)
            audio_map[key] = out
            tag = line["_char"]
            print(f'{key:10s} {tag:8s} {engine:22s} {timing[key]:5.2f}s  {text}')
    with open("timing.json", "w") as fh:
        json.dump(timing, fh, indent=1)
    with open("audio.ts", "w") as fh:
        fh.write("// AUTO-GENERATED by gen_tts.py\n")
        for k, f in audio_map.items():
            fh.write(f"import a_{k} from './{f}';\n")
        fh.write("\nexport const audio: Record<string, string> = {\n")
        for k in audio_map:
            fh.write(f"  '{k}': a_{k},\n")
        fh.write("};\n")
    print(f"done: {len(audio_map)} audio files")


if __name__ == "__main__":
    asyncio.run(main())
