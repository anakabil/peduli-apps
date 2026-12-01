import nodemailer from "nodemailer";
import { env } from "./env";

/**
 * Surel keluar lewat SMTP (produksi: Hostinger Mail, admin@nusasafety.co.id).
 * Variabel: SMTP_HOST, SMTP_PORT (465 = SSL), SMTP_USER, SMTP_PASSWORD, MAIL_FROM.
 * Tanpa konfigurasi, surel tidak dikirim; pemanggil memutuskan langkah cadangan.
 */
export function mailConfigured() {
  return !!(env("SMTP_HOST") && env("SMTP_USER") && env("SMTP_PASSWORD"));
}

let transport: nodemailer.Transporter | null = null;

function getTransport() {
  if (transport) return transport;
  const port = Number(env("SMTP_PORT") || 465);
  transport = nodemailer.createTransport({
    host: env("SMTP_HOST"),
    port,
    secure: port === 465,
    auth: { user: env("SMTP_USER"), pass: env("SMTP_PASSWORD") },
  });
  return transport;
}

export type Mail = { to: string; subject: string; text: string; html: string };

/** Mengirim surel; true bila diterima server SMTP */
export async function sendMail(mail: Mail) {
  if (!mailConfigured()) return false;
  const from = env("MAIL_FROM") || `PEDULI Apps <${env("SMTP_USER")}>`;
  await getTransport().sendMail({ from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html });
  return true;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Kerangka surel sederhana: paragraf dan satu tombol tautan */
export function mailHtml(paragraphs: string[], button: { label: string; url: string }, footer: string) {
  const p = paragraphs.map((t) => `<p style="margin:0 0 14px;line-height:1.55">${esc(t)}</p>`).join("");
  return `<!doctype html><html><body style="margin:0;background:#f3f6f4;font-family:Arial,Helvetica,sans-serif;color:#1c2b24">
<div style="max-width:560px;margin:0 auto;padding:28px 20px">
<div style="background:#ffffff;border-radius:14px;padding:28px;border:1px solid #dfe7e2">
<div style="font-size:20px;font-weight:bold;color:#0f5132;margin-bottom:18px">PEDULI Apps</div>
${p}
<p style="margin:22px 0"><a href="${esc(button.url)}" style="background:#0f5132;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;display:inline-block;font-weight:bold">${esc(button.label)}</a></p>
<p style="margin:0;font-size:12px;color:#5b6b63;word-break:break-all">${esc(button.url)}</p>
</div>
<p style="font-size:12px;color:#5b6b63;margin:16px 4px 0;line-height:1.5">${esc(footer)}</p>
</div></body></html>`;
}
