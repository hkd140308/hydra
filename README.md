# 🐉 Hydra — Many heads. One mind.

Hydra is a multi-headed AI chatbot with a living 3D core, multiple voices, personas, English + Hinglish + हिन्दी replies, and a real-time token dashboard. It works on phones and laptops.

## Features

- **3D Hydra orb** (React Three Fiber + bloom) that reacts live: breathes when idle, glows when listening, swirls when thinking and pulses with the voice when speaking
- **🎨 Theme skins**: Abyss, Cyber Neon, Royal Gold, Crimson Dragon; the 3D creature, background, glows and soundtrack all follow, with a colour-wave transition
- **💻 Live code preview**: websites/apps/games Hydra writes run instantly in a sandboxed preview panel (laptop/tablet/phone sizes, console, code tab, download, open in tab); ▶ Run for Python (Pyodide, in the browser) and JavaScript
- **🧠 Memory**: Hydra notices facts you share (or "remember that…") and uses them in every chat; view/forget them anytime
- **🎭 Persona builder**: create your own characters (name, emoji, colour, personality, voice) from templates
- **🐉 Living creature**: nods when you send, shakes on errors, bounces on answers, blinks, and dozes off after 2 idle minutes
- **⌨️ Command palette** (Ctrl/⌘ K): jump to chats, packs, personas, themes, tracks, toggles and actions
- **🏆 Study streaks**: XP, levels, daily streak flame and 10 badges
- **📲 Installable app**: PWA with icons, offline shell, home-screen shortcuts (new chat, voice call, Study Mode)
- **📞 Live Voice Call**: hands-free conversation; automatic speech detection, Whisper transcription, short spoken replies in the persona's AI voice, interrupt, mute, captions, call timer; saved to the chat
- **Cinematic intro** with synthesized deep-sea sound design
- **Live web search** (Groq browser search on gpt-oss): Hydra looks up anything current (news, weather, sports, prices) and shows numbered citations and source chips
- **Council Mode**: all three heads answer in parallel (live race with timers and placings), then a judge head merges the best final answer with council notes
- **📚 Study Mode**: drop a PDF/TXT/MD (read on-device), up to 8 **photos of notes** (even handwritten, read by the vision head), paste notes or type a topic → summary with key terms, 3D flip flashcards with mastery tracking, a scored quiz with explanations and best score, and a mind map. Long documents are condensed in chunks across all heads to fit free-tier limits
- **Share this answer**: one tap creates a public link (`/s/…`) with the question, answer and sources; native share sheet on phones
- **Guided tour** for first-time visitors (replay from Settings) and ⓘ tooltips on every dashboard stat
- **Login & sync** with Supabase: Google or email + password, guest mode, chats, study packs, settings and usage synced across devices (row-level security)
- **Three heads (models)** on Groq: Leviathan (gpt-oss 120B), Viper (Qwen 3.8 27B) and Sprite (gpt-oss 20B), with **auto-switching** when a head is rate-limited
- **Five personas**: Hydra, The Professor, The Coder, The Roaster and The Sage, each with its own voice
- **Languages**: English, Hinglish, हिन्दी
- **Voice**: speak your question (Groq Whisper), hear the answer (Groq Orpheus AI voices or the device's voices, including Hindi)
- **Token Reactor dashboard**: context ring, input/output/thinking split, tokens/sec, first-token latency, chat and daily totals, 7-day chart, live free-quota batteries, and a "would cost" estimate
- **Rich answers**: Markdown, tables, KaTeX math, highlighted code with copy, and Hydra's collapsible "thoughts"
- Chat history with search, edit & resend, regenerate, export to Markdown, and keyboard shortcuts (`/`, `Enter`, `Ctrl/⌘+K`, `Esc`)
- Installable as an app (PWA manifest); honours reduced-motion settings

## Run locally

```bash
npm install
cp .env.example .env.local   # then add your GROQ_API_KEY
npm run dev
```

Open http://localhost:3000.

## Deploy (Vercel)

1. Import this repo at vercel.com/new.
2. Add the environment variable `GROQ_API_KEY` (and optionally `OPENROUTER_API_KEY`, `GEMINI_API_KEY`).
3. Deploy.

API keys live only on the server (`/api/*` routes) and are never sent to the browser.

## Stack

Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · React Three Fiber · Framer Motion · Zustand · Groq API

Live demo: **https://hydra-chatbot.vercel.app**

## Database

Run `supabase/schema.sql` once in the Supabase SQL editor.

## Roadmap

- Optional premium heads when API credits are available
- Optional premium heads (Gemini / Claude / Grok) when API credits are available
