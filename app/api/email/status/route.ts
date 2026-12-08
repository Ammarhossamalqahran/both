import { NextResponse } from "next/server";
import { resolveStatus } from "@/lib/server/resend";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request: Request) {
  let body: { key?: string; from?: string; address?: string } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }
  const status = await resolveStatus(body);
  return NextResponse.json(status);
}
