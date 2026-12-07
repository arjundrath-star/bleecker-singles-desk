import Link from "next/link";
import { shopifyBadge } from "@/lib/shopify";

/** Customer-facing storefront frame. Light, plain, nothing like the staff tool. */
export default function StoreChrome({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: "#FFFFFF", color: "#111827", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ background: "#F3F4F6", color: "#6B7280", fontSize: 15, padding: "6px 40px" }}>
        Prototype built for Bleecker Trading, NYU Stern TECH-UB 1. Demo data.
      </div>
      <header style={{ borderBottom: "1px solid #E5E7EB", background: "#fff" }}>
        <div style={{ maxWidth: 1320, margin: "0 auto", padding: "20px 40px", display: "flex", alignItems: "center", gap: 48 }}>
          <Link href="/store" style={{ fontWeight: 600, fontSize: 22, letterSpacing: "-0.01em", color: "#3F8E53" }}>Bleecker Trading</Link>
          <nav style={{ display: "flex", gap: 28, fontSize: 18, fontWeight: 500 }} aria-label="Collections">
            <Link href="/store#singles">Singles</Link>
            <Link href="/store#sealed">Sealed</Link>
            <Link href="/store#preorders">Preorders</Link>
            <Link href="/store#memorabilia">Memorabilia</Link>
          </nav>
        </div>
      </header>
      <div style={{ flex: 1 }}>{children}</div>
      <footer style={{ borderTop: "1px solid #E5E7EB", padding: "18px 40px", fontSize: 15, color: "#6B7280", display: "flex", gap: 16 }}>
        <span>96 Christopher St, New York, NY 10014</span>
        <span>185 W 80th St, New York, NY 10024</span>
        <span style={{ marginLeft: "auto", border: "1px solid #D1D5DB", borderRadius: 999, padding: "1px 10px", fontSize: 12 }}>{shopifyBadge()}</span>
      </footer>
    </div>
  );
}
