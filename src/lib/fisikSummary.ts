// Tipe & hitungan bersama Ringkasan Data Fisik (server: src/server/modules/fisik/summary.ts; tampilan:
// src/components/fisik/FisikSummary.tsx). Murni supaya bisa diuji.
import type { AtLebihRingkas } from "./atLebih";
import { FISIK_STATUS, type FisikStatus } from "./fisik";

export const SUMMARY_GUDANG = ["CGA1", "CGA2", "CGA3"] as const;
/** Aset dianggap "segar" bila data fisiknya diperbarui dalam sekian hari terakhir. */
export const SEGAR_HARI = 90;

export interface Nilai { n: number; perolehan: number; tercatat: number }
export type PerStatus = Record<FisikStatus | "belum", Nilai>;
export interface GudangSummary {
  gudang: string; total: number; segar: number; per_status: PerStatus;
  so_terakhir: { nomor: string; tanggal: string; jenis: string[] } | null;
}
export interface FisikSummary {
  dibuat: string;
  total: number;
  /** punya data fisik (bukan "belum dicek") */
  dicek: number;
  /** data fisik diperbarui ≤ SEGAR_HARI hari */
  segar: number;
  per_status: PerStatus;
  per_gudang: GudangSummary[];
  dipinjam: { kode_asset: string; deskripsi: string; gudang: string; peminjam: string; sejak: string | null; hari: number }[];
  hilang: { kode_asset: string; deskripsi: string; gudang: string; perolehan: number; tercatat: number; sejak: string }[];
  so_berjalan: { id: string; nomor: string; gudang: string; jenis: string[]; total: number; terisi: number }[];
  di_luar_dat: number;
  /** bagian dari di_luar_dat: barang masuk lewat SJ Penerimaan yang belum tercatat di DAT (staging) */
  masuk_menunggu_dat: number;
  /** … yang kondisinya Rusak / Service saat diterima */
  masuk_rusak_menunggu_dat: number;
  /** AT Lebih dari SO (fisik ada, tidak ada di DAT) yang belum ditindaklanjuti — ikut jumlah fisik bertag AT Lebih. */
  at_lebih: AtLebihRingkas;
}

export function kosongPerStatus(): PerStatus {
  return Object.fromEntries([...FISIK_STATUS, "belum"].map((s) => [s, { n: 0, perolehan: 0, tercatat: 0 }])) as PerStatus;
}

/** Kelompok warna grafik batang (status serupa digabung supaya warnanya tetap mudah dibedakan). */
export const KELOMPOK = [
  { id: "baik", label: "Baik", status: ["baik"] },
  { id: "mutasi", label: "Mutasi", status: ["mutasi"] },
  { id: "rs", label: "Rusak / Service", status: ["rusak", "service"] },
  { id: "dipinjam", label: "Dipinjam", status: ["dipinjam"] },
  { id: "hilang", label: "Hilang", status: ["hilang"] },
  { id: "belum", label: "Belum dicek", status: ["belum"] },
] as const;
export type KelompokId = (typeof KELOMPOK)[number]["id"];

export function perKelompok(ps: PerStatus): Record<KelompokId, number> {
  return Object.fromEntries(KELOMPOK.map((k) => [k.id, k.status.reduce((n, s) => n + ps[s].n, 0)])) as Record<KelompokId, number>;
}

/** Persen dibulatkan; 0 bila total 0. */
export const persen = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

/** "Perlu dicek": belum pernah dicek + data fisiknya lebih tua dari SEGAR_HARI hari. */
export const perluDicek = (s: { total: number; segar: number }) => Math.max(0, s.total - s.segar);
