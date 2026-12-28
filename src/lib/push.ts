// Real notifications: a small online service (see supabase/) sends them at session time, even with the app closed.
// It receives only the address of this phone's notifications, the schedule, the time zone and today's finished sessions.
import { getDB, getKV } from "./db";
import { todayISO, toISODate } from "./dates";
import { sessionReminders } from "./reminders";
import { closestSlot, readActive } from "./sessions";
import type { Reminders, Routine, SessionLog } from "./types";

const API = "https://wvaydecfwdnyebafpmub.supabase.co/functions/v1/rappels";
/** Public half of the service's signature. It is meant to be public. */
const SERVER_KEY = "BCFxrCZ0ny3C_Pu9nJfszKupmWbxWGoh3RxqpA_bUh_kWnp5gd32rzMSC-6P7D1YiFrGVjEf5L16UH-xzuAkaZ0";
const SENT_KEY = "hr-push";

export type PushState = "unsupported" | "blocked" | "ask" | "ready";
export function pushState(): PushState {
  if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("PushManager" in window) || typeof Notification === "undefined") return "unsupported";
  return Notification.permission === "granted" ? "ready" : Notification.permission === "denied" ? "blocked" : "ask";
}

export interface Schedule {
  times: string[];
  enabled: boolean[];
  days: number[];
  tz: string;
  doneDate: string;
  doneSlots: number[];
}

/** What the service must know today. `activeStart`: start of a session under way, which needs no reminder either. */
export function buildSchedule(r: Reminders, routine: Routine, sessions: SessionLog[], now: Date, activeStart: Date | null, tz: string): Schedule {
  const slots = sessionReminders(r, routine);
  const today = toISODate(now);
  const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const done = new Set<number>();
  for (const s of sessions) {
    if (s.date !== today) continue;
    if (s.slot >= 0) done.add(s.slot);
    else {
      // An extra session also stands for the ones planned before it, or within the hour after its start.
      const d = new Date(s.startedAt);
      for (const x of slots) if (minutes(x.time) - 60 <= d.getHours() * 60 + d.getMinutes()) done.add(x.slot);
    }
  }
  if (activeStart && toISODate(activeStart) === today) {
    const slot = closestSlot(slots.map((x) => x.time), [...done], activeStart);
    if (slot >= 0) done.add(slot);
  }
  return { times: slots.map((x) => x.time), enabled: slots.map((x) => x.enabled), days: routine.days, tz, doneDate: today, doneSlots: [...done].filter((n) => n < slots.length).sort() };
}

const bytes = (b64: string) => Uint8Array.from(atob(b64.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

async function call(action: "save" | "remove" | "test", subscription: PushSubscription, more: object = {}) {
  const res = await fetch(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, subscription: subscription.toJSON(), ...more }) });
  if (!res.ok) throw new Error(`${action} ${res.status}`);
}

async function subscription(create: boolean): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  return sub ?? (create ? reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(SERVER_KEY) }) : null);
}

/** Tells the service about any change. Does nothing when it already knows. Throws when it cannot be reached. */
export async function syncPush(force = false): Promise<void> {
  if (pushState() !== "ready") return;
  const [r, routine] = await Promise.all([getKV("reminders"), getKV("routine")]);
  if (!r.enabled) return;
  const sub = (await subscription(true))!;
  const active = readActive();
  const sessions = await getDB().sessions.where("date").equals(todayISO()).toArray();
  const schedule = buildSchedule(r, routine, sessions, new Date(), active ? new Date(active.startedAt) : null, Intl.DateTimeFormat().resolvedOptions().timeZone);
  const sent = JSON.stringify([sub.endpoint, schedule]);
  if (!force && localStorage.getItem(SENT_KEY) === sent) return;
  await call("save", sub, schedule);
  localStorage.setItem(SENT_KEY, sent);
}

/** Must run inside a tap: the iPhone shows its permission question only then. */
export async function askPermission(): Promise<PushState> {
  if (pushState() === "ask") await Notification.requestPermission();
  return pushState();
}

/** Stops the notifications and erases this phone from the service. */
export async function stopPush(): Promise<void> {
  if (pushState() === "unsupported") return;
  const sub = await subscription(false);
  localStorage.removeItem(SENT_KEY);
  if (!sub) return;
  try {
    await call("remove", sub);
  } finally {
    await sub.unsubscribe(); // from then on the address is dead, and the service drops it at its next attempt
  }
}

/** Asks the service for a notification in 10 seconds. */
export async function testPush(): Promise<void> {
  await syncPush(true);
  await call("test", (await subscription(true))!);
}
