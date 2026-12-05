"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
  type TooltipValueType,
} from "recharts";
import { formatMoney } from "@/lib/money";

// Palette: categorical slots 1–2 of the validated reference palette (blue, orange), checked for
// colour-blind separation in light and dark. Text always uses text colours, never series colours.
// Orange is a little under 3:1 on white, so every chart ships with a table view.
const C = {
  s1: "var(--viz-series-1)",
  s2: "var(--viz-series-2)",
  grid: "var(--viz-grid)",
  axis: "var(--viz-axis)",
  ink2: "var(--viz-ink-2)",
};

// Charts plot DOLLARS (so the axis picks friendly steps like $50, $100); the app stores cents.
const toDollars = <T extends Record<string, unknown>>(rows: T[], keys: (keyof T)[]) =>
  rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, Number(r[k]) / 100])) }));

/** Round axis ticks (steps of 1, 2, 2.5 or 5 × 10ⁿ) covering min…max, always including 0. */
function niceTicks(values: number[], count = 4): { ticks: number[]; domain: [number, number] } {
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  if (max === min) return { ticks: [0, 1], domain: [0, 1] };
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
  return { ticks, domain: [lo, hi] };
}

const compact = (dollars: number) => {
  const abs = Math.abs(dollars);
  const sign = dollars < 0 ? "−" : "";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${sign}$${(abs / 1_000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  return `${sign}$${abs.toFixed(0)}`;
};

const axisProps = {
  tick: { fill: C.ink2, fontSize: 12 },
  tickLine: false,
  axisLine: { stroke: C.axis },
} as const;

// Recharts' own value/name types for tooltip content.
type TipProps = TooltipContentProps<TooltipValueType, number | string>;

function TooltipBox({ active, payload, label }: TipProps) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border bg-popover px-3 py-2 text-xs shadow-md">
      <p className="mb-1 font-medium">{label}</p>
      {payload.map((p) => (
        <p key={String(p.dataKey)} className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: p.color }} aria-hidden />
          <span className="text-muted-foreground">{p.name}</span>
          <span className="ml-auto pl-3 font-medium tabular-nums">{formatMoney(Math.round(Number(p.value) * 100))}</span>
        </p>
      ))}
    </div>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <ul className="mb-2 flex flex-wrap gap-4 text-xs text-muted-foreground">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ backgroundColor: i.color }} aria-hidden /> {i.label}
        </li>
      ))}
    </ul>
  );
}

export type MonthPoint = { label: string; income: number; expenses: number; profit: number };

/** Grouped bars: income vs expenses per month. */
export function IncomeExpensesChart({ data }: { data: MonthPoint[] }) {
  const rows = toDollars(data, ["income", "expenses", "profit"]);
  const y = niceTicks(rows.flatMap((r) => [r.income, r.expenses]));
  return (
    <figure className="viz-root">
      <Legend items={[{ label: "Income", color: C.s1 }, { label: "Expenses", color: C.s2 }]} />
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} barGap={2} barCategoryGap="22%" margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis {...axisProps} axisLine={false} width={48} tickFormatter={compact} ticks={y.ticks} domain={y.domain} />
            <Tooltip content={TooltipBox} cursor={{ fill: "var(--viz-hover)" }} />
            <Bar dataKey="income" name="Income" fill={C.s1} radius={[4, 4, 0, 0]} maxBarSize={28} />
            <Bar dataKey="expenses" name="Expenses" fill={C.s2} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Income and expenses by month"
        columns={["Month", "Income", "Expenses", "Profit"]}
        rows={data.map((d) => [d.label, formatMoney(d.income), formatMoney(d.expenses), formatMoney(d.profit)])}
      />
    </figure>
  );
}

/** Single line: net profit per month, with a zero line. */
export function ProfitTrendChart({ data }: { data: MonthPoint[] }) {
  const rows = toDollars(data, ["income", "expenses", "profit"]);
  const y = niceTicks(rows.map((r) => r.profit));
  return (
    <figure className="viz-root">
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke={C.grid} />
            <XAxis dataKey="label" {...axisProps} />
            <YAxis {...axisProps} axisLine={false} width={48} tickFormatter={compact} ticks={y.ticks} domain={y.domain} />
            <ReferenceLine y={0} stroke={C.axis} />
            <Tooltip content={TooltipBox} cursor={{ stroke: C.axis, strokeWidth: 1 }} />
            <Line
              type="linear" // straight segments: a smoothed curve can dip below $0 between months and suggest a loss that never happened
              dataKey="profit"
              name="Net profit"
              stroke={C.s1}
              strokeWidth={2}
              dot={{ r: 4, fill: C.s1, stroke: "var(--background)", strokeWidth: 2 }}
              activeDot={{ r: 5, stroke: "var(--background)", strokeWidth: 2 }}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <DataTable
        caption="Net profit by month"
        columns={["Month", "Net profit"]}
        rows={data.map((d) => [d.label, formatMoney(d.profit)])}
      />
    </figure>
  );
}

/** Horizontal bars, one hue: spending per category (magnitude, labelled on the axis). */
export function CategoryChart({ data }: { data: { name: string; amount: number }[] }) {
  if (data.length === 0) return <p className="text-sm text-muted-foreground">No expenses in this period.</p>;
  const height = Math.max(120, data.length * 34 + 16);
  const rows = toDollars(data, ["amount"]);
  const x = niceTicks(rows.map((r) => r.amount));
  return (
    <figure className="viz-root">
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 0, right: 56, left: 0, bottom: 0 }} barCategoryGap="28%">
            <CartesianGrid horizontal={false} stroke={C.grid} />
            <XAxis type="number" {...axisProps} tickFormatter={compact} ticks={x.ticks} domain={x.domain} />
            <YAxis type="category" dataKey="name" {...axisProps} width={150} axisLine={{ stroke: C.axis }} />
            <Tooltip content={TooltipBox} cursor={{ fill: "var(--viz-hover)" }} />
            <Bar
              dataKey="amount"
              name="Spent"
              fill={C.s1}
              radius={[0, 4, 4, 0]}
              maxBarSize={22}
              label={{ position: "right", fill: "var(--viz-ink-2)", fontSize: 12, formatter: (v: unknown) => compact(Number(v)) }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <DataTable caption="Spending by category" columns={["Category", "Spent"]} rows={data.map((d) => [d.name, formatMoney(d.amount)])} />
    </figure>
  );
}

/** Collapsible table with the same numbers as the chart (screen readers, printing, colour-blind readers). */
function DataTable({ caption, columns, rows }: { caption: string; columns: string[]; rows: string[][] }) {
  return (
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground">Show as table</summary>
      <table className="mt-2 w-full text-left">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b text-xs text-muted-foreground">
            {columns.map((c, i) => (
              <th key={c} className={i ? "py-1 text-right font-medium" : "py-1 font-medium"}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]} className="border-b last:border-0">
              {r.map((cell, i) => (
                <td key={i} className={i ? "py-1 text-right tabular-nums" : "py-1"}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
