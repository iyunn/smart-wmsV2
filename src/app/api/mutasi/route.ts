import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { cariAset, getMejaMutasi } from "@/server/modules/mutasi/meja";

// GET /api/mutasi          → antrean Meja Mutasi { perlu_kode, siap_oracle, aset, stok }   (9t)
// GET /api/mutasi?cari=xxx → cari aset untuk dipilih manual (kode / deskripsi / SN)
export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const q = new URL(req.url).searchParams.get("cari");
    if (q !== null) return Response.json({ hasil: await cariAset(q.slice(0, 60)) });
    return Response.json(await getMejaMutasi());
  } catch (err) {
    return serverError("mutasi GET", err);
  }
}
