"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { CheckIcon, LockIcon, PencilIcon, Trash2Icon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { Field } from "@/components/field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { keepFormValues } from "@/lib/keep-form-values";
import type { AppSettings, LedgerCategory } from "@/lib/types";
import { addCategory, deleteCategory, renameCategory, saveGst } from "./money-actions";

export function GstForm({ settings }: { settings: AppSettings }) {
  const [state, action, pending] = useActionState(saveGst, undefined);
  const [on, setOn] = useState(settings.gst_enabled);
  useEffect(() => {
    if (state?.ok) toast.success("Saved");
  }, [state?.ok]);
  return (
    <form action={action} onSubmit={keepFormValues(action)} className="flex flex-col gap-4">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="gst_enabled" checked={on} onChange={(e) => setOn(e.target.checked)} className="mt-0.5 size-4" />
        <span>
          <span className="font-medium">We&apos;re registered for GST/HST</span>
          <span className="block text-muted-foreground">
            Shows GST fields on income and expense entries, so you can track GST collected vs paid.
          </span>
        </span>
      </label>
      {on && (
        <Field label="Rate (%)" htmlFor="gst_rate" hint="5 for GST only. HST provinces: 13 (ON), 15 (NS, NB, NL, PE).">
          <Input id="gst_rate" name="gst_rate" inputMode="decimal" defaultValue={String(settings.gst_rate)} className="w-28" />
        </Field>
      )}
      {!on && <input type="hidden" name="gst_rate" value={String(settings.gst_rate)} />}
      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <Button type="submit" variant="outline" disabled={pending} className="w-fit">{pending ? "Saving…" : "Save"}</Button>
    </form>
  );
}

export function CategoriesEditor({ categories }: { categories: LedgerCategory[] }) {
  const [state, action, pending] = useActionState(addCategory, undefined);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      toast.success("Category added");
      ref.current?.reset();
    }
  }, [state?.ok]);

  return (
    <div className="flex flex-col gap-5">
      {(["income", "expense"] as const).map((kind) => (
        <section key={kind}>
          <h3 className="mb-1 text-sm font-medium">{kind === "income" ? "Income" : "Expenses"}</h3>
          <ul className="flex flex-col divide-y rounded-lg border">
            {categories.filter((c) => c.kind === kind).map((c) => <CategoryRow key={c.id} category={c} />)}
          </ul>
        </section>
      ))}
      <form ref={ref} action={action} onSubmit={keepFormValues(action)} className="flex flex-wrap items-end gap-2">
        <Field label="New category" htmlFor="cat_name">
          <Input id="cat_name" name="name" placeholder="e.g. Photography" required />
        </Field>
        <NativeSelect name="kind" defaultValue="expense" aria-label="Income or expense" className="w-36">
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </NativeSelect>
        <Button type="submit" disabled={pending}>Add</Button>
        {state?.error && <p className="w-full text-sm text-destructive">{state.error}</p>}
      </form>
    </div>
  );
}

function CategoryRow({ category }: { category: LedgerCategory }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(category.name);
  const [pending, start] = useTransition();
  return (
    <li className="flex items-center gap-2 px-3 py-1.5 text-sm">
      {editing ? (
        <Input value={name} onChange={(e) => setName(e.target.value)} className="h-8" autoFocus aria-label="Category name" />
      ) : (
        <span className="flex-1">
          {category.name}
          {category.system_key && (
            <Badge variant="outline" className="ml-2 font-normal" title="Filled in automatically by orders or restocks">
              <LockIcon /> automatic
            </Badge>
          )}
          {!category.affects_profit && (
            <span className="ml-2 text-xs text-muted-foreground">(not counted against profit)</span>
          )}
        </span>
      )}
      {editing ? (
        <>
          <Button size="icon-sm" variant="ghost" aria-label="Save name" disabled={pending}
            onClick={() => start(async () => {
              const r = await renameCategory(category.id, name);
              if (r?.error) toast.error(r.error);
              else setEditing(false);
            })}>
            <CheckIcon />
          </Button>
          <Button size="icon-sm" variant="ghost" aria-label="Cancel" onClick={() => { setName(category.name); setEditing(false); }}>
            <XIcon />
          </Button>
        </>
      ) : (
        <>
          <Button size="icon-sm" variant="ghost" aria-label={`Rename ${category.name}`} onClick={() => setEditing(true)}>
            <PencilIcon />
          </Button>
          {!category.system_key && (
            <Button size="icon-sm" variant="ghost" aria-label={`Delete ${category.name}`} disabled={pending}
              onClick={() => {
                if (!confirm(`Delete the category “${category.name}”?`)) return;
                start(async () => {
                  const r = await deleteCategory(category.id);
                  if (r?.error) toast.error(r.error);
                });
              }}>
              <Trash2Icon />
            </Button>
          )}
        </>
      )}
    </li>
  );
}
