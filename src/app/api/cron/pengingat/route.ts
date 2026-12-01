import { NextResponse } from "next/server";
import { purgeExpiredDemos } from "@/lib/org-delete";
import { db } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { notify } from "@/lib/notify";
import { env } from "@/lib/env";
import { verifiersFor, managersForArea } from "@/lib/workflow";
import { bi, type Bi } from "@/lib/i18n";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Pengingat otomatis bila melewati batas waktu. Dijalankan harian oleh penjadwal (Vercel Cron atau cron server):
 * GET /api/cron/pengingat dengan header Authorization: Bearer CRON_SECRET.
 * Penerima ditentukan dengan aturan yang sama seperti alur kerja dan hanya pengguna aktif.
 * Pengingat dicatat pada jejak laporan hanya bila ada penerima.
 */
export async function GET(req: Request) {
  const secret = env("CRON_SECRET");
  const authz = req.headers.get("authorization");
  if (!secret || authz !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized. Atur CRON_SECRET dan kirim header Authorization: Bearer <secret>." }, { status: 401 });
  const now = new Date();
  // Organisasi klien yang aktif; demo yang sudah habis dan organisasi operator dilewati
  const orgs = await db.organization.findMany({
    where: { active: true, isOperator: false, OR: [{ isDemo: false }, { demoExpiresAt: null }, { demoExpiresAt: { gt: now } }] },
    select: { id: true },
  });
  const perOrg: Record<string, unknown> = {};
  let sent = 0;
  for (const org of orgs) {
    const r = await remindOrganization(org.id, now);
    perOrg[org.id] = r;
    if ("sent" in r) sent += r.sent ?? 0;
  }
  // Organisasi demo yang masa berlakunya habis dihapus beserta seluruh datanya
  const demosDeleted = await purgeExpiredDemos(now);
  return NextResponse.json({ ok: true, organizations: orgs.length, sent, demosDeleted, perOrg });
}

/** Pengingat batas waktu untuk satu organisasi, dengan pengaturan organisasi itu */
async function remindOrganization(orgId: string, now: Date) {
  const settings = await getSettings(orgId);
  if (!settings.reminders) return { skipped: "pengingat nonaktif" };

  const dayAgo = new Date(now.getTime() - 86400000);
  const reminded = new Set(
    (await db.reportEvent.findMany({ where: { type: "PENGINGAT", createdAt: { gte: dayAgo }, report: { organizationId: orgId } }, select: { reportId: true } })).map((e) => e.reportId)
  );
  const activeIds = async (ids: Array<string | null>) => {
    const list = ids.filter((x): x is string => !!x);
    if (!list.length) return [];
    return (await db.user.findMany({ where: { id: { in: list }, organizationId: orgId, status: "ACTIVE" }, select: { id: true } })).map((u) => u.id);
  };
  const stats = { sent: 0, unrouted: [] as string[] };
  // Judul dan isi dwibahasa: penerima melihatnya sesuai bahasa masing-masing (di luar permintaan pengguna, tanpa getTr)
  const remind = async (reportId: string, number: string, targets: string[], title: Bi, body: Bi, note: string) => {
    const n = await notify("PENGINGAT", targets, title, body, `/laporan/${reportId}`);
    if (n === 0) {
      stats.unrouted.push(number);
      return;
    }
    await db.reportEvent.create({ data: { reportId, type: "PENGINGAT", note } });
    stats.sent++;
  };

  // Verifikasi lewat batas: penerima sama dengan yang berwenang memverifikasi
  const verify = await db.report.findMany({ where: { organizationId: orgId, status: "MENUNGGU_VERIFIKASI", dueVerifyAt: { lt: now } }, select: { id: true, number: true, areaId: true, reporter: { select: { atasanId: true, areaId: true } } } });
  for (const r of verify) {
    if (reminded.has(r.id)) continue;
    await remind(r.id, r.number, await verifiersFor(orgId, r.reporter, r.areaId), bi(`Verifikasi ${r.number} melewati batas waktu`, `Verification of ${r.number} is past its deadline`), bi("Mohon segera diverifikasi.", "Please verify it promptly."), "Pengingat otomatis: verifikasi melewati batas waktu");
  }

  // Keputusan lewat batas: Manager aktif area (atau seluruh Manager aktif), tanpa pelapor bila peninjauan sejawat aktif
  const decide = await db.report.findMany({ where: { organizationId: orgId, status: "MENUNGGU_KEPUTUSAN", dueDecideAt: { lt: now } }, select: { id: true, number: true, areaId: true, reporterId: true } });
  for (const r of decide) {
    if (reminded.has(r.id)) continue;
    const managers = await managersForArea(orgId, r.areaId, settings.managerPeerReview ? r.reporterId : undefined);
    await remind(r.id, r.number, managers, bi(`Keputusan ${r.number} melewati batas waktu`, `Decision on ${r.number} is past its deadline`), bi("Mohon segera diputuskan.", "Please make a decision promptly."), "Pengingat otomatis: keputusan melewati batas waktu");
  }

  // Perbaikan lewat target: penanggung jawab dan pemutus yang masih aktif; cadangan Manager area
  const fix = await db.report.findMany({ where: { organizationId: orgId, status: { in: ["DALAM_PERBAIKAN", "MENUNGGU_PENUTUPAN"] }, targetDate: { lt: now } }, select: { id: true, number: true, areaId: true, picId: true, deciderId: true } });
  for (const r of fix) {
    if (reminded.has(r.id)) continue;
    let targets = await activeIds([r.picId, r.deciderId]);
    if (!targets.length) targets = await managersForArea(orgId, r.areaId);
    await remind(r.id, r.number, targets, bi(`Tindak lanjut ${r.number} melewati target`, `Follow-up on ${r.number} is past its target date`), bi("Perbaikan belum ditutup sesuai target.", "The corrective action was not closed by the target date."), "Pengingat otomatis: perbaikan melewati target");
  }

  return { sent: stats.sent, unrouted: stats.unrouted, checked: { verify: verify.length, decide: decide.length, fix: fix.length } };
}
