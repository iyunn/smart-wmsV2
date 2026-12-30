import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { readJson, serverError } from "@/server/http";
import { SoAsError } from "@/server/modules/so-as";
import { daftarArea, hapusArea, pratinjauArea, simpanArea, tokoArea } from "@/server/modules/so-as/area";

// SO Aktiva AS — pembagian area (tahap 14b)
//   GET ?periode=YYYY-MM (kosong = terbaru)                → { daftar, periode, toko }
//   POST { aksi: "pratinjau", rows }                        → { periode, ringkasan, peringatan, sudah_ada }
//   POST { aksi: "simpan", rows, periode, nama_file }       → { periode, ringkasan }   (mengganti periode yang sama)
//   DELETE ?periode=YYYY-MM                                 → { ok }
const Sel = z.union([z.string().max(500), z.number(), z.boolean(), z.null()]);
const Rows = z.array(z.array(Sel).max(60)).min(1).max(6000);
const Body = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("pratinjau"), rows: Rows }).strict(),
  z.object({ aksi: z.literal("simpan"), rows: Rows, periode: z.string().regex(/^\d{4}-\d{2}$/), nama_file: z.string().max(300) }).strict(),
]);
const gagal = (e: unknown, tag: string) => e instanceof SoAsError ? Response.json({ error: e.message }, { status: e.status }) : serverError(tag, e);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const minta = new URL(req.url).searchParams.get("periode") ?? "";
    const daftar = await daftarArea();
    const periode = /^\d{4}-\d{2}$/.test(minta) && daftar.some((d) => d.periode === minta) ? minta : daftar[0]?.periode ?? null;
    return Response.json({ daftar, periode, toko: periode ? await tokoArea(periode) : [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return gagal(e, "so-as/area GET"); }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Body.safeParse(await readJson(req));
  if (!p.success) return Response.json({ error: "Isi file tidak valid / terlalu besar." }, { status: 400 });
  try {
    if (p.data.aksi === "pratinjau") return Response.json(await pratinjauArea(p.data.rows));
    return Response.json(await simpanArea(p.data.rows, p.data.periode, p.data.nama_file, user.username));
  } catch (e) { return gagal(e, "so-as/area POST"); }
}

export async function DELETE(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const periode = new URL(req.url).searchParams.get("periode") ?? "";
    if (!/^\d{4}-\d{2}$/.test(periode)) return Response.json({ error: "Periode tidak valid." }, { status: 400 });
    await hapusArea(periode);
    return Response.json({ ok: true });
  } catch (e) { return gagal(e, "so-as/area DELETE"); }
}
