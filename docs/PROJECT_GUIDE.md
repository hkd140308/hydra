# 🐉 Hydra: Project Guide (for future changes)

## Where everything lives

| What | Where | Notes |
|---|---|---|
| Code | https://github.com/hkd140308/hydra | Every push to `main` redeploys the live site automatically |
| Live site | https://hydra-chatbot.vercel.app | Vercel project **hydra** |
| AI key | Vercel → hydra → Settings → Environment Variables → `GROQ_API_KEY` | From https://console.groq.com/keys. Never commit it |
| Database + login | Supabase project **hydra** (`axmiacootemjwwdrdhtg`) | Tables: `chats`, `user_settings`, `study_decks`, `shared_answers` |
| Google sign-in | Google Cloud → Google Auth Platform → Clients → *Hydra Web* | Client ID/secret are pasted in Supabase → Authentication → Providers → Google |
| Supabase URL + publishable key | `src/lib/supabase.ts` | Public by design (protected by row-level security) |

**Keep privately (not in the code):** Groq API key, Supabase database password, Google Client Secret.

> ⚠️ Free Supabase projects pause after about a week with no visits. Open the Supabase dashboard to wake it up (especially before a demo).

## Run it on your laptop

1. Install Node.js 20+ from nodejs.org.
2. In the project folder:
   ```bash
   npm install
   ```
3. Create a file `.env.local` with:
   ```
   GROQ_API_KEY=your_gsk_key_here
   ```
4. Start it:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000.
5. Before pushing changes, check that it builds:
   ```bash
   npm run build
   ```

## Folder map

```
src/
  app/
    page.tsx              entry page
    layout.tsx            <head>, fonts, app metadata
    globals.css           colours, themes (CSS variables), effects
    privacy/page.tsx      what is stored and where; update it when that changes
    s/[id]/page.tsx       public "shared answer" page
    api/
      chat/               normal chat (streaming, web search, voice-call mode)
      council/            Council Mode (3 heads + judge)
      study/              Study Mode generation (summary, cards, quiz, mind map, photo reading)
      lab/                Research Lab, Workspace, Canvas edits, Council comparison
      memory/             extracts facts to remember
      speak/              AI voices (text → speech)
      transcribe/         speech → text (Whisper)
  components/
    HydraApp.tsx          main layout, ties everything together
    HydraOrb.tsx          the 3D three-headed creature
    Intro.tsx             boot screen + gate + launch animation
    Composer.tsx          message box, Web/Council toggles, Call & mic buttons
    MessageItem.tsx       one chat message (sources, share, live-preview card)
    CouncilPanel.tsx      Council race cards
    TokenHUD.tsx          Token Reactor dashboard
    TopBar.tsx, Sidebar.tsx
    VoiceCall.tsx         live voice call screen
    PreviewPanel.tsx      live code preview; CodeRunner.tsx = ▶ Run for Python/JS
    MusicPlayer.tsx       soundtrack player
    ThemePicker.tsx       theme swatches/cards + colour wave
    PersonaBuilder.tsx, MemoryDialog.tsx, CommandPalette.tsx, Tour.tsx, Toasts.tsx
    SettingsDialog.tsx, AuthDialog.tsx, AbyssBackground.tsx, Markdown.tsx
    lab/                  ResearchView, WorkspaceView, MemoryView, CanvasPanel, bits (shared buttons etc.)
    PhoneNav.tsx          bottom bar on phones, and the list of pillars
    Onboarding.tsx, DisagreementMap.tsx
    study/                Study Mode screens (StudyView, Flashcards, Quiz, MindMap, ProgressCard, ExamTools)
  lib/
    models.ts             the AI "heads" (which models, colours, prices)
    personas.ts           built-in personas, languages, system prompt
    llm.ts                streaming engine + web-search rules
    engine.ts             sends messages from the browser, streams replies
    store.ts              saved state (chats, settings)
    sync.ts               Supabase sync
    view.ts               which page is open (/?view=research and so on)
    lab.ts                saved research, missions and documents
    research.ts, evidence.ts   the research run; checking quotes and citations
    mission.ts            Workspace steps, approval and budget
    memoryGraph.ts, exam.ts    memory spaces and links; exam plan
    complete.ts           server helper for one-shot AI calls with fallback
    theme.ts              theme colours for 3D/canvas
    music.ts              generative soundtrack + welcome roar
    sfx.ts                small sound effects
    voice.ts              speaking & recording
    study.ts, progress.ts study packs, XP/streaks/badges
    memory.ts, code.ts, share.ts, pwa.ts, auth.ts, supabase.ts, ...
public/                   logo, app icons, manifest, service worker (sw.js)
supabase/schema.sql       database tables + security rules (safe to run again)
docs/                     demo script, screenshots, this guide
```

## Common changes (where to edit)

| I want to… | Edit |
|---|---|
| Change a persona's personality or starter questions | `src/lib/personas.ts` → `PERSONAS` |
| Add a new built-in persona | Add an entry to `PERSONAS` in `src/lib/personas.ts` |
| Change which AI models are used | `src/lib/models.ts` → `HEADS` (model id from https://console.groq.com/docs/models) |
| Change Hydra's general behaviour/rules | `BASE` in `src/lib/personas.ts`; web rules in `src/lib/llm.ts` |
| Change colours / add a theme | `src/app/globals.css` (`html[data-theme=…]`) **and** `src/lib/theme.ts` |
| Change the day colours | `html[data-mode="day"]` in `src/app/globals.css`. Use the variables, not fixed colours, in components |
| Add a Workspace tool | `TOOLS` and `runStep` in `src/lib/mission.ts`, and the tool list in `src/app/api/lab/route.ts`. Keep anything risky behind approval |
| Change or add music tracks | `TRACKS` in `src/lib/music.ts` (chords are MIDI note numbers) |
| Change the welcome sound | `playWelcome()` in `src/lib/music.ts` |
| Change the intro text / boot lines | `BOOT_LINES` and text in `src/components/Intro.tsx` |
| Change voices | `src/lib/voices.ts`; default voice per persona in `personas.ts` |
| Change badges or XP rules | `BADGES` and `XP` in `src/lib/progress.ts` |
| Change the creature's shape/motion | `src/components/HydraOrb.tsx` |
| Change the site title / description | `src/app/layout.tsx` and `public/manifest.webmanifest` |

## Deploying a change

1. Edit the code.
2. Commit and push to `main` on GitHub (or edit directly on github.com and click **Commit changes**).
3. Vercel rebuilds automatically in about 1–2 minutes. Check **Vercel → Deployments** if something fails.

## If you set up a new Supabase project

1. Create the project, then open SQL Editor → paste and run `supabase/schema.sql`.
2. Put the new Project URL and publishable key in `src/lib/supabase.ts` (or as `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in Vercel).
3. Authentication → URL Configuration: Site URL `https://hydra-chatbot.vercel.app`, Redirect URL `https://hydra-chatbot.vercel.app/**`.
4. For Google sign-in: add the new `https://<project>.supabase.co/auth/v1/callback` to the Google client's redirect URIs.

## After updating to version 2

Run `supabase/schema.sql` again in the SQL Editor (it is safe to repeat). It adds the `lab_items` table. Until then research, missions and documents stay on the device they were made on; everything else syncs as before.

## Testing without using up Groq quota

- `npm test` runs the API, sync and storage tests. `npm run typecheck` and `npm run lint` check the code.
- `node scripts/mock-groq.mjs` starts a stand-in for Groq. In a second terminal, run `GROQ_API_KEY=test GROQ_BASE_URL=http://127.0.0.1:4010 npm run dev`. Never set `GROQ_BASE_URL` on Vercel.
- The API allows each visitor a fixed number of calls per minute (`LIMITS` in `src/lib/guard.ts`) and refuses calls from other websites. The count is kept separately by each server copy, so it slows abuse but does not fully stop it.

## Free-plan limits to remember

- **Groq:** our key currently gets 100 requests/day and 8,000 tokens/minute **per model** (seen in Groq's response headers in Dec 2026; check https://console.groq.com/docs/rate-limits). Web searches use many tokens; Hydra switches heads automatically when one is busy. A research run uses about 6 calls and a mission about 1 per step.
- **Supabase:** pauses after about 1 week idle (one click to resume).
- **Vercel Hobby:** plenty for a student project.
