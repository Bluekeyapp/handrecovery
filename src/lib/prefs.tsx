"use client";
// Theme, kept in localStorage. Everything else lives in IndexedDB.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getKV } from "./db";
import { forHand } from "./side";
import type { Side } from "./types";

export type Theme = "light" | "dark" | "system";
interface Prefs {
  theme: Theme;
}

interface PrefsCtx extends Prefs {
  setTheme: (t: Theme) => void;
  /** Exercise text with left and right following the hand being rehabilitated. */
  tl: (x: string | undefined | null) => string;
  hand: Side;
}

const Ctx = createContext<PrefsCtx | null>(null);
const KEY = "hr-prefs";

function readPrefs(): Prefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Prefs>;
      return { theme: p.theme ?? "system" };
    }
  } catch {
    /* ignore */
  }
  return { theme: "system" };
}

function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  // Browser bar colour (older iOS, Android). Same values as --bg in globals.css.
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", dark ? "#0E1310" : "#F7FAF8"));
}

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<Prefs>({ theme: "system" });

  // Until the saved choice is read, the script in layout.tsx has already set the right theme: leave it alone.
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setPrefs(readPrefs());
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    applyTheme(prefs.theme);
    // The phone can switch light/dark while the app is asleep in the background, so check again on return.
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const fn = () => applyTheme(prefs.theme);
    mq.addEventListener("change", fn);
    document.addEventListener("visibilitychange", fn);
    window.addEventListener("pageshow", fn);
    return () => {
      mq.removeEventListener("change", fn);
      document.removeEventListener("visibilitychange", fn);
      window.removeEventListener("pageshow", fn);
    };
  }, [prefs, loaded]);

  const save = useCallback((p: Prefs) => {
    setPrefs(p);
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      /* ignore */
    }
  }, []);

  const hand = useLiveQuery(async () => (await getKV("profile")).hand, []) ?? "left";

  const value = useMemo<PrefsCtx>(
    () => ({
      ...prefs,
      setTheme: (theme) => save({ theme }),
      tl: (x) => (x ? forHand(x, hand) : ""),
      hand,
    }),
    [prefs, save, hand],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePrefs(): PrefsCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("usePrefs outside PrefsProvider");
  return c;
}
