import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { db } from "./db";
import type { Role } from "./constants";

/** Organisasi operator (Nusa Safety), dibuat oleh migrasi 20261201000000_organisasi */
export const OPERATOR_ORG_ID = "org_operator";
/** Organisasi yang sedang dibuka pengelola sistem (hanya dibaca untuk akun pengelola sistem) */
export const ORG_COOKIE = "peduli_org";

const ORG_SELECT = {
  id: true,
  name: true,
  legalName: true,
  active: true,
  isOperator: true,
  isDemo: true,
  demoExpiresAt: true,
  logoUpdatedAt: true,
} as const;

export type OrgSummary = { id: string; name: string; legalName: string | null; active: boolean; isOperator: boolean; isDemo: boolean; demoExpiresAt: Date | null; logoUpdatedAt: Date | null };

const loadUser = cache(async () => {
  const session = await auth().catch(() => null);
  const id = session?.user?.id;
  if (!id) return null;
  const user = await db.user.findUnique({
    where: { id },
    include: { area: true, atasan: { select: { id: true, name: true, role: true } }, organization: { select: ORG_SELECT } },
  });
  if (!user) return null;

  // Organisasi aktif: organisasi akun itu sendiri, atau organisasi yang dibuka pengelola sistem.
  let org: OrgSummary = user.organization;
  let viewing = false;
  if (user.isSuperAdmin) {
    const selected = (await cookies()).get(ORG_COOKIE)?.value;
    if (selected && selected !== user.organizationId) {
      const other = await db.organization.findUnique({ where: { id: selected }, select: ORG_SELECT });
      if (other) {
        org = other;
        viewing = true;
      }
    }
  }
  return {
    ...user,
    /** Organisasi aktif. Semua kueri data wajib dibatasi dengan nilai ini, bukan dengan organizationId akun. */
    orgId: org.id,
    org,
    /** Pengelola sistem yang sedang membuka organisasi klien; bertindak dengan hak Admin di organisasi itu */
    viewingAs: viewing,
    homeOrganizationId: user.organizationId,
    role: viewing ? "ADMIN" : user.role,
  };
});

export type CurrentUser = NonNullable<Awaited<ReturnType<typeof loadUser>>>;

export async function getCurrentUser() {
  return loadUser();
}

export function demoExpired(org: Pick<OrgSummary, "isDemo" | "demoExpiresAt">) {
  return org.isDemo && !!org.demoExpiresAt && org.demoExpiresAt.getTime() < Date.now();
}

/** Alasan akun tidak boleh memakai aplikasi, atau null bila boleh */
export function blockReason(user: CurrentUser): "nonaktif" | "organisasi" | "demo" | "menunggu" | null {
  if (user.status === "INACTIVE") return "nonaktif";
  if (!user.isSuperAdmin && !user.org.active) return "organisasi";
  if (!user.isSuperAdmin && demoExpired(user.org)) return "demo";
  if (user.status !== "ACTIVE") return "menunggu";
  return null;
}

/** Mewajibkan pengguna aktif di organisasi aktif; opsional membatasi peran */
export async function requireUser(roles?: Role[]) {
  const user = await loadUser();
  if (!user) redirect("/masuk");
  const blocked = blockReason(user);
  if (blocked) redirect(`/menunggu${blocked === "menunggu" ? "" : `?alasan=${blocked}`}`);
  // Pengelola sistem bekerja dari konsol sampai membuka sebuah organisasi
  if (user.isSuperAdmin && user.org.isOperator) redirect("/operator");
  if (roles && !roles.includes(user.role as Role)) redirect("/beranda?error=akses");
  return user;
}

/** Konsol pengelola sistem Nusa Safety */
export async function requireSuperAdmin() {
  const user = await loadUser();
  if (!user) redirect("/masuk");
  if (!user.isSuperAdmin || user.status !== "ACTIVE") redirect("/beranda?error=akses");
  return user;
}

export function hasRole(user: { role: string }, roles: Role[]) {
  return roles.includes(user.role as Role);
}
