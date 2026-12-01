import Link from "next/link";
import { redirect } from "next/navigation";
import { KeyRound } from "lucide-react";
import { peekAccountLink, consumeAccountLink } from "@/lib/accounts";
import { PeduliLogo, Credit } from "@/components/brand";
import { LangSwitch } from "@/components/i18n/lang-switch";
import { getTr } from "@/lib/i18n-server";

export async function generateMetadata() {
  const { tr } = await getTr();
  return { title: tr("Buat kata sandi", "Create password") };
}

const PROBLEM: Record<string, [string, string]> = {
  TIDAK_SAH: ["Tautan tidak sah atau sudah dipakai.", "This link is invalid or has already been used."],
  KEDALUWARSA: ["Tautan sudah kedaluwarsa. Minta tautan baru dari administrator organisasi, atau gunakan Lupa kata sandi.", "This link has expired. Ask your organisation administrator for a new link, or use Forgot password."],
  NONAKTIF: ["Akun atau organisasi ini sedang tidak aktif.", "This account or organisation is inactive."],
  PENDEK: ["Kata sandi minimal 10 karakter.", "The password must be at least 10 characters long."],
  LEMAH: ["Kata sandi harus memuat huruf dan angka.", "The password must contain both letters and numbers."],
  BEDA: ["Konfirmasi kata sandi tidak sama.", "The password confirmation does not match."],
};

/** Satu halaman untuk undangan akun, atur ulang dari pengelola, dan lupa kata sandi */
export default async function AccountLinkPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ galat?: string }> }) {
  const { token } = await params;
  const { galat } = await searchParams;
  const { tr } = await getTr();
  const link = await peekAccountLink(token);

  async function setPassword(fd: FormData) {
    "use server";
    const password = String(fd.get("password") ?? "");
    if (password !== String(fd.get("confirm") ?? "")) redirect(`/akun/tautan/${token}?galat=BEDA`);
    const r = await consumeAccountLink(token, password);
    if (!r.ok) redirect(`/akun/tautan/${token}?galat=${r.reason}`);
    redirect("/masuk?error=tautan");
  }

  const msg = (code: string) => {
    const m = PROBLEM[code] ?? PROBLEM.TIDAK_SAH;
    return tr(m[0], m[1]);
  };

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center px-5 py-16">
      <div className="absolute right-4 top-4 md:right-6 md:top-6">
        <LangSwitch />
      </div>
      <div className="w-full max-w-sm anim-scale-in">
        <div className="card p-7 md:p-8">
          <div className="flex justify-center">
            <PeduliLogo height={44} />
          </div>
          {!link.ok ? (
            <>
              <h1 className="mt-5 text-center text-lg font-bold text-ink-900">{tr("Tautan tidak dapat dipakai", "Link cannot be used")}</h1>
              <p className="mt-3 text-center text-sm text-ink-600">{msg(link.reason)}</p>
            </>
          ) : (
            <>
              <h1 className="mt-5 text-center text-lg font-bold text-ink-900">{link.kind === "INVITE" ? tr("Buat kata sandi", "Create your password") : tr("Atur kata sandi baru", "Set a new password")}</h1>
              <p className="mt-2 text-center text-sm text-ink-600">
                {link.name ?? link.email} &middot; {link.orgName}
              </p>
              {galat && <div className="mt-4 rounded-xl border border-red/20 bg-red/5 px-4 py-3 text-sm text-red">{msg(galat)}</div>}
              <form action={setPassword} className="mt-5 space-y-3">
                <input type="email" name="username" value={link.email ?? ""} autoComplete="username" readOnly hidden />
                <label className="block">
                  <span className="label">{tr("Kata sandi baru", "New password")}</span>
                  <div className="relative">
                    <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                    <input name="password" type="password" required minLength={10} autoComplete="new-password" className="input pl-9" />
                  </div>
                </label>
                <label className="block">
                  <span className="label">{tr("Ulangi kata sandi", "Repeat password")}</span>
                  <input name="confirm" type="password" required minLength={10} autoComplete="new-password" className="input" />
                </label>
                <p className="text-xs text-ink-500">{tr("Minimal 10 karakter, memuat huruf dan angka. Jangan memakai kata sandi akun lain.", "At least 10 characters, with letters and numbers. Do not reuse a password from another account.")}</p>
                <button className="btn-primary w-full">{tr("Simpan kata sandi", "Save password")}</button>
              </form>
            </>
          )}
          <div className="mt-6 text-center">
            <Link href="/masuk" className="text-xs font-semibold text-brand-700 hover:underline">
              {tr("Ke halaman masuk", "Go to sign in")}
            </Link>
          </div>
        </div>
        <Credit className="mt-6" />
      </div>
    </main>
  );
}
