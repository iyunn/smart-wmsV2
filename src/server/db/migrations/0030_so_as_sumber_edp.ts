import { type Kysely, sql } from "kysely";

// 0030 — tahap 14d2 (30 Des): baris jawaban tanpa cap waktu = tempelan data EDP oleh Tim Aset (dihitung rumus List Toko),
// bukan sampah. Kolom tanda ok/nok (Absen Masuk!N) menentukan baris dihitung atau tidak.
//   sumber  'gform' (jawaban responden, ber-cap waktu) | 'edp' (tempelan data EDP)
//   tanda   isi kolom tanda ("ok" / "nok" / "")
//   sah     dihitung? (tanda "ok", atau kolom tanda tidak ada)
// Baris lama (tarikan sebelum 0030) dianggap gform & sah — tarik ulang untuk memperbarui.
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    alter table so_as_jawaban
      add column if not exists sumber text not null default 'gform' check (sumber in ('gform', 'edp')),
      add column if not exists tanda  text not null default '',
      add column if not exists sah    boolean not null default true`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table so_as_jawaban drop column if exists sumber, drop column if exists tanda, drop column if exists sah`.execute(db);
}
