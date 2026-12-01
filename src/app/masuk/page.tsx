import Image from "next/image";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { ShieldCheck, MapPin, Award, Lock, Users, Fingerprint, Info, Mail, KeyRound, FlaskConical } from "lucide-react";
import { signIn, isDemoMode } from "@/auth";
import { getCurrentUser } from "@/lib/session";
import { db } from "@/lib/db";
import { PeduliLogo, NusaSafetyMark, Credit } from "@/components/brand";
import { GoogleOneTap } from "./one-tap";
import { InstallPrompt } from "@/components/pwa/install-prompt";
import { APP_TAGLINE } from "@/lib/constants";
import { DEMO_DAYS } from "@/lib/demo-accounts";
import { envBlocking, envIssues, envDiagnostics } from "@/lib/env-check";
import { googleClientId, googleClientSecret, oneTapClientId } from "@/lib/env";
import { SetupChecklist } from "./setup-checklist";
import { LangSwitch } from "@/components/i18n/lang-switch";
import { getTr } from "@/lib/i18n-server";
import type { Tr } from "@/lib/i18n";

export async function generateMetadata() {
  const { tr } = await getTr();
  return { title: tr("Masuk", "Sign in") };
}

const errors = (tr: Tr): Record<string, string> => ({
  salah: tr("Surel atau kata sandi tidak sesuai.", "Incorrect email or password."),
  terkunci: tr("Terlalu banyak percobaan gagal. Tunggu 15 menit, atau atur ulang kata sandi.", "Too many failed attempts. Wait 15 minutes, or reset your password."),
  nonaktif: tr("Akun Anda dinonaktifkan. Hubungi administrator organisasi Anda.", "Your account has been deactivated. Contact your organisation administrator."),
  organisasi: tr("Langganan organisasi Anda sedang tidak aktif. Hubungi Nusa Safety.", "Your organisation's subscription is inactive. Contact Nusa Safety."),
  kontrak: tr("Surel ini terdaftar di organisasi pelanggan. Masuk dengan surel dan kata sandi.", "This email belongs to a subscribed organisation. Sign in with your email and password."),
  demo: tr("Mode demo sedang tidak tersedia.", "Demo mode is currently unavailable."),
  tautan: tr("Kata sandi tersimpan. Silakan masuk.", "Password saved. Please sign in."),
  OAuthSignin: tr("Gagal memulai proses masuk Google. Coba lagi.", "Could not start Google sign-in. Please try again."),
  OAuthCallbackError: tr("Proses masuk Google dibatalkan atau gagal.", "Google sign-in was cancelled or failed."),
  Configuration: tr("Konfigurasi Google OAuth belum lengkap. Hubungi admin.", "Google OAuth configuration is incomplete. Contact the admin."),
  CredentialsSignin: tr("Surel atau kata sandi tidak sesuai.", "Incorrect email or password."),
  AccessDenied: tr("Akses ditolak.", "Access denied."),
});

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; callbackUrl?: string }> }) {
  const blocking = envBlocking();
  if (blocking.length) return <SetupChecklist issues={envIssues()} diag={envDiagnostics()} />;
  // Arahkan ke beranda hanya bila pengguna sesi masih ada di basis data (hindari putaran pengalihan untuk sesi yatim)
  const current = await getCurrentUser().catch(() => null);
  if (current) redirect(current.status !== "ACTIVE" ? "/menunggu" : current.isSuperAdmin && current.org.isOperator ? "/operator" : "/beranda");
  const { tr } = await getTr();
  const sp = await searchParams;
  const notice = sp.error === "tautan" ? errors(tr).tautan : null;
  const error = sp.error && !notice ? errors(tr)[sp.error] ?? tr("Terjadi kendala saat masuk. Coba lagi.", "A problem occurred while signing in. Please try again.") : null;
  const googleReady = !!googleClientId() && !!googleClientSecret();
  const oneTap = googleReady ? oneTapClientId() : "";
  const demo = isDemoMode();

  return (
    <main className="relative min-h-dvh lg:grid lg:grid-cols-[1.1fr_1fr]">
      <div className="absolute right-4 top-4 z-20 md:right-6 md:top-6">
        <LangSwitch />
      </div>
      {/* Panel kiri: hero */}
      <section className="hero-pattern relative hidden lg:flex flex-col justify-between p-12 text-white overflow-hidden">
        <div className="absolute inset-0 grid-lines opacity-60" />
        <div className="relative flex items-center gap-4">
          <div className="rounded-2xl bg-white p-2.5 shadow-float">
            <NusaSafetyMark size={44} />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-wide text-white/90">Nusa Safety</div>
            <div className="text-xs text-white/60">{tr("Layanan pelaporan bahaya dan pengendalian risiko untuk organisasi", "Hazard reporting and risk control service for organisations")}</div>
          </div>
        </div>
        <div className="relative max-w-lg anim-fade-up">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold tracking-wider uppercase">
            <ShieldCheck size={14} /> {tr("Keselamatan dimulai dari kepedulian", "Safety starts with caring")}
          </div>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight">
            {tr("Lapor, verifikasi, putuskan, perbaiki, ukur.", "Report, verify, decide, correct, measure.")}
          </h1>
          <p className="mt-4 text-white/75 leading-relaxed">
            {tr("Satu alur digital untuk melaporkan bahaya, menindaklanjuti, dan mengukur kinerja K3.", "One digital workflow to report hazards, follow them up, and measure OHS performance.")}
          </p>
          <div className="mt-8 grid grid-cols-3 gap-3 [&>*]:h-full">
            {[
              { icon: MapPin, t: tr("Geotagging otomatis", "Automatic geotagging"), d: tr("Lokasi dan waktu terekam saat laporan dibuat.", "Location and time are recorded when the report is created.") },
              { icon: Users, t: tr("Verifikasi berjenjang", "Tiered verification"), d: tr("Superintendent memverifikasi, Manager memutuskan.", "Superintendents verify, Managers decide.") },
              { icon: Award, t: tr("Poin dan reward", "Points and rewards"), d: tr("Poin diberikan setelah laporan terverifikasi.", "Points are awarded once a report is verified.") },
            ].map((f) => (
              <div key={f.t} className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur">
                <f.icon size={20} className="text-brand-200" />
                <div className="mt-2 text-sm font-bold">{f.t}</div>
                <div className="mt-1 text-xs text-white/65 leading-snug">{f.d}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="relative text-xs text-white/60">{tr(APP_TAGLINE, "Hazard Reporting and Control")}</div>
      </section>

      {/* Panel kanan: formulir masuk */}
      <section className="flex min-h-dvh flex-col items-center justify-center px-5 pb-10 pt-16 lg:min-h-0 lg:py-10">
        <div className="w-full max-w-sm anim-scale-in">
          <div className="mb-5 flex items-center justify-center gap-2.5 lg:hidden">
            <NusaSafetyMark size={28} className="rounded" />
            <span className="text-xs font-medium text-ink-600">Nusa Safety</span>
          </div>
          <div className="card p-7 md:p-8">
            <div className="flex justify-center">
              <PeduliLogo height={52} />
            </div>
            <p className="mt-4 text-center text-sm text-ink-600">{tr("Masuk untuk melaporkan bahaya dan memantau tindak lanjutnya.", "Sign in to report hazards and track their follow-up.")}</p>

            {notice && <div className="mt-5 rounded-xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm text-brand-800">{notice}</div>}
            {error && <div className="mt-5 rounded-xl border border-red/20 bg-red/5 px-4 py-3 text-sm text-red">{error}</div>}

            {/* Organisasi pelanggan: surel dan kata sandi dari undangan */}
            <form
              className="mt-6 space-y-3"
              action={async (fd: FormData) => {
                "use server";
                const email = String(fd.get("email") ?? "").trim().toLowerCase();
                // Tujuan setelah masuk ditentukan di server: pengelola sistem ke konsol, lainnya ke beranda
                const target = (await db.user.findUnique({ where: { email }, select: { isSuperAdmin: true } }))?.isSuperAdmin ? "/operator" : "/beranda";
                try {
                  await signIn("password", { email, password: String(fd.get("password") ?? ""), redirectTo: target });
                } catch (e) {
                  if (e instanceof AuthError) redirect(`/masuk?error=${"code" in e && typeof e.code === "string" ? e.code : "salah"}`);
                  throw e;
                }
              }}
            >
              <label className="block">
                <span className="label">{tr("Surel", "Email")}</span>
                <div className="relative">
                  <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input name="email" type="email" required autoComplete="username" className="input pl-9" placeholder="nama@perusahaan.co.id" />
                </div>
              </label>
              <label className="block">
                <span className="label">{tr("Kata sandi", "Password")}</span>
                <div className="relative">
                  <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400" />
                  <input name="password" type="password" required autoComplete="current-password" className="input pl-9" />
                </div>
              </label>
              <button className="btn-primary btn-lg w-full">{tr("Masuk", "Sign in")}</button>
              <div className="text-right">
                <Link href="/masuk/lupa" className="text-xs font-semibold text-brand-700 hover:underline">
                  {tr("Lupa kata sandi?", "Forgot password?")}
                </Link>
              </div>
            </form>

            {/* Mencoba aplikasi: akun Google membuat organisasi demo sendiri */}
            {demo && (googleReady || !!oneTap) && (
              <div className="mt-6 border-t border-ink-100 pt-5">
                <div className="mb-3 flex items-start gap-2 text-xs text-ink-600">
                  <FlaskConical size={15} className="mt-0.5 shrink-0 text-[#8a6a0a]" />
                  <span>
                    {tr(
                      `Ingin mencoba lebih dulu? Masuk dengan akun Google untuk mendapat organisasi demo pribadi berisi data contoh. Demo berlaku ${DEMO_DAYS} hari, lalu dihapus otomatis.`,
                      `Want to try it first? Sign in with Google to get a private demo organisation with sample data. The demo lasts ${DEMO_DAYS} days and is then deleted automatically.`,
                    )}
                  </span>
                </div>
                {googleReady && (
                  <form
                    action={async () => {
                      "use server";
                      await signIn("google", { redirectTo: "/beranda" });
                    }}
                  >
                    <button className="btn-secondary w-full">
                      <GoogleIcon /> {tr("Coba demo dengan akun Google", "Try the demo with Google")}
                    </button>
                  </form>
                )}
                {oneTap && <GoogleOneTap clientId={oneTap} />}
              </div>
            )}

            <div className="mt-7 space-y-2.5 border-t border-ink-100 pt-5 text-xs text-ink-500">
              <div className="flex items-start gap-2">
                <Fingerprint size={14} className="mt-0.5 shrink-0 text-brand-600" />
                {tr("Akun dibuat oleh administrator organisasi Anda dan dikirim lewat undangan surel. Menu mengikuti peran Anda.", "Accounts are created by your organisation administrator and sent by email invitation. The menu follows your role.")}
              </div>
              <div className="flex items-start gap-2">
                <Lock size={14} className="mt-0.5 shrink-0 text-brand-600" />
                {tr("Setiap masuk dan keluar tercatat sebagai bahan audit keamanan.", "Every sign-in and sign-out is recorded for security audits.")}
              </div>
            </div>
          </div>
          <Credit className="mt-6" />
          <div className="mt-2 flex justify-center">
            <Link href="/tentang" className="inline-flex items-center gap-1.5 text-[11px] font-medium text-ink-500 hover:text-brand-700">
              <Info size={13} /> {tr("Tentang aplikasi", "About the app")}
            </Link>
          </div>
        </div>
        <InstallPrompt />
      </section>
      <Image src="/brand/peduli-mark.png" alt="" width={1} height={1} className="hidden" aria-hidden priority />
    </main>
  );
}

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.1 5.6l6.2 5.2C41.4 35.4 44 30.1 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
