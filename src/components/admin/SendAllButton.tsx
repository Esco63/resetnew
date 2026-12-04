"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Send } from "lucide-react";

/** Alle fertigen Rechnungen nacheinander verschicken (eine Mail pro Auftrag). */
export function SendAllButton({ orders }: { orders: { id: string; label: string }[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);

  if (orders.length === 0) return null;

  async function sendAll() {
    if (!window.confirm(`${orders.length} Rechnungen jetzt verschicken? Jede geht als eigene Mail mit Rechnung, SAS-Beleg und Auftragsmail raus.`)) return;
    setBusy(true);
    setDone(0);
    setErrors([]);
    const failed: string[] = [];
    for (const order of orders) {
      try {
        const res = await fetch(`/api/admin/orders/${order.id}/send`, { method: "POST" });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(data.error || "Fehler");
      } catch (error) {
        failed.push(`${order.label}: ${(error as Error).message}`);
      }
      setDone((current) => current + 1);
    }
    setErrors(failed);
    setBusy(false);
    router.refresh();
  }

  return (
    <div className="grid gap-2">
      <button
        type="button"
        onClick={() => void sendAll()}
        disabled={busy}
        className="inline-flex items-center justify-center gap-1.5 rounded-full bg-orange-600 px-4 py-2.5 font-semibold text-white shadow hover:bg-orange-700 disabled:opacity-60"
      >
        {busy ? <Loader2 size={17} className="animate-spin" aria-hidden="true" /> : <Send size={17} aria-hidden="true" />}
        {busy ? `Sende ${done} von ${orders.length}…` : `Alle ${orders.length} Rechnungen senden`}
      </button>
      {errors.length > 0 && (
        <ul className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
