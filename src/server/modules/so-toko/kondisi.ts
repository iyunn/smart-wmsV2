import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { rekapKondisi, type AreaKondisi, type KondisiToko } from "@/lib/soKondisi";
import type { SumberOat } from "@/lib/soOat";

// Monitoring SO Toko — tahap 14c3: Kondisi Aset (qty rusak / hilang / lebih / stiker rusak hasil SO AS).
// Agregasi di database (±55 ribu baris aset per periode) — ke browser hanya rekap per toko & per jenis aset;
// rincian aset diambil per toko saat diklik.

// Jenis aset = deskripsi tanpa nomor seri di belakangnya ("… SN 003164", "SN/930123", "IMEI …", "NO SERI …") — tanpa ini
// tiap unit ber-SN menjadi "jenis" sendiri (data Desember: 13.629 deskripsi → 4.465 jenis).
const JENIS = sql.raw(String.raw`regexp_replace(deskripsi, '\s+(SN|S/N|IMEI|NO\.? ?SERI)\M.*$', '', 'i')`);
const Q = (k: string) => sql.raw(`sum(${k})::int as ${k.replace("qty_", "")}_unit, count(*) filter (where ${k} > 0)::int as ${k.replace("qty_", "")}_kode`);
type BarisQ = { aset: number; unit: number; rusak_unit: number; rusak_kode: number; hilang_unit: number; hilang_kode: number; lebih_unit: number; lebih_kode: number; stiker: number };
const keKondisi = (r: BarisQ) => ({ aset: r.aset, unit: r.unit, rusak: { unit: r.rusak_unit, kode: r.rusak_kode },
  hilang: { unit: r.hilang_unit, kode: r.hilang_kode }, lebih: { unit: r.lebih_unit, kode: r.lebih_kode }, stiker: r.stiker });

/** Rekap satu periode: per AM → AS (dengan pembagian area periode itu), per toko, per jenis aset. */
export async function rekapPeriode(periode: string, sumber: SumberOat) {
  const [toko, jenis, area, file] = await Promise.all([
    sql<BarisQ & { kdtk: string; nama_toko: string; jenis: "FRC" | "REG"; aset_oat: number; tgl_awal: string | null; tgl_akhir: string | null }>`
      select kdtk, max(nama_toko) as nama_toko, max(jenis) as jenis, count(*)::int as aset, count(tanggal_oat)::int as aset_oat,
             coalesce(sum(total_unit), 0)::int as unit, min(tanggal_oat)::text as tgl_awal, max(tanggal_oat)::text as tgl_akhir,
             ${Q("qty_rusak")}, ${Q("qty_hilang")}, ${Q("qty_lebih")}, count(*) filter (where stiker_rusak > 0)::int as stiker
      from so_oat_aset where periode = ${periode} and sumber = ${sumber} group by kdtk order by kdtk`.execute(db),
    sql<BarisQ & { deskripsi: string; toko: number; toko_masalah: number }>`
      select ${JENIS} as deskripsi, count(*)::int as aset, coalesce(sum(total_unit), 0)::int as unit, count(distinct kdtk)::int as toko,
             count(distinct kdtk) filter (where qty_rusak > 0 or qty_hilang > 0 or qty_lebih > 0 or stiker_rusak > 0)::int as toko_masalah,
             ${Q("qty_rusak")}, ${Q("qty_hilang")}, ${Q("qty_lebih")}, count(*) filter (where stiker_rusak > 0)::int as stiker
      from so_oat_aset where periode = ${periode} and sumber = ${sumber} group by 1`.execute(db),
    db.selectFrom("so_as_area").select(["kdtk", "as_ins", "as_nik", "as_nama", "am_ins", "am_nik", "am_nama"]).where("periode", "=", periode).execute(),
    db.selectFrom("so_oat_unggah").select(["jenis", "nama_file", "diunggah_at"]).where("periode", "=", periode).where("sumber", "=", sumber).orderBy("jenis").execute(),
  ]);
  const tk: KondisiToko[] = toko.rows.map((r) => ({ kdtk: r.kdtk, nama_toko: r.nama_toko, jenis: r.jenis, aset_oat: r.aset_oat, tgl_awal: r.tgl_awal, tgl_akhir: r.tgl_akhir, ...keKondisi(r) }));
  return {
    file, ada_area: area.length > 0,
    rekap: rekapKondisi(tk, area as AreaKondisi[]),
    jenis: jenis.rows.map((r) => ({ deskripsi: r.deskripsi || "(tanpa deskripsi)", toko: r.toko, toko_masalah: r.toko_masalah, ...keKondisi(r) })),
  };
}

/** Rincian aset satu toko. */
export async function asetToko(periode: string, sumber: SumberOat, kdtk: string) {
  return db.selectFrom("so_oat_aset")
    .select(["kode_at", "deskripsi", "total_unit", "tanggal_oat", "qty_rusak", "qty_hilang", "qty_lebih", "stiker_rusak"])
    .where("periode", "=", periode).where("sumber", "=", sumber).where("kdtk", "=", kdtk)
    .orderBy("kode_at").execute();
}

/** Toko yang memiliki satu jenis aset (deskripsi tanpa nomor seri) — urut yang bermasalah dulu. */
export async function tokoJenis(periode: string, sumber: SumberOat, deskripsi: string) {
  const d = deskripsi === "(tanpa deskripsi)" ? "" : deskripsi;
  const r = await sql<{ kdtk: string; nama_toko: string; aset: number; unit: number; rusak: number; hilang: number; lebih: number; stiker: number }>`
    select kdtk, max(nama_toko) as nama_toko, count(*)::int as aset, coalesce(sum(total_unit), 0)::int as unit,
           sum(qty_rusak)::int as rusak, sum(qty_hilang)::int as hilang, sum(qty_lebih)::int as lebih, count(*) filter (where stiker_rusak > 0)::int as stiker
    from so_oat_aset where periode = ${periode} and sumber = ${sumber} and ${JENIS} = ${d}
    group by kdtk order by (sum(qty_rusak) + sum(qty_hilang) + sum(qty_lebih) + count(*) filter (where stiker_rusak > 0)) desc, kdtk`.execute(db);
  return r.rows;
}
