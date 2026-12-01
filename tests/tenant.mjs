/*
 * Uji isolasi organisasi (SaaS): pengelola sistem membuat organisasi baru, Admin-nya membuat kata sandi dari tautan
 * undangan, lalu dipastikan tidak dapat melihat data organisasi lain. Diakhiri penonaktifan dan penghapusan organisasi.
 * Jalankan setelah prisma/seed.ts: node tests/tenant.mjs (server di :3000, tanpa SMTP agar tautan tampil di layar).
 */
import { chromium } from "playwright";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const PASSWORD = process.env.SEED_PASSWORD || "PeduliUji2026";
const NEW_PASSWORD = "IsolasiUji2026";
const ORG = `PT Uji Isolasi ${Date.now().toString(36)}`;
const ADMIN_EMAIL = `admin.${Date.now().toString(36)}@contoh.test`;

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await ctx.newPage();
const ok = (cond, msg) => {
  if (!cond) throw new Error("GAGAL: " + msg);
  console.log("OK  ", msg);
};
/** Menunggu teks tampil (navigasi dari aksi server berjalan di sisi peramban) */
const seen = (text) => page.getByText(text).first().waitFor({ timeout: 20000 }).then(() => true, () => false);
async function login(email, password) {
  await page.goto(`${BASE}/masuk`, { waitUntil: "networkidle" });
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  // Tunggu sampai pindah halaman, atau kembali ke /masuk dengan pesan galat
  await page.waitForURL((u) => !u.pathname.startsWith("/masuk") || u.search.includes("error"), { timeout: 60000 });
  await page.waitForLoadState("networkidle");
}
async function logout() {
  await ctx.clearCookies();
}

// 1. Pengelola sistem masuk dan diarahkan ke konsol
await login("pengelola@nusasafety.local", PASSWORD);
ok(page.url().includes("/operator"), "Pengelola sistem masuk ke konsol organisasi");

// 2. Mengambil satu laporan, foto, dan hadiah organisasi contoh sebagai sasaran uji akses lintas organisasi
await page.locator(".card", { hasText: "PT Contoh Industri" }).getByRole("button", { name: "Buka" }).click();
await page.waitForURL(/beranda/);
ok(await seen("sebagai Pengelola sistem Nusa Safety"), "Pita pengelola sistem tampil saat membuka organisasi");
await page.goto(`${BASE}/laporan`, { waitUntil: "networkidle" });
const href = await page.locator('a[href^="/laporan/"]').filter({ hasText: /PDL-/ }).first().getAttribute("href");
const reportId = href.split("/")[2].split("?")[0];
await page.goto(`${BASE}${href}`, { waitUntil: "networkidle" });
const photoSrc = await page.locator('img[src^="/api/foto/"]').first().getAttribute("src");
const photoId = photoSrc.split("/")[3].split("?")[0];
ok(reportId && photoId, `Sasaran uji: laporan ${reportId}, foto ${photoId}`);
const own = await page.request.get(`${BASE}/api/foto/${photoId}`);
ok(own.status() === 200, "Pengelola sistem dapat membuka foto organisasi yang sedang dibuka");
await page.getByRole("button", { name: "Kembali ke konsol" }).click();
await page.waitForURL(/operator/);

// 3. Membuat organisasi baru beserta Admin pertama; tanpa SMTP tautan undangan ditampilkan
await page.getByRole("button", { name: "Organisasi baru" }).click();
await page.fill('input[name="name"]', ORG);
await page.fill('input[name="adminName"]', "Admin Uji");
await page.fill('input[name="adminEmail"]', ADMIN_EMAIL);
await page.getByRole("button", { name: "Buat organisasi dan kirim undangan" }).click();
const linkInput = page.locator('input[readonly][value*="/akun/tautan/"]');
await linkInput.waitFor({ timeout: 20000 });
const invite = await linkInput.inputValue();
ok(invite.includes("/akun/tautan/"), "Organisasi dibuat dan tautan undangan tersedia");

// 4. Admin baru membuat kata sandi dari tautan; tautan hanya sekali pakai
await logout();
await page.goto(invite, { waitUntil: "networkidle" });
ok(await seen(ORG), "Halaman tautan menampilkan nama organisasi");
await page.fill('input[name="password"]', "pendek");
await page.fill('input[name="confirm"]', "pendek");
await page.locator('input[name="password"]').evaluate((el) => el.removeAttribute("minlength"));
await page.locator('input[name="confirm"]').evaluate((el) => el.removeAttribute("minlength"));
await page.getByRole("button", { name: "Simpan kata sandi" }).click();
await page.waitForLoadState("networkidle");
ok(await seen("minimal 10 karakter"), "Kata sandi pendek ditolak");
await page.fill('input[name="password"]', NEW_PASSWORD);
await page.fill('input[name="confirm"]', NEW_PASSWORD);
await page.getByRole("button", { name: "Simpan kata sandi" }).click();
await page.waitForURL(/masuk\?error=tautan/);
ok(true, "Kata sandi tersimpan dari tautan undangan");
await page.goto(invite, { waitUntil: "networkidle" });
ok(await seen("Tautan tidak dapat dipakai"), "Tautan undangan tidak dapat dipakai dua kali");

// 5. Admin organisasi baru: tidak melihat data organisasi lain
await login(ADMIN_EMAIL, "salah-kata-sandi-1");
ok(page.url().includes("error=salah") && (await seen("Surel atau kata sandi tidak sesuai")), `Kata sandi salah ditolak (${page.url()})`);
await login(ADMIN_EMAIL, NEW_PASSWORD);
ok(page.url().includes("/beranda"), "Admin organisasi baru masuk ke beranda");
ok(await seen(ORG), "Nama organisasi baru tampil di aplikasi");
await page.goto(`${BASE}/laporan`, { waitUntil: "networkidle" });
ok((await page.locator('a[href^="/laporan/"]').filter({ hasText: /PDL-/ }).count()) === 0, "Daftar laporan organisasi baru kosong");
const other = await page.goto(`${BASE}/laporan/${reportId}`, { waitUntil: "networkidle" });
ok(other.status() === 404, "Laporan organisasi lain tidak dapat dibuka (404)");
ok((await page.request.get(`${BASE}/api/foto/${photoId}`)).status() === 404, "Foto organisasi lain tidak dapat diunduh (404)");
ok((await page.request.get(`${BASE}/api/organisasi/org_contoh/logo`)).status() === 404, "Logo organisasi lain tidak dapat diunduh (404)");
await page.goto(`${BASE}/laporan/${reportId}/cetak`, { waitUntil: "networkidle" });
ok(!(await page.getByText(/PDL-\d{6}-\d{4}/).count()), "Cetak laporan organisasi lain tidak menampilkan isinya");
await page.goto(`${BASE}/admin/pengguna`, { waitUntil: "networkidle" });
ok(!(await page.getByText("@demo.peduli.local").count()), "Daftar pengguna hanya berisi akun organisasi sendiri");
await page.goto(`${BASE}/admin/audit`, { waitUntil: "networkidle" });
ok(!(await page.getByText("SEED").count()), "Jejak audit organisasi lain tidak tampil");
await page.goto(`${BASE}/statistik`, { waitUntil: "networkidle" });
ok(await seen(ORG), "Statistik memakai nama organisasi sendiri");
await page.goto(`${BASE}/operator`, { waitUntil: "networkidle" });
ok(!page.url().includes("/operator"), "Admin organisasi tidak dapat membuka konsol pengelola sistem");

// 6. Kode area boleh sama antarorganisasi (unik per organisasi)
await page.goto(`${BASE}/admin/area`, { waitUntil: "networkidle" });
const areaForm = page.locator("form", { has: page.locator('input[name="code"]') }).first();
await areaForm.locator('input[name="code"]').fill("PRD");
await areaForm.locator('input[name="name"]').fill("Produksi uji");
await areaForm.getByRole("button", { name: /Simpan|Tambah/ }).first().click();
await page.waitForTimeout(1500);
ok(await seen("Area tersimpan"), "Kode area PRD dapat dipakai lagi di organisasi lain");

// 7. Lupa kata sandi menjawab sama untuk surel terdaftar maupun tidak
await logout();
await page.goto(`${BASE}/masuk/lupa`, { waitUntil: "networkidle" });
ok(await seen("Pengiriman surel belum tersedia"), "Lupa kata sandi menjelaskan surel belum diatur");

// 8. Pengelola sistem menonaktifkan lalu menghapus organisasi uji
await login("pengelola@nusasafety.local", PASSWORD);
await page.locator(".card", { hasText: ORG }).getByRole("link", { name: "Kelola" }).click();
await page.waitForURL(/operator\/organisasi/);
await page.locator('input[name="active"]').uncheck();
await page.getByRole("button", { name: "Simpan", exact: true }).first().click();
await page.getByText("Data organisasi tersimpan").waitFor();
ok(true, "Langganan organisasi uji dinonaktifkan");
await logout();
await login(ADMIN_EMAIL, NEW_PASSWORD);
ok(await seen("tidak aktif"), "Akun organisasi nonaktif tidak dapat masuk");
await login("pengelola@nusasafety.local", PASSWORD);
await page.locator(".card", { hasText: ORG }).getByRole("link", { name: "Kelola" }).click();
await page.waitForURL(/operator\/organisasi/);
await page.fill('input[name="confirm"]', ORG);
await page.getByRole("button", { name: "Hapus organisasi" }).click();
await page.getByText("seluruh datanya telah dihapus").waitFor({ timeout: 30000 });
ok(true, "Organisasi uji dan seluruh datanya dihapus");
await page.goto(`${BASE}/operator`, { waitUntil: "networkidle" });
ok(!(await page.getByText(ORG).count()), "Organisasi uji tidak lagi tercantum");

await browser.close();
console.log("\nSELESAI: uji isolasi organisasi lulus.");
