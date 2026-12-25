import "server-only";
import { type Transaction, sql } from "kysely";
import { db } from "@/server/db";
import type { DB } from "@/server/db/types";
import { validasiOracleSetelahDAT } from "@/server/modules/mutasi/validasi-oracle";
import { kelompokkan } from "@/lib/aturanKlasifikasi";
import { classifyAsset } from "@/lib/classifier";
import { type DATPreview, type DATStats, datWarnings } from "@/lib/datUpload";
import { invalidateClassificationCaches, loadRulesForClassifier } from "@/server/modules/classification/rules";
import { syncStagingToNotes } from "@/server/modules/sj/staging";

// ══════════════════════════════════════════════════════════════════════════
// Upload DAT (full replace) — ROADMAP 9r, ARCHITECTURE D-42 (temuan scan #2).
//
//   1. start    → buat sesi dat_uploads ('berjalan'). Hanya SATU sesi aktif; sesi tanpa
//                 aktivitas > 30 menit dianggap ditinggal dan dibatalkan otomatis.
//   2. batch ×N → baris + hasil klasifikasi masuk dat_upload_rows. DAT lama TIDAK disentuh.
//                 Batch yang dikirim ulang (retry) menimpa batch yang sama.
//   3. preview  → ringkasan perubahan (baris, kode keluar/masuk, catatan & tag yang terdampak,
//                 per cost center) + peringatan bila mencurigakan.
//   4. commit   → SATU transaksi: kosongkan assets_raw (assets_clean CASCADE), salin dari
//                 tabel sementara, pulihkan tag Allocated, hapus catatan usang. Gagal = tidak
//                 ada yang berubah. Lalu sinkron staging → catatan (best-effort, seperti V1).
//   cancel     → sesi 'batal', baris sementara dihapus. DAT lama utuh.
// ══════════════════════════════════════════════════════════════════════════

export class DATUploadError extends Error {
  constructor(message: string, readonly status = 400, readonly extra?: Record<string, unknown>) {
    super(message);
  }
}

export interface DATRow {
  kode_asset: string; deskripsi: string; toko: string; kategori_oracle: string; status: string;
  kuantitas?: number; biaya_perolehan?: number; jumlah_tercatat?: number;
  invoice_number?: string | null; tanggal_dokumen?: string | null; sub_coce?: string | number | null;
}

const STALE_MINUTES = 30;
type Trx = Transaction<DB>;

const fmtWib = (d: Date) =>
  new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", hour12: false }).format(d).replace(":", ".");

async function cancelInTrx(trx: Trx, id: string, by: string, alasan: string) {
  await trx.deleteFrom("dat_upload_rows").where("upload_id", "=", id).execute();
  await trx.updateTable("dat_uploads")
    .set({ status: "batal", finished_at: new Date(), finished_by: by, ringkasan: JSON.stringify({ alasan }) })
    .where("id", "=", id).where("status", "=", "berjalan").execute();
}

/** Sesi aktif harus ada, berstatus 'berjalan', dan dikunci untuk transaksi ini. */
async function lockActive(trx: Trx, id: string) {
  const up = await trx.selectFrom("dat_uploads").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
  if (!up) throw new DATUploadError("Sesi upload tidak ditemukan.", 404);
  if (up.status !== "berjalan") {
    throw new DATUploadError(
      up.status === "selesai" ? "Upload ini sudah selesai." : "Upload ini sudah dibatalkan (mungkin diambil alih user lain atau terlalu lama ditinggal).",
      409);
  }
  return up;
}

// ── 1. start ────────────────────────────────────────────────────────────────
export async function startDATUpload(input: { file_name: string; total_rows: number; force?: boolean }, by: string) {
  return db.transaction().execute(async (trx) => {
    // Satu upload pada satu waktu untuk seluruh aplikasi.
    await sql`select pg_advisory_xact_lock(hashtext('smartwms:dat-upload'))`.execute(trx);
    const active = await trx.selectFrom("dat_uploads").selectAll().where("status", "=", "berjalan").forUpdate().executeTakeFirst();
    if (active) {
      const idleMin = (Date.now() - new Date(active.updated_at).getTime()) / 60000;
      if (idleMin > STALE_MINUTES) {
        await cancelInTrx(trx, active.id, by, `ditinggal > ${STALE_MINUTES} menit`);
      } else if (input.force) {
        await cancelInTrx(trx, active.id, by, `diambil alih oleh ${by}`);
      } else {
        throw new DATUploadError(
          `Upload DAT lain sedang berjalan oleh ${active.created_by || "user lain"} sejak ${fmtWib(new Date(active.created_at))} WIB (${active.file_name || "tanpa nama"}).`,
          409, { conflict: { by: active.created_by, since: new Date(active.created_at).toISOString(), file_name: active.file_name } });
      }
    }
    const row = await trx.insertInto("dat_uploads")
      .values({ file_name: input.file_name.slice(0, 255), total_rows: input.total_rows, created_by: by })
      .returning("id").executeTakeFirstOrThrow();
    return { upload_id: row.id };
  });
}

// ── 2. batch ────────────────────────────────────────────────────────────────
export async function addDATBatch(uploadId: string, batchIndex: number, data: DATRow[]) {
  const rules = await loadRulesForClassifier();
  const rows = data.map((item) => {
    const subCoce = (item.sub_coce ?? "0").toString().trim() || "0";
    const r = classifyAsset(item.deskripsi ?? "", rules);
    return {
      upload_id: uploadId,
      batch_index: batchIndex,
      kode_asset: (item.kode_asset ?? "").trim(),
      deskripsi: item.deskripsi,
      toko: item.toko,
      kategori_oracle: item.kategori_oracle,
      status: item.status,
      kuantitas: item.kuantitas ?? 1,
      biaya_perolehan: item.biaya_perolehan ?? 0,
      jumlah_tercatat: item.jumlah_tercatat ?? 0,
      invoice_number: item.invoice_number ?? null,
      tanggal_dokumen: item.tanggal_dokumen ?? null,
      sub_coce: subCoce,
      is_prodsus: !/^0*$/.test(subCoce),
      original_description: r.original_description,
      normalized_description: r.normalized_description,
      jenis: r.jenis,
      merk: r.merk,
      kategori: r.kategori,
      confidence: r.confidence,
    };
  });
  const kosong = rows.filter((r) => !r.kode_asset).length;
  if (kosong > 0) throw new DATUploadError(`${kosong} baris tanpa kode aset di batch ${batchIndex + 1}.`);
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.kode_asset)) throw new DATUploadError(`Kode aset ${r.kode_asset} muncul lebih dari sekali di file DAT.`);
    seen.add(r.kode_asset);
  }

  return db.transaction().execute(async (trx) => {
    await lockActive(trx, uploadId);
    // Kirim ulang batch yang sama (retry setelah timeout) → timpa, jangan dobel.
    await trx.deleteFrom("dat_upload_rows").where("upload_id", "=", uploadId).where("batch_index", "=", batchIndex).execute();
    try {
      await trx.insertInto("dat_upload_rows").values(rows).execute();
    } catch (err) {
      if ((err as { code?: string }).code === "23505") {
        const m = /\(upload_id, kode_asset\)=\([^,]+, (.+)\)/.exec((err as { detail?: string }).detail ?? "");
        throw new DATUploadError(`Kode aset ${m?.[1] ?? ""} muncul lebih dari sekali di file DAT.`.replace("  ", " "));
      }
      throw err;
    }
    await trx.updateTable("dat_uploads").set({ updated_at: new Date() }).where("id", "=", uploadId).execute();
    return { success: true as const, inserted: rows.length };
  });
}

// ── 3. preview ──────────────────────────────────────────────────────────────
async function computeStats(trx: Trx | typeof db, uploadId: string): Promise<DATStats> {
  const r = await sql<{
    lama: number; baru: number; keluar: number; masuk: number; catatan_terhapus: number; catatan_total: number; allocated_lepas: number;
  }>`
    select
      (select count(*) from assets_raw)::int as lama,
      (select count(*) from dat_upload_rows where upload_id = ${uploadId})::int as baru,
      (select count(*) from assets_raw r where not exists
        (select 1 from dat_upload_rows s where s.upload_id = ${uploadId} and s.kode_asset = r.kode_asset))::int as keluar,
      (select count(*) from dat_upload_rows s where s.upload_id = ${uploadId} and not exists
        (select 1 from assets_raw r where r.kode_asset = s.kode_asset))::int as masuk,
      (select count(*) from asset_notes n where not exists
        (select 1 from dat_upload_rows s where s.upload_id = ${uploadId} and s.kode_asset = n.kode_asset))::int as catatan_terhapus,
      (select count(*) from asset_notes)::int as catatan_total,
      (select count(*) from assets_clean c join assets_raw r on r.id = c.raw_id
        where c.tag = 'Allocated' and not exists
          (select 1 from dat_upload_rows s where s.upload_id = ${uploadId} and s.kode_asset = r.kode_asset))::int as allocated_lepas
  `.execute(trx);
  const contoh = await sql<{ kode_asset: string }>`
    select r.kode_asset from assets_raw r
    where not exists (select 1 from dat_upload_rows s where s.upload_id = ${uploadId} and s.kode_asset = r.kode_asset)
    order by r.kode_asset limit 20`.execute(trx);
  const toko = await sql<{ toko: string; lama: number; baru: number }>`
    select coalesce(o.toko, n.toko) as toko, coalesce(o.n, 0)::int as lama, coalesce(n.n, 0)::int as baru
    from (select coalesce(nullif(trim(toko), ''), '(kosong)') as toko, count(*) as n from assets_raw group by 1) o
    full join (select coalesce(nullif(trim(toko), ''), '(kosong)') as toko, count(*) as n
               from dat_upload_rows where upload_id = ${uploadId} group by 1) n on n.toko = o.toko
    where coalesce(o.n, 0) <> coalesce(n.n, 0)
    order by 1`.execute(trx);
  return { ...r.rows[0], contoh_keluar: contoh.rows.map((x) => x.kode_asset), per_toko: toko.rows };
}

async function assertComplete(trx: Trx, up: { id: string; total_rows: number }) {
  const got = await trx.selectFrom("dat_upload_rows").select(sql<number>`count(*)::int`.as("n"))
    .where("upload_id", "=", up.id).executeTakeFirstOrThrow();
  if (got.n !== up.total_rows) {
    throw new DATUploadError(`Data belum lengkap: server baru menerima ${got.n} dari ${up.total_rows} baris. Ulangi upload.`, 409);
  }
}

export async function previewDATUpload(uploadId: string): Promise<DATPreview> {
  return db.transaction().execute(async (trx) => {
    const up = await lockActive(trx, uploadId);
    await assertComplete(trx, up);
    const stats = await computeStats(trx, uploadId);
    await trx.updateTable("dat_uploads").set({ updated_at: new Date() }).where("id", "=", uploadId).execute();
    return { upload_id: uploadId, file_name: up.file_name, ...stats, peringatan: datWarnings(stats) };
  });
}

// ── 4. commit ───────────────────────────────────────────────────────────────
export async function commitDATUpload(uploadId: string, by: string, confirm: boolean) {
  const result = await db.transaction().execute(async (trx) => {
    await sql`select pg_advisory_xact_lock(hashtext('smartwms:dat-upload'))`.execute(trx);
    const up = await lockActive(trx, uploadId);
    await assertComplete(trx, up);
    // Hitung ulang di dalam transaksi: data bisa berubah sejak preview (mis. catatan baru).
    const stats = await computeStats(trx, uploadId);
    const peringatan = datWarnings(stats);
    if (peringatan.length > 0 && !confirm) {
      throw new DATUploadError("Ada peringatan yang belum dikonfirmasi.", 409, { peringatan });
    }

    // 13c: alarm — aset yang deskripsinya SAMA dengan DAT sebelumnya tetapi jenis/merk-nya berubah → penyebabnya aturan
    // klasifikasi (bukan isi DAT). Dicatat di ringkasan supaya perubahan aturan yang tidak disengaja ketahuan.
    const geser = await sql<{ kode_asset: string; deskripsi: string; j_lama: string; j_baru: string; m_lama: string; m_baru: string }>`
      select r.kode_asset, coalesce(s.deskripsi, '') as deskripsi,
             coalesce(c.jenis, 'Unknown') as j_lama, coalesce(s.jenis, 'Unknown') as j_baru,
             coalesce(c.merk, 'Unknown') as m_lama, coalesce(s.merk, 'Unknown') as m_baru
      from assets_raw r join assets_clean c on c.raw_id = r.id
      join dat_upload_rows s on s.upload_id = ${uploadId} and s.kode_asset = r.kode_asset
      where coalesce(s.deskripsi, '') = coalesce(r.deskripsi, '')
        and (coalesce(s.jenis, 'Unknown') <> coalesce(c.jenis, 'Unknown') or coalesce(s.merk, 'Unknown') <> coalesce(c.merk, 'Unknown'))`.execute(trx);
    const barisGeser = geser.rows.flatMap((g) => [
      ...(g.j_lama !== g.j_baru ? [{ kode_asset: g.kode_asset, deskripsi: g.deskripsi, kolom: "jenis" as const, dari: g.j_lama, ke: g.j_baru }] : []),
      ...(g.m_lama !== g.m_baru ? [{ kode_asset: g.kode_asset, deskripsi: g.deskripsi, kolom: "merk" as const, dari: g.m_lama, ke: g.m_baru }] : []),
    ]);
    const klasifikasi = { jumlah: geser.rows.length, perubahan: kelompokkan(barisGeser, 3).slice(0, 30) };

    await trx.deleteFrom("assets_raw").execute(); // assets_clean ikut (CASCADE)
    await sql`
      insert into assets_raw (kode_asset, deskripsi, toko, kategori_oracle, status, kuantitas, biaya_perolehan,
        jumlah_tercatat, invoice_number, tanggal_dokumen, sub_coce, is_prodsus, uploaded_at)
      select kode_asset, deskripsi, toko, kategori_oracle, status, kuantitas, biaya_perolehan,
        jumlah_tercatat, invoice_number, tanggal_dokumen, sub_coce, is_prodsus, (now() at time zone 'utc')
      from dat_upload_rows where upload_id = ${uploadId}`.execute(trx);
    await sql`
      insert into assets_clean (raw_id, original_description, normalized_description, jenis, merk, kategori, confidence, status)
      select r.id, s.original_description, s.normalized_description, s.jenis, s.merk, s.kategori, s.confidence, s.status
      from dat_upload_rows s join assets_raw r on r.kode_asset = s.kode_asset
      where s.upload_id = ${uploadId}`.execute(trx);

    // Tag 'Allocated' untuk kode aset yang transaksi SJ TERAKHIR-nya 'keluar'
    // (tanggal terbaru, pengikat created_at) — sama dengan aturan V1.
    await sql`
      update assets_clean c set tag = 'Allocated'
      from assets_raw r
      where r.id = c.raw_id
        and r.kode_asset in (
          select kode_asset from (
            select distinct on (i.kode_asset) i.kode_asset, s.jenis
            from surat_jalan_items i join surat_jalan s on s.id = i.sj_id
            where i.kode_asset is not null and i.kode_asset <> '' and i.is_aktiva
            order by i.kode_asset, s.tanggal desc, s.created_at desc
          ) latest
          where coalesce(latest.jenis, 'keluar') = 'keluar'
        )`.execute(trx);

    // Catatan aset yang kode-nya tidak ada lagi di DAT baru → siklus selesai, hapus.
    await sql`delete from asset_notes n where not exists (select 1 from assets_raw r where r.kode_asset = n.kode_asset)`.execute(trx);

    // 12d: validasi Mutasi Oracle oleh DAT baru (masih di CGA → centang dilepas otomatis)
    const selesai = new Date();
    const sebelumnya = await trx.selectFrom("dat_uploads").select("finished_at").where("status", "=", "selesai")
      .orderBy("finished_at", "desc").limit(1).executeTakeFirst();
    const oracle = await validasiOracleSetelahDAT(trx, {
      mulaiUpload: new Date(up.created_at as unknown as string), selesai, oleh: by,
      datSebelumnya: sebelumnya?.finished_at ? new Date(sebelumnya.finished_at as unknown as string) : null,
    });

    const ringkasan = { ...stats, peringatan, dikonfirmasi: peringatan.length > 0, klasifikasi,
      oracle: { ...oracle, dilepas: oracle.dilepas.slice(0, 200), dilepas_total: oracle.dilepas.length } };
    await trx.updateTable("dat_uploads")
      .set({ status: "selesai", finished_at: selesai, finished_by: by, updated_at: selesai, ringkasan: JSON.stringify(ringkasan) })
      .where("id", "=", uploadId).execute();
    await trx.deleteFrom("dat_upload_rows").where("upload_id", "=", uploadId).execute();
    return ringkasan;
  });

  invalidateClassificationCaches();
  // Best-effort, terpisah dari transaksi di atas (seperti V1: gagal sync tidak menggagalkan upload).
  try {
    await syncStagingToNotes();
  } catch (e) {
    console.error("[dat-upload] auto-sync staging gagal:", e);
  }
  return result;
}

// ── cancel ──────────────────────────────────────────────────────────────────
export async function cancelDATUpload(uploadId: string, by: string) {
  await db.transaction().execute(async (trx) => {
    const up = await trx.selectFrom("dat_uploads").select(["id", "status"]).where("id", "=", uploadId).forUpdate().executeTakeFirst();
    if (!up) throw new DATUploadError("Sesi upload tidak ditemukan.", 404);
    if (up.status === "berjalan") await cancelInTrx(trx, uploadId, by, "dibatalkan");
  });
}
