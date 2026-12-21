import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PrefsProvider } from "@/lib/prefs";
import { AppShell } from "@/components/AppShell";
import { withBase } from "@/lib/basePath";

export const metadata: Metadata = {
  title: "HandRecovery",
  description: "Compagnon personnel de suivi de rééducation de la main. Données privées, stockées sur l'appareil. Pas un dispositif médical.",
  manifest: withBase("/manifest.webmanifest"),
  appleWebApp: { capable: true, title: "HandRecovery", statusBarStyle: "default" },
  icons: { icon: withBase("/icons/icon.svg"), apple: withBase("/icons/apple-touch-icon.png") },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f6f8f9",
};

// Applies the saved theme before first paint to avoid a flash.
const themeScript = `try{var p=JSON.parse(localStorage.getItem('hr-prefs')||'{}');var t=p.theme||'system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');if(p.lang)document.documentElement.lang=p.lang;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <PrefsProvider>
          <AppShell>{children}</AppShell>
        </PrefsProvider>
      </body>
    </html>
  );
}
