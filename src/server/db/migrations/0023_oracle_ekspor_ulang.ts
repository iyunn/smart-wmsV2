import { type Kysely, sql } from "kysely";

// 0023 — tahap 12b: item file CSV Oracle yang menurut DAT masih di CGA bisa dikembalikan ke antrean ("diulang") untuk
// diekspor ulang; jejaknya tetap tersimpan di file asalnya.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table oracle_ekspor_item add column if not exists diulang_at timestamptz, add column if not exists diulang_oleh text`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table oracle_ekspor_item drop column if exists diulang_at, drop column if exists diulang_oleh`.execute(db);
}
