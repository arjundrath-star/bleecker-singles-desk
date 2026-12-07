import { money } from "@/lib/ids";

type Props = { cents: number; muted?: boolean; size?: "md" | "lg" | "xl"; strike?: boolean };

/** Price tag: condensed heavy price, orange on a tag shape with a punched hole. */
export default function PriceSticker({ cents, muted, size = "md", strike }: Props) {
  const fs = size === "xl" ? 44 : size === "lg" ? 30 : 22;
  return (
    <span
      className="condensed inline-flex items-center"
      style={{
        position: "relative",
        background: muted ? "transparent" : "var(--sticker)",
        border: muted ? "1px solid var(--line)" : "none",
        color: muted ? "var(--muted)" : "var(--orange)",
        fontSize: fs,
        lineHeight: 1,
        padding: `${fs * 0.22}px ${fs * 0.42}px ${fs * 0.22}px ${fs * 0.9}px`,
        clipPath: `polygon(${fs * 0.45}px 0, 100% 0, 100% 100%, ${fs * 0.45}px 100%, 0 50%)`,
        borderRadius: "0 6px 6px 0",
        textDecoration: strike ? "line-through" : undefined,
        whiteSpace: "nowrap",
      }}
    >
      <span
        aria-hidden
        style={{
          position: "absolute", left: fs * 0.42, top: "50%", width: fs * 0.22, height: fs * 0.22,
          marginTop: -fs * 0.11, borderRadius: 999, background: "var(--bg)",
          border: muted ? "1px solid var(--line)" : "none",
        }}
      />
      {money(cents)}
    </span>
  );
}
