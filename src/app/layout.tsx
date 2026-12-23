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
  appleWebApp: { capable: true, title: "HandRecovery", statusBarStyle: "default", startupImage: [{ url: withBase("/icons/splash-iphone15pro.png"), media: "(prefers-color-scheme: light) and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" }, { url: withBase("/icons/splash-iphone15pro-dark.png"), media: "(prefers-color-scheme: dark) and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" }] },
  other: { "apple-mobile-web-app-capable": "yes" },
  icons: { icon: withBase("/icons/icon.svg"), apple: withBase("/icons/apple-touch-icon.png") },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Applies the saved theme before first paint to avoid a flash.
// The theme-color tag is made here, not by Next, which would reset it to the phone's theme on every page change.
const themeScript = `var m=document.createElement('meta');m.name='theme-color';m.content='#F7FAF8';document.head.appendChild(m);try{var p=JSON.parse(localStorage.getItem('hr-prefs')||'{}');var t=p.theme||'system';if(t==='dark'||(t==='system'&&matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark');m.content='#0E1310';}if(p.lang)document.documentElement.lang=p.lang;}catch(e){}`;

// "black-translucent" is deprecated by Apple (WebKit bug 317153): iOS shades the top and always draws a white clock.
// It is fixed when the icon is added, so copies installed before this change keep it. They are the only ones with a
// top inset, and get a dark band in light mode so the clock stays readable (see .old-top in globals.css).
const oldTopScript = `window.hrTop=function(){var s=document.querySelector('.island-strip');document.documentElement.classList.toggle('old-top',navigator.standalone===true&&!!s&&s.offsetHeight>40)};hrTop();addEventListener('pageshow',hrTop);addEventListener('resize',hrTop);`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr" className={`${sans.variable} ${serif.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <div className="island-strip" aria-hidden="true" />
        <script dangerouslySetInnerHTML={{ __html: oldTopScript }} />
        <div className="bottom-strip" aria-hidden="true" />
        <PrefsProvider>
          <div className="page-surface">
            <AppShell>{children}</AppShell>
          </div>
        </PrefsProvider>
      </body>
    </html>
  );
}
