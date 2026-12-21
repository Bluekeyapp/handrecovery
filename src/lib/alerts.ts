// Symptom alerts. These rules describe CHANGES in what the user recorded. They never
// diagnose a cause and never suggest increasing exercise intensity.

import type { Alert, L, SymptomLog } from "./types";
import { addDays } from "./dates";

const l = (en: string, fr: string): L => ({ en, fr });

const REDUCE = l(
  "Consider reducing today's workload: fewer repetitions, a smaller and gentler range, more rest between movements. Do not push through pain. If symptoms do not settle, contact your physiotherapist or doctor.",
  "Envisagez d'alléger la charge du jour : moins de répétitions, une amplitude plus petite et plus douce, plus de repos entre les mouvements. Ne forcez pas malgré la douleur. Si les symptômes ne se calment pas, contactez votre kinésithérapeute ou votre médecin.",
);
const SEEK = l(
  "Sudden severe pain, rapid swelling, new numbness or weakness, or significant changes in hand colour or temperature should prompt a medical assessment. Contact your surgeon or doctor promptly; in an emergency, call emergency services.",
  "Une douleur intense soudaine, un gonflement rapide, un nouvel engourdissement ou une faiblesse, ou un changement important de couleur ou de température de la main doivent amener à consulter. Contactez rapidement votre chirurgien ou médecin ; en cas d'urgence, appelez les secours.",
);

export const FLARE_ADVICE = REDUCE;
export const SEEK_ADVICE = SEEK;

const avg = (xs: (number | null | undefined)[]): number | null => {
  const v = xs.filter((x): x is number => typeof x === "number");
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/**
 * Evaluate alerts against the most recent log (within the last 3 days of `today`).
 * `logs` may be in any order.
 */
export function evaluateAlerts(logs: SymptomLog[], today: string): Alert[] {
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const latest = sorted[sorted.length - 1];
  if (!latest || latest.date < addDays(today, -3)) return [];
  const prior = sorted.filter((s) => s.date < latest.date && s.date >= addDays(latest.date, -14));
  const prior7 = prior.filter((s) => s.date >= addDays(latest.date, -7));
  const alerts: Alert[] = [];
  const push = (id: string, level: Alert["level"], title: L, body: L) => alerts.push({ id, level, title, body, date: latest.date });

  // --- Urgent: new neurological symptoms
  const newNumb = latest.numbness && !prior7.some((s) => s.numbness);
  const newWeak = latest.weakness && !prior7.some((s) => s.weakness);
  if (newNumb || newWeak) {
    push("neuro", "urgent", l("New numbness or weakness recorded", "Nouvel engourdissement ou faiblesse enregistré"), SEEK);
  }
  // --- Urgent: new colour / temperature change
  const newColour = latest.colourChange && !prior7.some((s) => s.colourChange);
  const newTemp = latest.temperatureChange && !prior7.some((s) => s.temperatureChange);
  if (newColour || newTemp) {
    push("colour-temp", "urgent", l("New colour or temperature change recorded", "Nouveau changement de couleur ou de température enregistré"), SEEK);
  }
  // --- Urgent: severe pain or severe swelling
  const maxPain = Math.max(latest.painBefore ?? 0, latest.painAfter ?? 0, latest.painMorning ?? 0);
  const prevSwell = avg(prior7.map((s) => s.swelling));
  if (maxPain >= 9) {
    push("severe-pain", "urgent", l("Severe pain recorded", "Douleur intense enregistrée"), SEEK);
  }
  if (latest.swelling === 3 && (prevSwell === null || prevSwell < 2)) {
    push("rapid-swelling", "urgent", l("Marked increase in swelling", "Nette augmentation du gonflement"), SEEK);
  }

  // --- Caution: pain flare after exercise
  if (latest.painAfter != null && latest.painBefore != null && latest.painAfter - latest.painBefore >= 3) {
    push(
      "pain-jump",
      "caution",
      l(
        `Pain rose by ${latest.painAfter - latest.painBefore} points during exercise`,
        `La douleur a augmenté de ${latest.painAfter - latest.painBefore} points pendant l'exercice`,
      ),
      REDUCE,
    );
  }
  // --- Caution: pain remains elevated after exercise (3 of the last 5 logs ≥ 6)
  const last5 = sorted.slice(-5);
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
  const last3 = sorted.slice(-3);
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
