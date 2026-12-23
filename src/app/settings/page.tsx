"use client";
import { withBase } from "@/lib/basePath";
import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Bell, CalendarPlus, Database, Download, Languages, Lock, Shield, Trash2, Upload, User } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import { clearSampleData, deleteAllData, getDB } from "@/lib/db";
import { downloadBackup, importBackup, validateBackup, downloadText } from "@/lib/backup";
import { buildICS, sessionReminders, showNotification } from "@/lib/reminders";
import Link from "next/link";
import { loadSampleData } from "@/lib/sample";
import { formatDate, toISODate, todayISO } from "@/lib/dates";
import type { Profile, Reminders } from "@/lib/types";
import { Disclaimer } from "@/components/Disclaimer";
import { Button, Card, CardTitle, Field, Input, Modal, Notice, NumberInput, PageHeader, Segmented, Select, Switch, Textarea, useToast } from "@/components/ui";

/** Version and screen facts, shown only here: enough to tell from one screenshot why the top or bottom looks wrong. */
function ScreenInfo() {
  const { t } = usePrefs();
  const [info, setInfo] = useState("");
  const [oldTop, setOldTop] = useState(false);
  useEffect(() => {
    const read = () => {
      const p = document.createElement("div");
      p.style.cssText = "position:fixed;visibility:hidden;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)";
      document.body.append(p);
      const c = getComputedStyle(p);
      const app = window.matchMedia("(display-mode: standalone)").matches;
      setInfo(`${app ? "app" : "web"} · ${window.innerWidth}×${window.innerHeight} / ${window.screen.width}×${window.screen.height} · ${parseFloat(c.paddingTop)}/${parseFloat(c.paddingBottom)}`);
      p.remove();
      setOldTop(document.documentElement.classList.contains("old-top"));
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return (
    <>
    {oldTop && (
      <Notice>
        {t(
          "If the clock is hard to read at the top in light mode, the app must be added to the Home Screen again. First download a backup above (tick photos if you want to keep them) and check it is in Files: removing the app erases its data. Then remove the app, open the link in Safari, Share → Add to Home Screen, and restore the backup here.",
          "Si l'heure est difficile à lire en haut de l'écran en mode clair, l'application doit être ajoutée de nouveau à l'écran d'accueil. Téléchargez d'abord une sauvegarde ci-dessus (cochez les photos si vous voulez les garder) et vérifiez qu'elle est dans Fichiers : supprimer l'application efface ses données. Ensuite, supprimez l'application, ouvrez le lien dans Safari, Partager → Sur l'écran d'accueil, puis restaurez la sauvegarde ici.",
        )}
      </Notice>
    )}
    <p className="tabular mt-4 text-center text-xs text-muted">
      {t("Version", "Version")} {process.env.NEXT_PUBLIC_BUILD} UTC
      <br />
      {t("Screen", "Écran")} : {info}
    </p>
    </>
  );
}

export default function SettingsPage() {
  const { t, lang, setLang, theme, setTheme } = usePrefs();
  const toast = useToast();
  return (
    <div>
      <PageHeader title={t("Your", "Vos")} accent={t("settings", "réglages")} />
      <div className="grid grid-cols-1 gap-5">
        <div className="space-y-5">
          <Card>
            <CardTitle icon={<Languages size={18} />}>{t("Language & appearance", "Langue et apparence")}</CardTitle>
            <Field label={t("Language", "Langue")}>
              <Segmented value={lang} onChange={setLang} options={[{ value: "en", label: "English" }, { value: "fr", label: "Français" }]} />
            </Field>
            <Field label={t("Theme", "Thème")} className="mt-3">
              <Segmented value={theme} onChange={setTheme} options={[{ value: "system", label: "Auto" }, { value: "light", label: t("Light", "Clair") }, { value: "dark", label: t("Dark", "Sombre") }]} />
            </Field>
          </Card>
          <RemindersCard />
          <ProfileCard />
        </div>
        <div className="space-y-5">
          <DataCard onToast={toast} />
          <Card>
            <CardTitle icon={<Shield size={18} />}>{t("Privacy", "Confidentialité")}</CardTitle>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              <li>{t("All data is stored only in this browser on this device (IndexedDB). There is no account and no server.", "Toutes les données sont stockées uniquement dans ce navigateur, sur cet appareil (IndexedDB). Pas de compte, pas de serveur.")}</li>
              <li>{t("Nothing is sent to third parties. Exports (PDF, CSV, JSON, calendar) are files you download and choose to share.", "Rien n'est envoyé à des tiers. Les exports (PDF, CSV, JSON, calendrier) sont des fichiers que vous téléchargez et choisissez de partager.")}</li>
              <li>{t("Photos and videos are excluded from backups unless you include them.", "Les photos et vidéos sont exclues des sauvegardes sauf si vous les incluez.")}</li>
              <li>{t("Clearing your browser data or uninstalling the app deletes your data — make regular backups.", "Effacer les données du navigateur ou désinstaller l'application supprime vos données — faites des sauvegardes régulières.")}</li>
            </ul>
          </Card>
          <Card>
            <CardTitle icon={<Download size={18} />}>{t("Install on your phone", "Installer sur votre téléphone")}</CardTitle>
            <p className="text-sm">{t("iPhone/iPad: open in Safari → Share → “Add to Home Screen”. Android: Chrome menu → “Install app”. Desktop: install icon in the address bar. Once installed, the app works offline.", "iPhone/iPad : ouvrir dans Safari → Partager → « Sur l'écran d'accueil ». Android : menu Chrome → « Installer l'application ». Ordinateur : icône d'installation dans la barre d'adresse. Une fois installée, l'application fonctionne hors ligne.")}</p>
          </Card>
          <Disclaimer />
          <ScreenInfo />
        </div>
      </div>
    </div>
  );
}

function ProfileCard() {
  const { t } = usePrefs();
  const [profile, setProfile, loaded] = useKV("profile");
  const [p, setP] = useState<Profile>(profile);
  const toast = useToast();
  useEffect(() => {
    if (loaded) setP(profile);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  const other = p.hand === "right" ? t("left hand", "main gauche") : t("right hand", "main droite");
  const field = (k: Exclude<keyof Profile, "hand">, label: string, multiline = false) => (
    <Field label={label}>{multiline ? <Textarea value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} /> : <Input value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })} />}</Field>
  );
  return (
    <Card>
      <CardTitle icon={<User size={18} />}>{t("Medical profile", "Profil médical")}</CardTitle>
      <div className="space-y-3">
        <Field label={t("Hand being rehabilitated", "Main rééduquée")}>
          <Segmented value={p.hand} onChange={(hand) => setP({ ...p, hand })} ariaLabel={t("Hand", "Main")} options={[{ value: "left", label: t("Left hand", "Main gauche") }, { value: "right", label: t("Right hand", "Main droite") }]} />
        </Field>
        {field("displayName", t("Name (optional, shown on reports)", "Nom (facultatif, affiché sur les rapports)"))}
        <div className="grid grid-cols-2 gap-3">
          <Field label={t("Accident date", "Date de l'accident")}>
            <Input type="date" value={p.accidentDate} onChange={(e) => setP({ ...p, accidentDate: e.target.value })} />
          </Field>
          <Field label={t("Surgery date", "Date de l'opération")}>
            <Input type="date" value={p.surgeryDate} onChange={(e) => setP({ ...p, surgeryDate: e.target.value })} />
          </Field>
        </div>
        {field("primaryInjury", p.hand === "right" ? t("Primary injury (right hand)", "Blessure principale (main droite)") : t("Primary injury (left hand)", "Blessure principale (main gauche)"), true)}
        {field("hardware", t("Hardware", "Matériel"))}
        {field("diagnosis", t("Diagnosis", "Diagnostic"))}
        <div className="grid grid-cols-2 gap-3">
          {field("painDuringExercise", t("Pain during exercises", "Douleur pendant les exercices"))}
          {field("mechanicalBlock", t("Mechanical blockage", "Blocage mécanique"))}
        </div>
        {field("secondaryInjury", `${t("Secondary injury", "Blessure secondaire")} (${other} — ${t("separate", "distincte")})`, true)}
        {field("notes", t("Notes", "Notes"), true)}
        <Button
          onClick={async () => {
            await setProfile(p);
            toast(t("Profile saved", "Profil enregistré"));
          }}
        >
          {t("Save profile", "Enregistrer le profil")}
        </Button>
      </div>
    </Card>
  );
}

function RemindersCard() {
  const { t } = usePrefs();
  const [r, setR] = useKV("reminders");
  const [routine] = useKV("routine");
  const appointments = useLiveQuery(() => getDB().appointments.toArray(), []) ?? [];
  const [perm, setPerm] = useState<string>("default");
  useEffect(() => setPerm(typeof Notification === "undefined" ? "unsupported" : Notification.permission), []);
  const save = (patch: Partial<Reminders>) => setR({ ...r, ...patch });
  const slots = sessionReminders(r, routine);
  const toggleSlot = (slot: number, v: boolean) => {
    const sessions = routine.sessionTimes.map((_, i) => r.sessions?.[i] ?? slots.find((s) => s.slot === i)?.enabled ?? true);
    sessions[slot] = v;
    save({ sessions });
  };
  const enable = async (v: boolean) => {
    if (v && typeof Notification !== "undefined" && Notification.permission === "default") {
      const p = await Notification.requestPermission();
      setPerm(p);
    }
    save({ enabled: v });
  };
  const days = [t("Sunday", "Dimanche"), t("Monday", "Lundi"), t("Tuesday", "Mardi"), t("Wednesday", "Mercredi"), t("Thursday", "Jeudi"), t("Friday", "Vendredi"), t("Saturday", "Samedi")];
  return (
    <Card>
      <CardTitle icon={<Bell size={18} />}>{t("Reminders", "Rappels")}</CardTitle>
      <Switch checked={r.enabled} onChange={enable} label={t("Enable reminders", "Activer les rappels")} description={t("At most one notification per slot per day; skipped if already done.", "Au plus une notification par créneau et par jour ; ignorée si déjà fait.")} />
      {perm === "denied" && <Notice tone="warn" className="my-2">{t("Notifications are blocked in your browser settings.", "Les notifications sont bloquées dans les réglages du navigateur.")}</Notice>}
      <div className={r.enabled ? "" : "pointer-events-none opacity-50"}>
        <div className="divide-y divide-border">
          {slots.map((s) => (
            <Switch key={s.slot} checked={s.enabled} onChange={(v) => toggleSlot(s.slot, v)} label={`${t("Session", "Séance")} ${s.slot + 1} · ${s.time}`} />
          ))}
          <p className="py-2.5 text-xs text-muted">
            {t("These follow the times of your routine.", "Ces rappels suivent les horaires de votre routine.")}{" "}
            <Link href="/routine/" className="font-semibold text-accent">{t("Change the times", "Changer les horaires")}</Link>
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <Switch checked={r.weeklyMeasurement.enabled} onChange={(v) => save({ weeklyMeasurement: { ...r.weeklyMeasurement, enabled: v } })} label={t("Weekly measurements", "Mesures hebdomadaires")} />
            </div>
            <Select className="w-36" value={r.weeklyMeasurement.weekday} onChange={(e) => save({ weeklyMeasurement: { ...r.weeklyMeasurement, weekday: Number(e.target.value) } })} aria-label={t("Day", "Jour")}>
              {days.map((d, i) => (
                <option key={i} value={i}>
                  {d}
                </option>
              ))}
            </Select>
            <Input type="time" className="w-32" value={r.weeklyMeasurement.time} onChange={(e) => save({ weeklyMeasurement: { ...r.weeklyMeasurement, time: e.target.value } })} aria-label={t("Time", "Heure")} />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <Switch checked={r.appointments.enabled} onChange={(v) => save({ appointments: { ...r.appointments, enabled: v } })} label={t("Medical appointments", "Rendez-vous médicaux")} description={t("hours before", "heures avant")} />
            </div>
            <NumberInput className="w-24" min={1} max={72} value={r.appointments.hoursBefore} onChange={(v) => save({ appointments: { ...r.appointments, hoursBefore: v ?? 24 } })} aria-label={t("Hours before", "Heures avant")} />
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <Switch checked={r.assessment.enabled} onChange={(v) => save({ assessment: { ...r.assessment, enabled: v } })} label={t("Progress assessment", "Bilan de progression")} description={t("every N days", "tous les N jours")} />
            </div>
            <NumberInput className="w-24" min={7} max={90} value={r.assessment.everyDays} onChange={(v) => save({ assessment: { ...r.assessment, everyDays: v ?? 28 } })} aria-label={t("Days", "Jours")} />
          </div>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => showNotification("HandRecovery", t("Test reminder — notifications are working.", "Rappel test — les notifications fonctionnent."))}>
            {t("Send test notification", "Notification de test")}
          </Button>
          <Button size="sm" variant="secondary" onClick={() => downloadText("handrecovery-reminders.ics", buildICS(r, routine, appointments, t), "text/calendar")}>
            <CalendarPlus size={15} /> {t("Add to my calendar (.ics)", "Ajouter à mon agenda (.ics)")}
          </Button>
        </div>
      </div>
      <p className="mt-3 text-xs text-muted">
        {t(
          "After changing a time, add the reminders to your calendar again and delete the old ones there. Web apps can only show notifications while open or running in the background, and iPhone requires the app to be installed on the Home Screen. For reliable reminders, also add them to your phone's calendar with the .ics file.",
          "Après un changement d'horaire, ajoutez de nouveau les rappels à votre agenda et supprimez-y les anciens. Les applications web ne peuvent afficher des notifications que lorsqu'elles sont ouvertes ou actives en arrière-plan, et l'iPhone exige qu'elle soit installée sur l'écran d'accueil. Pour des rappels fiables, ajoutez-les aussi à l'agenda de votre téléphone avec le fichier .ics.",
        )}
      </p>
    </Card>
  );
}

function DataCard({ onToast }: { onToast: (m: string) => void }) {
  const { t, lang } = usePrefs();
  const [meta] = useKV("meta");
  const [kept, setKept] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setKept, () => {});
  }, []);
  const [includeFiles, setIncludeFiles] = useState(false);
  const [importFile, setImportFile] = useState<unknown>(null);
  const [importErr, setImportErr] = useState("");
  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const word = t("DELETE", "SUPPRIMER");

  return (
    <Card>
      <CardTitle icon={<Database size={18} />}>{t("Your data", "Vos données")}</CardTitle>
      <div className="space-y-4">
        <section>
          <div className="mb-1 text-sm font-semibold">{t("Backup (JSON)", "Sauvegarde (JSON)")}</div>
          <Switch checked={includeFiles} onChange={setIncludeFiles} label={t("Include documents, photos & videos", "Inclure documents, photos et vidéos")} description={t("Larger file; contains sensitive images.", "Fichier plus lourd ; contient des images sensibles.")} />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={async () => {
                await downloadBackup(includeFiles);
                onToast(t("Backup made. Check that you can find the file.", "Sauvegarde faite. Vérifiez que vous retrouvez le fichier."));
              }}
            >
              <Download size={16} /> {t("Download backup", "Télécharger la sauvegarde")}
            </Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> {t("Restore from backup", "Restaurer une sauvegarde")}
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                try {
                  const json = JSON.parse(await f.text());
                  if (!validateBackup(json)) throw new Error();
                  setImportErr("");
                  setImportFile(json);
                } catch {
                  setImportErr(t("This file is not a valid HandRecovery backup.", "Ce fichier n'est pas une sauvegarde HandRecovery valide."));
                }
              }}
            />
          </div>
          <p className="mt-2 text-sm">
            {meta.lastBackupAt
              ? `${t("Last backup:", "Dernière sauvegarde :")} ${formatDate(toISODate(new Date(meta.lastBackupAt)), lang)} (${meta.lastBackupHadFiles ? t("with photos and documents", "avec photos et documents") : t("without photos or documents", "sans photos ni documents")})`
              : t("No backup recorded yet.", "Aucune sauvegarde enregistrée pour l'instant.")}
          </p>
          {kept != null && (
            <p className="mt-1 text-xs text-muted">
              {kept
                ? t("Your browser has agreed not to clear this data by itself. It can still be lost with the phone.", "Votre navigateur a accepté de ne pas effacer ces données de lui-même. Elles peuvent tout de même être perdues avec le téléphone.")
                : t("Your browser may clear this data if the phone runs short of space, so back up regularly.", "Votre navigateur peut effacer ces données si le téléphone manque de place : sauvegardez régulièrement.")}
            </p>
          )}
          {importErr && <p className="mt-2 text-sm text-danger">{importErr}</p>}
          <p className="mt-2 text-xs text-muted">{t("CSV exports and the PDF report are in Recovery Reports.", "Les exports CSV et le rapport PDF sont dans Rapports.")}</p>
        </section>
        <section className="border-t border-border pt-4">
          <div className="mb-1 text-sm font-semibold">{t("Sample data", "Données d'exemple")}</div>
          {meta.sampleLoaded ? (
            <Button variant="outline" onClick={async () => { await clearSampleData(); onToast(t("Sample data removed", "Exemples retirés")); }}>
              {t("Remove sample data", "Retirer les exemples")}
            </Button>
          ) : (
            <Button variant="outline" onClick={async () => { await loadSampleData(todayISO(), undefined, lang); onToast(t("Sample data loaded", "Exemples chargés")); }}>
              {t("Load sample data", "Charger des exemples")}
            </Button>
          )}
          <p className="mt-1 text-xs text-muted">{t("Sample records are always labelled and never mixed into reports without a warning.", "Les exemples sont toujours étiquetés et jamais mêlés aux rapports sans avertissement.")}</p>
        </section>
        <section className="border-t border-border pt-4">
          <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-danger">
            <Lock size={14} /> {t("Delete all personal data", "Supprimer toutes les données personnelles")}
          </div>
          <p className="mb-2 text-sm text-muted">{t("Permanently erases every log, measurement, document, photo and setting from this device.", "Efface définitivement journaux, mesures, documents, photos et réglages de cet appareil.")}</p>
          <Button variant="danger" onClick={() => setDelOpen(true)}>
            <Trash2 size={16} /> {t("Delete everything", "Tout supprimer")}
          </Button>
        </section>
      </div>

      <Modal
        open={!!importFile}
        onClose={() => setImportFile(null)}
        title={t("Replace all data?", "Remplacer toutes les données ?")}
        footer={
          <>
            <Button variant="outline" onClick={() => setImportFile(null)}>
              {t("Cancel", "Annuler")}
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  await importBackup(importFile as Parameters<typeof importBackup>[0]);
                  setImportFile(null);
                  onToast(t("Backup restored", "Sauvegarde restaurée"));
                } catch (err) {
                  setImportErr(String((err as Error).message));
                  setImportFile(null);
                }
              }}
            >
              {t("Replace with backup", "Remplacer par la sauvegarde")}
            </Button>
          </>
        }
      >
        <p className="text-sm">{t("Restoring replaces everything currently stored on this device with the backup's content. Consider downloading a backup of the current data first.", "La restauration remplace tout ce qui est stocké sur cet appareil par le contenu de la sauvegarde. Pensez à sauvegarder d'abord les données actuelles.")}</p>
      </Modal>

      <Modal
        open={delOpen}
        onClose={() => setDelOpen(false)}
        title={t("Delete all data permanently?", "Tout supprimer définitivement ?")}
        footer={
          <>
            <Button variant="outline" onClick={() => setDelOpen(false)}>
              {t("Cancel", "Annuler")}
            </Button>
            <Button
              variant="danger"
              disabled={delText.trim().toUpperCase() !== word}
              onClick={async () => {
                await deleteAllData();
                window.location.href = withBase("/");
              }}
            >
              {t("Delete permanently", "Supprimer définitivement")}
            </Button>
          </>
        }
      >
        <p className="text-sm">{t("This cannot be undone. All logs, measurements, sessions, documents, photos, clearance records and settings will be erased from this device.", "Action irréversible. Journaux, mesures, séances, documents, photos, autorisations et réglages seront effacés de cet appareil.")}</p>
        <Field label={`${t("Type", "Tapez")} ${word} ${t("to confirm", "pour confirmer")}`} className="mt-3">
          <Input value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" />
        </Field>
      </Modal>
    </Card>
  );
}
