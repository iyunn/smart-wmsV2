import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { bacaKeterangan } from "@/lib/btbPdf";

// Tahap 16a — Rekap BTB (Bukti Terima Barang PPSP). PDF dibaca di browser (src/lib/btbPdf.ts); server menentukan
// alokasi dari Keterangan (kode toko di Master Tujuan → nama toko; selain itu teks atas nama, perlu dicek), menyimpan,
// dan menyajikan rekap per baris barang. Nomor BTB yang sudah ada dilewati (tidak ditimpa).

export class BTBError extends Error { constructor(m: string, public status = 400) { super(m); } }

export interface ItemMasuk { no: number; kode_barang: string; kode_type: string; nama: string; satuan: string; qty: number; harga: number; ppn: number; total: number }
export interface DokMasuk {
  nomor_btb: string; tanggal_btb: string | null; nomor_sp: string; no_sp: string; supplier: string; kode_supplier: string; nomor_sj: string;
  keterangan: string; grand_total: number | null; dibuat_ppsp: string; nama_file: string; items: ItemMasuk[];
}

/** Alokasi dari Keterangan: kandidat kode toko yang ADA di Master Tujuan → { kode, nama }; lainnya teks atas nama. */
async function alokasiDari(keterangan: string[]) {
  const baca = keterangan.map(bacaKeterangan);
  const kandidat = [...new Set(baca.flatMap((b) => b.kode))];
  const master = kandidat.length
    ? new Map((await db.selectFrom("sj_tujuan").select(["kode", "nama"]).where(sql<boolean>`upper(kode) = any(${sql.val(kandidat)}::text[])`).execute()).map((t) => [t.kode.toUpperCase(), t]))
    : new Map<string, { kode: string; nama: string }>();
  return baca.map((b) => {
    const t = b.kode.map((k) => master.get(k)).find(Boolean);
    return t ? { kode_toko: t.kode, alokasi: t.nama, alokasi_dicek: true, sn: b.sn, atas_nama: b.atas_nama }
      : { kode_toko: null, alokasi: b.atas_nama, alokasi_dicek: false, sn: b.sn, atas_nama: b.atas_nama };
  });
}

/** Pratinjau sebelum simpan: Nomor BTB yang sudah ada + alokasi yang akan dipakai. */
export async function pratinjauBTB(dok: { nomor_btb: string; keterangan: string }[]) {
  const nomor = [...new Set(dok.map((d) => d.nomor_btb))];
  const ada = nomor.length ? new Set((await db.selectFrom("btb_dok").select("nomor_btb").where("nomor_btb", "in", nomor).execute()).map((x) => x.nomor_btb)) : new Set<string>();
  const al = await alokasiDari(dok.map((d) => d.keterangan));
  return dok.map((d, i) => ({ nomor_btb: d.nomor_btb, sudah_ada: ada.has(d.nomor_btb), kode_toko: al[i].kode_toko, alokasi: al[i].alokasi, alokasi_dicek: al[i].alokasi_dicek, sn: al[i].sn }));
}

export async function simpanBTB(dok: DokMasuk[], by: string) {
  const al = await alokasiDari(dok.map((d) => d.keterangan));
  return db.transaction().execute(async (trx) => {
    const disimpan: string[] = [], dilewati: string[] = [];
    for (let i = 0; i < dok.length; i++) {
      const d = dok[i], a = al[i];
      const r = await trx.insertInto("btb_dok").values({
        nomor_btb: d.nomor_btb, tanggal_btb: d.tanggal_btb, nomor_sp: d.nomor_sp, no_sp: d.no_sp, supplier: d.supplier, kode_supplier: d.kode_supplier,
        nomor_sj: d.nomor_sj, keterangan: d.keterangan, grand_total: d.grand_total, dibuat_ppsp: d.dibuat_ppsp, nama_file: d.nama_file,
        kode_toko: a.kode_toko, alokasi: a.alokasi, alokasi_dicek: a.alokasi_dicek, diunggah_oleh: by,
      }).onConflict((oc) => oc.column("nomor_btb").doNothing()).returning("nomor_btb").executeTakeFirst();
      if (!r) { dilewati.push(d.nomor_btb); continue; }
      const nos = new Set<number>();
      const items = d.items.filter((x) => !nos.has(x.no) && nos.add(x.no));
      if (items.length) await trx.insertInto("btb_item").values(items.map((x) => ({ ...x, nomor_btb: d.nomor_btb, serial_number: a.sn.slice(0, 500) }))).execute();
      disimpan.push(d.nomor_btb);
    }
    return { disimpan, dilewati, baris: dok.filter((d) => disimpan.includes(d.nomor_btb)).reduce((n, d) => n + d.items.length, 0) };
  });
}

export async function rekapBTB(dari: string, sampai: string) {
  const r = await sql<{
    nomor_btb: string; tanggal_btb: string | null; nomor_sp: string; no_sp: string; supplier: string; kode_supplier: string; nomor_sj: string;
    keterangan: string; grand_total: number | null; kode_toko: string | null; alokasi: string; alokasi_dicek: boolean; lokasi_kirim: string; nama_file: string;
    diunggah_oleh: string; diunggah_at: string; diubah_oleh: string | null; diubah_at: string | null;
    no: number; kode_barang: string; kode_type: string; nama: string; satuan: string; qty: number; harga: number; ppn: number; total: number; serial_number: string;
  }>`
    select d.nomor_btb, d.tanggal_btb, d.nomor_sp, d.no_sp, d.supplier, d.kode_supplier, d.nomor_sj, d.keterangan, d.grand_total,
           d.kode_toko, d.alokasi, d.alokasi_dicek, d.lokasi_kirim, d.nama_file, d.diunggah_oleh, d.diunggah_at, d.diubah_oleh, d.diubah_at,
           i.no, i.kode_barang, i.kode_type, i.nama, i.satuan, i.qty, i.harga, i.ppn, i.total, i.serial_number
    from btb_dok d join btb_item i using (nomor_btb)
    where d.tanggal_btb between ${dari}::date and ${sampai}::date
    order by d.tanggal_btb desc, d.nomor_btb desc, i.no`.execute(db);
  const tanpaTanggal = await db.selectFrom("btb_dok").select(sql<number>`count(*)::int`.as("n")).where("tanggal_btb", "is", null).executeTakeFirstOrThrow();
  return { baris: r.rows.map((x) => ({ ...x, diunggah_at: new Date(x.diunggah_at).toISOString(), diubah_at: x.diubah_at ? new Date(x.diubah_at).toISOString() : null })), tanpa_tanggal: tanpaTanggal.n };
}

/** Ubah alokasi (kode toko dari Master Tujuan, atau teks bebas) / lokasi kirim / SN per baris barang. */
export async function ubahBTB(nomor: string, u: { kode_toko?: string | null; alokasi?: string; lokasi_kirim?: string; sn?: { no: number; serial_number: string }[] }, by: string) {
  return db.transaction().execute(async (trx) => {
    const d = await trx.selectFrom("btb_dok").select("nomor_btb").where("nomor_btb", "=", nomor).forUpdate().executeTakeFirst();
    if (!d) throw new BTBError(`BTB ${nomor} tidak ditemukan.`, 404);
    const set: Record<string, unknown> = { diubah_oleh: by, diubah_at: new Date() };
    if (u.kode_toko !== undefined || u.alokasi !== undefined) {
      if (u.kode_toko) {
        const t = await trx.selectFrom("sj_tujuan").select(["kode", "nama"]).where(sql<boolean>`upper(kode) = ${u.kode_toko.toUpperCase()}`).executeTakeFirst();
        if (!t) throw new BTBError(`Kode ${u.kode_toko} tidak ada di Master Tujuan.`);
        Object.assign(set, { kode_toko: t.kode, alokasi: t.nama, alokasi_dicek: true });
      } else {
        const a = (u.alokasi ?? "").replace(/\s+/g, " ").trim();
        if (!a) throw new BTBError("Alokasi wajib diisi (pilih dari Master Tujuan atau ketik).");
        Object.assign(set, { kode_toko: null, alokasi: a.slice(0, 200), alokasi_dicek: true });
      }
    }
    if (u.lokasi_kirim !== undefined) {
      const l = u.lokasi_kirim.replace(/\s+/g, " ").trim().toUpperCase();
      if (!l) throw new BTBError("Lokasi kirim wajib diisi.");
      set.lokasi_kirim = l.slice(0, 60);
    }
    await trx.updateTable("btb_dok").set(set).where("nomor_btb", "=", nomor).execute();
    for (const s of u.sn ?? []) {
      await trx.updateTable("btb_item").set({ serial_number: s.serial_number.trim().slice(0, 500) }).where("nomor_btb", "=", nomor).where("no", "=", s.no).execute();
    }
    return { ok: true };
  });
}

export async function hapusBTB(nomor: string) {
  const r = await db.deleteFrom("btb_dok").where("nomor_btb", "=", nomor).executeTakeFirst();
  if (!Number(r.numDeletedRows)) throw new BTBError(`BTB ${nomor} tidak ditemukan.`, 404);
  return { ok: true };
}
