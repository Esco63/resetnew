"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FileText, Loader2, Mail, Paperclip, Send } from "lucide-react";
import type { InvoiceMail } from "@/lib/orders/send";
import type { Order } from "@/lib/orders/types";

const dateTime = (value: string) =>
  new Date(value).toLocaleString("de-DE", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Berlin",
  });

/** Rechnungsmail am Auftrag: Vorschau (Empfänger, Text, Anhänge) und Versand. */
export function InvoiceSend({ order, onSent }: { order: Order; onSent: (order: Order) => void }) {
  const [mail, setMail] = useState<InvoiceMail | null>(null);
  const [loadError, setLoadError] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [showText, setShowText] = useState(false);

  useEffect(() => {
    if (!order.invoice_number) return;
    let active = true;
    fetch(`/api/admin/orders/${order.id}/send`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json()) as { mail?: InvoiceMail; error?: string };
        if (!active) return;
        if (res.ok && data.mail) setMail(data.mail);
        else setLoadError(data.error || "Vorschau nicht verfügbar.");
      })
      .catch(() => active && setLoadError("Vorschau nicht verfügbar."));
    return () => {
      active = false;
    };
  }, [order.id, order.invoice_number, order.status]);

  if (!order.invoice_number) return null;

  async function send() {
    if (!mail) return;
    if (!window.confirm(`Rechnung ${order.invoice_number} jetzt an ${mail.to} senden?`)) return;
    setSending(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/send`, { method: "POST" });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) throw new Error(data.error || "Senden fehlgeschlagen.");
      onSent(data.order);
    } catch (sendError) {
      setError((sendError as Error).message);
    } finally {
      setSending(false);
    }
  }

  const sent = order.status === "gesendet";
  const canSend = order.status === "erledigt" && mail !== null && mail.missing.length === 0;

  return (
    <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-lg font-black">Rechnung {order.invoice_number}</h2>
        <a
          href={`/api/admin/orders/${order.id}/files?kind=rechnung`}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-100"
        >
          <FileText size={15} aria-hidden="true" /> PDF ansehen
        </a>
      </div>

      {sent && (
        <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 size={16} aria-hidden="true" />
          Gesendet{order.sent_at ? ` am ${dateTime(order.sent_at)}` : ""}
          {mail?.to ? ` an ${mail.to}` : ""}.
        </p>
      )}

      {loadError && <p className="text-sm text-red-700">{loadError}</p>}
      {!mail && !loadError && <p className="text-sm text-slate-500">Lade Mail-Vorschau…</p>}

      {mail && (
        <div className="grid gap-2 text-sm">
          <p className="flex items-start gap-2">
            <Mail size={15} className="mt-0.5 shrink-0 text-slate-500" aria-hidden="true" />
            <span className="min-w-0">
              <span className="font-semibold">An:</span> {mail.to || "–"} <span className="text-slate-500">(Kopie an reset.)</span>
              <br />
              <span className="font-semibold">Betreff:</span> {mail.subject}
            </span>
          </p>
          <ul className="grid gap-1 rounded-lg border border-slate-200 px-3 py-2">
            {mail.attachments.map((attachment) => (
              <li key={attachment.filename} className="flex items-center gap-2">
                <Paperclip size={14} className="shrink-0 text-slate-500" aria-hidden="true" />
                <span className="min-w-0 truncate">{attachment.label}</span>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => setShowText((current) => !current)}
            className="w-fit text-sm font-semibold text-orange-700 hover:underline"
          >
            {showText ? "Mailtext ausblenden" : "Mailtext anzeigen"}
          </button>
          {showText && (
            <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-sans text-sm text-slate-800">{mail.text}</pre>
          )}
          {!sent && mail.missing.length > 0 && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
              Fehlt noch: {mail.missing.join(", ")}
            </p>
          )}
        </div>
      )}

      {error && <p className="text-sm font-medium text-red-700">{error}</p>}

      {!sent && (
        <button
          type="button"
          onClick={() => void send()}
          disabled={!canSend || sending}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-orange-600 px-4 py-2.5 font-semibold text-white shadow hover:bg-orange-700 disabled:opacity-50"
        >
          {sending ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
          {sending ? "Sende…" : `Rechnung an ${mail?.to || "Kunde"} senden`}
        </button>
      )}
    </section>
  );
}
