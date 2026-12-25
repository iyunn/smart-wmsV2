import { type Kysely, sql } from "kysely";

// 0024 — tahap 12d: setelah upload DAT, item SJ keluar yang Mutasi Oracle-nya dicentang tetapi kodenya MASIH di CGA
// dilepas otomatis (kembali ke antrean Meja Mutasi). Kapan & kenapa dilepas dicatat di item supaya terlihat di antrean.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table surat_jalan_items add column if not exists oracle_dilepas_at timestamptz, add column if not exists oracle_dilepas_ket text`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table surat_jalan_items drop column if exists oracle_dilepas_at, drop column if exists oracle_dilepas_ket`.execute(db);
}
