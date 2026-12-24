// Stock Opname (ROADMAP 10c, ARCHITECTURE D-45) — tipe & ringkasan bersama (server, halaman, cetak).
import { FISIK_STATUS, type FisikStatus } from "./fisik";

export const SO_GUDANG = ["SEMUA", "CGA1", "CGA2", "CGA3"] as const;
export type SoGudang = (typeof SO_GUDANG)[number];

export interface SoItemRow {
  kode_asset: string; deskripsi: string; jenis: string; merk: string; gudang: string; tanggal_dokumen: string;
  biaya_perolehan: number; jumlah_tercatat: number; status_awal: FisikStatus | null; lokasi_awal: string;
  hasil: FisikStatus | null; lokasi: string; peminjam: string; keterangan: string;
  diisi_oleh: string | null; diisi_at: string | null;
  /** Sedang dialokasikan: SJ keluar terakhir untuk kode ini (dibaca langsung, bukan snapshot). */
  alokasi?: SoAlokasi | null;
  /** Last Update Data Fisik aset ini (ditampilkan untuk hasil "dari Data Fisik"). */
  fisik_update?: string | null;
  /** Data Fisik berubah (Surat Jalan / manual) SESUDAH baris ini dihitung → dilewati saat SO diselesaikan. */
  konflik?: SoKonflik | null;
}

export interface SoAlokasi { kode: string; nama: string; no_sj: string; tanggal: string }
export interface SoKonflik { status: FisikStatus; sumber: string; at: string }
/** Baris yang tidak diterapkan ke Data Fisik saat SO diselesaikan (disimpan di ringkasan sesi). */
export interface SoDilewati { kode_asset: string; hasil: FisikStatus; status_sekarang: FisikStatus; sumber: string; at: string }
export const SUMBER_FISIK_LABEL: Record<string, string> = { sj: "Surat Jalan", manual: "edit manual (Monitoring / Data Fisik)", so: "Stock Opname" };

export interface SoAtLebihRow {
  /** CGA1/2/3 — tempat ditemukan (SO per gudang: gudang SO). */
  gudang?: string;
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

/** Warna khas gudang untuk teks di kertas cetak (nilai tema terang `--cga1/2/3` di globals.css). */
export const GUDANG_WARNA_CETAK: Record<string, string> = { CGA1: "#256647", CGA2: "#8F5716", CGA3: "#A7312A" };
/** Kelas teks warna gudang di layar (token tema → mengikuti tema terang / gelap / kustom). */
export const GUDANG_WARNA_KELAS: Record<string, string> = { CGA1: "text-success-700", CGA2: "text-warning-700", CGA3: "text-danger-700" };

const kunci = (s: string | null | undefined) => (s ?? "").trim().toUpperCase();
/** Bandingkan teks tanpa beda huruf besar/kecil; yang kosong selalu di akhir. */
const banding = (a: string, b: string) => Number(!a) - Number(!b) || a.localeCompare(b, "id");
const urutGudang = (g: string) => { const i = ["CGA1", "CGA2", "CGA3"].indexOf(kunci(g)); return i < 0 ? 9 : i; };

/**
 * Urutan KKSO & halaman isi SO (permintaan Fillian 18 Des):
 * 1) jenis barang → 2) merk → 3) gudang (CGA1 → CGA2 → CGA3) → 4) kode aset terbesar dulu (Z–A).
 */
export function urutKKSO<T extends Pick<SoItemRow, "jenis" | "merk" | "gudang" | "kode_asset">>(items: T[]): T[] {
  return items.slice().sort((a, b) =>
    banding(kunci(a.jenis), kunci(b.jenis))
    || banding(kunci(a.merk), kunci(b.merk))
    || urutGudang(a.gudang) - urutGudang(b.gudang)
    || b.kode_asset.localeCompare(a.kode_asset, "en", { numeric: true }));
}

export interface SummaryMerk { merk: string; unit: number }
export interface SummaryJenis { jenis: string; total: number; merk: SummaryMerk[] }
export interface SummaryGudang { gudang: string; total: number; jenis: SummaryJenis[] }

/**
 * Lembar Summary KKSO: jumlah aset per gudang → jenis barang → merk (1 kode aset = 1 unit).
 * Jenis & merk digabung tanpa beda huruf besar/kecil (ditampilkan huruf besar), urutan sama dengan urutKKSO.
 * `gudangWajib` = gudang yang tetap ditampilkan walau kosong (mis. sesi "SEMUA" → CGA1, CGA2, CGA3).
 */
export function summaryPerGudang(
  items: Pick<SoItemRow, "jenis" | "merk" | "gudang" | "kode_asset">[], gudangWajib: string[] = [],
): SummaryGudang[] {
  const peta = new Map<string, Map<string, Map<string, number>>>();
  for (const g of gudangWajib) peta.set(kunci(g), new Map());
  for (const it of urutKKSO(items)) {
    const g = kunci(it.gudang) || "-";
    const j = kunci(it.jenis) || "(TANPA JENIS)";
    const m = kunci(it.merk) || "(TANPA MERK)";
    if (!peta.has(g)) peta.set(g, new Map());
    const pj = peta.get(g)!;
    if (!pj.has(j)) pj.set(j, new Map());
    const pm = pj.get(j)!;
    pm.set(m, (pm.get(m) ?? 0) + 1);
  }
  return [...peta.entries()]
    .sort((a, b) => urutGudang(a[0]) - urutGudang(b[0]) || a[0].localeCompare(b[0]))
    .map(([gudang, pj]) => {
      const jenis = [...pj.entries()].map(([nama, pm]) => {
        const merk = [...pm.entries()].map(([m, unit]) => ({ merk: m, unit }));
        return { jenis: nama, total: merk.reduce((n, x) => n + x.unit, 0), merk };
      });
      return { gudang, total: jenis.reduce((n, x) => n + x.total, 0), jenis };
    });
}
