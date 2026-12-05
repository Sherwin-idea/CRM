import Link from "next/link";
import { BottomNav, SidebarNav } from "@/components/app-shell/nav";
import { UserMenu } from "@/components/app-shell/user-menu";
import { getCurrentProfile } from "@/lib/auth";
import { APP_NAME } from "@/lib/config";

// The frame around every signed-in page: sidebar on desktop, header + bottom tabs on phones.
export default async function AppLayout({ children }: LayoutProps<"/">) {
  const me = await getCurrentProfile();

  return (
    <div className="flex min-h-full flex-1">
      <aside className="sticky top-0 hidden h-dvh w-56 shrink-0 flex-col gap-6 border-r p-4 md:flex">
        <Link href="/" className="px-3 text-lg font-semibold">
          {APP_NAME}
        </Link>
        <SidebarNav />
        <div className="mt-auto flex items-center gap-2 px-1">
          <UserMenu name={me.display_name} color={me.color} />
          <span className="truncate text-sm">{me.display_name}</span>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur md:hidden">
          <Link href="/" className="text-lg font-semibold">
            {APP_NAME}
          </Link>
          <UserMenu name={me.display_name} color={me.color} />
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-4 pb-24 md:px-8 md:py-8">
          {children}
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
