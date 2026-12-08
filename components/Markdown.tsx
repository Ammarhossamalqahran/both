"use client";

import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Check, Copy } from "lucide-react";

function CodeBlock({ children }: { children?: React.ReactNode }) {
  const ref = useRef<HTMLPreElement>(null);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const text = ref.current?.innerText ?? "";
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard blocked */
    }
  };

  return (
    <div className="group/code relative my-3">
      <button
        type="button"
        onClick={copy}
        aria-label="Copy code"
        className="absolute right-2 top-2 z-10 flex h-7 items-center gap-1 rounded-md border border-line bg-ink-800/90 px-2 text-[11px] text-mist opacity-0 transition hover:text-chalk group-hover/code:opacity-100"
      >
        {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        {copied ? "Copied" : "Copy"}
      </button>
      <pre
        ref={ref}
        className="overflow-x-auto rounded-xl border border-line bg-ink-950/80 p-3.5 font-mono text-[12.5px] leading-relaxed text-[#dfe3ea] [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[12.5px]"
      >
        {children}
      </pre>
    </div>
  );
}

export default function Markdown({ text }: { text: string }) {
  return (
    <div className="markdown text-[14.5px] leading-[1.7] text-[#dfe2e9]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          p: ({ children }) => <p className="my-2 first:mt-0 last:mb-0">{children}</p>,
          h1: ({ children }) => (
            <h1 className="mb-2 mt-4 text-[18px] font-semibold text-chalk first:mt-0">{children}</h1>
          ),
          h2: ({ children }) => (
            <h2 className="mb-2 mt-4 text-[16px] font-semibold text-chalk first:mt-0">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="mb-1.5 mt-3 text-[15px] font-semibold text-chalk first:mt-0">{children}</h3>
          ),
          ul: ({ children }) => (
            <ul className="my-2 list-disc space-y-1 pl-5 marker:text-mist-dim">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 list-decimal space-y-1 pl-5 marker:text-mist-dim">{children}</ol>
          ),
          li: ({ children }) => <li className="pl-0.5">{children}</li>,
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer noopener"
              className="text-google underline decoration-google/40 underline-offset-2 hover:decoration-google"
            >
              {children}
            </a>
          ),
          strong: ({ children }) => <strong className="font-semibold text-chalk">{children}</strong>,
          em: ({ children }) => <em className="italic text-[#e6e8ee]">{children}</em>,
          blockquote: ({ children }) => (
            <blockquote className="my-3 border-l-2 border-line-strong pl-3 text-mist">{children}</blockquote>
          ),
          hr: () => <hr className="my-4 border-line" />,
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-xl border border-line">
              <table className="w-full border-collapse text-[13px]">{children}</table>
            </div>
          ),
          thead: ({ children }) => <thead className="bg-ink-800/70 text-left">{children}</thead>,
          th: ({ children }) => (
            <th className="border-b border-line px-3 py-2 font-medium text-chalk">{children}</th>
          ),
          td: ({ children }) => <td className="border-b border-line/60 px-3 py-2 align-top">{children}</td>,
          code: ({ className, children }) => {
            const isBlock = typeof className === "string" && className.includes("language-");
            if (isBlock) return <code className={className}>{children}</code>;
            return (
              <code className="rounded-md border border-line bg-ink-800/80 px-1.5 py-0.5 font-mono text-[12.5px] text-[#e7ebf2]">
                {children}
              </code>
            );
          },
          pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
