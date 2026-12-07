import Nav from "@/components/Nav";
import ScanFlow from "@/components/ScanFlow";
import { shellProps } from "@/lib/shell";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function ScanPage() {
  const shell = await shellProps();
  return (
    <Nav active="scan" title="Scan to list" {...shell}>
      <ScanFlow defaultStore={shell.store === "UWS" ? "UWS" : "WV"} />
    </Nav>
  );
}
