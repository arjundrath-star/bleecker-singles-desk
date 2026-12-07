import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { listEvents } from "@/lib/events";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const after = Number(new URL(req.url).searchParams.get("after") ?? 0) || 0;
  return NextResponse.json({ events: listEvents(getDb(), after, after ? 100 : 40) });
}
