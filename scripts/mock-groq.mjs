// A stand-in for Groq, for testing without a key or using up quota:
//   node scripts/mock-groq.mjs
//   GROQ_API_KEY=test GROQ_BASE_URL=http://127.0.0.1:4010 npm run dev
import http from "node:http";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const json = (res, o, status = 200) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(o));

function wav(seconds = 1.2, rate = 8000) {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.sin((i / rate) * 440 * 6.283) * 3000, 44 + i * 2);
  return b;
}

const PAGE = "Here is a page.\n\n```html\n<!doctype html><html><head><title>Mock app</title></head><body><h1>Mock app</h1><script>document.body.dataset.ok='1';console.log('preview ran')</script></body></html>\n```";

const CODE = "```python\nprint(6*7)\n```\n\n```js\nconsole.log('js', 6*7)\n```";

// One object that satisfies every Study Mode section.
const STUDY = {
  title: "Mock topic",
  summary_md: "Opening line.\n\n### Basics\n- **Term** one\n- Term two",
  key_terms: [{ term: "Term", meaning: "A mock meaning." }],
  cards: [1, 2, 3, 4].map((n) => ({ front: `Card ${n}?`, back: `Answer ${n}.` })),
  questions: [1, 2, 3, 4].map((n) => ({ question: `Question ${n}?`, options: ["right", "wrong a", "wrong b", "wrong c"], answer: 0, explanation: "Because." })),
  root: { label: "Mock topic", children: [{ label: "Branch A", children: [{ label: "Leaf 1" }] }, { label: "Branch B", children: [{ label: "Leaf 2" }] }] },
};

// Research Lab and Workspace steps, chosen by what the system prompt asks for.
const QUOTE = "Practice testing improved final exam scores by about half a letter grade in the students who used it";
const PAGE_TEXT = `Study methods compared. ${"Background text about the study design and the students who took part. ".repeat(12)}${QUOTE}. More text follows here.`;
const LAB = [
  [/You plan web research/, () => ({ questions: ["What does research say about practice testing?", "How large is the effect on exam scores?", "What evidence is there against it?"] })],
  [/strict fact checker/, (ask) => ({ verdicts: [...ask.matchAll(/ITEM (\d+)/g)].map((m, i) => ({ n: Number(m[1]), verdict: i % 3 === 1 ? "partly" : "supported", why: "Mock check of the quote." })) })],
  [/You write short research reports/, (ask) => { const n = [...ask.matchAll(/^\[(\d+)\]/gm)].map((m) => m[1]); return `Practice testing helps most students remember more [${n[0]}].\n\n### What the studies found\n\n- Scores rose by about half a letter grade in one group [${n.at(-1)}].\n- This sentence has no citation at all so the audit should flag it.\n\n### What this doesn't settle\n\nIt is unclear how long the effect lasts [${n[0]}].`; }],
  [/You plan work for an AI assistant/, () => ({ title: "Exam revision kit", note: "", steps: [{ title: "Check what Hydra knows", tool: "recall", input: "exam dates" }, { title: "Find proven study methods", tool: "search", input: "evidence-based study methods" }, { title: "Work out hours per day", tool: "python", input: "split 30 hours over 10 days" }, { title: "Write the revision plan", tool: "write", input: "a one-page plan" }] })],
  [/Search the live web and report/, () => "Practice testing works well ([Study methods](https://example.org/methods))."],
  [/You write finished documents/, () => "# Revision plan\n\nThree hours a day for ten days.\n\n## Week one\n\n- Practice testing daily\n\n## Week two\n\n- Mixed papers"],
  [/Write one short Python 3 script/, () => ({ code: "hours = 30\ndays = 10\nprint(f'{hours/days:.1f} hours a day')", explain: "Splits the hours evenly." })],
  [/You edit one part of a document/, () => "## Week one\n\n- Practice testing every morning"],
  [/Compare answers to the same question/, () => ({ agree: ["All heads say it depends on the goal."], disagree: [{ topic: "Which to learn first", positions: [{ head: "leviathan", says: "Start with Python." }, { head: "viper", says: "Start with JavaScript." }] }] })],
  [/explained this topic from memory/, () => ({ score: 62, got: ["The main idea"], missed: ["The second branch"], wrong: [{ said: "It is always true", actually: "It has exceptions" }], next: "Reread the second section and try again." })],
];
let searches = 0;

http
  .createServer(async (req, res) => {
    if (req.method !== "POST") return res.end("mock Groq is running");
    let raw = "";
    for await (const c of req) raw += c.toString("latin1");
    if (req.url.endsWith("/audio/speech")) return res.writeHead(200, { "content-type": "audio/wav" }).end(wav());
    if (req.url.endsWith("/audio/transcriptions")) return json(res, { text: "What is a black hole?" });
    const body = JSON.parse(Buffer.from(raw, "latin1").toString("utf8"));
    const ask = String(body.messages.at(-1).content);
    if (!body.stream) {
      const sys = String(body.messages[0].content);
      if (/limit-me/.test(ask)) return res.writeHead(429, { "content-type": "application/json", "retry-after": "2" }).end(JSON.stringify({ error: { message: "Rate limit in organization `org_TEST`" } }));
      await sleep(250);
      if (/You collect evidence/.test(sys)) {
        const k = ++searches;
        const claims = [
          { claim: `Practice testing raised exam scores in study ${k}.`, quote: QUOTE, url: `https://example.org/study-${k}`, title: `Study ${k}`, date: "2025-03-01" },
          { claim: `A made-up finding number ${k}.`, quote: "These words were never on the page that was opened", url: `https://example.org/study-${k}`, title: `Study ${k}`, date: "" },
        ];
        return json(res, { choices: [{ message: { content: JSON.stringify({ claims }), executed_tools: [{ index: 0, type: "browser_search", arguments: '{"query":"practice testing"}', search_results: { results: [{ url: `https://example.org/study-${k}`, title: `Study ${k}`, content: "snippet" }] } }, { index: 1, type: "browser.open", output: PAGE_TEXT, search_results: { results: [{ url: `https://example.org/study-${k}`, title: `Study ${k}` }] } }] } }], usage: { prompt_tokens: 900, completion_tokens: 120 } });
      }
      const lab = LAB.find(([re]) => re.test(sys));
      if (lab) {
        const out = lab[1](ask);
        return json(res, { choices: [{ message: { content: typeof out === "string" ? out : JSON.stringify(out) } }], usage: { prompt_tokens: 500, completion_tokens: 80 } });
      }
      if (/exam prep/.test(String(body.messages[0].content))) return json(res, { choices: [{ message: { content: JSON.stringify(STUDY) } }], usage: {} });
      return json(res, { choices: [{ message: { content: JSON.stringify({ facts: /\bmy\b|\bI\b/.test(ask) ? ["User has a DSA exam on Monday."] : [], replaces: [] }) } }], usage: {} });
    }
    if (/limit-me/.test(ask)) return json(res, { error: { message: "Rate limit in organization `org_TEST`" } }, 429);
    res.writeHead(200, { "content-type": "text/event-stream", "x-ratelimit-limit-requests": "100", "x-ratelimit-remaining-requests": "88", "x-ratelimit-limit-tokens": "8000", "x-ratelimit-remaining-tokens": "7000" });
    const send = (o) => res.write(`data: ${JSON.stringify(o)}\n\n`);
    if (body.reasoning_effort) send({ choices: [{ delta: { reasoning: "Thinking it through. " } }] });
    const text = /build/i.test(ask) ? PAGE : /run-me/.test(ask) ? CODE : `Mock answer from **${body.model}**. ` + "This sentence streams word by word. ".repeat(/long/i.test(ask) ? 60 : 3) + "Euler: $e^{i\\pi}+1=0$.";
    for (const w of text.match(/\S+\s*/g)) {
      send({ choices: [{ delta: { content: w } }] });
      await sleep(12);
      if (/cut-me/.test(ask)) return res.destroy();
    }
    send({ choices: [], usage: { prompt_tokens: 600, completion_tokens: 60, completion_time: 0.2 } });
    res.end("data: [DONE]\n\n");
  })
  .listen(4010, "127.0.0.1", () => console.log("mock Groq on http://127.0.0.1:4010"));
