"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardList, Receipt, Settings } from "lucide-react";
import { cn } from "@/lib/cn";

export const ADMIN_NAV = [
  { href: "/admin/auftraege", label: "Aufträge", icon: ClipboardList },
  { href: "/admin/belege", label: "Belege", icon: Receipt },
  { href: "/admin/preise", label: "Preise", icon: Settings },
];

/**
 * Untere Tab-Leiste wie in einer App (nur auf dem Handy). Auf Detailseiten
 * (einzelner Auftrag, neuer Auftrag) und beim Login ausgeblendet – dort gibt
 * es eigene Aktionen unten bzw. einen Zurück-Link.
 */
export function AdminTabBar() {
  const pathname = usePathname();
  const hidden =
    pathname === "/admin/login" || /^\/admin\/auftraege\/[^/]+/.test(pathname);
  if (hidden) return null;

  return (
    <>
      {/* Platzhalter, damit der Seiteninhalt nicht unter der Leiste verschwindet */}
      <div aria-hidden="true" className="h-[calc(4rem+env(safe-area-inset-bottom))] sm:hidden" />
      <nav
        aria-label="Hauptnavigation"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        <ul className="grid grid-cols-3">
          {ADMIN_NAV.map(({ href, label, icon: Icon }) => {
            const active = pathname.startsWith(href);
            return (
              <li key={href}>
                <Link
                  href={href}
                  className={cn(
                    "flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold",
                    active ? "text-orange-600" : "text-slate-500"
                  )}
                  aria-current={active ? "page" : undefined}
                >
                  <Icon size={22} strokeWidth={active ? 2.4 : 2} aria-hidden="true" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
