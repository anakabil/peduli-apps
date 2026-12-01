import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getCurrentUser } from "@/lib/session";

export const runtime = "nodejs";

/** Logo organisasi (PNG) untuk anggota organisasi itu dan pengelola sistem. URL memuat ?v=<waktu unggah>. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });
  const { id } = await params;
  if (!user.isSuperAdmin && user.orgId !== id) return new NextResponse("Not found", { status: 404 });
  const org = await db.organization.findUnique({ where: { id }, select: { logoMime: true, logoData: true } });
  if (!org?.logoData) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(new Uint8Array(org.logoData), {
    headers: {
      "Content-Type": org.logoMime === "image/png" ? "image/png" : "application/octet-stream",
      "Content-Disposition": "inline",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=2592000, immutable",
      "Content-Length": String(org.logoData.length),
    },
  });
}
