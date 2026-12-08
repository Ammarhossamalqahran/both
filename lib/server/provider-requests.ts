import { PROVIDERS } from "@/lib/providers";
import type { Attachment, ChatMessage, ProviderId } from "@/lib/types";

const OPENAI_BASE = process.env.OPENAI_BASE_URL?.replace(/\/$/, "") || "https://api.openai.com/v1";
const ANTHROPIC_BASE = process.env.ANTHROPIC_BASE_URL?.replace(/\/$/, "") || "https://api.anthropic.com/v1";
const GOOGLE_BASE =
  process.env.GOOGLE_BASE_URL?.replace(/\/$/, "") || "https://generativelanguage.googleapis.com/v1beta";

export type UpstreamRequest = {
  url: string;
  headers: Record<string, string>;
  body: unknown;
};

function dataUrlParts(dataUrl: string): { mediaType: string; data: string } | null {
  const match = /^data:([^;]+);base64,(.*)$/s.exec(dataUrl);
  if (!match) return null;
  return { mediaType: match[1], data: match[2] };
}

/** Text a model should see, plus an honest note about what it could not read. */
function composeText(message: ChatMessage, provider: ProviderId): string {
  const caps = PROVIDERS[provider].caps;
  const chunks: string[] = [];
  if (message.text.trim()) chunks.push(message.text.trim());

  const skipped: string[] = [];
  for (const att of message.attachments) {
    if (att.kind === "text" && att.text) {
      chunks.push(`Attached file: ${att.name}\n\`\`\`\n${att.text.slice(0, 60000)}\n\`\`\``);
      continue;
    }
    const ok =
      (att.kind === "image" && caps.image) ||
      (att.kind === "pdf" && caps.pdf) ||
      (att.kind === "audio" && caps.audio) ||
      (att.kind === "video" && caps.video);
    if (!ok) skipped.push(`${att.name} (${att.kind})`);
  }

  if (skipped.length) {
    chunks.push(
      `[The user attached ${skipped.length} file(s) that this model cannot read directly: ${skipped.join(
        ", ",
      )}. Say so plainly if the answer depends on them.]`,
    );
  }
  return chunks.join("\n\n");
}

function mediaAttachments(message: ChatMessage, provider: ProviderId): Attachment[] {
  const caps = PROVIDERS[provider].caps;
  return message.attachments.filter((att) => {
    if (!att.dataUrl) return false;
    if (att.kind === "image") return caps.image;
    if (att.kind === "pdf") return caps.pdf;
    if (att.kind === "audio") return caps.audio;
    if (att.kind === "video") return caps.video;
    return false;
  });
}

function mergeRoles<T extends { role: string }>(messages: T[], merge: (a: T, b: T) => T): T[] {
  const out: T[] = [];
  for (const message of messages) {
    const last = out[out.length - 1];
    if (last && last.role === message.role) {
      out[out.length - 1] = merge(last, message);
    } else {
      out.push(message);
    }
  }
  return out;
}

export function buildOpenAI(
  model: string,
  apiKey: string,
  system: string,
  messages: ChatMessage[],
  baseUrl: string = OPENAI_BASE,
): UpstreamRequest {
  const mapped = messages.map((m) => {
    if (m.role === "assistant") return { role: "assistant", content: m.text || "(no answer)" };
    const parts: unknown[] = [{ type: "text", text: composeText(m, "openai") }];
    for (const att of mediaAttachments(m, "openai")) {
      if (att.kind === "image" && att.dataUrl) {
        parts.push({ type: "image_url", image_url: { url: att.dataUrl, detail: "auto" } });
      }
    }
    return { role: "user", content: parts };
  });

  return {
    url: `${baseUrl.replace(/\/+$/, "")}/chat/completions`,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: {
      model,
      stream: true,
      messages: system.trim()
        ? [{ role: "system", content: system.trim() }, ...mapped]
        : mapped,
    },
  };
}

type AnthropicBlock = Record<string, unknown>;
type AnthropicMessage = { role: "user" | "assistant"; content: AnthropicBlock[] };

export function buildAnthropic(
  model: string,
  apiKey: string,
  system: string,
  messages: ChatMessage[],
): UpstreamRequest {
  const mapped: AnthropicMessage[] = messages.map((m) => {
    if (m.role === "assistant") {
      return { role: "assistant", content: [{ type: "text", text: m.text || "(no answer)" }] };
    }
    const blocks: AnthropicBlock[] = [];
    for (const att of mediaAttachments(m, "anthropic")) {
      const parsed = att.dataUrl ? dataUrlParts(att.dataUrl) : null;
      if (!parsed) continue;
      if (att.kind === "image") {
        blocks.push({
          type: "image",
          source: { type: "base64", media_type: parsed.mediaType, data: parsed.data },
        });
      } else if (att.kind === "pdf") {
        blocks.push({
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data: parsed.data },
          title: att.name,
        });
      }
    }
    blocks.push({ type: "text", text: composeText(m, "anthropic") });
    return { role: "user", content: blocks };
  });

  const merged = mergeRoles(mapped, (a, b) => ({ role: a.role, content: [...a.content, ...b.content] }));

  return {
    url: `${ANTHROPIC_BASE}/messages`,
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: {
      model,
      max_tokens: 8000,
      stream: true,
      ...(system.trim() ? { system: system.trim() } : {}),
      messages: merged,
    },
  };
}

type GeminiPart = Record<string, unknown>;
type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };

export function buildGemini(
  model: string,
  apiKey: string,
  system: string,
  messages: ChatMessage[],
): UpstreamRequest {
  const mapped: GeminiContent[] = messages.map((m) => {
    if (m.role === "assistant") {
      return { role: "model", parts: [{ text: m.text || "(no answer)" }] };
    }
    const parts: GeminiPart[] = [];
    for (const att of mediaAttachments(m, "google")) {
      const parsed = att.dataUrl ? dataUrlParts(att.dataUrl) : null;
      if (!parsed) continue;
      parts.push({ inline_data: { mime_type: parsed.mediaType, data: parsed.data } });
    }
    parts.push({ text: composeText(m, "google") });
    return { role: "user", parts };
  });

  const merged = mergeRoles(mapped, (a, b) => ({ role: a.role, parts: [...a.parts, ...b.parts] }));

  return {
    url: `${GOOGLE_BASE}/models/${encodeURIComponent(
      model,
    )}:streamGenerateContent?alt=sse`,
    headers: {
      "content-type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: {
      contents: merged,
      ...(system.trim() ? { systemInstruction: { parts: [{ text: system.trim() }] } } : {}),
      generationConfig: { maxOutputTokens: 8192 },
    },
  };
}

export function buildRequest(
  provider: ProviderId,
  model: string,
  apiKey: string,
  system: string,
  messages: ChatMessage[],
  baseUrl?: string,
): UpstreamRequest {
  if (provider === "openai") return buildOpenAI(model, apiKey, system, messages);
  if (provider === "custom") {
    if (!baseUrl) throw new Error("This pane needs a base URL.");
    return buildOpenAI(model, apiKey, system, messages, baseUrl);
  }
  if (provider === "anthropic") return buildAnthropic(model, apiKey, system, messages);
  return buildGemini(model, apiKey, system, messages);
}

/** Pull the text delta out of one provider's SSE payload. */
export function extractDelta(provider: ProviderId, payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const data = payload as Record<string, unknown>;

  if (provider === "openai") {
    const choices = data.choices as Array<Record<string, unknown>> | undefined;
    const delta = choices?.[0]?.delta as Record<string, unknown> | undefined;
    const content = delta?.content;
    return typeof content === "string" ? content : "";
  }

  if (provider === "anthropic") {
    if (data.type === "content_block_delta") {
      const delta = data.delta as Record<string, unknown> | undefined;
      if (delta?.type === "text_delta" && typeof delta.text === "string") return delta.text;
    }
    return "";
  }

  const candidates = data.candidates as Array<Record<string, unknown>> | undefined;
  const content = candidates?.[0]?.content as Record<string, unknown> | undefined;
  const parts = content?.parts as Array<Record<string, unknown>> | undefined;
  if (!parts) return "";
  return parts.map((p) => (typeof p.text === "string" ? p.text : "")).join("");
}

export function upstreamError(payload: unknown, fallback: string): string {
  if (payload && typeof payload === "object") {
    const data = payload as Record<string, unknown>;
    const err = data.error;
    if (typeof err === "string") return err;
    if (err && typeof err === "object") {
      const message = (err as Record<string, unknown>).message;
      if (typeof message === "string") return message;
    }
    if (typeof data.message === "string") return data.message;
  }
  return fallback;
}
