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

/** A provider + model pair. Kept from the two-column version so the picker still works. */
export type PaneConfig = {
  provider: ProviderId;
  model: string;
  /** Only for the custom OpenAI-compatible provider. */
  baseUrl?: string;
};

export type ParticipantKind = "model" | "email";

export type Participant = {
  id: string;
  name: string;
  /** Free text: Planner, Builder, Reviewer, anything he types. */
  role: string;
  provider: ProviderId;
  model: string;
  baseUrl?: string;
  color: string;
  /** Set for the Instinct persona participant. */
  persona?: PersonaId;
  /** "email" participants are real assistants reached by mail, not provider calls. */
  kind?: ParticipantKind;
  /** Their email address, for kind "email". */
  address?: string;
};

export type MessageStatus = "streaming" | "done" | "error" | "stopped" | "waiting";

export type PlanTask = { title: string; owner: string; detail: string };

export type PlanOption = { name: string; tradeoff: string };

export type PlanStatus = "draft" | "approved" | "rejected" | "superseded";

export type PlanReview = {
  participantId: string;
  name: string;
  verdict: "accept" | "amend";
  note: string;
};

export type PlanData = {
  title: string;
  /** The approaches the room compared. */
  options: PlanOption[];
  /** The option that won, and why. */
  chosen: { option: string; why: string };
  /** Ordered: what happens first is first. */
  tasks: PlanTask[];
  reviews: PlanReview[];
  /** Nothing runs until the user approves. */
  status: PlanStatus;
  revision: number;
  decidedAt?: number;
};

export type ThreadMessage = {
  id: string;
  kind: "user" | "participant" | "plan";
  authorId: string | null;
  name: string;
  role: string;
  color: string;
  text: string;
  status: MessageStatus;
  error?: string;
  ms?: number;
  createdAt: number;
  /** 0 is the opening answers, 1..n are discussion rounds. */
  round: number;
  phase: "opening" | "discussion" | "plan";
  attachments: Attachment[];
  mentions: string[];
  skipped: string[];
  /** Set when this message was sent to an email agent and is waiting for the reply. */
  emailTo?: string;
  emailSentAt?: number;
  plan?: PlanData;
};

export type Conversation = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  participants: Participant[];
  messages: ThreadMessage[];
  /** Discussion rounds after the opening answers. */
  rounds: number;
  /** True for the built-in sample thread, whose answers are saved examples, not live output. */
  demo?: boolean;
};

export type VoiceMode = "auto" | "ai" | "browser";

export type EmailSettings = {
  /** Resend API key. Browser only, sent per request. Optional fallback. */
  key: string;
  /** Address the app sends from. Must be on a domain verified in Resend. */
  from: string;
  /** Address Resend receives at; replies come back here. */
  inbound: string;
};

export type AgentMailSettings = {
  /** AgentMail API key. Typed here only when the deployment does not hold it. */
  key: string;
  /** The inbox address that sends and receives, e.g. both-app@agentmail.to. */
  inbox: string;
};

export type Settings = {
  keys: Record<ProviderId, string>;
  voiceMode: VoiceMode;
  systemPrompt: string;
  rounds: number;
  /** Template for new chats. */
  participants: Participant[];
  /** Default transport: one AgentMail inbox that sends and receives. */
  agentmail: AgentMailSettings;
  /** Optional fallback for people who own a domain verified in Resend. */
  resend: EmailSettings;
};

/** Payload shape the provider routes expect. */
export type ChatMessage = {
  role: "user" | "assistant";
  text: string;
  attachments: Attachment[];
};

export const MIN_PARTICIPANTS = 2;
export const MAX_PARTICIPANTS = 4;

/** Marks a participant that runs the Instinct persona prompt on the user's own key. */
export type PersonaId = "instinct";
