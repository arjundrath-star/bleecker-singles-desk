"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Boxes, ScanLine, TrendingUp, Ticket } from "lucide-react";
import type { Role } from "@/lib/ports";

type Props = {
  active: "inventory" | "scan" | "watch" | "tickets";
  title: string;
  description?: string;
  role: Role;
  store: "ALL" | "WV" | "UWS";
  shopifyBadge: string;
  shopifyLive?: boolean;
  shopDomain?: string;
  openTickets: number;
  children: React.ReactNode;
};

const LINKS = [
  { key: "inventory", href: "/", label: "Inventory", Icon: Boxes },
  { key: "scan", href: "/scan", label: "Scan to list", Icon: ScanLine },
  { key: "watch", href: "/watch", label: "Price watch", Icon: TrendingUp },
  { key: "tickets", href: "/tickets", label: "Pull tickets", Icon: Ticket },
] as const;

const DESCRIPTIONS: Record<Props["active"], string> = {
  inventory: "Every graded and raw single across both stores.",
  scan: "Photograph a card, check what Claude read, price it and list it.",
  watch: "Cards whose market moved or that have sat too long.",
  tickets: "Online orders staff need to pull from the case.",
};

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export default function Nav({ active, title, description, role, store, shopifyLive, shopDomain, openTickets, children }: Props) {
  const router = useRouter();
  const [count, setCount] = useState(openTickets);

  useEffect(() => {
    const id = setInterval(async () => {
      try {
        const r = await fetch("/api/tickets", { cache: "no-store" });
        const j = (await r.json()) as { tickets: unknown[] };
        setCount(j.tickets.length);
      } catch {}
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div style={{ display: "grid", gridTemplateColumns: "248px minmax(0, 1fr)", minHeight: "100vh", overflowX: "hidden" }}>
      <nav
        aria-label="Main"
        style={{ background: "var(--surface)", borderRight: "1px solid var(--border)", padding: "20px 16px", display: "flex", flexDirection: "column", position: "sticky", top: 0, height: "100vh" }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 4px", marginBottom: 28 }}>
          <div style={{ width: 32, height: 32, borderRadius: 9, background: "var(--accent)", color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 13, letterSpacing: "0.02em", flex: "none" }}>SD</div>
          <div style={{ lineHeight: 1.25 }}>
            <div style={{ fontWeight: 600, fontSize: 15 }}>Singles Desk</div>
            <div className="muted" style={{ fontSize: 13 }}>for Bleecker Trading</div>
          </div>
        </div>
        <ul style={{ display: "grid", gap: 2 }}>
          {LINKS.map(({ key, href, label, Icon }) => {
            const on = key === active;
            return (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={on ? "page" : undefined}
                  style={{
                    display: "flex", alignItems: "center", gap: 10, padding: "8px 10px", borderRadius: 10,
                    fontWeight: on ? 600 : 500, fontSize: 14, textDecoration: "none",
                    background: on ? "var(--accent-soft)" : "transparent", color: on ? "var(--accent-strong)" : "#374151",
                    transition: "background 160ms ease-out",
                  }}
                >
                  <Icon size={18} strokeWidth={1.75} />
                  <span style={{ flex: 1 }}>{label}</span>
                  {key === "tickets" && count > 0 && (
                    <span className="num" style={{ background: "var(--critical-soft)", color: "#B91C1C", borderRadius: 999, padding: "0 8px", fontSize: 12 }}>
                      {count}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
        <div style={{ marginTop: "auto", border: "1px solid var(--border)", borderRadius: 12, padding: "12px 14px", background: "var(--surface-muted)" }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}>Shopify</div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 12.5, color: "var(--text-muted)", minWidth: 0 }}>
            <span aria-hidden className="dot" style={{ width: 8, height: 8, background: shopifyLive ? "var(--success)" : "#9CA3AF" }} />
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={shopDomain}>
              {shopifyLive ? `Connected, ${shopDomain}` : "Simulated"}
            </span>
          </div>
        </div>
      </nav>
      <main style={{ padding: 32, maxWidth: 1440 + 64, width: "100%", minWidth: 0 }}>
        <header style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 24 }}>
          <div style={{ marginRight: "auto", minWidth: 0 }}>
            <h1 className="page-title">{title}</h1>
            <p className="muted" style={{ fontSize: 14, marginTop: 2 }}>{description ?? DESCRIPTIONS[active]}</p>
          </div>
          <select
            aria-label="Store"
            className="field"
            style={{ width: "auto", fontSize: 14, padding: "7px 10px" }}
            value={store}
            onChange={(e) => {
              setCookie("sd_store", e.target.value);
              router.refresh();
            }}
          >
            <option value="ALL">All stores</option>
            <option value="WV">West Village</option>
            <option value="UWS">Upper West Side</option>
          </select>
          <div role="group" aria-label="Role" style={{ display: "flex", background: "#EEF0F3", borderRadius: 10, padding: 3, gap: 2 }}>
            {(["staff", "manager"] as const).map((r) => (
              <button
                key={r}
                type="button"
                aria-pressed={role === r}
                onClick={() => {
                  setCookie("sd_role", r);
                  router.refresh();
                }}
                style={{
                  padding: "5px 14px", fontSize: 14, fontWeight: 500, cursor: "pointer", borderRadius: 8, border: "none",
                  background: role === r ? "var(--surface)" : "transparent", color: role === r ? "var(--text)" : "var(--text-muted)",
                  boxShadow: role === r ? "0 1px 2px rgba(16,24,40,.1)" : "none", transition: "background 160ms ease-out",
                }}
              >
                {r === "staff" ? "Staff" : "Manager"}
              </button>
            ))}
          </div>
        </header>
        {children}
      </main>
    </div>
  );
}
