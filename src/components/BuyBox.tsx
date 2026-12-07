"use client";
import { useEffect, useRef, useState } from "react";
import { money } from "@/lib/ids";
import { justSold } from "@/lib/ids";
import type { CardView } from "@/lib/views";

/** Polls the card every second so the button flips to Sold out without a reload. */
export default function BuyBox({ initial }: { initial: CardView }) {
  const [card, setCard] = useState(initial);
  const [flash, setFlash] = useState(false);
  const [added, setAdded] = useState(false);
  const was = useRef(initial.available);

  useEffect(() => {
    if (!initial.available && justSold(initial)) {
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 1500);
      return () => clearTimeout(t);
    }
  }, [initial]);

  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const r = await fetch(`/api/cards?handle=${encodeURIComponent(initial.handle ?? "")}`, { cache: "no-store" });
        if (!r.ok) return;
        const { card: next } = (await r.json()) as { card: CardView };
        if (was.current && !next.available) {
          setFlash(true);
          setTimeout(() => setFlash(false), 1500);
        }
        was.current = next.available;
        setCard(next);
      } catch {}
    }, 1000);
    return () => clearInterval(id);
  }, [initial.handle]);

  return (
    <div>
      <div style={{ fontSize: 34, fontWeight: 800, margin: "18px 0 22px" }}>{money(card.priceCents)}</div>
      <div className={flash ? "flash-sold" : undefined} style={{ borderRadius: 8, padding: 4, margin: -4, maxWidth: 420 }}>
        {card.available ? (
          <button
            type="button"
            onClick={() => setAdded(true)}
            style={{ width: "100%", background: "#16173A", color: "#fff", fontWeight: 700, fontSize: 20, padding: "16px 0", borderRadius: 6, cursor: "pointer" }}
          >
            Add to cart
          </button>
        ) : (
          <button
            type="button"
            disabled
            style={{ width: "100%", background: "#D6D7E6", color: "#55577a", fontWeight: 700, fontSize: 20, padding: "16px 0", borderRadius: 6 }}
          >
            Sold out
          </button>
        )}
      </div>
      <p style={{ fontSize: 16, color: "#55577a", marginTop: 12 }}>
        {card.available
          ? added ? "Added to cart." : `One available. In the case at ${card.locationName}.`
          : "This one-of-a-kind card has sold."}
      </p>
    </div>
  );
}
