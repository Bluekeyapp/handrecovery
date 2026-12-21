"use client";
// UI preferences (language, theme) kept in localStorage. Medical data lives in IndexedDB.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { L, Lang } from "./types";

export type Theme = "light" | "dark" | "system";
interface Prefs {
  lang: Lang;
  theme: Theme;
}

interface PrefsCtx extends Prefs {
  setLang: (l: Lang) => void;
  setTheme: (t: Theme) => void;
  /** pick the string for the current language */
  t: (en: string, fr: string) => string;
  tl: (x: L | undefined | null) => string;
}

const Ctx = createContext<PrefsCtx | null>(null);
const KEY = "hr-prefs";

function detectLang(): Lang {
  // French is the default; English is available from the language switch.
  return "fr";
}

function readPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Prefs>;
      return { lang: p.lang === "fr" ? "fr" : p.lang === "en" ? "en" : detectLang(), theme: p.theme ?? "system" };
    }
  } catch {
    /* ignore */
  }
  return { lang: detectLang(), theme: "system" };
}

function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0b1416" : "#f6f8f9");
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>({ lang: "fr", theme: "system" });

  useEffect(() => {
    setPrefs(readPrefs());
  }, []);

  useEffect(() => {
    applyTheme(prefs.theme);
    document.documentElement.lang = prefs.lang;
    if (prefs.theme !== "system") return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const fn = () => applyTheme("system");
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, [prefs]);

  const save = useCallback((p: Prefs) => {
    setPrefs(p);
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo<PrefsCtx>(
    () => ({
      ...prefs,
      setLang: (lang) => save({ ...prefs, lang }),
      setTheme: (theme) => save({ ...prefs, theme }),
      t: (en, fr) => (prefs.lang === "fr" ? fr : en),
      tl: (x) => (x ? x[prefs.lang] : ""),
    }),
    [prefs, save],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs(): PrefsCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePrefs outside PrefsProvider");
  return c;
}
