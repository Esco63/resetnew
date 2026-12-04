import { NextResponse, type NextRequest } from "next/server";
import { hasLexwareKey } from "@/lib/orders/lexware";
import { buildInvoiceMail, sendInvoiceMail } from "@/lib/orders/send";
import { getOrder, requireAdmin } from "@/lib/orders/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: Promise<{ id: string }> };

/** Vorschau: Empfänger, Betreff, Text und Anhänge der Rechnungsmail. */
export async function GET(req: NextRequest, { params }: Params) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  try {
    const order = await getOrder(id);
    if (!order) return NextResponse.json({ error: "Auftrag nicht gefunden." }, { status: 404 });
    const mail = await buildInvoiceMail(order);
    if (!order.invoice_pdf_path && !hasLexwareKey()) {
      mail.missing.push("Lexware-Zugang (LEXWARE_API_KEY in Vercel)");
    }
    return NextResponse.json({ mail });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 500 });
  }
}

/** Rechnungsmail verschicken; danach steht der Auftrag auf „gesendet“. */
export async function POST(req: NextRequest, { params }: Params) {
  const denied = await requireAdmin(req);
  if (denied) return denied;

  const { id } = await params;
  try {
    const { order } = await sendInvoiceMail(id);
    return NextResponse.json({ order });
  } catch (error) {
    return NextResponse.json({ error: (error as Error).message }, { status: 400 });
  }
}
