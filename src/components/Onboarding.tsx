"use client";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { LogoMark } from "./Logo";
import { usePrefs } from "@/lib/prefs";
import { getKV, localiseDefaults, setKV } from "@/lib/db";
import { loadSampleData } from "@/lib/sample";
import { todayISO } from "@/lib/dates";
import { Button, Segmented } from "./ui";

export function Onboarding() {
  const { t, lang, setLang } = usePrefs();
  const [ack, setAck] = useState(false);
  const [mode, setMode] = useState<"empty" | "sample">("empty");
  const [busy, setBusy] = useState(false);

  const finish = async () => {
    setBusy(true);
    await localiseDefaults(lang);
    if (mode === "sample") await loadSampleData(todayISO(), undefined, lang);
    const meta = await getKV("meta");
    await setKV("meta", { ...meta, sampleLoaded: mode === "sample" || meta.sampleLoaded, disclaimerAcceptedAt: new Date().toISOString() });
  };

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-bg" role="dialog" aria-modal="true" aria-labelledby="ob-title">
      <div className="island-strip" aria-hidden="true" />
      <div className="animate-rise mx-auto max-w-[560px] edge-x pt-[calc(var(--top-strip)+16px)] pb-[calc(var(--safe-bottom)+28px)]">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-[1.3rem] font-bold tracking-[-0.03em]">
            <LogoMark className="h-8 w-8" />
            <span>
              Hand<span className="text-accent">Recovery</span>
            </span>
          </div>
          <Segmented size="sm" value={lang} onChange={setLang} options={[{ value: "en", label: "EN" }, { value: "fr", label: "FR" }]} ariaLabel="Language" />
        </div>
        <h2 id="ob-title" className="mt-8 text-[2.3rem] leading-[1.02] font-bold">
          {t("Your hand", "Votre compagnon de")} <span className="serif">{t("rehab companion", "rééducation")}</span>
        </h2>
        <p className="mt-3 text-muted">
          {t(
            "Follow your exercise routine, record how your left hand responds, track mobility and prepare reports for your medical team.",
            "Suivez votre routine d'exercices, notez la réaction de votre main gauche, suivez la mobilité et préparez des rapports pour votre équipe médicale.",
          )}
        </p>

        <div className="card mt-6 space-y-2.5 p-4 text-sm leading-relaxed">
          <p className="flex items-center gap-2 font-bold"><ShieldCheck size={18} className="text-accent" /> {t("Important", "Important")}</p>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>{t("This app does not diagnose or treat, and never replaces your surgeon, doctor, physiotherapist or occupational therapist.", "Cette application ne pose pas de diagnostic, ne traite pas et ne remplace jamais votre chirurgien, médecin, kinésithérapeute ou ergothérapeute.")}</li>
            <li>{t("All dumbbell and strength exercises are locked until you record explicit clearance.", "Tous les exercices de renforcement et d'haltères sont verrouillés jusqu'à ce que vous enregistriez une autorisation explicite.")}</li>
            <li>{t("Recovery varies from person to person. The app tracks measurable changes; it does not promise complete recovery.", "La récupération varie d'une personne à l'autre. L'application suit des changements mesurables ; elle ne promet pas une récupération complète.")}</li>
            <li>{t("Everything is stored only on this device. No account, no cloud, nothing is sent anywhere.", "Tout est stocké uniquement sur cet appareil. Pas de compte, pas de cloud, rien n'est envoyé.")}</li>
          </ul>
        </div>

        <fieldset className="mt-5">
          <legend className="mb-3 text-[1.2rem] font-bold">{t("How would you like to start?", "Comment souhaitez-vous commencer ?")}</legend>
          <div className="grid grid-cols-1 gap-2.5">
            {(
              [
                ["empty", t("Start with my own data", "Commencer avec mes données"), t("Empty logs, ready for your real entries.", "Journaux vides, prêts pour vos vraies saisies.")],
                ["sample", t("Explore with sample data", "Explorer avec des exemples"), t("5 weeks of illustrative data, clearly marked “Sample”. Remove it any time.", "5 semaines de données illustratives, marquées « Exemple ». Supprimables à tout moment.")],
              ] as const
            ).map(([v, title, desc]) => (
              <button key={v} type="button" onClick={() => setMode(v)} aria-pressed={mode === v} className={`card press p-4 text-left ${mode === v ? "!border-accent bg-accent-soft" : ""}`}>
                <div className="font-bold">{title}</div>
                <div className="mt-0.5 text-xs text-muted">{desc}</div>
              </button>
            ))}
          </div>
        </fieldset>

        <label className="mt-5 flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} className="mt-0.5 h-5 w-5 accent-[var(--accent)]" />
          <span>{t("I understand that HandRecovery is a tracking tool and that my clinicians' instructions always take priority.", "Je comprends que HandRecovery est un outil de suivi et que les consignes de mes soignants sont toujours prioritaires.")}</span>
        </label>

        <Button className="mt-5 w-full" size="lg" variant="accent" disabled={!ack || busy} onClick={finish}>
          {t("Get started", "Commencer")}
        </Button>
      </div>
    </div>
  );
}
