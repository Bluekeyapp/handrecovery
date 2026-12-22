import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PrefsProvider } from "@/lib/prefs";
import { AppShell } from "@/components/AppShell";
import { withBase } from "@/lib/basePath";
import localFont from "next/font/local";

// Same type system as Elo Fitness: Inter Tight for UI and headings, Instrument Serif italic for accent words (SIL OFL, see ./fonts).
const sans = localFont({
  src: [
    { path: "./fonts/inter-tight-400.woff2", weight: "400" },
    { path: "./fonts/inter-tight-500.woff2", weight: "500" },
    { path: "./fonts/inter-tight-600.woff2", weight: "600" },
    { path: "./fonts/inter-tight-700.woff2", weight: "700 900" },
  ],
  variable: "--font-inter-tight",
  display: "swap",
});
const serif = localFont({ src: [{ path: "./fonts/instrument-serif-italic.woff2", weight: "400", style: "italic" }], variable: "--font-instrument-serif", display: "swap" });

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
  themeColor: "#FBF8F7",
};

// Applies the saved theme before first paint to avoid a flash.
const themeScript = `try{var p=JSON.parse(localStorage.getItem('hr-prefs')||'{}');var t=p.theme||'system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark');if(p.lang)document.documentElement.lang=p.lang;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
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
