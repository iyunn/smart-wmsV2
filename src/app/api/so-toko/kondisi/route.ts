import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { daftarOat } from "@/server/modules/so-toko/oat";
import { asetToko, rekapPeriode, tokoJenis } from "@/server/modules/so-toko/kondisi";

// Monitoring SO Toko — Kondisi Aset (tahap 14c3), hanya baca.
//   GET ?sumber=AS&periode=YYYY-MM              → { periode_list, periode, file, ada_area, rekap, jenis }
//   GET ?sumber=AS&periode=YYYY-MM&kdtk=XXXX    → { aset }   rincian aset satu toko
//   GET ?sumber=AS&periode=YYYY-MM&deskripsi=…  → { toko }   toko yang memiliki jenis aset itu
const sumberDari = (u: URL) => (u.searchParams.get("sumber") === "IC" ? "IC" : "AS") as "AS" | "IC";
const NO_STORE = { headers: { "Cache-Control": "no-store" } };

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const u = new URL(req.url), sumber = sumberDari(u), minta = u.searchParams.get("periode") ?? "";
    const kdtk = u.searchParams.get("kdtk"), deskripsi = u.searchParams.get("deskripsi");
    if (kdtk !== null || deskripsi !== null) {
      if (!/^\d{4}-\d{2}$/.test(minta)) return Response.json({ error: "Periode tidak valid." }, { status: 400 });
      if (kdtk !== null) {
        if (!/^[A-Z0-9]{4}$/.test(kdtk)) return Response.json({ error: "Kode toko tidak valid." }, { status: 400 });
        return Response.json({ aset: await asetToko(minta, sumber, kdtk) }, NO_STORE);
      }
      if (deskripsi!.length > 300) return Response.json({ error: "Deskripsi terlalu panjang." }, { status: 400 });
      return Response.json({ toko: await tokoJenis(minta, sumber, deskripsi!) }, NO_STORE);
    }
    const daftar = await daftarOat(sumber);
    const periode_list = [...new Set(daftar.map((d) => d.periode))];
    const periode = periode_list.includes(minta) ? minta : periode_list[0] ?? null;
    if (!periode) return Response.json({ periode_list, periode: null }, NO_STORE);
    return Response.json({ periode_list, periode, ...(await rekapPeriode(periode, sumber)) }, NO_STORE);
  } catch (e) { return serverError("so-toko/kondisi GET", e); }
}
