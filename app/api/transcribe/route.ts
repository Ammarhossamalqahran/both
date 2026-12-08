import { NextResponse } from "next/server";
import { PROVIDERS } from "@/lib/providers";
import type { ProviderId } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const TRANSCRIBE_PROMPT =
  "Transcribe this audio exactly as spoken, in its original language. Return only the transcript, no commentary. If there is no speech, return an empty string.";

async function transcribeWithOpenAI(file: File, apiKey: string): Promise<string> {
  const attempts = ["gpt-4o-transcribe", "whisper-1"];
  let lastError = "Transcription failed.";

  for (const model of attempts) {
    const form = new FormData();
    form.append("file", file, file.name || "audio.webm");
    form.append("model", model);
    const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}` },
      body: form,
    });
    const raw = await response.text();
    if (response.ok) {
      try {
        const parsed = JSON.parse(raw) as { text?: string };
        return (parsed.text ?? "").trim();
      } catch {
        return raw.trim();
      }
    }
    lastError = raw.slice(0, 400) || `HTTP ${response.status}`;
    if (!/model/i.test(raw)) break;
  }
  throw new Error(`OpenAI: ${lastError}`);
}

async function transcribeWithGemini(file: File, apiKey: string): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const response = await fetch(
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [
              { inline_data: { mime_type: file.type || "audio/webm", data: buffer.toString("base64") } },
              { text: TRANSCRIBE_PROMPT },
            ],
          },
        ],
        generationConfig: { temperature: 0 },
      }),
    },
  );
  const raw = await response.text();
  if (!response.ok) throw new Error(`Google: ${raw.slice(0, 400) || `HTTP ${response.status}`}`);
  try {
    const parsed = JSON.parse(raw) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = parsed.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    return text.trim();
  } catch {
    return "";
  }
}

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: "Expected multipart form data." }, { status: 400 });
  }

  const file = form.get("file");
  const provider = form.get("provider") as ProviderId | null;
  const apiKey = (form.get("apiKey") as string | null) ?? "";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No audio file received." }, { status: 400 });
  }
  if (!provider || !PROVIDERS[provider]) {
    return NextResponse.json({ error: "Unknown provider." }, { status: 400 });
  }
  if (!apiKey.trim()) {
    return NextResponse.json(
      { error: `No ${PROVIDERS[provider].name} API key for transcription.` },
      { status: 400 },
    );
  }
  if (!PROVIDERS[provider].caps.audioApi) {
    return NextResponse.json(
      { error: `${PROVIDERS[provider].name} has no audio transcription API.` },
      { status: 400 },
    );
  }

  try {
    const text =
      provider === "openai"
        ? await transcribeWithOpenAI(file, apiKey.trim())
        : await transcribeWithGemini(file, apiKey.trim());
    return NextResponse.json({ text });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Transcription failed.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
