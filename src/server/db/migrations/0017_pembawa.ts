import { type Kysely, sql } from "kysely";

// ══════════════════════════════════════════════════════════════════════════
// 0017 — Master Pembawa (tahap 1 otomatisasi SJ Web Tracking, 25 Des).
// Data pembawa barang SJ keluar: nama, departemen (bebas, mis. GA / EDP / DEV), NIK (angka; "0" bila tidak diketahui —
// kebiasaan di Web Tracking). Dipakai sebagai saran di form Buat SJ (tetap boleh ketik bebas) dan nanti mengisi
// "Dibawa Oleh" + Identitas Pembawa di Web Tracking. surat_jalan.pembawa tetap teks "DEPT - NAMA" (tidak berubah).
// Seed: pembawa yang sudah pernah dipakai di SJ keluar ("GA - KHAKIM" → GA / KHAKIM; tanpa " - " → GA).
// ══════════════════════════════════════════════════════════════════════════

export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists pembawa (
      id          uuid primary key default gen_random_uuid(),
      nama        text not null check (length(btrim(nama)) between 1 and 100),
      departemen  text not null default 'GA' check (length(btrim(departemen)) between 1 and 30),
      nik         text not null default '0' check (nik ~ '^[0-9]{1,20}$'),
      aktif       boolean not null default true,
      created_by  text not null default '',
      created_at  timestamptz not null default now(),
      updated_at  timestamptz not null default now()
    )`.execute(db);
  await sql`create unique index if not exists pembawa_unik on pembawa (upper(btrim(departemen)), upper(btrim(nama)))`.execute(db);
  await sql`
    insert into pembawa (nama, departemen, created_by)
    select distinct on (upper(dep), upper(nm)) nm, dep, 'migrasi'
    from (
      select
        case when position(' - ' in p) > 0 then upper(btrim(split_part(p, ' - ', 1))) else 'GA' end as dep,
        case when position(' - ' in p) > 0 then btrim(substr(p, position(' - ' in p) + 3)) else p end as nm
      from (select btrim(pembawa) as p from surat_jalan where coalesce(jenis, 'keluar') = 'keluar' and coalesce(btrim(pembawa), '') <> '') s
    ) x
    where length(nm) between 1 and 100 and length(dep) between 1 and 30
    on conflict do nothing`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists pembawa`.execute(db);
}
