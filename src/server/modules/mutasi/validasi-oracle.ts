import "server-only";
import { sql, type Transaction } from "kysely";
import type { DB } from "@/server/db/types";

// ══════════════════════════════════════════════════════════════════════════
// Tahap 12d — validasi Mutasi Oracle oleh DAT (usulan Fillian 25 Des: log TEMPLATE_ASSIGNMENT Oracle tidak akurat —
// tertulis 3 sukses padahal 4 — jadi patokannya DAT). Dijalankan di dalam transaksi upload DAT, SETELAH assets_raw diganti:
//   • item SJ keluar (bukan draft, barang AT) yang Mutasi Oracle-nya dicentang dan kodenya sudah TIDAK di DAT
//     → tetap tercentang, tervalidasi "✓ Dimutasi" (aturan lama Rekap Alokasi);
//   • kodenya MASIH di DAT (CGA) → centang Mutasi Oracle DILEPAS otomatis, item kembali ke antrean Meja Mutasi
//     dengan keterangan; di file CSV Oracle asalnya ditandai "kembali ke antrean (otomatis)".
// Pengaman:
//   • hanya item yang dicentang ≥ JEDA sebelum upload DAT dimulai (DAT basi); yang lebih baru dicek di DAT berikutnya;
//   • hanya item yang merupakan transaksi SJ TERAKHIR kode itu — aset yang sudah kembali lewat SJ lain tidak disentuh;
//   • item lama tanpa waktu centang (mutasi_oracle_at kosong) tidak disentuh.
// ══════════════════════════════════════════════════════════════════════════

export const JEDA_VALIDASI_MS = 60 * 60 * 1000; // 1 jam

export interface HasilValidasiOracle {
  dicek: number;
  dimutasi: number;                                   // dicentang sejak DAT sebelumnya & sudah tidak di DAT
  dilepas: { kode_asset: string; no_sj: string }[];   // masih di CGA → centang dilepas
  ditunda: number;                                    // masih di CGA tapi dicentang < JEDA sebelum upload → DAT berikutnya
}

const fmtWib = (d: Date) => d.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

export async function validasiOracleSetelahDAT(trx: Transaction<DB>, opts: { mulaiUpload: Date; datSebelumnya: Date | null; selesai: Date; oleh: string }): Promise<HasilValidasiOracle> {
  const rows = await sql<{ item_id: string; kode_asset: string; no_sj: string; mutasi_oracle_at: string; di_dat: boolean; terakhir: boolean }>`
    with latest as (
      select distinct on (btrim(i.kode_asset)) btrim(i.kode_asset) as kode, i.id
      from surat_jalan_items i join surat_jalan s on s.id = i.sj_id
      where coalesce(btrim(i.kode_asset), '') <> '' and i.is_aktiva
      order by btrim(i.kode_asset), s.tanggal desc, s.created_at desc, i.created_at desc
    )
    select i.id as item_id, btrim(i.kode_asset) as kode_asset, s.no_sj, i.mutasi_oracle_at,
           exists (select 1 from assets_raw r where r.kode_asset = btrim(i.kode_asset)) as di_dat,
           exists (select 1 from latest l where l.id = i.id) as terakhir
    from surat_jalan_items i join surat_jalan s on s.id = i.sj_id
    where coalesce(s.jenis, 'keluar') = 'keluar' and coalesce(s.status, '') <> 'draft' and i.is_aktiva
      and i.mutasi_oracle_status = true and i.mutasi_oracle_at is not null and coalesce(btrim(i.kode_asset), '') <> ''`.execute(trx);

  const batas = opts.mulaiUpload.getTime() - JEDA_VALIDASI_MS;
  const sejak = opts.datSebelumnya?.getTime() ?? 0;
  const hasil: HasilValidasiOracle = { dicek: 0, dimutasi: 0, dilepas: [], ditunda: 0 };
  const lepasIds: string[] = [];
  for (const r of rows.rows) {
    const t = new Date(r.mutasi_oracle_at).getTime();
    if (!r.di_dat) { if (t > sejak) { hasil.dicek++; hasil.dimutasi++; } continue; }
    if (!r.terakhir) continue;
    hasil.dicek++;
    if (t > batas) { hasil.ditunda++; continue; }
    lepasIds.push(r.item_id);
    hasil.dilepas.push({ kode_asset: r.kode_asset, no_sj: r.no_sj });
  }
  if (lepasIds.length) {
    const ket = `Masih di CGA menurut DAT ${fmtWib(opts.selesai)} — centang Mutasi Oracle dilepas otomatis`;
    await trx.updateTable("surat_jalan_items")
      .set({ mutasi_oracle_status: false, mutasi_oracle_at: null, oracle_dilepas_at: opts.selesai, oracle_dilepas_ket: ket })
      .where("id", "in", lepasIds).execute();
    await trx.updateTable("oracle_ekspor_item")
      .set({ diulang_at: opts.selesai, diulang_oleh: `otomatis (DAT, ${opts.oleh})` })
      .where("item_id", "in", lepasIds).where("diulang_at", "is", null)
      .where("ekspor_id", "in", trx.selectFrom("oracle_ekspor").select("id").where("status", "=", "aktif"))
      .execute();
  }
  hasil.dilepas.sort((a, b) => a.kode_asset.localeCompare(b.kode_asset));
  return hasil;
}
