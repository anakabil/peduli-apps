import { db } from "./db";
import { OPERATOR_ORG_ID } from "./session";

/**
 * Menghapus satu organisasi beserta seluruh datanya dalam satu transaksi: laporan dan fotonya, poin, penukaran,
 * hadiah, konsultasi, notifikasi, langganan notifikasi ponsel, jejak audit organisasi, akun, area, pengaturan,
 * dan pencacah nomor laporan. Organisasi operator tidak dapat dihapus. Tidak dapat dibatalkan.
 */
export async function purgeOrganization(orgId: string) {
  if (orgId === OPERATOR_ORG_ID) throw new Error("Organisasi operator tidak dapat dihapus.");
  return db.$transaction(
    async (tx) => {
      const org = await tx.organization.findUnique({ where: { id: orgId }, select: { id: true, isOperator: true } });
      if (!org) return null;
      if (org.isOperator) throw new Error("Organisasi operator tidak dapat dihapus.");
      const O = { organizationId: orgId };
      const users = { user: O };
      const done = {
        notifikasi: (await tx.notification.deleteMany({ where: users })).count,
        perangkat: (await tx.pushSubscription.deleteMany({ where: users })).count,
        penukaran: (await tx.redemption.deleteMany({ where: O })).count,
        poin: (await tx.pointLedger.deleteMany({ where: O })).count,
        konsultasi: (await tx.consultation.deleteMany({ where: O })).count,
        // Foto dan riwayat laporan ikut terhapus (onDelete: Cascade)
        laporan: (await tx.report.deleteMany({ where: O })).count,
        hadiah: (await tx.reward.deleteMany({ where: O })).count,
        jejakAudit: (await tx.auditLog.deleteMany({ where: O })).count,
        akun: 0,
        area: 0,
      };
      // Rujukan antarakun dan area dilepas dulu agar urutan hapus tidak tertahan kunci asing
      await tx.user.updateMany({ where: O, data: { atasanId: null, areaId: null } });
      await tx.area.updateMany({ where: O, data: { managerId: null } });
      // Jejak tindakan pengelola sistem di organisasi lain tetap ada, tanpa nama pelaku dari organisasi ini
      await tx.reportEvent.updateMany({ where: { actor: O }, data: { actorId: null } });
      await tx.auditLog.updateMany({ where: { actor: O }, data: { actorId: null } });
      done.akun = (await tx.user.deleteMany({ where: O })).count;
      done.area = (await tx.area.deleteMany({ where: O })).count;
      await tx.setting.deleteMany({ where: { key: `alur:${orgId}` } });
      await tx.counter.deleteMany({ where: { key: { startsWith: `report:${orgId}:` } } });
      await tx.organization.delete({ where: { id: orgId } });
      return done;
    },
    { timeout: 120_000, maxWait: 10_000 },
  );
}

/** Menghapus organisasi demo yang masa berlakunya sudah habis; mengembalikan jumlah yang dihapus */
export async function purgeExpiredDemos(now = new Date()) {
  const expired = await db.organization.findMany({ where: { isDemo: true, demoExpiresAt: { lt: now } }, select: { id: true } });
  let n = 0;
  for (const o of expired) {
    try {
      if (await purgeOrganization(o.id)) n++;
    } catch (e) {
      console.error("[demo] gagal menghapus organisasi demo", o.id, e instanceof Error ? e.message : e);
    }
  }
  return n;
}
