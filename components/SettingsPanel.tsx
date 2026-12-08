"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, ExternalLink, KeyRound, X } from "lucide-react";
import { PROVIDERS, PROVIDER_ORDER } from "@/lib/providers";
import type { Settings, VoiceMode } from "@/lib/types";
import { cx } from "@/lib/utils";
import ModelPicker from "./ModelPicker";

export default function SettingsPanel({
  open,
  settings,
  onChange,
  onClose,
  onClearAll,
}: {
  open: boolean;
  settings: Settings;
  onChange: (next: Settings) => void;
  onClose: () => void;
  onClearAll: () => void;
}) {
  const [visible, setVisible] = useState<Record<string, boolean>>({});
  const [savedFlash, setSavedFlash] = useState(false);

  if (!open) return null;

  const setKey = (provider: keyof Settings["keys"], value: string) => {
    onChange({ ...settings, keys: { ...settings.keys, [provider]: value } });
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 900);
  };

  const voiceModes: { id: VoiceMode; title: string; body: string }[] = [
    {
      id: "auto",
      title: "Auto",
      body: "Use a provider's audio API when a key exists, otherwise browser dictation.",
    },
    { id: "ai", title: "AI transcription", body: "Record a voice note and send the audio to OpenAI or Gemini." },
    { id: "browser", title: "Browser dictation", body: "Live dictation with the browser's own speech engine." },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button
        type="button"
        aria-label="Close settings"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <aside className="relative flex h-full w-full max-w-[440px] flex-col border-l border-line bg-ink-900 shadow-[-30px_0_80px_-30px_rgba(0,0,0,0.9)]">
        <header className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <h2 className="text-[15px] font-medium text-chalk">Settings</h2>
            <p className="mt-0.5 text-[11.5px] text-mist-dim">
              Keys stay in this browser. Nothing is sent anywhere except the provider you picked.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-mist transition hover:bg-ink-800 hover:text-chalk"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-7 overflow-y-auto px-5 py-5">
          <section>
            <h3 className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-wider text-mist">
              <KeyRound className="h-3.5 w-3.5" /> API keys
            </h3>
            <div className="mt-3 space-y-3">
              {PROVIDER_ORDER.map((provider) => {
                const meta = PROVIDERS[provider];
                const shown = visible[provider];
                return (
                  <div key={provider}>
                    <div className="mb-1.5 flex items-center justify-between">
                      <label className="flex items-center gap-2 text-[12.5px] text-chalk">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: meta.accent }}
                        />
                        {provider === "custom" ? "Custom endpoint" : meta.name}
                        {settings.keys[provider] ? (
                          <span className="text-[11px] text-emerald-400/80">connected</span>
                        ) : (
                          <span className="text-[11px] text-mist-dim">no key</span>
                        )}
                      </label>
                      {meta.keysUrl ? (
                        <a
                          href={meta.keysUrl}
                          target="_blank"
                          rel="noreferrer noopener"
                          className="flex items-center gap-1 text-[11px] text-mist-dim transition hover:text-chalk"
                        >
                          Get a key <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-[11px] text-mist-dim">any OpenAI-compatible API</span>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={shown ? "text" : "password"}
                        value={settings.keys[provider]}
                        onChange={(event) => setKey(provider, event.target.value)}
                        placeholder={meta.keyHint}
                        autoComplete="off"
                        spellCheck={false}
                        className="h-10 w-full rounded-xl border border-line bg-ink-850 px-3 pr-10 font-mono text-[12.5px] text-chalk outline-none placeholder:text-mist-dim focus:border-line-strong"
                      />
                      <button
                        type="button"
                        onClick={() => setVisible((prev) => ({ ...prev, [provider]: !prev[provider] }))}
                        className="absolute right-1.5 top-1.5 rounded-lg p-1.5 text-mist-dim transition hover:text-chalk"
                        aria-label={shown ? "Hide key" : "Show key"}
                      >
                        {shown ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            <p
              className={cx(
                "mt-2 flex items-center gap-1 text-[11px] text-emerald-400/80 transition-opacity",
                savedFlash ? "opacity-100" : "opacity-0",
              )}
            >
              <Check className="h-3 w-3" /> Saved in this browser
            </p>
          </section>

          <section>
            <h3 className="text-[12px] font-medium uppercase tracking-wider text-mist">Default panes</h3>
            <div className="mt-3 space-y-2">
              <ModelPicker
                label="Left"
                config={settings.panes[0]}
                onChange={(next) =>
                  onChange({ ...settings, panes: [next, settings.panes[1]] })
                }
              />
              <ModelPicker
                label="Right"
                config={settings.panes[1]}
                onChange={(next) =>
                  onChange({ ...settings, panes: [settings.panes[0], next] })
                }
              />
            </div>
            <p className="mt-2 text-[11px] text-mist-dim">Used for new chats. Each chat keeps its own pair.</p>
          </section>

          <section>
            <h3 className="text-[12px] font-medium uppercase tracking-wider text-mist">Voice input</h3>
            <div className="mt-3 space-y-1.5">
              {voiceModes.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onChange({ ...settings, voiceMode: mode.id })}
                  className={cx(
                    "w-full rounded-xl border px-3 py-2.5 text-left transition",
                    settings.voiceMode === mode.id
                      ? "border-line-strong bg-ink-800"
                      : "border-line bg-ink-850/50 hover:bg-ink-800/70",
                  )}
                >
                  <span className="flex items-center justify-between text-[12.5px] text-chalk">
                    {mode.title}
                    {settings.voiceMode === mode.id && (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-mist-dim">
                    {mode.body}
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-[12px] font-medium uppercase tracking-wider text-mist">System prompt</h3>
            <textarea
              value={settings.systemPrompt}
              onChange={(event) => onChange({ ...settings, systemPrompt: event.target.value })}
              rows={3}
              placeholder="Optional. Sent to both models before every message."
              className="mt-3 w-full resize-y rounded-xl border border-line bg-ink-850 px-3 py-2.5 text-[12.5px] leading-relaxed text-chalk outline-none placeholder:text-mist-dim focus:border-line-strong"
            />
          </section>

          <section className="border-t border-line pt-4">
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Delete every chat and every saved key in this browser?")) onClearAll();
              }}
              className="text-[12px] text-red-400/90 transition hover:text-red-300"
            >
              Clear all chats and keys
            </button>
          </section>
        </div>
      </aside>
    </div>
  );
}
