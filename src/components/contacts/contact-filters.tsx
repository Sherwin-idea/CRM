"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { SearchIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import {
  CONTACT_STATUSES,
  CONTACT_STATUS_LABELS,
  CONTACT_TYPES,
  CONTACT_TYPE_LABELS,
  type Profile,
} from "@/lib/types";

/** Search box + filter dropdowns. Everything lives in the URL, so filtered views can be bookmarked. */
export function ContactFilters({ people, tags }: { people: Profile[]; tags: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function set(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    startTransition(() => router.replace(`${pathname}?${next.toString()}`));
  }

  const hasFilters = ["q", "type", "status", "owner", "tag"].some((k) => params.get(k));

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
          placeholder="Search name, email or company…"
          defaultValue={params.get("q") ?? ""}
          className="pl-8"
          onChange={(e) => {
            if (e.target.value === "") set("q", "");
          }}
        />
      </form>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <NativeSelect aria-label="Type" value={params.get("type") ?? ""} onChange={(e) => set("type", e.target.value)}>
          <option value="">All types</option>
          {CONTACT_TYPES.map((t) => (
            <option key={t} value={t}>{CONTACT_TYPE_LABELS[t]}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Status" value={params.get("status") ?? ""} onChange={(e) => set("status", e.target.value)}>
          <option value="">All statuses</option>
          {CONTACT_STATUSES.map((s) => (
            <option key={s} value={s}>{CONTACT_STATUS_LABELS[s]}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Owner" value={params.get("owner") ?? ""} onChange={(e) => set("owner", e.target.value)}>
          <option value="">Any owner</option>
          {people.map((p) => (
            <option key={p.id} value={p.id}>{p.display_name}</option>
          ))}
          <option value="none">Nobody</option>
        </NativeSelect>
        <NativeSelect aria-label="Tag" value={params.get("tag") ?? ""} onChange={(e) => set("tag", e.target.value)}>
          <option value="">Any tag</option>
          {tags.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </NativeSelect>
        <NativeSelect aria-label="Sort" value={params.get("sort") ?? "name"} onChange={(e) => set("sort", e.target.value)}>
          <option value="name">Sort: Name</option>
          <option value="recent">Sort: Recently updated</option>
          <option value="newest">Sort: Newest</option>
        </NativeSelect>
      </div>
      {hasFilters && (
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          onClick={() => startTransition(() => router.replace(pathname))}
        >
          <XIcon /> Clear filters
        </Button>
      )}
    </div>
  );
}
