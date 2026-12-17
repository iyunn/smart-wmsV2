// Upload DAT aman (ROADMAP 9r, ARCHITECTURE D-42) — bentuk ringkasan & aturan peringatan.
// Murni (tanpa I/O) supaya dipakai server (preview/commit) dan halaman, serta bisa diuji.

export interface TokoDiff { toko: string; lama: number; baru: number }

export interface DATPreview {
  upload_id: string;
  file_name: string;
  lama: number;                 // baris DAT sekarang (assets_raw)
  baru: number;                 // baris di file yang di-upload
  keluar: number;               // kode di DAT lama yang tidak ada di file baru
  masuk: number;                // kode baru yang belum ada di DAT lama
  contoh_keluar: string[];      // maks. 20 kode, untuk dicek manual
  catatan_terhapus: number;     // catatan Monitoring (asset_notes) yang ikut terhapus
  catatan_total: number;
  allocated_lepas: number;      // aset ber-tag Allocated yang tidak ada lagi di file baru
  per_toko: TokoDiff[];         // hanya toko yang jumlahnya berubah
  peringatan: string[];         // ada isi → user wajib mencentang konfirmasi sebelum ganti DAT
}

export type DATStats = Omit<DATPreview, "upload_id" | "file_name" | "peringatan">;

/** Batas peringatan — sengaja longgar: DAT memang berubah tiap bulan, yang dicari salah file. */
export const DAT_LIMITS = {
  turunPersen: 20,         // jumlah baris turun ≥ 20% dari DAT lama
  minLamaUntukPersen: 50,  // …hanya bila DAT lama cukup besar untuk dibandingkan
  catatanPersen: 25,       // catatan Monitoring yang terhapus ≥ 25% dari semua catatan
  minCatatan: 10,          // …dan minimal 10 catatan
};

export function datWarnings(s: DATStats): string[] {
  const w: string[] = [];
  if (s.lama >= DAT_LIMITS.minLamaUntukPersen && s.baru < s.lama) {
    const turun = ((s.lama - s.baru) / s.lama) * 100;
    if (turun >= DAT_LIMITS.turunPersen) {
      w.push(`Jumlah baris turun ${Math.round(turun)}% (${fmt(s.lama)} → ${fmt(s.baru)}). Pastikan file DAT-nya lengkap / bukan file bulan lain.`);
    }
  }
  const hilang = s.per_toko.filter((t) => t.lama > 0 && t.baru === 0);
  if (hilang.length > 0) {
    w.push(`Cost center tidak ada sama sekali di file baru: ${hilang.map((t) => `${t.toko} (${fmt(t.lama)} aset)`).join(", ")}.`);
  }
  if (s.catatan_terhapus >= DAT_LIMITS.minCatatan && s.catatan_total > 0
      && (s.catatan_terhapus / s.catatan_total) * 100 >= DAT_LIMITS.catatanPersen) {
    w.push(`${fmt(s.catatan_terhapus)} dari ${fmt(s.catatan_total)} catatan Monitoring akan ikut terhapus permanen.`);
  }
  return w;
}

const fmt = (n: number) => new Intl.NumberFormat("id-ID").format(n);
