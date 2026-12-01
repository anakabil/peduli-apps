/* Uji alur ujung ke ujung PEDULI Apps dengan akun peran organisasi contoh (prisma/seed.ts). Jalankan: node tests/e2e.mjs (server di :3000) */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const BASE = process.env.BASE_URL || "http://localhost:3000";
const S = process.env.SHOTS || fs.mkdtempSync("/tmp/peduli-shots-");
const tmp = fs.mkdtempSync("/tmp/peduli-e2e-");
const photo = path.join(tmp, "foto.jpg");
await sharp({ create: { width: 1600, height: 1200, channels: 3, background: "#2f3e46" } }).jpeg().toFile(photo);

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, geolocation: { latitude: -5.9955, longitude: 106.0152 }, permissions: ["geolocation"], acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on("console", (m) => { if (m.type() === "error" && !/favicon|404/.test(m.text())) errors.push(m.text().slice(0, 200)); });
page.on("response", (r) => { if (r.status() >= 500) errors.push(`HTTP ${r.status()} ${r.url()}`); });
const ok = (cond, msg) => { if (!cond) throw new Error("GAGAL: " + msg); console.log("OK  ", msg); };

const PASSWORD = process.env.SEED_PASSWORD || "PeduliUji2026";
const EMAIL = { Pengawas: "pengawas", Superintendent: "superintendent", Manager: "manager", Admin: "admin", Direksi: "direksi" };
/** Masuk dengan surel dan kata sandi akun peran contoh (organisasi contoh dari prisma/seed.ts) */
async function login(label) {
  await page.goto(`${BASE}/masuk`, { waitUntil: "networkidle" });
  await page.fill('input[name="email"]', `${EMAIL[label]}@demo.peduli.local`);
  await page.fill('input[name="password"]', PASSWORD);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
  await page.waitForURL(/beranda/, { timeout: 30000 }).catch(async () => {
    await page.screenshot({ path: `${S}/e2e-gagal-masuk.png`, fullPage: true });
    throw new Error(`Gagal masuk sebagai ${label}: ${page.url()}`);
  });
}
async function logout() {
  await page.goto(`${BASE}/profil`);
  await page.locator('button:has-text("Keluar")').first().click();
  await page.waitForURL(/masuk/);
}

// 1. Pengawas membuat laporan bahaya dengan foto dan GPS
await login("Pengawas");
await page.goto(`${BASE}/lapor`, { waitUntil: "networkidle" });
await page.waitForSelector("text=akurasi", { timeout: 15000 });
await page.locator('input[type="file"]').setInputFiles(photo);
await page.waitForSelector('img[alt="Foto 1"]');
ok((await page.locator("#lokasi option:checked").textContent()).includes("Produksi"), "Lokasi terisi otomatis dari GPS");
ok((await page.locator('img[src^="/ikon/kategori/"]').count()) === 6 && (await page.locator('img[src^="/ikon/jenis/"]').count()) === 6, "Jenis dan sumber bahaya memakai ikon 3D");
ok((await page.locator('img[src^="/ikon/menu/"]').count()) >= 4, "Menu memakai ikon dua warna");
await page.getByRole("radio", { name: "Near miss / nyaris celaka" }).click();
await page.getByRole("radio", { name: "Peralatan" }).click();
await page.locator("#uraian").fill("Forklift hampir menabrak pekerja di tikungan rak B karena cermin cembung pecah.");
await page.locator("#dampak").fill("Pekerja tertabrak forklift.");
await page.getByRole("radio", { name: /^Tinggi/ }).click();
await page.locator("#cepat").fill("Pasang rambu berhenti sementara.");
await page.locator("#pencegahan").fill("Ganti cermin cembung dan pasang pembatas kecepatan.");
await page.locator("#pic").selectOption({ index: 1 });
ok(await page.getByText("bukan mencari kesalahan").count(), "Keterangan anti menyalahkan tampil di formulir");
await page.screenshot({ path: `${S}/e2e-01-form.png`, fullPage: true });
await page.getByRole("button", { name: "Kirim laporan" }).click();
await page.waitForURL(/\/laporan\/[a-z0-9]+$/, { timeout: 30000 });
const reportUrl = page.url();
const number = (await page.getByText(/^PDL-\d{6}-\d{4}$/).first().textContent()).trim();
ok(/^PDL-\d{6}-\d{4}$/.test(number), `Laporan dibuat dengan nomor ${number}`);
ok(await page.getByText("Menunggu verifikasi").count(), "Status awal menunggu verifikasi (jalur A)");
ok(await page.getByText("Eskalasi Manager").count(), "Risiko Tinggi dieskalasi otomatis");
ok(await page.getByText("Produksi").count(), "Area ditentukan dari koordinat GPS");
ok(await page.getByText("Ganti cermin cembung dan pasang pembatas kecepatan.").count(), "Usulan perbaikan tampil di detail laporan");
ok(await page.getByText("Pekerja tertabrak forklift.").count() && await page.getByText("Pasang rambu berhenti sementara.").count(), "Dampak dan perbaikan cepat tampil di detail laporan");
await page.goto(`${BASE}/laporan`, { waitUntil: "networkidle" });
const thumbSrc = await page.locator('img[src*="ukuran=kecil"]').first().getAttribute("src");
const thumbRes = await page.request.get(`${BASE}${thumbSrc}`);
const thumbLen = (await thumbRes.body()).length;
ok(thumbRes.ok() && thumbLen < 40000 && /immutable/.test(thumbRes.headers()["cache-control"] ?? ""), `Daftar laporan memakai gambar kecil (${Math.round(thumbLen / 1024)} KB) dengan cache panjang`);
await page.goto(reportUrl, { waitUntil: "networkidle" });
await page.screenshot({ path: `${S}/e2e-02-detail-baru.png`, fullPage: true });
await logout();

// 2. Superintendent memverifikasi valid
await login("Superintendent");
await page.goto(`${BASE}/verifikasi`, { waitUntil: "networkidle" });
ok(await page.getByText(number).count(), "Laporan muncul di antrean verifikasi Superintendent");
await page.goto(reportUrl, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Valid" }).click();
await page.locator('textarea[name="note"]').fill("Foto dan lokasi sesuai, uraian jelas.");
await page.getByRole("button", { name: "Simpan verifikasi" }).click();
await page.waitForSelector("text=Menunggu keputusan", { timeout: 15000 });
ok(true, "Verifikasi valid tersimpan, status menunggu keputusan");
ok(await page.getByText("Poin diberikan kepada pelapor").count(), "Poin diberikan setelah verifikasi");
await page.screenshot({ path: `${S}/e2e-03-verifikasi.png`, fullPage: true });
await logout();

// 3. Manager memutuskan setuju
await login("Manager");
await page.goto(`${BASE}/admin/akuntabilitas`, { waitUntil: "networkidle" });
ok(await page.getByText("Penanggung jawab per area").count() && await page.getByText("Produksi").count(), "Manager dapat membuka matriks akuntabilitas per area");
await page.screenshot({ path: `${S}/e2e-akuntabilitas.png`, fullPage: true });
await page.goto(`${BASE}/keputusan`, { waitUntil: "networkidle" });
ok(await page.getByText(number).count(), "Laporan muncul di antrean keputusan Manager");
await page.goto(reportUrl, { waitUntil: "networkidle" });
await page.locator('select[name="picId"]').selectOption({ index: 1 });
await page.locator('input[name="resourceTenaga"]').fill("2 teknisi");
await page.locator('input[name="resourceBiaya"]').fill("Rp2.000.000");
const target = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
await page.locator('input[name="targetDate"]').fill(target);
await page.getByRole("radio", { name: /Rekayasa teknik/ }).click();
await page.getByRole("button", { name: "Simpan keputusan" }).click();
await page.waitForSelector("text=Dalam perbaikan", { timeout: 15000 });
ok(true, "Keputusan Manager tersimpan, status dalam perbaikan");
await page.screenshot({ path: `${S}/e2e-04-keputusan.png`, fullPage: true });

// 4. Manager memperbarui progres dan menyelesaikan perbaikan
await page.locator('input[type="checkbox"]').first().check();
await page.locator('textarea[name="note"]').fill("Cermin cembung diganti, pembatas kecepatan dipasang.");
await page.getByRole("button", { name: "Ajukan penutupan" }).click();
await page.waitForSelector("text=Menunggu penutupan", { timeout: 15000 });
ok(true, "Perbaikan selesai, menunggu penutupan");

// 5. Manager menutup dengan usulan diterapkan
await page.locator('input[name="suggestionApplied"]').check();
await page.locator('textarea[name="note"]').fill("Hasil diverifikasi di lapangan.");
await page.getByRole("button", { name: "Simpan" }).last().click();
await page.waitForSelector("text=Diterapkan", { timeout: 15000 });
const pointsText = await page.getByText("Poin diberikan kepada pelapor").textContent();
ok(/\d+/.test(pointsText), `Laporan ditutup dengan bonus usulan: ${pointsText.trim()}`);
await page.screenshot({ path: `${S}/e2e-05-selesai.png`, fullPage: true });

// Cetak laporan
await page.goto(`${reportUrl}/cetak`, { waitUntil: "networkidle" });
await page.screenshot({ path: `${S}/e2e-06-cetak.png`, fullPage: true });
await logout();

// 6. Pengawas melihat poin dan menukar hadiah
await login("Pengawas");
await page.goto(`${BASE}/poin`, { waitUntil: "networkidle" });
ok(await page.getByText("Bonus usulan perbaikan diterapkan").count(), "Riwayat poin memuat bonus usulan");
await page.screenshot({ path: `${S}/e2e-07-poin.png`, fullPage: true });
// Basis data baru: poin pelapor bisa belum cukup untuk hadiah termurah, tombol harus nonaktif
let redeemed = false;
const tukar = page.locator('button:has-text("Tukar poin"):not([disabled])');
if (await tukar.count()) {
  await tukar.first().click();
  await page.getByRole("button", { name: "Ya, tukar" }).click();
  await page.waitForSelector("text=diajukan", { timeout: 15000 });
  ok(true, "Penukaran hadiah diajukan");
  redeemed = true;
} else {
  ok(await page.locator("button[disabled]", { hasText: /Kurang \d+ poin/ }).count(), "Tombol tukar nonaktif dan menyebut kekurangan poin");
}
await page.goto(`${BASE}/notifikasi`, { waitUntil: "networkidle" });
ok(await page.getByText(number).count(), "Notifikasi pelapor memuat nomor laporan");
await logout();

// 7. Admin: penukaran, statistik, ekspor
await login("Admin");
await page.goto(`${BASE}/admin/penukaran`, { waitUntil: "networkidle" });
if (redeemed) {
  await page.getByRole("button", { name: "Selesai" }).first().click();
  await page.waitForTimeout(1500);
  ok(await page.getByText("Riwayat").count(), "Penukaran diproses admin");
}
// Katalog reward: hadiah baru dengan foto dan ikon 3D
await page.goto(`${BASE}/admin/reward`, { waitUntil: "networkidle" });
ok(await page.locator('img[src^="/rewards/"]').count() > 30, "Katalog dan pilihan ikon memakai ikon 3D berwarna");
const addReward = page.locator("form").last();
await addReward.locator('input[name="name"]').fill("Piala apresiasi uji");
await addReward.locator('input[name="pointsCost"]').fill("15");
await addReward.locator('input[name="stock"]').fill("3");
await addReward.getByRole("radio", { name: "Piala" }).check({ force: true });
await addReward.locator('input[type="file"][name="photo"]').setInputFiles(photo);
await addReward.locator('img[alt="Pratinjau foto hadiah"]').waitFor();
await addReward.getByRole("button", { name: "Tambah" }).click();
await page.getByText("Katalog tersimpan.").waitFor({ timeout: 20000 });
await page.waitForLoadState("networkidle");
const rewardImg = page.locator('img[alt="Piala apresiasi uji"]').first();
await rewardImg.waitFor();
const rewardImgRes = await page.request.get(`${BASE}${await rewardImg.getAttribute("src")}`);
ok(rewardImgRes.ok() && /image\/webp/.test(rewardImgRes.headers()["content-type"] ?? ""), "Foto hadiah tersimpan dan tampil di katalog (WebP)");

// Area kerja: titik ditetapkan lewat peta dan tautan Google Maps
await page.goto(`${BASE}/admin/area`, { waitUntil: "networkidle" });
const addArea = page.locator("form").last();
const mapBox = addArea.getByRole("application");
await mapBox.waitFor();
await page.waitForTimeout(800);
await mapBox.click({ position: { x: 120, y: 90 } });
const pickedLat = await addArea.locator('input[name="lat"]').inputValue();
ok(pickedLat !== "" && Number.isFinite(Number(pickedLat)), `Klik peta mengisi koordinat (${pickedLat})`);
await addArea.getByLabel("Tempel tautan Google Maps atau koordinat").fill("https://www.google.com/maps/place/Pabrik/@-5.98765,106.04321,17z/data=!3m1!4b1!4m6!3m5!8m2!3d-5.987654!4d106.043219");
ok((await addArea.locator('input[name="lat"]').inputValue()) === "-5.987654" && (await addArea.locator('input[name="lng"]').inputValue()) === "106.043219", "Tautan Google Maps terbaca menjadi koordinat titik");
await page.screenshot({ path: `${S}/e2e-area-peta.png`, fullPage: true });

await page.goto(`${BASE}/statistik`, { waitUntil: "networkidle" });
await page.waitForTimeout(1200);
ok(await page.getByRole("heading", { name: "Laporan ditolak" }).count() && await page.getByRole("heading", { name: "Sumber bahaya" }).count(), "Statistik memuat sumber bahaya dan laporan ditolak");
ok(await page.getByRole("heading", { name: "Klasemen pelapor" }).count() && await page.locator("table", { hasText: "Rizky Firmansyah" }).count(), "Statistik memuat klasemen pelapor dengan nama pelapor");
for (const [label, ext] of [["PDF", "pdf"], ["PowerPoint", "pptx"], ["CSV", "csv"]]) {
  const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 60000 }), page.getByRole("button", { name: label }).click()]);
  const file = path.join(tmp, dl.suggestedFilename());
  await dl.saveAs(file);
  const size = fs.statSync(file).size;
  ok(size > 1000 && file.endsWith("." + ext), `Ekspor ${label} terunduh (${Math.round(size / 1024)} KB)`);
}
await page.goto(`${BASE}/laporan?tab=ditolak`, { waitUntil: "networkidle" });
ok(await page.locator('a[aria-current="page"]', { hasText: "Ditolak" }).count(), "Daftar laporan memiliki tab Ditolak");
await page.goto(`${BASE}/admin/data-uji`, { waitUntil: "networkidle" });
ok((await page.getByText("Anda masuk dengan akun demo").count()) && (await page.getByRole("button", { name: "Hapus data" }).isDisabled()), "Pembersihan data uji terkunci bagi akun demo");
for (const p of ["/admin/pengguna", "/admin/area", "/admin/reward", "/admin/pengaturan", "/admin/audit"]) {
  await page.goto(`${BASE}${p}`, { waitUntil: "networkidle" });
  await page.screenshot({ path: `${S}/e2e-admin${p.replace(/\//g, "_")}.png`, fullPage: true });
}
ok(true, "Halaman admin dapat dibuka");
const cronNoAuth = await page.request.get(`${BASE}/api/cron/pengingat`);
ok(cronNoAuth.status() === 401, "Endpoint cron menolak permintaan tanpa rahasia");
const cron = await page.request.get(`${BASE}/api/cron/pengingat`, { headers: { authorization: `Bearer ${process.env.CRON_SECRET || "uji-cron-lokal"}` } });
ok(cron.ok() && (await cron.json()).ok === true, "Endpoint cron pengingat berjalan dengan rahasia");
await logout();

// Konsultasi K3: pekerja bertanya, tim HSE menyaring, pengurus menjawab
await login("Pengawas");
await page.goto(`${BASE}/beranda`, { waitUntil: "networkidle" });
await page.getByText("Butuh konsultasi terkait SMK3? Tulis di sini...").click();
await page.locator("#topic").selectOption("KEBIJAKAN");
const ask = "Apakah pekerja boleh menghentikan pekerjaan bila melihat kondisi tidak aman tanpa izin atasan?";
await page.locator("#question").fill(ask);
await page.getByRole("checkbox", { name: /Rahasiakan nama saya/ }).check();
await page.getByRole("button", { name: "Kirim pertanyaan" }).click();
await page.getByText("Pertanyaan terkirim").waitFor({ timeout: 20000 });
ok(true, "Pertanyaan konsultasi dikirim dari Beranda");
await logout();
await login("Admin");
await page.goto(`${BASE}/konsultasi?tab=saring`, { waitUntil: "networkidle" });
const qcard = page.locator("article", { hasText: ask });
ok(await qcard.getByText("(dirahasiakan dari pengurus)").count(), "Tim HSE melihat pemohon dan tanda dirahasiakan");
await qcard.locator('select[name="assigneeId"]').selectOption({ label: "Hendra Wijaya, Direktur Operasional" });
await qcard.locator('textarea[name="screenNote"]').fill("Terkait kebijakan stop work authority.");
await qcard.getByRole("button", { name: "Teruskan" }).last().click();
await page.locator("article", { hasText: ask }).getByText("Diteruskan kepada Hendra Wijaya").waitFor({ timeout: 20000 });
ok(true, "Tim HSE meneruskan pertanyaan kepada pengurus");
await logout();
await login("Direksi");
await page.goto(`${BASE}/konsultasi?tab=jawab`, { waitUntil: "networkidle" });
const dcard = page.locator("article", { hasText: ask });
ok(await dcard.getByText("Penanya dirahasiakan").count() && !(await dcard.getByText("Rizky").count()), "Pengurus tidak melihat nama penanya yang dirahasiakan");
await dcard.locator('textarea[name="answer"]').fill("Boleh. Setiap pekerja berhak menghentikan pekerjaan yang membahayakan tanpa sanksi.");
await dcard.getByRole("button", { name: "Kirim jawaban" }).click();
await page.locator("article", { hasText: ask }).getByText("Jawaban Hendra Wijaya").waitFor({ timeout: 20000 });
ok(true, "Pengurus menjawab pertanyaan");
await logout();
await login("Pengawas");
await page.goto(`${BASE}/konsultasi`, { waitUntil: "networkidle" });
ok(await page.locator("article", { hasText: ask }).getByText("Setiap pekerja berhak menghentikan").count(), "Pemohon menerima jawaban pengurus");
await logout();
await login("Admin");
await page.goto(`${BASE}/konsultasi?tab=saring`, { waitUntil: "networkidle" });
await page.locator("article", { hasText: ask }).getByRole("button", { name: "Tampilkan di Tanya jawab" }).click();
await page.getByText("Ditampilkan di Tanya jawab.").waitFor({ timeout: 20000 });
await page.goto(`${BASE}/konsultasi?tab=terbuka`, { waitUntil: "networkidle" });
const pub = page.locator("article", { hasText: ask });
ok((await pub.count()) && !(await pub.getByText("Rizky").count()), "Tanya jawab terbuka tampil tanpa nama penanya");
await logout();

// 8. Pengiriman bersamaan: nomor laporan harus unik (uji kondisi balapan)
await login("Pengawas");
const photoBuf = fs.readFileSync(photo);
const submit = (i) => page.request.post(`${BASE}/api/laporan`, { multipart: { category: "KONDISI_TIDAK_AMAN", riskLevel: "RENDAH", description: `Uji pengiriman bersamaan nomor ${i}, lantai licin.`, lat: "-5.9955", lng: "106.0152", accuracyM: "5", clientId: `race-${Date.now()}-${i}`, photos: { name: "foto.jpg", mimeType: "image/jpeg", buffer: photoBuf } } });
const results = await Promise.all([0, 1, 2, 3, 4].map(submit));
const bodies = await Promise.all(results.map((r) => r.json()));
const numbers = bodies.map((b) => b.number);
ok(results.every((r) => r.ok()) && new Set(numbers).size === 5, `Lima pengiriman bersamaan memperoleh nomor unik: ${numbers.join(", ")}`);
// Idempoten: clientId sama tidak membuat laporan baru
const cid = `idem-${Date.now()}`;
const first = await (await page.request.post(`${BASE}/api/laporan`, { multipart: { category: "ERGONOMI", riskLevel: "RENDAH", description: "Uji idempoten antrean luring.", clientId: cid, photos: { name: "foto.jpg", mimeType: "image/jpeg", buffer: photoBuf } } })).json();
const second = await (await page.request.post(`${BASE}/api/laporan`, { multipart: { category: "ERGONOMI", riskLevel: "RENDAH", description: "Uji idempoten antrean luring.", clientId: cid, photos: { name: "foto.jpg", mimeType: "image/jpeg", buffer: photoBuf } } })).json();
ok(first.id === second.id && second.duplicate === true, "Pengiriman ulang dengan clientId sama tidak menggandakan laporan");
// Berkas non-gambar ditolak
const bad = await page.request.post(`${BASE}/api/laporan`, { multipart: { category: "ERGONOMI", riskLevel: "RENDAH", description: "Uji berkas berbahaya ditolak.", photos: { name: "x.html", mimeType: "text/html", buffer: Buffer.from("<script>1</script>") } } });
ok(bad.status() === 400, "Unggahan berkas non-gambar ditolak");

await browser.close();
if (errors.length) { console.log("Kesalahan konsol/HTTP:"); errors.forEach((e) => console.log(" -", e)); }
console.log("\nSELESAI: seluruh alur ujung ke ujung lulus.");
