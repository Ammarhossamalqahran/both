"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUp,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Square,
  X,
} from "lucide-react";
import type { Attachment, Participant } from "@/lib/types";
import { cx, formatBytes } from "@/lib/utils";

function KindIcon({ kind, className }: { kind: string; className?: string }) {
  if (kind === "image") return <ImageIcon className={className} />;
  if (kind === "video") return <Film className={className} />;
  if (kind === "audio") return <FileAudio className={className} />;
  return <FileText className={className} />;
}

function AttachmentChip({
  attachment,
  onRemove,
}: {
  attachment: Attachment;
  onRemove: () => void;
}) {
  const isImage = attachment.kind === "image" && attachment.dataUrl;
  return (
    <div className="group flex items-center gap-2 rounded-xl border border-line bg-ink-850/80 py-1.5 pl-1.5 pr-2 text-[12px]">
      {isImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={attachment.dataUrl} alt={attachment.name} className="h-8 w-8 rounded-lg object-cover" />
      ) : (
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-ink-800 text-mist">
          <KindIcon kind={attachment.kind} className="h-4 w-4" />
        </span>
      )}
      <span className="max-w-[130px] truncate text-chalk">{attachment.name}</span>
      <span className="shrink-0 text-mist-dim">{formatBytes(attachment.size)}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${attachment.name}`}
        className="ml-0.5 rounded-md p-0.5 text-mist-dim transition hover:bg-ink-750 hover:text-chalk"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export default function Composer({
  draft,
  setDraft,
  attachments,
  onAddFiles,
  onRemoveAttachment,
  onSend,
  onStop,
  busy,
  recordingMs,
  onStartRecording,
  onStopRecording,
  onCancelRecording,
  transcribing,
  dictating,
  onToggleDictation,
  note,
  participants,
  placeholder,
}: {
  draft: string;
  setDraft: (value: string) => void;
  attachments: Attachment[];
  onAddFiles: (files: File[]) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: () => void;
  onStop: () => void;
  busy: boolean;
  recordingMs: number | null;
  onStartRecording: () => void;
  onStopRecording: () => void;
  onCancelRecording: () => void;
  transcribing: boolean;
  dictating: boolean;
  onToggleDictation: () => void;
  note: string;
  participants: Participant[];
  placeholder: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const [dragging, setDragging] = useState(false);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);
  const recording = recordingMs !== null;

  useEffect(() => {
    const node = textRef.current;
    if (!node) return;
    node.style.height = "auto";
    node.style.height = `${Math.min(node.scrollHeight, 200)}px`;
  }, [draft]);

  const mentionMatches = useMemo(() => {
    if (mentionQuery === null) return [];
    const query = mentionQuery.toLowerCase();
    return participants.filter((p) => p.name.toLowerCase().startsWith(query)).slice(0, 4);
  }, [mentionQuery, participants]);

  const canSend = Boolean(draft.trim() || attachments.length) && !recording && !transcribing;

  const detectMention = (value: string, caret: number) => {
    const before = value.slice(0, caret);
    const match = /(?:^|\s)@([\w-]*)$/.exec(before);
    if (!match) {
      setMentionQuery(null);
      return;
    }
    setMentionQuery(match[1]);
    setMentionIndex(0);
  };

  const insertMention = (participant: Participant) => {
    const node = textRef.current;
    const caret = node?.selectionStart ?? draft.length;
    const before = draft.slice(0, caret);
    const after = draft.slice(caret);
    const replaced = before.replace(/@([\w-]*)$/, `@${participant.name} `);
    const next = replaced + after;
    setDraft(next);
    setMentionQuery(null);
    window.requestAnimationFrame(() => {
      if (!node) return;
      node.focus();
      node.setSelectionRange(replaced.length, replaced.length);
    });
  };

  const handleKey = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (mentionMatches.length) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setMentionIndex((index) => (index + 1) % mentionMatches.length);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setMentionIndex((index) => (index - 1 + mentionMatches.length) % mentionMatches.length);
        return;
      }
      if (event.key === "Tab" || (event.key === "Enter" && !event.shiftKey)) {
        event.preventDefault();
        insertMention(mentionMatches[mentionIndex]);
        return;
      }
      if (event.key === "Escape") {
        setMentionQuery(null);
        return;
      }
    }

    const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
    if (event.key === "Enter" && !event.shiftKey && !coarse) {
      event.preventDefault();
      if (canSend) onSend();
    }
  };

  const seconds = recordingMs !== null ? Math.floor(recordingMs / 1000) : 0;
  const clock = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;

  return (
    <div className="relative px-3 pb-3 pt-2 sm:px-6 sm:pb-5">
      <div className="mx-auto w-full max-w-3xl">
        {note && <p className="mb-2 px-1 text-[11.5px] leading-snug text-amber-300/80">{note}</p>}

        {attachments.length > 0 && (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((attachment) => (
              <AttachmentChip
                key={attachment.id}
                attachment={attachment}
                onRemove={() => onRemoveAttachment(attachment.id)}
              />
            ))}
          </div>
        )}

        <div
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            const files = Array.from(event.dataTransfer.files || []);
            if (files.length) onAddFiles(files);
          }}
          className={cx(
            "relative rounded-2xl border bg-ink-850/85 backdrop-blur transition",
            dragging ? "border-google/70 bg-ink-800" : "border-line-strong focus-within:border-white/25",
          )}
        >
          {mentionMatches.length > 0 && (
            <div className="absolute bottom-[calc(100%+8px)] left-2 z-30 w-64 overflow-hidden rounded-xl border border-line-strong bg-ink-850/97 shadow-[0_20px_50px_-16px_rgba(0,0,0,0.9)] backdrop-blur-xl">
              <p className="px-2.5 py-1.5 text-[10.5px] uppercase tracking-wider text-mist-dim">
                Address one participant
              </p>
              {mentionMatches.map((participant, index) => (
                <button
                  key={participant.id}
                  type="button"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    insertMention(participant);
                  }}
                  className={cx(
                    "flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-[12.5px] transition",
                    index === mentionIndex ? "bg-ink-750 text-chalk" : "text-mist hover:bg-ink-800",
                  )}
                >
                  <span
                    className="flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold text-ink-950"
                    style={{ background: participant.color }}
                  >
                    {participant.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate">{participant.name}</span>
                  <span className="text-[10.5px] text-mist-dim">{participant.role}</span>
                </button>
              ))}
            </div>
          )}

          {recording ? (
            <div className="flex items-center gap-3 px-3.5 py-3.5">
              <span className="relative flex h-8 w-8 items-center justify-center rounded-full bg-red-500/15">
                <span className="h-2.5 w-2.5 rounded-full bg-red-500 recording-pulse" />
              </span>
              <span className="font-mono text-[13px] tabular-nums text-chalk">{clock}</span>
              <div className="flex flex-1 items-end gap-[3px] overflow-hidden">
                {Array.from({ length: 24 }).map((_, index) => (
                  <span
                    key={index}
                    className="w-[3px] rounded-full bg-white/25"
                    style={{
                      height: `${8 + ((index * 7 + seconds * 11) % 18)}px`,
                      animation: `pulse ${0.9 + (index % 5) * 0.13}s ease-in-out infinite alternate`,
                    }}
                  />
                ))}
              </div>
              <span className="hidden text-[11.5px] text-mist-dim sm:block">Recording voice note</span>
              <button
                type="button"
                onClick={onCancelRecording}
                className="rounded-lg p-1.5 text-mist transition hover:bg-ink-750 hover:text-chalk"
                aria-label="Discard recording"
              >
                <X className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={onStopRecording}
                className="flex items-center gap-1.5 rounded-xl bg-chalk px-3 py-1.5 text-[12.5px] font-medium text-ink-950 transition hover:bg-white"
              >
                <Square className="h-3 w-3 fill-current" /> Stop
              </button>
            </div>
          ) : (
            <textarea
              ref={textRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                detectMention(event.target.value, event.target.selectionStart ?? 0);
              }}
              onKeyDown={handleKey}
              onBlur={() => setMentionQuery(null)}
              onPaste={(event) => {
                const files = Array.from(event.clipboardData.files || []);
                if (files.length) {
                  event.preventDefault();
                  onAddFiles(files);
                }
              }}
              rows={1}
              placeholder={dictating ? "Listening..." : placeholder}
              className="max-h-[200px] w-full resize-none bg-transparent px-3.5 pt-3 text-[14.5px] leading-relaxed text-chalk outline-none placeholder:text-mist-dim"
            />
          )}

          <div className="flex items-center gap-1 px-2 pb-2 pt-1">
            <input
              ref={fileRef}
              type="file"
              multiple
              className="hidden"
              onChange={(event) => {
                const files = Array.from(event.target.files || []);
                if (files.length) onAddFiles(files);
                event.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Attach files"
              title="Attach images, video, audio or files"
              className="rounded-lg p-2 text-mist transition hover:bg-ink-800 hover:text-chalk"
            >
              <Paperclip className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={dictating ? onToggleDictation : recording ? onStopRecording : onStartRecording}
              aria-label={dictating ? "Stop dictation" : "Record voice note"}
              title={dictating ? "Stop dictation" : "Record a voice note"}
              className={cx(
                "flex items-center gap-1.5 rounded-lg px-2 py-2 text-mist transition hover:bg-ink-800 hover:text-chalk",
                (dictating || recording) && "bg-red-500/12 text-red-300 hover:text-red-200",
              )}
            >
              {transcribing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : dictating ? (
                <span className="flex items-center gap-1.5 text-[11.5px]">
                  <span className="h-2 w-2 rounded-full bg-red-500 recording-pulse" /> Live
                </span>
              ) : (
                <Mic className="h-4 w-4" />
              )}
            </button>

            {transcribing && <span className="text-[11.5px] text-mist-dim">Transcribing voice note...</span>}

            <div className="flex-1" />

            <span className="hidden pr-1 text-[11px] text-mist-dim md:block">
              @ to address one · Enter sends
            </span>

            {busy && (
              <button
                type="button"
                onClick={onStop}
                className="flex h-9 items-center gap-1.5 rounded-xl border border-line-strong bg-ink-800 px-3 text-[12.5px] text-chalk transition hover:bg-ink-750"
              >
                <Square className="h-3 w-3 fill-current" /> Stop
              </button>
            )}

            <button
              type="button"
              onClick={onSend}
              disabled={!canSend}
              aria-label={busy ? "Interrupt and send to everyone" : "Send to everyone"}
              title={busy ? "Interrupt the round and send to everyone" : "Send to everyone"}
              className="flex h-9 w-9 items-center justify-center rounded-xl bg-chalk text-ink-950 transition hover:bg-white disabled:cursor-not-allowed disabled:bg-ink-700 disabled:text-mist-dim"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
