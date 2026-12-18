import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { getBuildInfo } from "@/server/modules/about/build-info";

// GET /api/about → { versi, commit, committed_at, built_at, sumber }            (ringan, untuk Sidebar)
// GET /api/about?riwayat=1 → + { riwayat: [{ versi, hash, tanggal, jenis, judul, catatan, poin, teknis }] }
export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const { riwayat, ...info } = getBuildInfo();
    const full = new URL(req.url).searchParams.get("riwayat") === "1";
    return Response.json(full ? { ...info, riwayat } : info, { headers: { "Cache-Control": "private, max-age=300" } });
  } catch (err) {
    return serverError("about GET", err);
  }
}
