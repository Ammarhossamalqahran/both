"use client";

import { AtSign, Cpu, Plus, Trash2, UserRound } from "lucide-react";
import { ROLE_PRESETS, initials } from "@/lib/group";
import { PROVIDERS } from "@/lib/providers";
import { MAX_PARTICIPANTS, MIN_PARTICIPANTS } from "@/lib/types";
import type { Participant, PaneConfig, Settings } from "@/lib/types";
import { cx } from "@/lib/utils";
import ModelPicker from "./ModelPicker";

function PersonaToggle({ participant, onToggle }: { participant: Participant; onToggle: () => void }) {
  const on = participant.persona === "instinct";
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cx(
        "flex w-full items-center gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] transition",
        on
          ? "border-line-strong bg-ink-800 text-chalk"
          : "border-line bg-transparent text-mist-dim hover:bg-ink-850 hover:text-mist",
      )}
    >
      <span
        className={cx("relative h-3.5 w-6 shrink-0 rounded-full transition", on ? "bg-emerald-500/70" : "bg-ink-700")}
      >
        <span
          className={cx(
            "absolute top-0.5 h-2.5 w-2.5 rounded-full bg-white transition-all",
            on ? "left-3" : "left-0.5",
          )}
        />
      </span>
      Instinct persona
    </button>
  );
}

export default function ParticipantRail({
  participants,
  onChange,
  rounds,
  onRoundsChange,
  onAdd,
  onRemove,
  keys,
  emailState,
}: {
  participants: Participant[];
  onChange: (next: Participant[]) => void;
  rounds: number;
  onRoundsChange: (next: number) => void;
  onAdd: (kind: "model" | "email") => void;
  onRemove: (id: string) => void;
  keys: Settings["keys"];
  emailState: { receive: boolean; send: boolean; error?: string };
}) {
  const patch = (id: string, next: Partial<Participant>) => {
    onChange(participants.map((p) => (p.id === id ? { ...p, ...next } : p)));
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-mist">
          <UserRound className="h-3.5 w-3.5" /> In the room
        </h3>
        <span className="text-[10.5px] text-mist-dim">
          {participants.length}/{MAX_PARTICIPANTS}
        </span>
      </div>

      <div className="space-y-2">
        {participants.map((participant) => {
          const isEmail = participant.kind === "email";
          const hasKey = Boolean(keys[participant.provider]?.trim());
          const needsSetup = isEmail && !emailState.send;
          return (
            <div
              key={participant.id}
              className="rounded-xl border border-line bg-ink-850/60 p-2.5 transition hover:border-line-strong"
            >
              <div className="flex items-center gap-2">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold text-ink-950"
                  style={{ background: participant.color }}
                >
                  {initials(participant.name)}
                </span>
                <input
                  value={participant.name}
                  onChange={(event) => patch(participant.id, { name: event.target.value.slice(0, 16) })}
                  aria-label="Participant name"
                  spellCheck={false}
                  className="h-7 min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-1.5 text-[12.5px] font-medium text-chalk outline-none transition hover:border-line focus:border-line-strong focus:bg-ink-900"
                />
                <button
                  type="button"
                  onClick={() => onRemove(participant.id)}
                  disabled={participants.length <= MIN_PARTICIPANTS}
                  aria-label={`Remove ${participant.name}`}
                  className="rounded-md p-1 text-mist-dim transition hover:bg-ink-800 hover:text-red-300 disabled:opacity-25"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-1.5 flex gap-1">
                <button
                  type="button"
                  onClick={() => patch(participant.id, { kind: "model", address: undefined })}
                  className={cx(
                    "flex flex-1 items-center justify-center gap-1 rounded-lg py-1 text-[10.5px] transition",
                    !isEmail ? "bg-ink-750 text-chalk" : "text-mist-dim hover:bg-ink-800 hover:text-mist",
                  )}
                >
                  <Cpu className="h-3 w-3" /> Model
                </button>
                <button
                  type="button"
                  onClick={() => patch(participant.id, { kind: "email", persona: undefined })}
                  className={cx(
                    "flex flex-1 items-center justify-center gap-1 rounded-lg py-1 text-[10.5px] transition",
                    isEmail ? "bg-ink-750 text-chalk" : "text-mist-dim hover:bg-ink-800 hover:text-mist",
                  )}
                >
                  <AtSign className="h-3 w-3" /> Email agent
                </button>
              </div>

              <div className="mt-1.5 flex items-center gap-1.5">
                <input
                  value={participant.role}
                  onChange={(event) => patch(participant.id, { role: event.target.value.slice(0, 20) })}
                  list={`roles-${participant.id}`}
                  aria-label="Participant role"
                  placeholder="Role"
                  spellCheck={false}
                  className="h-7 min-w-0 flex-1 rounded-lg border border-line bg-ink-900 px-2 text-[11.5px] text-mist outline-none transition placeholder:text-mist-dim focus:border-line-strong focus:text-chalk"
                />
                <datalist id={`roles-${participant.id}`}>
                  {ROLE_PRESETS.map((role) => (
                    <option key={role} value={role} />
                  ))}
                </datalist>
                {!isEmail && (
                  <span
                    className="flex items-center gap-1 text-[10px] text-mist-dim"
                    title={hasKey ? "Key saved in this browser" : "No key for this provider yet"}
                  >
                    <span
                      className={cx("h-1.5 w-1.5 rounded-full", hasKey ? "bg-emerald-400/80" : "bg-amber-400/70")}
                    />
                    {PROVIDERS[participant.provider].short}
                  </span>
                )}
              </div>

              {isEmail ? (
                <div className="mt-1.5">
                  <input
                    value={participant.address || ""}
                    onChange={(event) => patch(participant.id, { address: event.target.value.trim() })}
                    placeholder="assistant@example.com"
                    aria-label="Email address"
                    spellCheck={false}
                    type="email"
                    className="h-8 w-full rounded-lg border border-line bg-ink-900 px-2 font-mono text-[11px] text-chalk outline-none placeholder:text-mist-dim focus:border-line-strong"
                  />
                  <p
                    className={cx(
                      "mt-1 flex items-center gap-1 text-[10px] leading-snug",
                      needsSetup ? "text-amber-300/85" : "text-mist-dim",
                    )}
                  >
                    <span
                      className={cx(
                        "h-1.5 w-1.5 shrink-0 rounded-full",
                        needsSetup ? "bg-amber-400/80" : "bg-emerald-400/80",
                      )}
                    />
                    {!emailState.receive
                      ? "Needs setup: no Resend key or receiving address yet."
                      : emailState.send
                        ? "Sends the thread by email and posts the reply here."
                        : "Replies work. Sending needs a domain verified in Resend."}
                  </p>
                </div>
              ) : (
                <>
                  <div className="mt-1.5">
                    <ModelPicker
                      label=""
                      compact
                      config={{ provider: participant.provider, model: participant.model, baseUrl: participant.baseUrl }}
                      onChange={(next: PaneConfig) =>
                        patch(participant.id, {
                          provider: next.provider,
                          model: next.model,
                          baseUrl: next.baseUrl,
                        })
                      }
                    />
                  </div>
                  <div className="mt-1.5">
                    <PersonaToggle
                      participant={participant}
                      onToggle={() => {
                        const turningOn = participant.persona !== "instinct";
                        patch(participant.id, {
                          persona: turningOn ? "instinct" : undefined,
                          name: turningOn && participant.name === "Nova" ? "Instinct" : participant.name,
                          role: turningOn && participant.role === "Researcher" ? "Assistant" : participant.role,
                        });
                      }}
                    />
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {participants.length < MAX_PARTICIPANTS && (
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => onAdd("model")}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong py-2 text-[11.5px] text-mist transition hover:border-white/25 hover:text-chalk"
          >
            <Plus className="h-3.5 w-3.5" /> Model
          </button>
          <button
            type="button"
            onClick={() => onAdd("email")}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-dashed border-line-strong py-2 text-[11.5px] text-mist transition hover:border-white/25 hover:text-chalk"
          >
            <AtSign className="h-3.5 w-3.5" /> Email agent
          </button>
        </div>
      )}

      <div className="rounded-xl border border-line bg-ink-850/60 p-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[11.5px] text-chalk">Discussion rounds</span>
          <span className="text-[10.5px] text-mist-dim">{rounds === 0 ? "off" : `${rounds} after opening`}</span>
        </div>
        <div className="mt-1.5 flex gap-1">
          {[0, 1, 2, 3].map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => onRoundsChange(value)}
              className={cx(
                "h-7 flex-1 rounded-lg text-[11.5px] transition",
                rounds === value ? "bg-chalk font-medium text-ink-950" : "bg-ink-800 text-mist hover:text-chalk",
              )}
            >
              {value}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[10.5px] leading-snug text-mist-dim">
          After everyone answers once, each participant reads the others and replies again. Email agents answer once
          per message and sit out the rounds.
        </p>
      </div>
    </div>
  );
}
