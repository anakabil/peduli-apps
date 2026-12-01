import { db } from "./db";
import { DEFAULT_SETTINGS, type AppSettings } from "./constants";

/** Pengaturan alur disimpan per organisasi */
const keyFor = (organizationId: string) => `alur:${organizationId}`;

export async function getSettings(organizationId: string): Promise<AppSettings> {
  const row = await db.setting.findUnique({ where: { key: keyFor(organizationId) } });
  if (!row) return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(row.value) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      verificationRequired: true,
      points: { ...DEFAULT_SETTINGS.points, ...(parsed.points ?? {}) },
      levels: { ...DEFAULT_SETTINGS.levels, ...(parsed.levels ?? {}) },
      push: { ...DEFAULT_SETTINGS.push, ...(parsed.push ?? {}) },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export async function saveSettings(organizationId: string, value: AppSettings, updatedBy?: string) {
  const key = keyFor(organizationId);
  await db.setting.upsert({
    where: { key },
    create: { key, value: JSON.stringify(value), updatedBy },
    update: { value: JSON.stringify(value), updatedBy },
  });
}
