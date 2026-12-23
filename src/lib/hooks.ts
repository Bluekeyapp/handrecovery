"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { getDB, getKV, setKV, KV_DEFAULTS, type KVTypes } from "./db";
import type { Measurement, SessionLog, SymptomLog } from "./types";
import { evaluateAlerts } from "./alerts";
import { todayISO } from "./dates";
import { useMemo } from "react";

/** Live singleton value from the key–value store. Returns defaults until loaded. */
export function useKV<K extends keyof KVTypes>(key: K): [KVTypes[K], (v: KVTypes[K]) => Promise<void>, boolean] {
  const v = useLiveQuery(() => getKV(key), [key]);
  return [v ?? KV_DEFAULTS[key], (nv) => setKV(key, nv), v !== undefined];
}

export function useSymptoms(): SymptomLog[] | undefined {
  return useLiveQuery(() => getDB().symptoms.orderBy("date").toArray(), []);
}
export function useMeasurements(): Measurement[] | undefined {
  return useLiveQuery(() => getDB().measurements.orderBy("date").toArray(), []);
}
export function useSessions(): SessionLog[] | undefined {
  return useLiveQuery(() => getDB().sessions.orderBy("date").toArray(), []);
}

export function useAlerts() {
  const symptoms = useSymptoms();
  const sessions = useSessions();
  return useMemo(() => (symptoms && sessions ? evaluateAlerts(symptoms, todayISO(), sessions) : []), [symptoms, sessions]);
}

export function useHasSample(): boolean {
  const meta = useKV("meta")[0];
  return meta.sampleLoaded;
}
