import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { parseRole, ROLE_COOKIE } from "@/lib/roles";
import { approveReprice } from "@/lib/watch";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ cardId: z.number().int() });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const role = parseRole((await cookies()).get(ROLE_COOKIE)?.value);
  const result = await approveReprice(parsed.data.cardId, role);
  return NextResponse.json(result, { status: result.ok ? 200 : 403 });
}
