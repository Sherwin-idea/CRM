import { CrmCalendar } from "@/components/calendar/crm-calendar";
import { PageHeader } from "@/components/page-header";
import { getCurrentProfile } from "@/lib/auth";
import { GOOGLE_LEGEND, LEGEND } from "@/lib/data/calendar";
import { linkOptions } from "@/lib/data/tasks";
import { can, getConnection } from "@/lib/google/connection";

export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  const me = await getCurrentProfile();
  const [links, google] = await Promise.all([linkOptions(), getConnection(me.id)]);
  const synced = can(google, "calendar");
  return (
    <>
      <PageHeader
        title="Calendar"
        description={
          synced
            ? "Events, task deadlines, follow-ups, deal close dates and your Google Calendar in one place. Events you add here are copied to your Google Calendar."
            : "Events, task deadlines, follow-ups and deal close dates in one place. Click a day to add something."
        }
      />
      <CrmCalendar links={links} legend={synced ? [...LEGEND, GOOGLE_LEGEND] : LEGEND} />
    </>
  );
}
