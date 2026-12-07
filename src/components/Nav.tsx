"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { Role } from "@/lib/ports";

type Props = {
  active: "inventory" | "scan" | "watch" | "tickets";
  title: string;
  role: Role;
  store: "ALL" | "WV" | "UWS";
  shopifyBadge: string;
  openTickets: number;
  children: React.ReactNode;
};

const LINKS = [
  { key: "inventory", href: "/", label: "Inventory" },
  { key: "scan", href: "/scan", label: "Scan" },
  { key: "watch", href: "/watch", label: "Price watch" },
  { key: "tickets", href: "/tickets", label: "Pull tickets" },
] as const;

function setCookie(name: string, value: string) {
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

export default function Nav({ active, title, role, store, shopifyBadge, openTickets, children }: Props) {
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
    <div style={{ display: "grid", gridTemplateColumns: "220px 1fr", minHeight: "100vh" }}>
      <nav style={{ borderRight: "1px solid var(--line)", padding: "28px 18px" }} aria-label="Main">
        <div style={{ fontWeight: 800, fontSize: 22, lineHeight: 1.15 }}>Singles Desk</div>
        <div style={{ color: "var(--muted)", fontSize: 15, marginBottom: 32 }}>Bleecker Trading</div>
        <ul style={{ display: "grid", gap: 4 }}>
          {LINKS.map((l) => {
            const on = l.key === active;
            return (
              <li key={l.key}>
                <Link
                  href={l.href}
                  aria-current={on ? "page" : undefined}
                  style={{
                    display: "flex", justifyContent: "space-between", alignItems: "center",
                    padding: "10px 12px", borderRadius: 6, fontWeight: on ? 700 : 500,
                    background: on ? "var(--panel)" : "transparent", color: on ? "var(--ink)" : "var(--muted)",
                    borderLeft: on ? "3px solid var(--violet)" : "3px solid transparent",
                  }}
                >
                  {l.label}
                  {l.key === "tickets" && count > 0 && (
                    <span className="condensed" style={{ background: "var(--orange)", color: "#1a1230", borderRadius: 6, padding: "0 8px", fontSize: 17 }}>
                      {count}
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <main style={{ padding: "26px 32px 40px", maxWidth: 1600, width: "100%" }}>
        <header style={{ display: "flex", alignItems: "center", gap: 16, marginBottom: 20 }}>
          <h1 className="page-title" style={{ marginRight: "auto" }}>{title}</h1>
          <label style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--muted)", fontSize: 16 }}>
            Store
            <select
              className="field"
              style={{ width: "auto", fontSize: 16, padding: "6px 10px" }}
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
          </label>
          <div role="group" aria-label="Role" style={{ display: "flex", border: "1px solid var(--line)", borderRadius: 6, overflow: "hidden" }}>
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
                  padding: "6px 14px", fontSize: 16, fontWeight: 600, cursor: "pointer",
                  background: role === r ? "var(--violet)" : "transparent", color: role === r ? "#fff" : "var(--muted)",
                }}
              >
                {r === "staff" ? "Staff" : "Manager"}
              </button>
            ))}
          </div>
          <span style={{ fontSize: 15, color: "var(--muted)", border: "1px solid var(--line)", borderRadius: 6, padding: "5px 10px" }}>
            {shopifyBadge}
          </span>
        </header>
        {children}
      </main>
    </div>
  );
}
