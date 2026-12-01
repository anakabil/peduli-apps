/*
 * Membuat (atau mengundang ulang) pengelola sistem Nusa Safety, lalu mencetak tautan sekali pakai untuk membuat
 * kata sandi (berlaku 72 jam). Pola sama dengan nscas:create-admin di NSCAS.
 *
 *   node scripts/create-admin.mjs EMAIL "NAMA LENGKAP"
 *
 * Membutuhkan DATABASE_URL dan AUTH_URL (alamat aplikasi, mis. https://peduli.nusasafety.co.id).
 * Kata sandi tidak pernah dibuat atau ditampilkan oleh skrip ini.
 */
import { createHash, randomBytes } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const [emailArg, ...nameParts] = process.argv.slice(2);
const email = String(emailArg ?? "").trim().toLowerCase();
const name = nameParts.join(" ").trim() || email.split("@")[0];
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Pemakaian: node scripts/create-admin.mjs EMAIL \"NAMA LENGKAP\"");
  process.exit(1);
}
const base = String(process.env.AUTH_URL ?? "").replace(/\/+$/, "");
if (!base) {
  console.error("AUTH_URL belum diatur (alamat aplikasi, mis. https://peduli.nusasafety.co.id).");
  process.exit(1);
}

const OPERATOR = "org_operator";
const db = new PrismaClient();
try {
  const op = await db.organization.findUnique({ where: { id: OPERATOR } });
  if (!op) throw new Error("Organisasi operator belum ada. Jalankan migrasi basis data terlebih dahulu.");
  const existing = await db.user.findUnique({ where: { email }, include: { organization: true } });
  if (existing && existing.organizationId !== OPERATOR) throw new Error(`Surel ${email} sudah terdaftar di organisasi ${existing.organization.name}.`);
  const user = existing
    ? await db.user.update({ where: { id: existing.id }, data: { isSuperAdmin: true, status: "ACTIVE", role: "ADMIN" } })
    : await db.user.create({ data: { organizationId: OPERATOR, email, name, role: "ADMIN", status: "ACTIVE", isSuperAdmin: true, invitedAt: new Date(), jabatan: "Pengelola sistem" } });
  const token = randomBytes(32).toString("base64url");
  const kind = user.passwordHash ? "RESET" : "INVITE";
  await db.$transaction([
    db.accountToken.deleteMany({ where: { userId: user.id, usedAt: null } }),
    db.accountToken.create({ data: { userId: user.id, kind, tokenHash: createHash("sha256").update(token).digest("hex"), expiresAt: new Date(Date.now() + 72 * 3600_000) } }),
  ]);
  await db.auditLog.create({ data: { organizationId: OPERATOR, actorId: null, action: existing ? "PENGELOLA_SISTEM_DIUNDANG_ULANG" : "PENGELOLA_SISTEM_DIBUAT", entity: "User", entityId: user.id, detail: JSON.stringify({ email, lewat: "scripts/create-admin.mjs" }) } });
  console.log(`Pengelola sistem: ${user.name} <${email}>`);
  console.log(`Tautan ${kind === "INVITE" ? "membuat" : "mengatur ulang"} kata sandi (72 jam, sekali pakai):`);
  console.log(`${base}/akun/tautan/${token}`);
} catch (e) {
  console.error(e instanceof Error ? e.message : e);
  process.exitCode = 1;
} finally {
  await db.$disconnect();
}
