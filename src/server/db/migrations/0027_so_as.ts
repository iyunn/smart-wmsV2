import { type Kysely, sql } from "kysely";

// 0027 — tahap 14a: SO Aktiva AS (pemantauan SO aset toko oleh Area Supervisor lewat Gform).
//
//   so_as_sumber   — satu baris: link spreadsheet jawaban Gform. Link ini RAHASIA (akses "siapa saja yang punya link"),
//                    hanya disimpan di database server — tidak di repo / .env / log, tidak dikirim utuh ke browser.
//   so_as_jawaban  — salinan jawaban Gform hasil "Tarik data" terakhir (DIGANTI SELURUHNYA tiap tarikan; spreadsheet
//                    adalah sumber kebenaran — jawaban yang diedit / dihapus di sheet ikut berubah).
//   so_as_tarik    — riwayat tarikan (siapa, kapan, berhasil / gagal, jumlah baris, pesan).
export async function up(db: Kysely<unknown>): Promise<void> {
  await sql`
    create table if not exists so_as_sumber (
      id          smallint primary key default 1 check (id = 1),
      url         text not null,
      diubah_oleh text not null default '',
      diubah_at   timestamptz not null default now()
    )`.execute(db);
  await sql`
    create table if not exists so_as_jawaban (
      id           bigserial primary key,
      baris        integer not null,
      cap_waktu    timestamptz,
      periode_teks text not null default '',
      periode      text check (periode ~ '^\\d{4}-\\d{2}$'),
      nik_nama     text not null default '',
      nik          text,
      nama_as      text not null default '',
      tanggal_so   date,
      toko_teks    text not null default '',
      kdtk         text,
      jenis_toko   text check (jenis_toko in ('F', 'T')),
      nama_toko    text not null default '',
      bukti_url    text not null default '',
      barcode      text not null default '',
      label        text not null default '',
      kendala      text not null default '',
      jam          text not null default '',
      alat         text not null default ''
    )`.execute(db);
  await sql`create index if not exists so_as_jawaban_periode_idx on so_as_jawaban (periode, kdtk)`.execute(db);
  await sql`
    create table if not exists so_as_tarik (
      id          bigserial primary key,
      mulai_at    timestamptz not null default now(),
      selesai_at  timestamptz,
      oleh        text not null default '',
      status      text not null check (status in ('berhasil', 'gagal')),
      jumlah      integer not null default 0,
      pesan       text not null default '',
      ringkasan   jsonb
    )`.execute(db);
}

export async function down(db: Kysely<unknown>): Promise<void> {
  await sql`drop table if exists so_as_tarik`.execute(db);
  await sql`drop table if exists so_as_jawaban`.execute(db);
  await sql`drop table if exists so_as_sumber`.execute(db);
}
