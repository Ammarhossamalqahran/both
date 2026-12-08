"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCheck,
  Clock,
  Copy,
  ListChecks,
  Loader2,
  PenLine,
  RotateCcw,
  X,
} from "lucide-react";
import { PROVIDERS, modelLabel } from "@/lib/providers";
import { initials } from "@/lib/group";
import type { Participant, ThreadMessage } from "@/lib/types";
import { cx, formatBytes } from "@/lib/utils";
import Markdown from "./Markdown";

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1.5">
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

function Avatar({ name, color, size = 34 }: { name: string; color: string; size?: number }) {
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full font-semibold text-ink-950"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
        background: color,
        boxShadow: `0 0 0 1px ${color}55, 0 8px 24px -12px ${color}cc`,
      }}
    >
      {initials(name)}
    </span>
  );
}

function AttachmentList({ message }: { message: ThreadMessage }) {
  if (!message.attachments.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {message.attachments.map((attachment) => (
        <span
          key={attachment.id}
          className="flex items-center gap-1.5 rounded-lg border border-line bg-ink-900/70 px-2 py-1 text-[11px] text-mist"
        >
          {attachment.kind === "image" && attachment.dataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={attachment.dataUrl} alt="" className="h-5 w-5 rounded object-cover" />
          ) : null}
          <span className="max-w-[140px] truncate text-chalk">{attachment.name}</span>
          <span className="text-mist-dim">{formatBytes(attachment.size)}</span>
        </span>
      ))}
    </div>
  );
}

export function RoundDivider({ round, total }: { round: number; total: number }) {
  const label = round === 0 ? "Opening answers" : `Discussion round ${round} of ${total}`;
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="h-px flex-1 bg-line" />
      <span className="flex items-center gap-1.5 rounded-full border border-line bg-ink-900/70 px-2.5 py-1 text-[10.5px] uppercase tracking-wider text-mist-dim">
        {round === 0 ? <CheckCheck className="h-3 w-3" /> : <ListChecks className="h-3 w-3" />}
        {label}
      </span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export default function ThreadMessageView({
  message,
  participants,
  onRegenerate,
  onAmendPlan,
  onReviewPlan,
  onApprovePlan,
  onRejectPlan,
  reviewingPlan,
  deciding,
}: {
  message: ThreadMessage;
  participants: Participant[];
  onRegenerate?: () => void;
  onAmendPlan?: (message: ThreadMessage) => void;
  onReviewPlan?: (message: ThreadMessage) => void;
  onApprovePlan?: (message: ThreadMessage) => void;
  onRejectPlan?: (message: ThreadMessage) => void;
  reviewingPlan?: boolean;
  deciding?: boolean;
}) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.text || message.plan?.title || "");
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      /* clipboard blocked */
    }
  };

  if (message.kind === "user") {
    const mentioned = message.mentions
      .map((id) => participants.find((p) => p.id === id)?.name)
      .filter(Boolean) as string[];
    return (
      <div className="fade-up flex justify-end px-1 py-1.5">
        <div className="max-w-[min(100%,34rem)] rounded-2xl rounded-br-md border border-line-strong bg-ink-800/80 px-3.5 py-2.5">
          {mentioned.length > 0 && (
            <div className="mb-1.5 flex flex-wrap items-center gap-1">
              <span className="text-[10.5px] uppercase tracking-wider text-mist-dim">to</span>
              {mentioned.map((name) => (
                <span
                  key={name}
                  className="rounded-full bg-ink-700 px-1.5 py-0.5 text-[10.5px] text-chalk"
                >
                  @{name}
                </span>
              ))}
            </div>
          )}
          <p className="whitespace-pre-wrap text-[14px] leading-relaxed text-chalk">{message.text}</p>
          <AttachmentList message={message} />
        </div>
      </div>
    );
  }

  if (message.kind === "plan") {
    const plan = message.plan;
    const status = plan?.status ?? "draft";
    const badge =
      status === "approved"
        ? { label: "Approved", className: "bg-emerald-500/15 text-emerald-300" }
        : status === "rejected"
          ? { label: "Rejected", className: "bg-red-500/15 text-red-300" }
          : status === "superseded"
            ? { label: "Replaced", className: "bg-ink-700 text-mist" }
            : {
                label: plan && plan.revision > 1 ? `Draft ${plan.revision}` : "Draft",
                className: "bg-amber-500/15 text-amber-300",
              };
    const waiting = message.status === "streaming";

    return (
      <article className="fade-up px-1 py-2">
        <div
          className={cx(
            "overflow-hidden rounded-2xl border bg-ink-850/70",
            status === "approved" ? "border-emerald-500/30" : "border-line-strong",
          )}
        >
          <header className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
            <ListChecks className="h-3.5 w-3.5" style={{ color: message.color }} />
            <span className="text-[12px] font-medium text-chalk">Plan</span>
            <span
              className={cx("rounded-full px-1.5 py-0.5 text-[10px] uppercase tracking-wider", badge.className)}
            >
              {badge.label}
            </span>
            <span className="min-w-0 flex-1 truncate text-[12px] text-mist">
              {plan?.title || (waiting ? "writing the final plan..." : "proposed plan")}
            </span>
            <span className="hidden text-[10.5px] text-mist-dim sm:block">by {message.name}</span>
          </header>

          <div className="px-3.5 py-3">
            {message.status === "error" ? (
              <div className="flex gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-2.5">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <p className="text-[12.5px] leading-relaxed text-amber-200/90">{message.error}</p>
              </div>
            ) : plan && plan.tasks.length ? (
              <div className="space-y-3">
                {plan.options.length > 0 && (
                  <section>
                    <p className="text-[10.5px] uppercase tracking-wider text-mist-dim">Options compared</p>
                    <ul className="mt-1.5 space-y-1.5">
                      {plan.options.map((option, index) => {
                        const isChosen =
                          option.name.trim().toLowerCase() === plan.chosen.option.trim().toLowerCase();
                        return (
                          <li key={index} className="flex gap-2">
                            <span
                              className={cx(
                                "mt-1 h-1.5 w-1.5 shrink-0 rounded-full",
                                isChosen ? "bg-emerald-400" : "bg-ink-700",
                              )}
                            />
                            <p className="text-[12px] leading-snug text-mist">
                              <span className={cx(isChosen ? "text-chalk" : "text-mist")}>{option.name}</span>
                              {option.tradeoff ? ` - ${option.tradeoff}` : ""}
                            </p>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}

                {plan.chosen.option && (
                  <section className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.05] px-2.5 py-2">
                    <p className="text-[10.5px] uppercase tracking-wider text-emerald-300/80">Chosen</p>
                    <p className="mt-0.5 text-[12.5px] leading-snug text-chalk">{plan.chosen.option}</p>
                    {plan.chosen.why ? (
                      <p className="mt-0.5 text-[11.5px] leading-snug text-mist">{plan.chosen.why}</p>
                    ) : null}
                  </section>
                )}

                <section>
                  <p className="text-[10.5px] uppercase tracking-wider text-mist-dim">Order of work</p>
                  <ol className="mt-1.5 space-y-2">
                    {plan.tasks.map((task, index) => {
                      const owner = participants.find(
                        (p) => p.name.toLowerCase() === task.owner.toLowerCase(),
                      );
                      return (
                        <li key={index} className="flex gap-2.5">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-ink-800 font-mono text-[10.5px] text-mist">
                            {index + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="text-[13px] leading-snug text-chalk">{task.title}</p>
                            {task.detail ? (
                              <p className="mt-0.5 text-[11.5px] leading-snug text-mist-dim">{task.detail}</p>
                            ) : null}
                            <span className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-ink-800/80 px-1.5 py-0.5 text-[10.5px] text-mist">
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ background: owner?.color ?? "#9ba1ad" }}
                              />
                              {task.owner}
                            </span>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              </div>
            ) : (
              <TypingDots />
            )}

            {plan && plan.reviews.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-line pt-2.5">
                {plan.reviews.map((review) => (
                  <div key={review.participantId} className="flex items-start gap-2">
                    <span
                      className={cx(
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                        review.verdict === "accept"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-amber-500/15 text-amber-300",
                      )}
                    >
                      {review.verdict === "accept" ? (
                        <Check className="h-2.5 w-2.5" />
                      ) : (
                        <PenLine className="h-2.5 w-2.5" />
                      )}
                    </span>
                    <p className="text-[11.5px] leading-snug text-mist">
                      <span className="text-chalk">{review.name}</span>{" "}
                      {review.verdict === "accept" ? "accepts" : "wants a change"}: {review.note}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {message.status !== "error" && plan && plan.tasks.length > 0 && (
            <footer className="border-t border-line px-3.5 py-2">
              <div className="flex flex-wrap items-center gap-2">
                {status === "draft" && (
                  <button
                    type="button"
                    onClick={() => onApprovePlan?.(message)}
                    disabled={deciding}
                    className="flex items-center gap-1.5 rounded-lg bg-chalk px-2.5 py-1 text-[11.5px] font-medium text-ink-950 transition hover:bg-white disabled:opacity-50"
                  >
                    {deciding ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                    Approve
                  </button>
                )}
                {status === "approved" && (
                  <span className="flex items-center gap-1.5 text-[11.5px] text-emerald-300">
                    <CheckCheck className="h-3 w-3" /> Approved by you
                  </span>
                )}
                {(status === "draft" || status === "approved") && (
                  <>
                    <button
                      type="button"
                      onClick={() => onAmendPlan?.(message)}
                      className="flex items-center gap-1.5 rounded-lg border border-line bg-ink-800/70 px-2 py-1 text-[11.5px] text-mist transition hover:bg-ink-750 hover:text-chalk"
                    >
                      <PenLine className="h-3 w-3" /> Ask for a change
                    </button>
                    <button
                      type="button"
                      onClick={() => onReviewPlan?.(message)}
                      disabled={reviewingPlan}
                      className="flex items-center gap-1.5 rounded-lg border border-line bg-ink-800/70 px-2 py-1 text-[11.5px] text-mist transition hover:bg-ink-750 hover:text-chalk disabled:opacity-50"
                    >
                      {reviewingPlan ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <CheckCheck className="h-3 w-3" />
                      )}
                      Group review
                    </button>
                  </>
                )}
                {status === "draft" && (
                  <button
                    type="button"
                    onClick={() => onRejectPlan?.(message)}
                    disabled={deciding}
                    className="flex items-center gap-1.5 rounded-lg border border-line bg-ink-800/70 px-2 py-1 text-[11.5px] text-red-300/90 transition hover:bg-ink-750 hover:text-red-200 disabled:opacity-50"
                  >
                    <X className="h-3 w-3" /> Reject
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-[10.5px] leading-snug text-mist-dim">
                {status === "approved"
                  ? "Approved. Nothing runs on its own: the room takes its next step when you say so."
                  : status === "rejected"
                    ? "Rejected. The room is revising."
                    : status === "superseded"
                      ? "Replaced by a newer plan."
                      : "Nothing runs until you approve."}
              </p>
            </footer>
          )}
        </div>
      </article>
    );
  }

  const participant = participants.find((p) => p.id === message.authorId);
  const meta = PROVIDERS[participant?.provider ?? "openai"];
  const model = participant?.model ?? "";
  const streaming = message.status === "streaming";
  const waiting = message.status === "waiting";

  return (
    <article className="fade-up group/msg flex gap-3 px-1 py-2">
      <Avatar name={message.name} color={message.color} />
      <div className="min-w-0 flex-1">
        <header className="flex items-center gap-2">
          <span className="text-[13px] font-medium text-chalk">{message.name}</span>
          <span
            className="rounded-full px-1.5 py-0.5 text-[10px] uppercase tracking-wider"
            style={{ background: `${message.color}1f`, color: message.color }}
          >
            {message.role}
          </span>
          <span className="hidden truncate text-[10.5px] text-mist-dim sm:block">
            {participant?.kind === "email"
              ? `email · ${participant.address || "no address"}`
              : `${meta.short} ${modelLabel(meta.id, model)}`}
          </span>
          {streaming && <Loader2 className="h-3 w-3 animate-spin text-mist-dim" />}
          {waiting && <Clock className="h-3 w-3 animate-pulse text-amber-300/70" />}
          {message.ms && !streaming ? (
            <span className="hidden font-mono text-[10px] text-mist-dim sm:block">
              {(message.ms / 1000).toFixed(1)}s
            </span>
          ) : null}
          <span className="flex-1" />
          <div className="flex items-center gap-0.5 opacity-0 transition group-hover/msg:opacity-100 focus-within:opacity-100">
            {message.text ? (
              <button
                type="button"
                onClick={copy}
                aria-label="Copy message"
                className="rounded-md p-1 text-mist-dim transition hover:bg-ink-800 hover:text-chalk"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            ) : null}
            {onRegenerate && message.status !== "streaming" ? (
              <button
                type="button"
                onClick={onRegenerate}
                aria-label="Regenerate this answer"
                className="rounded-md p-1 text-mist-dim transition hover:bg-ink-800 hover:text-chalk"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>
        </header>

        <div className="mt-1 min-w-0">
          {message.status === "error" ? (
            <div className="flex gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-2.5">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
              <p className="text-[12.5px] leading-relaxed text-amber-200/90">{message.error}</p>
            </div>
          ) : waiting ? (
            <div className="flex items-center gap-2 rounded-xl border border-line bg-ink-900/60 px-2.5 py-2">
              <Clock className="h-3.5 w-3.5 shrink-0 animate-pulse text-amber-300/70" />
              <p className="text-[11.5px] leading-snug text-mist">
                Sent to {message.emailTo}. The reply lands here on its own, usually within a few minutes.
              </p>
            </div>
          ) : message.text ? (
            <div className={cx(streaming && "caret")}>
              <Markdown text={message.text} />
            </div>
          ) : streaming ? (
            <TypingDots />
          ) : (
            <p className="text-[12.5px] text-mist-dim">
              {message.status === "stopped" ? "Stopped before answering." : "No answer."}
            </p>
          )}

          {message.skipped.length > 0 && message.status !== "error" && (
            <p className="mt-1.5 text-[10.5px] leading-snug text-mist-dim">
              Couldn&apos;t read: {message.skipped.join(", ")}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
