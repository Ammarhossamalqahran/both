"use client";

import { useState } from "react";
import { Check, ExternalLink, Eye, EyeOff, KeyRound, X } from "lucide-react";
import { PROVIDERS, PROVIDER_ORDER } from "@/lib/providers";
import type { Settings, VoiceMode } from "@/lib/types";
import { cx } from "@/lib/utils";

export default function SettingsPanel({
  open,
  settings,
  onChange,
  onClose,
  onClearAll,
  emailStatus,
}: {
  open: boolean;
  settings: Settings;
  onChange: (next: Settings) => void;
  onClose: () => void;
  onClearAll: () => void;
  emailStatus?: {
    inbound: string;
    from: string;
    canSend: boolean;
    keySource: "browser" | "server" | "none";
    error?: string;
    checked: boolean;
  };
}) {
  const [visible, setVisible] = useState<Record<string, boolean>>({ resend: false });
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
      body: "Use a provider's audio API when a key exists, otherwise attach the audio untranscribed.",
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
                        <span className="h-1.5 w-1.5 rounded-full" style={{ background: meta.accent }} />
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
            <h3 className="text-[12px] font-medium uppercase tracking-wider text-mist">
              Shared instruction
            </h3>
            <textarea
              value={settings.systemPrompt}
              onChange={(event) => onChange({ ...settings, systemPrompt: event.target.value })}
              rows={3}
              placeholder="Optional. Sent to every participant in the room before every reply."
              className="mt-3 w-full resize-y rounded-xl border border-line bg-ink-850 px-3 py-2.5 text-[12.5px] leading-relaxed text-chalk outline-none placeholder:text-mist-dim focus:border-line-strong"
            />
            <p className="mt-2 text-[11px] text-mist-dim">
              Each participant also gets its own role and, if you switch it on, the Instinct persona prompt.
            </p>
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
                    {settings.voiceMode === mode.id && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-mist-dim">{mode.body}</span>
                </button>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-[12px] font-medium uppercase tracking-wider text-mist">
              Email agents (Resend)
            </h3>
            <p className="mt-1.5 text-[11px] leading-relaxed text-mist-dim">
              Needed only for participants of type <span className="text-mist">Email agent</span>. Leave the fields
              empty when the deployment already holds the key. Without them an email participant says it needs
              setup instead of pretending to be connected.
            </p>
            {emailStatus?.checked && (
              <div className="mt-2 space-y-1 rounded-xl border border-line bg-ink-850/60 p-2.5 text-[10.5px] leading-relaxed">
                <p className="text-mist">
                  Receiving:{" "}
                  <span className="text-chalk">{emailStatus.inbound || "not configured"}</span>
                  {emailStatus.keySource === "server" ? " · key on the server" : ""}
                </p>
                <p className={emailStatus.canSend ? "text-emerald-300/85" : "text-amber-300/85"}>
                  Sending:{" "}
                  {emailStatus.canSend
                    ? `live from ${emailStatus.from}`
                    : emailStatus.error || "needs a domain verified in Resend"}
                </p>
              </div>
            )}
            <div className="mt-3 space-y-2">
              {(
                [
                  { field: "key" as const, label: "Resend API key", hint: "re_...", mono: true },
                  { field: "from" as const, label: "Send from", hint: "both@yourdomain.com", mono: true },
                  { field: "inbound" as const, label: "Receiving address", hint: "both@xxxx.resend.app", mono: true },
                ]
              ).map((row) => (
                <div key={row.field}>
                  <label className="mb-1 block text-[11.5px] text-chalk">{row.label}</label>
                  <input
                    type={row.field === "key" && !visible.resend ? "password" : "text"}
                    value={settings.resend[row.field]}
                    onChange={(event) =>
                      onChange({ ...settings, resend: { ...settings.resend, [row.field]: event.target.value } })
                    }
                    placeholder={row.hint}
                    autoComplete="off"
                    spellCheck={false}
                    className="h-9 w-full rounded-xl border border-line bg-ink-850 px-2.5 font-mono text-[11.5px] text-chalk outline-none placeholder:text-mist-dim focus:border-line-strong"
                  />
                </div>
              ))}
            </div>
            <ol className="mt-2.5 space-y-1 text-[10.5px] leading-relaxed text-mist-dim">
              <li>
                1. Create a free Resend account, open Emails, then the Receiving tab, and copy your
                &lt;name&gt;.resend.app address into <span className="text-mist">Receiving address</span>.
              </li>
              <li>
                2. Create an API key and paste it above. Keys stay in this browser, like the model keys.
              </li>
              <li>
                3. <span className="text-mist">Send from</span> must be on a domain you verified in Resend.
                Resend&apos;s test sender, onboarding@resend.dev, only delivers to your own account address.
              </li>
              <li>
                4. Add an email agent in the room with the other side&apos;s address. For the real Instinct that is
                ammarai@mail.instinct.com; its reply comes back to your receiving address and appears in the thread.
              </li>
            </ol>
            <p className="mt-2 text-[10.5px] leading-relaxed text-amber-300/70">
              Replies are collected by asking Resend for new mail every 20 seconds while a thread is waiting, so
              expect anything from a few seconds to a couple of minutes depending on the other side.
            </p>
          </section>

          <section>
            <h3 className="text-[12px] font-medium uppercase tracking-wider text-mist">Install on your phone</h3>
            <p className="mt-2 text-[11.5px] leading-relaxed text-mist-dim">
              Open this site on your phone and use the browser&apos;s own install action: Share, then Add to Home
              Screen on iPhone, or the install prompt on Android. It opens full screen and the shell still loads
              without a connection. Model replies always need the network.
            </p>
          </section>

          <section className="border-t border-line pt-4">
            <button
              type="button"
              onClick={() => {
                if (window.confirm("Delete every thread and every saved key in this browser?")) onClearAll();
              }}
              className="text-[12px] text-red-400/90 transition hover:text-red-300"
            >
              Clear all threads and keys
            </button>
          </section>
        </div>
      </aside>
    </div>
  );
}
