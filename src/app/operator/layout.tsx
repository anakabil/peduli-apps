import Link from "next/link";
import { LogOut } from "lucide-react";
import { requireSuperAdmin } from "@/lib/session";
import { PeduliLogo, Credit } from "@/components/brand";
import { LangSwitch } from "@/components/i18n/lang-switch";
import { logoutAction } from "@/app/actions/session";
import { getTr } from "@/lib/i18n-server";

/** Konsol pengelola sistem Nusa Safety: organisasi pelanggan, demo, dan akun pengelola sistem */
export default async function OperatorLayout({ children }: { children: React.ReactNode }) {
  const user = await requireSuperAdmin();
  const { tr } = await getTr();
  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-ink-200 bg-white/90 glass">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:px-8">
          <Link href="/operator" className="flex items-center gap-3">
            <PeduliLogo height={34} />
            <span className="hidden text-sm font-bold text-ink-700 sm:inline">{tr("Konsol Pengelola Sistem", "System Administration Console")}</span>
          </Link>
          <div className="flex items-center gap-2">
            <span className="hidden text-xs text-ink-500 md:inline">{user.name ?? user.email}</span>
            <LangSwitch />
            <form action={logoutAction}>
              <button className="btn-ghost btn-sm" aria-label={tr("Keluar", "Sign out")}>
                <LogOut size={15} /> <span className="hidden sm:inline">{tr("Keluar", "Sign out")}</span>
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-8">{children}</main>
      <Credit className="pb-8" />
    </div>
  );
}
