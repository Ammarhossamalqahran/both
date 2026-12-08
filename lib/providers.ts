import type { ProviderId } from "./types";

export type Capabilities = {
  image: boolean;
  pdf: boolean;
  audio: boolean;
  video: boolean;
  text: boolean;
  audioApi: boolean;
};

export type ProviderMeta = {
  id: ProviderId;
  name: string;
  short: string;
  accent: string;
  keysUrl: string;
  keyHint: string;
  caps: Capabilities;
  models: { id: string; label: string }[];
  defaultModel: string;
};

export const PROVIDERS: Record<ProviderId, ProviderMeta> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    short: "OpenAI",
    accent: "#10a37f",
    keysUrl: "https://platform.openai.com/api-keys",
    keyHint: "sk-...",
    caps: { image: true, pdf: false, audio: false, video: false, text: true, audioApi: true },
    defaultModel: "gpt-4.1",
    models: [
      { id: "gpt-5", label: "GPT-5" },
      { id: "gpt-5-mini", label: "GPT-5 mini" },
      { id: "gpt-4.1", label: "GPT-4.1" },
      { id: "gpt-4.1-mini", label: "GPT-4.1 mini" },
      { id: "gpt-4o", label: "GPT-4o" },
      { id: "gpt-4o-mini", label: "GPT-4o mini" },
    ],
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic",
    short: "Claude",
    accent: "#d97757",
    keysUrl: "https://console.anthropic.com/settings/keys",
    keyHint: "sk-ant-...",
    caps: { image: true, pdf: true, audio: false, video: false, text: true, audioApi: false },
    defaultModel: "claude-sonnet-4-5-20250929",
    models: [
      { id: "claude-sonnet-4-5-20250929", label: "Claude Sonnet 4.5" },
      { id: "claude-opus-4-1-20250805", label: "Claude Opus 4.1" },
      { id: "claude-sonnet-4-20250514", label: "Claude Sonnet 4" },
      { id: "claude-3-7-sonnet-20250219", label: "Claude 3.7 Sonnet" },
      { id: "claude-3-5-haiku-20241022", label: "Claude 3.5 Haiku" },
    ],
  },
  google: {
    id: "google",
    name: "Google",
    short: "Gemini",
    accent: "#5b8def",
    keysUrl: "https://aistudio.google.com/app/apikey",
    keyHint: "AIza...",
    caps: { image: true, pdf: true, audio: true, video: true, text: true, audioApi: true },
    defaultModel: "gemini-2.5-flash",
    models: [
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro" },
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash" },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash" },
    ],
  },
  custom: {
    id: "custom",
    name: "Custom",
    short: "Custom",
    accent: "#a78bfa",
    keysUrl: "",
    keyHint: "key for that endpoint",
    caps: { image: true, pdf: false, audio: false, video: false, text: true, audioApi: false },
    defaultModel: "",
    models: [],
  },
};

export const PROVIDER_ORDER: ProviderId[] = ["openai", "anthropic", "google", "custom"];

export function modelLabel(provider: ProviderId, model: string): string {
  const found = PROVIDERS[provider].models.find((m) => m.id === model);
  return found ? found.label : model;
}

export function accepts(provider: ProviderId, kind: string): boolean {
  const caps = PROVIDERS[provider].caps;
  if (kind === "image") return caps.image;
  if (kind === "pdf") return caps.pdf;
  if (kind === "audio") return caps.audio;
  if (kind === "video") return caps.video;
  if (kind === "text") return caps.text;
  return false;
}
