"use client";

import { createContext, memo, useContext, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import rehypeHighlight from "rehype-highlight";
import { Check, Copy, Eye } from "lucide-react";
import { usePreview } from "@/lib/code";
import { RUNNABLE, useRunner } from "./CodeRunner";

/** The message this markdown belongs to (lets HTML blocks open the live preview). */
const MsgCtx = createContext<{ id?: string; content: string }>({ content: "" });

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (node && typeof node === "object" && "props" in node)
    return textOf((node as { props: { children?: ReactNode } }).props.children);
  return "";
}

// Models sometimes put <br> inside table cells; render those as real line breaks
// (all other raw HTML stays inert for safety).
type HNode = { type: string; value?: string; tagName?: string; properties?: object; children?: HNode[] };
function rehypeBr() {
  const walk = (node: HNode) => {
    if (!node.children) return;
    node.children = node.children.map((c) =>
      c.type === "raw" && /^<br\s*\/?>$/i.test(c.value ?? "") ? { type: "element", tagName: "br", properties: {}, children: [] } : c,
    );
    node.children.forEach(walk);
  };
  return (tree: HNode) => walk(tree);
}

function CodeBlock({ children, lang }: { children: ReactNode; lang: string }) {
  const [copied, setCopied] = useState(false);
  const msg = useContext(MsgCtx);
  const show = usePreview((s) => s.show);
  const code = textOf(children);
  const runner = useRunner(lang, code);
  const htmlish = ["html", "htm", "svg", "css"].includes(lang);
  return (
    <div className="night-scope group/code relative my-4 overflow-hidden rounded-2xl border border-line bg-[#020812]/90 shadow-[0_0_40px_-20px_rgb(var(--glow-rgb)/0.5)]">
      <div className="flex items-center justify-between border-b border-line bg-white/[0.03] px-4 py-2">
        <div className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full bg-[#fb7185]/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#facc15]/70" />
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--glow)]/70" />
          <span className="ml-2 font-mono text-[11px] uppercase tracking-widest text-ink-faint">{lang || "code"}</span>
        </div>
        <div className="flex items-center gap-1">
        {htmlish && msg.id && (
          <button
            type="button"
            onClick={() => show(msg.id!, msg.content)}
            className="flex items-center gap-1.5 rounded-lg bg-glow/15 px-2.5 py-1 text-xs font-semibold text-glow transition hover:bg-glow/25"
          >
            <Eye size={13} /> Preview
          </button>
        )}
        {RUNNABLE.has(lang) && runner.button}
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard.writeText(textOf(children));
            setCopied(true);
            setTimeout(() => setCopied(false), 1400);
          }}
          className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs text-ink-dim transition hover:bg-white/5 hover:text-glow"
        >
          {copied ? <Check size={13} /> : <Copy size={13} />}
          {copied ? "Copied" : "Copy"}
        </button>
        </div>
      </div>
      <pre className="overflow-x-auto p-4 font-mono text-[13px] leading-relaxed">{children}</pre>
      {RUNNABLE.has(lang) && runner.panel}
    </div>
  );
}

function Markdown({ content, msgId }: { content: string; msgId?: string }) {
  return (
    <MsgCtx.Provider value={{ id: msgId, content }}>
    <div className="prose-hydra">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeBr, rehypeKatex, [rehypeHighlight, { detect: true, ignoreMissing: true }]]}
        components={{
          pre: ({ children }) => {
            const child = Array.isArray(children) ? children[0] : children;
            const cls = (child as { props?: { className?: string } })?.props?.className ?? "";
            const lang = /language-([\w-]+)/.exec(cls)?.[1] ?? "";
            return <CodeBlock lang={lang}>{children}</CodeBlock>;
          },
          a: ({ href, children, title }) =>
            title === "cite" ? (
              <a
                href={href}
                target="_blank"
                rel="noreferrer noopener"
                title={href}
                className="cite-pill"
              >
                {children}
              </a>
            ) : (
              <a href={href} target="_blank" rel="noreferrer noopener">
                {children}
              </a>
            ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
    </MsgCtx.Provider>
  );
}

export default memo(Markdown);
