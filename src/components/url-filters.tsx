"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";

export type FilterDef = {
  key: string;
  label: string;
  options: { value: string; label: string }[];
  /** Text shown for the empty choice, e.g. "All statuses". Omit to force a choice. */
  all?: string;
  defaultValue?: string;
};

/** Generic search box + dropdown filters stored in the page address (bookmarkable, shareable). */
export function UrlFilters({ placeholder, filters }: { placeholder: string; filters: FilterDef[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = useTransition();

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    start(() => router.replace(`${pathname}?${next.toString()}`));
  }
  const active = ["q", ...filters.map((f) => f.key)].some((k) => params.get(k));

  return (
    <div className="mb-4 flex flex-col gap-2" data-pending={pending || undefined}>
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          set("q", String(new FormData(e.currentTarget).get("q") ?? "").trim());
        }}
      >
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          name="q"
          type="search"
          placeholder={placeholder}
          defaultValue={params.get("q") ?? ""}
          className="pl-8"
          onChange={(e) => e.target.value === "" && set("q", "")}
        />
      </form>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {filters.map((f) => (
          <NativeSelect
            key={f.key}
            aria-label={f.label}
            value={params.get(f.key) ?? f.defaultValue ?? ""}
            onChange={(e) => set(f.key, e.target.value === f.defaultValue ? "" : e.target.value)}
          >
            {f.all !== undefined && <option value="">{f.all}</option>}
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </NativeSelect>
        ))}
      </div>
      {active && (
        <Button variant="ghost" size="sm" className="w-fit" onClick={() => start(() => router.replace(pathname))}>
          <XIcon /> Clear filters
        </Button>
      )}
    </div>
  );
}
