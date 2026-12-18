import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0015 — Hasil M otomatis untuk aset yang dialokasikan, juga pada SO yang SUDAH berjalan (Catatan User 18 Des).
// Sebelumnya M otomatis hanya diisi saat SO dibuka → SO yang dibuka sebelum fitur ada (10k) atau aset yang baru
// dialokasikan setelah SO dibuka tetap kosong. Kini disinkronkan setiap halaman isi SO dibuka.
// `alokasi_ditinjau` = baris ini sudah pernah diisi sistem / disentuh user pada kolom Hasil → sistem tidak
// mengisinya lagi (mis. checker sengaja mengosongkan M otomatis).
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`alter table so_item add column if not exists alokasi_ditinjau boolean not null default false`.execute(db);
  // Baris yang sudah berhasil (oleh sistem maupun user) dianggap sudah ditinjau.
  await sql`update so_item set alokasi_ditinjau = true where hasil is not null`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`alter table so_item drop column if exists alokasi_ditinjau`.execute(db);
}
