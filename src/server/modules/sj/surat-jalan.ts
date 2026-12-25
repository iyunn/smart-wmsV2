import "server-only";
import { type Transaction, sql } from "kysely";
import { db } from "@/server/db";
import type { DB } from "@/server/db/types";
import { nextNoSJFrom, noSJPrefix } from "./no-sj";
import { syncFisikFromSJ } from "@/server/modules/fisik/sj-sync";
import { distinctCleanValues } from "@/server/modules/assets/queries";
import { ejaanMaster, petaMaster } from "@/lib/ejaan";

/**
 * Jenis & merk item disamakan ejaannya dengan daftar master (tanpa beda huruf besar/kecil & spasi) sebelum disimpan —
 * kategori di Rekap Alokasi dicari dari jenis, jadi "Gun scanner" harus tersimpan "GUN SCANNER" (Catatan User 24 Des).
 * Jenis/merk baru (tidak ada di DAT, mis. barang non-AT) tetap boleh, hanya dirapikan spasinya.
 */
async function rapikanItems(items: SJItemInput[]): Promise<SJItemInput[]> {
  const [j, m] = await Promise.all([distinctCleanValues("jenis"), distinctCleanValues("merk")]);
  const pj = petaMaster(j), pm = petaMaster(m);
  return items.map((it) => ({ ...it, jenis: ejaanMaster(it.jenis, pj), merk: ejaanMaster(it.merk, pm) }));
}

// Surat Jalan (keluar & masuk/Penerimaan): daftar, detail, buat, ubah, hapus.
// Bedanya dengan V1:
//   - Header + item (+ staging) disimpan dalam SATU transaksi — tidak ada lagi SJ tanpa item
//     bila insert item gagal (V1 mencoba menghapus manual).
//   - Nomor SJ dibuat di dalam transaksi dengan advisory lock per bulan → dua orang yang
//     menyimpan bersamaan tidak mendapat nomor yang sama.
//   - Daftar SJ mengembalikan SEMUA SJ (V1 terpotong 1.000 oleh batas Supabase).

type Trx = Transaction<DB>;

export class SJError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

/** Nomor berikutnya untuk bulan tanggal SJ. Wajib dipanggil di dalam transaksi. */
export async function nextNoSJ(trx: Trx, tanggal: string): Promise<string> {
  const prefix = noSJPrefix(tanggal);
  await sql`select pg_advisory_xact_lock(hashtext(${prefix}))`.execute(trx);
  const last = await trx
    .selectFrom("surat_jalan")
    .select("no_sj")
    .where("no_sj", "like", `${prefix}%`)
    .orderBy("no_sj", "desc")
    .limit(1)
    .executeTakeFirst();
  return nextNoSJFrom(prefix, last?.no_sj);
}

// ── Baca ─────────────────────────────────────────────────────────────────
export async function listSJ() {
  const rows = await db
    .selectFrom("surat_jalan as s")
    .leftJoin("sj_tujuan as t", "t.id", "s.tujuan_id")
    .select([
      "s.id", "s.no_sj", "s.tanggal", "s.pembawa", "s.penerima", "s.status", "s.approved_by", "s.is_archived",
      "s.jenis", "s.created_by", "s.created_at", "s.updated_at",
      sql<{ id: string; kode: string; nama: string } | null>`
        case when t.id is null then null else json_build_object('id', t.id, 'kode', t.kode, 'nama', t.nama) end`.as("tujuan"),
      sql<number>`(select count(*)::int from surat_jalan_items i where i.sj_id = s.id)`.as("items_count"),
      // urutan kemunculan dipertahankan (array_agg berurutan) seperti Set di V1
      sql<string[]>`coalesce((select array_agg(x.v order by x.first) from (
          select i.jenis as v, min(i.urutan) as first from surat_jalan_items i
          where i.sj_id = s.id and coalesce(i.jenis, '') <> '' group by i.jenis) x), '{}')`.as("jenis_list"),
      sql<string[]>`coalesce((select array_agg(x.v order by x.first) from (
          select i.serial_number as v, min(i.urutan) as first from surat_jalan_items i
          where i.sj_id = s.id and coalesce(i.serial_number, '') <> '' group by i.serial_number) x), '{}')`.as("sn_list"),
    ])
    .orderBy("s.tanggal", "desc")
    .orderBy("s.created_at", "desc")
    .orderBy("s.id")
    .execute();
  return rows;
}

export async function getSJDetail(id: string) {
  const sj = await db
    .selectFrom("surat_jalan as s")
    .leftJoin("sj_tujuan as t", "t.id", "s.tujuan_id")
    .selectAll("s")
    .select(
      sql<{ id: string; kode: string; nama: string } | null>`
        case when t.id is null then null else json_build_object('id', t.id, 'kode', t.kode, 'nama', t.nama) end`.as("tujuan"),
    )
    .where("s.id", "=", id)
    .executeTakeFirst();
  if (!sj) return null;
  const items = await db.selectFrom("surat_jalan_items").selectAll().where("sj_id", "=", id).orderBy("urutan").orderBy("id").execute();
  return { ...sj, items };
}

// ── Tulis ────────────────────────────────────────────────────────────────
export interface SJItemInput {
  /** id item lama (mode edit) — item dengan id dipertahankan, bukan dihapus lalu dibuat ulang */
  id?: string;
  jenis?: string; merk?: string; serial_number?: string; qty?: number; satuan?: string;
  is_baru?: boolean; is_aktiva?: boolean; keterangan?: string;
  /** undefined = tidak dikirim (halaman Buat SJ) → kode aset lama TIDAK diubah */
  kode_asset?: string | null;
  /** SJ masuk (10b): kondisi barang saat diterima → Data Fisik. undefined = tidak diubah. */
  kondisi?: "baik" | "rusak" | "service" | null;
}

const KONDISI = new Set(["baik", "rusak", "service"]);
const cleanKondisi = (k: unknown) => (typeof k === "string" && KONDISI.has(k) ? (k as "baik" | "rusak" | "service") : null);

const itemRow = (sjId: string, item: SJItemInput, idx: number) => ({
  sj_id:         sjId,
  urutan:        idx + 1,
  jenis:         item.jenis ?? "",
  merk:          item.merk ?? "",
  serial_number: item.serial_number ?? "",
  qty:           item.qty ?? 1,
  satuan:        item.satuan ?? "Unit",
  is_baru:       !!item.is_baru,
  is_aktiva:     !!item.is_aktiva,
  keterangan:    item.keterangan ?? "",
  kode_asset:    (item.kode_asset ?? "").trim() || null,
  kondisi:       cleanKondisi(item.kondisi),
});

async function asalToko(trx: Trx, tujuanId: string): Promise<string> {
  const t = await trx.selectFrom("sj_tujuan").select(["kode", "nama"]).where("id", "=", tujuanId).executeTakeFirst();
  return t ? `${t.kode} - ${t.nama}` : "";
}

export interface SJHeaderInput {
  tanggal: string; tujuan_id: string; pembawa?: string; penerima?: string; approved_by?: string; status?: string;
}

/** `createdBy` = username akun yang membuat (dari sesi, bukan dari body request) → kolom "Dibuat" di PDF. */
export async function createSJ(h: SJHeaderInput & { jenis?: string }, itemsMasuk: SJItemInput[], createdBy: string) {
  const items = await rapikanItems(itemsMasuk);
  return db.transaction().execute(async (trx) => {
    const no_sj = await nextNoSJ(trx, h.tanggal);
    const jenis = h.jenis === "masuk" ? "masuk" : "keluar";
    const sj = await trx
      .insertInto("surat_jalan")
      .values({
        no_sj,
        tanggal: h.tanggal,
        tujuan_id: h.tujuan_id,
        pembawa: h.pembawa ?? "",
        penerima: h.penerima ?? "",
        approved_by: h.approved_by ?? "",
        status: h.status ?? "draft",
        jenis,
        created_by: createdBy,
      })
      .returningAll()
      .executeTakeFirstOrThrow();

    await trx.insertInto("surat_jalan_items").values(items.map((it, i) => itemRow(sj.id, it, i))).execute();
    // 10b: kode aset di SJ ini → Data Fisik (keluar = mutasi, masuk = kondisi saat diterima).
    await syncFisikFromSJ(trx, items.map((it) => it.kode_asset), createdBy);

    // SJ masuk: item AT ditampung di staging (catatan sebelum DAT terbaru di-upload).
    if (jenis === "masuk") {
      const asal = await asalToko(trx, h.tujuan_id);
      const rows = items
        .filter((it) => !!it.is_aktiva)
        .map((it) => {
          const kode = (it.kode_asset ?? "").trim();
          return {
            kode_asset: kode || null, jenis: it.jenis ?? "", merk: it.merk ?? "", deskripsi: it.keterangan ?? "",
            catatan: "", asal_toko: asal, is_at_lebih: !kode, sj_id: sj.id,
          };
        });
      if (rows.length > 0) await trx.insertInto("staging_area").values(rows).execute();
    }
    return { sj, no_sj };
  });
}

/** Mode archive_only / reschedule_only — hanya satu kolom header. */
export async function patchSJHeader(id: string, set: { is_archived?: boolean; tanggal?: string }) {
  return db
    .updateTable("surat_jalan")
    .set({ ...set, updated_at: new Date() })
    .where("id", "=", id)
    .returningAll()
    .executeTakeFirst();
}

/** Kolom item yang diisi dari form SJ (tanpa kode aset & status mutasi — itu milik Rekap Alokasi). */
const itemFormFields = (item: SJItemInput, idx: number) => {
  const { sj_id: _sj, kode_asset: _k, kondisi, ...rest } = itemRow("", item, idx);
  // kondisi hanya diubah bila dikirim (form SJ Masuk); halaman Buat SJ tidak mengirimnya.
  return item.kondisi !== undefined ? { ...rest, kondisi } : rest;
};

/** Bersihkan tag 'Allocated' untuk kode yang tidak lagi dipakai item SJ mana pun (sama dengan patchAllocation). */
async function clearUnusedAllocatedTags(trx: Trx, kodes: Iterable<string>) {
  for (const kode of new Set(kodes)) {
    if (!kode) continue;
    const stillUsed = await trx.selectFrom("surat_jalan_items").select("id").where("kode_asset", "=", kode)
      .where("is_aktiva", "=", true).limit(1).executeTakeFirst();
    if (stillUsed) continue;
    await trx
      .updateTable("assets_clean")
      .set({ tag: null })
      .where("raw_id", "in", (eb) => eb.selectFrom("assets_raw").select("id").where("kode_asset", "=", kode))
      .where("tag", "=", "Allocated")
      .execute();
  }
}

const normJenis = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

/**
 * Edit penuh: header + item (+ sinkron staging untuk SJ masuk).
 *
 * Item LAMA diperbarui di tempat (dicocokkan lewat `id`), bukan dihapus lalu dibuat ulang — supaya
 * kode aset, status mutasi Oracle/WT, dan waktunya (diisi di Rekap Alokasi) TIDAK hilang saat SJ diedit
 * (bug: edit pembawa saja menghapus semua data alokasi). Klien lama tanpa `id` → dicocokkan menurut
 * urutan bila jenisnya sama. Item yang dibuang dari form dihapus; tag Allocated kodenya dibersihkan.
 * kode_asset hanya diubah bila dikirim (form SJ Masuk); kode berubah → status mutasi Oracle direset.
 */
export async function updateSJFull(id: string, h: SJHeaderInput & { jenis?: string }, itemsMasuk: SJItemInput[], by = "") {
  const items = await rapikanItems(itemsMasuk);
  return db.transaction().execute(async (trx) => {
    const sebelum = await trx.selectFrom("surat_jalan").select(["tanggal", "status", "jenis"]).where("id", "=", id).forUpdate().executeTakeFirst();
    const sj = await trx
      .updateTable("surat_jalan")
      .set({
        tanggal: h.tanggal,
        tujuan_id: h.tujuan_id,
        pembawa: h.pembawa ?? "",
        penerima: h.penerima ?? "",
        approved_by: h.approved_by ?? "",
        status: h.status ?? "draft",
        updated_at: new Date(),
        // `jenis` hanya diubah bila dikirim (halaman Buat SJ tidak mengirimnya).
        ...(h.jenis === "masuk" || h.jenis === "keluar" ? { jenis: h.jenis } : {}),
      })
      .where("id", "=", id)
      .returningAll()
      .executeTakeFirst();
    if (!sj) throw new SJError("Surat jalan tidak ditemukan.", 404);

    const existing = await trx
      .selectFrom("surat_jalan_items")
      .select(["id", "jenis", "kode_asset", "kondisi", "is_aktiva", "wt_nomor"])
      .where("sj_id", "=", id)
      .orderBy("urutan")
      .orderBy("id")
      .forUpdate()
      .execute();
    const byId = new Map(existing.map((e) => [e.id, e]));
    const used = new Set<string>();
    const clientSendsIds = items.some((it) => !!it.id);
    const kodeLepas: string[] = [];
    const kodeJadiAT: string[] = []; // item ber-kode yang baru dicentang AT
    // 10b: kode yang kejadian SJ-nya berubah (kode diganti, kondisi diubah, item baru/dibuang) → Data Fisik.
    // Edit biasa (pembawa, qty, keterangan) TIDAK menimpa status fisik yang diubah manual.
    const kodeSentuh: (string | null | undefined)[] = [];

    for (const [idx, it] of items.entries()) {
      let match = it.id && byId.has(it.id) && !used.has(it.id) ? byId.get(it.id) : undefined;
      if (!match && !clientSendsIds) {
        const cand = existing[idx];
        if (cand && !used.has(cand.id) && normJenis(cand.jenis) === normJenis(it.jenis)) match = cand;
      }
      if (!match) {
        await trx.insertInto("surat_jalan_items").values(itemRow(id, it, idx)).execute();
        kodeSentuh.push(it.kode_asset);
        continue;
      }
      used.add(match.id);
      // 11f: item yang sudah tercatat di SJ Web Tracking — kode aset & status AT-nya terkunci (SJ WT resmi hanya bisa dihapus HO).
      if (match.wt_nomor) {
        const kodeBaru = it.kode_asset === undefined ? (match.kode_asset ?? "").trim() : (it.kode_asset ?? "").trim();
        if (kodeBaru !== (match.kode_asset ?? "").trim() || (it.is_aktiva !== undefined && !it.is_aktiva)) {
          throw new SJError(`Kode aset ${match.kode_asset ?? ""} sudah tercatat di SJ Web Tracking ${match.wt_nomor} — kode & status AT-nya tidak bisa diubah.`, 409);
        }
      }
      const set: Record<string, unknown> = itemFormFields(it, idx);
      if (it.kode_asset !== undefined) {
        const kodeBaru = (it.kode_asset ?? "").trim() || null;
        const kodeLama = (match.kode_asset ?? "").trim() || null;
        if (kodeBaru !== kodeLama) {
          set.kode_asset = kodeBaru;
          set.mutasi_oracle_status = false;
          set.mutasi_oracle_at = null;
          if (kodeLama) kodeLepas.push(kodeLama);
          kodeSentuh.push(kodeBaru, kodeLama);
        }
      }
      if (it.kondisi !== undefined && cleanKondisi(it.kondisi) !== (match.kondisi ?? null)) kodeSentuh.push(match.kode_asset);
      // Centang AT berubah pada item ber-kode → kode itu mulai / berhenti dihitung (barang non-AT: kode diabaikan).
      const kodeItem = (match.kode_asset ?? "").trim();
      if (kodeItem && it.is_aktiva !== undefined && !!it.is_aktiva !== !!match.is_aktiva) {
        kodeSentuh.push(kodeItem);
        if (!it.is_aktiva) kodeLepas.push(kodeItem); else kodeJadiAT.push(kodeItem);
      }
      await trx.updateTable("surat_jalan_items").set(set).where("id", "=", match.id).execute();
    }

    const dibuang = existing.filter((e) => !used.has(e.id));
    const dibuangWT = dibuang.find((e) => e.wt_nomor);
    if (dibuangWT) {
      throw new SJError(`Item ${dibuangWT.kode_asset ?? ""} sudah tercatat di SJ Web Tracking ${dibuangWT.wt_nomor} — tidak bisa dihapus dari SJ.`, 409);
    }
    if (dibuang.length > 0) {
      await trx.deleteFrom("surat_jalan_items").where("id", "in", dibuang.map((e) => e.id)).execute();
      for (const e of dibuang) if (e.kode_asset?.trim()) { kodeLepas.push(e.kode_asset.trim()); kodeSentuh.push(e.kode_asset); }
    }
    await clearUnusedAllocatedTags(trx, kodeLepas);
    // Item ber-kode yang baru dicentang AT → tag Allocated bila transaksi SJ ber-AT terakhirnya keluar (aturan upload DAT).
    if (kodeJadiAT.length) {
      await sql`
        update assets_clean c set tag = 'Allocated'
        from assets_raw r
        where r.id = c.raw_id and r.kode_asset = any(${kodeJadiAT}::text[])
          and (select s.jenis from surat_jalan_items i join surat_jalan s on s.id = i.sj_id
               where btrim(i.kode_asset) = r.kode_asset and i.is_aktiva
               order by s.tanggal desc, s.created_at desc limit 1) is distinct from 'masuk'`.execute(trx);
    }
    // Tanggal / status / jenis SJ berubah → urutan "transaksi terakhir" bisa berubah untuk SEMUA kodenya.
    if (sebelum && (sebelum.tanggal !== sj.tanggal || sebelum.status !== sj.status || sebelum.jenis !== sj.jenis)) {
      const semua = await trx.selectFrom("surat_jalan_items").select("kode_asset").where("sj_id", "=", id).execute();
      kodeSentuh.push(...semua.map((k) => k.kode_asset));
    }
    await syncFisikFromSJ(trx, kodeSentuh, by);

    if (sj.jenis === "masuk") {
      // Pertahankan catatan staging lama per kode_asset.
      const old = await trx.selectFrom("staging_area").select(["kode_asset", "catatan"]).where("sj_id", "=", id).execute();
      const catatanLama = new Map<string, string>();
      for (const r of old) if (r.kode_asset && r.catatan && r.catatan.trim()) catatanLama.set(r.kode_asset, r.catatan);
      await trx.deleteFrom("staging_area").where("sj_id", "=", id).execute();

      const kodeItems = items.map((it) => (it.kode_asset ?? "").trim()).filter(Boolean);
      const sudahDiCGA = new Set<string>();
      if (kodeItems.length > 0) {
        const existing = await trx.selectFrom("assets_raw").select(["kode_asset", "toko"]).where("kode_asset", "in", kodeItems).execute();
        for (const r of existing) if (r.kode_asset && /CGA\d/i.test(r.toko ?? "")) sudahDiCGA.add(r.kode_asset);
      }
      const asal = await asalToko(trx, h.tujuan_id);
      const rows = items
        .filter((it) => {
          if (!it.is_aktiva) return false;
          const kode = (it.kode_asset ?? "").trim();
          return !kode || !sudahDiCGA.has(kode);
        })
        .map((it) => {
          const kode = (it.kode_asset ?? "").trim();
          return {
            kode_asset: kode || null, jenis: it.jenis ?? "", merk: it.merk ?? "", deskripsi: it.keterangan ?? "",
            catatan: kode ? (catatanLama.get(kode) ?? "") : "", asal_toko: asal, is_at_lebih: !kode, sj_id: id,
          };
        });
      if (rows.length > 0) await trx.insertInto("staging_area").values(rows).execute();
    }
    return sj;
  });
}

/** Hapus SJ (item ikut CASCADE) + item staging terkait + tag Allocated kode yang tidak dipakai lagi. */
export async function deleteSJ(id: string, by = "") {
  await db.transaction().execute(async (trx) => {
    const kodes = await trx.selectFrom("surat_jalan_items").select(["kode_asset", "wt_nomor"]).where("sj_id", "=", id).execute();
    // 11f: SJ yang item-nya sudah tercatat di SJ Web Tracking tidak bisa dihapus (catatan SJ WT permanen).
    const adaWT = kodes.find((k) => k.wt_nomor);
    if (adaWT) throw new SJError(`SJ ini memuat item yang sudah tercatat di SJ Web Tracking ${adaWT.wt_nomor} — tidak bisa dihapus.`, 409);
    await trx.deleteFrom("staging_area").where("sj_id", "=", id).execute();
    await trx.deleteFrom("surat_jalan").where("id", "=", id).execute();
    await clearUnusedAllocatedTags(trx, kodes.map((k) => (k.kode_asset ?? "").trim()));
    await syncFisikFromSJ(trx, kodes.map((k) => k.kode_asset), by); // 10b
  });
}
