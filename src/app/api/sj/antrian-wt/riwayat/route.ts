import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { riwayatWT } from "@/server/modules/sj/antrian-wt";

// GET /api/sj/antrian-wt/riwayat?cari=…  → { riwayat } — pencarian tab "Sudah dibuat" di seluruh riwayat (maks. 500 SJ WT).
export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const cari = (new URL(req.url).searchParams.get("cari") ?? "").slice(0, 100);
    return Response.json({ riwayat: await riwayatWT(500, cari) }, { headers: { "Cache-Control": "no-store" } });
  }
  catch (err) { return serverError("sj/antrian-wt/riwayat GET", err); }
}
