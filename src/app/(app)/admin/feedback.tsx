"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

/** link: tautan undangan yang harus disampaikan pengelola sendiri bila surel belum dapat dikirim */
export type Res = { ok: boolean; message: string; link?: string | null };

export function useFormAction(fn: (fd: FormData) => Promise<Res>) {
  const [pending, start] = useTransition();
  const [res, setRes] = useState<Res | null>(null);
  const router = useRouter();
  const action = (fd: FormData) =>
    start(async () => {
      const r = await fn(fd);
      setRes(r);
      if (r.ok) router.refresh();
    });
  return { pending, res, action };
}

export function Msg({ res }: { res: Res | null }) {
  if (!res) return null;
  return (
    <div className="anim-fade-in space-y-2">
      <p className={`text-sm ${res.ok ? "text-brand-700" : "text-red"}`}>{res.message}</p>
      {res.link && <CopyLink url={res.link} />}
    </div>
  );
}

function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
      <input readOnly value={url} className="input font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className="btn-secondary btn-sm mt-2"
        onClick={async () => {
          await navigator.clipboard?.writeText(url).catch(() => {});
          setCopied(true);
        }}
      >
        {copied ? "Tersalin / Copied" : "Salin tautan / Copy link"}
      </button>
    </div>
  );
}
