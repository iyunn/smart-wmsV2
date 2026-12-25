import { type Kysely, sql } from "kysely";

// 0021 — tahap 11f: pengaman SJ Web Tracking dobel. Bookmarklet melapor saat Submit ditekan (submit_at, submit_n)
// → bila nomor tak kunjung tercatat (loading macet / halaman di-refresh), Antrian SJ WT & bookmarklet memperingatkan
// "SJ WT mungkin sudah terbentuk — cek dulu" sebelum paket yang sama diisi ulang.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table wt_tugas add column if not exists submit_at timestamptz, add column if not exists submit_n integer not null default 0`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table wt_tugas drop column if exists submit_at, drop column if exists submit_n`.execute(db);
}
