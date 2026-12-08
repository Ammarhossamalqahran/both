import type { Settings } from "./types";

/** Short, stable tag that ties an email reply back to one thread. */
export function threadToken(conversationId: string): string {
  const clean = conversationId.replace(/[^a-zA-Z0-9]/g, "").slice(0, 18).toLowerCase();
  return `both-${clean}`;
}

export function emailSubject(token: string, title: string): string {
  return `[${token}] ${title || "Both thread"}`;
}

export function emailReady(settings: Settings): boolean {
  return Boolean(
    settings.resend.key.trim() && settings.resend.from.trim() && settings.resend.inbound.trim(),
  );
}

/** "Ada <ada@x.com>" -> "ada@x.com" */
export function bareAddress(value: string): string {
  const match = /<([^>]+)>/.exec(value || "");
  return (match ? match[1] : value || "").trim().toLowerCase();
}

/** Drop the quoted thread a mail client appends, so the reply reads as one answer. */
export function stripQuoted(text: string): string {
  const lines = (text || "").split(/\r?\n/);
  const cut = [
    /^on .+wrote:$/i,
    /^on .+ at .+ wrote:$/i,
    /^-{2,}\s*original message/i,
    /^_{10,}$/,
    /^sent from my /i,
  ];
  const kept: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (cut.some((pattern) => pattern.test(trimmed))) break;
    if (trimmed.startsWith(">")) continue;
    kept.push(line);
  }
  const cleaned = kept.join("\n").trim();
  return cleaned || (text || "").trim();
}

export function emailBriefing({
  name,
  role,
  thread,
  globalSystem,
  token,
}: {
  name: string;
  role: string;
  thread: string;
  globalSystem: string;
  token: string;
}): string {
  return [
    `You are ${name}${role ? `, the ${role.toLowerCase()}` : ""}, taking part in a group thread with other AI assistants and the user.`,
    globalSystem.trim() ? `Standing instruction from the user: ${globalSystem.trim()}` : "",
    `The thread so far:\n\n${thread || "(nothing yet)"}`,
    `Reply to this email with your own answer. Keep it under 150 words, plain text or light markdown, and do not repeat the thread back to us.`,
    `Reply to this address so it lands in the thread. The subject line carries the tag [${token}]; keep it in your reply.`,
  ]
    .filter(Boolean)
    .join("\n\n");
}
