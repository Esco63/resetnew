import type { Metadata, Viewport } from "next";
import { AdminTabBar } from "@/components/admin/AdminTabBar";

/** Adminbereich als App: zum Homebildschirm hinzufügen → Vollbild mit eigenem Icon. */
export const metadata: Metadata = {
  manifest: "/admin.webmanifest",
  applicationName: "reset. Admin",
  appleWebApp: {
    capable: true,
    title: "reset.",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false, email: false, address: false },
  // Ältere iPhones starten nur mit diesem Tag im Vollbild
  other: { "apple-mobile-web-app-capable": "yes" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-slate-50 [-webkit-tap-highlight-color:transparent]">
      {children}
      <AdminTabBar />
    </div>
  );
}
