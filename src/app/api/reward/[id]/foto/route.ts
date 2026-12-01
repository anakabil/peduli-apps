import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";
const ALLOWED = new Set(["image/jpeg", "image/png", "image/webp"]);

// Foto hadiah untuk pengguna yang sudah masuk. URL memuat ?v=<waktu unggah> sehingga aman di-cache lama.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  // Hanya foto hadiah milik organisasi aktif
  const img = await db.rewardImage.findFirst({ where: { rewardId: id, reward: { organizationId: user.orgId } }, select: { mime: true, data: true } });
  if (!img) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(img.data), {
    headers: {
      "Content-Type": ALLOWED.has(img.mime) ? img.mime : "application/octet-stream",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=2592000, immutable",
      "Content-Length": String(img.data.length),
    },
  });
}
