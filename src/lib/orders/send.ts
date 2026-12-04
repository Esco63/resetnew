import { createSmtpTransport, getMailAddresses } from "@/lib/mail/nodemailer";
import { buildInvoicePreview, formatEuro } from "./invoice";
import { fetchInvoicePdf } from "./lexware";
import { listOrderReceipts } from "./sas";
import { getOrder, getOrdersDb } from "./server";
import { ORDERS_BUCKET, type Order } from "./types";

const dateDe = (value: string | null | undefined) =>
  value
    ? new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: "Europe/Berlin",
      })
    : "";

/** „19063 Schwerin, Kantstraße 73, Müllplatz“ → „Kantstraße 73, Müllplatz“ */
const shortAddress = (address: string) => address.replace(/^\d{5}\s+Schwerin,?\s*/i, "").trim();
const fileSafe = (text: string) =>
  text
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/Ä/g, "Ae").replace(/Ö/g, "Oe").replace(/Ü/g, "Ue")
    .replace(/[^A-Za-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** Anrede aus der Absenderadresse der Auftragsmail (s.wagner@… → „Frau Wagner“ nur wenn bekannt). */
function salutation(email: string | null) {
  if (email?.toLowerCase().startsWith("s.wagner@")) return "Sehr geehrte Frau Wagner,";
  return "Sehr geehrte Damen und Herren,";
}

export type InvoiceMail = {
  to: string;
  subject: string;
  text: string;
  attachments: { label: string; filename: string }[];
  missing: string[];
};

/** Was verschickt würde – für die Vorschau in der App und als Prüfung vor dem Versand. */
export async function buildInvoiceMail(order: Order): Promise<InvoiceMail> {
  const receipts = (await listOrderReceipts(order.id)).filter((r) => r.status !== "doppelt");
  const preview = buildInvoicePreview(order);
  const missing: string[] = [];
  if (!order.invoice_number || !order.lexware_invoice_id) missing.push("Rechnung in Lexware");
  if (!order.recipient_email) missing.push("Empfänger-Mail");
  if (receipts.length === 0) missing.push("SAS-Beleg");
  if (!order.order_mail_path) missing.push("Auftragsmail (PDF)");

  const place = shortAddress(order.object_address);
  const orderDate = dateDe(order.mail_received_at ?? order.created_at);
  const receiptNumbers = receipts.map((r) => r.receipt_number ?? "?").join(", ");

  const subject = `Rechnung ${order.invoice_number ?? ""} – ${place} (Einsatz ${dateDe(order.work_date)})`;
  const text = [
    salutation(order.recipient_email),
    "",
    `anbei erhalten Sie unsere Rechnung ${order.invoice_number ?? ""} zu Ihrem Auftrag vom ${orderDate}:`,
    "",
    `Objekt: ${order.object_address}`,
    order.task ? `Auftrag: ${order.task}` : null,
    `Einsatztag: ${dateDe(order.work_date)}`,
    `Rechnungsbetrag: ${formatEuro(preview.totalGross)} (brutto)`,
    "",
    "Im Anhang finden Sie:",
    `- Rechnung ${order.invoice_number ?? ""}`,
    receipts.length === 1
      ? `- SAS-Entsorgungsbeleg Nr. ${receiptNumbers}`
      : `- SAS-Entsorgungsbelege Nr. ${receiptNumbers}`,
    `- Ihren Auftrag vom ${orderDate}`,
    "",
    "Bei Fragen melden Sie sich gern.",
    "",
    "Mit freundlichen Grüßen",
    "Andre Michel",
    "reset. Service & Dienstleistungen",
    "Wuppertaler Straße 34 · 19063 Schwerin",
    "Tel. 0176 72190267 · info@reset-service.de",
  ]
    .filter((line) => line !== null)
    .join("\n");

  const ext = (path: string) => path.split(".").pop()?.toLowerCase() ?? "pdf";
  const attachments = [
    { label: `Rechnung ${order.invoice_number ?? ""}`, filename: `Rechnung_${order.invoice_number ?? "Entwurf"}.pdf` },
    ...receipts.map((r) => ({
      label: `SAS-Beleg Nr. ${r.receipt_number ?? "?"}`,
      filename: `SAS-Beleg_${r.receipt_number ?? r.id.slice(0, 8)}.${ext(r.file_path)}`,
    })),
    ...(order.order_mail_path
      ? [{ label: `Auftrag vom ${orderDate}`, filename: `Auftrag_${orderDate.split(".").reverse().join("-")}_${fileSafe(place)}.pdf` }]
      : []),
  ];

  return { to: order.recipient_email ?? "", subject, text, attachments, missing };
}

async function download(path: string) {
  const { data, error } = await getOrdersDb().storage.from(ORDERS_BUCKET).download(path);
  if (error || !data) throw new Error(`Datei fehlt: ${path}`);
  return Buffer.from(await data.arrayBuffer());
}

/** Rechnungs-PDF: aus dem Speicher, sonst aus Lexware holen und für später ablegen. */
export async function getInvoicePdf(order: Order) {
  if (order.invoice_pdf_path) return download(order.invoice_pdf_path);
  if (!order.lexware_invoice_id) throw new Error("Für diesen Auftrag gibt es noch keine Lexware-Rechnung.");
  const pdf = await fetchInvoicePdf(order.lexware_invoice_id);
  const path = `${order.id}/rechnung-${order.invoice_number ?? order.lexware_invoice_id}.pdf`;
  const db = getOrdersDb();
  const { error } = await db.storage.from(ORDERS_BUCKET).upload(path, pdf, { contentType: "application/pdf", upsert: true });
  if (!error) await db.from("orders").update({ invoice_pdf_path: path }).eq("id", order.id);
  return pdf;
}

/** Rechnung + SAS-Belege + Auftragsmail an den Empfänger schicken und Auftrag auf „gesendet“ setzen. */
export async function sendInvoiceMail(orderId: string) {
  const order = await getOrder(orderId);
  if (!order) throw new Error("Auftrag nicht gefunden.");
  if (order.status === "gesendet") throw new Error("Die Rechnung wurde schon gesendet.");
  if (order.status !== "erledigt") throw new Error("Bitte den Auftrag zuerst als erledigt markieren.");

  const mail = await buildInvoiceMail(order);
  if (mail.missing.length) throw new Error(`Fehlt noch: ${mail.missing.join(", ")}`);

  const receipts = (await listOrderReceipts(order.id)).filter((r) => r.status !== "doppelt");
  const files = [
    await getInvoicePdf(order),
    ...(await Promise.all(receipts.map((r) => download(r.file_path)))),
    await download(order.order_mail_path!),
  ];
  const attachments = mail.attachments.map((a, i) => ({ filename: a.filename, content: files[i] }));

  const { from, to: officeCopy, envelopeFrom } = getMailAddresses();
  const info = await createSmtpTransport().sendMail({
    from,
    to: mail.to,
    bcc: officeCopy,
    replyTo: from,
    subject: mail.subject,
    text: mail.text,
    attachments,
    envelope: { from: envelopeFrom, to: [mail.to, officeCopy] },
  });

  const { data, error } = await getOrdersDb()
    .from("orders")
    .update({ status: "gesendet", sent_at: new Date().toISOString() })
    .eq("id", order.id)
    .select("*")
    .single();
  if (error) throw new Error(`Mail ist raus, aber Status nicht gespeichert: ${error.message}`);
  return { order: data as Order, messageId: info.messageId };
}
