import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Mail } from "lucide-react";
import { db } from "@/lib/db";
import { sendAccountLink } from "@/lib/accounts";
import { mailConfigured } from "@/lib/mail";
import { PeduliLogo, Credit } from "@/components/brand";
import { LangSwitch } from "@/components/i18n/lang-switch";
import { getTr } from "@/lib/i18n-server";

export async function generateMetadata() {
  const { tr } = await getTr();
  return { title: tr("Lupa kata sandi", "Forgot password") };
}

/** Lupa kata sandi: tautan atur ulang (60 menit) dikirim ke surel akun. Jawaban selalu sama agar keberadaan akun tidak terbaca. */
async function requestReset(fd: FormData) {
  "use server";
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  if (email.includes("@")) {
    const user = await db.user.findUnique({ where: { email }, select: { id: true, organizationId: true, status: true, organization: { select: { isDemo: true, active: true } } } });
    if (user && user.status !== "INACTIVE" && !user.organization.isDemo && user.organization.active) {
      await sendAccountLink(user.id, "FORGOT", { orgId: user.organizationId, actorId: user.id }).catch(() => null);
    }
  }
  redirect("/masuk/lupa?terkirim=1");
}

export default async function ForgotPage({ searchParams }: { searchParams: Promise<{ terkirim?: string }> }) {
  const { tr } = await getTr();
  const sent = (await searchParams).terkirim === "1";
  const ready = mailConfigured();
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
          <h1 className="mt-5 text-center text-lg font-bold text-ink-900">{tr("Lupa kata sandi", "Forgot password")}</h1>
          {!ready ? (
            <p className="mt-3 text-center text-sm text-ink-600">{tr("Pengiriman surel belum tersedia. Minta administrator organisasi Anda mengirim tautan atur ulang kata sandi.", "Email delivery is not available yet. Ask your organisation administrator to send you a password reset link.")}</p>
          ) : sent ? (
            <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">
              {tr("Bila surel tersebut terdaftar, tautan atur ulang kata sandi telah dikirim. Tautan berlaku 60 menit. Periksa juga folder spam.", "If that email is registered, a password reset link has been sent. The link is valid for 60 minutes. Please also check your spam folder.")}
            </div>
          ) : (
            <form action={requestReset} className="mt-5 space-y-3">
              <p className="text-sm text-ink-600">{tr("Masukkan surel akun Anda. Kami kirimkan tautan untuk membuat kata sandi baru.", "Enter your account email. We will send you a link to create a new password.")}</p>
              <label className="block">
                <span className="label">{tr("Surel", "Email")}</span>
                <div className="relative">
                  <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input name="email" type="email" required autoComplete="username" className="input pl-9" />
                </div>
              </label>
              <button className="btn-primary w-full">{tr("Kirim tautan", "Send link")}</button>
            </form>
          )}
          <div className="mt-6 text-center">
            <Link href="/masuk" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline">
              <ArrowLeft size={13} /> {tr("Kembali ke halaman masuk", "Back to sign in")}
            </Link>
          </div>
        </div>
        <Credit className="mt-6" />
      </div>
    </main>
  );
}
