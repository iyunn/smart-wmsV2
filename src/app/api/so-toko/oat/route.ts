import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { SoAsError } from "@/server/modules/so-as";
import { daftarOat, hapusOat, pratinjauOat, simpanOat, tokoOat } from "@/server/modules/so-toko/oat";

// Monitoring SO Toko — data SO AS / SO IC dari laporan MONITORING_OAT (tahap 14c)
//   GET ?sumber=AS&periode=YYYY-MM                              → { daftar, periode, toko }
//   POST ?sumber=AS&aksi=pratinjau                body: teks file → { nama_so, periode, jenis, ringkasan, peringatan, sudah_ada }
//   POST ?sumber=AS&aksi=simpan&periode=&nama_file= body: teks file → { periode, jenis, ringkasan }  (mengganti periode × jenis yang sama)
//   DELETE ?sumber=AS&periode=&jenis=FRC|REG                    → { ok }
const BATAS = 30 * 1024 * 1024;
const sumberDari = (u: URL) => (u.searchParams.get("sumber") === "IC" ? "IC" : "AS") as "AS" | "IC";
const gagal = (e: unknown, tag: string) => e instanceof SoAsError ? Response.json({ error: e.message }, { status: e.status }) : serverError(tag, e);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const u = new URL(req.url), sumber = sumberDari(u), minta = u.searchParams.get("periode") ?? "";
    const daftar = await daftarOat(sumber);
    const periode = daftar.some((d) => d.periode === minta) ? minta : daftar[0]?.periode ?? null;
    return Response.json({ daftar, periode, toko: periode ? await tokoOat(periode, sumber) : [] }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return gagal(e, "so-toko/oat GET"); }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const u = new URL(req.url), sumber = sumberDari(u);
    if (Number(req.headers.get("content-length") ?? 0) > BATAS) return Response.json({ error: "File terlalu besar (> 30 MB)." }, { status: 413 });
    const teks = await req.text();
    if (teks.length > BATAS) return Response.json({ error: "File terlalu besar (> 30 MB)." }, { status: 413 });
    if (u.searchParams.get("aksi") === "simpan") {
      return Response.json(await simpanOat(teks, sumber, u.searchParams.get("periode") ?? "", u.searchParams.get("nama_file") ?? "", user.username));
    }
    return Response.json(await pratinjauOat(teks, sumber));
  } catch (e) { return gagal(e, "so-toko/oat POST"); }
}

export async function DELETE(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const u = new URL(req.url), periode = u.searchParams.get("periode") ?? "", jenis = u.searchParams.get("jenis");
    if (!/^\d{4}-\d{2}$/.test(periode) || (jenis !== "FRC" && jenis !== "REG")) return Response.json({ error: "Periode / jenis tidak valid." }, { status: 400 });
    await hapusOat(periode, sumberDari(u), jenis);
    return Response.json({ ok: true });
  } catch (e) { return gagal(e, "so-toko/oat DELETE"); }
}
