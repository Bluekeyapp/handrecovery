// Symptom alerts. These rules describe CHANGES in what the user recorded. They never
// diagnose a cause and never suggest increasing exercise intensity.

import type { Alert, L, SessionLog, SymptomLog } from "./types";
import { addDays } from "./dates";

const l = (en: string, fr: string): L => ({ en, fr });

const REDUCE = l(
  "Consider reducing today's workload: fewer repetitions, a smaller and gentler range, more rest between movements. Do not push through pain, but avoid keeping the hand completely still for long: gentle, comfortable movement is usually still encouraged with CRPS. If symptoms do not settle, contact your physiotherapist or doctor.",
  "Envisagez d'alléger la charge du jour : moins de répétitions, une amplitude plus petite et plus douce, plus de repos entre les mouvements. Ne forcez pas malgré la douleur, mais évitez aussi d'immobiliser complètement la main longtemps : avec un SDRC, un mouvement doux et confortable reste généralement encouragé. Si les symptômes ne se calment pas, contactez votre kinésithérapeute ou votre médecin.",
);
const SEEK = l(
  "Sudden severe pain, rapid swelling, new numbness or weakness, or significant changes in hand colour or temperature should prompt a medical assessment. Contact your surgeon or doctor promptly; in an emergency, call emergency services.",
  "Une douleur intense soudaine, un gonflement rapide, un nouvel engourdissement ou une faiblesse, ou un changement important de couleur ou de température de la main doivent amener à consulter. Contactez rapidement votre chirurgien ou médecin ; en cas d'urgence, appelez les secours.",
);

const TENDON = l(
  "Pause finger and thumb exercises and contact your surgeon promptly. With a wrist plate, a tendon can become irritated or tear, even months or years after surgery. New pain or crackling when the thumb or a finger moves can come before a tear; suddenly being unable to bend or straighten the tip can mean one has happened.",
  "Suspendez les exercices des doigts et du pouce et contactez rapidement votre chirurgien. Avec une plaque au poignet, un tendon peut s'irriter ou se rompre, même des mois ou des années après l'opération. Une nouvelle douleur ou des craquements quand le pouce ou un doigt bouge peuvent précéder une rupture ; ne plus pouvoir soudainement plier ou tendre le bout peut indiquer qu'elle a eu lieu.",
);
const INFECTION = l(
  "Fever, spreading redness or heat, or a scar that leaks or reopens can be signs of infection, which needs same-day medical advice when there is a metal plate. Pause exercises and contact your surgeon or doctor today; call emergency services if you feel very unwell.",
  "De la fièvre, une rougeur ou une chaleur qui s'étend, ou une cicatrice qui coule ou se rouvre peuvent être des signes d'infection, qui nécessitent un avis médical le jour même en présence d'une plaque. Suspendez les exercices et contactez votre chirurgien ou médecin aujourd'hui ; appelez les secours si vous vous sentez très mal.",
);

export const TENDON_ADVICE = TENDON;
export const INFECTION_ADVICE = INFECTION;
export const FLARE_ADVICE = REDUCE;
export const SEEK_ADVICE = SEEK;

const avg = (xs: (number | null | undefined)[]): number | null => {
  const v = xs.filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Biggest rise in pain within one session. The daily entry is used only when no session explains it. */
function painRise(day: SymptomLog, sessions: SessionLog[]): number {
  const rises = sessions.flatMap((s) => (s.painBefore != null && s.painAfter != null ? [s.painAfter - s.painBefore] : []));
  const afters = sessions.flatMap((s) => (s.painAfter != null ? [s.painAfter] : []));
  // A daily value above every session was typed in by hand: it must still count.
  const byHand = !afters.length || (day.painAfter ?? 0) > Math.max(...afters);
  if (byHand && day.painBefore != null && day.painAfter != null) rises.push(day.painAfter - day.painBefore);
  return Math.max(0, ...rises);
}

/**
 * Evaluate alerts against the most recent log (within the last 3 days of `today`; tendon and infection signs have no limit).
 * `logs` may be in any order. `sessions` give each session's own pain before and after:
 * the daily entry merges the whole day, so it cannot tell which session raised the pain.
 */
export function evaluateAlerts(logs: SymptomLog[], today: string, sessions: SessionLog[] = []): Alert[] {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  if (!latest) return [];
  // --- Urgent: possible tendon problem or infection around the plate.
  // These never expire: they stay until the person says they have spoken to a clinician.
  const open: Alert[] = [];
  const tendonDay = sorted.findLast((s) => s.tendonSigns && !s.tendonHandledOn)?.date;
  if (tendonDay) open.push({ id: "tendon", level: "urgent", title: l("Possible tendon warning sign recorded", "Signe d'alerte possible d'un tendon enregistré"), body: TENDON, date: tendonDay });
  const infectionDay = sorted.findLast((s) => s.infectionSigns && !s.infectionHandledOn)?.date;
  if (infectionDay) open.push({ id: "infection", level: "urgent", title: l("Possible sign of infection recorded", "Signe possible d'infection enregistré"), body: INFECTION, date: infectionDay });
  if (latest.date < addDays(today, -3)) return open;
  const prior = sorted.filter((s) => s.date < latest.date && s.date >= addDays(latest.date, -14));
  const prior7 = prior.filter((s) => s.date >= addDays(latest.date, -7));
  const alerts: Alert[] = [...open];
  const push = (id: string, level: Alert["level"], title: L, body: L, date = latest.date) => alerts.push({ id, level, title, body, date });

  // Warning signs stay visible for 3 days: saving a session creates a new, blank daily entry,
  // which must not silence a sign recorded the day before.
  const recent = sorted.filter((s) => s.date >= addDays(latest.date, -2));
  /** Most recent of the last 3 days on which something was recorded. */
  const dayOf = (test: (s: SymptomLog) => boolean) => [...recent].reverse().find(test)?.date;

  const baseline = prior7.filter((s) => s.date < addDays(latest.date, -2));
  // --- Urgent: new neurological symptoms
  const newNumb = recent.some((s) => s.numbness) && !baseline.some((s) => s.numbness);
  const newWeak = recent.some((s) => s.weakness) && !baseline.some((s) => s.weakness);
  if (newNumb || newWeak) {
    push("neuro", "urgent", l("New numbness or weakness recorded", "Nouvel engourdissement ou faiblesse enregistré"), SEEK, dayOf((s) => (newNumb && s.numbness) || (newWeak && s.weakness)));
  }
  // --- Urgent: new colour / temperature change
  const newColour = recent.some((s) => s.colourChange) && !baseline.some((s) => s.colourChange);
  const newTemp = recent.some((s) => s.temperatureChange) && !baseline.some((s) => s.temperatureChange);
  if (newColour || newTemp) {
    push("colour-temp", "urgent", l("New colour or temperature change recorded", "Nouveau changement de couleur ou de température enregistré"), SEEK, dayOf((s) => (newColour && s.colourChange) || (newTemp && s.temperatureChange)));
  }
  // --- Urgent: severe pain or severe swelling
  const highestPain = (s: SymptomLog) =>
    Math.max(s.painBefore ?? 0, s.painAfter ?? 0, s.painMorning ?? 0, ...sessions.filter((x) => x.date === s.date).flatMap((x) => [x.painBefore ?? 0, x.painAfter ?? 0]));
  const maxPain = highestPain(latest);
  const prevSwell = avg(prior7.map((s) => s.swelling));
  const severeDay = dayOf((s) => highestPain(s) >= 9);
  if (severeDay) {
    push("severe-pain", "urgent", l("Severe pain recorded", "Douleur intense enregistrée"), SEEK, severeDay);
  }
  // Each day is compared with the week before it.
  const swollenDay = dayOf((s) => {
    if (s.swelling !== 3) return false;
    const usual = avg(sorted.filter((x) => x.date < s.date && x.date >= addDays(s.date, -7)).map((x) => x.swelling));
    return usual === null || usual <= 2;
  });
  if (swollenDay) {
    push("rapid-swelling", "urgent", l("Marked increase in swelling", "Nette augmentation du gonflement"), SEEK, swollenDay);
  }

  // --- Caution: pain well above this person's own recent level
  const usualPain = avg(prior7.map((s) => avg([s.painBefore, s.painAfter, s.painMorning])));
  if (maxPain >= 7 && maxPain < 9 && usualPain != null && maxPain - usualPain >= 3) {
    push("pain-above-usual", "caution", l("Pain is well above your recent level", "La douleur est nettement au-dessus de votre niveau récent"), REDUCE);
  }

  // --- Caution: pain flare after exercise
  // Taken from the last day with pain noted after exercise: a morning entry must not clear it, only a calmer session does.
  const exercised = [...recent].reverse().find((s) => s.painAfter != null || sessions.some((x) => x.date === s.date && x.painAfter != null));
  const jump = exercised ? painRise(exercised, sessions.filter((s) => s.date === exercised.date)) : 0;
  if (jump >= 3) {
    push(
      "pain-jump",
      "caution",
      l(
        `Pain rose by ${jump} points during exercise`,
        `La douleur a augmenté de ${jump} points pendant l'exercice`,
      ),
      REDUCE,
      exercised!.date,
    );
  }
  // --- Caution: pain remains elevated after exercise (3 of the last 5 logs ≥ 6)
  const last5 = sorted.filter((s) => s.date > addDays(latest.date, -14)).slice(-5);
  const elevated = last5.filter((s) => (s.painAfter ?? 0) >= 6).length;
  if (elevated >= 3) {
    push("pain-elevated", "caution", l("Pain remains elevated after exercise", "La douleur reste élevée après l'exercice"), REDUCE);
  }
  // --- Caution: next-morning pain higher than the pre-exercise pain the day before
  const yesterday = sorted.find((s) => s.date === addDays(latest.date, -1));
  if (latest.painMorning != null && yesterday?.painBefore != null && latest.painMorning - yesterday.painBefore >= 2) {
    push("morning-pain", "caution", l("Pain is higher the following morning", "La douleur est plus forte le lendemain matin"), REDUCE);
  }
  // --- Caution: swelling increased
  if (latest.swelling != null && prevSwell != null && latest.swelling - prevSwell >= 1 && latest.swelling < 3) {
    push("swelling-up", "caution", l("Swelling has increased", "Le gonflement a augmenté"), REDUCE);
  }
  // --- Caution: stiffness worse (last 3 logs vs the previous week)
  const last3 = sorted.filter((s) => s.date > addDays(latest.date, -7)).slice(-3);
  const before3 = sorted.filter((s) => s.date < last3[0].date && s.date >= addDays(last3[0].date, -7));
  const stiff = (s: SymptomLog) => avg([s.fingerStiffness, s.wristStiffness]);
  const recentStiff = avg(last3.map(stiff));
  const baseStiff = avg(before3.map(stiff));
  if (recentStiff != null && baseStiff != null && recentStiff - baseStiff >= 1) {
    push("stiffness-up", "caution", l("Stiffness is getting worse", "La raideur s'aggrave"), REDUCE);
  }
  // --- Caution: poor tolerance twice in the last 3 logs
  if (last3.filter((s) => s.tolerance === "poor").length >= 2) {
    push("tolerance", "caution", l("Exercises have been poorly tolerated", "Les exercices ont été mal tolérés"), REDUCE);
  }

  return alerts;
}

export function hasFlare(alerts: Alert[]): boolean {
  return alerts.some((a) => a.level === "caution" || a.level === "urgent");
}
