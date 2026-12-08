"use client";

import { useState } from "react";
import { AlertTriangle, Check, Copy, Loader2, RotateCcw } from "lucide-react";
import { PROVIDERS, modelLabel } from "@/lib/providers";
import type { Answer, PaneConfig } from "@/lib/types";
import { cx } from "@/lib/utils";
import Markdown from "./Markdown";

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="h-1.5 w-1.5 rounded-full bg-mist"
          style={{ animation: `pulse 1.1s ease-in-out ${index * 0.15}s infinite` }}
        />
      ))}
    </span>
  );
}

export default function AnswerCard({
  answer,
  config,
  skipped,
  onRegenerate,
}: {
  answer: Answer;
  config: PaneConfig;
  skipped: string[];
  onRegenerate: () => void;
}) {
  const meta = PROVIDERS[config.provider];
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(answer.text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard blocked */
    }
  };

  const streaming = answer.status === "streaming";

  return (
    <article
      className={cx(
        "fade-up flex min-w-0 flex-col overflow-hidden rounded-2xl border bg-ink-850/55 transition-colors",
        streaming ? "border-line-strong" : "border-line",
      )}
    >
      <header className="flex items-center gap-2 border-b border-line/80 px-3.5 py-2">
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: meta.accent, boxShadow: `0 0 10px ${meta.accent}70` }}
        />
        <span className="min-w-0 flex-1 truncate text-[12px] text-mist">
          <span className="font-medium text-chalk">{meta.name}</span>{" "}
          {modelLabel(config.provider, config.model)}
        </span>

        {streaming && <Loader2 className="h-3.5 w-3.5 animate-spin text-mist-dim" />}
        {answer.ms && !streaming && (
          <span className="font-mono text-[10.5px] text-mist-dim">{(answer.ms / 1000).toFixed(1)}s</span>
        )}
        {answer.text && (
          <button
            type="button"
            onClick={copy}
            aria-label="Copy answer"
            className="rounded-md p-1 text-mist-dim transition hover:bg-ink-800 hover:text-chalk"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        )}
        <button
          type="button"
          onClick={onRegenerate}
          aria-label="Regenerate answer"
          className="rounded-md p-1 text-mist-dim transition hover:bg-ink-800 hover:text-chalk"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </header>

      <div className="min-w-0 flex-1 px-3.5 py-3">
        {answer.status === "error" ? (
          <div className="flex gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-2.5">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <p className="text-[12.5px] leading-relaxed text-amber-200/90">{answer.error}</p>
          </div>
        ) : answer.text ? (
          <div className={cx(streaming && "caret")}>
            <Markdown text={answer.text} />
          </div>
        ) : streaming ? (
          <TypingDots />
        ) : answer.status === "stopped" ? (
          <p className="text-[12.5px] text-mist-dim">Stopped.</p>
        ) : (
          <p className="text-[12.5px] text-mist-dim">No answer yet.</p>
        )}
      </div>

      {skipped.length > 0 && answer.status !== "error" && (
        <footer className="border-t border-line/70 px-3.5 py-2">
          <p className="text-[10.5px] leading-snug text-mist-dim">
            Couldn&apos;t read: {skipped.join(", ")}
          </p>
        </footer>
      )}
    </article>
  );
}
