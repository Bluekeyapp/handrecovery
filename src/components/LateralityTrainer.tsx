"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { usePrefs } from "@/lib/prefs";
import { getDB } from "@/lib/db";
import { todayISO, shortDate } from "@/lib/dates";
import { LateralityHand } from "./HandIllustration";
import { Button, Modal } from "./ui";

const TOTAL = 20;
interface Trial {
  right: boolean;
  palm: boolean;
  rotation: number;
}
function makeTrials(): Trial[] {
  const rots = [0, 30, 60, 90, 135, 180, 225, 270, 315, -30, -60];
  // Equal numbers of left/right and back/palm views, in random order.
  const kinds = Array.from({ length: TOTAL }, (_, k) => ({ right: k % 2 === 0, palm: k % 4 < 2 }));
  for (let a = kinds.length - 1; a > 0; a--) {
    const b = Math.floor(Math.random() * (a + 1));
    [kinds[a], kinds[b]] = [kinds[b], kinds[a]];
  }
  return kinds.map((k) => ({ ...k, rotation: rots[Math.floor(Math.random() * rots.length)] }));
}

export function LateralityTrainer({ onClose }: { onClose: () => void }) {
  const { t, lang } = usePrefs();
  const trials = useMemo(makeTrials, []);
  const [i, setI] = useState(-1);
  const [results, setResults] = useState<{ ok: boolean; ms: number }[]>([]);
  const [flash, setFlash] = useState<null | boolean>(null);
  const shownAt = useRef(0);
  const history = useLiveQuery(() => getDB().laterality.orderBy("date").reverse().limit(5).toArray(), []);

  useEffect(() => {
    shownAt.current = performance.now();
  }, [i]);

  const answer = (right: boolean) => {
    if (flash !== null) return; // still showing the result of this hand
    const tr = trials[i];
    const ok = tr.right === right;
    const next = [...results, { ok, ms: performance.now() - shownAt.current }];
    setResults(next);
    setFlash(ok);
    // Show the result on the hand that was answered, then move on.
    setTimeout(() => {
      setFlash(null);
      setI(i + 1);
    }, 600);
    if (i + 1 >= TOTAL) {
      const correct = next.filter((r) => r.ok).length;
      const avgMs = Math.round(next.reduce((a, b) => a + b.ms, 0) / next.length);
      getDB().laterality.add({ date: todayISO(), total: TOTAL, correct, avgMs });
    }
  };

  const done = i >= TOTAL;
  const correct = results.filter((r) => r.ok).length;
  const avg = results.length ? Math.round(results.reduce((a, b) => a + b.ms, 0) / results.length) : 0;

  return (
    <Modal open onClose={onClose} title={t("Left/right hand recognition", "Reconnaissance gauche/droite")}>
      {i < 0 && (
        <div className="space-y-3 text-sm">
          <p>{t("A hand will appear in different positions. Tap whether it is a LEFT or RIGHT hand as quickly and accurately as you can. Try not to move your own hands.", "Une main apparaîtra dans différentes positions. Touchez GAUCHE ou DROITE aussi vite et justement que possible. Essayez de ne pas bouger vos mains.")}</p>
          <p className="text-muted">{t("Stop if this becomes distressing or increases pain. Use only if agreed with your therapist.", "Arrêtez si cela devient éprouvant ou augmente la douleur. À utiliser seulement si convenu avec votre thérapeute.")}</p>
          {!!history?.length && (
            <div className="rounded-[var(--radius-sm)] bg-surface-2 p-3">
              <div className="mb-1 text-xs font-medium text-muted">{t("Recent results", "Résultats récents")}</div>
              {history.map((h) => (
                <div key={h.id} className="tabular flex justify-between text-xs">
                  <span>{shortDate(h.date, lang)}</span>
                  <span>
                    {h.correct}/{h.total} · {(h.avgMs / 1000).toFixed(1)} s
                  </span>
                </div>
              ))}
            </div>
          )}
          <Button className="w-full" size="lg" onClick={() => setI(0)}>
            {t("Start (20 images)", "Commencer (20 images)")}
          </Button>
        </div>
      )}
      {i >= 0 && !done && (
        <div>
          <div className="tabular mb-2 text-center text-sm text-muted">
            {i + 1} / {TOTAL}
          </div>
          <div className={`mx-auto h-64 w-64 rounded-[var(--radius)] bg-surface-2 p-2 transition-colors ${flash === true ? "ring-4 ring-ok/50" : flash === false ? "ring-4 ring-danger/50" : ""}`}>
            <LateralityHand {...trials[i]} />
          </div>
          <div aria-live="polite" className={`mt-2 h-6 text-center text-sm font-bold ${flash ? "text-ok" : "text-danger"}`}>
            {flash === null ? "" : `${flash ? t("Correct", "Correct") : t("Not quite", "Raté")} : ${trials[i].right ? t("right hand", "main droite") : t("left hand", "main gauche")}`}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Button size="lg" variant="outline" onClick={() => answer(false)}>
              {t("Left", "Gauche")}
            </Button>
            <Button size="lg" variant="outline" onClick={() => answer(true)}>
              {t("Right", "Droite")}
            </Button>
          </div>
        </div>
      )}
      {done && (
        <div className="space-y-3 text-center">
          <div className="tabular text-4xl font-semibold">
            {correct}/{TOTAL}
          </div>
          <div className="text-sm text-muted">
            {t("Average response time", "Temps de réponse moyen")}: {(avg / 1000).toFixed(2)} s
          </div>
          <p className="text-xs text-muted">{t("Saved. Results are for tracking only and are not a clinical test.", "Enregistré. Les résultats servent au suivi et ne constituent pas un test clinique.")}</p>
          <Button className="w-full" onClick={onClose}>
            {t("Done", "Terminé")}
          </Button>
        </div>
      )}
    </Modal>
  );
}
