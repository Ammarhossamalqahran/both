import { PARTICIPANT_COLORS } from "./group";
import { INSTINCT_PERSONA_NAME } from "./persona";
import { PROVIDERS } from "./providers";
import type { Conversation, Participant, Settings } from "./types";
import { uid } from "./utils";

const SETTINGS_KEY = "both:settings:v2";
const CONVOS_KEY = "both:conversations:v2";

export const defaultParticipants: Participant[] = [
  {
    id: "p-nova",
    name: "Nova",
    role: "Planner",
    provider: "openai",
    model: PROVIDERS.openai.defaultModel,
    color: PARTICIPANT_COLORS[0],
  },
  {
    id: "p-instinct",
    name: INSTINCT_PERSONA_NAME,
    role: "Assistant",
    provider: "anthropic",
    model: PROVIDERS.anthropic.defaultModel,
    color: PARTICIPANT_COLORS[1],
    persona: "instinct",
  },
  {
    id: "p-kai",
    name: "Kai",
    role: "Reviewer",
    provider: "google",
    model: PROVIDERS.google.defaultModel,
    color: PARTICIPANT_COLORS[2],
  },
];

export const defaultSettings: Settings = {
  keys: { openai: "", anthropic: "", google: "", custom: "" },
  voiceMode: "auto",
  systemPrompt: "",
  rounds: 2,
  participants: defaultParticipants,
  agentmail: { key: "", inbox: "" },
  resend: { key: "", from: "", inbound: "" },
};

export function newConversation(participants: Participant[], rounds: number): Conversation {
  const now = Date.now();
  return {
    id: uid(),
    title: "New thread",
    createdAt: now,
    updatedAt: now,
    participants: participants.map((p) => ({ ...p })),
    messages: [],
    rounds,
  };
}

export function newParticipant(existing: Participant[], kind: "model" | "email" = "model"): Participant {
  const used = new Set(existing.map((p) => p.color));
  const color = PARTICIPANT_COLORS.find((c) => !used.has(c)) ?? PARTICIPANT_COLORS[0];
  const name = ["Nova", "Ada", "Kai", "Vera", "Milo", "Juno"].find(
    (n) => !existing.some((p) => p.name.toLowerCase() === n.toLowerCase()),
  ) ?? "New mind";
  const index = existing.length % 3;
  const provider = (["openai", "anthropic", "google"] as const)[index];
  return {
    id: uid(),
    name: kind === "email" ? "Agent" : name,
    role: kind === "email" ? "External agent" : "Researcher",
    provider,
    model: PROVIDERS[provider].defaultModel,
    color,
    kind,
    address: kind === "email" ? "" : undefined,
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
      participants:
        Array.isArray(parsed.participants) && parsed.participants.length >= 2
          ? parsed.participants
          : defaultSettings.participants,
      rounds: typeof parsed.rounds === "number" ? parsed.rounds : defaultSettings.rounds,
      agentmail: { ...defaultSettings.agentmail, ...(parsed.agentmail || {}) },
      resend: { ...defaultSettings.resend, ...(parsed.resend || {}) },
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
    return (parsed as Conversation[]).filter((c) => c && Array.isArray(c.messages) && Array.isArray(c.participants));
  } catch {
    return [];
  }
}

export function saveConversations(convos: Conversation[]): void {
  const trimmedMessages = (convo: Conversation, keep: number): Conversation => ({
    ...convo,
    messages: convo.messages.slice(-keep).map((message) => ({
      ...message,
      status: message.status === "streaming" ? "stopped" : message.status,
      attachments: message.attachments.map((a) => ({ ...a, dataUrl: undefined, text: undefined })),
    })),
  });
  try {
    window.localStorage.setItem(CONVOS_KEY, JSON.stringify(convos.slice(0, 40)));
  } catch {
    try {
      const smaller = convos.slice(0, 20).map((convo) => trimmedMessages(convo, 60));
      window.localStorage.setItem(CONVOS_KEY, JSON.stringify(smaller));
    } catch {
      /* give up silently */
    }
  }
}
