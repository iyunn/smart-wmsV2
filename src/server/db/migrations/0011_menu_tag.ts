import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0011 — Tag menu Sidebar (Catatan User 18 Des): Super Admin memberi tag "New" / "Pengembangan" pada menu
// atau sub-menu; tampil untuk semua user. Satu tag per menu; tanpa baris = tanpa tag.
// menu_id = id di src/lib/navMenu.ts (divalidasi di API, bukan FK — daftar menu ada di kode).
// Isi awal: Meja Mutasi = Pengembangan (sebelumnya ditulis langsung di kode Sidebar).
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table menu_tag (
      menu_id     text primary key check (length(menu_id) between 1 and 60),
      tag         text not null check (tag in ('new', 'pengembangan')),
      updated_by  text not null default '',
      updated_at  timestamptz not null default now()
    )
  `.execute(db);
  await sql`insert into menu_tag (menu_id, tag, updated_by) values ('sj-mutasi', 'pengembangan', 'sistem') on conflict do nothing`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists menu_tag`.execute(db);
}
