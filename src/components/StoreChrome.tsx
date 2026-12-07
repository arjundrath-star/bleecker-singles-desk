import Link from "next/link";
import { shopifyBadge } from "@/lib/shopify";

/** Customer-facing storefront frame. Light, plain, nothing like the staff tool. */
export default function StoreChrome({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ background: "#F7F7FB", color: "#16173A", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <div style={{ background: "#16173A", color: "#E9EAF7", fontSize: 15, padding: "6px 40px" }}>
        Prototype built for Bleecker Trading, NYU Stern TECH-UB 1. Demo data.
      </div>
      <header style={{ borderBottom: "1px solid #DADBEA", background: "#fff" }}>
        <div style={{ maxWidth: 1320, margin: "0 auto", padding: "20px 40px", display: "flex", alignItems: "center", gap: 48 }}>
          <Link href="/store" style={{ fontWeight: 800, fontSize: 28, letterSpacing: "-0.01em", fontStretch: "87.5%" }}>Bleecker Trading</Link>
          <nav style={{ display: "flex", gap: 28, fontSize: 18, fontWeight: 500 }} aria-label="Collections">
            <Link href="/store#singles">Singles</Link>
            <Link href="/store#sealed">Sealed</Link>
            <Link href="/store#preorders">Preorders</Link>
            <Link href="/store#memorabilia">Memorabilia</Link>
          </nav>
          <span style={{ marginLeft: "auto", fontSize: 16, color: "#55577a" }}>West Village and Upper West Side, New York</span>
        </div>
      </header>
      <div style={{ flex: 1 }}>{children}</div>
      <footer style={{ borderTop: "1px solid #DADBEA", padding: "18px 40px", fontSize: 15, color: "#55577a", display: "flex", gap: 16 }}>
        <span>96 Christopher St, New York, NY 10014</span>
        <span>185 W 80th St, New York, NY 10024</span>
        <span style={{ marginLeft: "auto", border: "1px solid #9a9cc0", borderRadius: 6, padding: "1px 8px" }}>{shopifyBadge()}</span>
      </footer>
    </div>
  );
}
