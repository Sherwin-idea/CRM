"use client";

import { useTransition } from "react";
import {
  CalendarIcon,
  CheckIcon,
  MailIcon,
  MessageCircleIcon,
  PhoneIcon,
  StickyNoteIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { DueBadge } from "@/components/due-badge";
import { PersonAvatar } from "@/components/person-avatar";
import { Button } from "@/components/ui/button";
import { deleteInteraction, setFollowUpDone } from "@/app/(app)/contacts/[id]/interaction-actions";
import { formatDate, formatDateTime } from "@/lib/dates";
import { INTERACTION_TYPE_LABELS, type Interaction, type InteractionType, type Profile } from "@/lib/types";

const ICONS: Record<InteractionType, LucideIcon> = {
  email: MailIcon,
  call: PhoneIcon,
  dm: MessageCircleIcon,
  meeting: CalendarIcon,
  note: StickyNoteIcon,
};

export function Timeline({ items, people }: { items: Interaction[]; people: Profile[] }) {
  const byId = new Map(people.map((p) => [p.id, p]));
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">Nothing logged yet.</p>;
  }
  return (
    <ol className="relative flex flex-col gap-5 border-l pl-6">
      {items.map((it) => (
        <TimelineItem key={it.id} item={it} author={it.created_by ? byId.get(it.created_by) : undefined} />
      ))}
    </ol>
  );
}

function TimelineItem({ item, author }: { item: Interaction; author?: Profile }) {
  const Icon = ICONS[item.type];
  const [pending, start] = useTransition();

  return (
    <li className="relative" data-pending={pending || undefined}>
      <span className="absolute top-0.5 -left-[2.1rem] flex size-6 items-center justify-center rounded-full border bg-background">
        <Icon className="size-3.5" />
      </span>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-medium">{INTERACTION_TYPE_LABELS[item.type]}</span>
        <span className="text-muted-foreground">{formatDateTime(item.occurred_at)}</span>
        {author && (
          <span className="flex items-center gap-1 text-muted-foreground">
            · <PersonAvatar name={author.display_name} color={author.color} className="size-4 text-[9px]" />
            {author.display_name}
          </span>
        )}
      </div>
      <p className="mt-1 text-sm whitespace-pre-wrap">{item.summary}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {item.follow_up_date &&
          (item.follow_up_done ? (
            <span className="text-xs text-muted-foreground line-through">Follow-up {formatDate(item.follow_up_date)}</span>
          ) : (
            <DueBadge date={item.follow_up_date} prefix="Follow up" />
          ))}
        {item.follow_up_date && (
          <Button
            variant="ghost"
            size="xs"
            disabled={pending}
            onClick={() => start(() => setFollowUpDone(item.id, item.contact_id, !item.follow_up_done))}
          >
            <CheckIcon /> {item.follow_up_done ? "Undo" : "Mark done"}
          </Button>
        )}
        <Button
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          disabled={pending}
          onClick={() => {
            if (!confirm("Delete this interaction? This can't be undone.")) return;
            start(async () => {
              await deleteInteraction(item.id, item.contact_id);
              toast("Interaction deleted");
            });
          }}
        >
          <Trash2Icon /> Delete
        </Button>
      </div>
    </li>
  );
}
