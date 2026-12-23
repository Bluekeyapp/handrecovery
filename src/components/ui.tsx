"use client";
// Small shadcn-style UI primitives, styled with Tailwind and the app's CSS tokens.

import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { X } from "lucide-react";
import { createPortal } from "react-dom";
import { Children, createContext, isValidElement, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { usePrefs } from "@/lib/prefs";
import type { Level } from "@/lib/types";

/** Joins class names; later Tailwind utilities override conflicting earlier ones (e.g. w-32 over w-full). */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// ---------------------------------------------------------------------------
// Buttons follow Elo Fitness: pill-shaped, ink (near-black) by default, dark green for the main action.
type BtnVariant = "primary" | "accent" | "secondary" | "ghost" | "danger" | "outline" | "light";
export function Button({
  variant = "primary",
  size = "md",
  className,
  ...p
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: BtnSize }) {
  return <button {...p} className={btnClass(variant, size, className)} />;
}

type BtnSize = "sm" | "md" | "lg" | "icon";
export function btnClass(variant: BtnVariant = "primary", size: BtnSize = "md", className?: string) {
  return cn(
    "press inline-flex items-center justify-center gap-2 rounded-full font-semibold tracking-[-0.01em] transition-colors select-none disabled:opacity-40 disabled:cursor-not-allowed",
    size === "sm" && "h-10 px-4 text-sm",
    size === "md" && "h-12 px-5 text-[15px]",
    size === "lg" && "h-[54px] px-6 text-base",
    size === "icon" && "h-11 w-11",
    variant === "primary" && "bg-text text-on-text shadow-[0_8px_20px_-10px_rgb(15_30_22/0.45)]",
    variant === "accent" && "bg-accent-fill text-accent-text shadow-[0_10px_24px_-12px_color-mix(in_srgb,var(--accent-fill)_80%,transparent)]",
    variant === "light" && "bg-white text-[#131a16]",
    variant === "secondary" && "bg-accent-soft text-accent-strong",
    variant === "outline" && "border border-border bg-surface text-text",
    variant === "ghost" && "text-text hover:bg-surface-2",
    variant === "danger" && "bg-danger text-white dark:text-[#131a16]",
    className,
  );
}

export function Card({ className, children, ...p }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...p} className={cn("card p-4", className)}>
      {children}
    </div>
  );
}

export function CardTitle({ children, icon, action, className }: { children: ReactNode; icon?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex items-center justify-between gap-2", className)}>
      <h2 className="flex items-center gap-2 text-[1.05rem] font-bold">
        {icon && <span className="text-accent">{icon}</span>}
        {children}
      </h2>
      {action}
    </div>
  );
}

/** Elo "section-title": bold heading on the page background with a muted note on the right. */
export function SectionTitle({ children, note, className }: { children: ReactNode; note?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-3 flex items-baseline justify-between gap-3", className)}>
      <h2 className="text-[1.2rem] font-bold">{children}</h2>
      {note && <span className="text-[0.85rem] text-muted">{note}</span>}
    </div>
  );
}

type Tone = "neutral" | "accent" | "ok" | "warn" | "danger" | "info";
const toneCls: Record<Tone, string> = {
  neutral: "bg-surface-2 text-muted",
  accent: "bg-accent-soft text-accent-strong",
  ok: "bg-ok-soft text-ok",
  warn: "bg-warn-soft text-warn",
  danger: "bg-danger-soft text-danger",
  info: "bg-info-soft text-info",
};
const toneText: Record<Tone, string> = {
  neutral: "text-text",
  accent: "text-accent-strong",
  ok: "text-ok",
  warn: "text-warn",
  danger: "text-danger",
  info: "text-info",
};
export function Badge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-[0.04em] whitespace-nowrap", toneCls[tone], className)}>{children}</span>;
}

export function Notice({ tone = "info", icon, title, children, className, action }: { tone?: Tone; icon?: ReactNode; title?: ReactNode; children?: ReactNode; className?: string; action?: ReactNode }) {
  return (
    <div role={tone === "danger" ? "alert" : undefined} className={cn("flex gap-3 rounded-[var(--radius-sm)] border p-3.5 text-sm", toneCls[tone], tone === "warn" ? "border-warn-border" : "border-transparent", className)}>
      {icon && <div className="mt-0.5 shrink-0">{icon}</div>}
      <div className="min-w-0 flex-1 text-text">
        {title && <div className={cn("font-bold", toneText[tone])}>{title}</div>}
        {children && <div className="mt-0.5 leading-relaxed text-text/90">{children}</div>}
        {action && <div className="mt-2">{action}</div>}
      </div>
    </div>
  );
}


export function SampleBadge() {
  const { t } = usePrefs();
  return <Badge tone="warn">{t("Sample", "Exemple")}</Badge>;
}

// ---------------------------------------------------------------------------
/** True when the only child is a single text-entry control, which a wrapping <label> can name. */
function isSingleControl(children: ReactNode) {
  const arr = Children.toArray(children);
  if (arr.length !== 1 || !isValidElement(arr[0])) return false;
  const type = arr[0].type;
  return type === "input" || type === "select" || type === "textarea" || type === Input || type === Select || type === Textarea || type === NumberInput;
}

/**
 * Labelled form row. Wraps single inputs in a <label>; groups of buttons (pain scale, segmented
 * choices) get role="group" instead, because a <label> would forward clicks to the first button.
 */
export function Field({ label, hint, children, className }: { label: ReactNode; hint?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId();
  if (isSingleControl(children)) {
    return (
      <label className={cn("block", className)}>
        <span className="mb-1.5 block text-sm font-medium">{label}</span>
        {children}
        {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
      </label>
    );
  }
  return (
    <div role="group" aria-labelledby={id} className={cn("block", className)}>
      <span id={id} className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </div>
  );
}

const inputCls = "w-full rounded-[var(--radius-sm)] border border-border bg-surface px-3.5 font-medium text-text placeholder:font-normal placeholder:text-muted/80 focus:border-accent focus:outline-none";
export function Input({ className, ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cn(inputCls, "h-12", className)} />;
}
export function Textarea({ className, ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cn(inputCls, "min-h-[88px] py-2.5", className)} />;
}
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...p} className={cn(inputCls, "h-12", className)}>
      {children}
    </select>
  );
}

export function NumberInput({ value, onChange, min, max, step, placeholder, className, ...rest }: { value: number | null; onChange: (v: number | null) => void; min?: number; max?: number; step?: number; placeholder?: string; className?: string } & Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  return (
    <Input
      {...rest}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      placeholder={placeholder}
      className={cn("tabular", className)}
      value={value ?? ""}
      onChange={(e) => {
        const v = e.target.value;
        if (v === "") return onChange(null);
        const n = Number(v);
        // Ignore impossible values (e.g. 900° or a negative weight) instead of storing them.
        if (Number.isNaN(n) || (max != null && n > max) || (min != null && min >= 0 && n < 0)) return;
        onChange(n);
      }}
    />
  );
}

export function Switch({ checked, onChange, label, description, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: ReactNode; description?: ReactNode; disabled?: boolean }) {
  const id = useId();
  return (
    <div className={cn("flex items-start justify-between gap-4 py-2", disabled && "opacity-50")}>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <div id={`${id}-label`} className="text-[15px] font-medium">{label}</div>
        {description && <div className="text-xs text-muted">{description}</div>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn("relative mt-0.5 h-7 w-12 shrink-0 rounded-full transition-colors", checked ? "bg-accent-fill" : "bg-muted/45")}
      >
        <span className={cn("absolute left-0 top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform", checked ? "translate-x-[22px]" : "translate-x-0.5")} />
      </button>
    </div>
  );
}

export function Segmented<T extends string | number>({ value, options, onChange, size = "md", ariaLabel, even }: { even?: boolean; value: T | null; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: "sm" | "md"; ariaLabel?: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} className={cn("gap-1 rounded-[var(--radius)] border border-border bg-surface p-1", even ? "grid grid-cols-4" : "flex flex-wrap")}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            "flex-1 rounded-full font-bold transition-colors",
            even ? "min-w-0 px-0.5" : "min-w-fit px-3.5",
            size === "sm" ? "h-9 text-sm" : "h-10 text-[0.92rem]",
            value === o.value ? "bg-text text-on-text" : "text-muted hover:text-text",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function painColor(v: number): string {
  if (v <= 3) return "var(--ok)";
  if (v <= 6) return "var(--chart-3)";
  return "var(--danger)";
}

/** 0–10 numeric rating scale with large touch targets. */
export function PainScale({ value, onChange, label }: { value: number | null; onChange: (v: number | null) => void; label?: string }) {
  const { t } = usePrefs();
  return (
    <div>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-11 gap-1">
        {Array.from({ length: 11 }, (_, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={value === i}
            aria-label={`${i}`}
            onClick={() => onChange(value === i ? null : i)}
            className={cn("tabular h-11 rounded-[10px] border text-sm font-bold transition-all", value === i ? "scale-105 border-transparent text-white dark:text-[#131a16]" : "border-border bg-surface hover:bg-surface-2")}
            style={value === i ? { background: painColor(i) } : undefined}
          >
            {i}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-muted">
        <span>{t("No pain", "Aucune douleur")}</span>
        <span>{t("Worst imaginable", "Pire imaginable")}</span>
      </div>
    </div>
  );
}

export function levelLabel(v: Level | null, t: (en: string, fr: string) => string): string {
  if (v == null) return "—";
  return [t("None", "Aucun"), t("Mild", "Léger"), t("Moderate", "Modéré"), t("Severe", "Sévère")][v];
}

export function LevelPicker({ value, onChange, ariaLabel }: { value: Level | null; onChange: (v: Level | null) => void; ariaLabel?: string }) {
  const { t } = usePrefs();
  return (
    <Segmented<Level>
      ariaLabel={ariaLabel}
      size="sm"
      even
      value={value}
      onChange={(v) => onChange(v === value ? null : v)}
      options={([0, 1, 2, 3] as Level[]).map((v) => ({ value: v, label: levelLabel(v, t) }))}
    />
  );
}

// ---------------------------------------------------------------------------
export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const { t } = usePrefs();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    setTimeout(() => ref.current?.focus(), 10);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  // Portal to <body> so an animated/transformed ancestor never becomes the containing block.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true">
      <div className="sheet-dim absolute inset-0 bg-[#08110c]/50 backdrop-blur-[3px]" onClick={onClose} />
      <div
        ref={ref}
        tabIndex={-1}
        className={cn("animate-in relative flex max-h-[min(92dvh,calc(100dvh-var(--top-strip)-8px))] w-full flex-col rounded-t-[28px] border border-border bg-surface shadow-[var(--shadow-lg)] outline-none sm:rounded-[28px]", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}
      >
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="text-xl font-bold">{title}</h2>
          <Button variant="outline" size="icon" onClick={onClose} aria-label={t("Close", "Fermer")}>
            <X size={20} />
          </Button>
        </div>
        <div className={cn("overflow-y-auto overscroll-contain px-5 pt-4", footer ? "pb-4" : "pb-[calc(16px+var(--safe-bottom))]")}>{children}</div>
        {footer && <div className="safe-bottom flex flex-wrap justify-end gap-2 border-t border-border px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

export function Tabs<T extends string>({ value, onChange, tabs }: { value: T; onChange: (v: T) => void; tabs: { value: T; label: ReactNode }[] }) {
  return (
    <div role="tablist" className="no-print -mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1">
      {tabs.map((tb) => (
        <button
          key={tb.value}
          role="tab"
          aria-selected={value === tb.value}
          onClick={() => onChange(tb.value)}
          className={cn("h-11 shrink-0 rounded-full border px-4 text-sm font-semibold transition-colors", value === tb.value ? "border-text bg-text text-on-text" : "border-border bg-surface text-muted hover:text-text")}
        >
          {tb.label}
        </button>
      ))}
    </div>
  );
}

/** Elo page head: large tight title, optional italic serif accent word, muted subtitle. */
export function PageHeader({ title, accent, subtitle, action }: { title: ReactNode; accent?: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-5">
      <h1 className="text-[2.1rem] leading-[1.05] font-bold">
        {title}
        {accent && (
          <>
            {" "}
            <span className="serif">{accent}</span>
          </>
        )}
      </h1>
      {subtitle && <p className="mt-1.5 text-muted">{subtitle}</p>}
      {action && <div className="mt-4 flex flex-wrap gap-2">{action}</div>}
    </header>
  );
}

export function Stat({ label, value, sub, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: Tone }) {
  return (
    <div className="min-w-0">
      <div className="text-[0.78rem] text-muted">{label}</div>
      <div className={cn("tabular mt-0.5 text-[1.45rem] font-bold tracking-[-0.03em]", tone && toneText[tone])}>{value}</div>
      {sub && <div className="mt-0.5 text-xs text-muted">{sub}</div>}
    </div>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-[var(--radius)] border border-dashed border-border px-4 py-8 text-center">
      {icon && <div className="mb-2 text-muted">{icon}</div>}
      <div className="font-bold">{title}</div>
      {children && <div className="mt-1 max-w-sm text-sm text-muted">{children}</div>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Toasts
const ToastCtx = createContext<(msg: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msgs, setMsgs] = useState<{ id: number; msg: string }[]>([]);
  const push = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setMsgs((m) => [...m, { id, msg }]);
    setTimeout(() => setMsgs((m) => m.filter((x) => x.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(var(--top-strip)+10px)] z-[60] flex flex-col items-center gap-2 px-4">
        {msgs.map((m) => (
          <div key={m.id} className="animate-in rounded-full bg-text px-4 py-2.5 text-sm font-semibold text-on-text shadow-[var(--shadow-lg)]">
            {m.msg}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);
