import { CrmCalendar } from "@/components/calendar/crm-calendar";
import { PageHeader } from "@/components/page-header";
import { LEGEND } from "@/lib/data/calendar";
import { linkOptions } from "@/lib/data/tasks";

export const metadata = { title: "Calendar" };

export default async function CalendarPage() {
  const links = await linkOptions();
  return (
    <>
      <PageHeader
        title="Calendar"
        description="Events, task deadlines, follow-ups and deal close dates in one place. Click a day to add something."
      />
      <CrmCalendar links={links} legend={LEGEND} />
    </>
  );
}
