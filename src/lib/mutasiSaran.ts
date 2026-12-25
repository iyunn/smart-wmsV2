// Meja Mutasi (ROADMAP 9t, revisi 11e 25 Des) — saran kode aset untuk item SJ keluar yang belum ber-kode.
// Murni (tanpa I/O) supaya bisa diuji; dipakai server (src/server/modules/mutasi/meja.ts).
//
// Meniru cara Fillian memilih kode secara manual (Catatan 25 Des):
//   1. SN — item ber-SN: aset DAT yang deskripsinya memuat SN itu (huruf/angka saja, tanpa beda besar-kecil, SN ≥ 5
//      karakter). Tepat 1 aset yang bisa dipakai → itu sarannya, dari gudang mana pun (CGA1/CGA2) dan walau fisiknya
//      Rusak/Service (diberi peringatan) — barangnya memang itu.
//   2. Sejenis — selain itu, aset dengan JENIS sama dipilih dengan urutan prioritas:
//        a. fisik tersedia (Baik / belum dicek) sebelum Rusak / Service (bisa saja sudah selesai service tapi
//           Data Fisik lupa diubah → tetap disarankan paling akhir, dengan peringatan);
//        b. gudang sesuai kondisi: barang BARU → CGA1, BEKAS → CGA2; gudang lain hanya bila yang sesuai habis (diberi tanda);
//        c. merk sama dengan di SJ (bila diisi) sebelum merk lain;
//        d. fisik Baik sebelum belum dicek;
//        e. kode aset terkecil dulu (aset paling lama).
//   Tidak pernah disarankan: CGA3 (calon pemusnahan), fisik Hilang / Dipinjam / Mutasi, aset Allocated / punya
//   Kode Tujuan / dipakai item SJ lain yang belum mutasi. Satu aset hanya untuk satu item. User tetap bebas mengganti.

import type { FisikStatus } from "./fisik";

export interface SaranItem {
  item_id: string;
  jenis: string;
  merk: string;
  serial_number: string;
  is_baru: boolean;
}

export interface PoolAsset {
  kode_asset: string;
  deskripsi: string;
  jenis: string;
  merk: string;
  gudang: string;    // CGA1 / CGA2 / CGA3 (dari kolom toko DAT)
  /** tidak Allocated, tidak dipakai item SJ aktif, tanpa Kode Tujuan (status fisik dinilai terpisah) */
  bebas: boolean;
  /** status Data Fisik; null = belum pernah dicek */
  fisik?: FisikStatus | null;
}

export type SaranAlasan = "sn" | "sejenis" | "sejenis_merk_beda" | "sn_terpakai" | "sn_ganda" | "kosong";

export interface Saran {
  item_id: string;
  kode_asset: string | null;
  alasan: SaranAlasan;
  catatan: string;          // penjelasan singkat untuk user
  kandidat: string[];       // kode lain yang bisa dipilih, urut prioritas (maks. 20)
  /** gudang & fisik aset yang disarankan */
  gudang?: string;
  fisik?: FisikStatus | null;
  /** tanda yang perlu dicek user: "gudang_lain" | "fisik_cek" | "merk_beda" */
  tanda?: SaranTanda[];
  /** jumlah aset sejenis yang bisa dipilih untuk item ini (sebelum disarankan) */
  jumlah_kandidat?: number;
}
export type SaranTanda = "gudang_lain" | "fisik_cek" | "merk_beda";

export const norm = (s: string) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const same = (a: string, b: string) => (a ?? "").trim().toUpperCase() === (b ?? "").trim().toUpperCase();
export const gudangUntuk = (isBaru: boolean) => (isBaru ? "CGA1" : "CGA2");
export const SN_MIN = 5;
const MAX_KANDIDAT = 20;

/** Fisik yang membuat aset tidak boleh disarankan sama sekali. */
const fisikTerlarang = (f: FisikStatus | null | undefined) => f === "hilang" || f === "dipinjam" || f === "mutasi";
const fisikCek = (f: FisikStatus | null | undefined) => f === "rusak" || f === "service";
const bisaDipakai = (a: PoolAsset) => a.bebas && (a.gudang === "CGA1" || a.gudang === "CGA2") && !fisikTerlarang(a.fisik);
const labelFisik = (f: FisikStatus | null | undefined) =>
  f ? ({ baik: "Baik", rusak: "Rusak", service: "Service", hilang: "Hilang", dipinjam: "Dipinjam", mutasi: "Mutasi" } as const)[f] : "belum dicek";

/** Kunci urut prioritas (kecil = lebih diutamakan) untuk satu item. */
function skor(a: PoolAsset, it: SaranItem): [number, number, number, number, string] {
  return [
    fisikCek(a.fisik) ? 1 : 0,                                  // a. tersedia dulu
    a.gudang === gudangUntuk(it.is_baru) ? 0 : 1,               // b. gudang sesuai baru/bekas
    !it.merk.trim() || same(a.merk, it.merk) ? 0 : 1,           // c. merk sama
    a.fisik === "baik" ? 0 : 1,                                  // d. Baik sebelum belum dicek
    a.kode_asset,                                                // e. kode terkecil
  ];
}
const banding = (x: ReturnType<typeof skor>, y: ReturnType<typeof skor>) => {
  for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return (x[i] as number) - (y[i] as number);
  return (x[4] as string).localeCompare(y[4] as string);
};

function tandaUntuk(a: PoolAsset, it: SaranItem, denganMerk = true): SaranTanda[] {
  const t: SaranTanda[] = [];
  if (a.gudang !== gudangUntuk(it.is_baru)) t.push("gudang_lain");
  if (fisikCek(a.fisik)) t.push("fisik_cek");
  if (denganMerk && it.merk.trim() && !same(a.merk, it.merk)) t.push("merk_beda");
  return t;
}

function jelaskan(a: PoolAsset, it: SaranItem, n: number): string {
  const g = gudangUntuk(it.is_baru);
  const bagian = [
    `${it.jenis || "aset"} ${a.gudang}${a.gudang === g ? ` (sesuai: ${it.is_baru ? "baru" : "bekas"})` : ` — ${g} habis`}`,
    `fisik ${labelFisik(a.fisik)}${fisikCek(a.fisik) ? " — cek dulu, mungkin sudah selesai service" : ""}`,
    it.merk.trim() && !same(a.merk, it.merk) ? `merk ${it.merk} tidak ada, dipilih ${a.merk || "merk lain"}` : "",
    `kode terlama dari ${n} pilihan`,
  ];
  return bagian.filter(Boolean).join(" · ");
}

export function buildSaran(items: SaranItem[], pool: PoolAsset[]): Saran[] {
  const sorted = pool.slice().sort((a, b) => a.kode_asset.localeCompare(b.kode_asset));
  const dipakai = new Set<string>();       // sudah disarankan ke item lain di putaran ini
  const out = new Map<string, Saran>();

  // 1) SN
  for (const it of items) {
    const sn = norm(it.serial_number);
    if (sn.length < SN_MIN) continue;
    const hits = sorted.filter((a) => norm(a.deskripsi).includes(sn));
    if (hits.length === 0) continue;
    const ok = hits.filter((a) => bisaDipakai(a) && !dipakai.has(a.kode_asset));
    if (ok.length === 1) {
      const a = ok[0];
      dipakai.add(a.kode_asset);
      const tanda = tandaUntuk(a, it, false).filter((t) => t === "fisik_cek");
      out.set(it.item_id, {
        item_id: it.item_id, kode_asset: a.kode_asset, alasan: "sn", gudang: a.gudang, fisik: a.fisik ?? null, tanda, jumlah_kandidat: 1,
        catatan: `SN ${it.serial_number.trim()} ditemukan di deskripsi DAT · ${a.gudang} · fisik ${labelFisik(a.fisik)}${tanda.length ? " — cek dulu" : ""}`,
        kandidat: [],
      });
    } else if (ok.length > 1) {
      out.set(it.item_id, { item_id: it.item_id, kode_asset: null, alasan: "sn_ganda", catatan: `SN cocok dengan ${ok.length} aset — pilih sendiri`, kandidat: ok.slice(0, MAX_KANDIDAT).map((a) => a.kode_asset) });
    } else {
      out.set(it.item_id, { item_id: it.item_id, kode_asset: null, alasan: "sn_terpakai", catatan: `SN cocok dengan ${hits.map((h) => h.kode_asset).join(", ")} tapi sudah terpakai / di CGA3 / fisik tidak tersedia`, kandidat: [] });
    }
  }

  // 2) sejenis, urut prioritas
  for (const it of items) {
    if (out.has(it.item_id) && out.get(it.item_id)!.alasan !== "sn_terpakai") continue;
    const calon = sorted.filter((a) => bisaDipakai(a) && same(a.jenis, it.jenis) && !dipakai.has(a.kode_asset))
      .map((a) => ({ a, k: skor(a, it) }))
      .sort((x, y) => banding(x.k, y.k))
      .map((x) => x.a);
    const prev = out.get(it.item_id);
    if (calon.length === 0) {
      out.set(it.item_id, {
        item_id: it.item_id, kode_asset: null, alasan: prev?.alasan ?? "kosong",
        catatan: prev?.catatan ?? `Tidak ada ${it.jenis || "aset"} yang bisa dipakai di CGA1 / CGA2`, kandidat: [], jumlah_kandidat: 0,
      });
      continue;
    }
    const pick = calon[0];
    dipakai.add(pick.kode_asset);
    const tanda = tandaUntuk(pick, it);
    out.set(it.item_id, {
      item_id: it.item_id,
      kode_asset: pick.kode_asset,
      alasan: tanda.includes("merk_beda") ? "sejenis_merk_beda" : "sejenis",
      gudang: pick.gudang, fisik: pick.fisik ?? null, tanda, jumlah_kandidat: calon.length,
      catatan: (prev ? prev.catatan + "; " : "") + jelaskan(pick, it, calon.length),
      kandidat: calon.slice(1, MAX_KANDIDAT + 1).map((a) => a.kode_asset),
    });
  }

  return items.map((it) => out.get(it.item_id) ?? { item_id: it.item_id, kode_asset: null, alasan: "kosong", catatan: "Tidak ada saran", kandidat: [] });
}
