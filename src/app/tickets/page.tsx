import Nav from "@/components/Nav";
import TicketList from "@/components/TicketList";
import { getDb } from "@/lib/db";
import { shellProps } from "@/lib/shell";
import { openTickets } from "@/lib/views";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export default async function TicketsPage() {
  const shell = await shellProps();
  return (
    <Nav active="tickets" title="Pull tickets" {...shell}>
      <p style={{ color: "var(--muted)", marginBottom: 18 }}>Online orders waiting for staff to take the card out of the display case.</p>
      <TicketList initial={openTickets(getDb())} />
    </Nav>
  );
}
