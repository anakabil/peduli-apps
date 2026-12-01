import { decode } from "next-auth/jwt";
import { NextResponse, type NextRequest } from "next/server";
import { authSecret, env } from "@/lib/env";

/**
 * Middleware hanya MEMBACA token sesi, tidak pernah menulis cookie. Middleware bawaan Auth.js menulis ulang
 * cookie sesi pada setiap respons, sehingga prefetch yang masih berjalan saat pengguna menekan Keluar dapat
 * menghidupkan kembali sesi yang baru dihapus. Halaman (requireUser) dan API tetap memeriksa sesi sendiri.
 */
const PUBLIC = ["/masuk", "/akun/tautan", "/api/auth", "/api/cron", "/api/health", "/manifest", "/sw.js", "/offline", "/brand", "/icons", "/ikon/", "/rewards/", "/tentang"];
const COOKIES = ["__Secure-authjs.session-token", "authjs.session-token"];

async function hasSession(req: NextRequest, secret: string) {
  for (const name of COOKIES) {
    const token = req.cookies.get(name)?.value;
    if (!token) continue;
    try {
      const payload = await decode({ token, secret, salt: name });
      if (payload) return true;
    } catch {
      // token rusak atau kedaluwarsa: anggap tidak bersesi
    }
  }
  return false;
}

export default async function middleware(req: NextRequest) {
  // Setelah aplikasi pindah server: PINDAH_KE berisi alamat baru (mis. https://peduli.nusasafety.co.id).
  // Semua permintaan ke alamat lama diteruskan permanen ke alamat baru dengan jalur yang sama.
  const moved = env("PINDAH_KE");
  if (moved) {
    try {
      const target = new URL(moved);
      if (req.nextUrl.host !== target.host) return NextResponse.redirect(new URL(req.nextUrl.pathname + req.nextUrl.search, target.origin), 308);
    } catch {
      // nilai tidak valid: abaikan, aplikasi tetap melayani seperti biasa
    }
  }
  const secret = authSecret();
  // Tanpa AUTH_SECRET, biarkan halaman /masuk menampilkan daftar periksa konfigurasi
  if (!secret) return NextResponse.next();
  const { pathname } = req.nextUrl;
  if (pathname === "/" || PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (await hasSession(req, secret)) return NextResponse.next();
  const url = new URL("/masuk", req.nextUrl.origin);
  // Jalur relatif: di balik proksi, origin internal kontainer (0.0.0.0:3000) tidak boleh ikut ke URL
  url.searchParams.set("callbackUrl", req.nextUrl.pathname + req.nextUrl.search);
  return NextResponse.redirect(url);
}

export const config = {
  // Aset statis publik (ikon, logo, gambar hadiah bawaan) tidak melewati pemeriksaan sesi
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icons/|brand/|ikon/|rewards/|sw.js|manifest.webmanifest|offline.html).*)"],
};
