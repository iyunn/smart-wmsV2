import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { cariAset, diagnosaItem, getMejaMutasi } from "@/server/modules/mutasi/meja";

// GET /api/mutasi          → antrean Meja Mutasi { perlu_kode, siap_oracle, aset, stok }   (9t)
// GET /api/mutasi?cari=xxx → cari aset untuk dipilih manual (kode / deskripsi / SN)
// GET /api/mutasi?diagnosa=<item_id> → rincian aset sejenis + status ("Kenapa kode ini?", 11g)
export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const sp = new URL(req.url).searchParams;
    const dg = sp.get("diagnosa");
    if (dg !== null) {
      const d = await diagnosaItem(dg.slice(0, 64));
      return d ? Response.json(d) : Response.json({ error: "Item tidak ada di antrean Meja Mutasi." }, { status: 404 });
    }
    const q = sp.get("cari");
    if (q !== null) return Response.json({ hasil: await cariAset(q.slice(0, 60)) });
    return Response.json(await getMejaMutasi());
  } catch (err) {
    return serverError("mutasi GET", err);
  }
}
