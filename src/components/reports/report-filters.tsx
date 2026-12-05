"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { RANGE_PRESETS } from "@/lib/report-range";

/** Period + person filters for reports, kept in the page address. */
export function ReportFilters({
  people,
  showUser,
  userNote,
  from,
  lastDay,
}: {
  people: { id: string; display_name: string }[];
  showUser: boolean;
  userNote?: string;
  from: string;
  lastDay: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();
  const range = params.get("range") ?? "ytd";

  function set(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    start(() => router.replace(`${pathname}?${next.toString()}`));
  }

  return (
    <div className="mb-5 flex flex-wrap items-end gap-2" data-pending={pending || undefined}>
      <label className="grid gap-1 text-xs text-muted-foreground">
        Period
        <NativeSelect
          value={range}
          onChange={(e) =>
            set(e.target.value === "custom" ? { range: "custom", from, to: lastDay } : { range: e.target.value, from: null, to: null })
          }
          className="w-44"
        >
          {RANGE_PRESETS.map((r) => (
            <option key={r.id} value={r.id}>{r.label}</option>
          ))}
        </NativeSelect>
      </label>
      {range === "custom" && (
        <>
          <label className="grid gap-1 text-xs text-muted-foreground">
            From
            <Input type="date" defaultValue={from} onChange={(e) => e.target.value && set({ from: e.target.value })} className="w-40" />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            To
            <Input type="date" defaultValue={lastDay} onChange={(e) => e.target.value && set({ to: e.target.value })} className="w-40" />
          </label>
        </>
      )}
      {showUser && (
        <label className="grid gap-1 text-xs text-muted-foreground">
          Person{userNote ? ` (${userNote})` : ""}
          <NativeSelect value={params.get("user") ?? ""} onChange={(e) => set({ user: e.target.value || null })} className="w-48">
            <option value="">Everyone</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>{p.display_name}</option>
            ))}
          </NativeSelect>
        </label>
      )}
      {pending && <span className="pb-2 text-xs text-muted-foreground">Updating…</span>}
    </div>
  );
}
