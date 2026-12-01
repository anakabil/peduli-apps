"use client";

import { useState } from "react";
import { useFormAction, Msg } from "@/app/(app)/admin/feedback";
import { useTr } from "@/components/i18n/lang-provider";
import { Field } from "@/components/ui";
import {
  createOrganizationAction,
  updateOrganizationAction,
  saveLogoAction,
  inviteMemberAction,
  memberLinkAction,
  setMemberActiveAction,
  deleteOrganizationAction,
} from "./actions";

type OrgFields = { name: string; legalName: string | null; sector: string | null; address: string | null; contactEmail: string | null; active?: boolean };

function OrgInputs({ o }: { o?: OrgFields }) {
  const tr = useTr();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={tr("Nama organisasi", "Organisation name")} required>
        <input name="name" className="input" required defaultValue={o?.name} placeholder={tr("mis. PT Contoh Industri", "e.g. PT Example Industries")} />
      </Field>
      <Field label={tr("Nama resmi", "Legal name")}>
        <input name="legalName" className="input" defaultValue={o?.legalName ?? ""} />
      </Field>
      <Field label={tr("Sektor", "Sector")}>
        <input name="sector" className="input" defaultValue={o?.sector ?? ""} placeholder={tr("mis. Manufaktur baja", "e.g. Steel manufacturing")} />
      </Field>
      <Field label={tr("Surel kontak", "Contact email")}>
        <input name="contactEmail" type="email" className="input" defaultValue={o?.contactEmail ?? ""} />
      </Field>
      <div className="sm:col-span-2">
        <Field label={tr("Alamat", "Address")}>
          <input name="address" className="input" defaultValue={o?.address ?? ""} />
        </Field>
      </div>
    </div>
  );
}

export function NewOrgForm() {
  const tr = useTr();
  const [open, setOpen] = useState(false);
  const { pending, res, action } = useFormAction(createOrganizationAction);
  if (!open)
    return (
      <button className="btn-primary" onClick={() => setOpen(true)}>
        {tr("Organisasi baru", "New organisation")}
      </button>
    );
  return (
    <form action={action} className="card space-y-4 p-5">
      <h2 className="text-lg font-bold">{tr("Organisasi pelanggan baru", "New customer organisation")}</h2>
      <OrgInputs />
      <div className="border-t border-ink-100 pt-4">
        <div className="text-sm font-bold">{tr("Admin pertama", "First Admin")}</div>
        <p className="mt-1 text-xs text-ink-500">{tr("Biasanya penanggung jawab program K3 (Keselamatan dan Kesehatan Kerja) atau tim HSE. Undangan untuk membuat kata sandi dikirim ke surelnya.", "Usually the person responsible for the OHS program or the HSE team. An invitation to create a password is sent to this email.")}</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          <Field label={tr("Nama", "Name")} required>
            <input name="adminName" className="input" required />
          </Field>
          <Field label={tr("Surel kerja", "Work email")} required>
            <input name="adminEmail" type="email" className="input" required />
          </Field>
          <Field label={tr("Jabatan", "Job title")}>
            <input name="adminJabatan" className="input" />
          </Field>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button disabled={pending} className="btn-primary">{pending ? tr("Menyimpan...", "Saving...") : tr("Buat organisasi dan kirim undangan", "Create organisation and send invitation")}</button>
        <button type="button" className="btn-ghost" onClick={() => setOpen(false)}>{tr("Batal", "Cancel")}</button>
      </div>
      <Msg res={res} />
    </form>
  );
}

export function OrgEditForm({ id, org, operator }: { id: string; org: OrgFields; operator: boolean }) {
  const tr = useTr();
  const { pending, res, action } = useFormAction((fd) => updateOrganizationAction(id, fd));
  return (
    <form action={action} className="space-y-4">
      <OrgInputs o={org} />
      {!operator && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={org.active} className="mt-1" />
          <span>
            <b>{tr("Langganan aktif", "Subscription active")}</b>
            <span className="block text-xs text-ink-500">{tr("Bila dimatikan, seluruh akun organisasi ini tidak dapat masuk. Data tetap tersimpan.", "When switched off, no account in this organisation can sign in. Data is kept.")}</span>
          </span>
        </label>
      )}
      <button disabled={pending} className="btn-primary">{pending ? tr("Menyimpan...", "Saving...") : tr("Simpan", "Save")}</button>
      <Msg res={res} />
    </form>
  );
}

export function LogoForm({ id, hasLogo }: { id: string; hasLogo: boolean }) {
  const tr = useTr();
  const { pending, res, action } = useFormAction((fd) => saveLogoAction(id, fd));
  return (
    <div className="space-y-2">
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="input max-w-xs py-1.5 text-sm" required />
        <button disabled={pending} className="btn-secondary btn-sm">{tr("Unggah logo", "Upload logo")}</button>
      </form>
      {hasLogo && (
        <form action={action}>
          <input type="hidden" name="remove" value="1" />
          <button disabled={pending} className="text-xs font-semibold text-red hover:underline">{tr("Hapus logo", "Remove logo")}</button>
        </form>
      )}
      <p className="text-xs text-ink-500">{tr("JPG, PNG, atau WEBP sampai 5 MB. Logo disimpan ulang sebagai PNG paling panjang 512 piksel.", "JPG, PNG, or WEBP up to 5 MB. The logo is stored as a PNG of at most 512 pixels.")}</p>
      <Msg res={res} />
    </div>
  );
}

export function InviteForm({ id, operator }: { id: string; operator: boolean }) {
  const tr = useTr();
  const { pending, res, action } = useFormAction((fd) => inviteMemberAction(id, fd));
  return (
    <form action={action} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={tr("Nama", "Name")} required>
          <input name="name" className="input" required />
        </Field>
        <Field label={tr("Surel kerja", "Work email")} required>
          <input name="email" type="email" className="input" required />
        </Field>
        <Field label={tr("Jabatan", "Job title")}>
          <input name="jabatan" className="input" />
        </Field>
      </div>
      <button disabled={pending} className="btn-primary btn-sm">{operator ? tr("Undang pengelola sistem", "Invite system administrator") : tr("Undang Admin organisasi", "Invite organisation Admin")}</button>
      <Msg res={res} />
    </form>
  );
}

export function MemberActions({ userId, active, hasPassword, self }: { userId: string; active: boolean; hasPassword: boolean; self: boolean }) {
  const tr = useTr();
  const link = useFormAction(async () => memberLinkAction(userId));
  const toggle = useFormAction(async () => setMemberActiveAction(userId, !active));
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-1.5">
        {active && (
          <form action={link.action}>
            <button disabled={link.pending} className="btn-secondary btn-sm">{hasPassword ? tr("Tautan atur ulang", "Reset link") : tr("Kirim ulang undangan", "Resend invitation")}</button>
          </form>
        )}
        {!self && (
          <form action={toggle.action}>
            <button disabled={toggle.pending} className="btn-ghost btn-sm">{active ? tr("Nonaktifkan", "Deactivate") : tr("Aktifkan", "Activate")}</button>
          </form>
        )}
      </div>
      <Msg res={link.res} />
      <Msg res={toggle.res} />
    </div>
  );
}

export function DeleteOrgForm({ id, name, active, demo }: { id: string; name: string; active: boolean; demo: boolean }) {
  const tr = useTr();
  const { pending, res, action } = useFormAction((fd) => deleteOrganizationAction(id, fd));
  if (res?.ok) return <Msg res={res} />;
  return (
    <form action={action} className="space-y-2">
      <p className="text-sm text-ink-600">
        {tr(
          "Seluruh data organisasi ini (laporan, foto, akun, poin, hadiah, konsultasi, jejak audit) dihapus permanen dan tidak dapat dibatalkan.",
          "All data of this organisation (reports, photos, accounts, points, rewards, consultations, audit trail) is permanently deleted and cannot be undone.",
        )}
        {active && !demo && <b> {tr("Nonaktifkan langganannya terlebih dahulu.", "Deactivate its subscription first.")}</b>}
      </p>
      <Field label={tr(`Ketik nama organisasi: ${name}`, `Type the organisation name: ${name}`)}>
        <input name="confirm" className="input" autoComplete="off" disabled={active && !demo} />
      </Field>
      <button disabled={pending || (active && !demo)} className="btn-danger btn-sm">{tr("Hapus organisasi", "Delete organisation")}</button>
      <Msg res={res} />
    </form>
  );
}
