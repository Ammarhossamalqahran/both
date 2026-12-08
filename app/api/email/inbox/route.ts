import { NextResponse } from "next/server";
import { resendError, resolveInbound, resolveKey } from "@/lib/server/resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Body = { key?: string; address?: string; token?: string };

type Listed = {
  id?: string;
  from?: string;
  subject?: string;
  created_at?: string;
  to?: string[];
};

const BASE = "https://api.resend.com";

async function listReceived(key: string, address: string): Promise<Listed[]> {
  const url = `${BASE}/emails/receiving?to=${encodeURIComponent(address)}&limit=50`;
  const response = await fetch(url, { headers: { authorization: `Bearer ${key}` } });
  const raw = await response.text();
  if (!response.ok) throw new Error(resendError(raw, response.status));
  const parsed = JSON.parse(raw) as { data?: Listed[] };
  return Array.isArray(parsed.data) ? parsed.data : [];
}

async function readReceived(key: string, id: string): Promise<{ text: string; html: string }> {
  const response = await fetch(`${BASE}/emails/receiving/${id}`, {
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

  const key = resolveKey(body.key);
  const address = resolveInbound(body.address);
  const token = body.token?.trim();

  if (!key) {
    return NextResponse.json({ error: "No Resend API key on the server or in Settings." }, { status: 400 });
  }
  if (!address) {
    return NextResponse.json(
      { error: "No receiving address on the server or in Settings." },
      { status: 400 },
    );
  }
  if (!token) return NextResponse.json({ error: "No thread tag." }, { status: 400 });

  let listed: Listed[];
  try {
    listed = await listReceived(key, address);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not list received email." },
      { status: 502 },
    );
  }

  const tagged = listed.filter((item) => (item.subject || "").toLowerCase().includes(token.toLowerCase()));
  const replies: { id: string; from: string; subject: string; createdAt: string; text: string }[] = [];

  for (const item of tagged.slice(0, 5)) {
    if (!item.id) continue;
    try {
      const { text } = await readReceived(key, item.id);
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

  return NextResponse.json({ replies });
}
