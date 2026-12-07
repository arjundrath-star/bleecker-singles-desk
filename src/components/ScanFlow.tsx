"use client";
import { useRef, useState } from "react";
import { money } from "@/lib/ids";
import type { CardReading } from "@/lib/ports";
import type { PriceQuote } from "@/lib/prices";
import type { CardView } from "@/lib/views";
import { CheckCircle2, ImageUp } from "lucide-react";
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

  const step = phase === "idle" || phase === "reading" ? 1 : phase === "read" ? 2 : 3;
  const label = { fontSize: 13, fontWeight: 500, color: "#374151" } as const;

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <input
        ref={fileRef} type="file" accept="image/*" hidden data-testid="photo-input"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }}
      />

      <ol aria-label="Steps" style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
        {["Photo", "Details", "Price and list"].map((s, i) => {
          const n = i + 1;
          const cur = n === step;
          const done = n < step;
          return (
            <li key={s} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              {i > 0 && <span aria-hidden style={{ width: 32, height: 1, background: "var(--border)" }} />}
              <span style={{ width: 22, height: 22, borderRadius: 999, display: "grid", placeItems: "center", fontSize: 12, fontWeight: 600, background: cur || done ? "var(--accent)" : "#E5E7EB", color: cur || done ? "#fff" : "var(--text-muted)" }}>{n}</span>
              <span style={{ fontWeight: cur ? 600 : 500, color: cur ? "var(--accent-strong)" : "var(--text-muted)" }} aria-current={cur ? "step" : undefined}>{s}</span>
            </li>
          );
        })}
      </ol>

      {phase === "idle" && (
        <div
          className="card"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) onFile(f); }}
          style={{ height: 420, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 12, textAlign: "center", border: "1.5px dashed #D1D5DB" }}
        >
          <div style={{ width: 48, height: 48, borderRadius: 12, background: "var(--accent-soft)", color: "var(--accent-strong)", display: "grid", placeItems: "center" }}><ImageUp size={22} strokeWidth={1.75} /></div>
          <div style={{ fontSize: 18, fontWeight: 600 }}>Photo of a card or slab</div>
          <div className="muted" style={{ maxWidth: 520, fontSize: 14 }}>
            Take it straight on with the label in frame. Claude reads the label, prices load from the market, and you list it on Shopify.
          </div>
          <button type="button" className="btn btn-primary" style={{ marginTop: 6 }} onClick={() => fileRef.current?.click()}>
            Choose photo
          </button>
        </div>
      )}

      {phase === "reading" && photoUrl && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 5fr) minmax(0, 6fr)", gap: 20 }}>
          <section className="card" style={{ padding: 20 }}>
            <h2 className="card-title" style={{ marginBottom: 12 }}>Photo</h2>
            <div style={{ background: "#0B0F19", borderRadius: 12, height: 460, display: "grid", placeItems: "center", overflow: "hidden" }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photoUrl} alt="Card photo" style={{ height: 436, maxWidth: "100%", objectFit: "contain" }} />
            </div>
          </section>
          <section className="card step-in" style={{ padding: 20 }}>
            <h2 className="card-title">Card details</h2>
            <div className="muted" style={{ marginTop: 8, fontSize: 14 }}>Reading the label. Claude Haiku is reading the name, number, grade and cert.</div>
          </section>
        </div>
      )}

      {(phase === "read" || phase === "listing" || phase === "listed") && fields && photoUrl && (
        <>
          <ScanCallouts
            photoUrl={photoUrl} band={scan?.band ?? null} fields={fields} showLines={!!scan} onChange={setFields}
            note={scan ? (
              <p className="muted" style={{ fontSize: 13 }}>
                Read by {READER_LABEL[scan.reading.source]}. Confidence {scan.reading.confidence.toFixed(2)}. Check the fields before listing.
                {scan.catalog ? ` Catalog match: ${scan.catalog.setName} ${scan.catalog.number}.` : ""}
              </p>
            ) : (
              <p role="alert" style={{ color: "var(--critical)", fontWeight: 500, fontSize: 14 }}>{error}</p>
            )}
          />

          <section className="card step-in" aria-label="Pricing" data-testid="price-panel" style={{ padding: 24, animationDelay: "200ms" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
              <h2 className="card-title">Pricing</h2>
              {price && <SourceTag kind={price.sourceTag} />}
              {price && <span className="muted" style={{ fontSize: 13 }}>{price.sourceDetail}</span>}
            </div>
            {price && <p className="muted" style={{ fontSize: 13, marginBottom: 14 }}>{price.rule}</p>}
            {price?.warning && <p role="alert" style={{ color: "var(--warning)", marginBottom: 12, fontSize: 14 }}>{price.warning}</p>}
            {!price && <p className="muted" style={{ marginBottom: 12 }}>No price data for this card. Enter a price.</p>}

            <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 320px", gap: 32, alignItems: "start" }}>
              <div style={{ minWidth: 0 }}>
                {price?.source === "ebay_sold_sample" && (
                  <div style={{ border: "1px solid var(--border)", borderRadius: 12, overflow: "hidden" }}>
                    <table className="data-table" style={{ tableLayout: "fixed" }}>
                      <thead>
                        <tr>
                          <th style={{ width: 90 }}>Sold</th>
                          <th className="right" style={{ width: 100 }}>Price</th>
                          <th>Listing title</th>
                        </tr>
                      </thead>
                      <tbody>
                        {price.comps.map((c, i) => (
                          <tr key={i} style={{ color: c.used ? "var(--text)" : "var(--text-muted)" }}>
                            <td style={{ height: 40 }}>{new Date(c.sold_at + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric" })}</td>
                            <td className="right num" style={{ height: 40, textDecoration: c.used ? undefined : "line-through" }}>{money(Math.round(c.price * 100))}</td>
                            <td style={{ height: 40, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }} title={c.title}>{c.title}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {price?.source === "tcgplayer_market" && price.market != null && (
                  <div style={{ display: "flex", gap: 28, alignItems: "baseline" }}>
                    <div>
                      <div className="muted" style={{ fontSize: 13 }}>TCGplayer market</div>
                      <div className="big-count">${price.market.toFixed(2)}</div>
                    </div>
                    {price.marketFetchedAt && (
                      <div className="muted" style={{ fontSize: 13 }}>
                        Fetched {new Date(price.marketFetchedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}
                      </div>
                    )}
                  </div>
                )}
                {price?.source === "ebay_sold_sample" && price.comps.some((c) => !c.used) && (
                  <p className="muted" style={{ fontSize: 12.5, marginTop: 8 }}>Struck through: outside the date window or an outlier, not used.</p>
                )}
              </div>
              <div style={{ background: "var(--surface-muted)", border: "1px solid var(--border)", borderRadius: 12, padding: 20 }}>
                <div style={label}>Suggested price</div>
                <div className="big-count" style={{ marginTop: 4 }}>{priceCents ? money(priceCents) : "No price"}</div>
                {price?.explanation && <p style={{ marginTop: 8, fontSize: 13.5, color: "#374151" }}>{price.explanation}</p>}
                <label style={{ display: "grid", gap: 6, marginTop: 14, ...label }}>
                  List price ($)
                  <input className="field num" inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value.replace(/[^0-9.]/g, ""))} aria-label="Price in dollars" />
                </label>
              </div>
            </div>
          </section>

          {phase !== "listed" ? (
            <section
              className="card step-in" aria-label="List"
              style={{ position: "sticky", bottom: 16, zIndex: 5, padding: "16px 20px", display: "flex", gap: 16, alignItems: "flex-end", boxShadow: "var(--shadow-pop)", animationDelay: "320ms" }}
            >
              <label style={{ display: "grid", gap: 6, ...label }}>
                Store
                <select className="field" style={{ width: 220 }} value={store} onChange={(e) => setStore(e.target.value as "WV" | "UWS")} data-testid="store-select">
                  <option value="WV">West Village</option>
                  <option value="UWS">Upper West Side</option>
                </select>
              </label>
              <label style={{ display: "grid", gap: 6, ...label }}>
                Case and slot
                <input className="field" style={{ width: 220 }} placeholder="Case B, slot 14" value={slot} onChange={(e) => setSlot(e.target.value)} data-testid="slot-input" />
              </label>
              {listError && <div role="alert" style={{ color: "var(--critical)", fontWeight: 500, fontSize: 14, alignSelf: "center" }}>{listError}</div>}
              <div style={{ marginLeft: "auto", textAlign: "right" }}>
                <button type="button" className="btn btn-primary" style={{ padding: "10px 22px" }} disabled={phase === "listing"} onClick={list}>
                  {phase === "listing" ? "Listing on Shopify" : "List on Shopify"}
                </button>
                <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>Point of Sale and Online Store, quantity 1</div>
              </div>
            </section>
          ) : listed && (
            <section className="step-in" aria-label="Listed" data-testid="listed" style={{ padding: "16px 20px", borderRadius: 16, background: "var(--success-soft)", border: "1px solid #BBF7D0", display: "flex", alignItems: "center", gap: 14 }}>
              <CheckCircle2 size={22} strokeWidth={1.75} color="#15803D" />
              <div style={{ minWidth: 0 }}>
                <div style={{ color: "#166534", fontWeight: 600 }}>Listed on Shopify</div>
                <div style={{ fontSize: 14, color: "#166534" }}>
                  <span className="num">{listed.card.sku}</span>, {listed.card.label}, {listed.card.locationName}, {listed.card.caseSlot}, {money(listed.card.priceCents)}, quantity 1
                </div>
              </div>
              <div style={{ marginLeft: "auto", display: "flex", gap: 10, flex: "none" }}>
                <button type="button" className="btn" onClick={() => { setPhase("idle"); setSlot(""); }}>Scan another</button>
                <a className="btn btn-primary" style={{ textDecoration: "none" }} href={listed.storefrontUrl}>View on online store</a>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
