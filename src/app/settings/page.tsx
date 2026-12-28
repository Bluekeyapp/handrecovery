"use client";
import { withBase } from "@/lib/basePath";
import { useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Bell, CalendarPlus, Database, Download, Lock, Shield, SunMoon, Trash2, Upload, User } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import { deleteAllData, getDB } from "@/lib/db";
import { downloadBackup, downloadBlob, downloadText, importBackup, sessionsCSV, strengthCSV, validateBackup } from "@/lib/backup";
import { buildICS, sessionReminders } from "@/lib/reminders";
import { askPermission, pushState, stopPush, syncPush, testPush, type PushState } from "@/lib/push";
import Link from "next/link";
import { formatDate, toISODate } from "@/lib/dates";
import type { Reminders } from "@/lib/types";
import { Button, Card, CardTitle, Field, Input, Modal, Notice, PageHeader, Segmented, Switch, useToast } from "@/components/ui";

/** Version and screen facts, shown only here: enough to tell from one screenshot why the top or bottom looks wrong. */
function ScreenInfo() {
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
        Si l'heure est difficile à lire en haut de l'écran en mode clair, l'application doit être ajoutée de nouveau à l'écran d'accueil. Téléchargez d'abord une sauvegarde ci-dessus et vérifiez qu'elle est dans Fichiers : supprimer l'application efface ses données. Ensuite, supprimez l'application, ouvrez le lien dans Safari, Partager → Sur l'écran d'accueil, puis restaurez la sauvegarde ici.
      </Notice>
    )}
    <p className="tabular mt-4 text-center text-xs text-muted">
      Version {process.env.NEXT_PUBLIC_BUILD} UTC
      <br />
      Écran : {info}
    </p>
    </>
  );
}

export default function SettingsPage() {
  const { theme, setTheme } = usePrefs();
  const toast = useToast();
  return (
    <div>
      <PageHeader title="Vos" accent="réglages" />
      <div className="grid grid-cols-1 gap-5">
        <div className="space-y-5">
          <Card>
            <CardTitle icon={<SunMoon size={18} />}>Apparence</CardTitle>
            <Field label="Thème">
              <Segmented value={theme} onChange={setTheme} options={[{ value: "system", label: "Auto" }, { value: "light", label: "Clair" }, { value: "dark", label: "Sombre" }]} />
            </Field>
          </Card>
          <RemindersCard />
          <ProfileCard />
        </div>
        <div className="space-y-5">
          <DataCard onToast={toast} />
          <Card>
            <CardTitle icon={<Shield size={18} />}>Confidentialité</CardTitle>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              <li>Vos séances, vos exercices et vos réglages sont stockés uniquement sur cet appareil. Pas de compte.</li>
              <li>Si vous activez les notifications, un service en ligne (Supabase) reçoit l&apos;adresse de notification de ce téléphone, vos horaires, votre fuseau horaire et les séances du jour déjà faites. Rien d&apos;autre. Couper les notifications efface tout cela.</li>
              <li>Les exports (tableaux, sauvegarde, calendrier) sont des fichiers que vous téléchargez et choisissez de partager.</li>
              <li>Effacer les données du navigateur ou désinstaller l'application supprime vos données — faites des sauvegardes régulières.</li>
            </ul>
          </Card>
          <ScreenInfo />
        </div>
      </div>
    </div>
  );
}

function ProfileCard() {
  const [profile, setProfile] = useKV("profile");
  return (
    <Card>
      <CardTitle icon={<User size={18} />}>Profil</CardTitle>
      <div className="space-y-3">
        <Field label="Main rééduquée">
          <Segmented value={profile.hand} onChange={(hand) => setProfile({ ...profile, hand })} ariaLabel="Main" options={[{ value: "left", label: "Main gauche" }, { value: "right", label: "Main droite" }]} />
        </Field>
        <Field label="Prénom (affiché sur l'accueil)">
          <Input defaultValue={profile.displayName} key={profile.displayName} onBlur={(e) => setProfile({ ...profile, displayName: e.target.value.trim() })} />
        </Field>
      </div>
    </Card>
  );
}

function RemindersCard() {
  const [r, setR, loaded] = useKV("reminders");
  const [routine] = useKV("routine");
  const [state, setState] = useState<PushState>("ready");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "info" | "danger"; text: string } | null>(null);
  useEffect(() => {
    // The permission can change in the iPhone's settings while the app is in the background.
    const read = () => setState(pushState());
    read();
    document.addEventListener("visibilitychange", read);
    return () => document.removeEventListener("visibilitychange", read);
  }, []);
  const save = (patch: Partial<Reminders>) => setR({ ...r, ...patch });
  const slots = sessionReminders(r, routine);
  const toggleSlot = (slot: number, v: boolean) => {
    const sessions = routine.sessionTimes.map((_, i) => r.sessions?.[i] ?? slots.find((s) => s.slot === i)?.enabled ?? true);
    sessions[slot] = v;
    save({ sessions });
  };
  const run = async (job: () => Promise<string | null>, failed: string) => {
    setBusy(true);
    setMessage(null);
    try {
      const text = await job();
      if (text) setMessage({ tone: "info", text });
    } catch {
      setMessage({ tone: "danger", text: failed });
    }
    setBusy(false);
  };
  const enable = () =>
    run(async () => {
      const now = await askPermission();
      setState(now);
      if (now !== "ready") return null;
      await save({ enabled: true });
      await syncPush(true);
      return "Rappels activés. Faites un test pour vérifier.";
    }, "Les rappels n'ont pas pu être activés. Vérifiez votre connexion internet, puis réessayez.");
  const disable = () =>
    run(async () => {
      await save({ enabled: false });
      await stopPush();
      return null;
    }, "Rappels coupés sur ce téléphone.");
  const working = r.enabled && state === "ready";
  if (!loaded) return null;
  return (
    <Card>
      <CardTitle icon={<Bell size={18} />}>Rappels</CardTitle>
      {state === "unsupported" ? (
        <Notice tone="warn">Les notifications ne marchent que dans l&apos;application ouverte depuis l&apos;écran d&apos;accueil de l&apos;iPhone, pas dans Safari.</Notice>
      ) : (
        <Switch checked={working} disabled={busy} onChange={(v) => (v ? enable() : disable())} label="Notifications sur mon iPhone" description="À l'heure de chaque séance, même application fermée. Rien si la séance est déjà faite." />
      )}
      {state === "blocked" && (
        <Notice tone="warn" className="my-2" title="Les notifications sont bloquées">
          Sur l&apos;iPhone : Réglages → Notifications → HandRecovery → Autoriser les notifications. Revenez ensuite ici.
        </Notice>
      )}
      {message && (
        <Notice tone={message.tone} className="my-2">
          {message.text}
        </Notice>
      )}
      {working && (
        <>
          <div className="divide-y divide-border">
            {slots.map((s) => (
              <Switch key={s.slot} checked={s.enabled} onChange={(v) => toggleSlot(s.slot, v)} label={`Séance ${s.slot + 1} · ${s.time}`} />
            ))}
          </div>
          <Button
            variant="outline"
            className="mt-3 w-full"
            disabled={busy}
            onClick={() =>
              run(async () => {
                await testPush();
                return "Fermez l'application maintenant : la notification arrive dans 10 secondes.";
              }, "Le test n'a pas pu être envoyé. Vérifiez votre connexion internet, puis réessayez.")
            }
          >
            <Bell size={16} /> Envoyer un test
          </Button>
        </>
      )}
      <p className="mt-3 text-xs text-muted">
        Les rappels suivent les horaires de votre routine.{" "}
        <Link href="/routine/" className="font-semibold text-accent">Changer les horaires</Link>
      </p>
      <div className="mt-3 border-t border-border pt-3">
        <Button size="sm" variant="ghost" onClick={() => downloadText("handrecovery-rappels.ics", buildICS(r, routine), "text/calendar")}>
          <CalendarPlus size={15} /> Ajouter plutôt à mon agenda
        </Button>
      </div>
    </Card>
  );
}

/** Files and photos added before their screens were removed. Shown only while some are left, so none is lost. */
function OldFiles() {
  const items = useLiveQuery(async () => {
    const db = getDB();
    const docs = (await db.documents.filter((d) => !!d.blob).toArray()).map((d) => ({ key: `d${d.id}`, name: d.title || d.fileName || "Fichier", file: d.fileName || "fichier", blob: d.blob!, remove: () => db.documents.delete(d.id!) }));
    const media = (await db.media.toArray()).map((m) => {
      const kind = m.kind === "video" ? "Vidéo" : "Photo";
      return { key: `m${m.id}`, name: `${m.view || kind} · ${formatDate(m.date)}`, file: `${kind.toLowerCase().replace("é", "e")}-${m.date}-${m.id}.${(m.mime.split("/")[1] || "jpeg").replace("quicktime", "mov")}`, blob: m.blob, remove: () => db.media.delete(m.id!) };
    });
    return [...docs, ...media];
  }, []);
  if (!items?.length) return null;
  return (
    <section className="border-t border-border pt-4">
      <div className="mb-1 text-sm font-semibold">Vos anciens fichiers</div>
      <p className="mb-2 text-sm text-muted">Téléchargez ceux que vous voulez garder, puis supprimez-les ici.</p>
      <ul className="divide-y divide-border">
        {items.map((x) => (
          <li key={x.key} className="flex items-center gap-1 py-1 text-sm">
            <span className="min-w-0 flex-1 truncate">{x.name}</span>
            <Button size="icon" variant="ghost" aria-label={`Télécharger ${x.name}`} onClick={() => downloadBlob(x.file, x.blob)}>
              <Download size={16} />
            </Button>
            <Button size="icon" variant="ghost" aria-label={`Supprimer ${x.name}`} onClick={async () => { if (confirm("Supprimer définitivement ce fichier ?")) await x.remove(); }}>
              <Trash2 size={16} />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function DataCard({ onToast }: { onToast: (m: string) => void }) {
  const [meta] = useKV("meta");
  const [kept, setKept] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setKept, () => {});
  }, []);
  const [includeFiles, setIncludeFiles] = useState(false);
  const files = useLiveQuery(async () => (await getDB().documents.filter((d) => !!d.blob).count()) + (await getDB().media.count()), []) ?? 0;
  const [importFile, setImportFile] = useState<unknown>(null);
  const [importErr, setImportErr] = useState("");
  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const word = "SUPPRIMER";

  return (
    <Card>
      <CardTitle icon={<Database size={18} />}>Vos données</CardTitle>
      <div className="space-y-4">
        <section>
          <div className="mb-1 text-sm font-semibold">Sauvegarde (JSON)</div>
          {files > 0 && <Switch checked={includeFiles} onChange={setIncludeFiles} label="Inclure vos anciens fichiers et photos" description="Sauvegarde plus lourde." />}
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={async () => {
                await downloadBackup(includeFiles);
                onToast("Sauvegarde faite. Vérifiez que vous retrouvez le fichier.");
              }}
            >
              <Download size={16} /> Télécharger la sauvegarde
            </Button>
            <Button variant="outline" onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> Restaurer une sauvegarde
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
                  setImportErr("Ce fichier n'est pas une sauvegarde HandRecovery valide.");
                }
              }}
            />
          </div>
          <p className="mt-2 text-sm">
            {meta.lastBackupAt
              ? `Dernière sauvegarde : ${formatDate(toISODate(new Date(meta.lastBackupAt)))}${files > 0 ? (meta.lastBackupHadFiles ? " (avec vos anciens fichiers)" : " (sans vos anciens fichiers)") : ""}`
              : "Aucune sauvegarde enregistrée pour l'instant."}
          </p>
          {kept != null && (
            <p className="mt-1 text-xs text-muted">
              {kept
                ? "Votre navigateur a accepté de ne pas effacer ces données de lui-même. Elles peuvent tout de même être perdues avec le téléphone."
                : "Votre navigateur peut effacer ces données si le téléphone manque de place : sauvegardez régulièrement."}
            </p>
          )}
          {importErr && <p className="mt-2 text-sm text-danger">{importErr}</p>}
        </section>
        <section className="border-t border-border pt-4">
          <div className="mb-1 text-sm font-semibold">Exporter en tableau (CSV)</div>
          <p className="mb-2 text-sm text-muted">S&apos;ouvre dans Numbers ou Excel.</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={async () => downloadText("seances.csv", sessionsCSV(await getDB().sessions.toArray()), "text/csv")}>Séances</Button>
            <Button size="sm" variant="outline" onClick={async () => downloadText("force.csv", strengthCSV(await getDB().strength.toArray()), "text/csv")}>Force</Button>
          </div>
        </section>
        <OldFiles />
        <section className="border-t border-border pt-4">
          <div className="mb-1 flex items-center gap-1.5 text-sm font-semibold text-danger">
            <Lock size={14} /> Supprimer toutes les données personnelles
          </div>
          <p className="mb-2 text-sm text-muted">Efface définitivement vos séances, votre routine et vos réglages de cet appareil.</p>
          <Button variant="danger" onClick={() => setDelOpen(true)}>
            <Trash2 size={16} /> Tout supprimer
          </Button>
        </section>
      </div>

      <Modal
        open={!!importFile}
        onClose={() => setImportFile(null)}
        title="Remplacer toutes les données ?"
        footer={
          <>
            <Button variant="outline" onClick={() => setImportFile(null)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                try {
                  await importBackup(importFile as Parameters<typeof importBackup>[0]);
                  setImportFile(null);
                  onToast("Sauvegarde restaurée");
                } catch (err) {
                  setImportErr(String((err as Error).message));
                  setImportFile(null);
                }
              }}
            >
              Remplacer par la sauvegarde
            </Button>
          </>
        }
      >
        <p className="text-sm">La restauration remplace tout ce qui est stocké sur cet appareil par le contenu de la sauvegarde. Pensez à sauvegarder d'abord les données actuelles.</p>
        <p className="mt-3 text-sm font-semibold">
          {(importFile as { includesFiles?: boolean } | null)?.includesFiles
            ? "Cette sauvegarde contient d'anciens fichiers : ils remplaceront ceux de ce téléphone."
            : files > 0 && "Cette sauvegarde ne contient pas vos anciens fichiers : ceux de ce téléphone seront conservés."}
        </p>
      </Modal>

      <Modal
        open={delOpen}
        onClose={() => setDelOpen(false)}
        title="Tout supprimer définitivement ?"
        footer={
          <>
            <Button variant="outline" onClick={() => setDelOpen(false)}>
              Annuler
            </Button>
            <Button
              variant="danger"
              disabled={delText.trim().toUpperCase() !== word}
              onClick={async () => {
                await stopPush().catch(() => {});
                await deleteAllData();
                window.location.href = withBase("/");
              }}
            >
              Supprimer définitivement
            </Button>
          </>
        }
      >
        <p className="text-sm">Action irréversible. Vos séances, votre routine et vos réglages seront effacés de cet appareil.</p>
        <Field label={`Tapez ${word} pour confirmer`} className="mt-3">
          <Input value={delText} onChange={(e) => setDelText(e.target.value)} autoComplete="off" />
        </Field>
      </Modal>
    </Card>
  );
}
