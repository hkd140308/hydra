"use client";

import { create } from "zustand";

export interface Block {
  lang: string;
  code: string;
}

const FENCE = /```([\w+#.-]*)[^\n]*\n([\s\S]*?)```/g;

export function extractBlocks(md: string): Block[] {
  const out: Block[] = [];
  for (const m of md.matchAll(FENCE)) out.push({ lang: (m[1] || "").toLowerCase(), code: m[2] });
  return out;
}

const isHtml = (l: string) => l === "html" || l === "htm" || l === "xml" || l === "svg";
const isCss = (l: string) => l === "css" || l === "scss";
const isJs = (l: string) => l === "js" || l === "javascript" || l === "jsx" || l === "mjs";

/** Can this answer be shown as a live web page? */
export function isPreviewable(md: string): boolean {
  const b = extractBlocks(md);
  return b.some((x) => isHtml(x.lang) || (x.lang === "" && /<(html|body|div|canvas|svg)[\s>]/i.test(x.code)));
}

/** Reports console output and errors from inside the sandbox to Hydra. */
const BRIDGE = `<script>
(function(){
  // The sandbox has no real storage: give pages an in-memory one so apps that save data still run.
  ['localStorage','sessionStorage'].forEach(function(name){
    try{ window[name].length; }catch(e){
      var d={}; var mem={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},setItem:function(k,v){d[k]=String(v)},removeItem:function(k){delete d[k]},clear:function(){d={}},key:function(i){return Object.keys(d)[i]||null}};
      Object.defineProperty(mem,'length',{get:function(){return Object.keys(d).length}});
      try{ Object.defineProperty(window,name,{value:mem,configurable:true}); }catch(_){}
    }
  });
  var send=function(level,args){try{parent.postMessage({__hydra:1,level:level,text:Array.prototype.map.call(args,function(a){try{return typeof a==='object'?JSON.stringify(a,null,1):String(a)}catch(e){return String(a)}}).join(' ')},'*')}catch(e){}};
  ['log','info','warn','error','debug'].forEach(function(k){var o=console[k];console[k]=function(){send(k,arguments);o&&o.apply(console,arguments)}});
  window.addEventListener('error',function(e){send('error',[e.message+(e.lineno?' (line '+e.lineno+')':'')])});
  window.addEventListener('unhandledrejection',function(e){send('error',['Unhandled promise: '+(e.reason&&e.reason.message||e.reason)])});
})();
</script>`;

/** Combine an answer's HTML/CSS/JS blocks into one runnable document. */
export function buildDocument(md: string): string {
  const blocks = extractBlocks(md);
  const html = blocks.find((b) => isHtml(b.lang) || (b.lang === "" && /<(html|body|div|canvas|svg)[\s>]/i.test(b.code)))?.code ?? "";
  const css = blocks.filter((b) => isCss(b.lang)).map((b) => b.code).join("\n");
  const js = blocks.filter((b) => isJs(b.lang)).map((b) => b.code).join("\n;\n");
  let doc = html.trim();
  if (!/<html[\s>]/i.test(doc)) {
    doc = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>${doc}</body></html>`;
  }
  const head = BRIDGE + (css ? `<style>${css}</style>` : "");
  doc = /<head[^>]*>/i.test(doc) ? doc.replace(/<head[^>]*>/i, (m) => m + head) : doc.replace(/<html[^>]*>/i, (m) => m + "<head>" + head + "</head>");
  if (js) doc = /<\/body>/i.test(doc) ? doc.replace(/<\/body>/i, `<script>${js}<\/script></body>`) : doc + `<script>${js}<\/script>`;
  return doc;
}

/** A plain JS snippet wrapped so it runs in the sandbox and prints to the console. */
export function jsRunnerDocument(code: string): string {
  return `<!doctype html><html><head>${BRIDGE}</head><body><script>
(async()=>{try{
${code}
}catch(e){console.error(e&&e.message||e)}finally{setTimeout(()=>parent.postMessage({__hydra:1,level:'done',text:''},'*'),50)}})();
<\/script></body></html>`;
}

/** Guess a title for the preview from <title> or the first heading. */
export function guessTitle(md: string): string {
  const doc = extractBlocks(md).find((b) => isHtml(b.lang))?.code ?? "";
  return (/<title>([^<]{1,60})<\/title>/i.exec(doc)?.[1] ?? /<h1[^>]*>([^<]{1,60})</i.exec(doc)?.[1] ?? "Live preview").trim();
}

// ───────────────────────── preview panel state ─────────────────────────

export interface ConsoleLine {
  level: string;
  text: string;
}

interface PreviewState {
  open: boolean;
  msgId: string | null;
  doc: string;
  source: string; // the assistant message (for the Code tab)
  title: string;
  version: number; // bump to reload
  console: ConsoleLine[];
  show: (msgId: string, markdown: string) => void;
  close: () => void;
  reload: () => void;
  log: (l: ConsoleLine) => void;
}

export const usePreview = create<PreviewState>((set) => ({
  open: false,
  msgId: null,
  doc: "",
  source: "",
  title: "",
  version: 0,
  console: [],
  show: (msgId, markdown) =>
    set((s) => ({ open: true, msgId, doc: buildDocument(markdown), source: markdown, title: guessTitle(markdown), version: s.version + 1, console: [] })),
  close: () => set({ open: false }),
  reload: () => set((s) => ({ version: s.version + 1, console: [] })),
  log: (l) => set((s) => ({ console: [...s.console.slice(-199), l] })),
}));

/**
 * Open a page in a new tab safely: the generated code still runs inside a sandboxed frame,
 * so it can never touch Hydra's storage or your login.
 */
export function openInNewTab(doc: string, title: string) {
  const w = window.open("", "_blank");
  if (!w) return;
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
  w.document.write(
    `<!doctype html><title>${title.replace(/</g, "")} · Hydra preview</title><style>html,body{margin:0;height:100%;background:#fff}iframe{border:0;width:100%;height:100%}</style><iframe sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock allow-popups" srcdoc="${esc(doc)}"></iframe>`,
  );
  w.document.close();
}

// ───────────────────────── Python (Pyodide in a Web Worker) ─────────────────────────

const PYODIDE = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/";
const WORKER = `
let py = null;
async function boot(){ if(!py){ importScripts("${PYODIDE}pyodide.js"); py = await loadPyodide({ indexURL: "${PYODIDE}" }); } return py; }
onmessage = async (e) => {
  const { id, code } = e.data;
  try {
    postMessage({ id, type: "status", text: py ? "Running…" : "Loading Python (first run takes a few seconds)…" });
    const p = await boot();
    p.setStdout({ batched: (s) => postMessage({ id, type: "out", text: s }) });
    p.setStderr({ batched: (s) => postMessage({ id, type: "err", text: s }) });
    try { await p.loadPackagesFromImports(code); } catch (_) {}
    const r = await p.runPythonAsync(code);
    if (r !== undefined && r !== null) postMessage({ id, type: "out", text: String(r) });
    postMessage({ id, type: "done" });
  } catch (err) {
    postMessage({ id, type: "err", text: String(err && err.message || err) });
    postMessage({ id, type: "done", text: "failed" });
  }
};`;

let worker: Worker | null = null;
let runId = 0;

/** Calls back with output as it comes. "done" carries "failed" if the script raised an error or timed out. */
export function runPython(code: string, on: (type: "status" | "out" | "err" | "done", text: string) => void, timeoutMs = 30_000) {
  if (!worker) worker = new Worker(URL.createObjectURL(new Blob([WORKER], { type: "text/javascript" })));
  const id = ++runId;
  const w = worker;
  let finished = false;
  const timer = setTimeout(() => {
    if (finished) return;
    finished = true;
    w.terminate();
    worker = null; // next run starts a fresh Python
    on("err", `Stopped after ${timeoutMs / 1000}s (infinite loop or waiting for input()?)`);
    on("done", "failed");
  }, timeoutMs);
  const handler = (e: MessageEvent) => {
    if (e.data.id !== id || finished) return;
    on(e.data.type, e.data.text ?? "");
    if (e.data.type === "done") {
      finished = true;
      clearTimeout(timer);
      w.removeEventListener("message", handler);
    }
  };
  w.addEventListener("message", handler);
  w.postMessage({ id, code });
  return () => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    w.terminate();
    worker = null;
    on("err", "Stopped.");
    on("done", "");
  };
}
