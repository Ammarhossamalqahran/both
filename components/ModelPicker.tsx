"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown, Plus } from "lucide-react";
import { PROVIDERS, PROVIDER_ORDER, modelLabel } from "@/lib/providers";
import type { PaneConfig, ProviderId } from "@/lib/types";
import { cx } from "@/lib/utils";

export default function ModelPicker({
  config,
  onChange,
  label,
  compact,
}: {
  config: PaneConfig;
  onChange: (next: PaneConfig) => void;
  label: string;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");
  const [baseUrlDraft, setBaseUrlDraft] = useState(config.baseUrl ?? "");
  const wrapRef = useRef<HTMLDivElement>(null);
  const provider = PROVIDERS[config.provider];

  useEffect(() => {
    if (open) setBaseUrlDraft(config.baseUrl ?? "");
  }, [open, config.baseUrl]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pickProvider = (next: ProviderId) => {
    if (next === config.provider) return;
    onChange({ provider: next, model: PROVIDERS[next].defaultModel });
  };

  return (
    <div ref={wrapRef} className="relative min-w-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cx(
          "group flex w-full items-center gap-2 rounded-xl border border-line bg-ink-850/70 px-2.5 text-left transition hover:border-line-strong hover:bg-ink-800",
          compact ? "h-9" : "h-10",
        )}
      >
        <span
          className="h-2 w-2 shrink-0 rounded-full"
          style={{ background: provider.accent, boxShadow: `0 0 10px ${provider.accent}80` }}
        />
        <span className="min-w-0 flex-1 truncate text-[13px] text-chalk">
          <span className="text-mist">{label}</span>{" "}
          <span className="font-medium">{modelLabel(config.provider, config.model)}</span>
        </span>
        <ChevronDown
          className={cx("h-3.5 w-3.5 shrink-0 text-mist-dim transition", open && "rotate-180")}
        />
      </button>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-40 w-[min(340px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-line-strong bg-ink-850/95 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="flex gap-1 border-b border-line p-2">
            {PROVIDER_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => pickProvider(id)}
                className={cx(
                  "flex-1 rounded-lg px-2 py-1.5 text-[12px] transition",
                  id === config.provider
                    ? "bg-ink-750 text-chalk"
                    : "text-mist hover:bg-ink-800 hover:text-chalk",
                )}
              >
                <span
                  className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle"
                  style={{ background: PROVIDERS[id].accent }}
                />
                {PROVIDERS[id].short}
              </button>
            ))}
          </div>

          {config.provider === "custom" && (
            <div className="border-b border-line p-2">
              <p className="px-1 pb-1.5 text-[11px] text-mist-dim">Base URL (OpenAI-compatible)</p>
              <input
                value={baseUrlDraft}
                onChange={(event) => setBaseUrlDraft(event.target.value)}
                onBlur={() =>
                  onChange({ ...config, baseUrl: baseUrlDraft.trim() || undefined })
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    onChange({ ...config, baseUrl: baseUrlDraft.trim() || undefined });
                    setOpen(false);
                  }
                }}
                placeholder="https://api.example.com/v1"
                spellCheck={false}
                className="h-8 w-full rounded-lg border border-line bg-ink-900 px-2 font-mono text-[11.5px] text-chalk outline-none placeholder:text-mist-dim focus:border-line-strong"
              />
              <p className="px-1 pt-1 text-[10.5px] text-mist-dim">
                Calls go to /chat/completions on this URL, with the Custom key from Settings.
              </p>
            </div>
          )}

          <div className="max-h-[280px] overflow-y-auto p-1.5">
            {provider.models.length === 0 && (
              <p className="px-2.5 py-2 text-[11.5px] text-mist-dim">
                No presets for this provider. Type a model id below.
              </p>
            )}
            {provider.models.map((model) => {
              const selected = model.id === config.model;
              return (
                <button
                  key={model.id}
                  type="button"
                  onClick={() => {
                    onChange({ provider: config.provider, model: model.id });
                    setOpen(false);
                  }}
                  className={cx(
                    "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition",
                    selected ? "bg-ink-750 text-chalk" : "text-mist hover:bg-ink-800 hover:text-chalk",
                  )}
                >
                  <span className="truncate">{model.label}</span>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: provider.accent }} />}
                </button>
              );
            })}
          </div>

          <div className="border-t border-line p-2">
            <p className="px-1 pb-1.5 text-[11px] text-mist-dim">
              Newer model id? Paste it here.
            </p>
            <div className="flex gap-1.5">
              <input
                value={custom}
                onChange={(event) => setCustom(event.target.value)}
                placeholder={config.model}
                className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-ink-900 px-2 font-mono text-[11.5px] text-chalk outline-none placeholder:text-mist-dim focus:border-line-strong"
              />
              <button
                type="button"
                disabled={!custom.trim()}
                onClick={() => {
                  onChange({ provider: config.provider, model: custom.trim() });
                  setCustom("");
                  setOpen(false);
                }}
                className="flex h-8 items-center gap-1 rounded-lg bg-chalk px-2.5 text-[11.5px] font-medium text-ink-950 transition disabled:opacity-35"
              >
                <Plus className="h-3 w-3" /> Use
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
