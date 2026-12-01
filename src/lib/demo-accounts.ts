/**
 * Organisasi dan akun contoh untuk mode demo. Siapa pun yang mencoba PEDULI dengan akun Google mendapat
 * organisasi demo sendiri berisi area, akun peran contoh, dan katalog hadiah; organisasi itu dihapus otomatis
 * setelah DEMO_DAYS hari (src/app/api/cron/pengingat). Dipakai juga oleh seed pengembangan.
 * Tidak mengimpor klien basis data aplikasi agar bisa dipakai dari skrip seed.
 */
import type { PrismaClient } from "@prisma/client";

export const DEMO_DOMAIN = "@demo.peduli.local";
/** Masa berlaku organisasi demo */
export const DEMO_DAYS = 14;

/** Area contoh (koordinat kawasan industri contoh; sesuaikan di menu Area kerja) */
export const SAMPLE_AREAS = [
  { code: "PRD", name: "Produksi", lat: -5.9955, lng: 106.0152, radiusM: 400 },
  { code: "GDG", name: "Gudang", lat: -5.9968, lng: 106.0178, radiusM: 300 },
  { code: "UTL", name: "Utilitas", lat: -5.9942, lng: 106.0131, radiusM: 250 },
  { code: "LOG", name: "Logistik", lat: -5.998, lng: 106.016, radiusM: 350 },
  { code: "KTR", name: "Perkantoran", lat: -5.993, lng: 106.0165, radiusM: 200 },
] as const;

type Spec = { key: string; name: string; role: string; jabatan: string; departemen: string; area?: string; atasan?: string; nik?: string };

/** Urutan penting: atasan dibuat sebelum bawahan */
const SPECS: Spec[] = [
  { key: "admin", name: "Admin Program", role: "ADMIN", jabatan: "Pengelola Program PEDULI", departemen: "HSE" },
  { key: "direksi", name: "Hendra Wijaya", role: "DIREKSI", jabatan: "Direktur Operasional", departemen: "Direksi" },
  { key: "manager", name: "Budi Santoso", role: "MANAGER", jabatan: "Manager Produksi", departemen: "Produksi", area: "PRD" },
  { key: "manager2", name: "Sri Lestari", role: "MANAGER", jabatan: "Manager Gudang dan Logistik", departemen: "Supply Chain", area: "GDG" },
  { key: "superintendent", name: "Agus Prasetyo", role: "SUPERINTENDENT", jabatan: "Superintendent Produksi", departemen: "Produksi", area: "PRD", atasan: "manager" },
  { key: "superintendent2", name: "Dewi Anggraini", role: "SUPERINTENDENT", jabatan: "Superintendent Gudang", departemen: "Supply Chain", area: "GDG", atasan: "manager2" },
  { key: "pengawas", name: "Rizky Firmansyah", role: "PENGAWAS", jabatan: "Pengawas Shift A", departemen: "Produksi", area: "PRD", atasan: "superintendent", nik: "PDL-0101" },
  { key: "pengawas2", name: "Yuni Astuti", role: "PENGAWAS", jabatan: "Pengawas Gudang", departemen: "Supply Chain", area: "GDG", atasan: "superintendent2", nik: "PDL-0102" },
  { key: "pengawas3", name: "Dani Kurniawan", role: "PENGAWAS", jabatan: "Pengawas Utilitas", departemen: "Utilitas", area: "UTL", atasan: "superintendent", nik: "PDL-0103" },
];

/** Manager pengelola tiap area contoh */
const AREA_MANAGER: Record<string, string> = { PRD: "manager", UTL: "manager", KTR: "manager", GDG: "manager2", LOG: "manager2" };

export const SAMPLE_REWARDS = [
  { name: "Payung", description: "Contoh hadiah tingkat awal", pointsCost: 10, stock: 50, tier: "AWAL", icon: "umbrella" },
  { name: "Tumbler", description: "Contoh hadiah tingkat lanjut", pointsCost: 200, stock: 20, tier: "LANJUT", icon: "tumbler" },
  { name: "Sepatu keselamatan", description: "Contoh hadiah tingkat menengah", pointsCost: 100, stock: 15, tier: "MENENGAH", icon: "boots" },
  { name: "Voucher belanja", description: "Senilai Rp100.000", pointsCost: 60, stock: 30, tier: "MENENGAH", icon: "voucher" },
];

/** Katalog reward contoh untuk satu organisasi, hanya diisi bila katalognya masih kosong */
export async function ensureSampleRewards(client: PrismaClient, organizationId: string) {
  if ((await client.reward.count({ where: { organizationId } })) === 0) await client.reward.createMany({ data: SAMPLE_REWARDS.map((r) => ({ ...r, organizationId })) });
}

export type DemoUser = { id: string; role: string; atasanId: string | null };

/** Alamat surel akun peran contoh; akhiran membedakan organisasi demo satu dengan lainnya */
export const demoEmail = (key: string, suffix = "") => `${key}${suffix}${DEMO_DOMAIN}`;

/**
 * Memastikan area contoh dan akun peran contoh ada di satu organisasi.
 * overwrite=false: hanya membuat yang belum ada. overwrite=true (seed): menyelaraskan peran, atasan, dan manager area.
 */
export async function ensureDemoAccounts(client: PrismaClient, organizationId: string, opts: { overwrite?: boolean; suffix?: string } = {}) {
  const overwrite = !!opts.overwrite;
  const suffix = opts.suffix ?? "";
  const areaIds: Record<string, string> = {};
  const existingAreas = await client.area.findMany({ where: { organizationId, code: { in: SAMPLE_AREAS.map((a) => a.code) } } });
  for (const a of SAMPLE_AREAS) {
    const found = existingAreas.find((x) => x.code === a.code);
    areaIds[a.code] = found ? found.id : (await client.area.upsert({ where: { organizationId_code: { organizationId, code: a.code } }, create: { ...a, organizationId }, update: {} })).id;
  }

  const users: Record<string, DemoUser> = {};
  for (const s of SPECS) {
    const email = demoEmail(s.key, suffix);
    const data = {
      name: s.name,
      role: s.role,
      status: "ACTIVE",
      jabatan: s.jabatan,
      departemen: s.departemen,
      areaId: s.area ? areaIds[s.area] : null,
      atasanId: s.atasan ? users[s.atasan]?.id ?? null : null,
    };
    const existing = await client.user.findUnique({ where: { email }, select: { id: true, role: true, atasanId: true } });
    let u: DemoUser;
    if (!existing) {
      u = await client.user.create({ data: { organizationId, email, emailVerified: new Date(), ...data, nik: s.nik ?? null }, select: { id: true, role: true, atasanId: true } });
    } else if (overwrite) {
      u = await client.user.update({ where: { email }, data, select: { id: true, role: true, atasanId: true } });
    } else {
      u = existing;
    }
    users[s.key] = u;
  }

  for (const [code, key] of Object.entries(AREA_MANAGER)) {
    const managerId = users[key].id;
    if (overwrite) await client.area.update({ where: { id: areaIds[code] }, data: { managerId } });
    else await client.area.updateMany({ where: { id: areaIds[code], managerId: null }, data: { managerId } });
  }
  return { users, areaIds };
}

/** Akun peran contoh yang dapat dicoba bergantian di organisasi demo, berurutan sesuai SPECS */
export const DEMO_PERSONAS = SPECS.map((s) => ({ key: s.key, name: s.name, role: s.role, jabatan: s.jabatan }));

/**
 * Organisasi demo baru untuk seseorang yang masuk dengan Google. Pemiliknya menjadi Admin organisasi itu,
 * ditemani akun peran contoh agar seluruh alur (lapor, verifikasi, keputusan, perbaikan) dapat dicoba.
 */
export async function createDemoOrganization(client: PrismaClient, owner: { email: string; name?: string | null; image?: string | null }) {
  const first = (owner.name ?? owner.email.split("@")[0]).split(/\s+/)[0];
  const org = await client.organization.create({
    data: { name: `Demo ${first}`.slice(0, 80), isDemo: true, demoExpiresAt: new Date(Date.now() + DEMO_DAYS * 86400_000), contactEmail: owner.email },
  });
  const suffix = `.${org.id.slice(-8)}`;
  await ensureDemoAccounts(client, org.id, { suffix });
  await ensureSampleRewards(client, org.id);
  const user = await client.user.create({
    data: { organizationId: org.id, email: owner.email, name: owner.name ?? null, image: owner.image ?? null, emailVerified: new Date(), role: "ADMIN", status: "ACTIVE", jabatan: "Pengelola program (demo)", departemen: "HSE" },
  });
  return { org, user };
}
