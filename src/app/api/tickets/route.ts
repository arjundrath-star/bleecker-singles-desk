import { NextResponse } from "next/server";
import { z } from "zod";
import { markPulled } from "@/lib/availability";
import { getDb } from "@/lib/db";
import { openTickets } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ tickets: openTickets(getDb()) });
}

const Body = z.object({ ticketId: z.number().int() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const ok = markPulled(parsed.data.ticketId);
  return NextResponse.json({ ok }, { status: ok ? 200 : 409 });
}
