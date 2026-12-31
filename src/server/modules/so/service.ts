import "server-only";
import { ejaanMaster, petaMaster } from "@/lib/ejaan";
import { type Transaction, sql } from "kysely";
import { db } from "@/server/db";
import type { DB } from "@/server/db/types";
import { FISIK_STATUS, type FisikStatus } from "@/lib/fisik";
import { SO_GUDANG, type SoAtLebihRow, type SoDilewati, type SoGudang, type SoItemRow, ringkasSO } from "@/lib/stockOpname";
import { distinctCleanValues, latestTujuanByKode } from "@/server/modules/assets/queries";
import { salinAtLebihDariSO } from "@/server/modules/fisik/at-lebih";

// ══════════════════════════════════════════════════════════════════════════
// Stock Opname (ROADMAP 10c, ARCHITECTURE D-45).
//   buka sesi → snapshot aset DAT gudang itu ke so_item → cetak KKSO → isi hasil B/H/R/S/M/D (+ AT Lebih)
//   → selesai: hasil diterapkan ke Data Fisik (sumber 'so', ref nomor SO) dalam SATU transaksi, sesi terkunci.
// Sesi bisa dibatasi jenis barang (mis. hanya "GUN SCANNER"). Dua sesi berjalan bentrok bila gudangnya
// bersinggungan (SEMUA bersinggungan dengan semua) DAN jenisnya bersinggungan (tanpa filter = semua jenis).
//
// Keterangan = Catatan Monitoring (asset_notes), permintaan Fillian 18 Des: selama sesi berjalan keterangan
// dibaca LANGSUNG dari asset_notes dan setiap edit keterangan di SO ditulis ke asset_notes (satu transaksi),
// jadi edit di Monitoring maupun di SO saling terlihat. Saat selesai, catatan terkini disalin ke so_item
// sebagai arsip laporan SO.
//
// Bersinggungan dengan Rekap Alokasi (bedah 18 Des): aset yang sedang dialokasikan (SJ keluar terakhir, belum
// mutasi Oracle) masih ada di DAT gudang → ikut SO, diberi tanda tujuan & otomatis berhasil M (sistem) — saat SO dibuka
// DAN setiap halaman isi SO dibuka (isiOtomatis, 0015: juga SO lama & alokasi baru); aset lain berhasil status Data
// Fisik-nya ("dari Data Fisik", 24 Des; tidak ditulis ulang saat selesai bila tidak disentuh petugas); "Sisa = Baik"
// mengisinya M, bukan B. Saat selesai, baris yang Data Fisik-nya berubah lewat SJ / edit manual SESUDAH dihitung
// DILEWATI (tidak ditimpa) dan dicatat; hasil SO yang sama dengan status dari SJ tidak merebut sumber "sj".
// ══════════════════════════════════════════════════════════════════════════

type Trx = Transaction<DB>;

export class SOError extends Error {
  constructor(message: string, readonly status = 400, readonly extra?: Record<string, unknown>) {
    super(message);
  }
}

const iso = (d: Date | string | null) => (d ? new Date(d).toISOString() : null);

async function nextNomor(trx: Trx, tanggal: string): Promise<string> {
  const prefix = `SO/CGA/${tanggal.slice(0, 4)}/${tanggal.slice(5, 7)}/`;
  await sql`select pg_advisory_xact_lock(hashtext(${prefix}))`.execute(trx);
  const last = await trx.selectFrom("so_sesi").select("nomor").where("nomor", "like", `${prefix}%`).orderBy("nomor", "desc").limit(1).executeTakeFirst();
  const n = last ? Number(last.nomor.slice(prefix.length)) + 1 : 1;
  return prefix + String(n).padStart(2, "0");
}

export async function listSesi() {
  const rows = await db
    .selectFrom("so_sesi as s")
    .leftJoin("so_item as i", "i.so_id", "s.id")
    .select([
      "s.id", "s.nomor", "s.gudang", "s.jenis_filter", "s.tanggal", "s.petugas", "s.catatan", "s.status", "s.created_by", "s.created_at",
      "s.finished_by", "s.finished_at",
      sql<number>`count(i.kode_asset)::int`.as("total"),
      sql<number>`count(i.hasil)::int`.as("terisi"),
    ])
    .where("s.dihapus_at", "is", null) // sesi batal yang dihapus tidak tampil
    .groupBy("s.id")
    .orderBy("s.created_at", "desc")
    .execute();
  return rows.map((r) => ({ ...r, created_at: iso(r.created_at), finished_at: iso(r.finished_at) }));
}

const normJenis = (j: string) => j.trim().replace(/\s+/g, " ").toUpperCase();

/** Jenis barang yang ada di DAT untuk gudang itu (+ jumlah aset) — pilihan "SO per jenis".
 *  Dikelompokkan tanpa beda huruf besar/kecil & spasi ganda, sama dengan pencocokan saat sesi dibuka. */
export async function jenisTersedia(gudang: SoGudang) {
  const filter = gudang === "SEMUA" ? sql`true` : sql`upper(regexp_replace(coalesce(r.toko, ''), '\\s', '', 'g')) like ${gudang + "%"}`;
  const r = await sql<{ jenis: string; n: number }>`
    select upper(regexp_replace(coalesce(nullif(btrim(c.jenis), ''), '(tanpa jenis)'), '\\s+', ' ', 'g')) as jenis, count(*)::int as n
    from assets_raw r left join assets_clean c on c.raw_id = r.id
    where coalesce(r.kode_asset, '') <> '' and ${filter}
    group by 1 order by 1`.execute(db);
  return r.rows;
}

export async function createSesi(input: { gudang: SoGudang; tanggal: string; petugas?: string; catatan?: string; jenis?: string[] }, by: string) {
  if (!SO_GUDANG.includes(input.gudang)) throw new SOError("Gudang tidak dikenal.");
  const jenis = [...new Set((input.jenis ?? []).map(normJenis).filter(Boolean))];
  if (jenis.length > 50) throw new SOError("Maksimal 50 jenis barang per sesi.");
  return db.transaction().execute(async (trx) => {
    await sql`select pg_advisory_xact_lock(hashtext('smartwms:so-buka'))`.execute(trx);
    const aktif = await trx.selectFrom("so_sesi").select(["nomor", "gudang", "jenis_filter"]).where("status", "=", "berjalan").execute();
    const bentrok = aktif.find((a) => {
      const gudangSama = a.gudang === input.gudang || a.gudang === "SEMUA" || input.gudang === "SEMUA";
      const jA = (a.jenis_filter ?? []).map(normJenis);
      const jenisSama = jA.length === 0 || jenis.length === 0 || jA.some((j) => jenis.includes(j));
      return gudangSama && jenisSama;
    });
    if (bentrok) {
      const j = (bentrok.jenis_filter ?? []).length ? ` · ${bentrok.jenis_filter.join(", ")}` : "";
      throw new SOError(`Masih ada stock opname berjalan untuk ${bentrok.gudang}${j} (${bentrok.nomor}) yang mencakup aset yang sama. Selesaikan atau batalkan dulu.`, 409);
    }

    const nomor = await nextNomor(trx, input.tanggal);
    const sesi = await trx.insertInto("so_sesi").values({
      nomor, gudang: input.gudang, jenis_filter: jenis, tanggal: input.tanggal,
      petugas: (input.petugas ?? "").trim(), catatan: (input.catatan ?? "").trim(), created_by: by,
    }).returning(["id", "nomor"]).executeTakeFirstOrThrow();

    // Snapshot aset DAT gudang ini (+ status fisik saat ini) — KKSO dicetak dari snapshot.
    const filter = input.gudang === "SEMUA" ? sql`true` : sql`upper(regexp_replace(coalesce(r.toko, ''), '\\s', '', 'g')) like ${input.gudang + "%"}`;
    const filterJenis = jenis.length === 0 ? sql`true`
      : sql`upper(regexp_replace(btrim(coalesce(nullif(btrim(c.jenis), ''), '(tanpa jenis)')), '\\s+', ' ', 'g')) = any(${jenis}::text[])`;
    const res = await sql`
      insert into so_item (so_id, kode_asset, deskripsi, jenis, merk, gudang, tanggal_dokumen, biaya_perolehan, jumlah_tercatat,
                           status_awal, lokasi_awal, lokasi, peminjam)
      select ${sesi.id}, r.kode_asset, coalesce(r.deskripsi, ''), coalesce(c.jenis, ''), coalesce(c.merk, ''),
             coalesce(substring(upper(regexp_replace(coalesce(r.toko, ''), '\\s', '', 'g')) from 'CGA[123]'), coalesce(r.toko, '')),
             coalesce(r.tanggal_dokumen, ''), coalesce(r.biaya_perolehan, 0), coalesce(r.jumlah_tercatat, 0),
             f.status, coalesce(f.lokasi, ''), coalesce(f.lokasi, ''), ''
      from assets_raw r
      left join assets_clean c on c.raw_id = r.id
      left join asset_fisik f on f.kode_asset = r.kode_asset
      where coalesce(r.kode_asset, '') <> '' and ${filter} and ${filterJenis}
      on conflict do nothing`.execute(trx);
    const n = Number(res.numAffectedRows ?? 0);
    if (n === 0) {
      throw new SOError(`Tidak ada aset ${input.gudang === "SEMUA" ? "" : input.gudang + " "}${jenis.length ? `berjenis ${jenis.join(", ")} ` : ""}di DAT.`, 409);
    }
    // Hasil awal otomatis: aset dialokasikan (SJ keluar) → M oleh sistem; aset lain yang punya status Data Fisik →
    // status itu ("dari Data Fisik"). Petugas mengoreksi yang berbeda dengan kondisi di gudang.
    const oto = await isiOtomatis(trx, sesi.id, [...(await latestTujuanByKode()).keys()]);
    return { id: sesi.id, nomor: sesi.nomor, jumlah: n, otomatis_mutasi: oto.mutasi, dari_fisik: oto.dariFisik };
  });
}

/** Penanda baris yang hasilnya diambil dari Data Fisik (bukan dihitung petugas). */
export const DARI_DATA_FISIK = "data fisik";

/**
 * Hasil otomatis selama SO berjalan — dijalankan saat SO dibuka & setiap halaman isi SO dibuka, di dalam transaksi yang
 * sudah mengunci sesi. Urutan (yang lebih atas menang):
 *  1. baris "dari Data Fisik" mengikuti status Data Fisik terkini (diubah di Fisik/Monitoring/SJ selama SO berjalan);
 *  2. M oleh sistem yang alokasinya sudah tidak ada (SJ dihapus / dirilis) & belum disentuh user → dikosongkan;
 *  3. aset yang sedang dialokasikan (SJ keluar) → M oleh sistem (juga menggantikan baris "dari Data Fisik");
 *  4. baris kosong yang belum pernah ditinjau & punya status Data Fisik → hasil = status itu ("dari Data Fisik",
 *     keputusan Fillian 24 Des: opsi B — Last Update Data Fisik tetap terlihat di baris).
 * Baris yang hasilnya pernah diisi / dikosongkan user (alokasi_ditinjau, diisi_oleh = username) tidak disentuh.
 */
async function isiOtomatis(trx: Trx, id: string, dialokasikan: string[]) {
  const now = new Date();
  await sql`
    with cur as (
      select i.kode_asset, f.status, f.peminjam
      from so_item i left join asset_fisik f on f.kode_asset = i.kode_asset
      where i.so_id = ${id} and i.diisi_oleh = ${DARI_DATA_FISIK} and i.hasil is distinct from f.status
    )
    update so_item i set
      hasil = cur.status,
      peminjam = case when cur.status = 'dipinjam' then coalesce(cur.peminjam, '') else '' end,
      diisi_oleh = case when cur.status is null then null else ${DARI_DATA_FISIK} end,
      diisi_at = case when cur.status is null then null else ${now}::timestamptz end,
      alokasi_ditinjau = cur.status is not null
    from cur where i.so_id = ${id} and i.kode_asset = cur.kode_asset`.execute(trx);
  let lepas = trx.updateTable("so_item").set({ hasil: null, diisi_oleh: null, diisi_at: null, alokasi_ditinjau: false })
    .where("so_id", "=", id).where("diisi_oleh", "=", "sistem").where("hasil", "=", "mutasi");
  if (dialokasikan.length) lepas = lepas.where("kode_asset", "not in", dialokasikan);
  await lepas.execute();
  let mutasi = 0;
  if (dialokasikan.length) {
    const u = await trx.updateTable("so_item").set({ hasil: "mutasi", peminjam: "", diisi_oleh: "sistem", diisi_at: now, alokasi_ditinjau: true })
      .where("so_id", "=", id).where("kode_asset", "in", dialokasikan)
      .where((eb) => eb.or([
        eb.and([eb("hasil", "is", null), eb("alokasi_ditinjau", "=", false)]),
        eb("diisi_oleh", "=", DARI_DATA_FISIK),
      ]))
      .executeTakeFirst();
    mutasi = Number(u.numUpdatedRows);
  }
  const df = await sql`
    update so_item i set hasil = f.status,
      peminjam = case when f.status = 'dipinjam' then coalesce(f.peminjam, '') else '' end,
      diisi_oleh = ${DARI_DATA_FISIK}, diisi_at = ${now}::timestamptz, alokasi_ditinjau = true
    from asset_fisik f
    where f.kode_asset = i.kode_asset and i.so_id = ${id} and i.hasil is null and not i.alokasi_ditinjau
      and f.status is not null and not (f.status = 'dipinjam' and coalesce(f.peminjam, '') = '')`.execute(trx);
  return { mutasi, dariFisik: Number(df.numAffectedRows ?? 0) };
}

async function sinkronOtomatis(id: string) {
  const dialokasikan = [...(await latestTujuanByKode()).keys()];
  await db.transaction().execute(async (trx) => {
    const s = await trx.selectFrom("so_sesi").select("status").where("id", "=", id).forUpdate().executeTakeFirst();
    if (s?.status !== "berjalan") return;
    await isiOtomatis(trx, id, dialokasikan);
  });
}

export async function getSesi(id: string) {
  const sesi = await db.selectFrom("so_sesi").selectAll().where("id", "=", id).where("dihapus_at", "is", null).executeTakeFirst();
  if (!sesi) throw new SOError("Sesi stock opname tidak ditemukan (mungkin sudah dihapus).", 404);
  const berjalan = sesi.status === "berjalan";
  if (berjalan) await sinkronOtomatis(id);
  const [items, alokasi] = await Promise.all([
    db.selectFrom("so_item as i")
      .leftJoin("asset_notes as n", "n.kode_asset", "i.kode_asset")
      .leftJoin("asset_fisik as f", "f.kode_asset", "i.kode_asset")
      .selectAll("i")
      .select(["n.catatan", "f.status as f_status", "f.sumber as f_sumber", "f.updated_at as f_updated_at"])
      .where("i.so_id", "=", id).orderBy("i.kode_asset").execute(),
    latestTujuanByKode(),
  ]);
  const at = await db.selectFrom("so_at_lebih").selectAll().where("so_id", "=", id).orderBy("created_at").execute();
  const itemRows: SoItemRow[] = items.map((i) => ({
    kode_asset: i.kode_asset, deskripsi: i.deskripsi, jenis: i.jenis, merk: i.merk, gudang: i.gudang,
    tanggal_dokumen: i.tanggal_dokumen, biaya_perolehan: Number(i.biaya_perolehan), jumlah_tercatat: Number(i.jumlah_tercatat),
    status_awal: i.status_awal as FisikStatus | null, lokasi_awal: i.lokasi_awal, hasil: i.hasil as FisikStatus | null,
    lokasi: i.lokasi, peminjam: i.peminjam,
    keterangan: berjalan ? (i.catatan ?? "") : i.keterangan, diisi_oleh: i.diisi_oleh, diisi_at: iso(i.diisi_at),
    alokasi: alokasi.get(i.kode_asset) ?? null,
    fisik_update: iso(i.f_updated_at),
    konflik: berjalan && i.hasil && i.diisi_oleh !== DARI_DATA_FISIK && i.diisi_at && i.f_updated_at && i.f_sumber !== "so" && new Date(i.f_updated_at) > new Date(i.diisi_at)
      ? { status: i.f_status as FisikStatus, sumber: i.f_sumber ?? "", at: iso(i.f_updated_at)! } : null,
  }));
  const tersimpan = (sesi.ringkasan ?? null) as { dilewati?: SoDilewati[] } | null;
  const atRows: SoAtLebihRow[] = at.map((a) => ({
    id: a.id, gudang: a.gudang, jenis: a.jenis, merk: a.merk, serial_number: a.serial_number, kode_label: a.kode_label,
    kondisi: a.kondisi as SoAtLebihRow["kondisi"], qty: a.qty, lokasi: a.lokasi, keterangan: a.keterangan, created_by: a.created_by,
  }));
  return {
    sesi: { ...sesi, created_at: iso(sesi.created_at), finished_at: iso(sesi.finished_at) },
    items: itemRows, at_lebih: atRows, ringkasan: ringkasSO(itemRows, atRows),
    dilewati: tersimpan?.dilewati ?? [],
  };
}

async function lockBerjalan(trx: Trx, id: string) {
  const s = await trx.selectFrom("so_sesi").select(["id", "nomor", "status", "tanggal"]).where("id", "=", id).forUpdate().executeTakeFirst();
  if (!s) throw new SOError("Sesi stock opname tidak ditemukan.", 404);
  if (s.status !== "berjalan") throw new SOError(`Sesi ${s.nomor} sudah ${s.status}, tidak bisa diubah.`, 409);
  return s;
}

/** Tulis Catatan Monitoring (asset_notes) — kosong = hapus, sama dengan saveAssetNote. */
async function tulisCatatan(trx: Trx, kodes: string[], catatan: string) {
  const t = catatan.trim();
  if (kodes.length === 0) return;
  if (!t) { await trx.deleteFrom("asset_notes").where("kode_asset", "in", kodes).execute(); return; }
  await trx.insertInto("asset_notes")
    .values(kodes.map((k) => ({ kode_asset: k, catatan: t, updated_at: new Date() })))
    .onConflict((oc) => oc.column("kode_asset").doUpdateSet({ catatan: t, updated_at: new Date() }))
    .execute();
}

export interface SoItemPatch { hasil?: FisikStatus | null; lokasi?: string; peminjam?: string; keterangan?: string }

export async function updateItem(id: string, kode: string, p: SoItemPatch, by: string) {
  if (p.hasil != null && !FISIK_STATUS.includes(p.hasil)) throw new SOError("Hasil tidak dikenal.");
  return db.transaction().execute(async (trx) => {
    await lockBerjalan(trx, id);
    return ubahItem(trx, id, kode, p, by);
  });
}

/** Inti updateItem (dalam transaksi yang sudah mengunci sesi). */
async function ubahItem(trx: Trx, id: string, kode: string, p: SoItemPatch, by: string) {
  if (p.hasil != null && !FISIK_STATUS.includes(p.hasil)) throw new SOError("Hasil tidak dikenal.");
  const cur = await trx.selectFrom("so_item").selectAll().where("so_id", "=", id).where("kode_asset", "=", kode).forUpdate().executeTakeFirst();
  if (!cur) throw new SOError(`Kode ${kode} tidak ada di daftar SO ini (catat sebagai AT Lebih bila fisiknya ada).`, 404);
  const hasil = p.hasil !== undefined ? p.hasil : (cur.hasil as FisikStatus | null);
  const peminjam = hasil === "dipinjam" ? (p.peminjam ?? cur.peminjam).trim() : "";
  if (hasil === "dipinjam" && !peminjam) throw new SOError("Hasil D (Dipinjam) wajib diisi peminjamnya.");
  const set = {
    hasil, peminjam,
    lokasi: (p.lokasi ?? cur.lokasi).trim(),
    keterangan: (p.keterangan ?? cur.keterangan).trim(),
    diisi_oleh: hasil ? by : null,
    diisi_at: hasil ? new Date() : null,
  };
  if (set.lokasi.length > 100 || set.keterangan.length > 500 || peminjam.length > 150) throw new SOError("Isian terlalu panjang.");
  await trx.updateTable("so_item").set({ ...set, ...(p.hasil !== undefined ? { alokasi_ditinjau: true } : {}) })
    .where("so_id", "=", id).where("kode_asset", "=", kode).execute();
  if (p.keterangan !== undefined) await tulisCatatan(trx, [kode], set.keterangan);
  // Selama SO berjalan keterangan = Catatan Monitoring (asset_notes), bukan so_item.keterangan (kosong sampai selesai).
  // Kirim catatan terkini supaya halaman tidak menampilkan keterangan kosong setelah klik B/M/H/R/S/D atau ubah lokasi
  // (bug 18 Des: catatan "hilang" di layar saat menekan R — data catatannya sendiri tidak berubah).
  const keterangan = p.keterangan !== undefined ? set.keterangan
    : ((await trx.selectFrom("asset_notes").select("catatan").where("kode_asset", "=", kode).executeTakeFirst())?.catatan ?? "");
  return { kode_asset: kode, ...set, keterangan, diisi_at: iso(set.diisi_at) };
}

export interface SoPulihRow extends SoItemPatch {
  kode_asset: string;
  /** Nilai yang diisi oleh aksi yang diurungkan. Bila nilai sekarang sudah berbeda (diubah user lain / Monitoring),
   *  baris dilewati supaya isian orang lain tidak ikut terhapus. */
  harapan?: { hasil?: FisikStatus | null; lokasi?: string; keterangan?: string };
}

/**
 * Urungkan (Ctrl+Z di halaman isi SO): kembalikan nilai lama tiap baris — nilainya boleh berbeda per baris.
 * Hanya kolom yang dikirim yang dipulihkan (keterangan dipulihkan juga ke Catatan Monitoring). Satu transaksi.
 */
export async function pulihkanItem(id: string, rows: SoPulihRow[], by: string) {
  if (rows.length === 0) throw new SOError("Tidak ada yang diurungkan.");
  return db.transaction().execute(async (trx) => {
    await lockBerjalan(trx, id);
    const kodes = rows.map((r) => r.kode_asset.trim());
    const sekarang = new Map((await trx.selectFrom("so_item as i").leftJoin("asset_notes as n", "n.kode_asset", "i.kode_asset")
      .select(["i.kode_asset", "i.hasil", "i.lokasi", "n.catatan"]).where("i.so_id", "=", id).where("i.kode_asset", "in", kodes)
      .execute()).map((r) => [r.kode_asset, r]));
    const dilewati: string[] = [];
    let dipulihkan = 0;
    for (const r of rows) {
      const { kode_asset, harapan, ...p } = r;
      const kode = kode_asset.trim();
      const cur = sekarang.get(kode);
      if (cur && harapan) {
        const beda = (harapan.hasil !== undefined && (cur.hasil ?? null) !== (harapan.hasil ?? null))
          || (harapan.lokasi !== undefined && cur.lokasi !== harapan.lokasi.trim())
          || (harapan.keterangan !== undefined && (cur.catatan ?? "") !== harapan.keterangan.trim());
        if (beda) { dilewati.push(kode); continue; }
      }
      await ubahItem(trx, id, kode, p, by);
      dipulihkan++;
    }
    return { dipulihkan, dilewati };
  });
}

export interface SoMassal { kodes: string[]; hasil?: FisikStatus | null; lokasi?: string; peminjam?: string; keterangan?: string }

/**
 * Isi banyak baris sekaligus dengan nilai yang sama (Shift+klik / pilih baris → hasil, lokasi, keterangan).
 * Semua kode harus ada di sesi ini; satu transaksi. Hasil D wajib ada peminjam.
 */
export async function isiMassal(id: string, m: SoMassal, by: string) {
  const kodes = [...new Set(m.kodes.map((k) => k.trim()).filter(Boolean))];
  if (kodes.length === 0) throw new SOError("Tidak ada aset yang dipilih.");
  if (m.hasil === undefined && m.lokasi === undefined && m.keterangan === undefined) throw new SOError("Tidak ada yang diubah.");
  if (m.hasil != null && !FISIK_STATUS.includes(m.hasil)) throw new SOError("Hasil tidak dikenal.");
  const peminjam = (m.peminjam ?? "").trim();
  if (m.hasil === "dipinjam" && !peminjam) throw new SOError("Hasil D (Dipinjam) wajib diisi peminjamnya.");
  const lokasi = m.lokasi?.trim();
  const ket = m.keterangan?.trim();
  if ((lokasi?.length ?? 0) > 100 || (ket?.length ?? 0) > 500 || peminjam.length > 150) throw new SOError("Isian terlalu panjang.");

  return db.transaction().execute(async (trx) => {
    await lockBerjalan(trx, id);
    const ada = await trx.selectFrom("so_item").select("kode_asset").where("so_id", "=", id).where("kode_asset", "in", kodes).forUpdate().execute();
    if (ada.length !== kodes.length) {
      const s = new Set(ada.map((a) => a.kode_asset));
      const luar = kodes.filter((k) => !s.has(k));
      throw new SOError(`Kode tidak ada di daftar SO ini: ${luar.slice(0, 5).join(", ")}${luar.length > 5 ? ` (+${luar.length - 5})` : ""}.`, 404);
    }
    const now = new Date();
    let q = trx.updateTable("so_item").where("so_id", "=", id).where("kode_asset", "in", kodes);
    if (m.hasil !== undefined) {
      q = q.set({
        hasil: m.hasil, peminjam: m.hasil === "dipinjam" ? peminjam : "",
        diisi_oleh: m.hasil ? by : null, diisi_at: m.hasil ? now : null, alokasi_ditinjau: true,
      });
    } else {
      // baris yang sudah berhasil → tercatat diisi ulang oleh user ini
      q = q.set({
        diisi_oleh: sql<string | null>`case when hasil is null then null else ${by} end`,
        diisi_at: sql<Date | null>`case when hasil is null then null else ${now}::timestamptz end`,
      });
    }
    if (lokasi !== undefined) q = q.set({ lokasi });
    if (ket !== undefined) q = q.set({ keterangan: ket });
    const r = await q.executeTakeFirst();
    if (ket !== undefined) await tulisCatatan(trx, kodes, ket);
    return { diubah: Number(r.numUpdatedRows) };
  });
}

/** Semua baris yang belum diisi → Baik (dipakai setelah barang yang bermasalah sudah ditandai). */
export async function isiSisaBaik(id: string, by: string) {
  return db.transaction().execute(async (trx) => {
    await lockBerjalan(trx, id);
    // Aset yang sedang dialokasikan (SJ keluar) → M, bukan B: barangnya memang sudah / akan keluar gudang.
    const dialokasikan = [...(await latestTujuanByKode()).keys()];
    let mutasi = 0;
    if (dialokasikan.length) {
      const m = await trx.updateTable("so_item").set({ hasil: "mutasi", diisi_oleh: by, diisi_at: new Date(), alokasi_ditinjau: true })
        .where("so_id", "=", id).where("hasil", "is", null).where("kode_asset", "in", dialokasikan).executeTakeFirst();
      mutasi = Number(m.numUpdatedRows);
    }
    const r = await trx.updateTable("so_item").set({ hasil: "baik", diisi_oleh: by, diisi_at: new Date(), alokasi_ditinjau: true })
      .where("so_id", "=", id).where("hasil", "is", null).executeTakeFirst();
    const baik = Number(r.numUpdatedRows);
    return { diisi: baik + mutasi, baik, mutasi };
  });
}

/** Nilai dari daftar master (hasil klasifikasi DAT), tanpa beda huruf besar/kecil & spasi → ejaan master. */
function cocokMaster(nilai: string, master: string[]): string | null {
  const n = (s: string) => s.trim().replace(/\s+/g, " ").toUpperCase();
  const t = n(nilai);
  return master.find((m) => n(m) === t) ?? null;
}

/**
 * Tambah AT Lebih. Jenis wajib dari daftar master (Catatan User 22 Des: supaya jenis tidak kacau). Merk boleh di luar
 * daftar (revisi 31 Des, sama dengan Buat Surat Jalan Manual): cocok daftar → ejaan master; baru → dirapikan spasinya.
 * Gudang: SO per gudang → gudang SO; SO "Semua gudang" → wajib dipilih per baris.
 * Banyak baris disimpan sekaligus dalam satu transaksi (semua atau tidak sama sekali).
 */
type AtLebihBaru = Omit<SoAtLebihRow, "id" | "created_by">;
export async function addAtLebihBanyak(id: string, rows: AtLebihBaru[], by: string) {
  const [mJenis, mMerk] = await Promise.all([distinctCleanValues("jenis"), distinctCleanValues("merk")]);
  const pm = petaMaster(mMerk), banyak = rows.length > 1;
  const rapi = rows.map((a, i) => {
    const jenis = cocokMaster(a.jenis, mJenis);
    if (!jenis) throw new SOError(`${banyak ? `Baris ${i + 1}: j` : "J"}enis "${a.jenis.trim()}" tidak ada di daftar jenis barang. Pilih dari daftar.`);
    return { ...a, jenis, merk: a.merk.trim() ? ejaanMaster(a.merk, pm) : "" };
  });
  return db.transaction().execute(async (trx) => {
    const s = await lockBerjalan(trx, id);
    const sg = (await trx.selectFrom("so_sesi").select("gudang").where("id", "=", s.id).executeTakeFirstOrThrow()).gudang;
    const nilai = rapi.map((a, i) => {
      const gudang = sg !== "SEMUA" ? sg : (a.gudang ?? "").trim().toUpperCase();
      if (!["CGA1", "CGA2", "CGA3"].includes(gudang)) throw new SOError(`${banyak ? `Baris ${i + 1}: p` : "P"}ilih gudang tempat AT Lebih ditemukan.`);
      return {
        so_id: id, gudang, jenis: a.jenis, merk: a.merk, serial_number: a.serial_number.trim(), kode_label: a.kode_label.trim(),
        kondisi: a.kondisi, qty: a.qty, lokasi: a.lokasi.trim(), keterangan: a.keterangan.trim(), created_by: by,
      };
    });
    const r = await trx.insertInto("so_at_lebih").values(nilai).returning("id").execute();
    return { ids: r.map((x) => x.id), jumlah: r.length };
  });
}
export async function addAtLebih(id: string, a: AtLebihBaru, by: string) {
  const r = await addAtLebihBanyak(id, [a], by);
  return { id: r.ids[0] };
}

export async function deleteAtLebih(id: string, atId: string) {
  await db.transaction().execute(async (trx) => {
    await lockBerjalan(trx, id);
    await trx.deleteFrom("so_at_lebih").where("id", "=", atId).where("so_id", "=", id).execute();
  });
}

/**
 * Selesaikan SO: hasil → Data Fisik (sumber 'so', ref nomor). Baris kosong menolak penyelesaian kecuali
 * `izinkanKosong` (baris kosong tidak mengubah Data Fisik). Lokasi kosong di SO tidak menghapus lokasi lama.
 */
export async function selesaiSesi(id: string, by: string, izinkanKosong: boolean) {
  return db.transaction().execute(async (trx) => {
    const s = await lockBerjalan(trx, id);
    const items = await trx.selectFrom("so_item").select(["hasil", "status_awal"]).where("so_id", "=", id).execute();
    const at = await trx.selectFrom("so_at_lebih").select("qty").where("so_id", "=", id).execute();
    const ring = ringkasSO(items.map((i) => ({ hasil: i.hasil as FisikStatus | null, status_awal: i.status_awal as FisikStatus | null })), at);
    if (ring.terisi === 0) throw new SOError("Belum ada hasil yang diisi.");
    if (ring.kosong > 0 && !izinkanKosong) {
      throw new SOError(`${ring.kosong} aset belum diisi hasilnya.`, 409, { kosong: ring.kosong });
    }

    // Dilewati: Data Fisik berubah lewat SJ / edit manual SESUDAH baris dihitung → kejadian yang lebih baru menang.
    const lewat = await sql<{ kode_asset: string; hasil: FisikStatus; status: FisikStatus; sumber: string; updated_at: Date }>`
      select i.kode_asset, i.hasil, f.status, f.sumber, f.updated_at
      from so_item i join asset_fisik f on f.kode_asset = i.kode_asset
      where i.so_id = ${id} and i.hasil is not null and i.diisi_at is not null
        and i.diisi_oleh is distinct from ${DARI_DATA_FISIK}
        and f.sumber <> 'so' and f.updated_at > i.diisi_at
      order by i.kode_asset`.execute(trx);
    const dilewati: SoDilewati[] = lewat.rows.map((r) => ({
      kode_asset: r.kode_asset, hasil: r.hasil, status_sekarang: r.status, sumber: r.sumber, at: iso(r.updated_at)!,
    }));
    const skip = dilewati.map((d) => d.kode_asset);

    // Arsip: keterangan = Catatan Monitoring terkini (bisa diedit dari Monitoring selama SO berjalan).
    await sql`
      update so_item i set keterangan = left(coalesce((select n.catatan from asset_notes n where n.kode_asset = i.kode_asset), ''), 500)
      where i.so_id = ${id}`.execute(trx);

    // Riwayat dulu (butuh nilai lama), lalu upsert Data Fisik.
    await sql`
      insert into asset_fisik_log (kode_asset, status_lama, status_baru, lokasi_lama, lokasi_baru, catatan, sumber, ref, oleh)
      select i.kode_asset, f.status, i.hasil, f.lokasi,
             case when i.lokasi <> '' then i.lokasi else coalesce(f.lokasi, '') end,
             concat_ws(' · ', nullif(case when i.hasil = 'dipinjam' then 'dipinjam ' || i.peminjam end, ''), nullif(i.keterangan, '')),
             'so', ${s.nomor}, ${by}
      from so_item i left join asset_fisik f on f.kode_asset = i.kode_asset
      where i.so_id = ${id} and i.hasil is not null and not (i.kode_asset = any(${skip}::text[]))
        and i.diisi_oleh is distinct from ${DARI_DATA_FISIK}
        and (f.status is distinct from i.hasil or (i.lokasi <> '' and i.lokasi is distinct from f.lokasi) or i.keterangan <> '')`.execute(trx);
    await sql`
      insert into asset_fisik (kode_asset, status, lokasi, peminjam, dipinjam_sejak, keterangan, sumber, updated_by, updated_at)
      select i.kode_asset, i.hasil, i.lokasi, case when i.hasil = 'dipinjam' then i.peminjam else '' end,
             case when i.hasil = 'dipinjam' then ${s.tanggal}::date end, i.keterangan, 'so', ${by}, now()
      from so_item i where i.so_id = ${id} and i.hasil is not null and not (i.kode_asset = any(${skip}::text[]))
        -- hasil "dari Data Fisik" yang tidak disentuh petugas = Data Fisik itu sendiri → tidak ditulis ulang, sehingga
        -- Last Update tetap menunjukkan kapan aset itu terakhir benar-benar dicek.
        and i.diisi_oleh is distinct from ${DARI_DATA_FISIK}
      on conflict (kode_asset) do update set
        status = excluded.status,
        lokasi = case when excluded.lokasi <> '' then excluded.lokasi else asset_fisik.lokasi end,
        peminjam = excluded.peminjam,
        dipinjam_sejak = case when excluded.status = 'dipinjam'
                              then coalesce(case when asset_fisik.status = 'dipinjam' then asset_fisik.dipinjam_sejak end, excluded.dipinjam_sejak) end,
        keterangan = case when excluded.keterangan <> '' then excluded.keterangan else asset_fisik.keterangan end,
        -- hasil SO sama dengan status dari Surat Jalan → sumber tetap "sj" (koreksi kode di Rekap Alokasi tetap bisa
        -- mengembalikan statusnya); selain itu SO yang memiliki status ini.
        sumber = case when asset_fisik.sumber = 'sj' and asset_fisik.status = excluded.status then 'sj' else 'so' end,
        updated_by = excluded.updated_by, updated_at = now()`.execute(trx);

    await trx.updateTable("so_sesi").set({
      status: "selesai", finished_by: by, finished_at: new Date(), ringkasan: JSON.stringify({ ...ring, dilewati }),
    }).where("id", "=", id).execute();
    // AT Lebih → Data Fisik (bagian AT Lebih, 1 baris per unit) sampai diakui dengan kode aset / dihapus.
    await salinAtLebihDariSO(trx, id);
    return { ...ring, dilewati };
  });
}

/**
 * Hapus SO — hanya yang sudah DIBATALKAN (tidak pernah mengubah Data Fisik). Daftar aset & AT Lebih dihapus; baris sesi
 * tetap sebagai penanda supaya nomornya tidak dipakai ulang (KKSO-nya mungkin sudah tercetak).
 */
export async function hapusSesi(id: string, by: string) {
  return db.transaction().execute(async (trx) => {
    const s = await trx.selectFrom("so_sesi").select(["nomor", "status", "dihapus_at"]).where("id", "=", id).forUpdate().executeTakeFirst();
    if (!s || s.dihapus_at) throw new SOError("Sesi stock opname tidak ditemukan.", 404);
    if (s.status !== "batal") throw new SOError("Hanya stock opname yang sudah dibatalkan yang bisa dihapus.", 409);
    await trx.deleteFrom("so_item").where("so_id", "=", id).execute();
    await trx.deleteFrom("so_at_lebih").where("so_id", "=", id).execute();
    await trx.updateTable("so_sesi").set({ dihapus_at: new Date(), dihapus_by: by }).where("id", "=", id).execute();
    return { nomor: s.nomor };
  });
}

export async function batalSesi(id: string, by: string) {
  await db.transaction().execute(async (trx) => {
    await lockBerjalan(trx, id);
    await trx.updateTable("so_sesi").set({ status: "batal", finished_by: by, finished_at: new Date() }).where("id", "=", id).execute();
  });
}
