// ══════════════════════════════════════════════════════════════════════════
// Filter Monitoring DAT — dipakai halaman /monitoring (tabel, Export Excel) DAN server
// (Export PDF /api/reports/dat-summary), supaya PDF selalu berisi data yang sama dengan
// yang tampil di layar. Murni (tanpa React / database) — diuji di monitoringFilter.test.ts.
//
// Flag: tag "kolom: kata" dengan logika AND antar tag (cocok bila kolom MENGANDUNG kata,
// tanpa beda huruf besar/kecil). Selain lewat dropdown kolom, flag bisa diketik langsung:
//   jenis:printer ink jet;merk:canon   → 2 flag: Jenis "printer ink jet" + Merk "canon"
//
// Kolom Fisik / Lokasi berasal dari Data Fisik (asset_fisik). Flag "fisik:" cocok dengan kode satu huruf
// (fisik:d = Dipinjam) atau nama status (fisik:baik, fisik:belum); ada juga filter chip Fisik tersendiri.
// ══════════════════════════════════════════════════════════════════════════

import { FISIK_LABEL, FISIK_STATUS, type FisikStatus } from "./fisik";
import { cocokSemua } from "./filterKolom";
import { tglPendekWib } from "./dates";

export type CostCenter = "ALL" | "CGA1" | "CGA2" | "CGA3";
export type SearchField = "all" | "jenis" | "merk" | "kode_asset" | "kategori_oracle" | "deskripsi" | "invoice_number" | "catatan" | "kode_tujuan" | "fisik" | "lokasi";
/** Filter chip Fisik: semua / belum dicek / satu status. */
export type FisikFilter = "all" | "belum" | FisikStatus;
export const FISIK_FILTERS: readonly FisikFilter[] = ["all", "belum", ...FISIK_STATUS];
export type TagField = Exclude<SearchField, "all">;

export interface FilterTag { field: TagField; value: string }

export const TAG_FIELDS: readonly TagField[] = ["jenis", "merk", "kode_asset", "kategori_oracle", "deskripsi", "invoice_number", "catatan", "kode_tujuan", "fisik", "lokasi"];

export const FIELD_LABEL: Record<SearchField, string> = {
  all:             "Semua Kolom",
  jenis:           "Jenis",
  merk:            "Merk",
  kode_asset:      "Kode Aset",
  kategori_oracle: "Kategori",
  deskripsi:       "Deskripsi",
  invoice_number:  "Invoice Number",
  catatan:         "Catatan",
  kode_tujuan:     "Kode Tujuan",
  fisik:           "Fisik",
  lokasi:          "Lokasi",
};

/** Nama kolom yang dikenali saat flag diketik (huruf kecil, spasi/strip/garis bawah disamakan). */
const FIELD_ALIASES: Record<string, TagField> = {
  jenis: "jenis",
  merk: "merk", merek: "merk",
  kode: "kode_asset", kodeaset: "kode_asset", kodeasset: "kode_asset", aset: "kode_asset",
  kategori: "kategori_oracle", kategorioracle: "kategori_oracle",
  deskripsi: "deskripsi", desk: "deskripsi", desc: "deskripsi",
  invoice: "invoice_number", invoicenumber: "invoice_number", noinvoice: "invoice_number",
  catatan: "catatan", note: "catatan",
  tujuan: "kode_tujuan", kodetujuan: "kode_tujuan",
  fisik: "fisik", kondisi: "fisik", status: "fisik",
  lokasi: "lokasi", rak: "lokasi",
};

export function fieldFromAlias(raw: string): TagField | null {
  return FIELD_ALIASES[raw.toLowerCase().replace(/[\s_-]+/g, "")] ?? null;
}

export interface ParsedQuery {
  /** Flag yang terbentuk dari bagian "kolom:kata" (dan bagian polos bila fallbackField bukan "all") */
  tags: FilterTag[];
  /** Sisa teks polos (hanya bila fallbackField = "all") → pencarian semua kolom */
  rest: string;
  /** Ada minimal satu bagian "kolom:kata" yang dikenali */
  hasFlags: boolean;
}

/**
 * Pecah teks pencarian menjadi flag. Pemisah antar bagian: ";".
 *   "jenis:printer ink jet;merk:canon" → [jenis printer ink jet, merk canon]
 *   "canon" (fallbackField "merk")     → [merk canon]                 (perilaku lama dropdown)
 *   "jenis:cpu;intel" (fallback "all") → [jenis cpu] + rest "intel"
 * Nama kolom tak dikenal ("warna:merah") dianggap teks biasa — titik dua bisa ada di isi data.
 */
export function parseFlagQuery(text: string, fallbackField: SearchField): ParsedQuery {
  const tags: FilterTag[] = [];
  const rest: string[] = [];
  let hasFlags = false;
  for (const part of text.split(";")) {
    const seg = part.trim().replace(/\s+/g, " ");
    if (!seg) continue;
    const m = seg.match(/^([^:]{1,30}):(.*)$/);
    const field = m ? fieldFromAlias(m[1].trim()) : null;
    if (m && field) {
      hasFlags = true;
      const value = m[2].trim();
      if (value) tags.push({ field, value });
    } else if (fallbackField !== "all") {
      tags.push({ field: fallbackField, value: seg });
    } else {
      rest.push(seg);
    }
  }
  return { tags: dedupeTags(tags), rest: rest.join(" "), hasFlags };
}

export function sameTag(a: FilterTag, b: FilterTag): boolean {
  return a.field === b.field && a.value.toLowerCase() === b.value.toLowerCase();
}

export function dedupeTags(tags: FilterTag[]): FilterTag[] {
  return tags.filter((t, i) => tags.findIndex((u) => sameTag(t, u)) === i);
}

// ── Filter ────────────────────────────────────────────────────────────────
export interface FilterableAsset {
  toko: string;
  jenis: string;
  merk: string;
  kode_asset: string;
  kategori_oracle: string;
  deskripsi: string;
  invoice_number: string;
  catatan: string;
  /** Toko tujuan dari SJ keluar terakhir (Rekap Alokasi); "" = belum dialokasikan */
  kode_tujuan: string;
  nama_tujuan: string;
  /** Status Data Fisik; null = belum dicek */
  fisik?: FisikStatus | null;
  /** Lokasi Data Fisik */
  lokasi?: string;
  tanggal_dokumen?: string;
  /** Data Fisik terakhir diperbarui (ISO) — kolom Last Update */
  fisik_updated_at?: string | null;
}

/**
 * Filter per kolom (judul tabel Monitoring DAT, sama dengan Rekap Alokasi — src/lib/filterKolom.ts): DAN antar kolom,
 * koma = ATAU, awalan "=" = sama persis. Dipakai layar, Export Excel & Export PDF (server).
 */
export const KOLOM_MON = ["kategori", "jenis", "merk", "cga", "kode_asset", "kode_tujuan", "deskripsi", "invoice", "tgl_dokumen",
  "catatan", "fisik", "lokasi", "last_update"] as const;
export type KolomMon = (typeof KOLOM_MON)[number];
export const KOLOM_MON_LABEL: Record<KolomMon, string> = {
  kategori: "Kat.", jenis: "Jenis", merk: "Merk", cga: "CGA", kode_asset: "Kode Aset", kode_tujuan: "Kode Tujuan", deskripsi: "Deskripsi",
  invoice: "Invoice No.", tgl_dokumen: "Tgl Dokumen", catatan: "Catatan", fisik: "Fisik", lokasi: "Lokasi", last_update: "Last Update",
};
function nilaiKolom<T extends FilterableAsset>(a: T, k: KolomMon, catatanOf: (a: T) => string): string {
  switch (k) {
    case "kategori":    return a.kategori_oracle;
    case "jenis":       return a.jenis;
    case "merk":        return a.merk;
    case "cga":         return extractCGACode(a.toko);
    case "kode_asset":  return a.kode_asset;
    case "kode_tujuan": return `${a.kode_tujuan} ${a.nama_tujuan}`;
    case "deskripsi":   return a.deskripsi;
    case "invoice":     return a.invoice_number;
    case "tgl_dokumen": return a.tanggal_dokumen ?? "";
    case "catatan":     return catatanOf(a);
    case "fisik":       return fisikTeks(a.fisik);
    case "lokasi":      return a.lokasi ?? "";
    case "last_update": return a.fisik_updated_at ? `${tglPendekWib(a.fisik_updated_at)} ${a.fisik_updated_at.slice(0, 10)}` : "";
  }
}

export interface MonitoringFilters {
  costCenter: CostCenter;
  quickSearch: string;
  tags: FilterTag[];
  /** Filter chip Fisik (bawaan "all") */
  fisik?: FisikFilter;
  /** Filter per kolom (judul tabel) */
  kolom?: Partial<Record<KolomMon, string>>;
}

/** Teks status fisik untuk pencarian, mis. "B Baik" / "Belum dicek". */
export const fisikTeks = (s: FisikStatus | null | undefined) =>
  s ? `${FISIK_LABEL[s].kode} ${FISIK_LABEL[s].label}` : FISIK_LABEL.belum.label;

/** "d" → Dipinjam (kode persis); selain itu cocok bila nama status mengandung kata ("baik", "belum"). */
export function cocokFisik(s: FisikStatus | null | undefined, kata: string): boolean {
  const v = kata.trim().toLowerCase();
  if (!v) return true;
  if (v.length === 1) return !!s && FISIK_LABEL[s].kode.toLowerCase() === v;
  return (s ? FISIK_LABEL[s].label : FISIK_LABEL.belum.label).toLowerCase().includes(v);
}

/** "CGA1 – CADANGAN GENERAL AFFAIRS 1" → "CGA1" */
export function extractCGACode(toko: string): string {
  const match = toko.match(/CGA\d/i);
  return match ? match[0].toUpperCase() : toko;
}

/**
 * Filter yang sama untuk layar & PDF. `catatanOf` = catatan terbaru (halaman memakai catatan yang
 * baru disimpan sebelum data dimuat ulang).
 */
export function filterAssets<T extends FilterableAsset>(
  assets: T[],
  f: MonitoringFilters,
  catatanOf: (a: T) => string = (a) => a.catatan,
): T[] {
  let result = assets;
  if (f.costCenter !== "ALL") result = result.filter((a) => extractCGACode(a.toko) === f.costCenter);
  if (f.fisik && f.fisik !== "all") {
    const want = f.fisik;
    result = result.filter((a) => (want === "belum" ? !a.fisik : a.fisik === want));
  }

  const q = f.quickSearch.toLowerCase().trim();
  if (q) {
    result = result.filter((a) =>
      a.jenis.toLowerCase().includes(q) ||
      a.merk.toLowerCase().includes(q) ||
      a.kode_asset.toLowerCase().includes(q) ||
      a.kategori_oracle.toLowerCase().includes(q) ||
      a.deskripsi.toLowerCase().includes(q) ||
      a.invoice_number.toLowerCase().includes(q) ||
      catatanOf(a).toLowerCase().includes(q) ||
      a.kode_tujuan.toLowerCase().includes(q) ||
      (a.lokasi ?? "").toLowerCase().includes(q),
    );
  }

  if (f.tags.length > 0) {
    result = result.filter((a) =>
      f.tags.every((tag) => {
        const v = tag.value.toLowerCase();
        if (tag.field === "fisik") return cocokFisik(a.fisik, v);
        if (tag.field === "lokasi") return (a.lokasi ?? "").toLowerCase().includes(v);
        // Kode Tujuan cocok dengan kode ATAU nama toko ("tujuan:T001" / "tujuan:sentosa")
        const col = tag.field === "catatan" ? catatanOf(a)
          : tag.field === "kode_tujuan" ? `${a.kode_tujuan} ${a.nama_tujuan}` : a[tag.field];
        return col.toLowerCase().includes(v);
      }),
    );
  }

  if (f.kolom && Object.values(f.kolom).some((v) => v?.trim())) {
    const kolom = f.kolom;
    result = result.filter((a) => cocokSemua<KolomMon>((k) => nilaiKolom(a, k, catatanOf), kolom));
  }
  return result;
}

/** Ringkasan filter untuk judul PDF / nama file. Kosong = tanpa filter. */
export function describeFilters(f: MonitoringFilters): string {
  const parts: string[] = [];
  if (f.costCenter !== "ALL") parts.push(f.costCenter);
  if (f.fisik && f.fisik !== "all") parts.push(`Fisik: ${FISIK_LABEL[f.fisik].label}`);
  if (f.quickSearch.trim()) parts.push(`Cari "${f.quickSearch.trim()}"`);
  for (const t of f.tags) parts.push(`${FIELD_LABEL[t.field]}: ${t.value}`);
  for (const [k, v] of Object.entries(f.kolom ?? {}) as [KolomMon, string | undefined][]) if (v?.trim()) parts.push(`${KOLOM_MON_LABEL[k]}: ${v.trim()}`);
  return parts.join(" · ");
}
