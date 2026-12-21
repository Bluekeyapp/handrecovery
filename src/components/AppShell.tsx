"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Activity, CalendarCheck, Dumbbell, FileText, FolderHeart, Hand, LayoutDashboard, Menu, Ruler, Settings, WifiOff, X } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { usePrefs } from "@/lib/prefs";
import { ensureInitialised, getDB, getKV, clearSampleData } from "@/lib/db";
import { withBase } from "@/lib/basePath";
import { useKV } from "@/lib/hooks";
import { cn, Button, ToastProvider } from "./ui";
import { Onboarding } from "./Onboarding";
import { computeDueReminders, filterUnfired, markFired, showNotification } from "@/lib/reminders";
import { todayISO } from "@/lib/dates";

type NavItem = { href: string; icon: typeof Hand; en: string; fr: string; sen?: string; sfr?: string; mobile?: boolean };
const NAV: NavItem[] = [
  { href: "/", icon: LayoutDashboard, en: "Dashboard", fr: "Tableau de bord", sen: "Home", sfr: "Accueil", mobile: true },
  { href: "/exercises/", icon: Hand, en: "My Exercises", fr: "Mes exercices", sen: "Exercises", sfr: "Exercices", mobile: true },
  { href: "/routine/", icon: CalendarCheck, en: "Daily Routine", fr: "Routine du jour", sen: "Routine", sfr: "Routine", mobile: true },
  { href: "/mobility/", icon: Ruler, en: "Mobility Tracking", fr: "Suivi de mobilité" },
  { href: "/symptoms/", icon: Activity, en: "Pain & Symptoms", fr: "Douleur et symptômes", sen: "Symptoms", sfr: "Symptômes", mobile: true },
  { href: "/strength/", icon: Dumbbell, en: "Strength & Equipment", fr: "Force et équipement" },
  { href: "/reports/", icon: FileText, en: "Recovery Reports", fr: "Rapports" },
  { href: "/records/", icon: FolderHeart, en: "Medical Records", fr: "Dossier médical" },
  { href: "/settings/", icon: Settings, en: "Settings", fr: "Réglages" },
];

function isActive(path: string, href: string) {
  const p = path.endsWith("/") ? path : path + "/";
  return href === "/" ? p === "/" : p.startsWith(href);
}

function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <svg viewBox="0 0 512 512" className="h-8 w-8" aria-hidden>
        <rect width="512" height="512" rx="120" fill="var(--accent)" />
        <g fill="var(--accent-text)" stroke="var(--accent-text)" strokeLinecap="round">
          <rect x="170" y="250" width="180" height="170" rx="35" stroke="none" />
          <path d="M196 300V182" strokeWidth="40" />
          <path d="M240 280V120M284 280V104M326 290V136M336 360l64-90" strokeWidth="42" />
          <rect x="192" y="400" width="136" height="50" stroke="none" />
        </g>
      </svg>
      <span className="text-[17px] font-semibold tracking-tight">HandRecovery</span>
    </div>
  );
}

function ReminderEngine() {
  const { t } = usePrefs();
  useEffect(() => {
    const check = async () => {
      const db = getDB();
      const [r, routine] = await Promise.all([getKV("reminders"), getKV("routine")]);
      if (!r.enabled) return;
      const today = todayISO();
      const [sessionsToday, measurements, appointments] = await Promise.all([db.sessions.where("date").equals(today).toArray(), db.measurements.toArray(), db.appointments.toArray()]);
      const due = filterUnfired(computeDueReminders(new Date(), r, routine, sessionsToday, measurements, appointments, t));
      if (!due.length) return;
      // never more than one notification at a time
      const first = due[0];
      const shown = await showNotification(first.title, first.body);
      if (shown) markFired(due.map((d) => d.key));
    };
    check();
    const id = setInterval(check, 60_000);
    return () => clearInterval(id);
  }, [t]);
  return null;
}

function SampleBanner() {
  const { t } = usePrefs();
  const [meta] = useKV("meta");
  if (!meta.sampleLoaded) return null;
  return (
    <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-warn/30 bg-warn-soft px-4 py-2.5 text-sm">
      <span>
        <strong className="text-warn">{t("Sample data is shown.", "Des données d'exemple sont affichées.")}</strong>{" "}
        {t("Records marked “Sample” are illustrative, not your real measurements.", "Les éléments marqués « Exemple » sont illustratifs, pas vos vraies mesures.")}
      </span>
      <Button size="sm" variant="outline" onClick={() => clearSampleData()}>
        {t("Remove sample data", "Retirer les exemples")}
      </Button>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t, lang } = usePrefs();
  const path = usePathname() || "/";
  const [ready, setReady] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const meta = useLiveQuery(() => (ready ? getKV("meta") : undefined), [ready]);

  useEffect(() => {
    ensureInitialised(lang).then(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register(withBase("/sw.js"), { scope: withBase("/") }).catch(() => {});
    }
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  useEffect(() => setMoreOpen(false), [path]);

  const focusMode = path.startsWith("/session");

  if (!ready || !meta) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-label="Loading" />
      </div>
    );
  }

  return (
    <ToastProvider>
      <ReminderEngine />
      {!meta.disclaimerAcceptedAt && <Onboarding />}
      {focusMode ? (
        <main className="mx-auto min-h-dvh max-w-2xl px-4 py-4">{children}</main>
      ) : (
        <div className="min-h-dvh lg:flex">
          {/* Desktop sidebar */}
          <nav aria-label={t("Main navigation", "Navigation principale")} className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-border bg-surface px-3 py-5 lg:flex">
            <div className="mb-6 px-2">
              <Logo />
            </div>
            <ul className="space-y-0.5">
              {NAV.map((n) => {
                const active = isActive(path, n.href);
                return (
                  <li key={n.href}>
                    <Link href={n.href} aria-current={active ? "page" : undefined} className={cn("flex h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium transition-colors", active ? "bg-accent-soft text-accent" : "text-muted hover:bg-surface-2 hover:text-text")}>
                      <n.icon size={19} />
                      {lang === "fr" ? n.fr : n.en}
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="mt-auto px-2 text-[11px] leading-snug text-muted">
              {t("Your data stays on this device.", "Vos données restent sur cet appareil.")}
              <br />
              {t("Not a medical device.", "Ce n'est pas un dispositif médical.")}
            </div>
          </nav>

          <div className="min-w-0 flex-1">
            {/* Mobile top bar */}
            <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-bg/85 px-4 backdrop-blur lg:hidden">
              <Logo />
              {!online && (
                <span className="flex items-center gap-1 text-xs text-muted">
                  <WifiOff size={14} /> {t("Offline", "Hors ligne")}
                </span>
              )}
            </div>
            <main className="mx-auto max-w-6xl px-4 pt-4 pb-28 sm:px-6 lg:px-8 lg:pt-8 lg:pb-12">
              {!online && (
                <div className="mb-3 hidden items-center gap-2 text-xs text-muted lg:flex">
                  <WifiOff size={14} /> {t("Offline — everything still works and is saved on this device.", "Hors ligne — tout fonctionne et est enregistré sur cet appareil.")}
                </div>
              )}
              <div className="mb-4 empty:hidden">
                <SampleBanner />
              </div>
              <div className="animate-in" key={path}>
                {children}
              </div>
            </main>
          </div>

          {/* Mobile bottom nav */}
          <nav aria-label={t("Main navigation", "Navigation principale")} className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 backdrop-blur lg:hidden">
            <ul className="mx-auto grid max-w-lg grid-cols-5">
              {NAV.filter((n) => n.mobile).map((n) => {
                const active = isActive(path, n.href);
                return (
                  <li key={n.href}>
                    <Link href={n.href} aria-current={active ? "page" : undefined} className={cn("flex h-16 flex-col items-center justify-center gap-1 text-[10.5px] font-medium", active ? "text-accent" : "text-muted")}>
                      <n.icon size={22} />
                      <span className="max-w-full truncate px-1">{lang === "fr" ? n.sfr : n.sen}</span>
                    </Link>
                  </li>
                );
              })}
              <li>
                <button onClick={() => setMoreOpen(true)} className={cn("flex h-16 w-full flex-col items-center justify-center gap-1 text-[10.5px] font-medium", NAV.filter((n) => !n.mobile).some((n) => isActive(path, n.href)) ? "text-accent" : "text-muted")}>
                  <Menu size={22} />
                  {t("More", "Plus")}
                </button>
              </li>
            </ul>
          </nav>

          {moreOpen && (
            <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true">
              <div className="absolute inset-0 bg-black/40" onClick={() => setMoreOpen(false)} />
              <div className="animate-in safe-bottom absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface p-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-semibold">{t("More", "Plus")}</span>
                  <Button variant="ghost" size="icon" onClick={() => setMoreOpen(false)} aria-label={t("Close", "Fermer")}>
                    <X size={20} />
                  </Button>
                </div>
                <ul className="grid grid-cols-2 gap-2">
                  {NAV.filter((n) => !n.mobile).map((n) => (
                    <li key={n.href}>
                      <Link href={n.href} className={cn("flex h-16 items-center gap-3 rounded-2xl border border-border px-4 font-medium", isActive(path, n.href) ? "bg-accent-soft text-accent" : "bg-surface")}>
                        <n.icon size={20} />
                        <span className="text-sm leading-tight">{lang === "fr" ? n.fr : n.en}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </ToastProvider>
  );
}
