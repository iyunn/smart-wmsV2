import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { kunciEjaan } from "@/lib/ejaan";
import { syncFisikFromSJ } from "@/server/modules/fisik/sj-sync";

// Rekap Alokasi: 1 baris per item SJ + status mutasi, dan update alokasi per item.
// Logika penguncian (K1/K2, barang masuk terbalik) identik dengan V1.

export async function listReportItems() {
  const [items, rawCodes, kategori] = await Promise.all([
    db
      .selectFrom("surat_jalan_items as i")
      .innerJoin("surat_jalan as s", "s.id", "i.sj_id")
      .leftJoin("sj_tujuan as t", "t.id", "s.tujuan_id")
      .select([
        "i.id", "i.urutan", "i.jenis", "i.merk", "i.serial_number", "i.qty", "i.satuan", "i.is_baru", "i.is_aktiva",
        "i.keterangan", "i.mutasi_oracle_status", "i.kode_asset", "i.mutasi_wt_status", "i.wt_nomor",
        "s.id as sj_id", "s.no_sj", "s.tanggal", "s.pembawa", "s.penerima", "s.status", "s.approved_by",
        "s.jenis as sj_jenis", "s.created_at as sj_created_at",
        "t.id as tujuan_id", "t.kode as tujuan_kode", "t.nama as tujuan_nama",
      ])
      .execute(),
    // kode aset di DAT + jenis & kategori-nya: kategori item ber-kode diambil langsung dari kode itu (pasti benar).
    sql<{ kode_asset: string; jenis: string | null; kategori: string | null }>`
      select r.kode_asset, btrim(c.jenis) as jenis, btrim(r.kategori_oracle) as kategori
      from assets_raw r left join assets_clean c on c.raw_id = r.id
      where coalesce(r.kode_asset, '') <> ''`.execute(db),
    // jenis → kategori_oracle. V1 memakai kategori yang KEBETULAN ditemui pertama (urutan fisik);
    // V2 memakai kategori yang paling sering untuk jenis itu (deterministik).
    // Kunci jenis tanpa beda huruf besar/kecil & spasi ganda (Catatan User 24 Des).
    sql<{ jenis: string; kategori: string }>`
      select distinct on (jenis) jenis, kategori from (
        select upper(regexp_replace(btrim(c.jenis), '\\s+', ' ', 'g')) as jenis, btrim(r.kategori_oracle) as kategori, count(*) as n
        from assets_clean c join assets_raw r on r.id = c.raw_id
        where coalesce(btrim(c.jenis), '') <> '' and coalesce(btrim(r.kategori_oracle), '') <> ''
        group by 1, 2
      ) x order by jenis, n desc, kategori`.execute(db),
  ]);

  const datByKode = new Map(rawCodes.rows.map((r) => [r.kode_asset, r]));
  // Guard: DAT belum pernah di-upload → jangan anggap semua kode sudah mutasi.
  const activeKodeSet = datByKode.size > 0 ? new Set(datByKode.keys()) : null;
  const kategoriByJenis = new Map(kategori.rows.map((r) => [r.jenis, r.kategori]));
  /**
   * Kategori item: (1) barang AT ber-kode yang masih ada di DAT → kategori kode itu; (2) selain itu dari jenis
   * (kategori terbanyak untuk jenis itu di DAT); (3) tidak ketemu → "" (chip "Tanpa kategori" di Rekap Alokasi).
   */
  const kategoriItem = (it: { jenis: string | null; kode_asset: string | null; is_aktiva: boolean | null }) => {
    const dat = it.is_aktiva ? datByKode.get((it.kode_asset ?? "").trim()) : undefined;
    const dariJenis = kategoriByJenis.get(kunciEjaan(it.jenis)) ?? "";
    if (dat?.kategori) {
      return { kategori: dat.kategori, kategori_sumber: "kode" as const, jenis_dat: dat.jenis ?? "",
        jenis_beda: !!dat.jenis && kunciEjaan(dat.jenis) !== kunciEjaan(it.jenis) };
    }
    return { kategori: dariJenis, kategori_sumber: dariJenis ? ("jenis" as const) : ("" as const), jenis_dat: dat?.jenis ?? "",
      jenis_beda: !!dat?.jenis && kunciEjaan(dat.jenis) !== kunciEjaan(it.jenis) };
  };

  const isMutated = (kode: string | null, mutasi: boolean, jenisSJ: string): boolean => {
    const k = (kode ?? "").trim();
    if (jenisSJ === "masuk") return k ? activeKodeSet !== null && activeKodeSet.has(k) : !!mutasi;
    return k ? activeKodeSet !== null && !activeKodeSet.has(k) : !!mutasi;
  };

  const flat = items.map((it) => {
    const jenisSJ = it.sj_jenis === "masuk" ? "masuk" : "keluar";
    return {
      item_id:       it.id,
      urutan:        it.urutan,
      jenis:         it.jenis ?? "",
      merk:          it.merk ?? "",
      serial_number: it.serial_number ?? "",
      qty:           it.qty ?? 1,
      satuan:        it.satuan ?? "Unit",
      is_baru:       !!it.is_baru,
      is_aktiva:     !!it.is_aktiva,
      keterangan:    it.keterangan ?? "",
      mutasi_oracle: !!it.mutasi_oracle_status,
      kode_asset:    it.kode_asset ?? "",
      ...kategoriItem(it),
      is_mutated:    isMutated(it.kode_asset, !!it.mutasi_oracle_status, jenisSJ),
      mutasi_wt:     !!it.mutasi_wt_status,
      wt_nomor:      it.wt_nomor ?? null,
      sj_id:         it.sj_id,
      no_sj:         it.no_sj ?? "",
      tanggal:       it.tanggal ?? "",
      pembawa:       it.pembawa ?? "",
      penerima:      it.penerima ?? "",
      status:        it.status ?? "",
      approved_by:   it.approved_by ?? "",
      jenis_sj:      jenisSJ,
      tujuan_id:     it.tujuan_id ?? null,
      tujuan_kode:   it.tujuan_kode ?? "",
      tujuan_nama:   it.tujuan_nama ?? "",
      _created:      it.sj_created_at?.getTime() ?? 0,
    };
  });

  // tanggal desc, urutan asc (seperti V1); pengikat tambahan agar urutan stabil antar-SJ.
  flat.sort((a, b) =>
    b.tanggal.localeCompare(a.tanggal) || b._created - a._created || a.no_sj.localeCompare(b.no_sj) || a.urutan - b.urutan,
  );
  return flat.map(({ _created, ...rest }) => rest);
}

export class ReportError extends Error {
  constructor(message: string, readonly status: number, readonly extra: Record<string, unknown> = {}) {
    super(message);
  }
}

export interface AllocationPatch {
  item_id: string;
  kode_asset?: string;
  mutasi_oracle_status?: boolean;
  mutasi_wt_status?: boolean;
  /** Sudah dikonfirmasi user: tetap pasang kode walau Data Fisik-nya Hilang / Rusak / Service / Dipinjam. */
  konfirmasi?: boolean;
}

const FISIK_PERINGATAN: Record<string, string> = { hilang: "Hilang", rusak: "Rusak", service: "Service", dipinjam: "Dipinjam" };

/** Update alokasi 1 item + tag 'Allocated' di assets_clean (dalam satu transaksi). */
export async function patchAllocation(p: AllocationPatch, by = ""): Promise<{ success: true; tagged: boolean }> {
  const newKode = (p.kode_asset ?? "").trim();

  return db.transaction().execute(async (trx) => {
    const old = await trx
      .selectFrom("surat_jalan_items as i")
      .innerJoin("surat_jalan as s", "s.id", "i.sj_id")
      .select(["i.kode_asset", "i.is_aktiva", "s.jenis", "i.wt_nomor"])
      .where("i.id", "=", p.item_id)
      .forUpdate("i")
      .executeTakeFirst();
    if (!old) throw new ReportError("Item tidak ditemukan.", 404);

    const oldKode = (old.kode_asset ?? "").trim();
    // 11f: item yang sudah tercatat di SJ Web Tracking terkunci untuk Mutasi WT & kode aset — SJ WT resmi hanya bisa
    // dihapus Head Office, jadi catatannya di SmartWMS tidak boleh dilepas / diganti dari sini.
    if (old.wt_nomor) {
      if (p.mutasi_wt_status === false) {
        throw new ReportError(`Item ini tercatat di SJ Web Tracking ${old.wt_nomor} — Mutasi WT tidak bisa dilepas.`, 409, { wt_nomor: old.wt_nomor });
      }
      if (p.kode_asset !== undefined && newKode !== oldKode) {
        throw new ReportError(`Kode aset tidak bisa diganti: item ini tercatat di SJ Web Tracking ${old.wt_nomor}.`, 409, { wt_nomor: old.wt_nomor });
      }
    }
    const isJenisMasuk = old.jenis === "masuk";
    // Barang non-AT tidak memakai kode aset; mengosongkan kode lama tetap boleh (membersihkan data lama).
    if (!old.is_aktiva && newKode) throw new ReportError("Barang non-AT tidak memakai kode aset.", 400);

    // Lock guard: evaluasi state LAMA. Reset (kode kosong + mutasi false) selalu boleh.
    const isReset = !newKode && !p.mutasi_oracle_status;
    if (oldKode && !isReset) {
      const [exists, any] = await Promise.all([
        trx.selectFrom("assets_raw").select("id").where("kode_asset", "=", oldKode).executeTakeFirst(),
        trx.selectFrom("assets_raw").select("id").limit(1).executeTakeFirst(),
      ]);
      const hasDAT = !!any;
      const lockedByDAT = isJenisMasuk ? hasDAT && !!exists : hasDAT && !exists;
      if (lockedByDAT) {
        throw new ReportError(
          isJenisMasuk
            ? "Item sudah dimutasi masuk (kode sudah ada di DAT) dan terkunci permanen."
            : "Item sudah dimutasi (kode hilang dari DAT) dan terkunci permanen.",
          409,
          { locked: true },
        );
      }
    }

    // Kode ganda (bedah 18 Des): dulu hanya dicek di browser → dua tab / dua user bisa memasang kode yang sama.
    // Aturan sama dengan Rekap Alokasi & Meja Mutasi: kode yang dipakai item lain yang BELUM dianggap mutasi
    // (keluar: kode masih di DAT; masuk: kode belum di DAT) tidak boleh dipakai lagi. Dikunci per kode → aman dari balapan.
    if (newKode && newKode !== oldKode) {
      await sql`select pg_advisory_xact_lock(hashtext(${"smartwms:kode-sj:" + newKode}))`.execute(trx);
      const lain = await trx.selectFrom("surat_jalan_items as i").innerJoin("surat_jalan as s", "s.id", "i.sj_id")
        .select(["s.no_sj", "s.jenis"]).where("i.kode_asset", "=", newKode).where("i.id", "<>", p.item_id)
        .where("i.is_aktiva", "=", true).execute();
      if (lain.length) {
        const [diDat, adaDat] = await Promise.all([
          trx.selectFrom("assets_raw").select("id").where("kode_asset", "=", newKode).executeTakeFirst(),
          trx.selectFrom("assets_raw").select("id").limit(1).executeTakeFirst(),
        ]);
        const aktif = lain.find((o) => {
          const mutasi = o.jenis === "masuk" ? !!adaDat && !!diDat : !!adaDat && !diDat;
          return !mutasi;
        });
        if (aktif) throw new ReportError(`Kode ${newKode} sudah dipakai di ${aktif.no_sj}.`, 409, { dipakai: aktif.no_sj });
      }
    }

    // Peringatan (bedah SO × Rekap Alokasi 18 Des): kode baru di SJ KELUAR yang Data Fisik-nya tidak tersedia.
    if (newKode && newKode !== oldKode && !isJenisMasuk && !p.konfirmasi) {
      const f = await trx.selectFrom("asset_fisik").select(["status", "peminjam", "sumber"]).where("kode_asset", "=", newKode).executeTakeFirst();
      if (f && FISIK_PERINGATAN[f.status]) {
        throw new ReportError(
          `Data Fisik ${newKode}: ${FISIK_PERINGATAN[f.status]}${f.status === "dipinjam" && f.peminjam ? ` (${f.peminjam})` : ""}` +
            `${f.sumber === "so" ? " — hasil Stock Opname" : ""}. Tetap pasang kode ini ke SJ keluar?`,
          409,
          { butuh_konfirmasi: true, fisik: f.status },
        );
      }
    }

    const set: Record<string, unknown> = {};
    if (p.kode_asset !== undefined || p.mutasi_oracle_status !== undefined) {
      set.kode_asset = newKode || null;
      set.mutasi_oracle_status = !!p.mutasi_oracle_status;
      set.mutasi_oracle_at = p.mutasi_oracle_status ? new Date() : null;
      if (p.mutasi_oracle_status) { set.oracle_dilepas_at = null; set.oracle_dilepas_ket = null; }   // 12d
    }
    if (p.mutasi_wt_status !== undefined) {
      set.mutasi_wt_status = !!p.mutasi_wt_status;
      set.mutasi_wt_at = p.mutasi_wt_status ? new Date() : null;
      // (11f: item ber-nomor SJ WT sudah ditolak di atas, jadi melepas centang di sini hanya untuk item tanpa nomor.)
    }
    if (Object.keys(set).length > 0) {
      await trx.updateTable("surat_jalan_items").set(set).where("id", "=", p.item_id).execute();
    }

    // Tag baru: kode cocok di DAT → assets_clean pasangannya ditandai 'Allocated'.
    let tagged = false;
    if (newKode) {
      const raw = await trx.selectFrom("assets_raw").select("id").where("kode_asset", "=", newKode).executeTakeFirst();
      if (raw) {
        await trx.updateTable("assets_clean").set({ tag: "Allocated" }).where("raw_id", "=", raw.id).execute();
        tagged = true;
      }
    }

    // Tag lama dibersihkan bila kode lama tidak dipakai item SJ lain.
    if (oldKode && oldKode !== newKode) {
      const stillUsed = await trx.selectFrom("surat_jalan_items").select("id").where("kode_asset", "=", oldKode)
        .where("is_aktiva", "=", true).limit(1).executeTakeFirst();
      if (!stillUsed) {
        await trx
          .updateTable("assets_clean")
          .set({ tag: null })
          .where("raw_id", "in", (eb) => eb.selectFrom("assets_raw").select("id").where("kode_asset", "=", oldKode))
          .execute();
      }
    }
    // 10b: kode baru (keluar → mutasi / masuk → kondisi) & kode lama yang dilepas → Data Fisik.
    // Hanya bila kodenya BERGANTI — centang Oracle/WT saja tidak menimpa status fisik yang diubah manual.
    if (p.kode_asset !== undefined && newKode !== oldKode) await syncFisikFromSJ(trx, [newKode, oldKode], by);
    return { success: true as const, tagged };
  });
}
