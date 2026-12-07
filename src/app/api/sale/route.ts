import { NextResponse } from "next/server";
import { z } from "zod";
import { recordSale } from "@/lib/availability";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  cardId: z.number().int(),
  channel: z.enum(["pos", "online"]),
  locationId: z.enum(["WV", "UWS"]).optional(),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { cardId, channel, locationId } = parsed.data;
  const result = await recordSale(cardId, channel, locationId);
  return NextResponse.json(result, { status: result.ok ? 200 : 409 });
}
