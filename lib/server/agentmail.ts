/**
 * AgentMail is the app's email transport.
 *
 * One inbox sends and receives, on AgentMail's free plan (3 inboxes, 100 emails
 * a day), with no domain to buy and no DNS to edit. That is why it is the
 * default: Resend refuses to send from a domain you do not own, and every free
 * subdomain is rejected as a public domain.
 *
 * The key comes from the deployment's environment first, then from whatever the
 * browser sent, exactly like the model keys.
 */

const BASE = "https://api.agentmail.to";

export function resolveAgentKey(fromBrowser?: string): string {
  return (fromBrowser || "").trim() || (process.env.AGENTMAIL_API_KEY || "").trim();
}

export function resolveAgentInbox(fromBrowser?: string): string {
  return (fromBrowser || "").trim() || (process.env.AGENTMAIL_INBOX || "").trim();
}

export function agentKeySource(fromBrowser?: string): "browser" | "server" | "none" {
  if ((fromBrowser || "").trim()) return "browser";
  if ((process.env.AGENTMAIL_API_KEY || "").trim()) return "server";
  return "none";
}

/** AgentMail returns JSON errors; show the sentence, not the payload. */
export function agentError(raw: string, status: number): string {
  try {
    const parsed = JSON.parse(raw) as { message?: string; error?: string; detail?: string };
    const sentence = parsed?.message || parsed?.error || parsed?.detail;
    if (sentence) return `AgentMail: ${sentence}`;
  } catch {
    /* not JSON */
  }
  return `AgentMail: ${raw.slice(0, 200) || `HTTP ${status}`}`;
}

export type InboxMessage = {
  message_id: string;
  thread_id: string;
  from: string;
  to: string[];
  subject: string;
  timestamp: string;
  labels: string[];
  preview?: string;
};

async function call(key: string, path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
      ...(init?.headers || {}),
    },
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(agentError(raw, response.status));
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return {};
  }
}

export async function listMessages(key: string, inbox: string): Promise<InboxMessage[]> {
  const parsed = (await call(key, `/v0/inboxes/${encodeURIComponent(inbox)}/messages`)) as {
    messages?: InboxMessage[];
  };
  return Array.isArray(parsed.messages) ? parsed.messages : [];
}

export async function readMessage(
  key: string,
  inbox: string,
  messageId: string,
): Promise<{ text: string; html: string }> {
  const parsed = (await call(
    key,
    `/v0/inboxes/${encodeURIComponent(inbox)}/messages/${encodeURIComponent(messageId)}`,
  )) as { text?: string; extracted_text?: string; html?: string };
  return { text: parsed.text || parsed.extracted_text || "", html: parsed.html || "" };
}

export async function sendMessage(
  key: string,
  inbox: string,
  input: { to: string; subject: string; text: string },
): Promise<{ id: string | null; threadId: string | null }> {
  const parsed = (await call(key, `/v0/inboxes/${encodeURIComponent(inbox)}/messages/send`, {
    method: "POST",
    body: JSON.stringify({ to: [input.to], subject: input.subject, text: input.text }),
  })) as { message_id?: string; thread_id?: string };
  return { id: parsed.message_id ?? null, threadId: parsed.thread_id ?? null };
}

/** AgentMail adds a signature block; drop it so the reply reads as one answer. */
export function stripSignature(text: string): string {
  return (text || "")
    .replace(/\r?\n--\r?\nSent via AgentMail\s*$/i, "")
    .replace(/\r?\nSent via AgentMail\s*$/i, "")
    .trim();
}
