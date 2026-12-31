import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { BTBError, hapusBTB, pratinjauBTB, rekapBTB, simpanBTB, ubahBTB } from "@/server/modules/btb";

// Rekap BTB (tahap 16a). PDF dibaca di browser; yang dikirim hanya hasil bacaannya.
//   GET ?dari=YYYY-MM-DD&sampai=YYYY-MM-DD             → { baris: [...], tanpa_tanggal }
//   POST { aksi: "pratinjau", dok: [{ nomor_btb, keterangan }] } → [{ nomor_btb, sudah_ada, kode_toko, alokasi, alokasi_dicek, sn }]
//   POST { aksi: "simpan", dok: [...] }                 → { disimpan, dilewati, baris }   (Nomor BTB yang sudah ada dilewati)
//   POST { aksi: "ubah", nomor_btb, kode_toko?, alokasi?, lokasi_kirim?, sn?: [{ no, serial_number }] }
//   POST { aksi: "hapus", nomor_btb }
const NO_STORE = { headers: { "Cache-Control": "no-store" } };
const TGL = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const NOMOR = z.string().trim().regex(/^\d{3,20}$/, "Nomor BTB tidak valid.");
const teks = (n: number) => z.string().max(n).default("");
const Item = z.object({
  no: z.number().int().min(1).max(999), kode_barang: teks(40), kode_type: teks(40), nama: z.string().trim().min(1, "Nama barang kosong.").max(300), satuan: teks(20),
  qty: z.number().finite().min(0).max(1e9), harga: z.number().finite().min(0).max(1e13), ppn: z.number().finite().min(0).max(1e13), total: z.number().finite().min(0).max(1e13),
}).strict();
const Dok = z.object({
  nomor_btb: NOMOR, tanggal_btb: TGL.nullable(), nomor_sp: teks(60), no_sp: teks(30), supplier: teks(200), kode_supplier: teks(20), nomor_sj: teks(60),
  keterangan: teks(1000), grand_total: z.number().finite().min(0).max(1e14).nullable(), dibuat_ppsp: teks(120), nama_file: teks(200),
  items: z.array(Item).min(1, "BTB tanpa baris barang.").max(300),
}).strict();
const Aksi = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("pratinjau"), dok: z.array(z.object({ nomor_btb: NOMOR, keterangan: teks(1000) }).strict()).min(1).max(500) }).strict(),
  z.object({ aksi: z.literal("simpan"), dok: z.array(Dok).min(1, "Tidak ada BTB untuk disimpan.").max(500, "Maksimal 500 BTB sekali simpan.") }).strict(),
  z.object({ aksi: z.literal("ubah"), nomor_btb: NOMOR, kode_toko: z.string().max(10).nullable().optional(), alokasi: z.string().max(200).optional(),
    lokasi_kirim: z.string().max(60).optional(), sn: z.array(z.object({ no: z.number().int().min(1), serial_number: z.string().max(500) }).strict()).max(300).optional() }).strict(),
  z.object({ aksi: z.literal("hapus"), nomor_btb: NOMOR }).strict(),
]);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const u = new URL(req.url);
  const dari = u.searchParams.get("dari") ?? "", sampai = u.searchParams.get("sampai") ?? "";
  if (!TGL.safeParse(dari).success || !TGL.safeParse(sampai).success || dari > sampai) return Response.json({ error: "Rentang tanggal tidak valid." }, { status: 400 });
  try { return Response.json(await rekapBTB(dari, sampai), NO_STORE); }
  catch (err) { return serverError("btb GET", err); }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Aksi.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  const b = p.data;
  try {
    switch (b.aksi) {
      case "pratinjau": return Response.json(await pratinjauBTB(b.dok));
      case "simpan": return Response.json(await simpanBTB(b.dok, user.username), { status: 201 });
      case "ubah": return Response.json(await ubahBTB(b.nomor_btb, b, user.username));
      case "hapus": return Response.json(await hapusBTB(b.nomor_btb));
    }
  } catch (err) {
    if (err instanceof BTBError) return Response.json({ error: err.message }, { status: err.status });
    return serverError("btb POST", err);
  }
}
