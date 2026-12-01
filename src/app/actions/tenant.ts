"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { signIn, signOut, personaToken } from "@/auth";
import { db } from "@/lib/db";
import { audit } from "@/lib/notify";
import { getCurrentUser, requireSuperAdmin, ORG_COOKIE } from "@/lib/session";
import { purgeOrganization } from "@/lib/org-delete";

const COOKIE_OPTS = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };

/** Pengelola sistem membuka sebuah organisasi untuk melihat dan membantu mengelola datanya */
export async function enterOrgAction(orgId: string) {
  const admin = await requireSuperAdmin();
  const org = await db.organization.findUnique({ where: { id: orgId }, select: { id: true, isOperator: true } });
  if (!org || org.isOperator) redirect("/operator");
  (await cookies()).set(ORG_COOKIE, org.id, { ...COOKIE_OPTS, maxAge: 8 * 3600 });
  await audit({ orgId: org.id, actorId: admin.id }, "PENGELOLA_SISTEM_MEMBUKA_ORGANISASI", "Organization", org.id);
  redirect("/beranda");
}

/** Kembali ke konsol pengelola sistem */
export async function exitOrgAction() {
  (await cookies()).delete(ORG_COOKIE);
  redirect("/operator");
}

/** Berpindah ke akun peran contoh di organisasi demo milik sendiri */
export async function switchPersonaAction(targetId: string) {
  const me = await getCurrentUser();
  if (!me || !me.org.isDemo || me.viewingAs) redirect("/beranda");
  const target = await db.user.findFirst({ where: { id: targetId, organizationId: me.orgId, status: "ACTIVE" }, select: { id: true } });
  if (!target) redirect("/beranda");
  await signIn("demo-persona", { token: personaToken(target.id), redirectTo: "/beranda" });
}

/** Demo habis: hapus organisasi demo lama, lalu masuk lagi dengan Google untuk demo baru */
export async function restartDemoAction() {
  const me = await getCurrentUser();
  if (me && me.org.isDemo && !me.viewingAs) await purgeOrganization(me.orgId).catch(() => null);
  await signOut({ redirectTo: "/masuk" });
}
