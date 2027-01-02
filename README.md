<div align="center">

# 🐉 Hydra

### Many heads. One mind.

A futuristic, multi-headed AI companion with a living 3D creature, voice calls, live web search, a debating **Council** of AI models, **Study Mode**, live code preview and a real-time token dashboard. Works on phones and laptops, in English, Hinglish and हिन्दी.

**[▶ Try it live: hydra-chatbot.vercel.app](https://hydra-chatbot.vercel.app)** · [Demo script](docs/DEMO_SCRIPT.md) · [Project guide](docs/PROJECT_GUIDE.md) · [Technical Q&A](docs/TECH_QA.md)

![Hydra intro](docs/screenshots/01-intro.jpg)

</div>

---

## ✨ Highlights

| | |
|---|---|
| 🐉 **Living 3D Hydra** | A glowing core with three serpent heads (one per AI model) that breathe, look at your cursor, nod, shake, celebrate, fall asleep and wake up |
| 🔬 **Research Lab** | A question becomes a report where every claim carries its quote and source, a second model checks each quote, and unsourced sentences are flagged |
| 🧭 **Workspace** | Give a goal, edit and approve the plan, watch it run. Pause, retry or skip any step; no script runs until you have read it |
| 🗂️ **Memory** | See, correct, pin or delete everything Hydra knows, as a list or a graph, and wall off topics in separate spaces |
| 🌐 **Live web search** | Hydra decides by itself when to search, then answers with numbered citations and sources |
| ⚔️ **Council Mode** | Three models answer at once in a live race; a judge merges the best answer. *Council: Auto* calls it for comparisons, decisions and tricky questions |
| 📞 **Live voice call** | Hands-free conversation with speech detection, AI voices, interrupt, captions |
| 📚 **Study Mode** | PDF, photos of notes, pasted notes or a topic → summary, 3D flashcards, quiz, mind map |
| 🏆 **Streaks & badges** | XP, levels, daily streak flame and 10 badges |
| 💻 **Live code preview** | Websites, apps and games Hydra writes run instantly in a sandbox; ▶ Run for Python & JS |
| 🧠 **Memory & personas** | Remembers facts about you; build your own persona with its own voice |
| 🎨 **4 theme skins, day and night** | Abyss, Cyber Neon, Royal Gold, Crimson Dragon, each with its own soundtrack and a daylight version |
| ⚡ **Usage panel** | Live tokens, speed, thinking, memory used, free quota, "you saved" |

---

## 📸 Screenshots

### Welcome & live web search
![Welcome screen](docs/screenshots/02-welcome.jpg)
![Live web search with sources](docs/screenshots/03-web-search.jpg)

### Council Mode: three heads race, a judge decides
![Council Mode](docs/screenshots/04-council.jpg)

### Live voice call
![Voice call](docs/screenshots/05-voice-call.jpg)

### Live code preview & in-browser Python
![A calculator Hydra built, running live](docs/screenshots/06-live-preview.jpg)
![Python running in the browser](docs/screenshots/07-python-run.jpg)

### Study Mode
![Study pack summary](docs/screenshots/08-study-summary.jpg)
![Mind map](docs/screenshots/09-mind-map.jpg)
![Quiz with XP and badges](docs/screenshots/10-quiz-badges.jpg)
![Streaks, levels and badges](docs/screenshots/11-streaks.jpg)

### Personas, memory & command palette
![Persona builder](docs/screenshots/12-persona-builder.jpg)
![Hydra's memory](docs/screenshots/13-memory.jpg)
![Command palette](docs/screenshots/14-command-palette.jpg)

### Four skins
![Abyss, Cyber Neon, Royal Gold, Crimson Dragon](docs/screenshots/15-themes.jpg)

### On your phone
![Phone screens](docs/screenshots/16-phone.jpg)

---

## 🧩 All features

**Chat & intelligence**
- Three heads on Groq: **Leviathan** (gpt-oss 120B, deep thinker), **Viper** (Qwen 3.8 27B, fastest, can read images), **Sprite** (gpt-oss 20B), with automatic switching when one is rate-limited
- **Web: Auto**: searches the web by itself for anything current; freshness-aware (adds dates, prefers newest sources)
- **Council: Auto / All 3 / Off**, plus **Ask all three heads** under a normal answer for a second opinion: parallel answers with timers and placings, a judge merges and fact-checks (and can search the web)
- Five personas (Hydra, The Professor, The Coder, The Roaster, The Sage) + your own from the **persona builder**
- **Memory** of facts you share (or "remember that…"), editable in a memory manager, never stores secrets
- Replies in English, Hinglish or हिन्दी; Markdown, tables, KaTeX math, highlighted code, Hydra's collapsible "thoughts"
- Edit & resend, regenerate, export, **share answer** as a public link

- **Private chats**: not saved, synced or used for memory
- **Where the heads disagree**: after a Council answer, one tap lays out the differences
- Each answer shows which memories it was given

**Research, Workspace and Canvas**
- Research: editable sub-questions, pause and resume, reject a claim and rewrite, check again later and see what changed, export, turn into a study pack
- Workspace steps: web search, research, writing, Python in your browser, study pack, memory. A limit on AI calls per mission. It runs while Hydra is open; closing the tab pauses it
- **Canvas**: documents beside the chat, AI changes one section at a time, earlier versions kept, Markdown export

**Voice**
- 🎤 Speak your question (Groq Whisper) · 🔊 hear answers in 6 AI voices (Groq Orpheus) or device voices incl. Hindi
- 📞 **Live voice call**: speech detection with noise calibration, short spoken replies, interrupt, mute, captions, timer

**Study**
- Upload PDF/TXT/MD (read on-device) or up to 8 photos of notes (even handwritten), paste notes, or type a topic
- Summary with key terms · 3D flip flashcards with mastery · scored quiz with review · mind map
- Long documents condensed in chunks across all heads to fit free limits
- **Exam plan**: a day-by-day plan up to your exam date · **Teach back**: explain it in your words and see what you missed
- XP, levels, daily streak, 10 badges, synced to your account

**Build**
- Live preview panel for generated websites/apps/games: sandboxed, device sizes, console, code view, download, open in new tab
- ▶ Run for Python (Pyodide in a web worker) and JavaScript

**Look & feel**
- Flat, quiet design where colour means which head is speaking: Leviathan blue, Viper green, Sprite orange
- A 3D Hydra that grows its three heads, reacts while it thinks and talks, and a synthesized dragon-roar welcome sound
- 5 original generative soundtracks with a now-playing player
- 4 themes, each for day and night · button tap sounds (can be turned off)
- Guided tour, ⓘ tooltips, command palette (Ctrl/⌘ K), installable app (PWA, offline shell, shortcuts)

**Accounts**
- Supabase login (Google or email + password) with guest mode; chats, study packs, research, missions, documents, settings, memory and progress sync across devices (row-level security)
- Download all your data, erase everything, and a plain-language [privacy page](src/app/privacy/page.tsx)

---

## 🛠 Tech stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · React Three Fiber + postprocessing · Framer Motion · Zustand · Web Audio · Pyodide · Supabase · Groq API · Vercel

```
Browser (Next.js + 3D + Web Audio)
   │  /api/chat · /api/council · /api/study · /api/memory · /api/speak · /api/transcribe
   ▼
Vercel serverless routes (API keys stay here) ──► Groq: gpt-oss 120B / 20B, Qwen 3.8, Whisper, Orpheus
   │
   └──► Supabase: auth + chats, study packs, settings (row-level security)
```

## 🚀 Run locally

```bash
npm install
cp .env.example .env.local   # add GROQ_API_KEY
npm run dev
```

Open http://localhost:3000.

## ☁️ Deploy (Vercel)

1. Import this repo at vercel.com/new.
2. Add the environment variable `GROQ_API_KEY`.
3. Deploy. Then run `supabase/schema.sql` once in the Supabase SQL editor for login, sync and share links.

API keys live only on the server (`/api/*` routes) and are never sent to the browser.

## 🗺 Roadmap

- Optional premium heads (Gemini / Claude / Grok) when API credits are available
- Image generation
