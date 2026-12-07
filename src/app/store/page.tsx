import Link from "next/link";
import StoreChrome from "@/components/StoreChrome";
import { getDb } from "@/lib/db";
import { money } from "@/lib/ids";
import { STORE_PRODUCTS } from "@/lib/store-products";
import { allCards, toCardView } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function Box({ title }: { title: string }) {
  return (
    <div style={{ aspectRatio: "3 / 4", borderRadius: 8, background: "#E7E8F3", display: "flex", alignItems: "flex-end", padding: 16 }}>
      <span style={{ fontWeight: 700, color: "#3b3d63", fontSize: 17 }}>{title}</span>
    </div>
  );
}

export default function StorePage() {
  const singles = allCards(getDb()).filter((c) => c.status !== "held").map((c) => toCardView(c)).slice(0, 12);
  const section = (id: string, title: string, items: React.ReactNode) => (
    <section id={id} style={{ marginBottom: 48 }}>
      <h2 style={{ fontSize: 28, fontWeight: 700, marginBottom: 16 }}>{title}</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(6, 1fr)", gap: 22 }}>{items}</div>
    </section>
  );
  return (
    <StoreChrome>
      <main style={{ maxWidth: 1320, margin: "0 auto", padding: "36px 40px" }}>
        {section("singles", "Singles", singles.map((c) => (
          <Link key={c.id} href={`/store/${c.handle}`} style={{ display: "block" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.imageUrl ?? ""} alt={c.name} style={{ width: "100%", aspectRatio: "3 / 4", objectFit: "cover", borderRadius: 8, background: "#E7E8F3", opacity: c.available ? 1 : 0.55 }} />
            <div style={{ fontWeight: 600, marginTop: 8, fontSize: 17 }}>{c.name}{c.grade ? ` ${c.grade}` : ""}</div>
            <div style={{ fontSize: 16, color: "#55577a" }}>{c.available ? money(c.priceCents) : "Sold out"}</div>
          </Link>
        )))}
        {(["Sealed", "Preorders", "Memorabilia"] as const).map((col) =>
          section(col.toLowerCase(), col, STORE_PRODUCTS.filter((p) => p.collection === col).map((p) => (
            <div key={p.handle}>
              <Box title={p.title} />
              <div style={{ fontWeight: 600, marginTop: 8, fontSize: 17 }}>{p.title}</div>
              <div style={{ fontSize: 16, color: "#55577a" }}>{money(p.priceCents)}{p.note ? `. ${p.note}` : ""}</div>
            </div>
          ))),
        )}
      </main>
    </StoreChrome>
  );
}
