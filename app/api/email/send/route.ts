import { NextResponse } from "next/server";
import { resolveAgentInbox, resolveAgentKey, sendMessage } from "@/lib/server/agentmail";
import { resendError, resolveFrom, resolveInbound, resolveKey, resolveStatus } from "@/lib/server/resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Body = {
  agentKey?: string;
  inbox?: string;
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

  const to = body.to?.trim();
  const subject = body.subject?.trim();

  if (!to) return NextResponse.json({ error: "This email agent has no address." }, { status: 400 });
  if (!subject) return NextResponse.json({ error: "No subject." }, { status: 400 });
  if (!body.text?.trim()) return NextResponse.json({ error: "Nothing to send." }, { status: 400 });

  const agentKey = resolveAgentKey(body.agentKey);
  const inbox = resolveAgentInbox(body.inbox);

  if (agentKey && inbox) {
    try {
      const sent = await sendMessage(agentKey, inbox, { to, subject, text: body.text });
      return NextResponse.json({ id: sent.id, threadId: sent.threadId, transport: "agentmail", from: inbox });
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Could not send the email." },
        { status: 502 },
      );
    }
  }

  if (agentKey && !inbox) {
    return NextResponse.json(
      { error: "The AgentMail key is set but no inbox address is. Add the address in Settings." },
      { status: 400 },
    );
  }

  // Optional fallback: Resend, which can only send from a domain you own.
  const key = resolveKey(body.key);
  let from = resolveFrom(body.from);
  const replyTo = body.replyTo?.trim() || resolveInbound();

  if (!key) {
    return NextResponse.json(
      { error: "No email transport configured. Add an AgentMail key and inbox in Settings." },
      { status: 400 },
    );
  }
  if (!from) {
    const status = await resolveStatus({ key, address: replyTo });
    if (status.from) from = status.from;
    if (!status.canSend) {
      return NextResponse.json(
        {
          error:
            status.error ||
            "Resend will not send to another address until a domain is verified in Resend.",
        },
        { status: 400 },
      );
    }
  }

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
        reply_to: replyTo ? [replyTo] : undefined,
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
    const detail = resendError(raw, response.status);
    return NextResponse.json(
      { error: detail },
      { status: response.status === 401 || response.status === 403 ? 401 : 400 },
    );
  }

  return NextResponse.json({ id: parsed?.id ?? null, transport: "resend" });
}
