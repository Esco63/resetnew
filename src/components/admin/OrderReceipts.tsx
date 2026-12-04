"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Eye, FileText, Link2Off, Loader2, Upload } from "lucide-react";
import { cn } from "@/lib/cn";
import { fileHash, prepareUploadFile, uploadWithTicket } from "@/lib/orders/client-upload";
import { disposalNetFromSasGross, formatEuro } from "@/lib/orders/invoice";
import type { SasReceipt } from "@/lib/orders/sas";
import type { Order } from "@/lib/orders/types";
import { FilePreview } from "./FilePreview";

const dateLabel = (value: string | null) =>
  value
    ? new Date(`${value.slice(0, 10)}T12:00:00`).toLocaleDateString("de-DE", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "ohne Datum";

/** „SAS-Beleg Nr. 72090 · 05.11.2026 · 9,00 €“ */
export function receiptLabel(receipt: SasReceipt) {
  const parts = [
    `SAS-Beleg Nr. ${receipt.receipt_number ?? "?"}`,
    dateLabel(receipt.receipt_date) + (receipt.receipt_time ? ` ${receipt.receipt_time}` : ""),
    receipt.gross !== null ? formatEuro(Number(receipt.gross)) : "Betrag ?",
  ];
  return parts.join(" · ");
}

type Lists = { assigned: SasReceipt[]; available: SasReceipt[] };

/**
 * SAS-Belege am Auftrag: hochgeladene Belege aus der Beleg-Liste per Auswahl zuordnen
 * oder direkt einen neuen hochladen. Ein Auftrag kann mehrere Belege haben.
 */
export function OrderReceipts({
  order,
  locked,
  onOrderChange,
}: {
  order: Order;
  locked: boolean;
  onOrderChange: (order: Order) => void;
}) {
  const [lists, setLists] = useState<Lists>({ assigned: [], available: [] });
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [previewId, setPreviewId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/orders/${order.id}/receipts`, { cache: "no-store" });
    const data = (await res.json()) as Partial<Lists> & { error?: string };
    if (res.ok) setLists({ assigned: data.assigned ?? [], available: data.available ?? [] });
    else setError(data.error || "Belege konnten nicht geladen werden.");
    setLoading(false);
  }, [order.id]);

  useEffect(() => {
    void load();
  }, [load]);

  // Belege ab dem Tag der Auftragsmail zuerst, ältere darunter
  const groups = useMemo(() => {
    const since = (order.mail_received_at ?? order.created_at).slice(0, 10);
    const fitting = lists.available.filter((r) => !r.receipt_date || r.receipt_date >= since);
    const older = lists.available.filter((r) => r.receipt_date && r.receipt_date < since);
    return { fitting, older };
  }, [lists.available, order.mail_received_at, order.created_at]);

  async function change(action: "assign" | "unassign", receiptId: string) {
    setBusy(receiptId);
    setError("");
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/receipts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, receiptId }),
      });
      const data = (await res.json()) as Partial<Lists> & { order?: Order; error?: string };
      if (!res.ok || !data.order) throw new Error(data.error || "Aktion fehlgeschlagen.");
      setLists({ assigned: data.assigned ?? [], available: data.available ?? [] });
      onOrderChange(data.order);
      if (action === "assign") setSelected("");
    } catch (changeError) {
      setError((changeError as Error).message);
      await load();
    } finally {
      setBusy(null);
    }
  }

  async function upload(original: File) {
    setBusy("upload");
    setError("");
    try {
      const hash = await fileHash(original);
      const file = await prepareUploadFile(original);
      const ticketRes = await fetch(`/api/admin/orders/${order.id}/files`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "sas", contentType: file.type || "application/octet-stream", hash }),
      });
      const ticket = (await ticketRes.json()) as { path?: string; token?: string; error?: string };
      if (!ticketRes.ok || !ticket.path || !ticket.token) throw new Error(ticket.error || "Upload nicht möglich.");

      await uploadWithTicket(file, { path: ticket.path, token: ticket.token });

      const confirmRes = await fetch(`/api/admin/orders/${order.id}/files`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "sas", path: ticket.path, hash }),
      });
      const confirmed = (await confirmRes.json()) as { order?: Order; error?: string; readError?: string | null };
      if (!confirmRes.ok || !confirmed.order) throw new Error(confirmed.error || "Upload fehlgeschlagen.");
      onOrderChange(confirmed.order);
      if (confirmed.readError) setError(confirmed.readError);
    } catch (uploadError) {
      setError((uploadError as Error).message);
    } finally {
      setBusy(null);
      await load();
    }
  }

  const total = lists.assigned
    .filter((r) => r.status !== "doppelt" && r.gross !== null)
    .reduce((sum, r) => sum + Math.round(Number(r.gross) * 100), 0) / 100;
  const hasAny = lists.assigned.length > 0;

  return (
    <div className="rounded-xl border border-slate-200 p-3">
      <div className="flex items-center gap-3">
        <FileText size={20} className={hasAny ? "text-emerald-600" : "text-slate-400"} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold">SAS-Belege</p>
          <p className="text-sm text-slate-500">
            {loading ? "Lade…" : hasAny ? `${lists.assigned.length} zugeordnet` : "Fehlt noch"}
          </p>
        </div>
      </div>

      {hasAny && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-200">
          {lists.assigned.map((receipt) => (
            <li key={receipt.id} className="px-3 py-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-full min-w-0 font-medium sm:w-auto sm:flex-1">{receiptLabel(receipt)}</span>
                <button
                  type="button"
                  onClick={() => setPreviewId((current) => (current === receipt.id ? null : receipt.id))}
                  className="inline-flex items-center gap-1 rounded-full border border-slate-300 px-2.5 py-1 font-semibold hover:bg-slate-100"
                >
                  <Eye size={14} aria-hidden="true" /> {previewId === receipt.id ? "Zu" : "Ansehen"}
                </button>
                {!locked && (
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void change("unassign", receipt.id)}
                    className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {busy === receipt.id ? (
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Link2Off size={14} aria-hidden="true" />
                    )}
                    Entfernen
                  </button>
                )}
              </div>
              {receipt.status === "doppelt" && (
                <p className="mt-1 flex items-start gap-1 text-red-700">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  {receipt.error || "Doppelt – wird nicht mitgerechnet."}
                </p>
              )}
              {previewId === receipt.id && (
                <FilePreview
                  src={`/api/admin/sas/${receipt.id}`}
                  path={receipt.file_path}
                  className="mt-2 h-64"
                />
              )}
            </li>
          ))}
          {lists.assigned.length > 1 && (
            <li className="flex flex-wrap justify-between gap-x-3 bg-slate-50 px-3 py-2 text-sm font-semibold">
              <span>Summe SAS brutto</span>
              <span>
                {formatEuro(total)}{" "}
                <span className="font-normal text-slate-500">→ Entsorgung {formatEuro(disposalNetFromSasGross(total))} netto</span>
              </span>
            </li>
          )}
        </ul>
      )}

      {!locked && (
        <div className="mt-3 grid gap-2">
          <label className="grid gap-1 text-sm font-medium text-slate-700">
            Hochgeladenen Beleg zuordnen
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={selected}
                onChange={(event) => setSelected(event.target.value)}
                disabled={busy !== null || loading}
                className="w-full min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-base"
              >
                <option value="">
                  {lists.available.length ? "Beleg auswählen…" : "Keine freien Belege – erst unter „Belege“ hochladen"}
                </option>
                {groups.fitting.length > 0 && (
                  <optgroup label="Ab Auftragsdatum">
                    {groups.fitting.map((r) => (
                      <option key={r.id} value={r.id}>
                        {receiptLabel(r)}
                      </option>
                    ))}
                  </optgroup>
                )}
                {groups.older.length > 0 && (
                  <optgroup label="Älter als der Auftrag">
                    {groups.older.map((r) => (
                      <option key={r.id} value={r.id}>
                        {receiptLabel(r)}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              <button
                type="button"
                disabled={!selected || busy !== null}
                onClick={() => void change("assign", selected)}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-orange-600 px-4 py-2 font-semibold text-white shadow hover:bg-orange-700 disabled:opacity-50"
              >
                {busy === selected && selected ? (
                  <Loader2 size={16} className="animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 size={16} aria-hidden="true" />
                )}
                Zuordnen
              </button>
            </div>
          </label>
          {selected && (
            <FilePreview
              key={selected}
              src={`/api/admin/sas/${selected}`}
              path={lists.available.find((r) => r.id === selected)?.file_path ?? ""}
              className="h-56"
            />
          )}
          <label
            className={cn(
              "inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1.5 text-sm font-semibold hover:bg-slate-100",
              busy !== null && "pointer-events-none opacity-60"
            )}
          >
            {busy === "upload" ? (
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
            ) : (
              <Upload size={15} aria-hidden="true" />
            )}
            Neuen Beleg hochladen
            <input
              type="file"
              accept="application/pdf,image/*"
              className="sr-only"
              disabled={busy !== null}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void upload(file);
              }}
            />
          </label>
        </div>
      )}
      {error && <p className="mt-2 text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}
