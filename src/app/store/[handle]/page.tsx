import { notFound } from "next/navigation";
import BuyBox from "@/components/BuyBox";
import StoreChrome from "@/components/StoreChrome";
import { getDb } from "@/lib/db";
import type { CardRow } from "@/lib/ports";
import { toCardView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = await params;
  const row = getDb().prepare("SELECT * FROM cards WHERE shopify_handle = ? AND status != 'held'").get(handle) as CardRow | undefined;
  if (!row) notFound();
  const c = toCardView(row);
  return (
    <StoreChrome>
      <main style={{ maxWidth: 1320, margin: "0 auto", padding: "40px", display: "grid", gridTemplateColumns: "520px 1fr", gap: 64 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={c.imageUrl ?? ""} alt={c.name} style={{ width: 520, height: 693, objectFit: "contain", background: "#F3F4F6", borderRadius: 10 }} />
        <div style={{ paddingTop: 12 }}>
          <div style={{ fontSize: 16, color: "#6B7280" }}>Singles</div>
          <h1 style={{ fontSize: 40, fontWeight: 600, lineHeight: 1.15, marginTop: 6 }}>
            {c.name}{c.grade ? ` ${c.grade}` : ""}
          </h1>
          <div style={{ fontSize: 18, color: "#374151", marginTop: 10, lineHeight: 1.6 }}>
            <div>{c.setName}, {c.number}{c.language === "JP" ? ", Japanese" : ""}</div>
            <div>{c.grade ? `Graded ${c.grade}${c.certNumber ? `, cert ${c.certNumber}` : ""}` : "Raw, ungraded"}</div>
            <div>SKU {c.sku}</div>
          </div>
          <BuyBox initial={c} />
        </div>
      </main>
    </StoreChrome>
  );
}
