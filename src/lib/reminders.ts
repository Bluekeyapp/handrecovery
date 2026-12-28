// When the sessions are, for the notifications (push.ts) and for the phone's calendar (.ics file).

import type { Reminders, Routine } from "./types";
import { addDays, parseISODate, todayISO } from "./dates";

function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/** Changes the number of sessions. A new one gets a time of its own, and the day stays in order. */
export function resizeSessionTimes(current: string[], n: number): string[] {
  const times = current.slice(0, n);
  for (const x of ["09:00", "18:00", "14:00", "20:30", "11:30", "16:00"]) if (times.length < n && !times.includes(x)) times.push(x);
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

// ---------------------------------------------------------------------------
// Calendar export (.ics)
const DAY = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
const icsEsc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const localDT = (date: string, time: string) => `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;

export function buildICS(r: Reminders, routine: Routine): string {
  const today = todayISO();
  // A repeating event must start on one of its own days, or calendars add a stray one today.
  const firstOn = (weekdays: number[]) => {
    for (let i = 0; i < 7; i++) if (weekdays.includes(parseISODate(addDays(today, i)).getDay())) return addDays(today, i);
    return today;
  };
  const start = firstOn(routine.days);
  const days = routine.days.map((d) => DAY[d]).join(",");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HandRecovery//Rappels//FR", "CALSCALE:GREGORIAN"];
  const ev = (uid: string, start: string, summary: string, desc: string, rrule?: string, durMin = 20) => {
    lines.push("BEGIN:VEVENT", `UID:${uid}@handrecovery.local`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${start}`, `DURATION:PT${durMin}M`, `SUMMARY:${icsEsc(summary)}`, `DESCRIPTION:${icsEsc(desc)}`);
    if (rrule) lines.push(`RRULE:${rrule}`);
    lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${icsEsc(summary)}`, "TRIGGER:PT0M", "END:VALARM", "END:VEVENT");
  };
  const desc = "C'est l'heure de votre séance.";
  if (days) {
    for (const s of sessionReminders(r, routine)) {
      if (s.enabled) ev(`session-${s.slot + 1}`, localDT(start, s.time), `HandRecovery – séance ${s.slot + 1}`, desc, `FREQ=WEEKLY;BYDAY=${days}`);
    }
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
