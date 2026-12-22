"use client";
// Recharts wrappers. One y-axis per chart, fixed series colour order, legend for ≥2 series,
// hover tooltip, recessive grid, and a "table view" for accessibility.

import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useState } from "react";
import { usePrefs } from "@/lib/prefs";
import { shortDate } from "@/lib/dates";

export const SERIES = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)"];

export interface Series {
  key: string;
  label: string;
  dashed?: boolean;
}

const axisProps = { stroke: "var(--muted)", fontSize: 11, tickLine: false, axisLine: false } as const;

function ChartTooltip({ active, payload, label, unit, lang }: { active?: boolean; payload?: { name: string; value: number | null; color: string }[]; label?: string; unit?: string; lang: "en" | "fr" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[var(--radius-sm)] border border-border bg-surface px-3 py-2 text-xs shadow-lg">
      <div className="mb-1 font-medium text-text">{label && /^\d{4}-\d\d-\d\d$/.test(label) ? shortDate(label, lang) : label}</div>
      {payload.map((p) => (
        <div key={p.name} className="flex items-center gap-2 text-text">
          <span className="h-2 w-2 rounded-full" style={{ background: p.color }} />
          <span className="text-muted">{p.name}</span>
          <span className="tabular ml-auto font-semibold">
            {p.value ?? "—"}
            {p.value != null && unit ? ` ${unit}` : ""}
          </span>
        </div>
      ))}
    </div>
  );
}

function TableView({ data, series, xKey, unit }: { data: Record<string, unknown>[]; series: Series[]; xKey: string; unit?: string }) {
  const { lang } = usePrefs();
  return (
    <div className="max-h-64 overflow-auto rounded-[var(--radius-sm)] border border-border">
      <table className="tabular w-full text-left text-xs">
        <thead className="sticky top-0 bg-surface-2">
          <tr>
            <th className="px-3 py-2 font-medium">{xKey === "date" ? (lang === "fr" ? "Date" : "Date") : ""}</th>
            {series.map((s) => (
              <th key={s.key} className="px-3 py-2 font-medium">
                {s.label}
                {unit ? ` (${unit})` : ""}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((d, i) => (
            <tr key={i} className="border-t border-border">
              <td className="px-3 py-1.5">{xKey === "date" ? shortDate(String(d[xKey]), lang) : String(d[xKey])}</td>
              {series.map((s) => (
                <td key={s.key} className="px-3 py-1.5">
                  {(d[s.key] as number | null) ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TrendChart({
  data,
  series,
  xKey = "date",
  unit,
  yDomain,
  height = 220,
  reference,
  emptyText,
}: {
  data: Record<string, unknown>[];
  series: Series[];
  xKey?: string;
  unit?: string;
  yDomain?: [number | "auto", number | "auto"];
  height?: number;
  reference?: { y: number; label: string };
  emptyText?: string;
}) {
  const { lang, t } = usePrefs();
  const [table, setTable] = useState(false);
  const hasData = data.some((d) => series.some((s) => d[s.key] != null));
  if (!hasData) return <div className="flex h-32 items-center justify-center rounded-[var(--radius-sm)] bg-surface-2 text-sm text-muted">{emptyText ?? t("No data yet", "Pas encore de données")}</div>;
  return (
    <div>
      {table ? (
        <TableView data={data} series={series} xKey={xKey} unit={unit} />
      ) : (
        <div style={{ height }} className="-ml-3">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey={xKey} {...axisProps} tickFormatter={(v) => (xKey === "date" ? shortDate(v, lang) : v)} minTickGap={24} />
              <YAxis {...axisProps} width={34} domain={yDomain ?? ["auto", "auto"]} allowDecimals={false} />
              {reference && <ReferenceLine y={reference.y} stroke="var(--muted)" strokeDasharray="4 4" label={{ value: reference.label, fill: "var(--muted)", fontSize: 10, position: "insideTopRight" }} />}
              <Tooltip content={<ChartTooltip unit={unit} lang={lang} />} cursor={{ stroke: "var(--muted)", strokeDasharray: "3 3" }} />
              {series.length > 1 && <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--muted)" }} />}
              {series.map((s, i) => (
                <Line key={s.key} type="monotone" dataKey={s.key} name={s.label} stroke={SERIES[i % SERIES.length]} strokeWidth={2} strokeDasharray={s.dashed ? "5 4" : undefined} dot={{ r: 3, strokeWidth: 0, fill: SERIES[i % SERIES.length] }} activeDot={{ r: 5, stroke: "var(--surface)", strokeWidth: 2 }} connectNulls isAnimationActive={false} />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
      <button type="button" onClick={() => setTable((x) => !x)} className="mt-1 text-xs font-medium text-muted underline-offset-2 hover:text-text hover:underline">
        {table ? t("Show chart", "Afficher le graphique") : t("Show as table", "Afficher en tableau")}
      </button>
    </div>
  );
}

export function BarsChart({ data, series, xKey, unit, height = 200, yDomain, xFormatter }: { data: Record<string, unknown>[]; series: Series[]; xKey: string; unit?: string; height?: number; yDomain?: [number, number | "auto"]; xFormatter?: (v: string) => string }) {
  const { lang, t } = usePrefs();
  const [table, setTable] = useState(false);
  const hasData = data.some((d) => series.some((s) => d[s.key] != null));
  if (!hasData) return <div className="flex h-32 items-center justify-center rounded-[var(--radius-sm)] bg-surface-2 text-sm text-muted">{t("No data yet", "Pas encore de données")}</div>;
  return (
    <div>
      {table ? (
        <TableView data={data} series={series} xKey={xKey} unit={unit} />
      ) : (
        <div style={{ height }} className="-ml-3">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }} barGap={2}>
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis dataKey={xKey} {...axisProps} tickFormatter={xFormatter} minTickGap={8} />
              <YAxis {...axisProps} width={34} domain={yDomain ?? [0, "auto"]} allowDecimals={false} />
              <Tooltip content={<ChartTooltip unit={unit} lang={lang} />} cursor={{ fill: "var(--surface-2)" }} />
              {series.length > 1 && <Legend itemSorter={null} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12, color: "var(--muted)" }} />}
              {series.map((s, i) => (
                <Bar key={s.key} dataKey={s.key} name={s.label} fill={SERIES[i % SERIES.length]} radius={[4, 4, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
      <button type="button" onClick={() => setTable((x) => !x)} className="mt-1 text-xs font-medium text-muted underline-offset-2 hover:text-text hover:underline">
        {table ? t("Show chart", "Afficher le graphique") : t("Show as table", "Afficher en tableau")}
      </button>
    </div>
  );
}
