import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { PrismaAdapter } from "@auth/prisma-adapter";
import type { AdapterUser } from "next-auth/adapters";
import { OAuth2Client } from "google-auth-library";
import { createHmac, timingSafeEqual } from "node:crypto";
import { db } from "@/lib/db";
import { authConfig } from "./auth.config";
import { authSecret, envBool, googleClientId, oneTapClientId } from "@/lib/env";
import { createDemoOrganization, DEMO_DOMAIN } from "@/lib/demo-accounts";
import { verifyPassword } from "@/lib/password";

/**
 * Cara masuk PEDULI (layanan SaaS):
 *  1. Surel dan kata sandi: akun organisasi berkontrak, dibuat pengelola lewat undangan surel (src/lib/accounts.ts).
 *  2. Google (tombol dan One Tap): hanya untuk mencoba aplikasi. Akun Google baru mendapat organisasi demo sendiri.
 *     Surel yang terdaftar di organisasi berkontrak tidak dapat masuk lewat Google.
 *  3. Ganti peran demo: berpindah ke akun peran contoh di organisasi demo milik sendiri, dengan token bertanda tangan.
 */
export function isDemoMode() {
  return envBool("DEMO_MODE");
}

class LoginError extends CredentialsSignin {
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}

// ---------- Pembatas percobaan masuk (satu server; cukup untuk VPS tunggal) ----------
const FAIL_WINDOW_MS = 15 * 60_000;
const FAIL_LIMIT = 5;
const failures = new Map<string, number[]>();
function tooManyFailures(email: string) {
  const now = Date.now();
  const recent = (failures.get(email) ?? []).filter((t) => now - t < FAIL_WINDOW_MS);
  failures.set(email, recent);
  return recent.length >= FAIL_LIMIT;
}
function recordFailure(email: string) {
  failures.set(email, [...(failures.get(email) ?? []), Date.now()]);
}

// ---------- Token ganti peran demo ----------
const PERSONA_TTL_MS = 2 * 60_000;
function personaSig(payload: string) {
  return createHmac("sha256", `${authSecret()}:persona`).update(payload).digest("base64url");
}
/** Token sekali pakai berumur pendek untuk berpindah ke akun peran contoh (dibuat setelah hak diperiksa di server) */
export function personaToken(userId: string) {
  const payload = `${userId}.${Date.now() + PERSONA_TTL_MS}`;
  return `${payload}.${personaSig(payload)}`;
}
function readPersonaToken(token: string) {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const payload = `${parts[0]}.${parts[1]}`;
  const a = Buffer.from(personaSig(payload));
  const b = Buffer.from(parts[2]);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  if (Number(parts[1]) < Date.now()) return null;
  return parts[0];
}

/** Akun yang boleh masuk lewat Google: hanya akun di organisasi demo */
async function googleUserState(email: string) {
  const u = await db.user.findUnique({ where: { email }, select: { id: true, organization: { select: { isDemo: true } } } });
  if (!u) return "baru" as const;
  return u.organization.isDemo ? ("demo" as const) : ("kontrak" as const);
}

const baseAdapter = PrismaAdapter(db);

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: {
    ...baseAdapter,
    // Dipanggil Auth.js hanya untuk akun Google baru (lolos callback signIn): buat organisasi demo sendiri
    createUser: async ({ id: _ignored, ...data }) => {
      void _ignored;
      const { user } = await createDemoOrganization(db, { email: data.email.trim().toLowerCase(), name: data.name, image: data.image });
      return user as AdapterUser;
    },
    getUserByEmail: async (email) => (await db.user.findUnique({ where: { email: email.trim().toLowerCase() } })) as AdapterUser | null,
  },
  providers: [
    ...authConfig.providers,
    // Surel dan kata sandi untuk organisasi berkontrak dan pengelola sistem
    Credentials({
      id: "password",
      name: "Surel dan kata sandi",
      credentials: { email: { type: "email" }, password: { type: "password" } },
      async authorize(creds) {
        const email = typeof creds?.email === "string" ? creds.email.trim().toLowerCase() : "";
        const password = typeof creds?.password === "string" ? creds.password : "";
        if (!email || !password) throw new LoginError("salah");
        if (tooManyFailures(email)) throw new LoginError("terkunci");
        const user = await db.user.findUnique({ where: { email }, include: { organization: { select: { active: true, isDemo: true } } } });
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          recordFailure(email);
          if (user) await db.auditLog.create({ data: { organizationId: user.organizationId, actorId: user.id, action: "MASUK_GAGAL" } }).catch(() => {});
          throw new LoginError("salah");
        }
        failures.delete(email);
        if (user.status === "INACTIVE") throw new LoginError("nonaktif");
        if (!user.isSuperAdmin && !user.organization.active) throw new LoginError("organisasi");
        return { id: user.id, email: user.email, name: user.name, image: user.image };
      },
    }),
    // Google One Tap (demo): klien mengirim ID token, server memverifikasi ke Google
    Credentials({
      id: "google-onetap",
      name: "Google One Tap",
      credentials: { credential: { type: "text" } },
      async authorize(creds) {
        const credential = typeof creds?.credential === "string" ? creds.credential : "";
        const clientId = googleClientId() || oneTapClientId();
        if (!credential || !clientId) return null;
        const client = new OAuth2Client(clientId);
        const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
        const payload = ticket.getPayload();
        if (!payload?.email || !payload.email_verified) return null;
        const email = payload.email.toLowerCase();
        const state = await googleUserState(email);
        if (state === "kontrak") throw new LoginError("kontrak");
        if (state === "baru" && !isDemoMode()) throw new LoginError("demo");
        const user = state === "demo" ? await db.user.findUniqueOrThrow({ where: { email } }) : (await createDemoOrganization(db, { email, name: payload.name, image: payload.picture })).user;
        return { id: user.id, email: user.email, name: user.name, image: user.image };
      },
    }),
    // Ganti peran di organisasi demo milik sendiri (token dibuat oleh switchPersonaAction setelah pemeriksaan hak)
    Credentials({
      id: "demo-persona",
      name: "Peran demo",
      credentials: { token: { type: "text" } },
      async authorize(creds) {
        const userId = readPersonaToken(typeof creds?.token === "string" ? creds.token : "");
        if (!userId) return null;
        const user = await db.user.findUnique({ where: { id: userId }, include: { organization: { select: { isDemo: true } } } });
        if (!user || !user.organization.isDemo || user.status !== "ACTIVE") return null;
        return { id: user.id, email: user.email, name: user.name, image: user.image };
      },
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async signIn({ user, account, profile }) {
      if (account?.provider === "google") {
        const email = (profile?.email ?? user.email ?? "").toLowerCase();
        if (!email || email.endsWith(DEMO_DOMAIN)) return "/masuk?error=salah";
        const state = await googleUserState(email);
        if (state === "kontrak") return "/masuk?error=kontrak";
        if (state === "baru" && !isDemoMode()) return "/masuk?error=demo";
      }
      return true;
    },
  },
  events: {
    async signIn({ user, account }) {
      if (!user.id) return;
      const u = await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() }, select: { organizationId: true } }).catch(() => null);
      await db.auditLog
        .create({ data: { organizationId: u?.organizationId ?? null, actorId: user.id, action: "MASUK", detail: JSON.stringify({ provider: account?.provider }) } })
        .catch(() => {});
    },
    async signOut(message) {
      const token = "token" in message ? message.token : null;
      const id = token?.id as string | undefined;
      if (!id) return;
      const u = await db.user.findUnique({ where: { id }, select: { organizationId: true } }).catch(() => null);
      await db.auditLog.create({ data: { organizationId: u?.organizationId ?? null, actorId: id, action: "KELUAR" } }).catch(() => {});
    },
  },
});
