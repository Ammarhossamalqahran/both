import type { Conversation, PaneConfig, Settings } from "./types";
import { PROVIDERS } from "./providers";
import { uid } from "./utils";

const SETTINGS_KEY = "both:settings:v1";
const CONVOS_KEY = "both:conversations:v1";

export const defaultPanes: [PaneConfig, PaneConfig] = [
  { provider: "openai", model: PROVIDERS.openai.defaultModel },
  { provider: "anthropic", model: PROVIDERS.anthropic.defaultModel },
];

export const defaultSettings: Settings = {
  keys: { openai: "", anthropic: "", google: "", custom: "" },
  panes: defaultPanes,
  systemPrompt: "",
  voiceMode: "auto",
};

export function newConversation(panes: [PaneConfig, PaneConfig]): Conversation {
  const now = Date.now();
  return {
    id: uid(),
    title: "New chat",
    createdAt: now,
    updatedAt: now,
    panes: [{ ...panes[0] }, { ...panes[1] }],
    turns: [],
  };
}

export function loadSettings(): Settings {
  if (typeof window === "undefined") return defaultSettings;
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaultSettings;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      ...defaultSettings,
      ...parsed,
      keys: { ...defaultSettings.keys, ...(parsed.keys || {}) },
      panes: parsed.panes && parsed.panes.length === 2 ? parsed.panes : defaultSettings.panes,
    };
  } catch {
    return defaultSettings;
  }
}

export function saveSettings(settings: Settings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    /* storage full or blocked */
  }
}

export function loadConversations(): Conversation[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CONVOS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as Conversation[];
  } catch {
    return [];
  }
}

export function saveConversations(convos: Conversation[]): void {
  try {
    window.localStorage.setItem(CONVOS_KEY, JSON.stringify(convos.slice(0, 40)));
  } catch {
    /* storage full: drop attachments from older turns */
    try {
      const trimmed = convos.slice(0, 20).map((c) => ({
        ...c,
        turns: c.turns.map((t) => ({
          ...t,
          attachments: t.attachments.map((a) => ({ ...a, dataUrl: undefined, text: undefined })),
        })),
      }));
      window.localStorage.setItem(CONVOS_KEY, JSON.stringify(trimmed));
    } catch {
      /* give up silently */
    }
  }
}
