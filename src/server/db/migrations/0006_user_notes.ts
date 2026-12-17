import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0006 — Catatan User (ROADMAP 9o, ARCHITECTURE D-40): catatan bug / kendala alur / ide yang
// ditemukan saat memakai SmartWMS, supaya tidak lupa dan bisa diteruskan ke pengembang.
// Khusus Super Admin (baca & tulis). Hapus = permanen (hanya Super Admin yang punya akses).
//
//   jenis      bug | alur | ide
//   prioritas  tinggi | sedang | rendah
//   status     baru | dikerjakan | selesai   (selesai_at terisi ⇔ status = selesai)
//   solusi     catatan penyelesaian, mis. "diperbaiki di 9n"
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table user_notes (
      id          uuid primary key default gen_random_uuid(),
      judul       text not null check (length(btrim(judul)) between 1 and 150),
      isi         text not null default '' check (length(isi) <= 4000),
      halaman     text not null default '' check (length(halaman) <= 100),
      jenis       text not null default 'bug' check (jenis in ('bug', 'alur', 'ide')),
      prioritas   text not null default 'sedang' check (prioritas in ('tinggi', 'sedang', 'rendah')),
      status      text not null default 'baru' check (status in ('baru', 'dikerjakan', 'selesai')),
      solusi      text not null default '' check (length(solusi) <= 2000),
      created_by  text not null default '',
      created_at  timestamptz not null default now(),
      updated_by  text not null default '',
      updated_at  timestamptz not null default now(),
      selesai_at  timestamptz,
      constraint user_notes_selesai_check check ((status = 'selesai') = (selesai_at is not null))
    )
  `.execute(db);
  await sql`create index user_notes_status_idx on user_notes (status, created_at desc)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists user_notes`.execute(db);
}
