# Manga Scenes → 2D Animation (Remotion + TTS + GitHub Actions)

৯টা পাতার ৪৮টা মাঙ্গা সিন থেকে 2D অ্যানিমেটেড ভিডিও। প্রতিটা সংলাপে ছেলে/মেয়ের আলাদা TTS ভয়েস।

## ফাইল (সব এক লেভেলে, শুধু `.github` ছাড়া)

| ফাইল | কাজ |
|---|---|
| `page01_scene01.png … page09_scene06.png` | মূল ৪৮টা সিন |
| `dialogues.json` | সব সংলাপ, বক্তা (M/F), থট/সংলাপ, SFX, ইফেক্ট (এখানেই এডিট করুন) |
| `data.ts` | টাইমলাইন হিসাব (সংলাপের দৈর্ঘ্য → সিনের দৈর্ঘ্য) |
| `Scene.tsx` | সিনের অ্যানিমেশন: ক্যামেরা পান/জুম, SFX, ক্যাপশন, অডিও |
| `Root.tsx` | `Full` কম্পোজিশন + প্রতিটা সিনের আলাদা কম্পোজিশন (`p01s01` … `p09s06`) |
| `images.ts` | ছবির ইমপোর্ট ম্যাপ |
| `detect_chars.py` | সংলাপের বক্তা (ক্যারেক্টার) auto-detect করে `char` বসায়; না পারলে `boy1`, `boy2`… / `girl1`, `girl2`… |
| `gen_tts.py` | TTS বানায় → `a_*.mp3`, `timing.json`, `audio.ts` |
| `render.mjs` | রেন্ডার স্ক্রিপ্ট (`full` / `scenes` / `both`) |
| `.github/workflows/render.yml` | GitHub Action: TTS → typecheck → render → artifact |

## TTS ভয়েস

- ডিফল্ট: ছেলে (M) `en-US-GuyNeural`, মেয়ে (F) `en-US-JennyNeural`
- ক্যারেক্টার অনুযায়ী আলাদা ভয়েস (`characters` ম্যাপ): Kurono=Guy, Izumi=Christopher, Boy A=Eric, Boy B=Roger, Teacher=Michelle, Girl A=Jenny, Girl B=Aria, Girl C=Emma, New girl=Ava
- থট-বক্সের লাইন একটু ধীরে পড়া হয়।
- `edge-tts` ফেল করলে `espeak-ng` ফলব্যাক (পুরুষ/মহিলা ভ্যারিয়েন্ট)।

## GitHub Actions-এ রেন্ডার

1. ZIP আনজিপ করে একটা রিপোতে push করুন (`main` ব্রাঞ্চ)।
2. **Actions → Render Manga Animation → Run workflow** → `full`, `scenes` বা `both` বেছে নিন।
3. শেষ হলে **Artifacts → manga-animation** থেকে MP4 নামান।
   - `manga_full.mp4` → সব সিন একসাথে
   - `scene_p01s01.mp4` … → প্রতিটা সিন আলাদা

## লোকালি চালানো

```bash
npm install
pip install edge-tts mutagen
python3 gen_tts.py      # অডিও বানায় (না চালালে ভিডিও নীরব হবে)
npm start               # Remotion Studio
npm run render          # out/manga_full.mp4
npm run render:scenes   # প্রতিটা সিন আলাদা
```

## সংলাপ/বক্তা ঠিক করা

`dialogues.json`-এ প্রতিটা সিনের `lines` এডিট করুন:

```json
{"who": "M", "kind": "say", "text": "Okay."}
```

- `who`: `M` (ছেলে) বা `F` (মেয়ে) — ক্যাপশনের রং/লেবেল ঠিক করে
- `char`: ক্যারেক্টারের আইডি (`kurono`, `izumi`, `boyA`, `teacher`, `girlA` …)। প্রতিটা ক্যারেক্টারের নিজের ফিক্সড ভয়েস `dialogues.json`-এর `characters`-এ আছে, তাই একই ক্যারেক্টারের ভয়েস সবসময় একই থাকে। `char` না থাকলে `detect_chars.py` auto-detect করে (repo secret `ANTHROPIC_API_KEY` লাগে); detect না হলে `boy1`, `boy2`, … / `girl1`, `girl2`, … নম্বর দিয়ে আলাদা ক্যারেক্টার হয় (প্রতি পেজে প্রতিটা সিন নতুন স্পিকার, একই সিনে একই জেন্ডারের পরপর লাইন একই স্পিকার; নম্বর প্রতি পেজে আবার ১ থেকে শুরু, আর একই আইডি = একই ভয়েস)। নতুন ক্যারেক্টার ভয়েস না দিলে লিস্ট থেকে পরের ফাঁকা ভয়েস পায়। ভুল ক্যারেক্টার হলে শুধু `char` বদলান (নতুন ক্যারেক্টার চাইলে `characters`-এ `name`, `who`, `voice`, `espeak` দিয়ে যোগ করুন)
- `kind`: `say` (বাবল) বা `think` (চৌকো থট-বক্স)
- `tts`: (ঐচ্ছিক) উচ্চারণ ঠিক করতে আলাদা টেক্সট
- `sfx`: `BDMP`, `BUZZ`, `SLAM` ইত্যাদি টেক্সট ইফেক্ট
- `fx`: `pulse` (হার্টবিট), `shake`, `buzz`, `flash`
- `motion`: `zoomIn`, `zoomOut`, `panRTL`, `panLTR`, `panDown`, `panUp`

পড়ার ক্রম ডান → বাম (RTL)।

> কিছু থট-বক্সের বক্তা (ছেলে/মেয়ে) ছবি দেখে অনুমান করা, দরকারে `who` বদলান।
