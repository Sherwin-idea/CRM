"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { PersonAvatar } from "@/components/person-avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { addProjectUpdate, deleteProjectUpdate } from "@/app/(app)/projects/actions";
import { formatDateTime } from "@/lib/dates";
import { keepFormValues } from "@/lib/keep-form-values";
import type { Profile, ProjectUpdate } from "@/lib/types";

/** "What's happened?" box plus the history of progress updates, newest first. */
export function UpdatesLog({ projectId, updates, people }: { projectId: string; updates: ProjectUpdate[]; people: Profile[] }) {
  const [state, action, pending] = useActionState(addProjectUpdate.bind(null, projectId), undefined);
  const ref = useRef<HTMLFormElement>(null);
  const byId = new Map(people.map((p) => [p.id, p]));
  useEffect(() => {
    if (state?.ok) ref.current?.reset();
  }, [state?.ok]);

  return (
    <div className="flex flex-col gap-5">
      <form ref={ref} action={action} onSubmit={keepFormValues(action)} className="flex flex-col gap-2">
        <label htmlFor="update_body" className="sr-only">Progress update</label>
        <Textarea id="update_body" name="body" rows={2} placeholder="What's happened? e.g. “Samples arrived — colours look great, photos booked for Friday.”" required />
        {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
        <Button type="submit" size="sm" disabled={pending} className="w-fit">{pending ? "Posting…" : "Post update"}</Button>
      </form>
      {updates.length === 0 ? (
        <p className="text-sm text-muted-foreground">No updates yet.</p>
      ) : (
        <ol className="flex flex-col gap-4">
          {updates.map((u) => <Item key={u.id} update={u} author={u.created_by ? byId.get(u.created_by) : undefined} />)}
        </ol>
      )}
    </div>
  );
}

function Item({ update, author }: { update: ProjectUpdate; author?: Profile }) {
  const [pending, start] = useTransition();
  return (
    <li className="flex gap-3" data-pending={pending || undefined}>
      {author ? <PersonAvatar name={author.display_name} color={author.color} className="size-7 text-xs" /> : <span className="size-7" />}
      <div className="min-w-0 flex-1">
        <p className="text-xs text-muted-foreground">
          {author?.display_name ?? "Someone"} · {formatDateTime(update.created_at)}
        </p>
        <p className="text-sm whitespace-pre-wrap">{update.body}</p>
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Delete update"
        disabled={pending}
        onClick={() => {
          if (!confirm("Delete this update?")) return;
          start(async () => {
            const r = await deleteProjectUpdate(update.id);
            if (r?.error) toast.error(r.error);
          });
        }}
      >
        <Trash2Icon />
      </Button>
    </li>
  );
}
