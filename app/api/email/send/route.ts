import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Body = {
  key?: string;
  from?: string;
  to?: string;
  replyTo?: string;
  subject?: string;
  text?: string;
};

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const key = body.key?.trim();
  const from = body.from?.trim();
  const to = body.to?.trim();
  const subject = body.subject?.trim();

  if (!key) return NextResponse.json({ error: "No Resend API key. Add one in Settings." }, { status: 400 });
  if (!from) return NextResponse.json({ error: "No sending address. Add one in Settings." }, { status: 400 });
  if (!to) return NextResponse.json({ error: "This email agent has no address." }, { status: 400 });
  if (!subject) return NextResponse.json({ error: "No subject." }, { status: 400 });
  if (!body.text?.trim()) return NextResponse.json({ error: "Nothing to send." }, { status: 400 });

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${key}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        text: body.text,
        reply_to: body.replyTo?.trim() ? [body.replyTo.trim()] : undefined,
      }),
      signal: request.signal,
    });
  } catch (error) {
    return NextResponse.json(
      { error: `Could not reach Resend: ${error instanceof Error ? error.message : "network error"}` },
      { status: 502 },
    );
  }

  const raw = await response.text();
  let parsed: { id?: string; message?: string; name?: string } | null = null;
  try {
    parsed = JSON.parse(raw) as { id?: string; message?: string; name?: string };
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const detail = parsed?.message || parsed?.name || raw.slice(0, 300) || `HTTP ${response.status}`;
    return NextResponse.json({ error: `Resend: ${detail}` }, { status: response.status === 401 ? 401 : 400 });
  }

  return NextResponse.json({ id: parsed?.id ?? null });
}
