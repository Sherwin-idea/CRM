import { getCurrentProfile } from "@/lib/auth";

// Pages meant for printing: signed-in only, but without the app's sidebar and tab bar.
export default async function PrintLayout({ children }: LayoutProps<"/">) {
  await getCurrentProfile();
  return <div className="print-page mx-auto w-full max-w-[52rem] bg-background p-6 print:p-0">{children}</div>;
}
