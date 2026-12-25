import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0018 — Antrian SJ Web Tracking (tahap 11b, 25 Des). Per item SJ keluar:
//   wt_nomor   nomor SJ Web Tracking tempat item ini dimutasi (mis. SJ-000575/GA/G801/XII/2026)
//   wt_at/by   kapan & siapa mencatat nomornya
//   wt_tujuan  kode tujuan WT pengganti — untuk SJ "TOKO TERLAMPIR" (toko asli hanya ada di keterangan)
// Mencatat nomor = mutasi_wt_status true (sama dengan centang Mutasi WT di Rekap Alokasi).
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table surat_jalan_items
      add column if not exists wt_nomor text,
      add column if not exists wt_at timestamptz,
      add column if not exists wt_by text,
      add column if not exists wt_tujuan text`.execute(db);
  await sql`create index if not exists sji_wt_nomor_idx on surat_jalan_items (wt_nomor) where wt_nomor is not null`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop index if exists sji_wt_nomor_idx`.execute(db);
  await sql`alter table surat_jalan_items drop column if exists wt_nomor, drop column if exists wt_at, drop column if exists wt_by, drop column if exists wt_tujuan`.execute(db);
}
