import { NextResponse, type NextRequest } from "next/server";
import { findNextOpenOrder, requireAdmin } from "@/lib/orders/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Nächster noch nicht bearbeiteter Auftrag nach diesem (für „Speichern → weiter“). */
export async function GET(req: NextRequest, { params }: Params) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  try {
    const next = await findNextOpenOrder(id);
    return NextResponse.json({ next: next ? { id: next.id, object_address: next.object_address } : null });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}
