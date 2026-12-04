/**
 * Lexware Office Public API – nur lesend: Rechnungs-PDF abholen.
 * API-Key: https://app.lexware.de/addons/public-api → in Vercel als LEXWARE_API_KEY.
 */
const BASE = "https://api.lexware.io/v1";

export const hasLexwareKey = () => Boolean(process.env.LEXWARE_API_KEY);

async function lexwareFetch(path: string, accept: string) {
  const key = process.env.LEXWARE_API_KEY;
  if (!key) throw new Error("LEXWARE_API_KEY fehlt in Vercel – Rechnungs-PDF kann nicht aus Lexware geladen werden.");
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(`${BASE}${path}`, {
      headers: { Authorization: `Bearer ${key}`, Accept: accept },
      cache: "no-store",
    });
    // Lexware erlaubt nur wenige Anfragen pro Sekunde
    if (res.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 1100));
      continue;
    }
    return res;
  }
  throw new Error("Lexware ist gerade ausgelastet (429). Bitte gleich noch einmal versuchen.");
}

/** PDF einer finalisierten Rechnung aus Lexware. */
export async function fetchInvoicePdf(invoiceId: string): Promise<Buffer> {
  const direct = await lexwareFetch(`/invoices/${invoiceId}/file`, "application/pdf");
  if (direct.ok) return Buffer.from(await direct.arrayBuffer());

  // Älterer Weg: Dokument-Datei-ID holen, dann über /files laden
  const doc = await lexwareFetch(`/invoices/${invoiceId}/document`, "application/json");
  if (!doc.ok) throw new Error(`Rechnung in Lexware nicht abrufbar (HTTP ${direct.status}/${doc.status}).`);
  const { documentFileId } = (await doc.json()) as { documentFileId?: string };
  if (!documentFileId) throw new Error("Lexware hat keine Rechnungsdatei geliefert.");
  const file = await lexwareFetch(`/files/${documentFileId}`, "application/pdf");
  if (!file.ok) throw new Error(`Rechnungs-PDF nicht abrufbar (HTTP ${file.status}).`);
  return Buffer.from(await file.arrayBuffer());
}
