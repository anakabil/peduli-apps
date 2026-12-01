import Image from "next/image";
import Link from "next/link";
import { Info } from "lucide-react";
import { DEVELOPER_CREDIT, PROVIDER_NAME } from "@/lib/constants";

export function PeduliLogo({ height = 40, className = "" }: { height?: number; className?: string }) {
  const width = Math.round(height * (1373 / 442));
  return <Image src="/brand/peduli-logo-compact.png" alt="PEDULI Apps" width={width} height={height} className={className} priority />;
}

/** Tombol kecil "i" menuju halaman Tentang */
export function AboutButton({ className = "" }: { className?: string }) {
  return (
    <Link href="/tentang" aria-label="Tentang PEDULI / About PEDULI" title="Tentang PEDULI / About PEDULI" className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-ink-200 bg-white text-ink-500 transition-colors hover:border-brand-300 hover:text-brand-700 ${className}`}>
      <Info size={15} />
    </Link>
  );
}

export function PeduliMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return <Image src="/brand/peduli-mark.png" alt="PEDULI" width={size} height={Math.round(size * (436 / 493))} className={className} priority />;
}

/** Logo Nusa Safety, penyedia layanan PEDULI */
export function NusaSafetyMark({ size = 44, className = "" }: { size?: number; className?: string }) {
  return <Image src="/brand/nusa-safety-mark.png" alt="Nusa Safety" width={size} height={size} className={className} />;
}

/**
 * Logo organisasi pengguna, diunggah pengelola sistem dan disajikan aplikasi setelah hak lihat diperiksa.
 * Tanpa logo: inisial nama organisasi.
 */
export function OrgLogo({ org, size = 40, className = "" }: { org: { id: string; name: string; logoUpdatedAt: Date | null }; size?: number; className?: string }) {
  if (org.logoUpdatedAt) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/api/organisasi/${org.id}/logo?v=${org.logoUpdatedAt.getTime()}`} alt={org.name} width={size} height={size} className={`object-contain ${className}`} style={{ width: size, height: size }} />;
  }
  const initials = org.name.replace(/^(PT|CV|UD)\.?\s+/i, "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  return (
    <span aria-label={org.name} className={`inline-flex items-center justify-center rounded-lg bg-brand-50 font-bold text-brand-700 ${className}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}>
      {initials || "?"}
    </span>
  );
}

export function Credit({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-col items-center gap-1 text-center text-[11px] text-ink-400 ${className}`}>
      <div>
        &copy; {new Date().getFullYear()} {PROVIDER_NAME}
      </div>
      <div className="font-medium tracking-wide">{DEVELOPER_CREDIT}</div>
    </div>
  );
}
