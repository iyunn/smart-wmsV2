import { type Kysely, sql } from "kysely";

// 0026 — tahap 13c: riwayat perubahan aturan klasifikasi (siapa, kapan, sebelum → sesudah, jumlah aset terdampak) +
// dasar "Pulihkan" aturan yang terhapus ke posisinya semula.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists keyword_rules_log (
      id         uuid primary key default gen_random_uuid(),
      aksi       text not null check (aksi in ('buat', 'ubah', 'hapus', 'pindah', 'suku_cadang', 'pulihkan')),
      rule_id    uuid,
      keyword    text not null default '',
      rule_type  text not null default '',
      sebelum    jsonb,
      sesudah    jsonb,
      dampak     integer not null default 0,
      oleh       text not null default '',
      dibuat_at  timestamptz not null default now(),
      dipulihkan_at timestamptz
    )`.execute(db);
  await sql`create index if not exists keyword_rules_log_dibuat_idx on keyword_rules_log (dibuat_at desc)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists keyword_rules_log`.execute(db);
}
