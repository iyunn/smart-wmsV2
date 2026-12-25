import { type Kysely, sql } from "kysely";

// 0020 — tahap 11d: nomor SJ Web Tracking tercatat otomatis setelah Submit (bookmarklet → /api/wt/selesai).
// Tiket menyimpan nomor yang sudah dicatat → tiket yang sama tidak bisa dipakai mencatat nomor lain.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table wt_tugas add column if not exists nomor text, add column if not exists selesai_at timestamptz`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table wt_tugas drop column if exists nomor, drop column if exists selesai_at`.execute(db);
}
