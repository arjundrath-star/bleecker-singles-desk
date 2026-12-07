"use client";
import { useRef, useState } from "react";
import { money } from "@/lib/ids";
import type { CardReading } from "@/lib/ports";
import type { PriceQuote } from "@/lib/prices";
import type { CardView } from "@/lib/views";
import PriceSticker from "./PriceSticker";
import ScanCallouts, { type Fields } from "./ScanCallouts";
import SourceTag from "./SourceTag";

type ScanOk = {
  ok: true; sha: string; photoUrl: string; band: { top: number; bottom: number } | null;
  reading: CardReading; cached: boolean; readerMs: number;
  catalog: { id: string; name: string; setName: string; number: string; image: string | null } | null;
  price: PriceQuote | null;
};
type ScanErr = { ok: false; sha?: string; photoUrl?: string; band?: null; error: string };

const MIN_READING_MS = 1200;
const READER_LABEL: Record<CardReading["source"], string> = {
  "claude-cli": "Claude Haiku",
  "claude-api": "Claude Haiku",
  "claude-code-session": "Claude (Claude Code session)",
};

export default function ScanFlow({ defaultStore }: { defaultStore: "WV" | "UWS" }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<"idle" | "reading" | "read" | "listing" | "listed">("idle");
  const [preview, setPreview] = useState<string | null>(null);
  const [scan, setScan] = useState<ScanOk | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [failed, setFailed] = useState<{ sha: string; photoUrl: string } | null>(null);
  const [fields, setFields] = useState<Fields | null>(null);
  const [priceText, setPriceText] = useState("");
  const [store, setStore] = useState<"WV" | "UWS">(defaultStore);
  const [slot, setSlot] = useState("");
  const [listed, setListed] = useState<{ card: CardView; storefrontUrl: string } | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  async function onFile(file: File) {
    setPhase("reading");
    setError(null);
    setListError(null);
    setScan(null);
    setFailed(null);
    setListed(null);
    setPreview(URL.createObjectURL(file));
    const t0 = Date.now();
    const body = new FormData();
    body.append("photo", file);
    let j: ScanOk | ScanErr;
    try {
      j = (await (await fetch("/api/scan", { method: "POST", body })).json()) as ScanOk | ScanErr;
    } catch {
      j = { ok: false, error: "Couldn't read this label. Retake the photo straight on, without glare, or enter the details." };
    }
    const wait = MIN_READING_MS - (Date.now() - t0);
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    if (j.ok) {
      setScan(j);
      setFields({ name: j.reading.name, set_name: j.reading.set_name, number: j.reading.number, language: j.reading.language, grader: j.reading.grader, grade: j.reading.grade, cert_number: j.reading.cert_number });
      setPriceText(j.price?.suggestedCents ? String(j.price.suggestedCents / 100) : "");
    } else {
      setError(j.error);
      if (j.sha && j.photoUrl) setFailed({ sha: j.sha, photoUrl: j.photoUrl });
      setFields({ name: "", set_name: "", number: "", language: "EN", grader: null, grade: null, cert_number: null });
      setPriceText("");
    }
    setPhase("read");
  }

  async function list() {
    const sha = scan?.sha ?? failed?.sha;
    if (!fields || !sha) return;
    const cents = Math.round(Number(priceText) * 100);
    if (!cents || cents < 0) return setListError("Enter a price.");
    if (!slot.trim()) return setListError("Enter the case and slot.");
    setPhase("listing");
    const r = await fetch("/api/list", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sha, fields, catalogId: scan?.catalog?.id ?? null, priceCents: cents, locationId: store, caseSlot: slot }),
    });
    const j = await r.json();
    if (j.ok) {
      setListed(j);
      setPhase("listed");
    } else {
      setListError(j.error);
      setPhase("read");
    }
  }

  const photoUrl = scan?.photoUrl ?? failed?.photoUrl ?? preview;
  const price = scan?.price ?? null;
  const priceCents = Math.round(Number(priceText) * 100) || null;

  return (
    <div style={{ display: "grid", gap: 22, maxWidth: 1180 }}>
      <input
        ref={fileRef} type="file" accept="image/*" hidden data-testid="photo-input"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }}
      />

      {phase === "idle" && (
        <div
          className="panel"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}
          style={{ height: 420, borderStyle: "dashed", borderWidth: 2, display: "flex", flexDirection: "column", alignItems: "flex-start", justifyContent: "center", padding: "0 56px", gap: 14 }}
        >
          <div style={{ fontSize: 26, fontWeight: 700 }}>Photo of a card or slab</div>
          <div style={{ color: "var(--muted)", maxWidth: 620 }}>
            Take it straight on, label in frame. Claude reads the label, prices load from the market, and you list it on Shopify with one click.
          </div>
          <button type="button" className="btn btn-primary" style={{ fontSize: 20, padding: "12px 26px", marginTop: 8 }} onClick={() => fileRef.current?.click()}>
            Choose photo
          </button>
        </div>
      )}

      {phase === "reading" && photoUrl && (
        <div style={{ display: "flex", gap: 40, alignItems: "flex-start" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photoUrl} alt="Card photo" style={{ width: 390, height: 520, objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)" }} />
          <div className="step-in" style={{ paddingTop: 40 }}>
            <div style={{ fontSize: 26, fontWeight: 700 }}>Reading label</div>
            <div style={{ color: "var(--muted)", marginTop: 6 }}>Claude Haiku is reading the name, number, grade and cert.</div>
          </div>
        </div>
      )}

      {(phase === "read" || phase === "listing" || phase === "listed") && fields && photoUrl && (
        <>
          <section className="step-in" aria-label="Reading">
            <ScanCallouts photoUrl={photoUrl} band={scan?.band ?? null} fields={fields} showLines={!!scan} onChange={setFields} />
            {scan ? (
              <div style={{ color: "var(--muted)", marginTop: 14, fontSize: 17 }}>
                Read by {READER_LABEL[scan.reading.source]}, confidence {scan.reading.confidence.toFixed(2)}.{" "}
                {scan.catalog ? `Catalog match: ${scan.catalog.setName} ${scan.catalog.number}.` : `No catalog match. ${price?.source === "ebay_sold_sample" ? "Priced from eBay sold comps." : ""}`}
              </div>
            ) : (
              <div role="alert" style={{ color: "var(--red)", marginTop: 14, fontWeight: 600 }}>{error}</div>
            )}
          </section>

          <section className="panel step-in" aria-label="Price" data-testid="price-panel" style={{ padding: "22px 26px", animationDelay: "200ms" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 6 }}>
              <h2 style={{ fontSize: 24, fontWeight: 700 }}>Price</h2>
              {price && <SourceTag kind={price.sourceTag} />}
              {price && <span style={{ color: "var(--muted)", fontSize: 16 }}>{price.sourceDetail}</span>}
            </div>
            {price && <p style={{ color: "var(--muted)", fontSize: 17, marginBottom: 12 }}>{price.rule}</p>}
            {price?.warning && <p role="alert" style={{ color: "var(--amber)", marginBottom: 12 }}>{price.warning}</p>}
            {!price && <p style={{ color: "var(--muted)", marginBottom: 12 }}>No price data for this card. Enter a price.</p>}

            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 300px", gap: 36, alignItems: "start" }}>
              <div>
                {price?.source === "ebay_sold_sample" && (
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 16 }}>
                    <thead>
                      <tr style={{ color: "var(--muted)", textAlign: "left" }}>
                        <th style={{ fontWeight: 600, padding: "4px 0", width: 120 }}>Sold</th>
                        <th style={{ fontWeight: 600, padding: "4px 0", width: 100 }}>Price</th>
                        <th style={{ fontWeight: 600, padding: "4px 0" }}>Listing title</th>
                      </tr>
                    </thead>
                    <tbody>
                      {price.comps.map((c, i) => (
                        <tr key={i} style={{ borderTop: "1px solid var(--line)", color: c.used ? "var(--ink)" : "var(--muted)" }}>
                          <td style={{ padding: "5px 0" }}>{new Date(c.sold_at + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</td>
                          <td className="condensed" style={{ padding: "5px 0", fontSize: 18, textDecoration: c.used ? undefined : "line-through" }}>{money(Math.round(c.price * 100))}</td>
                          <td style={{ padding: "5px 0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: 520 }}>{c.title}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {price?.source === "tcgplayer_market" && price.market != null && (
                  <div style={{ display: "flex", gap: 28, alignItems: "baseline" }}>
                    <div>
                      <div style={{ color: "var(--muted)", fontSize: 15 }}>TCGplayer market</div>
                      <div className="condensed" style={{ fontSize: 36 }}>${price.market.toFixed(2)}</div>
                    </div>
                    {price.marketFetchedAt && (
                      <div style={{ color: "var(--muted)", fontSize: 16 }}>
                        Fetched {new Date(price.marketFetchedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
                      </div>
                    )}
                  </div>
                )}
                {price?.source === "ebay_sold_sample" && price.comps.some((c) => !c.used) && (
                  <p style={{ color: "var(--muted)", fontSize: 15, marginTop: 6 }}>Struck through: outside the date window or an outlier, not used.</p>
                )}
                {price?.explanation && <p style={{ marginTop: 14, fontSize: 19, fontWeight: 600 }}>{price.explanation}</p>}
              </div>
              <div>
                <div style={{ color: "var(--muted)", fontSize: 15, marginBottom: 6 }}>Suggested price</div>
                {priceCents ? <PriceSticker cents={priceCents} size="xl" /> : null}
                <label style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 12, color: "var(--muted)", fontSize: 16 }}>
                  Edit $
                  <input className="field condensed" style={{ width: 130, fontSize: 22 }} inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value.replace(/[^0-9.]/g, ""))} aria-label="Price in dollars" />
                </label>
              </div>
            </div>
          </section>

          {phase !== "listed" ? (
            <section className="panel step-in" aria-label="List" style={{ padding: "22px 26px", display: "flex", gap: 24, alignItems: "flex-end", animationDelay: "320ms" }}>
              <label style={{ display: "grid", gap: 4, color: "var(--muted)", fontSize: 15 }}>
                Store
                <select className="field" style={{ width: 230 }} value={store} onChange={(e) => setStore(e.target.value as "WV" | "UWS")} data-testid="store-select">
                  <option value="WV">West Village</option>
                  <option value="UWS">Upper West Side</option>
                </select>
              </label>
              <label style={{ display: "grid", gap: 4, color: "var(--muted)", fontSize: 15 }}>
                Case and slot
                <input className="field" style={{ width: 240 }} placeholder="Case B, slot 14" value={slot} onChange={(e) => setSlot(e.target.value)} data-testid="slot-input" />
              </label>
              <div style={{ marginLeft: 12 }}>
                <button type="button" className="btn btn-primary" style={{ fontSize: 20, padding: "12px 26px" }} disabled={phase === "listing"} onClick={list}>
                  {phase === "listing" ? "Listing on Shopify" : "List on Shopify"}
                </button>
                <div style={{ color: "var(--muted)", fontSize: 15, marginTop: 4 }}>Point of Sale and Online Store, quantity 1</div>
              </div>
              {listError && <div role="alert" style={{ color: "var(--red)", fontWeight: 600 }}>{listError}</div>}
            </section>
          ) : listed && (
            <section className="panel step-in" aria-label="Listed" data-testid="listed" style={{ padding: "22px 26px", borderColor: "var(--green)" }}>
              <div style={{ color: "var(--green)", fontSize: 26, fontWeight: 800 }}>Listed on Shopify</div>
              <div style={{ fontSize: 20, marginTop: 6 }}>
                <span className="condensed" style={{ fontSize: 24 }}>{listed.card.sku}</span>, {listed.card.label}, {listed.card.locationName}, {listed.card.caseSlot}, {money(listed.card.priceCents)}, qty 1
              </div>
              <div style={{ display: "flex", gap: 24, marginTop: 14, alignItems: "center" }}>
                <a className="btn btn-primary" href={listed.storefrontUrl}>View on online store</a>
                <button type="button" className="btn" onClick={() => { setPhase("idle"); setSlot(""); }}>Scan another</button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
