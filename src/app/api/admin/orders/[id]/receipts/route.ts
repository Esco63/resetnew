import { NextResponse, type NextRequest } from "next/server";
import {
  assignReceipt,
  getReceipt,
  listOrderReceipts,
  listReceipts,
  unassignReceipt,
} from "@/lib/orders/sas";
import { getOrder, requireAdmin } from "@/lib/orders/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

/** Belege dieses Auftrags plus alle noch freien Belege aus der Beleg-Liste (für die Auswahl). */
async function receiptsFor(orderId: string) {
  const [assigned, all] = await Promise.all([listOrderReceipts(orderId), listReceipts()]);
  const available = all
    .filter((r) => !r.order_id && r.status !== "doppelt")
    .sort((a, b) =>
      `${b.receipt_date ?? ""} ${b.receipt_time ?? ""}`.localeCompare(`${a.receipt_date ?? ""} ${a.receipt_time ?? ""}`)
    );
  return { assigned, available };
}

export async function GET(req: NextRequest, { params }: Params) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  try {
    return NextResponse.json(await receiptsFor(id));
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

/**
 *   { action: "assign",   receiptId } – freien Beleg diesem Auftrag zuordnen
 *   { action: "unassign", receiptId } – Beleg von diesem Auftrag lösen (bleibt in der Beleg-Liste)
 * Antwort: aktualisierter Auftrag + Belege.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  const body = (await req.json()) as { action?: string; receiptId?: string };
  try {
    if (!body.receiptId) throw new Error("Bitte einen Beleg wählen.");
    if (body.action === "assign") {
      await assignReceipt(body.receiptId, id);
    } else if (body.action === "unassign") {
      const receipt = await getReceipt(body.receiptId);
      if (!receipt || receipt.order_id !== id) throw new Error("Der Beleg gehört nicht zu diesem Auftrag.");
      await unassignReceipt(body.receiptId);
    } else {
      return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
    }
    const order = await getOrder(id);
    return NextResponse.json({ order, ...(await receiptsFor(id)) });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
