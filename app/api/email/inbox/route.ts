import { NextResponse } from "next/server";
import {
  listMessages,
  readMessage,
  resolveAgentInbox,
  resolveAgentKey,
  stripSignature,
} from "@/lib/server/agentmail";
import { resendError, resolveInbound, resolveKey } from "@/lib/server/resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Body = {
  agentKey?: string;
  inbox?: string;
  key?: string;
  address?: string;
  token?: string;
  debug?: boolean;
};

type Reply = { id: string; from: string; subject: string; createdAt: string; text: string };

type Listed = {
  id?: string;
  from?: string;
  subject?: string;
  created_at?: string;
  to?: string[];
};

const RESEND_BASE = "https://api.resend.com";

async function listReceivedResend(key: string, address: string): Promise<Listed[]> {
  const url = `${RESEND_BASE}/emails/receiving?to=${encodeURIComponent(address)}&limit=50`;
  const response = await fetch(url, { headers: { authorization: `Bearer ${key}` } });
  const raw = await response.text();
  if (!response.ok) throw new Error(resendError(raw, response.status));
  const parsed = JSON.parse(raw) as { data?: Listed[] };
  return Array.isArray(parsed.data) ? parsed.data : [];
}

async function readReceivedResend(key: string, id: string): Promise<{ text: string; html: string }> {
  const response = await fetch(`${RESEND_BASE}/emails/receiving/${id}`, {
    headers: { authorization: `Bearer ${key}` },
  });
  const raw = await response.text();
  if (!response.ok) throw new Error(resendError(raw, response.status));
  const parsed = JSON.parse(raw) as { text?: string; html?: string };
  return { text: parsed.text ?? "", html: parsed.html ?? "" };
}

export async function POST(request: Request) {
  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const token = body.token?.trim();
  if (!token) return NextResponse.json({ error: "No thread tag." }, { status: 400 });

  const agentKey = resolveAgentKey(body.agentKey);
  const inbox = resolveAgentInbox(body.inbox);

  // AgentMail: the same inbox that sent the message receives the reply.
  if (agentKey && inbox) {
    let listed;
    try {
      listed = await listMessages(agentKey, inbox);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "Could not list the inbox." },
        { status: 502 },
      );
    }

    if (body.debug) {
      return NextResponse.json({
        transport: "agentmail",
        inbox,
        count: listed.length,
        all: listed.map((item) => ({
          id: item.message_id,
          from: item.from || "",
          to: item.to || [],
          subject: item.subject || "",
          timestamp: item.timestamp || "",
          labels: item.labels || [],
          preview: (item.preview || "").slice(0, 200),
        })),
      });
    }

    const tagged = listed
      .filter((item) => (item.labels || []).includes("received"))
      .filter((item) => (item.subject || "").toLowerCase().includes(token.toLowerCase()))
      .sort((a, b) => (b.timestamp || "").localeCompare(a.timestamp || ""))
      .slice(0, 5);

    const replies: Reply[] = [];
    for (const item of tagged) {
      try {
        const { text } = await readMessage(agentKey, inbox, item.message_id);
        replies.push({
          id: item.message_id,
          from: item.from || "",
          subject: item.subject || "",
          createdAt: item.timestamp || "",
          text: stripSignature(text),
        });
      } catch {
        /* one unreadable email should not sink the poll */
      }
    }

    if (replies.length) return NextResponse.json({ replies, transport: "agentmail" });

    // A reply may still arrive at the old Resend address, so look there too.
    const resendKey = resolveKey(body.key);
    const resendAddress = resolveInbound(body.address);
    if (resendKey && resendAddress) {
      try {
        const older = await pollResend(resendKey, resendAddress, token);
        if (older.length) return NextResponse.json({ replies: older, transport: "resend" });
      } catch {
        /* the AgentMail inbox is the source of truth; a Resend miss is not an error */
      }
    }

    return NextResponse.json({ replies, transport: "agentmail" });
  }

  // Optional fallback: Resend receiving.
  const key = resolveKey(body.key);
  const address = resolveInbound(body.address);

  if (!key) {
    return NextResponse.json(
      { error: "No email transport configured. Add an AgentMail key and inbox in Settings." },
      { status: 400 },
    );
  }
  if (!address) {
    return NextResponse.json(
      { error: "No receiving address on the server or in Settings." },
      { status: 400 },
    );
  }

  try {
    const replies = await pollResend(key, address, token);
    return NextResponse.json({ replies, transport: "resend" });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not list received email." },
      { status: 502 },
    );
  }
}

/** Received mail that carries the thread tag, newest first. */
async function pollResend(key: string, address: string, token: string): Promise<Reply[]> {
  const listed = await listReceivedResend(key, address);
  const tagged = listed
    .filter((item) => (item.subject || "").toLowerCase().includes(token.toLowerCase()))
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, 5);

  const replies: Reply[] = [];
  for (const item of tagged) {
    if (!item.id) continue;
    try {
      const { text } = await readReceivedResend(key, item.id);
      replies.push({
        id: item.id,
        from: item.from || "",
        subject: item.subject || "",
        createdAt: item.created_at || "",
        text,
      });
    } catch {
      /* one unreadable email should not sink the poll */
    }
  }
  return replies;
}
