import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { db } from "@/lib/db";
import { requireSuperAdmin } from "@/lib/session";
import { enterOrgAction } from "@/app/actions/tenant";
import { PageHeader, Badge } from "@/components/ui";
import { OrgLogo } from "@/components/brand";
import { fmtDateTime } from "@/lib/format";
import { labels, type Role } from "@/lib/constants";
import { getTr } from "@/lib/i18n-server";
import { OrgEditForm, LogoForm, InviteForm, MemberActions, DeleteOrgForm } from "../../forms";

export default async function OrganizationDetail({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireSuperAdmin();
  const { lang, tr } = await getTr();
  const L = labels(lang);
  const { id } = await params;
  const org = await db.organization.findUnique({
    where: { id },
    select: { id: true, name: true, legalName: true, sector: true, address: true, contactEmail: true, active: true, isOperator: true, isDemo: true, logoUpdatedAt: true, _count: { select: { reports: true, users: true } } },
  });
  if (!org) notFound();
  // Organisasi pelanggan: tampilkan Admin organisasi; organisasi operator: seluruh pengelola sistem
  const members = await db.user.findMany({
    where: org.isOperator ? { organizationId: org.id } : { organizationId: org.id, role: "ADMIN" },
    orderBy: [{ status: "asc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, role: true, status: true, isSuperAdmin: true, passwordHash: true, lastLoginAt: true },
  });
  return (
    <div className="space-y-5">
      <Link href="/operator" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline">
        <ArrowLeft size={15} /> {tr("Semua organisasi", "All organisations")}
      </Link>
      <PageHeader
        eyebrow={org.isOperator ? tr("Organisasi operator", "Operator organisation") : org.isDemo ? "Demo" : tr("Organisasi pelanggan", "Customer organisation")}
        title={
          <span className="inline-flex items-center gap-3">
            <OrgLogo org={org} size={40} className="rounded-lg" /> {org.name}
          </span>
        }
        description={tr(`${org._count.users} akun, ${org._count.reports} laporan.`, `${org._count.users} accounts, ${org._count.reports} reports.`)}
        actions={
          !org.isOperator ? (
            <form action={enterOrgAction.bind(null, org.id)}>
              <button className="btn-secondary">{tr("Buka organisasi", "Open organisation")}</button>
            </form>
          ) : undefined
        }
      />

      <section className="card space-y-4 p-5">
        <h2 className="font-bold">{tr("Data organisasi", "Organisation details")}</h2>
        <OrgEditForm id={org.id} org={org} operator={org.isOperator} />
      </section>

      {!org.isDemo && (
        <section className="card space-y-3 p-5">
          <h2 className="font-bold">{tr("Logo", "Logo")}</h2>
          <p className="text-sm text-ink-600">{tr("Tampil di menu samping, cetak laporan, dan ekspor statistik organisasi ini.", "Shown in the side menu, report printouts, and statistics exports of this organisation.")}</p>
          <LogoForm id={org.id} hasLogo={!!org.logoUpdatedAt} />
        </section>
      )}

      <section className="card space-y-4 p-5">
        <div>
          <h2 className="font-bold">{org.isOperator ? tr("Pengelola sistem", "System administrators") : tr("Admin organisasi", "Organisation Admins")}</h2>
          <p className="mt-1 text-sm text-ink-600">
            {org.isOperator
              ? tr("Akun tim Nusa Safety yang mengelola organisasi pelanggan. Masuk dengan surel dan kata sandi.", "Nusa Safety team accounts that manage customer organisations. They sign in with email and password.")
              : tr("Admin organisasi mengelola pengguna, area, hadiah, dan pengaturan organisasinya sendiri. Pengguna lain diundang oleh Admin dari menu Pengguna.", "Organisation Admins manage their own users, areas, rewards, and settings. Other users are invited by the Admin from the Users menu.")}
          </p>
        </div>
        <div className="divide-y divide-ink-100 rounded-xl border border-ink-200">
          {members.length === 0 && <div className="p-4 text-sm text-ink-500">{tr("Belum ada akun.", "No accounts yet.")}</div>}
          {members.map((m) => (
            <div key={m.id} className="flex flex-wrap items-start justify-between gap-3 p-3">
              <div className="min-w-0">
                <div className="font-semibold text-ink-900">{m.name ?? "-"}</div>
                <div className="text-xs text-ink-500">{m.email}</div>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  <Badge tone="neutral">{m.isSuperAdmin ? tr("Pengelola sistem", "System administrator") : L.ROLE_LABEL[m.role as Role]}</Badge>
                  {m.status !== "ACTIVE" && <Badge tone="danger">{L.USER_STATUS_LABEL?.[m.status as keyof typeof L.USER_STATUS_LABEL] ?? m.status}</Badge>}
                  {!m.passwordHash && !org.isDemo && <Badge tone="warn">{tr("Belum membuat kata sandi", "No password yet")}</Badge>}
                  <span className="text-xs text-ink-500">{m.lastLoginAt ? tr(`Masuk terakhir ${fmtDateTime(m.lastLoginAt, false, "id")}`, `Last sign-in ${fmtDateTime(m.lastLoginAt, false, "en")}`) : tr("Belum pernah masuk", "Never signed in")}</span>
                </div>
              </div>
              {!org.isDemo && <MemberActions userId={m.id} active={m.status === "ACTIVE"} hasPassword={!!m.passwordHash} self={m.id === me.id} />}
            </div>
          ))}
        </div>
        {!org.isDemo && (
          <div className="border-t border-ink-100 pt-4">
            <InviteForm id={org.id} operator={org.isOperator} />
          </div>
        )}
      </section>

      {!org.isOperator && (
        <section className="card space-y-3 border-red/30 p-5">
          <h2 className="font-bold text-red">{tr("Hapus organisasi", "Delete organisation")}</h2>
          <DeleteOrgForm id={org.id} name={org.name} active={org.active} demo={org.isDemo} />
        </section>
      )}
    </div>
  );
}
