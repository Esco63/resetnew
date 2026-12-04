"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, X } from "lucide-react";

const KEY = "reset-admin-flash";

/** Kurze Meldung für die nächste Seite merken (z. B. „Kantstraße 73 gespeichert“). */
export function flash(text: string) {
  try {
    sessionStorage.setItem(KEY, text);
  } catch {
    // Ohne Speicher einfach keine Meldung
  }
}

/** Zeigt eine gemerkte Meldung einmal an und blendet sie nach ein paar Sekunden aus. */
export function FlashMessage() {
  const pathname = usePathname();
  const [text, setText] = useState("");

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = sessionStorage.getItem(KEY);
      sessionStorage.removeItem(KEY);
    } catch {
      stored = null;
    }
    if (!stored) return;
    setText(stored);
    const timer = window.setTimeout(() => setText(""), 4000);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  if (!text) return null;
  return (
    <div className="mx-auto max-w-5xl px-4 pt-3 md:px-8">
      <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800">
        <CheckCircle2 size={16} className="shrink-0" aria-hidden="true" />
        <span className="flex-1">{text}</span>
        <button type="button" onClick={() => setText("")} aria-label="Schließen" className="text-emerald-700">
          <X size={16} aria-hidden="true" />
        </button>
      </p>
    </div>
  );
}
