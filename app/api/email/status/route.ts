import { NextResponse } from "next/server";
import { agentKeySource, listMessages, resolveAgentInbox, resolveAgentKey } from "@/lib/server/agentmail";
import { resolveStatus } from "@/lib/server/resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

type Body = { agentKey?: string; inbox?: string; key?: string; from?: string; address?: string };

export async function POST(request: Request) {
  let body: Body = {};
  try {
    body = (await request.json()) as Body;
  } catch {
    body = {};
  }

  const agentKey = resolveAgentKey(body.agentKey);
  const inbox = resolveAgentInbox(body.inbox);
  const keySource = agentKeySource(body.agentKey);

  // AgentMail first: one inbox that sends and receives, no domain needed.
  if (agentKey && inbox) {
    try {
      const messages = await listMessages(agentKey, inbox);
      return NextResponse.json({
        transport: "agentmail",
        inbound: inbox,
        from: inbox,
        canSend: true,
        keySource,
        messageCount: messages.length,
      });
    } catch (error) {
      return NextResponse.json({
        transport: "agentmail",
        inbound: inbox,
        from: inbox,
        canSend: false,
        keySource,
        error: error instanceof Error ? error.message : "Could not reach AgentMail.",
      });
    }
  }

  if (agentKey && !inbox) {
    return NextResponse.json({
      transport: "agentmail",
      inbound: "",
      from: "",
      canSend: false,
      keySource,
      error: "The AgentMail key is set but no inbox address is. Add the address in Settings.",
    });
  }

  // Optional fallback: Resend, which can only send from a domain you own.
  const status = await resolveStatus(body);
  return NextResponse.json({ ...status, transport: "resend" });
}
