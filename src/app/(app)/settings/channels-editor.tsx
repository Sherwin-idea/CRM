"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { StarIcon } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { keepFormValues } from "@/lib/keep-form-values";
import { centsToInput } from "@/lib/money";
import type { SalesChannel } from "@/lib/types";
import { makeDefaultChannel, saveChannel } from "./channel-actions";

export function ChannelsEditor({ channels }: { channels: SalesChannel[] }) {
  return (
    <div className="flex flex-col gap-3">
      {channels.map((c) => (
        <ChannelRow key={c.id} channel={c} />
      ))}
      <p className="mt-2 text-sm font-medium">Add a channel</p>
      <ChannelRow />
    </div>
  );
}

function ChannelRow({ channel }: { channel?: SalesChannel }) {
  const [state, action, pending] = useActionState(saveChannel.bind(null, channel?.id ?? null), undefined);
  const [defPending, startDefault] = useTransition();
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.ok) {
      toast.success(channel ? "Channel saved" : "Channel added");
      if (!channel) ref.current?.reset();
    }
  }, [state?.ok, channel]);

  return (
    <form
      ref={ref}
      action={action}
      onSubmit={keepFormValues(action)}
      className="grid grid-cols-2 items-end gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_6rem_6rem_auto_auto]"
    >
      <label className="col-span-2 grid gap-1 text-xs text-muted-foreground sm:col-span-1">
        <span className="flex items-center gap-2">
          Name {channel?.is_default && <Badge variant="secondary" className="text-[10px]">Default</Badge>}
        </span>
        <Input name="name" defaultValue={channel?.name} placeholder="e.g. Amazon Handmade" required />
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        Fee %
        <Input name="fee_percent" inputMode="decimal" defaultValue={channel ? String(channel.fee_percent) : ""} placeholder="0" />
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        + Fixed $
        <Input name="fee_fixed" inputMode="decimal" defaultValue={channel ? centsToInput(channel.fee_fixed_cents) : ""} placeholder="0.00" />
      </label>
      <label className="flex h-9 items-center gap-2 text-sm">
        <input type="checkbox" name="active" defaultChecked={channel?.active ?? true} className="size-4" /> Active
      </label>
      <div className="flex gap-1">
        <Button type="submit" size="sm" variant={channel ? "outline" : "default"} disabled={pending}>
          {channel ? "Save" : "Add"}
        </Button>
        {channel && !channel.is_default && (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            title="Use this channel for product margin estimates"
            disabled={defPending}
            onClick={() =>
              startDefault(async () => {
                const r = await makeDefaultChannel(channel.id);
                if (r?.error) toast.error(r.error);
              })
            }
          >
            <StarIcon /> Default
          </Button>
        )}
      </div>
      {state?.error && <p className="col-span-full text-sm text-destructive">{state.error}</p>}
    </form>
  );
}
