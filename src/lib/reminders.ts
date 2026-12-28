// Reminders. Browsers cannot reliably schedule notifications for a closed web app, so:
//  1. while the app is open (or installed and running), due reminders are shown as notifications;
//  2. a calendar file (.ics) can be exported so the phone's own calendar raises the reminders.
// Each reminder fires at most once per day/slot, and is skipped when the task is already done.

import { withBase } from "./basePath";
import type { Appointment, Measurement, Reminders, Routine, SessionLog } from "./types";
import { addDays, parseISODate, todayISO } from "./dates";

const FIRED_KEY = "hr-reminders-fired";
const WINDOW_MIN = 45;

export interface DueReminder {
  key: string;
  title: string;
  body: string;
}

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Changes the number of sessions. A new one gets a time of its own, and the day stays in order. */
export function resizeSessionTimes(current: string[], n: number): string[] {
  const times = current.slice(0, n);
  for (const x of ["09:00", "18:00", "14:00", "20:30", "11:30"]) if (times.length < n && !times.includes(x)) times.push(x);
  return times.length > current.length ? times.sort() : times;
}

/** One reminder per scheduled session, always at the time set in the routine. */
export function sessionReminders(r: Reminders, routine: Routine): { slot: number; time: string; enabled: boolean }[] {
  return routine.sessionTimes.slice(0, routine.sessionsPerDay).flatMap((time, slot) => {
    if (!/^\d{2}:\d{2}$/.test(time)) return [];
    // Before reminders followed the routine, morning and evening were on unless the person turned them off.
    const old = minutesOf(time) < 12 * 60 ? r.morning : minutesOf(time) >= 17 * 60 ? r.evening : undefined;
    return [{ slot, time, enabled: r.sessions?.[slot] ?? old?.enabled ?? true }];
  });
}

export function computeDueReminders(
  now: Date,
  r: Reminders,
  routine: Routine,
  sessionsToday: SessionLog[],
  measurements: Measurement[],
  appointments: Appointment[],
  t: (en: string, fr: string) => string,
): DueReminder[] {
  if (!r.enabled) return [];
  const today = todayISO();
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const due: DueReminder[] = [];
  const appts: DueReminder[] = [];
  const inWindow = (time: string) => nowMin >= minutesOf(time) && nowMin - minutesOf(time) <= WINDOW_MIN;
  const routineDay = routine.days.includes(now.getDay());

  for (const s of sessionReminders(r, routine)) {
    if (!s.enabled || !routineDay || !inWindow(s.time)) continue;
    // skip if this session is done, or an extra one was started within the last hour or so
    const already = sessionsToday.some((x) => {
      const d = new Date(x.startedAt);
      return x.slot === s.slot || (x.slot < 0 && d.getHours() * 60 + d.getMinutes() >= minutesOf(s.time) - 60);
    });
    if (already) continue;
    due.push({ key: `${today}:session${s.slot}:${s.time}`, title: `${t("Rehab session", "Séance de rééducation")} ${s.slot + 1} · ${s.time}`, body: t("Gentle, within a comfortable range. Skip or reduce if you are in a flare.", "En douceur, dans une amplitude confortable. Allégez ou sautez en cas de poussée.") });
  }

  const wm = r.weeklyMeasurement;
  if (wm.enabled && now.getDay() === wm.weekday && inWindow(wm.time)) {
    const recent = measurements.some((m) => m.date > addDays(today, -6));
    if (!recent) due.push({ key: `${today}:weekly`, title: t("Weekly measurements", "Mesures hebdomadaires"), body: t("Record your finger and wrist mobility.", "Notez la mobilité de vos doigts et de votre poignet.") });
  }

  if (r.assessment.enabled && inWindow(r.assessment.time)) {
    // Counted from the last assessment, not the last measurement: weekly measurements would postpone it for ever.
    if (!r.assessment.since || r.assessment.since <= addDays(today, -r.assessment.everyDays)) {
      due.push({ key: `${today}:assessment`, title: t("Progress assessment", "Bilan de progression"), body: t("Time for a fuller check of your progress — consider reviewing it with your therapist.", "C'est le moment de faire un point complet — pensez à le revoir avec votre thérapeute.") });
    }
  }

  if (r.appointments.enabled) {
    for (const a of appointments) {
      if (!a.date) continue;
      const at = parseISODate(a.date);
      const [h, m] = (a.time || "09:00").split(":").map(Number);
      at.setHours(h || 0, m || 0);
      const hoursUntil = (at.getTime() - now.getTime()) / 3600000;
      if (hoursUntil > 0 && hoursUntil <= r.appointments.hoursBefore) {
        appts.push({ key: `appt:${a.id}:${a.date}`, title: t("Upcoming appointment", "Rendez-vous à venir"), body: `${a.kind || ""} ${a.clinician || ""} — ${a.date} ${a.time || ""}`.trim() });
      }
    }
  }
  // An appointment matters most: only one notification is shown at a time.
  return [...appts, ...due];
}

export function filterUnfired(due: DueReminder[]): DueReminder[] {
  let fired: string[] = [];
  try {
    fired = JSON.parse(localStorage.getItem(FIRED_KEY) || "[]");
  } catch {
    /* ignore */
  }
  return due.filter((d) => !fired.includes(d.key));
}

export function markFired(keys: string[]) {
  try {
    const fired: string[] = JSON.parse(localStorage.getItem(FIRED_KEY) || "[]");
    localStorage.setItem(FIRED_KEY, JSON.stringify([...fired, ...keys].slice(-200)));
  } catch {
    /* ignore */
  }
}

export async function showNotification(title: string, body: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return false;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, icon: withBase("/icons/icon-192.png"), badge: withBase("/icons/icon-192.png"), tag: title });
      return true;
    }
  } catch {
    /* fall back */
  }
  new Notification(title, { body, icon: withBase("/icons/icon-192.png") });
  return true;
}

// ---------------------------------------------------------------------------
// Calendar export (.ics)
const DAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const icsEsc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const localDT = (date: string, time: string) => `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;

export function buildICS(r: Reminders, routine: Routine, appointments: Appointment[], t: (en: string, fr: string) => string): string {
  const today = todayISO();
  // A repeating event must start on one of its own days, or calendars add a stray one today.
  const firstOn = (weekdays: number[]) => {
    for (let i = 0; i < 7; i++) if (weekdays.includes(parseISODate(addDays(today, i)).getDay())) return addDays(today, i);
    return today;
  };
  const start = firstOn(routine.days);
  const days = routine.days.map((d) => DAY[d]).join(",");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HandRecovery//Reminders//EN", "CALSCALE:GREGORIAN"];
  const ev = (uid: string, start: string, summary: string, desc: string, rrule?: string, durMin = 20, trigger = "PT0M") => {
    lines.push("BEGIN:VEVENT", `UID:${uid}@handrecovery.local`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${start}`, `DURATION:PT${durMin}M`, `SUMMARY:${icsEsc(summary)}`, `DESCRIPTION:${icsEsc(desc)}`);
    if (rrule) lines.push(`RRULE:${rrule}`);
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(summary)}`, `TRIGGER:${trigger}`, "END:VALARM", "END:VEVENT");
  };
  const desc = t("Gentle, within a comfortable range. Reduce or skip if in a flare.", "En douceur, dans une amplitude confortable. Allégez ou sautez en cas de poussée.");
  if (days) {
    for (const s of sessionReminders(r, routine)) {
      if (s.enabled) ev(`session-${s.slot + 1}`, localDT(start, s.time), `${t("HandRecovery – session", "HandRecovery – séance")} ${s.slot + 1}`, desc, `FREQ=WEEKLY;BYDAY=${days}`);
    }
  }
  if (r.weeklyMeasurement.enabled) {
    ev("weekly", localDT(firstOn([r.weeklyMeasurement.weekday]), r.weeklyMeasurement.time), t("HandRecovery – weekly measurements", "HandRecovery – mesures hebdomadaires"), t("Record finger and wrist mobility.", "Notez la mobilité des doigts et du poignet."), `FREQ=WEEKLY;BYDAY=${DAY[r.weeklyMeasurement.weekday]}`, 10);
  }
  if (r.assessment.enabled) {
    ev("assessment", localDT(today, r.assessment.time), t("HandRecovery – progress assessment", "HandRecovery – bilan de progression"), "", `FREQ=DAILY;INTERVAL=${r.assessment.everyDays}`, 15);
  }
  for (const a of appointments) {
    if (!a.date || a.date < today) continue;
    ev(`appt-${a.id}`, localDT(a.date, a.time || "09:00"), `${a.kind || t("Appointment", "Rendez-vous")} – ${a.clinician}`.trim(), `${a.location}\n${a.notes}`, undefined, 60, r.appointments.enabled ? `-PT${r.appointments.hoursBefore}H` : "PT0M");
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
