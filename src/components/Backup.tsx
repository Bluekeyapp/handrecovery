"use client";
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Download, HardDriveDownload } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useKV } from "@/lib/hooks";
import { getDB, getKV, setKV } from "@/lib/db";
import { backupDue, downloadBackup } from "@/lib/backup";
import { addDays, daysBetween, toISODate, todayISO } from "@/lib/dates";
import { Button, Card, CardTitle, useToast } from "./ui";

/** Gentle reminder on the home screen: all the data lives on this one device. */
export function BackupReminder() {
  const { t } = usePrefs();
  const [meta, , loaded] = useKV("meta");
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const own = useLiveQuery(async () => {
    const db = getDB();
    const lists = await Promise.all([db.sessions.toArray(), db.symptoms.toArray(), db.measurements.toArray(), db.strength.toArray()]);
    const files = (await db.documents.filter((d) => !!d.blob).count()) + (await db.media.count());
    return { days: lists.flatMap((l) => (l as { date: string; sample?: boolean }[]).filter((x) => !x.sample).map((x) => x.date)), files };
  }, []);
  const today = todayISO();
  if (!loaded || !own || !backupDue(meta, own.days, today)) return null;
  const since = meta.lastBackupAt ? daysBetween(toISODate(new Date(meta.lastBackupAt)), today) : null;
  return (
    <Card>
      <CardTitle icon={<HardDriveDownload size={18} />}>{t("Back up your data", "Sauvegardez vos données")}</CardTitle>
      <p className="text-sm">
        {since == null ? t("You have never made a backup.", "Vous n'avez jamais fait de sauvegarde.") : t(`Your last backup was ${since} days ago.`, `Votre dernière sauvegarde date de ${since} jours.`)}{" "}
        {t("Your entries exist only on this phone: losing it, or removing the app, erases them.", "Vos saisies n'existent que sur ce téléphone : le perdre, ou supprimer l'application, les efface.")}
        {own.files > 0 && ` ${t("The file will include your photos and documents.", "Le fichier contiendra vos photos et documents.")}`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await downloadBackup(own.files > 0);
              toast(t("Backup made. Check that you can find the file.", "Sauvegarde faite. Vérifiez que vous retrouvez le fichier."));
            } finally {
              setBusy(false);
            }
          }}
        >
          <Download size={16} /> {t("Back up now", "Sauvegarder")}
        </Button>
        <Button variant="ghost" onClick={async () => setKV("meta", { ...(await getKV("meta")), backupSnoozedUntil: addDays(today, 3) })}>
          {t("In 3 days", "Dans 3 jours")}
        </Button>
      </div>
    </Card>
  );
}
