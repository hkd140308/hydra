# 🐉 Hydra: Demo Script (about 7 minutes)

**Live link:** https://hydra-chatbot.vercel.app

Each step shows **what to do** and **what to say**. Times are cumulative. Lines to say are in *italics*.

---

## ✅ Before you present (10 minutes earlier)

- [ ] Open **https://hydra-chatbot.vercel.app** on the laptop you will present from. Sign in with Google so your chats and study packs are there.
- [ ] Open your **Supabase** dashboard once. Free projects pause after about a week of no use; opening it wakes it up.
- [ ] Turn the **sound up** (laptop or speaker). Close other tabs playing audio.
- [ ] Check the mic works: allow microphone permission once by tapping 🎤.
- [ ] Prepare a short **PDF of class notes** (2–5 pages) on the desktop for Study Mode.
- [ ] Make **one study pack in advance** (for example from that PDF) as a backup.
- [ ] Set the theme to **Abyss** and the persona to **Hydra**. In the message box check **Web: Auto** and **Council: Auto**.
- [ ] Keep your **phone** ready with Hydra open (to show it on mobile, or as a backup).
- [ ] Do a **hard refresh** (Ctrl + Shift + R) right before you start, so the intro plays.

> 💡 The free Groq plan allows about 8,000 tokens per minute per model. Don't fire many web searches back to back. If a head is busy, Hydra switches to another one automatically.

---

## 0:00 · The opening (30 s)

**Do:** Refresh the page. Let the **boot counter** run (0 → 100, heads "waking up"). On the gate, click **♪ Enter with sound**.

**Say:**
*"This is Hydra: many heads, one mind. Instead of one AI model, Hydra has three AI 'heads' working together. Watch it wake up."*

(The roar and launch play.)

*"Everything you just heard, the roars and this background music, is generated live in the browser with code. There are no audio files."*

---

## 0:30 · The living creature & the dashboard (45 s)

**Do:** Move the mouse around the creature. Point at the **Token Reactor** on the right. Hover over one **ⓘ**.

**Say:**
*"This 3D Hydra is alive: each neck is one AI model. It follows my cursor, nods when I send, celebrates when it answers, and if I leave it alone for two minutes, it falls asleep."*

*"On the right is the Token Reactor, the token usage box. It shows exactly what every answer costs in tokens, how fast it was, how much of the AI's memory is used, and how much free quota is left. Every number has an explanation."*

---

## 1:15 · Fast answer + live web search (60 s)

**Do:** Type: **"What's the latest news about ISRO? 3 bullets with dates."** and press Enter.

**Say (while it searches):**
*"Most chatbots are stuck at their training date. Hydra decides by itself when it needs the internet. You can see it searching right now."*

**Do:** Point at the numbered citations and the **Sources** chips. Point at the Token Reactor speed (~400–500 tokens/sec).

*"Every fact has a source I can click. And look at the speed, hundreds of tokens per second, because it runs on Groq's special AI chips."*

---

## 2:15 · Council Mode (60 s)

**Do:** Type: **"Should a beginner learn Python or JavaScript first?"**

**Say:**
*"Some questions don't have one right answer. Hydra notices that and calls the Council automatically."*

**Do:** Point at the three cards racing with timers and 1st/2nd/3rd badges, then the **Council verdict**.

*"All three heads answer at the same time, a race. Then a judge reads all three, fixes mistakes, and writes one best answer. At the bottom, the council notes say where the heads disagreed. It's like asking three experts instead of one."*

---

## 3:15 · Live voice call (60 s)

**Do:** Click **🎙 Call**. When it says *Listening…*, say clearly:
**"Hey Hydra, explain black holes in two sentences."**
Then, while it answers, click ✋ (or tap the creature) to **interrupt**, and ask: **"Say it in Hinglish."**
Click the red button to hang up.

**Say:**
*"No typing at all, like a phone call. It hears when I stop talking, answers out loud, and listens again. I can even interrupt it, just like a real conversation."*

> 🛟 **If the room is noisy or the mic fails:** skip to the next section, or use the 🎤 button in the message box instead.

---

## 4:15 · Study Mode (75 s)

**Do:** Open **Study Mode** in the sidebar. Drop your **PDF** (or click your prepared study pack if time is short). Show **Summary → Flashcards** (flip one) **→ Quiz** (answer one, see the XP pop-up) **→ Mind map**.

**Say:**
*"This is the feature built for students like us. I drop in my class notes, a PDF or even photos of handwritten notes, and Hydra turns them into a study pack: a summary, flashcards, a quiz and a mind map."*

*"And it keeps me motivated: I earn XP, keep a daily streak 🔥 and unlock badges."*

> 🛟 **If generation is slow** (free limits): open the study pack you made before the demo.

---

## 5:30 · Build anything: live code preview (45 s)

**Do:** Switch persona to **💻 The Coder**. Type: **"Make a neon calculator website that actually works."**
When the preview opens, click **7 × 6 =**. Click the 📱 phone-size button.

**Say:**
*"Hydra doesn't just write code, it runs it. The calculator it just wrote is working right here, safely sandboxed. I can test it on phone size, download it, or open it in a new tab. Python code gets a Run button too, running real Python inside the browser."*

---

## 6:15 · Make it yours (30 s)

**Do:** Click a different **skin** in the sidebar (e.g. **Crimson Dragon**): the colour wave sweeps the screen. Press **Ctrl + K**, type "persona", show **Create a persona**.

**Say:**
*"It's fully personal: four themes where even the creature and the music change, your own personas with their own voices, and Hydra remembers things about you, like your name and exam dates, across chats."*

**If there is time:** press **Day** to flip the page to daylight. Open **Research Lab** with a report you prepared earlier, tap a number and show the quote behind it. (A new run uses about 6 AI calls and may be slow on the free plan, so don't start one live.)

---

## 6:45 · Closing (15 s)

**Say:**
*"Hydra works on phones too and can be installed like an app. It's built with Next.js, React Three Fiber and Supabase, runs on Groq's free tier, and costs ₹0 to use. Many heads, one mind. Thank you!"*

**Do:** Show it on your phone if there's time.

---

## 🙋 Likely questions (quick answers)

| Question | Answer |
|---|---|
| **Which AI models does it use?** | Three open models on Groq: gpt-oss 120B (Leviathan), Qwen 3.8 27B (Viper, also reads images) and gpt-oss 20B (Sprite). Whisper for speech-to-text, Orpheus for voices. |
| **How is it up to date?** | Groq's built-in browser search. The model decides when a question needs current info, searches, and cites sources. |
| **Is it free?** | Yes. Groq's free plan (100 requests/day per model on our key) and the Supabase and Vercel free plans. The "You saved" tile shows what paid AI would have cost. |
| **Are API keys safe?** | Keys live only in Vercel's server functions (`/api/*`). The browser never sees them. |
| **Is user data secure?** | Supabase row-level security: every user can only read their own chats. Generated code runs in a sandbox with no access to your login. Shared answers are only readable by their exact random link. |
| **How does Council Mode work?** | All three models answer in parallel; a fourth call (the judge) compares the answers, fixes mistakes, can search the web to verify, and writes the final answer plus notes. |
| **How does it read long PDFs on a free plan?** | The PDF is read on your device. Long text is split into parts, condensed by all three heads in parallel, then turned into the study pack. |
| **How did you build the 3D and the music?** | 3D with Three.js (React Three Fiber) and a bloom effect. Music and sound effects are synthesized live with the Web Audio API: oscillators, filters and noise. |
| **What would you add next?** | Premium models (Gemini, Claude, Grok) when credits are available, and image generation. |

---

## 🛟 If something goes wrong

- **"Head is resting" / slow answers:** free rate limit. Wait 30–60 seconds, or turn **Council: Off** to use one head.
- **No sound:** check the volume, then click the music pill in the top bar → ▶.
- **Login not working:** continue as a guest. Everything works without an account.
- **Site not loading:** use the screenshots in the README (`docs/screenshots`) or the phone.
