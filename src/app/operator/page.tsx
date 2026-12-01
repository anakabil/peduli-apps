import Link from "next/link";
import { Building2, FlaskConical, ShieldCheck } from "lucide-react";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/session";
import { enterOrgAction } from "@/app/actions/tenant";
import { PageHeader, Badge, Alert } from "@/components/ui";
import { OrgLogo } from "@/components/brand";
import { fmtDate } from "@/lib/format";
import { mailConfigured } from "@/lib/mail";
import { getTr } from "@/lib/i18n-server";
import { NewOrgForm } from "./forms";

export async function generateMetadata() {
  const { tr } = await getTr();
  return { title: tr("Konsol pengelola sistem", "System administration") };
}

export default async function OperatorHome({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  await requireSuperAdmin();
  const { lang, tr } = await getTr();
  const tab = (await searchParams).tab === "demo" ? "demo" : "pelanggan";
  const orgs = await db.organization.findMany({
    where: tab === "demo" ? { isDemo: true } : { isDemo: false },
    orderBy: [{ isOperator: "desc" }, { active: "desc" }, { name: "asc" }],
    select: { id: true, name: true, legalName: true, sector: true, active: true, isOperator: true, isDemo: true, demoExpiresAt: true, logoUpdatedAt: true, contactEmail: true, createdAt: true, _count: { select: { users: true, reports: true } } },
    take: 500,
  });
  const [customers, demos] = await Promise.all([db.organization.count({ where: { isDemo: false, isOperator: false } }), db.organization.count({ where: { isDemo: true } })]);
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Nusa Safety"
        title={tr("Organisasi", "Organisations")}
        description={tr("Organisasi pelanggan dibuat di sini setelah ada kontrak, beserta Admin pertamanya. Admin organisasi lalu mengundang penggunanya sendiri.", "Customer organisations are created here once a contract is in place, together with their first Admin. The organisation Admin then invites its own users.")}
        actions={<NewOrgForm />}
      />
      {!mailConfigured() && (
        <Alert tone="warn" title={tr("Server surel belum diatur", "Mail server not configured")}>
          {tr("Undangan tidak terkirim lewat surel. Setelah membuat akun, salin tautan undangan yang tampil dan sampaikan secara pribadi. Isi SMTP_HOST, SMTP_USER, dan SMTP_PASSWORD di variabel lingkungan server.", "Invitations are not emailed. After creating an account, copy the invitation link shown and pass it on privately. Set SMTP_HOST, SMTP_USER, and SMTP_PASSWORD in the server environment.")}
        </Alert>
      )}
      <div className="flex gap-2">
        <Link href="/operator" className={`btn-sm ${tab === "pelanggan" ? "btn-primary" : "btn-secondary"}`}>
          <Building2 size={14} /> {tr("Pelanggan", "Customers")} ({customers})
        </Link>
        <Link href="/operator?tab=demo" className={`btn-sm ${tab === "demo" ? "btn-primary" : "btn-secondary"}`}>
          <FlaskConical size={14} /> {tr("Demo", "Demo")} ({demos})
        </Link>
      </div>
      <div className="grid gap-3">
        {orgs.length === 0 && <div className="card p-6 text-center text-sm text-ink-500">{tr("Belum ada organisasi.", "No organisations yet.")}</div>}
        {orgs.map((o) => (
          <div key={o.id} className="card flex flex-wrap items-center gap-4 p-4">
            <OrgLogo org={o} size={44} className="rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-ink-900">{o.name}</span>
                {o.isOperator && <Badge tone="brand"><ShieldCheck size={12} /> {tr("Operator", "Operator")}</Badge>}
                {o.isDemo && <Badge tone="warn">{tr("Demo", "Demo")}</Badge>}
                {!o.active && <Badge tone="danger">{tr("Nonaktif", "Inactive")}</Badge>}
              </div>
              <div className="mt-0.5 text-xs text-ink-500">
                {[o.legalName, o.sector, o.isDemo ? o.contactEmail : null].filter(Boolean).join(" · ") || "-"}
              </div>
              <div className="mt-1 text-xs text-ink-500">
                {tr(`${o._count.users} akun, ${o._count.reports} laporan, dibuat ${fmtDate(o.createdAt, "id")}`, `${o._count.users} accounts, ${o._count.reports} reports, created ${fmtDate(o.createdAt, "en")}`)}
                {o.isDemo && o.demoExpiresAt ? tr(`, berakhir ${fmtDate(o.demoExpiresAt, "id")}`, `, expires ${fmtDate(o.demoExpiresAt, "en")}`) : ""}
              </div>
            </div>
            <div className="flex gap-2">
              {!o.isOperator && (
                <form action={enterOrgAction.bind(null, o.id)}>
                  <button className="btn-secondary btn-sm">{tr("Buka", "Open")}</button>
                </form>
              )}
              <Link href={`/operator/organisasi/${o.id}`} className="btn-primary btn-sm">
                {o.isOperator ? tr("Pengelola sistem", "Administrators") : tr("Kelola", "Manage")}
              </Link>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink-500">{lang === "en" ? "Demo organisations are created automatically when someone tries PEDULI with a Google account, and are deleted after their expiry date." : "Organisasi demo dibuat otomatis saat seseorang mencoba PEDULI dengan akun Google, dan dihapus setelah masa berlakunya habis."}</p>
    </div>
  );
}
