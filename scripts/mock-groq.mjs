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
