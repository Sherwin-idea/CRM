import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { DueBadge } from "@/components/due-badge";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentProfile } from "@/lib/auth";
import { listRecentInteractions, listUpcomingFollowUps } from "@/lib/data/interactions";
import { formatDateTime } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { INTERACTION_TYPE_LABELS, contactName } from "@/lib/types";

// Home. Becomes the full dashboard in Phase 5; for now: follow-ups and recent activity.
export default async function HomePage() {
  const supabase = await createClient();
  const [me, followUps, recent, { count: contactCount }] = await Promise.all([
    getCurrentProfile(),
    listUpcomingFollowUps(),
    listRecentInteractions(),
    supabase.from("contacts").select("id", { count: "exact", head: true }),
  ]);

  return (
    <>
      <PageHeader
        title={`Hi, ${me.display_name}`}
        description={`${contactCount ?? 0} ${contactCount === 1 ? "contact" : "contacts"} in the CRM`}
        actions={
          <ButtonLink href="/contacts/new">
            <PlusIcon /> Add contact
          </ButtonLink>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Follow-ups due</CardTitle>
          </CardHeader>
          <CardContent>
            {followUps.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing due in the next 7 days.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {followUps.map((f) => (
                  <li key={f.id} className="py-2">
                    <Link href={`/contacts/${f.contact.id}`} className="font-medium hover:underline">
                      {contactName(f.contact)}
                    </Link>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{f.summary}</p>
                    <div className="mt-1">
                      <DueBadge date={f.follow_up_date!} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Recent interactions</CardTitle>
          </CardHeader>
          <CardContent>
            {recent.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing logged yet. Open a contact to log a call, email or note.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {recent.map((r) => (
                  <li key={r.id} className="py-2">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
                      <Link href={`/contacts/${r.contact.id}`} className="font-medium hover:underline">
                        {contactName(r.contact)}
                      </Link>
                      <span className="text-muted-foreground">
                        {INTERACTION_TYPE_LABELS[r.type]} · {formatDateTime(r.occurred_at)}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{r.summary}</p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
