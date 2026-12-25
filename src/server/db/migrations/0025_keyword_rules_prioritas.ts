import { type Kysely, sql } from "kysely";

// 0025 — tahap 13b: prioritas aturan klasifikasi yang terlihat & bisa diatur + tingkat "suku cadang".
// Sebelumnya urutan = waktu dibuat (rapuh: aturan dihapus lalu dibuat ulang pindah ke paling bawah tanpa terlihat).
// prioritas diisi PERSIS dengan urutan lama (created_at, id) → hasil klasifikasi tidak berubah satu pun.
// suku_cadang = true → aturan jenis itu selalu menang atas aturan barang biasa (mis. KOMPRESSOR vs COOLER 2 PINTU).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table keyword_rules add column if not exists prioritas integer, add column if not exists suku_cadang boolean not null default false`.execute(db);
  await sql`
    update keyword_rules k set prioritas = x.n * 10
    from (select id, row_number() over (order by created_at asc nulls last, id asc) as n from keyword_rules) x
    where x.id = k.id and k.prioritas is null`.execute(db);
  await sql`create index if not exists keyword_rules_urutan_idx on keyword_rules (suku_cadang desc, prioritas asc)`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop index if exists keyword_rules_urutan_idx`.execute(db);
  await sql`alter table keyword_rules drop column if exists prioritas, drop column if exists suku_cadang`.execute(db);
}
