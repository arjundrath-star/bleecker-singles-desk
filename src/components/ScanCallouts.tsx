"use client";
import type { CardReading } from "@/lib/ports";

export type Fields = Pick<CardReading, "name" | "set_name" | "number" | "language" | "grader" | "grade" | "cert_number">;
type Band = { top: number; bottom: number } | null;

const PH = 520; // photo height
const PW = 390; // photo width, 3:4
const LIST_X = 520; // where the field list starts
const ROW_H = 92;
const ROW_Y0 = 34;

type Row = { key: "name" | "number" | "grade" | "cert" | "language"; label: string; anchor: [number, number] | null };

/** Where each field sits on the photo, as fractions of width and height. */
function rowsFor(isSlab: boolean, band: Band): Row[] {
  if (isSlab) {
    const t = band?.top ?? 0.05;
    const b = band?.bottom ?? 0.2;
    const at = (f: number) => t + (b - t) * f;
    return [
      { key: "number", label: "Number", anchor: [0.72, at(0.28)] },
      { key: "language", label: "Language", anchor: [0.48, at(0.28)] },
      { key: "name", label: "Name", anchor: [0.3, at(0.47)] },
      { key: "grade", label: "Grade", anchor: [0.73, at(0.64)] },
      { key: "cert", label: "Cert", anchor: [0.66, at(0.82)] },
    ];
  }
  return [
    { key: "name", label: "Name", anchor: [0.36, 0.165] },
    { key: "grade", label: "Grade", anchor: null },
    { key: "cert", label: "Cert", anchor: null },
    { key: "number", label: "Number", anchor: [0.3, 0.845] },
    { key: "language", label: "Language", anchor: [0.21, 0.845] },
  ];
}

type Props = {
  photoUrl: string;
  band: Band;
  fields: Fields;
  showLines: boolean;
  onChange: (f: Fields) => void;
};

export default function ScanCallouts({ photoUrl, band, fields, showLines, onChange }: Props) {
  const isSlab = !!fields.grader;
  const rows = rowsFor(isSlab, band);
  const set = (patch: Partial<Fields>) => onChange({ ...fields, ...patch });
  const input = (v: string, on: (s: string) => void, width = 360, mono = false) => (
    <input
      className={`field${mono ? " condensed" : ""}`}
      style={{ width, fontSize: mono ? 22 : 20, padding: "6px 10px" }}
      value={v}
      onChange={(e) => on(e.target.value)}
    />
  );

  function control(key: Row["key"]) {
    switch (key) {
      case "name":
        return input(fields.name, (s) => set({ name: s }), 400);
      case "number":
        return input(fields.number, (s) => set({ number: s }), 180, true);
      case "grade":
        return (
          <div style={{ display: "flex", gap: 8 }}>
            <select className="field" style={{ width: 110, fontSize: 20, padding: "6px 8px" }} value={fields.grader ?? ""} onChange={(e) => set({ grader: (e.target.value || null) as Fields["grader"] })}>
              <option value="">Raw</option>
              <option value="PSA">PSA</option>
              <option value="BGS">BGS</option>
              <option value="CGC">CGC</option>
            </select>
            {fields.grader && input(fields.grade ?? "", (s) => set({ grade: s }), 90, true)}
          </div>
        );
      case "cert":
        return fields.grader ? input(fields.cert_number ?? "", (s) => set({ cert_number: s || null }), 220, true) : <span style={{ color: "var(--muted)", fontSize: 20 }}>None, raw card</span>;
      case "language":
        return (
          <select className="field" style={{ width: 160, fontSize: 20, padding: "6px 8px" }} value={fields.language} onChange={(e) => set({ language: e.target.value as "EN" | "JP" })}>
            <option value="EN">English</option>
            <option value="JP">Japanese</option>
          </select>
        );
    }
  }

  return (
    <div style={{ position: "relative", height: PH, width: LIST_X + 440 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photoUrl} alt="Card photo" style={{ position: "absolute", left: 0, top: 0, width: PW, height: PH, objectFit: "cover", borderRadius: 10, border: "1px solid var(--line)" }} />
      {showLines && (
        <svg aria-hidden width={LIST_X} height={PH} style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none", overflow: "visible" }}>
          {rows.map((r, i) => {
            if (!r.anchor) return null;
            const x1 = r.anchor[0] * PW;
            const y1 = r.anchor[1] * PH;
            const y2 = ROW_Y0 + i * ROW_H + 44;
            const x2 = LIST_X - 14;
            const len = Math.hypot(x2 - x1, y2 - y1) + 2;
            return (
              <g key={r.key}>
                <circle cx={x1} cy={y1} r={5} fill="none" stroke="var(--orange)" strokeWidth={2} className="step-in" style={{ animationDelay: `${i * 110}ms` }} />
                <line
                  x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--orange)" strokeWidth={1.6}
                  className="callout-line" style={{ ["--len" as string]: len, animationDelay: `${i * 110}ms` } as React.CSSProperties}
                />
              </g>
            );
          })}
        </svg>
      )}
      <div style={{ position: "absolute", left: LIST_X, top: ROW_Y0 }}>
        {rows.map((r, i) => (
          <div key={r.key} className="step-in" style={{ height: ROW_H, animationDelay: `${120 + i * 110}ms` }}>
            <div style={{ color: "var(--muted)", fontSize: 15 }}>{r.label}</div>
            {control(r.key)}
          </div>
        ))}
      </div>
    </div>
  );
}
