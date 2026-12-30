import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { analisa, type JawabanA, type OatToko, type TokoA } from "@/lib/soAsAnalisa";
import { tokoOat } from "@/server/modules/so-toko/oat";
import { SoAsError } from "./index";

// SO Aktiva AS (tahap 14d): analisa satu periode = pembagian area × jawaban Gform periode itu (+ cut off).

/** Periode yang bisa dianalisa: yang punya pembagian area, ditambah periode jawaban (untuk memberi tahu area belum diunggah). */
export async function periodeAnalisa() {
  const r = await sql<{ periode: string; ada_area: boolean; jawaban: number; aktif: number | null; cutoff: string | null }>`
    with p as (
      select periode from so_as_area_unggah
      union select periode from so_as_jawaban where periode is not null
    )
    select p.periode, (u.periode is not null) as ada_area,
           (select count(*)::int from so_as_jawaban j where j.periode = p.periode and j.sumber = 'gform') as jawaban,
           (u.ringkasan->>'aktif')::int as aktif, s.cutoff::text as cutoff
    from p left join so_as_area_unggah u on u.periode = p.periode left join so_as_periode s on s.periode = p.periode
    order by p.periode desc`.execute(db);
  return r.rows;
}

export async function hitungAnalisa(periode: string) {
  const [area, jawaban, setelan] = await Promise.all([
    db.selectFrom("so_as_area").select(["kdtk", "jenis_toko", "nama_toko", "status", "keterangan", "as_ins", "as_nik", "as_nama", "am_ins", "am_nik", "am_nama"])
      .where("periode", "=", periode).execute(),
    db.selectFrom("so_as_jawaban").select(["id", "baris", "sumber", "sah", "cap_waktu", "nik", "nama_as", "nik_nama", "tanggal_so", "kdtk", "toko_teks", "nama_toko",
      "barcode", "label", "kendala", "alat", "jam", "bukti_url"]).where("periode", "=", periode).execute(),
    db.selectFrom("so_as_periode").select(["cutoff", "diubah_oleh", "diubah_at"]).where("periode", "=", periode).executeTakeFirst(),
  ]);
  // 14c2: data SO AS (laporan Oracle MONITORING_OAT) — jenis toko yang file-nya sudah diunggah untuk periode ini
  const [unggah, oat] = await Promise.all([
    db.selectFrom("so_oat_unggah").select(["jenis", "nama_file", "diunggah_at"]).where("periode", "=", periode).where("sumber", "=", "AS").execute(),
    tokoOat(periode, "AS"),
  ]);
  const dataSo = { jenis: unggah.map((u) => u.jenis as "FRC" | "REG"),
    toko: new Map(oat.map((t) => [t.kdtk, { status: t.status as OatToko["status"], tgl_awal: t.tgl_awal, tgl_akhir: t.tgl_akhir, aset: t.aset, aset_oat: t.aset_oat }])) };
  const cutoff = (setelan?.cutoff as unknown as string | null) ?? null;
  const jw = jawaban.map((j) => ({ ...j, cap_waktu: j.cap_waktu ? new Date(j.cap_waktu as unknown as string).toISOString() : null })) as unknown as JawabanA[];
  return { periode, ada_area: area.length > 0, cutoff, cutoff_oleh: setelan?.diubah_oleh ?? null, file_so: unggah,
    hasil: area.length ? analisa(area as TokoA[], jw, cutoff, dataSo) : null };
}

export async function simpanCutoff(periode: string, tanggal: string | null, oleh: string) {
  if (!/^\d{4}-\d{2}$/.test(periode)) throw new SoAsError("Periode tidak valid.");
  // Date.parse("2026-02-31") di JS bergeser ke 3 Maret — cek tanggalnya kembali sama
  const sah = (t: string) => /^\d{4}-\d{2}-\d{2}$/.test(t) && new Date(`${t}T00:00:00Z`).toISOString().slice(0, 10) === t;
  if (tanggal !== null && !sah(tanggal)) throw new SoAsError("Tanggal cut off tidak valid.");
  await db.insertInto("so_as_periode").values({ periode, cutoff: tanggal, diubah_oleh: oleh })
    .onConflict((oc) => oc.column("periode").doUpdateSet({ cutoff: tanggal, diubah_oleh: oleh, diubah_at: sql`now()` })).execute();
}
