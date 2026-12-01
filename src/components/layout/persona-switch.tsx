"use client";

import { useTransition } from "react";
import { switchPersonaAction } from "@/app/actions/tenant";

/** Pilihan akun peran contoh di organisasi demo; berpindah akun tanpa keluar */
export function PersonaSwitch({ current, people, label }: { current: string; people: Array<{ id: string; label: string }>; label: string }) {
  const [pending, start] = useTransition();
  return (
    <label className="inline-flex items-center gap-1.5 font-semibold">
      {label}
      <select
        className="rounded-lg border border-ink-200 bg-white px-2 py-1 text-xs font-medium"
        value={current}
        disabled={pending}
        onChange={(e) => {
          const id = e.target.value;
          start(() => switchPersonaAction(id));
        }}
      >
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.label}
          </option>
        ))}
      </select>
    </label>
  );
}
