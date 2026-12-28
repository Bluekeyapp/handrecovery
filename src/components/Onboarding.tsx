"use client";
import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { LogoMark } from "./Logo";
import { startProfile } from "@/lib/db";
import { importBackup, validateBackup } from "@/lib/backup";
import type { Side } from "@/lib/types";
import { Button, Field, Segmented } from "./ui";

/** Shown on an empty phone only: restore a backup, or say which hand and start. */
export function Onboarding() {
  const [hand, setHand] = useState<Side | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const file = useRef<HTMLInputElement>(null);

  const restore = async (f: File) => {
    setError("");
    setBusy(true);
    try {
      const json: unknown = JSON.parse(await f.text());
      if (!validateBackup(json)) throw new Error();
      await importBackup(json);
    } catch {
      setError("Ce fichier n'a pas pu être restauré. Choisissez une sauvegarde HandRecovery (.json).");
    }
    setBusy(false);
  };

  return (
    <div className="fixed inset-0 z-[70] overflow-y-auto bg-bg" role="dialog" aria-modal="true" aria-labelledby="ob-title">
      <div className="animate-rise mx-auto max-w-[560px] edge-x pt-[calc(var(--top-strip)+16px)] pb-[calc(var(--safe-bottom)+28px)]">
        <div className="flex items-center gap-2.5 text-[1.3rem] font-bold tracking-[-0.03em]">
          <LogoMark className="h-8 w-8" />
          <span>
            Hand<span className="text-accent">Recovery</span>
          </span>
        </div>
        <h2 id="ob-title" className="mt-8 text-[2.3rem] leading-[1.02] font-bold">
          Votre compagnon de <span className="serif">rééducation</span>
        </h2>
        <div className="mt-8">
          <Field label="Quelle main rééduquez-vous ?">
            <Segmented value={hand} onChange={setHand} ariaLabel="Main" options={[{ value: "left", label: "Main gauche" }, { value: "right", label: "Main droite" }]} />
          </Field>
        </div>
        <Button className="mt-6 w-full" size="lg" variant="accent" disabled={!hand || busy} onClick={() => hand && startProfile(hand)}>
          Commencer
        </Button>
        <Button variant="outline" className="mt-3 w-full" disabled={busy} onClick={() => file.current?.click()}>
          <Upload size={16} /> Restaurer une sauvegarde
        </Button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          tabIndex={-1}
          aria-label="Fichier de sauvegarde"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) restore(f);
          }}
        />
        {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
      </div>
    </div>
  );
}
