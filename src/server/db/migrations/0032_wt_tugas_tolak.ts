import { type Kysely, sql } from "kysely";

// 0032 — tahap 11l (31 Des): nomor SJ Web Tracking yang TERBENTUK tetapi ditolak dicatat SmartWMS (mis. kodenya sudah
// tercatat di SJ WT lain = SJ dobel) disimpan di tiketnya — sebelumnya nomor itu tidak tersimpan di mana pun.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table wt_tugas
      add column if not exists nomor_ditolak text,
      add column if not exists ditolak_alasan text,
      add column if not exists ditolak_at timestamptz`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table wt_tugas drop column if exists nomor_ditolak, drop column if exists ditolak_alasan, drop column if exists ditolak_at`.execute(db);
}
