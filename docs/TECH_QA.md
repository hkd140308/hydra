# 🧑‍💻 Hydra: Technical Q&A Prep

Likely technical questions and short, accurate answers. Answers are written so you can say them out loud.

---

## 1. Architecture

**Q: Explain the overall architecture.**
Hydra is a **Next.js 15** app with two parts in one project:
- **Frontend (React 19 + TypeScript):** the UI, 3D creature, music, voice recording, Study Mode.
- **Backend (Next.js API routes on Vercel):** `/api/chat`, `/api/council`, `/api/study`, `/api/memory`, `/api/speak`, `/api/transcribe`. These hold the secret API key and call **Groq**.

**Supabase** handles login and stores chats, study packs and settings. The browser never talks to Groq directly, only to our API routes.

**Q: Why Next.js?**
It gives frontend and backend in one codebase. API routes keep the key secret, and it deploys to Vercel with zero configuration: every GitHub push auto-deploys.

**Q: Why Groq and not OpenAI or Gemini?**
Groq has a **free tier** and is extremely **fast** (about 400–500 tokens/second) because it runs models on its own LPU chips. It also gives us speech-to-text (Whisper), text-to-speech (Orpheus) and a built-in web search tool, all with one key. (Our Gemini key had no free tier available.)

**Q: How does the answer appear word by word (streaming)?**
The API route calls Groq with `stream: true`. Groq sends small chunks (server-sent events). Our server reads them and forwards them to the browser as **NDJSON** (one JSON event per line: text, thinking, web-search steps, token usage). The browser reads the stream with `fetch().body.getReader()` and updates the message once per animation frame, which keeps it smooth.

**Q: Where is data stored?**
- Guests: in the browser's **localStorage** (via Zustand's `persist`).
- Signed-in users: also in **Supabase (PostgreSQL)**, synced across devices.

---

## 2. AI & models

**Q: Which models do you use?**
| Head | Model | Role |
|---|---|---|
| Leviathan | gpt-oss 120B | Main answers, web search, Council judge |
| Viper | Qwen 3.8 27B | Fastest; can read images (photos of notes) |
| Sprite | gpt-oss 20B | Light tasks: memory extraction, study content |
| – | Whisper large v3 turbo | Speech → text |
| – | Orpheus | Text → speech (6 voices) |

**Q: How do you send the conversation to the model?**
Each request has a **system prompt** (persona + language + date + remembered facts + rules) and the chat history. History is capped at the **last 30 messages**, and each message at 24,000 characters, to stay within limits. Temperature is 0.7.

**Q: What's a token / context window? What does the Token Reactor show?**
A token is about ¾ of a word. The model can read about **131k tokens** at once (its context window). Groq returns exact usage for each reply (prompt, completion, reasoning tokens, timing), and we show it live: speed, first-token time, memory used, and the free quota left (read from Groq's `x-ratelimit-*` response headers).

**Q: How does web search work? How does it decide when to search?**
We pass Groq's built-in **`browser_search` tool** to gpt-oss with `tool_choice: "auto"`. The **model itself** decides whether a question needs the internet. Our prompt tells it to search for anything current and to add the current date/year for "latest" questions. The model cites pages with markers like `【1†L5-L9】`, and we convert those into numbered links and source chips.

**Q: How does Council Mode work?**
1. All **three heads answer in parallel** (`Promise.all`), streamed live into three cards.
2. A **judge** (Leviathan) gets all answers, fixes mistakes, can **search the web** to verify, and writes the final verdict plus "council notes".
3. If a head is rate-limited, it waits and **retries once**. If the judge fails, we fall back to the fastest head's answer.

**Q: How does "Council: Auto" decide?**
Instantly, with **no extra AI call**: a set of patterns detects comparisons ("vs", "which is better"), decisions ("should I"), pros & cons, fact checks, proofs/puzzles, ethics (including Hinglish/Hindi phrases), and very long or multi-question messages.

**Q: What does "Ask all three heads" do?**
It sits under the newest normal answer. All three heads answer the same question again without seeing the first answer, and the result appears below it, so the first answer is never lost.

**Q: What happens if the free limit is hit?**
Groq returns HTTP **429**. We automatically try the **next head** (a fallback chain), and for web questions we prefer heads that can browse. The user sees a friendly "resting" message only if all heads are busy.

**Q: How do you handle hallucinations / wrong answers?**
- **Web search** with sources for current facts.
- **Council Mode** cross-checks three models.
- The prompt tells Hydra to say when it's unsure.

It can still be wrong, which is why sources are shown.

**Q: How do custom personas work?**
The user writes a personality. The browser sends it with each request, and the server builds a system prompt from it (length-limited and sanitised). It is stored in the user's settings and synced.

**Q: How does memory work?**
When a message sounds personal ("I am…", "my exam…", "remember that…"; checked with a regex first to save quota), we ask the small model to extract **short facts as JSON**. A filter blocks passwords/OTP/card numbers. Facts are stored in settings and added to the system prompt of every chat. Users can view and delete them.

---

## 3. Voice

**Q: How does voice input work?**
The browser records with **MediaRecorder** (`getUserMedia`). The audio is sent to `/api/transcribe`, which forwards it to **Groq Whisper** and returns text.

**Q: How does the live voice call know when you stop talking?**
**Voice-activity detection** in the browser: we measure loudness (RMS) of the mic every frame with a Web Audio `AnalyserNode`. It **calibrates the room's noise floor** during the first second. Speech starts after ~140 ms above the threshold and ends after ~1.15 s of silence; then we transcribe and answer. Replies are kept short and spoken in the persona's voice, then it listens again. Echo cancellation is on.

**Q: How does text-to-speech work?**
`/api/speak` calls **Groq Orpheus** and returns WAV audio. Groq streams WAV with placeholder size headers, so we **fix the header** on the server (Safari won't play it otherwise). If AI voice fails, we fall back to the device's voices; Hindi always uses the device voice.

**Q: Any phone-specific problems?**
Yes:
- Phones allow sound only after a real tap, so we unlock audio on `touchend`/`click`.
- iPhones mute web audio on silent mode, so we set the audio session to **"playback"**.
- Safari blocks the mic in "playback" mode, so we switch to **"play-and-record"** while the mic is open.

---

## 4. Study Mode

**Q: How do you read PDFs?**
In the **browser** with **PDF.js**, so files aren't uploaded anywhere. Scanned PDFs (images only) are detected and the user is told to use photos instead.

**Q: How do you handle long PDFs with free limits?**
**Chunking:** text over ~14,000 characters is split into ~9,000-character parts (max 9). These are **condensed into notes in parallel, one per head**, so each head's per-minute limit is respected. Then the summary, flashcards, quiz and mind map are generated from the notes.

**Q: How do you get structured data (flashcards, quiz) from the AI?**
We use **JSON mode** (`response_format: { type: "json_object" }`) with a strict format in the prompt, then **validate** every field on the server. Quiz options are **shuffled** so the right answer isn't always in the same position. If the output is malformed, another head retries.

**Q: How do photos of handwritten notes work?**
Photos are **resized in the browser** (max 1600 px, JPEG) and sent to Viper (**Qwen**, a vision model), which transcribes them.

**Q: How do streaks and badges work?**
Events (correct answer, quiz finished, card mastered, pack created) add **XP**. Study days are stored as dates; the **streak** counts consecutive days back from today. Badges unlock when conditions are met. Everything is stored in settings and synced.

---

**Q: How does the exam plan work?**
It is ordinary code, not AI: it spreads unlearned cards, quizzes and reviews over the days left. **Teach back** uses one AI call to compare your explanation with the pack.

---

## 5. Security & data

**Q: How do you stop the research report from making things up?**
Four checks. Claims must carry an exact quote and a link that really was among the search results. Code compares the quote with the page text we received. A **different model** judges whether the quote supports the claim. The final report may only cite numbered claims, and code flags sentences with no citation. It reduces errors; it can't guarantee truth, so weak claims stay visible.

**Q: Can the Workspace agent do something harmful?**
It has six tools and none can send, buy, publish or delete. The plan needs approval, scripts are shown before they run in the browser, and there is a limit on AI calls. Text found on web pages is passed to the model as data, not instructions.

**Q: How is the API key protected?**
It's a **Vercel environment variable** (`GROQ_API_KEY`). It's read only in server routes via `process.env`, never sent to the browser, and never committed: `.env*` is in `.gitignore`.

**Q: The Supabase key is in your code. Isn't that unsafe?**
No. It's the **publishable (anon) key**, designed to be public. Security comes from **Row Level Security** policies: every table has rules like `auth.uid() = user_id`, so each user can only read and write their own rows. Guests have no access to the tables.

**Q: How do share links stay private?**
Share IDs are **random UUIDs**. Nobody can list shares: reading is only possible through a database function, `get_shared_answer(id)`, that returns exactly one share by its ID.

**Q: Generated code runs in your app. Isn't that dangerous?**
It runs inside a **sandboxed iframe without `allow-same-origin`**, so it can't access Hydra's storage, cookies or login. Python runs in **Pyodide inside a Web Worker**, with a 30-second timeout.

**Q: Can answers inject HTML/scripts (XSS)?**
Markdown is rendered with **react-markdown**, which doesn't render raw HTML. We only convert `<br>` into line breaks.

**Q: How does sync work?**
On login we download the user's chats, study packs and settings, **merge** them with guest data (the newer version wins; memories and badges are combined), then upload changes with a short debounce (about 1 second) using `upsert`.

---

## 6. Frontend, 3D & sound

**Q: How did you make the 3D creature?**
With **Three.js via React Three Fiber**:
- The core is a distorted sphere.
- Each neck is a **Bézier curve** drawn with ~42 instanced spheres (one draw call per neck), animated every frame from the current state (idle, listening, thinking, speaking, sleeping).
- A **Bloom** post-processing effect adds the glow.
- The canvas is rendered on black and blended with `mix-blend-mode: screen`, so only the glow shows.

**Q: How is the music made without audio files?**
With the **Web Audio API**: oscillators (pads, arpeggios, bass), filtered noise (drums, rain), a delay for echo, and a compressor. A **look-ahead scheduler** queues notes ~250 ms ahead so the rhythm stays steady. The welcome roar is a sub boom, a noise whoosh, three distorted saw-wave "roars" panned left/centre/right, and a chord.

**Q: How do themes work?**
Colours are **CSS variables**. Each theme overrides them on `<html data-theme="…">`, and the 3D/canvas code reads the same palette from `theme.ts`.

**Q: How do you manage state?**
**Zustand** stores: chats/settings (persisted), live state (orb mode, audio level), study packs, music, UI dialogs.

**Q: Performance on phones?**
- 3D pixel ratio is capped.
- Heavy components load lazily (`next/dynamic`).
- Streamed text updates once per frame.
- Tilt/cursor effects are off on touch devices.
- `prefers-reduced-motion` is respected.

**Q: What is the PWA part?**
A **web app manifest** (icons, shortcuts) plus a **service worker** that caches the app shell and static files, so it can be **installed** and opens offline. API calls are never cached.

---

## 7. Deployment & limits

**Q: How is it deployed?**
Code on **GitHub** → **Vercel** builds and deploys automatically on every push. API routes run as serverless functions (up to 60 s each).

**Q: What are the limitations?**
- **Free tiers:** Groq currently allows our key 100 requests/day and 8,000 tokens/minute **per model**, and web search uses many tokens. Supabase pauses after a week idle.
- **Shared quota:** there's no per-user rate limiting, so heavy use by many people would hit the shared limit.
- **Accuracy:** AI answers can still be wrong, which is why sources are shown.
- **Testing:** there are no automated unit tests yet; testing was done end-to-end in a real browser (Playwright).

**Q: How would you scale it?**
- Move to Groq's paid tier, or add more providers (Gemini, Claude, OpenRouter): the provider list already supports this.
- Add per-user rate limits.
- Cache common answers.
- Add automated tests and monitoring.

**Q: How much does it cost to run?**
₹0 today: Groq, Supabase and Vercel free tiers. The "You saved" tile estimates what paid models would have cost.

---

## 8. About the build

**Q: How did you build it / did you use AI?**
Answer **honestly**: for example, *"I planned the features, made the design decisions, set up the accounts (Groq, Vercel, Supabase, Google), and tested everything. I used Claude Code as an AI coding assistant to write and debug the code with me."*

Being upfront about AI assistance matters in academic work. Check your course's rules, and know the main parts well enough to explain them (this sheet helps).

**Q: What was the hardest part?**
Good examples:
- **Phone audio and the microphone on Safari:** silent mode vs mic permission needed different audio-session modes.
- **Staying within free API limits:** chunking PDFs across three models, plus the fallback chain.
- **Making the 3D creature react to the voice** in real time.

**Q: What would you add next?**
Premium models when credits are available, image generation, automated tests, and per-user usage limits.
