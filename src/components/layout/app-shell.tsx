import Link from "next/link";
import type { ReactNode } from "react";
import { PeduliLogo, OrgLogo, AboutButton } from "@/components/brand";
import { TenantBanner } from "./tenant-banner";
import { Sidebar, BottomNav, MobileHeader } from "./nav";
import { OnlineBanner } from "@/components/pwa/online-banner";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { OfflineSync } from "@/components/pwa/offline-sync";
import { TopBar } from "./top-bar";
import type { CurrentUser } from "@/lib/session";
import type { Role } from "@/lib/constants";
import { PushSync } from "@/components/pwa/push-setup";
import { getTr } from "@/lib/i18n-server";
import { Suspense } from "react";
import { NavProgress } from "./nav-progress";

export async function AppShell({ user, unread, children }: { user: CurrentUser; unread: number; children: ReactNode }) {
  const role = user.role as Role;
  const { tr } = await getTr();
  return (
    <div className="min-h-dvh md:flex">
      <Suspense fallback={null}>
        <NavProgress />
      </Suspense>
      {/* Sidebar desktop */}
      <aside className="no-print hidden md:flex md:w-64 lg:w-72 shrink-0 flex-col border-r border-ink-200 bg-white/80 glass sticky top-0 h-dvh">
        <div className="flex items-center justify-between gap-2 px-5 pt-6 pb-5">
          <Link href="/beranda" className="inline-flex items-center" aria-label={tr("Beranda PEDULI", "PEDULI home")}>
            <PeduliLogo height={44} />
          </Link>
          <AboutButton />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-3">
          <Sidebar role={role} />
        </nav>
        <div className="flex items-center gap-2.5 border-t border-ink-100 px-5 py-3.5">
          <OrgLogo org={user.org} size={26} className="rounded" />
          <span className="truncate text-xs font-medium text-ink-600">{user.org.name}</span>
        </div>
      </aside>

      {/* Konten */}
      <div className="flex min-h-dvh flex-1 flex-col min-w-0">
        <TenantBanner user={user} />
        <OnlineBanner />
        <MobileHeader user={user} unread={unread} />
        <TopBar user={user} unread={unread} />
        <main className="flex-1 px-4 py-5 md:px-8 md:py-8 max-w-7xl w-full mx-auto">{children}</main>
        <footer className="no-print border-t border-ink-100 px-4 pt-4 pb-28 text-center text-xs text-ink-500 md:px-8 md:pb-4">
          {tr("PEDULI Apps, Pelaporan Bahaya dan Upaya Pengendalian.", "PEDULI Apps, Hazard Reporting and Control.")}{" "}
          <Link href="/tentang" className="font-medium text-ink-600 underline-offset-2 hover:text-brand-700 hover:underline">
            Developed by Nusa Safety
          </Link>
        </footer>
        <BottomNav role={role} />
      </div>
      <InstallPrompt />
      <OfflineSync />
      <PushSync />
    </div>
  );
}
