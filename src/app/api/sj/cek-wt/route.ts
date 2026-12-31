import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { CekWTError, buatCekAntrian, buatCekExcel, daftarCek, detailCek, kandidatAntrian } from "@/server/modules/sj/wt-cek";

// Cek SJ Web Tracking dobel (tahap 15a).
//   GET                                   → { riwayat: [...] }               50 cek terakhir + jumlah per status
//   GET ?id=…                             → { cek, kode: [...] }              hasil per kode
//   GET ?kandidat=1&dari=…&sampai=…       → { jumlah, belum_dicek }          kode dari Antrian SJ WT pada rentang
//   POST { aksi: "buat_antrian", dari, sampai, belum_dicek }  |  { aksi: "buat_excel", nama_file, kode: [...] }
//                                         → { id, token, wt_url }            lalu buka WT (window.name = smartwms-wt:<token>)
const NO_STORE = { headers: { "Cache-Control": "no-store" } };
const TGL = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid.");
const Aksi = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("buat_antrian"), dari: TGL, sampai: TGL, belum_dicek: z.boolean().default(false) }).strict(),
  z.object({ aksi: z.literal("buat_excel"), nama_file: z.string().max(200).default(""), kode: z.array(z.string().max(40)).min(1, "Tidak ada kode.").max(5000) }).strict(),
]);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const u = new URL(req.url), id = u.searchParams.get("id");
    if (id) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ error: "ID tidak valid." }, { status: 400 });
      return Response.json(await detailCek(id), NO_STORE);
    }
    if (u.searchParams.get("kandidat")) return Response.json(await kandidatAntrian(u.searchParams.get("dari") ?? "", u.searchParams.get("sampai") ?? ""), NO_STORE);
    return Response.json({ riwayat: await daftarCek() }, NO_STORE);
  } catch (err) {
    if (err instanceof CekWTError) return Response.json({ error: err.message }, { status: err.status });
    return serverError("sj/cek-wt GET", err);
  }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Aksi.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  const b = p.data;
  try {
    if (b.aksi === "buat_antrian") return Response.json(await buatCekAntrian(b.dari, b.sampai, b.belum_dicek, user.username), { status: 201 });
    return Response.json(await buatCekExcel(b.kode, b.nama_file, user.username), { status: 201 });
  } catch (err) {
    if (err instanceof CekWTError) return Response.json({ error: err.message }, { status: err.status });
    return serverError("sj/cek-wt POST", err);
  }
}
