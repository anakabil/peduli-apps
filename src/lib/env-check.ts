/** Pemeriksaan konfigurasi lingkungan untuk menampilkan daftar periksa alih-alih galat 500. */
import { env, envBool, authSecret, googleClientId, googleClientSecret } from "./env";

/** message dalam bahasa Indonesia, messageEn dalam bahasa Inggris */
export type EnvIssue = { key: string; level: "wajib" | "peringatan"; message: string; messageEn: string };

const DB_VARS = ["PRISMA_DATABASE_URL", "DATABASE_URL", "POSTGRES_PRISMA_URL", "POSTGRES_URL"];

export function hasDatabaseUrl() {
  return DB_VARS.some((n) => env(n).length > 0);
}

function quoted(name: string) {
  const raw = (process.env[name] ?? "").trim();
  return raw.length >= 2 && /^["'].*["']$/.test(raw);
}

export function envIssues(): EnvIssue[] {
  const issues: EnvIssue[] = [];
  if (!authSecret()) issues.push({ key: "AUTH_SECRET", level: "wajib", message: "Rahasia sesi belum diatur. Isi dengan string acak minimal 32 karakter, lalu deploy ulang.", messageEn: "The session secret is not set. Use a random string of at least 32 characters, then redeploy." });
  else if (authSecret().length < 32) issues.push({ key: "AUTH_SECRET", level: "peringatan", message: "AUTH_SECRET terlalu pendek. Gunakan minimal 32 karakter acak.", messageEn: "AUTH_SECRET is too short. Use at least 32 random characters." });
  if (!hasDatabaseUrl()) issues.push({ key: "DATABASE_URL", level: "wajib", message: "URL basis data belum diatur. Isi DATABASE_URL di variabel lingkungan server.", messageEn: "The database URL is not set. Set DATABASE_URL in the server environment variables." });
  const google = !!googleClientId() && !!googleClientSecret();
  const demo = envBool("DEMO_MODE");
  if (demo && !google) issues.push({ key: "AUTH_GOOGLE_ID", level: "peringatan", message: "DEMO_MODE aktif, tetapi Google OAuth (AUTH_GOOGLE_ID dan AUTH_GOOGLE_SECRET) belum lengkap, sehingga demo tidak dapat dicoba.", messageEn: "DEMO_MODE is on, but Google OAuth (AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET) is incomplete, so the demo cannot be used." });
  if (!env("SMTP_HOST") || !env("SMTP_USER") || !env("SMTP_PASSWORD")) issues.push({ key: "SMTP_PASSWORD", level: "peringatan", message: "Server surel (SMTP_HOST, SMTP_USER, SMTP_PASSWORD) belum lengkap: undangan akun tidak terkirim, pengelola harus menyampaikan tautan undangan sendiri, dan Lupa kata sandi tidak berfungsi.", messageEn: "The mail server (SMTP_HOST, SMTP_USER, SMTP_PASSWORD) is incomplete: account invitations are not emailed, administrators must pass invitation links on themselves, and Forgot password does not work." });
  if (!env("CRON_SECRET")) issues.push({ key: "CRON_SECRET", level: "peringatan", message: "Tanpa CRON_SECRET, pengingat otomatis harian tidak berjalan.", messageEn: "Without CRON_SECRET, the daily automatic reminders do not run." });
  return issues;
}

export function envBlocking() {
  return envIssues().filter((i) => i.level === "wajib");
}

export type EnvDiagnostics = {
  environment: string;
  commit: string | null;
  branch: string | null;
  host: string | null;
  variables: Array<{ name: string; present: boolean; quoted: boolean }>;
};

const APP_VARS = ["AUTH_SECRET", "AUTH_URL", "AUTH_GOOGLE_ID", "AUTH_GOOGLE_SECRET", "NEXT_PUBLIC_GOOGLE_CLIENT_ID", "DEMO_MODE", "SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM", "CRON_SECRET", ...DB_VARS];

/** Hanya nama dan status keberadaan variabel; nilai tidak pernah ditampilkan */
export function envDiagnostics(): EnvDiagnostics {
  return {
    environment: env("VERCEL_ENV") || process.env.NODE_ENV || "-",
    commit: env("VERCEL_GIT_COMMIT_SHA") ? env("VERCEL_GIT_COMMIT_SHA").slice(0, 7) : null,
    branch: env("VERCEL_GIT_COMMIT_REF") || null,
    host: env("VERCEL_URL") || null,
    variables: APP_VARS.map((name) => ({ name, present: env(name).length > 0, quoted: quoted(name) })),
  };
}
