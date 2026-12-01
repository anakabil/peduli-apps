"use server";

import { revalidatePath } from "next/cache";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/notify";
import { requireSuperAdmin, OPERATOR_ORG_ID } from "@/lib/session";
import { sendAccountLink, releaseDemoEmail, linkResultMessage, AccountLinkError } from "@/lib/accounts";
import { purgeOrganization } from "@/lib/org-delete";
import { normalizeLogo } from "@/lib/image";
import { getTr } from "@/lib/i18n-server";

type Result = { ok: boolean; message: string; link?: string | null };

const text = (fd: FormData, k: string, max = 200) => String(fd.get(k) ?? "").trim().slice(0, max);
const opt = (fd: FormData, k: string, max = 200) => text(fd, k, max) || null;
const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);

/** Organisasi pelanggan baru beserta Admin pertamanya; undangan dikirim ke surel Admin */
export async function createOrganizationAction(fd: FormData): Promise<Result> {
  const sa = await requireSuperAdmin();
  const { tr } = await getTr();
  const name = text(fd, "name", 120);
  const adminName = text(fd, "adminName", 120);
  const adminEmail = text(fd, "adminEmail", 200).toLowerCase();
  if (!name) return { ok: false, message: tr("Nama organisasi wajib diisi.", "Organisation name is required.") };
  if (!adminName || !validEmail(adminEmail)) return { ok: false, message: tr("Nama dan surel Admin pertama wajib diisi dengan benar.", "The first Admin's name and a valid email are required.") };
  if (!(await releaseDemoEmail(adminEmail))) return { ok: false, message: tr("Surel Admin sudah terdaftar di organisasi lain.", "The Admin email is already registered in another organisation.") };
  const { org, admin } = await db.$transaction(async (tx) => {
    const org = await tx.organization.create({
      data: { name, legalName: opt(fd, "legalName", 160), sector: opt(fd, "sector", 120), address: opt(fd, "address", 300), contactEmail: opt(fd, "contactEmail", 200) },
    });
    const admin = await tx.user.create({ data: { organizationId: org.id, email: adminEmail, name: adminName, role: "ADMIN", status: "ACTIVE", invitedAt: new Date(), jabatan: opt(fd, "adminJabatan", 120) } });
    return { org, admin };
  });
  await audit({ orgId: org.id, actorId: sa.id }, "ORGANISASI_DIBUAT", "Organization", org.id, { name, admin: adminEmail });
  const sent = await sendAccountLink(admin.id, "INVITE", { orgId: org.id, actorId: sa.id });
  revalidatePath("/operator");
  return { ok: true, message: `${tr(`Organisasi ${name} dibuat.`, `Organisation ${name} created.`)} ${linkResultMessage(sent, adminEmail, tr, "INVITE")}`, link: sent.url };
}

/** Mengubah data organisasi dan status langganannya */
export async function updateOrganizationAction(orgId: string, fd: FormData): Promise<Result> {
  const sa = await requireSuperAdmin();
  const { tr } = await getTr();
  const before = await db.organization.findUnique({ where: { id: orgId } });
  if (!before) return { ok: false, message: tr("Organisasi tidak ditemukan.", "Organisation not found.") };
  const name = text(fd, "name", 120);
  if (!name) return { ok: false, message: tr("Nama organisasi wajib diisi.", "Organisation name is required.") };
  const active = before.isOperator ? true : fd.get("active") === "on";
  const data = { name, legalName: opt(fd, "legalName", 160), sector: opt(fd, "sector", 120), address: opt(fd, "address", 300), contactEmail: opt(fd, "contactEmail", 200), active };
  await db.organization.update({ where: { id: orgId }, data });
  await audit({ orgId, actorId: sa.id }, "ORGANISASI_DIPERBARUI", "Organization", orgId, {
    before: { name: before.name, legalName: before.legalName, sector: before.sector, active: before.active },
    after: { name: data.name, legalName: data.legalName, sector: data.sector, active },
  });
  revalidatePath("/operator");
  revalidatePath(`/operator/organisasi/${orgId}`);
  return { ok: true, message: tr("Data organisasi tersimpan.", "Organisation details saved.") };
}

const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Unggah atau hapus logo organisasi (JPG, PNG, WEBP sampai 5 MB; disimpan sebagai PNG) */
export async function saveLogoAction(orgId: string, fd: FormData): Promise<Result> {
  const sa = await requireSuperAdmin();
  const { tr } = await getTr();
  if (!(await db.organization.findUnique({ where: { id: orgId }, select: { id: true } }))) return { ok: false, message: tr("Organisasi tidak ditemukan.", "Organisation not found.") };
  if (fd.get("remove") === "1") {
    await db.organization.update({ where: { id: orgId }, data: { logoData: null, logoMime: null, logoUpdatedAt: null } });
    await audit({ orgId, actorId: sa.id }, "LOGO_ORGANISASI_DIHAPUS", "Organization", orgId);
  } else {
    const f = fd.get("logo");
    if (!(f instanceof File) || f.size === 0) return { ok: false, message: tr("Pilih berkas logo.", "Choose a logo file.") };
    if (!LOGO_TYPES.includes(f.type)) return { ok: false, message: tr("Logo harus JPG, PNG, atau WEBP. SVG tidak diterima.", "The logo must be JPG, PNG, or WEBP. SVG is not accepted.") };
    if (f.size > 5 * 1024 * 1024) return { ok: false, message: tr("Ukuran logo maksimal 5 MB.", "The logo must not exceed 5 MB.") };
    let png: Uint8Array<ArrayBuffer>;
    try {
      png = await normalizeLogo(new Uint8Array(await f.arrayBuffer()));
    } catch {
      return { ok: false, message: tr("Berkas logo tidak dapat dibaca.", "The logo file could not be read.") };
    }
    await db.organization.update({ where: { id: orgId }, data: { logoData: png, logoMime: "image/png", logoUpdatedAt: new Date() } });
    await audit({ orgId, actorId: sa.id }, "LOGO_ORGANISASI_DIUNGGAH", "Organization", orgId);
  }
  revalidatePath(`/operator/organisasi/${orgId}`);
  revalidatePath("/", "layout");
  return { ok: true, message: tr("Logo diperbarui.", "Logo updated.") };
}

/**
 * Menambah akun ke organisasi lewat undangan. Di organisasi pelanggan akun menjadi Admin organisasi; di organisasi
 * Nusa Safety akun menjadi Pengelola sistem.
 */
export async function inviteMemberAction(orgId: string, fd: FormData): Promise<Result> {
  const sa = await requireSuperAdmin();
  const { tr } = await getTr();
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { id: true, isOperator: true, isDemo: true } });
  if (!org || org.isDemo) return { ok: false, message: tr("Organisasi tidak ditemukan.", "Organisation not found.") };
  const name = text(fd, "name", 120);
  const email = text(fd, "email", 200).toLowerCase();
  if (!name || !validEmail(email)) return { ok: false, message: tr("Nama dan surel wajib diisi dengan benar.", "A name and a valid email are required.") };
  if (!(await releaseDemoEmail(email))) return { ok: false, message: tr("Surel sudah terdaftar di organisasi lain atau di organisasi ini.", "This email is already registered in this or another organisation.") };
  let u;
  try {
    u = await db.user.create({ data: { organizationId: org.id, email, name, role: "ADMIN", status: "ACTIVE", invitedAt: new Date(), isSuperAdmin: org.isOperator, jabatan: opt(fd, "jabatan", 120) } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { ok: false, message: tr("Surel sudah terdaftar.", "This email is already registered.") };
    throw e;
  }
  await audit({ orgId: org.id, actorId: sa.id }, org.isOperator ? "PENGELOLA_SISTEM_DIBUAT" : "PENGGUNA_DIBUAT", "User", u.id, { email, role: "ADMIN" });
  const sent = await sendAccountLink(u.id, "INVITE", { orgId: org.id, actorId: sa.id });
  revalidatePath(`/operator/organisasi/${orgId}`);
  return { ok: true, message: `${tr(`Akun ${email} dibuat.`, `Account ${email} created.`)} ${linkResultMessage(sent, email, tr, "INVITE")}`, link: sent.url };
}

/** Mengirim undangan ulang atau tautan atur ulang kata sandi ke akun di organisasi mana pun */
export async function memberLinkAction(userId: string): Promise<Result> {
  const sa = await requireSuperAdmin();
  const { tr } = await getTr();
  const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, email: true, passwordHash: true, organizationId: true, organization: { select: { isDemo: true } } } });
  if (!u?.email || u.organization.isDemo) return { ok: false, message: tr("Akun tidak ditemukan.", "Account not found.") };
  const kind = u.passwordHash ? "RESET" : "INVITE";
  try {
    const sent = await sendAccountLink(u.id, kind, { orgId: u.organizationId, actorId: sa.id });
    return { ok: true, message: linkResultMessage(sent, u.email, tr, kind), link: sent.url };
  } catch (e) {
    if (e instanceof AccountLinkError && e.code === "TERLALU_CEPAT") return { ok: false, message: tr("Tautan baru saja dikirim. Tunggu satu menit.", "A link was just sent. Wait one minute.") };
    if (e instanceof AccountLinkError && e.code === "AKUN_NONAKTIF") return { ok: false, message: tr("Akun ini nonaktif.", "This account is inactive.") };
    throw e;
  }
}

/** Mengaktifkan atau menonaktifkan akun (pengelola sistem tidak dapat menonaktifkan dirinya sendiri) */
export async function setMemberActiveAction(userId: string, active: boolean): Promise<Result> {
  const sa = await requireSuperAdmin();
  const { tr } = await getTr();
  if (userId === sa.id) return { ok: false, message: tr("Anda tidak dapat menonaktifkan akun sendiri.", "You cannot deactivate your own account.") };
  const u = await db.user.findUnique({ where: { id: userId }, select: { id: true, organizationId: true, isSuperAdmin: true } });
  if (!u) return { ok: false, message: tr("Akun tidak ditemukan.", "Account not found.") };
  if (!active && u.isSuperAdmin) {
    const left = await db.user.count({ where: { isSuperAdmin: true, status: "ACTIVE", id: { not: u.id } } });
    if (left === 0) return { ok: false, message: tr("Pengelola sistem aktif terakhir tidak dapat dinonaktifkan.", "The last active system administrator cannot be deactivated.") };
  }
  await db.user.update({ where: { id: u.id }, data: { status: active ? "ACTIVE" : "INACTIVE" } });
  await audit({ orgId: u.organizationId, actorId: sa.id }, active ? "AKUN_DIAKTIFKAN" : "AKUN_DINONAKTIFKAN", "User", u.id);
  revalidatePath(`/operator/organisasi/${u.organizationId}`);
  return { ok: true, message: active ? tr("Akun diaktifkan.", "Account activated.") : tr("Akun dinonaktifkan.", "Account deactivated.") };
}

/**
 * Menghapus organisasi pelanggan beserta seluruh datanya. Syarat: organisasi sudah dinonaktifkan dan nama organisasi
 * diketik ulang persis. Tidak dapat dibatalkan; cadangan basis data harian tetap tersedia sesuai masa simpannya.
 */
export async function deleteOrganizationAction(orgId: string, fd: FormData): Promise<Result> {
  const sa = await requireSuperAdmin();
  const { tr } = await getTr();
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { id: true, name: true, active: true, isOperator: true, isDemo: true } });
  if (!org || org.isOperator || orgId === OPERATOR_ORG_ID) return { ok: false, message: tr("Organisasi ini tidak dapat dihapus.", "This organisation cannot be deleted.") };
  if (org.active && !org.isDemo) return { ok: false, message: tr("Nonaktifkan organisasi terlebih dahulu, lalu hapus.", "Deactivate the organisation first, then delete it.") };
  if (text(fd, "confirm", 200) !== org.name) return { ok: false, message: tr("Nama organisasi yang diketik tidak sama.", "The organisation name you typed does not match.") };
  const done = await purgeOrganization(org.id);
  await audit({ orgId: null, actorId: sa.id }, "ORGANISASI_DIHAPUS", "Organization", org.id, { name: org.name, ...done });
  revalidatePath("/operator");
  return { ok: true, message: tr(`Organisasi ${org.name} dan seluruh datanya telah dihapus.`, `Organisation ${org.name} and all of its data have been deleted.`) };
}
