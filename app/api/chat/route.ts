import { NextResponse } from "next/server";
import { buildRequest, extractDelta, upstreamError } from "@/lib/server/provider-requests";
import { PROVIDERS } from "@/lib/providers";
import type { ChatMessage, ProviderId } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

type Body = {
  provider?: ProviderId;
  model?: string;
  apiKey?: string;
  system?: string;
  baseUrl?: string;
  messages?: ChatMessage[];
};

const encoder = new TextEncoder();

function sse(payload: unknown): Uint8Array {
  return encoder.encode(`data: ${JSON.stringify(payload)}\n\n`);
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const { provider, model, apiKey } = body;
  const messages = body.messages ?? [];
  const system = body.system ?? "";

  if (!provider || !PROVIDERS[provider]) {
    return NextResponse.json({ error: "Unknown provider." }, { status: 400 });
  }
  if (!model) {
    return NextResponse.json({ error: "Pick a model for this pane." }, { status: 400 });
  }
  if (provider === "custom" && !body.baseUrl?.trim()) {
    return NextResponse.json(
      { error: "This pane is set to a custom endpoint but has no base URL. Add one in the model picker." },
      { status: 400 },
    );
  }
  if (!apiKey || !apiKey.trim()) {
    return NextResponse.json(
      {
        error:
          provider === "custom"
            ? "No API key for this custom endpoint. Add one in Settings."
            : `No ${PROVIDERS[provider].name} API key. Add one in Settings.`,
      },
      { status: 400 },
    );
  }
  if (!messages.length) {
    return NextResponse.json({ error: "Nothing to send." }, { status: 400 });
  }

  let upstream;
  try {
    upstream = buildRequest(provider, model, apiKey.trim(), system, messages, body.baseUrl?.trim());
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not build the request." },
      { status: 400 },
    );
  }

  let response: Response;
  try {
    response = await fetch(upstream.url, {
      method: "POST",
      headers: upstream.headers,
      body: JSON.stringify(upstream.body),
      signal: request.signal,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Network error";
    return NextResponse.json(
      { error: `Could not reach ${PROVIDERS[provider].name}: ${message}` },
      { status: 502 },
    );
  }

  if (!response.ok || !response.body) {
    const raw = await response.text().catch(() => "");
    let parsed: unknown = null;
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    const detail = upstreamError(parsed, raw.slice(0, 500) || `HTTP ${response.status}`);
    return NextResponse.json(
      { error: `${PROVIDERS[provider].name}: ${detail}` },
      { status: response.status === 401 || response.status === 403 ? 401 : 400 },
    );
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const reader = response.body!.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let index = buffer.indexOf("\n\n");
          while (index >= 0) {
            const rawEvent = buffer.slice(0, index);
            buffer = buffer.slice(index + 2);
            for (const line of rawEvent.split("\n")) {
              const trimmed = line.trim();
              if (!trimmed.startsWith("data:")) continue;
              const payload = trimmed.slice(5).trim();
              if (!payload || payload === "[DONE]") continue;
              try {
                const json = JSON.parse(payload);
                if (json && typeof json === "object" && "error" in json) {
                  controller.enqueue(sse({ type: "error", message: upstreamError(json, "Provider error") }));
                  continue;
                }
                const delta = extractDelta(provider, json);
                if (delta) controller.enqueue(sse({ type: "delta", text: delta }));
              } catch {
                /* partial or non-JSON event: skip */
              }
            }
            index = buffer.indexOf("\n\n");
          }
        }
        controller.enqueue(sse({ type: "done" }));
      } catch (error) {
        if ((error as Error)?.name !== "AbortError") {
          const message = error instanceof Error ? error.message : "Stream failed";
          controller.enqueue(sse({ type: "error", message }));
        }
      } finally {
        controller.close();
        reader.releaseLock();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no",
    },
  });
}
