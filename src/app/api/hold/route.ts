import { NextResponse } from "next/server";
import { z } from "zod";
import { hold, release } from "@/lib/availability";
import { toCardView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ cardId: z.number().int(), action: z.enum(["hold", "release"]) });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  try {
    const card = parsed.data.action === "hold" ? await hold(parsed.data.cardId) : await release(parsed.data.cardId);
    return NextResponse.json({ ok: true, card: toCardView(card) });
  } catch (err) {
    return NextResponse.json({ ok: false, error: (err as Error).message }, { status: 409 });
  }
}
