"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Activity, CalendarCheck, ListChecks, Dumbbell, FileText, FolderHeart, Hand, LayoutDashboard, Menu, Ruler, Settings, WifiOff, X } from "lucide-react";
import { useLiveQuery } from "dexie-react-hooks";
import { usePrefs } from "@/lib/prefs";
import { ensureInitialised, getDB, getKV, clearSampleData } from "@/lib/db";
import { withBase } from "@/lib/basePath";
import { useKV } from "@/lib/hooks";
import { cn, Button, ToastProvider } from "./ui";
import { LogoMark } from "./Logo";
import { Onboarding } from "./Onboarding";
import { computeDueReminders, filterUnfired, markFired, showNotification } from "@/lib/reminders";
import { todayISO } from "@/lib/dates";
import { protectStorage } from "@/lib/backup";

type NavItem = { href: string; icon: typeof Hand; en: string; fr: string; sen?: string; sfr?: string; tab?: boolean };
// Floating tab bar (Elo Fitness style) shows the four everyday sections; the rest live under "Plus".
const NAV: NavItem[] = [
  { href: "/", icon: LayoutDashboard, en: "Dashboard", fr: "Tableau de bord", sen: "Home", sfr: "Accueil", tab: true },
  { href: "/exercises/", icon: Hand, en: "My Exercises", fr: "Mes exercices", sen: "Exercises", sfr: "Exercices", tab: true },
  { href: "/symptoms/", icon: Activity, en: "Pain & Symptoms", fr: "Douleur et symptômes", sen: "Pain", sfr: "Douleur", tab: true },
  { href: "/mobility/", icon: Ruler, en: "Mobility Tracking", fr: "Suivi de mobilité", sen: "Progress", sfr: "Progrès", tab: true },
  { href: "/routine/", icon: CalendarCheck, en: "Daily Routine", fr: "Routine du jour" },
  { href: "/history/", icon: ListChecks, en: "My sessions", fr: "Mes séances" },
  { href: "/strength/", icon: Dumbbell, en: "Strength & Equipment", fr: "Force et équipement" },
  { href: "/reports/", icon: FileText, en: "Recovery Reports", fr: "Rapports" },
  { href: "/records/", icon: FolderHeart, en: "Medical Records", fr: "Dossier médical" },
  { href: "/settings/", icon: Settings, en: "Settings", fr: "Réglages" },
];

function isActive(path: string, href: string) {
  const p = path.endsWith("/") ? path : path + "/";
  return href === "/" ? p === "/" : p.startsWith(href);
}

function Brand() {
  return (
    <Link href="/" className="flex items-center gap-2.5 text-[1.3rem] font-bold tracking-[-0.03em]">
      <LogoMark className="h-8 w-8" />
      <span>
        Hand<span className="text-accent">Recovery</span>
      </span>
    </Link>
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
    <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-sm)] border border-dashed border-warn-border bg-surface px-4 py-3 text-sm shadow-[var(--shadow)]">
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

/**
 * Once a new version is installed, reload so every screen comes from it (otherwise the open app keeps its old screens).
 * Only when nothing can be lost: on a page change, or while the current page is untouched. Never during a session.
 */
function useAppUpdate(path: string) {
  const waiting = useRef(false);
  const touched = useRef(false);
  const inSession = useRef(false);
  useEffect(() => {
    touched.current = false;
    inSession.current = path.startsWith("/session");
    if (waiting.current && !inSession.current) window.location.reload();
  }, [path]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let hadOne = !!sw.controller;
    const apply = () => {
      if (waiting.current && !touched.current && !inSession.current) window.location.reload();
    };
    const changed = () => {
      if (hadOne) waiting.current = true;
      hadOne = true;
      apply();
    };
    const touch = () => {
      touched.current = true;
    };
    const visible = () => {
      if (document.visibilityState !== "visible") return;
      sw.getRegistration().then((r) => r?.update()).catch(() => {});
      apply();
    };
    sw.addEventListener("controllerchange", changed);
    document.addEventListener("pointerdown", touch);
    document.addEventListener("input", touch);
    document.addEventListener("visibilitychange", visible);
    return () => {
      sw.removeEventListener("controllerchange", changed);
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("input", touch);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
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
      navigator.serviceWorker.register(withBase("/sw.js"), { scope: withBase("/"), updateViaCache: "none" }).catch(() => {});
    }
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  // Once the app is really in use, ask the browser to keep its data.
  const started = !!meta?.disclaimerAcceptedAt;
  useEffect(() => {
    if (started) protectStorage();
  }, [started]);

  useEffect(() => setMoreOpen(false), [path]);
  useAppUpdate(path);

  const focusMode = path.startsWith("/session");

  if (!ready || !meta) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" aria-label="Chargement" />
      </div>
    );
  }

  const tabs = NAV.filter((n) => n.tab);
  const more = NAV.filter((n) => !n.tab);
  const moreActive = more.some((n) => isActive(path, n.href));

  return (
    <ToastProvider>
      <ReminderEngine />
      {!meta.disclaimerAcceptedAt && <Onboarding />}
      {focusMode ? (
        <main className="mx-auto min-h-dvh max-w-[560px] edge-x pt-[calc(var(--top-strip)+10px)] pb-[calc(var(--safe-bottom)+12px)]">{children}</main>
      ) : (
        <>
          <main className="mx-auto max-w-[560px] edge-x pt-[calc(var(--top-strip)+14px)] pb-[calc(var(--tabbar-h)+var(--tabbar-bottom)+32px)]">
            <header className="mb-4 flex items-center justify-between gap-3">
              <Brand />
              <div className="flex items-center gap-2">
                {!online && (
                  <span className="flex h-9 items-center gap-1.5 rounded-full border border-border bg-surface px-3 text-xs font-semibold text-muted shadow-[var(--shadow)]">
                    <WifiOff size={14} /> {t("Offline", "Hors ligne")}
                  </span>
                )}
                <PhaseBadge />
                <Link href="/settings/" aria-label={t("Settings", "Réglages")} className="grid h-9 w-9 place-items-center rounded-full border border-border bg-surface shadow-[var(--shadow)]">
                  <Settings size={17} />
                </Link>
              </div>
            </header>
            <div className="mb-4 empty:hidden">
              <SampleBanner />
            </div>
            <div className="animate-in" key={path}>
              {children}
            </div>
            <p className="mt-10 text-center text-xs text-muted">
              {t("Your data stays on this device. Not a medical device.", "Vos données restent sur cet appareil. Ce n'est pas un dispositif médical.")}
            </p>
          </main>

          {/* Floating pill tab bar, as in Elo Fitness */}
          <nav
            aria-label={t("Main navigation", "Navigation principale")}
            className="no-print fixed bottom-[var(--tabbar-bottom)] left-1/2 z-40 grid h-[var(--tabbar-h)] w-[min(524px,calc(100%-36px))] -translate-x-1/2 grid-cols-5 gap-1 rounded-full border border-border bg-[var(--bar-bg)] p-1.5 shadow-[var(--bar-shadow)] backdrop-blur-[16px]"
          >
            {tabs.map((n) => {
              const active = isActive(path, n.href);
              return (
                <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined} className={cn("flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-[0.7rem] font-semibold transition-colors", active ? "bg-text text-on-text" : "text-muted")}>
                  <n.icon size={21} strokeWidth={2} />
                  <span className="max-w-full truncate px-1">{lang === "fr" ? n.sfr : n.sen}</span>
                </Link>
              );
            })}
            <button onClick={() => setMoreOpen(true)} aria-expanded={moreOpen} className={cn("flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-full text-[0.7rem] font-semibold transition-colors", moreActive ? "bg-text text-on-text" : "text-muted")}>
              <Menu size={21} />
              {t("More", "Plus")}
            </button>
          </nav>

          {moreOpen && (
            <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={t("More", "Plus")}>
              <div className="sheet-dim absolute inset-0 backdrop-blur-[3px]" onClick={() => setMoreOpen(false)} />
              <div className="animate-in absolute inset-x-0 bottom-0 mx-auto max-h-[calc(100dvh-var(--top-strip)-8px)] max-w-[560px] overflow-y-auto rounded-t-[28px] border border-border bg-bg p-[18px] pb-[calc(18px+var(--safe-bottom))] shadow-[var(--shadow-lg)]">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-[1.2rem] font-bold tracking-[-0.03em]">{t("More", "Plus")}</span>
                  <Button variant="outline" size="icon" onClick={() => setMoreOpen(false)} aria-label={t("Close", "Fermer")}>
                    <X size={20} />
                  </Button>
                </div>
                <ul className="grid gap-2.5">
                  {more.map((n) => (
                    <li key={n.href}>
                      <Link href={n.href} className={cn("press flex h-[60px] items-center gap-3 rounded-[var(--radius)] border px-4 font-bold shadow-[var(--shadow)]", isActive(path, n.href) ? "border-accent bg-accent-soft text-accent-strong" : "border-border bg-surface")}>
                        <span className="grid h-9 w-9 place-items-center rounded-full bg-surface-2 text-accent">
                          <n.icon size={19} />
                        </span>
                        {lang === "fr" ? n.fr : n.en}
                        <span className="ml-auto text-muted" aria-hidden>
                          →
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </>
      )}
    </ToastProvider>
  );
}

/** Elo-style pill in the brand row: the current recovery phase (like "Semaine 1"). */
function PhaseBadge() {
  const { t } = usePrefs();
  const [phase] = useKV("phase");
  return <span className="flex h-9 items-center rounded-full border border-border bg-surface px-3.5 text-[0.85rem] font-semibold whitespace-nowrap shadow-[var(--shadow)]">{t("Phase", "Phase")} {phase.current}</span>;
}
