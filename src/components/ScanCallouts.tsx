"use client";
import { useState } from "react";
import type { CardReading } from "@/lib/ports";

export type Fields = Pick<CardReading, "name" | "set_name" | "number" | "language" | "grader" | "grade" | "cert_number">;
type Band = { top: number; bottom: number } | null;
type Key = "set" | "number" | "name" | "grade" | "cert";
/** Box on the photo as fractions of the image: [left, top, right, bottom]. */
type Box = [number, number, number, number];
type Row = { key: Key; label: string; box: Box | null };

const PANEL_H = 460;

/**
 * Field order and photo regions. Slabs follow the PSA label's reading order:
 * line 1 left (year, set, language), line 1 right (number), line 2 (name),
 * line 2 right (grade), line 4 right (cert). label-band.ts only finds the label's
 * top and bottom, so the boxes are fixed slices of that band.
 */
function rowsFor(isSlab: boolean, band: Band): Row[] {
  if (isSlab) {
    const t = band?.top ?? 0.05;
    const b = band?.bottom ?? 0.2;
    const y = (f: number) => t + (b - t) * f;
    return [
      { key: "set", label: "Set and language", box: [0.17, y(0.24), 0.62, y(0.41)] },
      { key: "number", label: "Number", box: [0.66, y(0.24), 0.86, y(0.41)] },
      { key: "name", label: "Name", box: [0.17, y(0.41), 0.62, y(0.56)] },
      { key: "grade", label: "Grade", box: [0.66, y(0.41), 0.86, y(0.7)] },
      { key: "cert", label: "Cert", box: [0.66, y(0.7), 0.86, y(0.86)] },
    ];
  }
  return [
    { key: "name", label: "Name", box: [0.08, 0.12, 0.7, 0.21] },
    { key: "number", label: "Number", box: [0.05, 0.815, 0.45, 0.875] },
    { key: "set", label: "Set and language", box: null },
    { key: "grade", label: "Grade", box: null },
    { key: "cert", label: "Cert", box: null },
  ];
}

function Badge({ n }: { n: number }) {
  return (
    <span
      aria-hidden
      style={{ width: 20, height: 20, borderRadius: 999, background: "var(--accent)", color: "#fff", fontSize: 11.5, fontWeight: 700, display: "inline-grid", placeItems: "center", flex: "none", fontVariantNumeric: "tabular-nums" }}
    >
      {n}
    </span>
  );
}

type Props = {
  photoUrl: string;
  band: Band;
  fields: Fields;
  showLines: boolean;
  onChange: (f: Fields) => void;
  note?: React.ReactNode;
};

export default function ScanCallouts({ photoUrl, band, fields, showLines, onChange, note }: Props) {
  const isSlab = !!fields.grader;
  const rows = rowsFor(isSlab, band);
  const [aspect, setAspect] = useState(3 / 4);
  const [hover, setHover] = useState<Key | null>(null);
  const set = (patch: Partial<Fields>) => onChange({ ...fields, ...patch });
  const numbered = rows.filter((r) => r.box);
  const num = (k: Key) => (showLines ? numbered.findIndex((r) => r.key === k) + 1 : 0);

  function control(key: Key) {
    switch (key) {
      case "set":
        return (
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) 130px", gap: 8 }}>
            <input className="field" aria-label="Set" value={fields.set_name} onChange={(e) => set({ set_name: e.target.value })} />
            <select className="field" aria-label="Language" value={fields.language} onChange={(e) => set({ language: e.target.value as "EN" | "JP" })}>
              <option value="EN">English</option>
              <option value="JP">Japanese</option>
            </select>
          </div>
        );
      case "name":
        return <input className="field" aria-label="Name" value={fields.name} onChange={(e) => set({ name: e.target.value })} />;
      case "number":
        return <input className="field num" aria-label="Number" style={{ width: 180 }} value={fields.number} onChange={(e) => set({ number: e.target.value })} />;
      case "grade":
        return (
          <div style={{ display: "flex", gap: 8 }}>
            <select className="field" aria-label="Grader" style={{ width: 110 }} value={fields.grader ?? ""} onChange={(e) => set({ grader: (e.target.value || null) as Fields["grader"] })}>
              <option value="">Raw</option>
              <option value="PSA">PSA</option>
              <option value="BGS">BGS</option>
              <option value="CGC">CGC</option>
            </select>
            {fields.grader && <input className="field num" aria-label="Grade" style={{ width: 90 }} value={fields.grade ?? ""} onChange={(e) => set({ grade: e.target.value })} />}
          </div>
        );
      case "cert":
        return fields.grader
          ? <input className="field num" aria-label="Cert" style={{ width: 220 }} value={fields.cert_number ?? ""} onChange={(e) => set({ cert_number: e.target.value || null })} />
          : <span className="muted" style={{ fontSize: 14 }}>None, raw card</span>;
    }
  }

  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 5fr) minmax(0, 6fr)", gap: 20, alignItems: "stretch" }}>
      <section className="card" aria-label="Photo" style={{ padding: 20 }}>
        <h2 className="card-title" style={{ marginBottom: 12 }}>Photo</h2>
        {showLines && isSlab && (() => {
          // Enlarged label strip: boxes and numbered badges at readable size.
          const t = band?.top ?? 0.05, b = band?.bottom ?? 0.2;
          const X0 = 0.06, XW = 0.88, y0 = Math.max(0, t - 0.008), bh = Math.min(1, b + 0.008) - y0;
          return (
            <div style={{ background: "#0B0F19", borderRadius: 12, padding: "12px 36px", marginBottom: 12 }} aria-label="Label, enlarged">
              <div style={{ position: "relative", aspectRatio: String((XW * aspect) / bh) }}>
                <div style={{ position: "absolute", inset: 0, overflow: "hidden", borderRadius: 4 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={photoUrl} alt="" style={{ position: "absolute", width: `${100 / XW}%`, left: `${(-X0 / XW) * 100}%`, top: `${(-y0 / bh) * 100}%`, height: `${100 / bh}%`, maxWidth: "none" }} />
                </div>
                {numbered.map((r, i) => {
                  const [l, tt, rt, bb] = r.box!;
                  const on = hover === r.key;
                  const left = (l - X0) / XW, right = (rt - X0) / XW, top = (tt - y0) / bh, bot = (bb - y0) / bh;
                  const leftSide = l < 0.5;
                  return (
                    <div
                      key={r.key}
                      className="fade-in"
                      style={{
                        position: "absolute", left: `${left * 100}%`, top: `${top * 100}%`, width: `${(right - left) * 100}%`, height: `${(bot - top) * 100}%`,
                        border: `${on ? 2 : 1.5}px solid ${on ? "#6FD08A" : "var(--accent)"}`, borderRadius: 4,
                        background: on ? "rgba(63,142,83,0.22)" : "rgba(63,142,83,0.06)",
                        animationDelay: `${i * 150}ms`, transition: "all 160ms ease-out", pointerEvents: "none",
                      }}
                    >
                      <span style={{ position: "absolute", top: "50%", transform: "translateY(-50%)", ...(leftSide ? { left: -28 } : { right: -28 }) }}><Badge n={i + 1} /></span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
        <div style={{ background: "#0B0F19", borderRadius: 12, height: PANEL_H, display: "grid", placeItems: "center", overflow: "hidden" }}>
          <div style={{ position: "relative", height: PANEL_H - 24, aspectRatio: String(aspect), maxWidth: "100%" }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={photoUrl}
              alt="Card photo"
              onLoad={(e) => { const i = e.currentTarget; if (i.naturalWidth && i.naturalHeight) setAspect(i.naturalWidth / i.naturalHeight); }}
              style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain" }}
            />
            {showLines && isSlab && (
              <div className="fade-in" style={{ position: "absolute", left: "6%", right: "6%", top: `${((band?.top ?? 0.05) - 0.008) * 100}%`, height: `${((band?.bottom ?? 0.2) - (band?.top ?? 0.05) + 0.016) * 100}%`, border: "1.5px solid var(--accent)", borderRadius: 4, pointerEvents: "none" }} />
            )}
            {showLines && !isSlab && numbered.map((r, i) => {
              const [l, t, rt, b] = r.box!;
              const on = hover === r.key;
              return (
                <div
                  key={r.key}
                  className="fade-in"
                  style={{
                    position: "absolute", left: `${l * 100}%`, top: `${t * 100}%`, width: `${(rt - l) * 100}%`, height: `${(b - t) * 100}%`,
                    border: `${on ? 2 : 1.5}px solid ${on ? "#6FD08A" : "var(--accent)"}`, borderRadius: 4,
                    background: on ? "rgba(63,142,83,0.18)" : "transparent",
                    animationDelay: `${i * 150}ms`, transition: "all 160ms ease-out", pointerEvents: "none",
                  }}
                >
                  <span style={{ position: "absolute", left: -10, top: -10 }}><Badge n={i + 1} /></span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
      <section className="card" aria-label="Card details" style={{ padding: 20, display: "flex", flexDirection: "column" }}>
        <h2 className="card-title" style={{ marginBottom: 12 }}>Card details</h2>
        <div style={{ display: "grid", gap: 14 }}>
          {[...rows].sort((a, b) => (num(a.key) || 99) - (num(b.key) || 99)).map((r, i) => (
            <div
              key={r.key}
              className="step-in"
              onMouseEnter={() => setHover(r.key)}
              onMouseLeave={() => setHover(null)}
              style={{ animationDelay: `${i * 150}ms` }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 500, color: "#374151", marginBottom: 6 }}>
                {num(r.key) > 0 && <Badge n={num(r.key)} />}
                {r.label}
              </div>
              {control(r.key)}
            </div>
          ))}
        </div>
        {note && <div style={{ marginTop: "auto", paddingTop: 16 }}>{note}</div>}
      </section>
    </div>
  );
}
