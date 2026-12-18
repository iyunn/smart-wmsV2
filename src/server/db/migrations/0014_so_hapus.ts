import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0014 — Hapus Stock Opname (Catatan User 18 Des): hanya sesi berstatus "batal". Baris sesi DIPERTAHANKAN sebagai
// penanda (dihapus_at / dihapus_by) supaya nomor SO-nya tidak dipakai ulang — KKSO bernomor itu mungkin sudah
// tercetak; daftar aset & AT Lebih-nya dihapus. Sesi terhapus tidak tampil di mana pun.
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table so_sesi
      add column if not exists dihapus_at timestamptz,
      add column if not exists dihapus_by text,
      drop constraint if exists so_sesi_hapus_hanya_batal,
      add constraint so_sesi_hapus_hanya_batal check (dihapus_at is null or status = 'batal')
  `.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table so_sesi drop constraint if exists so_sesi_hapus_hanya_batal, drop column if exists dihapus_by, drop column if exists dihapus_at`.execute(db);
}
