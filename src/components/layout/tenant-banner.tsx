import { db } from "@/lib/db";
import type { CurrentUser } from "@/lib/session";
import { exitOrgAction } from "@/app/actions/tenant";
import { getTr } from "@/lib/i18n-server";
import { fmtDate } from "@/lib/format";
import { labels, type Role } from "@/lib/constants";
import { PersonaSwitch } from "./persona-switch";

/** Pita di atas konten: pengelola sistem yang membuka organisasi klien, atau organisasi demo */
export async function TenantBanner({ user }: { user: CurrentUser }) {
  const { lang, tr } = await getTr();
  if (user.viewingAs) {
    return (
      <div className="no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-ink-900 px-4 py-2 text-center text-xs text-white">
        <span>{tr(`Anda membuka ${user.org.name} sebagai Pengelola sistem Nusa Safety. Tindakan Anda tercatat di jejak audit organisasi ini.`, `You are viewing ${user.org.name} as a Nusa Safety System administrator. Your actions are recorded in this organisation's audit trail.`)}</span>
        <form action={exitOrgAction}>
          <button className="rounded-full bg-white/15 px-3 py-0.5 font-semibold hover:bg-white/25">{tr("Kembali ke konsol", "Back to console")}</button>
        </form>
      </div>
    );
  }
  if (!user.org.isDemo) return null;
  const L = labels(lang);
  const people = await db.user.findMany({ where: { organizationId: user.orgId, status: "ACTIVE" }, select: { id: true, name: true, role: true }, orderBy: [{ role: "asc" }, { name: "asc" }] });
  return (
    <div className="no-print flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 bg-amber/15 px-4 py-2 text-center text-xs text-ink-800">
      <span>
        {tr("Organisasi demo dengan data contoh", "Demo organisation with sample data")}
        {user.org.demoExpiresAt ? tr(`, berlaku sampai ${fmtDate(user.org.demoExpiresAt, "id")}.`, `, available until ${fmtDate(user.org.demoExpiresAt, "en")}.`) : "."}
      </span>
      <PersonaSwitch current={user.id} people={people.map((p) => ({ id: p.id, label: `${p.name ?? "-"} (${L.ROLE_LABEL[p.role as Role] ?? p.role})` }))} label={tr("Coba sebagai", "Try as")} />
    </div>
  );
}
