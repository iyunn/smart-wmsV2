// Aturan pengisian form Surat Jalan Web Tracking (WT, http://172.24.16.160:8942/suratjalan) — tahap otomatisasi
// SJ WT (25 Des). Kode nilai dropdown diambil dari rekaman jaringan halaman WT (ASP.NET WebForms):
//   ctl00$bodyx$ddltipe, ctl00$bodyx$ddldikirimdari, ctl00$bottomx$ddldikirimke, ctl00$bottomx$ddldibawaoleh,
//   ctl00$bottomx$ctoko2 (combobox toko), ctl00$bottomx$txtnik, ctl00$bottomx$txtnama.
// Daftar "Dikirim ke" (≈237 cost center / DC) & toko (≈845) TIDAK disimpan di repo — dibaca dari halaman WT itu sendiri.

/** Tipe SJ WT yang dipakai untuk mutasi aset keluar. */
export const WT_TIPE_MUTASI = { value: "MTSI", label: "Mutasi Aktiva" } as const;

/** "Dikirim Dari" — nilai dropdown WT. */
export const WT_DIKIRIM_DARI: Record<"GA" | "CGA1" | "CGA2" | "CGA3" | "GA_TAMPUNG", string> = {
  GA: "05", CGA1: "10", CGA2: "11", CGA3: "12", GA_TAMPUNG: "21",
};

/** "Dibawa Oleh" yang tersedia di WT saat Dikirim ke = TOKO. Departemen lain → GA (kebiasaan Fillian). */
export const WT_DIBAWA_OLEH: Record<"EDP" | "AS" | "TOKO" | "GA" | "ACL", string> = {
  EDP: "01", AS: "02", TOKO: "03", GA: "05", ACL: "07",
};

/** Maksimal item per SJ WT. */
export const WT_MAKS_ITEM = 20;

/** Departemen pembawa → pilihan "Dibawa Oleh" WT (yang tidak ada di daftar → GA). */
export function wtDibawaOleh(departemen: string | null | undefined): keyof typeof WT_DIBAWA_OLEH {
  const d = (departemen ?? "").trim().toUpperCase();
  return (d in WT_DIBAWA_OLEH ? d : "GA") as keyof typeof WT_DIBAWA_OLEH;
}

/**
 * Lokasi WT (LPP) kode-kode aset satu SJ WT → "Dikirim Dari": semua di satu CGA → CGA itu; campuran → GA.
 * Satu saja kode tanpa lokasi WT ("-", belum ada di LPP terakhir) → GA (catatan user 30 Des: kode yang baru dimutasi WT
 * dari toko ke CGA belum masuk LPP yang diunggah, padahal di WT sudah ada — dulu diabaikan sehingga tetap terisi CGA).
 */
export function wtDikirimDari(cga: (string | null | undefined)[]): keyof typeof WT_DIKIRIM_DARI {
  const nilai = cga.map((c) => (c ?? "").trim().toUpperCase());
  if (!nilai.length || nilai.some((c) => !c || c === "-")) return "GA";
  const set = new Set(nilai);
  if (set.size === 1) {
    const [c] = [...set];
    if (c === "CGA1" || c === "CGA2" || c === "CGA3") return c;
  }
  return "GA";
}

/** Teks pembawa di SJ ("GA - KHAKIM") → departemen & nama. Tanpa " - " → departemen GA. */
export function parsePembawa(teks: string | null | undefined): { departemen: string; nama: string } {
  const t = (teks ?? "").trim();
  const i = t.indexOf(" - ");
  if (i > 0) return { departemen: t.slice(0, i).trim().toUpperCase(), nama: t.slice(i + 3).trim() };
  return { departemen: "GA", nama: t };
}

export const formatPembawa = (departemen: string, nama: string) => `${departemen.trim().toUpperCase()} - ${nama.trim()}`;

/** NIK di WT hanya angka; kosong / tidak diketahui → "0". */
export const nikWT = (nik: string | null | undefined) => (/^\d+$/.test((nik ?? "").trim()) ? (nik ?? "").trim() : "0");

/** Nama pembawa di WT tidak boleh berisi angka. */
export const namaValidWT = (nama: string) => !/\d/.test(nama);

/** Isian satu SJ WT yang dibaca bookmarklet (public/wt/smartwms-wt.js) lewat /api/wt/paket. */
export interface WTPayload {
  versi: 1;
  judul: string;
  tipe: string;            // "MTSI"
  dikirim_dari: string;    // nilai dropdown ("05" GA, "10" CGA1, …)
  dikirim_dari_label: string;
  kode: string[];          // kode aset (= Serial Number di WT), maks 20
  dikirim_ke: string;      // teks opsi "Dikirim ke" ("TOKO", "G028DL", "CGA2", …)
  toko: string | null;     // kode toko bila Dikirim ke = TOKO
  dibawa_oleh: string;     // teks opsi ("GA", "EDP", …)
  nik: string;
  nama: string;
  item_ids: string[];
  /** 11h: keterangan item SJ per kode (urutan sama dengan `kode`; "" = dibiarkan kosong) */
  keterangan?: string[];
  /** 11h: kode yang keterangannya dipotong (melebihi WT_KETERANGAN_MAKS) */
  keterangan_terpotong?: string[];
}

/**
 * 11h — batas panjang keterangan per baris "Daftar List Alat" WT. Kolomnya tidak punya maxlength di HTML (rekaman
 * jaringan 25 Des) dan batas di database WT tidak diketahui → dipotong aman di 100 karakter, user diberi tahu.
 */
export const WT_KETERANGAN_MAKS = 100;

/**
 * Keterangan item SJ → teks aman untuk kolom keterangan WT: satu baris, spasi dirapikan, tanpa "<" / ">" dan "&#"
 * (ASP.NET request validation menolak input semacam itu → Submit gagal), dipotong di WT_KETERANGAN_MAKS.
 */
export function keteranganWT(s: string | null | undefined): { teks: string; terpotong: boolean } {
  const rapi = (s ?? "").replace(/[<>]/g, " ").replace(/&#/g, "& #").replace(/\s+/g, " ").trim();
  if (rapi.length <= WT_KETERANGAN_MAKS) return { teks: rapi, terpotong: false };
  return { teks: rapi.slice(0, WT_KETERANGAN_MAKS).trimEnd(), terpotong: true };
}

/** Alamat form Surat Jalan Web Tracking (bisa diganti lewat env WT_URL). */
export const WT_URL_BAWAAN = "http://172.24.16.160:8942/suratjalan";
