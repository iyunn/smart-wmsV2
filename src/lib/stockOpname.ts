// Stock Opname (ROADMAP 10c, ARCHITECTURE D-45) — tipe & ringkasan bersama (server, halaman, cetak).
import { FISIK_STATUS, type FisikStatus } from "./fisik";

export const SO_GUDANG = ["SEMUA", "CGA1", "CGA2", "CGA3"] as const;
export type SoGudang = (typeof SO_GUDANG)[number];

export interface SoItemRow {
  kode_asset: string; deskripsi: string; jenis: string; merk: string; gudang: string; tanggal_dokumen: string;
  biaya_perolehan: number; jumlah_tercatat: number; status_awal: FisikStatus | null; lokasi_awal: string;
  hasil: FisikStatus | null; lokasi: string; peminjam: string; keterangan: string;
  diisi_oleh: string | null; diisi_at: string | null;
}

export interface SoAtLebihRow {
  id: string; jenis: string; merk: string; serial_number: string; kode_label: string;
  kondisi: "baik" | "rusak" | "service"; qty: number; lokasi: string; keterangan: string; created_by: string;
}

export interface SoRingkasan {
  total: number;
  terisi: number;
  kosong: number;
  per_hasil: Record<FisikStatus, number>;
  /** hasil berbeda dari status fisik sebelum SO (Belum dicek → Baik tidak dihitung sebagai berubah) */
  berubah: number;
  at_lebih_baris: number;
  at_lebih_unit: number;
}

export function ringkasSO(items: Pick<SoItemRow, "hasil" | "status_awal">[], atLebih: Pick<SoAtLebihRow, "qty">[] = []): SoRingkasan {
  const per = Object.fromEntries(FISIK_STATUS.map((s) => [s, 0])) as Record<FisikStatus, number>;
  let terisi = 0, berubah = 0;
  for (const it of items) {
    if (!it.hasil) continue;
    terisi++;
    per[it.hasil]++;
    if ((it.status_awal ?? "baik") !== it.hasil) berubah++;
  }
  return {
    total: items.length, terisi, kosong: items.length - terisi, per_hasil: per, berubah,
    at_lebih_baris: atLebih.length, at_lebih_unit: atLebih.reduce((n, a) => n + (a.qty || 0), 0),
  };
}

/** Urutan cetak KKSO: lokasi (yang kosong di akhir) → jenis → kode, supaya pemeriksa berjalan per rak. */
export function urutKKSO<T extends Pick<SoItemRow, "lokasi_awal" | "jenis" | "kode_asset">>(items: T[]): T[] {
  return items.slice().sort((a, b) =>
    Number(!a.lokasi_awal) - Number(!b.lokasi_awal) || a.lokasi_awal.localeCompare(b.lokasi_awal)
    || a.jenis.localeCompare(b.jenis) || a.kode_asset.localeCompare(b.kode_asset));
}
