import { createHash, randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { db } from "./db";
import { env } from "./env";
import { audit, type AuditBy } from "./notify";
import { hashPassword, passwordProblem } from "./password";
import { mailConfigured, mailHtml, sendMail } from "./mail";

/**
 * Tautan akun lewat surel (pola NSCAS):
 *   INVITE  pengelola menambahkan akun; berlaku 72 jam
 *   RESET   pengelola mengirim tautan atur ulang kata sandi; berlaku 72 jam
 *   FORGOT  pengguna menekan "Lupa kata sandi"; berlaku 60 menit
 * Satu halaman (/akun/tautan/<token>) untuk ketiganya. Hanya hash SHA-256 token yang disimpan, tautan baru
 * membatalkan tautan lama akun itu, dan pengelola tidak pernah melihat kata sandi pengguna.
 */
export type LinkKind = "INVITE" | "RESET" | "FORGOT";

const TTL_MS: Record<LinkKind, number> = { INVITE: 72 * 3600_000, RESET: 72 * 3600_000, FORGOT: 60 * 60_000 };
/** Jeda minimal antartautan untuk akun yang sama, mencegah surel beruntun */
const COOLDOWN_MS = 60_000;

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export class AccountLinkError extends Error {
  constructor(public code: "TERLALU_CEPAT" | "AKUN_NONAKTIF" | "TIDAK_DITEMUKAN") {
    super(code);
  }
}

/** Alamat dasar aplikasi untuk tautan surel */
export async function appBaseUrl() {
  const fromEnv = env("AUTH_URL");
  if (fromEnv) return fromEnv.replace(/\/+$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function createLink(userId: string, kind: LinkKind) {
  const recent = await db.accountToken.findFirst({ where: { userId, usedAt: null, createdAt: { gt: new Date(Date.now() - COOLDOWN_MS) } }, select: { id: true } });
  if (recent) throw new AccountLinkError("TERLALU_CEPAT");
  const token = randomBytes(32).toString("base64url");
  await db.$transaction([
    db.accountToken.deleteMany({ where: { userId, usedAt: null } }),
    db.accountToken.create({ data: { userId, kind, tokenHash: sha256(token), expiresAt: new Date(Date.now() + TTL_MS[kind]) } }),
  ]);
  return token;
}

function mailFor(kind: LinkKind, lang: string, name: string, orgName: string) {
  const en = lang === "en";
  const hours = kind === "FORGOT" ? (en ? "60 minutes" : "60 menit") : en ? "72 hours" : "72 jam";
  if (kind === "INVITE") {
    return en
      ? { subject: `Your PEDULI Apps account for ${orgName}`, intro: [`Hello ${name},`, `An account has been created for you in PEDULI Apps for ${orgName}. Use the button below to create your password and sign in.`], button: "Create password" }
      : { subject: `Akun PEDULI Apps untuk ${orgName}`, intro: [`Yth. ${name},`, `Akun PEDULI Apps Anda di ${orgName} telah dibuat. Tekan tombol di bawah untuk membuat kata sandi, lalu masuk ke aplikasi.`], button: "Buat kata sandi" };
  }
  const intro = en
    ? [`Hello ${name},`, kind === "RESET" ? `An administrator of ${orgName} has sent you a link to set a new password.` : "We received a request to reset your password. If you did not make this request, ignore this email."]
    : [`Yth. ${name},`, kind === "RESET" ? `Pengelola ${orgName} mengirimkan tautan untuk membuat kata sandi baru.` : "Kami menerima permintaan atur ulang kata sandi. Abaikan surel ini bila Anda tidak memintanya."];
  return { subject: en ? "Set a new PEDULI Apps password" : "Atur ulang kata sandi PEDULI Apps", intro, button: en ? "Set new password" : "Atur kata sandi", hours };
}

/**
 * Membuat tautan dan mengirimkannya ke surel akun. Bila server surel belum diatur, tautan dikembalikan
 * (hanya untuk undangan dan atur ulang dari pengelola) agar pengelola dapat menyampaikannya sendiri.
 */
export async function sendAccountLink(userId: string, kind: LinkKind, by: AuditBy) {
  const user = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true, lang: true, status: true, organization: { select: { name: true, active: true } } } });
  if (!user?.email) throw new AccountLinkError("TIDAK_DITEMUKAN");
  if (user.status === "INACTIVE") throw new AccountLinkError("AKUN_NONAKTIF");
  const token = await createLink(user.id, kind);
  const url = `${await appBaseUrl()}/akun/tautan/${token}`;
  const m = mailFor(kind, user.lang, user.name ?? user.email, user.organization.name);
  const en = user.lang === "en";
  const validity = kind === "FORGOT" ? (en ? "This link is valid for 60 minutes and can be used once." : "Tautan berlaku 60 menit dan hanya dapat dipakai sekali.") : en ? "This link is valid for 72 hours and can be used once." : "Tautan berlaku 72 jam dan hanya dapat dipakai sekali.";
  const footer = en ? "PEDULI Apps by Nusa Safety. This email was sent automatically; please do not reply." : "PEDULI Apps oleh Nusa Safety. Surel ini dikirim otomatis, mohon tidak dibalas.";
  let sent = false;
  try {
    sent = await sendMail({ to: user.email, subject: m.subject, text: `${m.intro.join("\n\n")}\n\n${m.button}: ${url}\n\n${validity}\n\n${footer}`, html: mailHtml([...m.intro, validity], { label: m.button, url }, footer) });
  } catch (e) {
    console.error("[surel] gagal mengirim tautan akun", e instanceof Error ? e.message : e);
  }
  await audit(by, kind === "INVITE" ? "UNDANGAN_DIKIRIM" : kind === "RESET" ? "TAUTAN_KATA_SANDI_DIKIRIM" : "LUPA_KATA_SANDI_DIMINTA", "User", user.id, { email: user.email, terkirim: sent });
  // Tautan hanya dikembalikan untuk pengelola dan hanya bila surel tidak terkirim
  return { sent, url: !sent && kind !== "FORGOT" ? url : null, mailReady: mailConfigured() };
}

/** Membaca tautan tanpa memakainya (untuk menampilkan halaman buat kata sandi) */
export async function peekAccountLink(token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return { ok: false as const, reason: "TIDAK_SAH" as const };
  const row = await db.accountToken.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { id: true, name: true, email: true, status: true, organization: { select: { name: true, active: true } } } } } });
  if (!row || row.usedAt) return { ok: false as const, reason: "TIDAK_SAH" as const };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false as const, reason: "KEDALUWARSA" as const };
  if (row.user.status === "INACTIVE" || !row.user.organization.active) return { ok: false as const, reason: "NONAKTIF" as const };
  return { ok: true as const, kind: row.kind as LinkKind, name: row.user.name, email: row.user.email, orgName: row.user.organization.name };
}

/** Memakai tautan untuk menetapkan kata sandi; mengembalikan email akun bila berhasil */
export async function consumeAccountLink(token: string, password: string) {
  const peek = await peekAccountLink(token);
  if (!peek.ok) return { ok: false as const, reason: peek.reason };
  const problem = passwordProblem(password);
  if (problem) return { ok: false as const, reason: problem };
  const hash = await hashPassword(password);
  const now = new Date();
  const tokenHash = sha256(token);
  const result = await db.$transaction(async (tx) => {
    // Klaim atomik: tautan hanya dapat dipakai sekali walau dikirim dua kali bersamaan
    const claim = await tx.accountToken.updateMany({ where: { tokenHash, usedAt: null, expiresAt: { gt: now } }, data: { usedAt: now } });
    if (claim.count !== 1) return null;
    const row = await tx.accountToken.findUniqueOrThrow({ where: { tokenHash }, select: { userId: true, kind: true } });
    const user = await tx.user.findUniqueOrThrow({ where: { id: row.userId }, select: { id: true, email: true, status: true, organizationId: true } });
    await tx.user.update({ where: { id: user.id }, data: { passwordHash: hash, passwordSetAt: now, emailVerified: now, ...(user.status === "PENDING" ? { status: "ACTIVE" } : {}) } });
    await tx.accountToken.deleteMany({ where: { userId: user.id, usedAt: null } });
    return { user, kind: row.kind };
  });
  if (!result) return { ok: false as const, reason: "TIDAK_SAH" as const };
  await audit({ orgId: result.user.organizationId, actorId: result.user.id }, result.kind === "INVITE" ? "KATA_SANDI_DIBUAT" : "KATA_SANDI_DIATUR_ULANG", "User", result.user.id);
  return { ok: true as const, email: result.user.email };
}

/**
 * Surel yang dipakai untuk mencoba demo dilepas agar dapat didaftarkan di organisasi pelanggan: organisasi demo
 * milik orang itu dihapus. Mengembalikan false bila surel terdaftar di organisasi non-demo.
 */
export async function releaseDemoEmail(email: string) {
  const u = await db.user.findUnique({ where: { email }, select: { id: true, organizationId: true, organization: { select: { isDemo: true } } } });
  if (!u) return true;
  if (!u.organization.isDemo) return false;
  const { purgeOrganization } = await import("./org-delete");
  await purgeOrganization(u.organizationId);
  return true;
}

/** Pesan hasil pengiriman tautan untuk pengelola, dwibahasa */
export function linkResultMessage(r: { sent: boolean; url: string | null }, email: string, tr: (id: string, en: string) => string, kind: "INVITE" | "RESET") {
  if (r.sent)
    return kind === "INVITE"
      ? tr(`Undangan terkirim ke ${email}. Tautan berlaku 72 jam.`, `Invitation sent to ${email}. The link is valid for 72 hours.`)
      : tr(`Tautan atur ulang kata sandi terkirim ke ${email}. Tautan berlaku 72 jam.`, `Password reset link sent to ${email}. The link is valid for 72 hours.`);
  return tr(
    `Surel belum dapat dikirim. Sampaikan tautan di bawah kepada ${email} secara pribadi; tautan berlaku 72 jam dan hanya untuk orang tersebut.`,
    `The email could not be sent. Pass the link below to ${email} privately; it is valid for 72 hours and only for that person.`,
  );
}
