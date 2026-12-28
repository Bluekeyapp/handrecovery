"use client";
import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowDownRight, ArrowUpRight, Camera, Eye, EyeOff, Lock, Minus, Plus, Ruler, Trash2 } from "lucide-react";
import { usePrefs } from "@/lib/prefs";
import { useMeasurements } from "@/lib/hooks";
import { getDB } from "@/lib/db";
import { formatDate, todayISO } from "@/lib/dates";
import { avgTipToPalm, compareMeasurements, fingersMeasured, thumbReachCount } from "@/lib/stats";
import type { Level, MediaItem, Measurement, Side } from "@/lib/types";
import { Disclaimer } from "@/components/Disclaimer";
import { TrendChart } from "@/components/charts";
import { Badge, Button, Card, CardTitle, cn, Empty, Field, Input, LevelPicker, Modal, NumberInput, PageHeader, Segmented, Tabs, Textarea, useToast } from "@/components/ui";

const FINGERS = ["index", "middle", "ring", "little"] as const;

const blankFor = (hand: Side): Measurement => ({
  date: todayISO(),
  hand,
  fist: null,
  tipToPalm: { index: null, middle: null, ring: null, little: null },
  thumbOpposition: { index: false, middle: false, ring: false, little: false },
  individualFingerMovement: null,
  fingerStiffness: null,
  wristFlexion: null,
  wristExtension: null,
  radialDeviation: null,
  ulnarDeviation: null,
  pronation: null,
  supination: null,
  measuredBy: "self",
  method: "estimate",
  notes: "",
});

/** An entry with nothing measured would only add an empty point to the history. */
const hasValues = (m: Measurement) => fingersMeasured(m) || [m.individualFingerMovement, m.fingerStiffness, m.wristFlexion, m.wristExtension, m.radialDeviation, m.ulnarDeviation, m.pronation, m.supination].some((v) => v != null) || !!m.notes.trim();

export default function MobilityPage() {
  const { t, tl, lang, hand } = usePrefs();
  const blank = () => blankFor(hand);
  const measurements = useMeasurements();
  const [tab, setTab] = useState<"progress" | "history" | "photos">("progress");
  const [editing, setEditing] = useState<Measurement | null>(null);
  const toast = useToast();

  const fingerName = (f: (typeof FINGERS)[number]) => ({ index: t("Index", "Index"), middle: t("Middle", "Majeur"), ring: t("Ring", "Annulaire"), little: t("Little", "Auriculaire") })[f];
  const sorted = useMemo(() => [...(measurements ?? [])].sort((a, b) => a.date.localeCompare(b.date)), [measurements]);
  const changes = useMemo(() => compareMeasurements(sorted), [sorted]);
  const series = sorted.map((m) => ({ date: m.date, tip: avgTipToPalm(m), flex: m.wristFlexion, ext: m.wristExtension, rad: m.radialDeviation, uln: m.ulnarDeviation, pro: m.pronation, sup: m.supination }));

  const save = async (m: Measurement) => {
    await getDB().measurements.put(m);
    setEditing(null);
    toast(t("Measurement saved", "Mesure enregistrée"));
  };

  return (
    <div>
      <PageHeader
        title={t("Your", "Vos")} accent={t("progress", "progrès")}
        subtitle={t("Record finger and wrist measurements to compare objectively over time.", "Notez les mesures des doigts et du poignet pour comparer objectivement dans le temps.")}
        action={
          <Button onClick={() => setEditing(blank())}>
            <Plus size={18} /> {t("New measurement", "Nouvelle mesure")}
          </Button>
        }
      />
      <Disclaimer kind="measurements" className="mb-4" />
      <Tabs value={tab} onChange={setTab} tabs={[{ value: "progress", label: t("Progress", "Progression") }, { value: "history", label: t("All measurements", "Toutes les mesures") }, { value: "photos", label: t("Photos & videos", "Photos et vidéos") }]} />

      {tab === "progress" &&
        (sorted.length === 0 ? (
          <Empty icon={<Ruler size={28} />} title={t("No measurements yet", "Aucune mesure")} action={<Button onClick={() => setEditing(blank())}>{t("Record a first measurement", "Enregistrer une première mesure")}</Button>}>
            {t("Your first measurement becomes the baseline for future comparisons.", "Votre première mesure servira de référence pour les comparaisons.")}
          </Empty>
        ) : (
          <div className="space-y-5">
            <Card>
              <CardTitle>{t("Initial vs current", "Initial vs actuel")}</CardTitle>
              <div className="overflow-x-auto">
                <table className="tabular w-full min-w-[520px] text-left text-sm">
                  <thead className="text-xs text-muted">
                    <tr className="border-b border-border">
                      <th className="py-2 font-medium">{t("Measure", "Mesure")}</th>
                      <th className="font-medium">{t("Initial", "Initial")}</th>
                      <th className="font-medium">{t("Current", "Actuel")}</th>
                      <th className="font-medium">{t("Change", "Évolution")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((c) => (
                      <tr key={c.metric.key} className="border-b border-border/60">
                        <td className="py-2.5">{tl(c.metric.label)}</td>
                        <td>
                          {c.first ?? "—"}
                          {c.first != null && c.metric.unit !== "/4" ? c.metric.unit : c.first != null ? "/4" : ""}
                          {c.firstDate && <div className="text-[11px] text-muted">{formatDate(c.firstDate, lang, { day: "numeric", month: "short" })}</div>}
                        </td>
                        <td>
                          {c.latest ?? "—"}
                          {c.latest != null && c.metric.unit !== "/4" ? c.metric.unit : c.latest != null ? "/4" : ""}
                          {c.latestDate && <div className="text-[11px] text-muted">{formatDate(c.latestDate, lang, { day: "numeric", month: "short" })}</div>}
                        </td>
                        <td>
                          {c.notComparable ? (
                            <Badge>{t("Not comparable", "Non comparable")}</Badge>
                          ) : c.direction == null ? (
                            <span className="text-muted">—</span>
                          ) : c.direction === "same" ? (
                            <Badge>
                              <Minus size={12} /> {t("Stable", "Stable")}
                            </Badge>
                          ) : (
                            <Badge tone={c.direction === "better" ? "ok" : "warn"}>
                              {c.delta! > 0 ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                              {c.delta! > 0 ? "+" : ""}
                              {c.delta}
                              {c.metric.unit === "/4" ? "" : ` ${c.metric.unit}`} · {c.direction === "better" ? t("more movement", "plus de mouvement") : t("less movement", "moins de mouvement")}
                            </Badge>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-xs text-muted">{t("“Initial” is the first measurement taken the same way as the latest one: an estimate is never compared with a goniometer. Smaller changes count as stable: up to 5° or 0.5 cm with a goniometer, 10° or 1 cm for an estimate or a photo. For fingertip-to-palm, a smaller distance means the fingers close further.", "« Initial » est la première mesure prise de la même façon que la dernière : une estimation n'est jamais comparée à un goniomètre. Les petites variations comptent comme stables : jusqu'à 5° ou 0,5 cm au goniomètre, 10° ou 1 cm pour une estimation ou une photo. Pour la distance pulpe-paume, une distance plus petite signifie que les doigts se ferment davantage.")}</p>
            </Card>
            {new Set(sorted.map((m) => m.method)).size > 1 && (
              <p className="px-1 text-sm text-muted">{t("These charts mix several measuring methods, so part of a rise or fall may come from the method.", "Ces courbes mélangent plusieurs méthodes de mesure : une partie des variations peut venir de la méthode.")}</p>
            )}
            <div className="grid grid-cols-1 gap-5">
              <Card>
                <CardTitle>{t("Fingertip-to-palm distance (cm)", "Distance pulpe-paume (cm)")}</CardTitle>
                <TrendChart data={series} unit="cm" yDomain={[0, "auto"]} series={[{ key: "tip", label: t("Average of 4 fingers", "Moyenne des 4 doigts") }]} />
                <p className="text-xs text-muted">{t("Lower is better — 0 cm means fingertips reach the palm.", "Plus bas = mieux — 0 cm signifie que les doigts touchent la paume.")}</p>
              </Card>
              <Card>
                <CardTitle>{t("Wrist flexion / extension (°)", "Flexion / extension du poignet (°)")}</CardTitle>
                <TrendChart data={series} unit="°" yDomain={[0, "auto"]} series={[{ key: "ext", label: t("Extension", "Extension") }, { key: "flex", label: t("Flexion", "Flexion") }]} />
              </Card>
              <Card>
                <CardTitle>{t("Radial / ulnar deviation (°)", "Inclinaisons radiale / ulnaire (°)")}</CardTitle>
                <TrendChart data={series} unit="°" yDomain={[0, "auto"]} series={[{ key: "rad", label: t("Radial", "Radiale") }, { key: "uln", label: t("Ulnar", "Ulnaire") }]} />
              </Card>
              <Card>
                <CardTitle>{t("Forearm rotation (°)", "Rotation de l'avant-bras (°)")}</CardTitle>
                <TrendChart data={series} unit="°" yDomain={[0, "auto"]} series={[{ key: "pro", label: t("Pronation", "Pronation") }, { key: "sup", label: t("Supination", "Supination") }]} />
              </Card>
            </div>
          </div>
        ))}

      {tab === "history" && (
        <div className="space-y-3">
          {[...sorted].reverse().map((m) => (
            <Card key={m.id} className="p-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{formatDate(m.date, lang)}</span>
                <Badge tone={m.measuredBy === "clinician" ? "ok" : "neutral"}>{m.measuredBy === "clinician" ? t("by clinician", "par clinicien") : t("self-measured", "auto-mesure")}</Badge>
                <Badge>{m.method === "goniometer" ? t("goniometer", "goniomètre") : m.method === "photo" ? t("from photo (approx.)", "sur photo (approx.)") : t("estimate", "estimation")}</Badge>
                <div className="ml-auto flex gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing({ ...m })}>
                    {t("Edit", "Modifier")}
                  </Button>
                  <Button size="sm" variant="ghost" aria-label={t("Delete", "Supprimer")} onClick={async () => { if (confirm(t("Delete this measurement permanently?", "Supprimer définitivement cette mesure ?"))) await getDB().measurements.delete(m.id!); }}>
                    <Trash2 size={15} />
                  </Button>
                </div>
              </div>
              <div className="tabular mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
                <div>
                  <span className="text-muted">{t("Fist", "Poing")}:</span> {m.fist === "full" ? t("full", "complet") : m.fist === "partial" ? t("partial", "partiel") : m.fist === "unable" ? t("not possible", "impossible") : "—"}
                </div>
                <div>
                  <span className="text-muted">{t("Tip–palm", "Pulpe–paume")}:</span> {FINGERS.map((f) => m.tipToPalm[f] ?? "–").join(" / ")} cm
                </div>
                <div>
                  <span className="text-muted">{t("Thumb reach", "Opposition")}:</span> {thumbReachCount(m) != null ? `${thumbReachCount(m)}/4` : "—"}
                </div>
                <div>
                  <span className="text-muted">{t("Flex/Ext", "Flex/Ext")}:</span> {m.wristFlexion ?? "–"}° / {m.wristExtension ?? "–"}°
                </div>
                <div>
                  <span className="text-muted">{t("Rad/Uln", "Rad/Uln")}:</span> {m.radialDeviation ?? "–"}° / {m.ulnarDeviation ?? "–"}°
                </div>
                <div>
                  <span className="text-muted">{t("Pro/Sup", "Pro/Sup")}:</span> {m.pronation ?? "–"}° / {m.supination ?? "–"}°
                </div>
              </div>
              {m.notes && <p className="mt-2 text-sm text-muted">{m.notes}</p>}
            </Card>
          ))}
          {sorted.length === 0 && <Empty title={t("No measurements yet", "Aucune mesure")} />}
        </div>
      )}

      {tab === "photos" && <PhotoLog />}

      {editing && (
        <Modal
          open
          wide
          onClose={() => setEditing(null)}
          title={editing.id ? t("Edit measurement", "Modifier la mesure") : editing.hand === "right" ? t("New measurement — right hand", "Nouvelle mesure — main droite") : t("New measurement — left hand", "Nouvelle mesure — main gauche")}
          footer={
            <>
              <Button variant="outline" onClick={() => setEditing(null)}>
                {t("Cancel", "Annuler")}
              </Button>
              <Button disabled={!hasValues(editing)} onClick={() => save(editing)}>{t("Save", "Enregistrer")}</Button>
            </>
          }
        >
          <MeasurementForm m={editing} onChange={setEditing} fingerName={fingerName} />
        </Modal>
      )}
    </div>
  );
}

function MeasurementForm({ m, onChange, fingerName }: { m: Measurement; onChange: (m: Measurement) => void; fingerName: (f: (typeof FINGERS)[number]) => string }) {
  const { t } = usePrefs();
  const set = <K extends keyof Measurement>(k: K, v: Measurement[K]) => onChange({ ...m, [k]: v });
  const angle = (k: "wristFlexion" | "wristExtension" | "radialDeviation" | "ulnarDeviation" | "pronation" | "supination", label: string) => (
    <Field label={`${label} (°)`}>
      <NumberInput min={0} max={120} value={m[k]} onChange={(v) => set(k, v)} placeholder="—" />
    </Field>
  );
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Field label={t("Date", "Date")}>
          <Input type="date" value={m.date} max={todayISO()} onChange={(e) => e.target.value && e.target.value <= todayISO() && set("date", e.target.value)} />
        </Field>
        <Field label={t("Measured by", "Mesuré par")}>
          <Segmented size="sm" value={m.measuredBy} onChange={(v) => set("measuredBy", v)} options={[{ value: "self", label: t("Me", "Moi") }, { value: "clinician", label: t("Clinician", "Clinicien") }]} />
        </Field>
        <Field label={t("Method", "Méthode")}>
          <Segmented size="sm" value={m.method} onChange={(v) => set("method", v)} options={[{ value: "estimate", label: t("Estimate", "Estimation") }, { value: "goniometer", label: t("Goniometer", "Goniomètre") }, { value: "photo", label: t("Photo", "Photo") }]} />
        </Field>
      </div>
      {m.method === "photo" && <p className="rounded-[var(--radius-sm)] bg-warn-soft p-2.5 text-xs">{t("Angles read from ordinary smartphone photos are approximate and not medically accurate.", "Les angles lus sur des photos de smartphone sont approximatifs et non précis médicalement.")}</p>}

      <section>
        <h3 className="mb-2 font-semibold">{t("Fingers", "Doigts")}</h3>
        <Field label={t("Ability to make a fist", "Capacité à faire le poing")}>
          <Segmented size="sm" value={m.fist} onChange={(v) => set("fist", v)} options={[{ value: "full", label: t("Full", "Complet") }, { value: "partial", label: t("Partial", "Partiel") }, { value: "unable", label: t("Not possible", "Impossible") }]} />
        </Field>
        <div className="mt-3 text-sm font-medium">{t("Fingertip-to-palm distance (cm)", "Distance pulpe-paume (cm)")}</div>
        <p className="mb-2 text-xs text-muted">{t("Make a gentle fist and measure from each fingertip to the palm crease. 0 = touches.", "Faites un poing doux et mesurez du bout de chaque doigt au pli de la paume. 0 = touche.")}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {FINGERS.map((f) => (
            <Field key={f} label={fingerName(f)}>
              <NumberInput min={0} max={15} step={0.1} value={m.tipToPalm[f]} onChange={(v) => set("tipToPalm", { ...m.tipToPalm, [f]: v })} placeholder="—" />
            </Field>
          ))}
        </div>
        <div className="mt-3 text-sm font-medium">{t("Thumb can touch the fingertip of…", "Le pouce peut toucher le bout de…")}</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {FINGERS.map((f) => (
            <button key={f} type="button" aria-pressed={m.thumbOpposition[f]} onClick={() => {
              const thumbOpposition = { ...m.thumbOpposition, [f]: !m.thumbOpposition[f] };
              onChange({ ...m, thumbOpposition, thumbChecked: Object.values(thumbOpposition).some(Boolean) || undefined });
            }} className={cn("h-10 rounded-[var(--radius-sm)] border px-4 text-sm font-medium", m.thumbOpposition[f] ? "border-accent bg-accent-soft text-accent" : "border-border")}>
              {fingerName(f)}
            </button>
          ))}
          <button type="button" aria-pressed={thumbReachCount(m) === 0} onClick={() => onChange({ ...m, thumbOpposition: { index: false, middle: false, ring: false, little: false }, thumbChecked: thumbReachCount(m) === 0 ? undefined : true })} className={cn("h-10 rounded-[var(--radius-sm)] border px-4 text-sm font-medium", thumbReachCount(m) === 0 ? "border-accent bg-accent-soft text-accent" : "border-border")}>
            {t("None", "Aucun")}
          </button>
        </div>
        <p className="mt-1.5 text-xs text-muted">{t("Leave blank if you did not check.", "Laissez vide si vous n'avez pas vérifié.")}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Field label={t("Individual finger movement limitation", "Limitation du mouvement individuel des doigts")}>
            <LevelPicker value={m.individualFingerMovement} onChange={(v) => set("individualFingerMovement", v as Level | null)} />
          </Field>
          <Field label={t("Finger stiffness", "Raideur des doigts")}>
            <LevelPicker value={m.fingerStiffness} onChange={(v) => set("fingerStiffness", v as Level | null)} />
          </Field>
        </div>
      </section>

      <section>
        <h3 className="mb-2 font-semibold">{t("Wrist & forearm", "Poignet et avant-bras")}</h3>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {angle("wristFlexion", t("Flexion", "Flexion"))}
          {angle("wristExtension", t("Extension", "Extension"))}
          {angle("radialDeviation", t("Radial deviation", "Incl. radiale"))}
          {angle("ulnarDeviation", t("Ulnar deviation", "Incl. ulnaire"))}
          {angle("pronation", t("Pronation", "Pronation"))}
          {angle("supination", t("Supination", "Supination"))}
        </div>
      </section>
      <Field label={t("Notes", "Notes")}>
        <Textarea value={m.notes} onChange={(e) => set("notes", e.target.value)} />
      </Field>
    </div>
  );
}

function MediaThumb({ item, onDelete }: { item: MediaItem; onDelete: () => void }) {
  const { t, lang } = usePrefs();
  const [url, setUrl] = useState("");
  const [reveal, setReveal] = useState(false);
  useEffect(() => {
    const u = URL.createObjectURL(item.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [item.blob]);
  return (
    <figure className="card overflow-hidden p-0">
      <div className="relative aspect-square bg-surface-2">
        {url &&
          (item.kind === "video" ? (
            <video src={url} controls={reveal} className={cn("h-full w-full object-cover", !reveal && "blur-xl")} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={item.view} className={cn("h-full w-full object-cover transition", !reveal && "blur-xl")} />
          ))}
        {!reveal && (
          <button type="button" onClick={() => setReveal(true)} className="absolute inset-0 flex flex-col items-center justify-center gap-1 text-sm font-medium">
            <Eye size={20} /> {t("Tap to reveal", "Toucher pour afficher")}
          </button>
        )}
      </div>
      <figcaption className="flex items-center gap-1 p-2 text-xs">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{item.view || "—"}</div>
          <div className="text-muted">{formatDate(item.date, lang)}</div>
        </div>
        {reveal && (
          <Button size="icon" variant="ghost" aria-label={t("Hide", "Masquer")} onClick={() => setReveal(false)}>
            <EyeOff size={15} />
          </Button>
        )}
        <Button size="icon" variant="ghost" aria-label={t("Delete", "Supprimer")} onClick={onDelete}>
          <Trash2 size={15} />
        </Button>
      </figcaption>
    </figure>
  );
}

function PhotoLog() {
  const { t } = usePrefs();
  const items = useLiveQuery(() => getDB().media.orderBy("date").reverse().toArray(), []);
  const [view, setView] = useState("");
  const [date, setDate] = useState(todayISO());
  const add = async (files: FileList | null) => {
    if (!files) return;
    for (const f of Array.from(files)) {
      await getDB().media.add({ date, kind: f.type.startsWith("video") ? "video" : "photo", view, mime: f.type, blob: f, note: "" });
    }
  };
  return (
    <div className="space-y-4">
      <Card>
        <div className="mb-3 flex items-start gap-2 text-sm">
          <Lock size={16} className="mt-0.5 shrink-0 text-accent" />
          <span>
            {t("Photos and videos are stored only on this device, blurred until you tap them, and excluded from backups unless you choose to include them. They are for visual comparison only — measurements taken from them are not medically accurate.", "Les photos et vidéos sont stockées uniquement sur cet appareil, floutées jusqu'à ce que vous les touchiez, et exclues des sauvegardes sauf si vous choisissez de les inclure. Elles servent uniquement à la comparaison visuelle — les mesures prises dessus ne sont pas précises médicalement.")}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
          <Field label={t("View (e.g. fist – side, wrist extension)", "Vue (ex. poing – profil, extension du poignet)")}>
            <Input value={view} onChange={(e) => setView(e.target.value)} />
          </Field>
          <Field label={t("Date", "Date")}>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <label className="press inline-flex h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-text px-5 font-semibold text-on-text">
            <Camera size={18} /> {t("Add photo/video", "Ajouter")}
            <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
          </label>
        </div>
      </Card>
      {items && items.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((m) => (
            <MediaThumb key={m.id} item={m} onDelete={async () => { if (confirm(t("Delete this file permanently?", "Supprimer définitivement ce fichier ?"))) await getDB().media.delete(m.id!); }} />
          ))}
        </div>
      ) : (
        <Empty icon={<Camera size={28} />} title={t("No photos yet", "Aucune photo")}>
          {t("Use the same view, distance and lighting each time to compare more fairly.", "Utilisez la même vue, distance et lumière à chaque fois pour mieux comparer.")}
        </Empty>
      )}
    </div>
  );
}
