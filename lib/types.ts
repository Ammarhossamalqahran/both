export type ProviderId = "openai" | "anthropic" | "google" | "custom";

export type AttachmentKind = "image" | "video" | "audio" | "pdf" | "text" | "file";

export type Attachment = {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: AttachmentKind;
  dataUrl?: string;
  text?: string;
};

export type PaneId = "a" | "b";

export type PaneConfig = {
  provider: ProviderId;
  model: string;
  /** Only for the custom OpenAI-compatible provider. */
  baseUrl?: string;
};

export type AnswerStatus = "idle" | "streaming" | "done" | "error" | "stopped";

export type Answer = {
  text: string;
  status: AnswerStatus;
  error?: string;
  ms?: number;
  provider: ProviderId;
  model: string;
};

export type Turn = {
  id: string;
  text: string;
  attachments: Attachment[];
  createdAt: number;
  answers: Record<PaneId, Answer>;
};

export type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  panes: [PaneConfig, PaneConfig];
  turns: Turn[];
};

export type VoiceMode = "auto" | "ai" | "browser";

export type Settings = {
  keys: Record<ProviderId, string>;
  panes: [PaneConfig, PaneConfig];
  systemPrompt: string;
  voiceMode: VoiceMode;
};

export type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  attachments: Attachment[];
};
