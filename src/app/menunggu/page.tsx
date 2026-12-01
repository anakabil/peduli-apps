import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { getCurrentUser, blockReason } from "@/lib/session";
import { restartDemoAction } from "@/app/actions/tenant";
import { signOut } from "@/auth";
import { PeduliLogo, Credit } from "@/components/brand";
import { ILLUSTRATION } from "@/lib/icons";
import { LangSwitch } from "@/components/i18n/lang-switch";
import { getTr } from "@/lib/i18n-server";

export async function generateMetadata() {
  const { tr } = await getTr();
  return { title: tr("Menunggu persetujuan", "Awaiting approval") };
}

export default async function PendingPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/masuk");
  const reason = blockReason(user);
  if (!reason) redirect(user.isSuperAdmin && user.org.isOperator ? "/operator" : "/beranda");
  const { tr } = await getTr();
  const text = {
    nonaktif: [tr("Akun dinonaktifkan", "Account deactivated"), tr("Akun Anda tidak aktif. Hubungi Admin organisasi Anda untuk mengaktifkan kembali.", "Your account is inactive. Contact your organisation Admin to reactivate it.")],
    organisasi: [tr("Langganan organisasi tidak aktif", "Organisation subscription inactive"), tr(`Akses ${user.org.name} ke PEDULI sedang dihentikan. Data organisasi tetap tersimpan. Hubungi Admin organisasi Anda atau Nusa Safety.`, `${user.org.name}'s access to PEDULI is currently suspended. The organisation's data is kept. Contact your organisation Admin or Nusa Safety.`)],
    demo: [tr("Masa demo telah berakhir", "The demo has ended"), tr("Organisasi demo Anda sudah melewati masa berlakunya. Mulai demo baru dengan data contoh yang segar, atau hubungi Nusa Safety untuk berlangganan.", "Your demo organisation has passed its expiry date. Start a new demo with fresh sample data, or contact Nusa Safety to subscribe.")],
    menunggu: [tr("Menunggu persetujuan admin", "Awaiting admin approval"), tr("Akun Anda sudah terdaftar. Admin organisasi akan menetapkan peran dan area kerja Anda. Setelah disetujui, menu akan muncul otomatis sesuai peran.", "Your account has been registered. The organisation Admin will assign your role and work area. Once approved, the menu will appear automatically according to your role.")],
  }[reason];
  return (
    <main className="relative min-h-dvh flex items-center justify-center px-6 pb-6 pt-16">
      <div className="absolute right-4 top-4 z-20 md:right-6 md:top-6">
        <LangSwitch />
      </div>
      <div className="card w-full max-w-md p-8 text-center anim-scale-in">
        <div className="flex justify-center">
          <PeduliLogo height={44} />
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={ILLUSTRATION.menungguPersetujuan} alt="" aria-hidden width={240} height={180} className="mx-auto mt-4 h-auto w-52 anim-float" />
        <h1 className="mt-5 text-xl font-bold">{text[0]}</h1>
        <p className="mt-2 text-sm text-ink-500">{text[1]}</p>
        <div className="mt-4 rounded-xl bg-ink-50 px-4 py-3 text-sm">
          <div className="font-semibold text-ink-800">{user.name}</div>
          <div className="text-ink-500">{user.email}</div>
        </div>
        {reason === "demo" && (
          <form className="mt-6" action={restartDemoAction}>
            <button className="btn-primary w-full">{tr("Mulai demo baru", "Start a new demo")}</button>
          </form>
        )}
        <form
          className={reason === "demo" ? "mt-3" : "mt-6"}
          action={async () => {
            "use server";
            await signOut({ redirectTo: "/masuk" });
          }}
        >
          <button className="btn-secondary w-full">
            <LogOut size={16} /> {tr("Keluar", "Sign out")}
          </button>
        </form>
        <Credit className="mt-6" />
      </div>
    </main>
  );
}
