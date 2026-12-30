import { type Kysely, sql } from "kysely";

// 0029 — tahap 14d: setelan per periode SO Aktiva AS. Saat ini: tanggal cut off (ditentukan user, fleksibel per bulan).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists so_as_periode (
      periode     text primary key check (periode ~ '^\\d{4}-\\d{2}$'),
      cutoff      date,
      diubah_oleh text not null default '',
      diubah_at   timestamptz not null default now()
    )`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists so_as_periode`.execute(db);
}
