import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { ringkasAtLebih } from "@/server/modules/fisik/at-lebih";
import type { FisikStatus } from "@/lib/fisik";
import { type FisikSummary, type GudangSummary, SUMMARY_GUDANG, SEGAR_HARI, kosongPerStatus } from "@/lib/fisikSummary";

// Ringkasan Data Fisik untuk Dashboard & halaman Data Fisik (Catatan User 18 Des: summary untuk manager & supervisor).
// Semua dihitung dari DAT (assets_raw) ⨝ asset_fisik, jadi angkanya selalu sama dengan daftar Data Fisik.

const GUDANG_SQL = sql<string>`coalesce(substring(upper(regexp_replace(coalesce(r.toko, ''), '\\s', '', 'g')) from 'CGA[123]'), 'LAINNYA')`;

export async function ringkasanFisik(): Promise<FisikSummary> {
  const [agg, dipinjam, hilang, berjalan, terakhir, luar, atLebih] = await Promise.all([
    sql<{ gudang: string; status: string; n: number; perolehan: number; tercatat: number; segar: number }>`
      select ${GUDANG_SQL} as gudang, coalesce(f.status, 'belum') as status, count(*)::int as n,
             coalesce(sum(r.biaya_perolehan), 0)::float8 as perolehan, coalesce(sum(r.jumlah_tercatat), 0)::float8 as tercatat,
             count(*) filter (where f.updated_at > now() - make_interval(days => ${SEGAR_HARI}))::int as segar
      from assets_raw r left join asset_fisik f on f.kode_asset = r.kode_asset
      where coalesce(r.kode_asset, '') <> ''
      group by 1, 2`.execute(db),
    sql<{ kode_asset: string; deskripsi: string | null; gudang: string; peminjam: string; sejak: string | null; hari: number | null }>`
      select r.kode_asset, r.deskripsi, ${GUDANG_SQL} as gudang, f.peminjam,
             f.dipinjam_sejak::text as sejak, (current_date - coalesce(f.dipinjam_sejak, f.updated_at::date))::int as hari
      from asset_fisik f join assets_raw r on r.kode_asset = f.kode_asset
      where f.status = 'dipinjam'
      order by coalesce(f.dipinjam_sejak, f.updated_at::date), r.kode_asset limit 8`.execute(db),
    sql<{ kode_asset: string; deskripsi: string | null; gudang: string; perolehan: number; tercatat: number; sejak: Date }>`
      select r.kode_asset, r.deskripsi, ${GUDANG_SQL} as gudang, coalesce(r.biaya_perolehan, 0)::float8 as perolehan,
             coalesce(r.jumlah_tercatat, 0)::float8 as tercatat, f.updated_at as sejak
      from asset_fisik f join assets_raw r on r.kode_asset = f.kode_asset
      where f.status = 'hilang'
      order by r.biaya_perolehan desc nulls last, r.kode_asset limit 8`.execute(db),
    sql<{ id: string; nomor: string; gudang: string; jenis_filter: string[]; total: number; terisi: number }>`
      select s.id, s.nomor, s.gudang, s.jenis_filter, count(i.kode_asset)::int as total, count(i.hasil)::int as terisi
      from so_sesi s left join so_item i on i.so_id = s.id
      where s.status = 'berjalan' group by s.id order by s.created_at`.execute(db),
    sql<{ gudang: string; nomor: string; tanggal: string; jenis_filter: string[] }>`
      select g.gudang, s.nomor, s.tanggal::text as tanggal, s.jenis_filter
      from unnest(array['CGA1', 'CGA2', 'CGA3']) as g(gudang)
      join lateral (
        select nomor, tanggal, jenis_filter from so_sesi
        where status = 'selesai' and (gudang = g.gudang or gudang = 'SEMUA')
        order by tanggal desc, finished_at desc limit 1
      ) s on true`.execute(db),
    // Data fisik di luar DAT: barang MASUK (SJ Penerimaan ber-AT terakhir = masuk) yang menunggu DAT, atau kode yang
    // sudah keluar dari DAT (mutasi Oracle selesai). Status fisiknya tetap tersimpan dan langsung terpakai begitu kodenya
    // muncul di DAT.
    sql<{ n: number; masuk: number; rusak_masuk: number }>`
      select count(*)::int as n,
             count(*) filter (where m.jenis = 'masuk')::int as masuk,
             count(*) filter (where m.jenis = 'masuk' and f.status in ('rusak', 'service'))::int as rusak_masuk
      from asset_fisik f
      left join lateral (
        select s.jenis from surat_jalan_items i join surat_jalan s on s.id = i.sj_id
        where btrim(i.kode_asset) = f.kode_asset and i.is_aktiva and s.status <> 'draft'
        order by s.tanggal desc, s.created_at desc limit 1
      ) m on true
      where not exists (select 1 from assets_raw r where r.kode_asset = f.kode_asset)`.execute(db),
    ringkasAtLebih(),
  ]);

  const total = kosongPerStatus();
  const perGudang = new Map<string, GudangSummary>();
  let semua = 0, segar = 0;
  for (const r of agg.rows) {
    const st = r.status as FisikStatus | "belum";
    total[st].n += r.n; total[st].perolehan += r.perolehan; total[st].tercatat += r.tercatat;
    semua += r.n; segar += r.segar;
    if (!perGudang.has(r.gudang)) perGudang.set(r.gudang, { gudang: r.gudang, total: 0, segar: 0, per_status: kosongPerStatus(), so_terakhir: null });
    const g = perGudang.get(r.gudang)!;
    g.total += r.n; g.segar += r.segar;
    g.per_status[st].n += r.n; g.per_status[st].perolehan += r.perolehan; g.per_status[st].tercatat += r.tercatat;
  }
  for (const t of terakhir.rows) {
    const g = perGudang.get(t.gudang);
    if (g) g.so_terakhir = { nomor: t.nomor, tanggal: t.tanggal, jenis: t.jenis_filter ?? [] };
  }
  const urut = [...SUMMARY_GUDANG, "LAINNYA"];
  return {
    dibuat: new Date().toISOString(),
    total: semua,
    dicek: semua - total.belum.n,
    segar,
    per_status: total,
    per_gudang: [...perGudang.values()].sort((a, b) => urut.indexOf(a.gudang) - urut.indexOf(b.gudang)),
    dipinjam: dipinjam.rows.map((r) => ({ kode_asset: r.kode_asset, deskripsi: r.deskripsi ?? "", gudang: r.gudang, peminjam: r.peminjam, sejak: r.sejak, hari: r.hari ?? 0 })),
    hilang: hilang.rows.map((r) => ({ kode_asset: r.kode_asset, deskripsi: r.deskripsi ?? "", gudang: r.gudang, perolehan: r.perolehan, tercatat: r.tercatat, sejak: new Date(r.sejak).toISOString() })),
    so_berjalan: berjalan.rows.map((r) => ({ id: r.id, nomor: r.nomor, gudang: r.gudang, jenis: r.jenis_filter ?? [], total: r.total, terisi: r.terisi })),
    di_luar_dat: luar.rows[0]?.n ?? 0,
    masuk_menunggu_dat: luar.rows[0]?.masuk ?? 0,
    masuk_rusak_menunggu_dat: luar.rows[0]?.rusak_masuk ?? 0,
    at_lebih: atLebih,
  };
}
