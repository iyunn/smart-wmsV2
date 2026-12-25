import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0019 — tahap 11c otomatisasi SJ Web Tracking (25 Des).
//  1. Master Pembawa dikosongkan dari isi awal hasil migrasi 0017 (permintaan Fillian: banyak dobel, mulai dari awal).
//     Hanya baris created_by = 'migrasi'; yang ditambah manual tetap. SJ tidak terpengaruh (pembawa di SJ = teks sendiri).
//  2. wt_tugas — "tiket" pengisian form Web Tracking: 1 paket Antrian SJ WT → token acak berumur pendek yang dibaca
//     bookmarklet di halaman WT (tanpa login SmartWMS di sana). Payload = isian form + item_ids.
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`delete from pembawa where created_by = 'migrasi'`.execute(db);
  await sql`
    create table if not exists wt_tugas (
      token           text primary key check (length(token) >= 32),
      payload         jsonb not null,
      dibuat_oleh     text not null,
      dibuat_at       timestamptz not null default now(),
      kedaluwarsa_at  timestamptz not null,
      dipakai_at      timestamptz
    )`.execute(db);
  await sql`create index if not exists wt_tugas_kedaluwarsa_idx on wt_tugas (kedaluwarsa_at)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists wt_tugas`.execute(db);
}
