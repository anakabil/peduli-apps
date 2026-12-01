import { randomBytes, scrypt as scryptCb, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Kata sandi disimpan sebagai hash scrypt (bawaan Node.js, tanpa pustaka tambahan):
 * scrypt$N$r$p$<garam base64>$<hash base64>. Kata sandi asli tidak pernah disimpan atau dicatat.
 */
const N = 16384;
const R = 8;
const P = 1;
const KEYLEN = 64;

function scrypt(password: string, salt: Buffer, keylen: number, opts: ScryptOptions) {
  return new Promise<Buffer>((resolve, reject) => scryptCb(password, salt, keylen, opts, (err, key) => (err ? reject(err) : resolve(key))));
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string | null | undefined) {
  if (!stored) return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const [, n, r, p, saltB64, hashB64] = parts;
  const expected = Buffer.from(hashB64, "base64");
  const key = await scrypt(password, Buffer.from(saltB64, "base64"), expected.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
  return key.length === expected.length && timingSafeEqual(key, expected);
}

/** Aturan kata sandi: minimal 10 karakter, memuat huruf dan angka. Mengembalikan kode galat atau null. */
export function passwordProblem(password: string): "PENDEK" | "LEMAH" | null {
  if (password.length < 10) return "PENDEK";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "LEMAH";
  return null;
}
