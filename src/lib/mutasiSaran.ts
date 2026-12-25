// Meja Mutasi (ROADMAP 9t, revisi 11e/11g 25 Des) — saran kode aset untuk item SJ keluar yang belum ber-kode.
// Murni (tanpa I/O) supaya bisa diuji; dipakai server (src/server/modules/mutasi/meja.ts).
//
// Meniru cara Fillian memilih kode secara manual (Catatan 25 Des):
//   1. SN — item ber-SN: aset DAT yang deskripsinya memuat SN itu (huruf/angka saja, tanpa beda besar-kecil, SN ≥ 5
//      karakter). Tepat 1 aset yang bisa dipakai → itu sarannya, dari gudang mana pun (CGA1/CGA2) dan walau fisiknya
//      Rusak/Service (diberi peringatan) — barangnya memang itu.
//   2. Sejenis — selain itu, aset dengan JENIS sama, prioritas:
//        a. fisik tersedia (Baik / belum dicek) sebelum Rusak / Service;
//        b. gudang sesuai kondisi: BARU → CGA1, BEKAS → CGA2; gudang lain hanya bila yang sesuai habis;
//        c. merk sama dengan di SJ (bila diisi) sebelum merk lain;
//        d. fisik Baik sebelum belum dicek;
//        e. kode aset terkecil dulu (aset paling lama).
//   11g (bug Gun Scanner 25 Des): a–c kini dibagikan BERTINGKAT untuk seluruh antrean, bukan item per item. Dulu item
//   yang lebih tua bisa "mengambil" aset yang lebih cocok untuk item lain — mis. item bekas tanpa merk menghabiskan
//   Honeywell CGA2, atau item bekas yang CGA2-nya habis mengambil CGA1 milik item baru — sehingga item baru ber-merk
//   Honeywell malah mendapat CGA2 merk lain. Sekarang: semua item dilayani dulu di tingkat terbaik (fisik tersedia ·
//   gudang sesuai · merk sama), baru tingkat berikutnya; dalam satu tingkat item ber-merk didahulukan, lalu SJ terlama.
//   Jenis & merk dibandingkan tanpa beda huruf / spasi / tanda baca ("HONEY WELL" = "Honeywell").
//   Tidak pernah disarankan: CGA3, fisik Hilang / Dipinjam / Mutasi, aset Allocated / punya Kode Tujuan / dipakai item
//   SJ lain yang belum mutasi. Satu aset hanya untuk satu item. User tetap bebas mengganti.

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
  /** 11g: alasan tidak bebas (untuk "Kenapa kode ini?"), mis. "dipakai SJ-…" / "Allocated" / "Kode Tujuan T00A" */
  ket?: string;
}

export type SaranAlasan = "sn" | "sejenis" | "sejenis_merk_beda" | "sn_terpakai" | "sn_ganda" | "kosong";
export type SaranTanda = "gudang_lain" | "fisik_cek" | "merk_beda";

export interface Saran {
  item_id: string;
  kode_asset: string | null;
  alasan: SaranAlasan;
  catatan: string;          // penjelasan singkat untuk user
  kandidat: string[];       // kode lain yang masih bisa dipilih, urut prioritas (maks. 20)
  gudang?: string;
  fisik?: FisikStatus | null;
  tanda?: SaranTanda[];
  /** jumlah aset sejenis yang bisa dipakai item ini (saran + kandidat) */
  jumlah_kandidat?: number;
}

export const norm = (s: string) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
/** Kunci jenis / merk: tanpa beda huruf, spasi & tanda baca. */
export const kunci = norm;
const same = (a: string, b: string) => kunci(a) === kunci(b);
export const gudangUntuk = (isBaru: boolean) => (isBaru ? "CGA1" : "CGA2");
export const SN_MIN = 5;
const MAX_KANDIDAT = 20;

const fisikTerlarang = (f: FisikStatus | null | undefined) => f === "hilang" || f === "dipinjam" || f === "mutasi";
const fisikCek = (f: FisikStatus | null | undefined) => f === "rusak" || f === "service";
const diCGA = (a: PoolAsset) => a.gudang === "CGA1" || a.gudang === "CGA2";
const bisaDipakai = (a: PoolAsset) => a.bebas && diCGA(a) && !fisikTerlarang(a.fisik);
const labelFisik = (f: FisikStatus | null | undefined) =>
  f ? ({ baik: "Baik", rusak: "Rusak", service: "Service", hilang: "Hilang", dipinjam: "Dipinjam", mutasi: "Mutasi" } as const)[f] : "belum dicek";
const adaMerk = (it: SaranItem) => kunci(it.merk) !== "";
const merkCocok = (a: PoolAsset, it: SaranItem) => !adaMerk(it) || same(a.merk, it.merk);

/** Tingkat (a·b·c) aset untuk item: 0..7, kecil = lebih diutamakan. */
const tingkat = (a: PoolAsset, it: SaranItem) =>
  (fisikCek(a.fisik) ? 4 : 0) + (a.gudang === gudangUntuk(it.is_baru) ? 0 : 2) + (merkCocok(a, it) ? 0 : 1);
/** Urutan dalam satu tingkat: Baik dulu, lalu kode terkecil. */
const dalamTingkat = (x: PoolAsset, y: PoolAsset) =>
  (x.fisik === "baik" ? 0 : 1) - (y.fisik === "baik" ? 0 : 1) || x.kode_asset.localeCompare(y.kode_asset);
/** Urutan penuh prioritas untuk satu item (kandidat & diagnosa). */
export const urutUntuk = (it: SaranItem) => (x: PoolAsset, y: PoolAsset) => tingkat(x, it) - tingkat(y, it) || dalamTingkat(x, y);

function tandaUntuk(a: PoolAsset, it: SaranItem, denganMerk = true): SaranTanda[] {
  const t: SaranTanda[] = [];
  if (a.gudang !== gudangUntuk(it.is_baru)) t.push("gudang_lain");
  if (fisikCek(a.fisik)) t.push("fisik_cek");
  if (denganMerk && adaMerk(it) && !same(a.merk, it.merk)) t.push("merk_beda");
  return t;
}

function jelaskan(a: PoolAsset, it: SaranItem, n: number): string {
  const g = gudangUntuk(it.is_baru);
  const bagian = [
    `${it.jenis || "aset"} ${a.gudang}${a.gudang === g ? ` (sesuai: ${it.is_baru ? "baru" : "bekas"})` : ` — ${g} habis`}`,
    `fisik ${labelFisik(a.fisik)}${fisikCek(a.fisik) ? " — cek dulu, mungkin sudah selesai service" : ""}`,
    adaMerk(it) && !same(a.merk, it.merk) ? `merk ${it.merk} tidak ada, dipilih ${a.merk || "merk lain"}` : "",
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

  // 2) sejenis — dibagikan bertingkat untuk seluruh antrean
  const perlu = items.filter((it) => !out.has(it.item_id) || out.get(it.item_id)!.alasan === "sn_terpakai");
  const calonOf = new Map<string, PoolAsset[]>();
  for (const it of perlu) calonOf.set(it.item_id, sorted.filter((a) => bisaDipakai(a) && same(a.jenis, it.jenis)));
  // item ber-merk dulu (supaya merk yang diminta tidak dihabiskan item tanpa merk), lalu urutan antrean (SJ terlama)
  const giliran = perlu.map((it, i) => ({ it, i })).sort((x, y) => Number(!adaMerk(x.it)) - Number(!adaMerk(y.it)) || x.i - y.i).map((x) => x.it);
  const pick = new Map<string, PoolAsset>();
  for (let t = 0; t < 8; t++) {
    for (const it of giliran) {
      if (pick.has(it.item_id)) continue;
      const a = calonOf.get(it.item_id)!.filter((x) => !dipakai.has(x.kode_asset) && tingkat(x, it) === t).sort(dalamTingkat)[0];
      if (a) { pick.set(it.item_id, a); dipakai.add(a.kode_asset); }
    }
  }

  for (const it of perlu) {
    const prev = out.get(it.item_id);
    const p = pick.get(it.item_id);
    if (!p) {
      out.set(it.item_id, {
        item_id: it.item_id, kode_asset: null, alasan: prev?.alasan ?? "kosong",
        catatan: prev?.catatan ?? `Tidak ada ${it.jenis || "aset"} yang bisa dipakai di CGA1 / CGA2`, kandidat: [], jumlah_kandidat: 0,
      });
      continue;
    }
    // kandidat = aset sejenis yang masih bebas setelah semua item mendapat bagian, urut prioritas item ini
    const sisa = calonOf.get(it.item_id)!.filter((x) => !dipakai.has(x.kode_asset)).sort(urutUntuk(it));
    const tanda = tandaUntuk(p, it);
    out.set(it.item_id, {
      item_id: it.item_id,
      kode_asset: p.kode_asset,
      alasan: tanda.includes("merk_beda") ? "sejenis_merk_beda" : "sejenis",
      gudang: p.gudang, fisik: p.fisik ?? null, tanda, jumlah_kandidat: sisa.length + 1,
      catatan: (prev ? prev.catatan + "; " : "") + jelaskan(p, it, sisa.length + 1),
      kandidat: sisa.slice(0, MAX_KANDIDAT).map((a) => a.kode_asset),
    });
  }

  return items.map((it) => out.get(it.item_id) ?? { item_id: it.item_id, kode_asset: null, alasan: "kosong", catatan: "Tidak ada saran", kandidat: [] });
}

// ── 11g: "Kenapa kode ini?" — rincian semua aset sejenis untuk satu item ─────────────────────────────────────────────
export type StatusDiagnosa = "saran" | "kandidat" | "item_lain" | "tidak_bebas" | "fisik" | "cga3" | "di_luar_cga" | "jenis_beda";
export interface BarisDiagnosa {
  kode_asset: string; deskripsi: string; jenis: string; merk: string; gudang: string; fisik: FisikStatus | null;
  status: StatusDiagnosa; info: string;
}
export interface Diagnosa {
  item: SaranItem;
  ringkas: { gudang: string; total: number; bisa: number; item_lain: number; tidak_bebas: number; fisik: number }[];
  merk_diminta: { gudang: string; total: number; bisa: number }[];
  baris: BarisDiagnosa[];
  jenis_beda: number;
}

/**
 * Rincian untuk satu item: setiap aset dengan jenis sama (CGA1/CGA2/CGA3) beserta statusnya, plus aset yang deskripsinya
 * tampak sejenis tapi jenis di DAT berbeda (salah klasifikasi → tidak pernah ikut disarankan).
 * `saranSemua` = hasil buildSaran seluruh antrean (untuk tahu aset mana yang sudah dibagikan ke item lain).
 */
export function diagnosa(it: SaranItem, pool: PoolAsset[], saranSemua: Saran[], labelItem: (itemId: string) => string): Diagnosa {
  const milik = new Map<string, string>();
  for (const s of saranSemua) if (s.kode_asset) milik.set(s.kode_asset, s.item_id);
  const sejenis = pool.filter((a) => same(a.jenis, it.jenis));
  const baris: BarisDiagnosa[] = sejenis.map((a) => {
    const dasar = { kode_asset: a.kode_asset, deskripsi: a.deskripsi, jenis: a.jenis, merk: a.merk, gudang: a.gudang, fisik: a.fisik ?? null };
    if (a.gudang === "CGA3") return { ...dasar, status: "cga3" as const, info: "CGA3 (calon pemusnahan) — tidak disarankan" };
    if (!diCGA(a)) return { ...dasar, status: "di_luar_cga" as const, info: `Lokasi DAT "${a.gudang || "?"}" — bukan CGA1/CGA2` };
    if (!a.bebas) return { ...dasar, status: "tidak_bebas" as const, info: a.ket || "Tidak bebas" };
    if (fisikTerlarang(a.fisik)) return { ...dasar, status: "fisik" as const, info: `Fisik ${labelFisik(a.fisik)} — tidak disarankan` };
    const pemilik = milik.get(a.kode_asset);
    if (pemilik === it.item_id) return { ...dasar, status: "saran" as const, info: "Saran untuk item ini" };
    if (pemilik) return { ...dasar, status: "item_lain" as const, info: `Disarankan ke ${labelItem(pemilik)}` };
    return { ...dasar, status: "kandidat" as const, info: fisikCek(a.fisik) ? `Bisa dipakai — fisik ${labelFisik(a.fisik)}, cek dulu` : "Bisa dipakai" };
  });
  const urut = urutUntuk(it);
  const rank: Record<StatusDiagnosa, number> = { saran: 0, kandidat: 1, item_lain: 2, tidak_bebas: 3, fisik: 4, cga3: 5, di_luar_cga: 6, jenis_beda: 7 };
  const byKode = new Map(pool.map((a) => [a.kode_asset, a]));
  baris.sort((x, y) => rank[x.status] - rank[y.status] || urut(byKode.get(x.kode_asset)!, byKode.get(y.kode_asset)!));

  // aset yang deskripsinya memuat nama jenis item (atau semua kata ≥ 3 huruf-nya) tapi jenis DAT-nya lain
  const kataJenis = (it.jenis ?? "").toUpperCase().split(/[^A-Z0-9]+/).filter((w) => w.length >= 3);
  const mirip = kataJenis.length === 0 ? [] : pool.filter((a) => !same(a.jenis, it.jenis) && (a.gudang === "CGA1" || a.gudang === "CGA2")
    && (norm(a.deskripsi).includes(kunci(it.jenis)) || kataJenis.every((w) => a.deskripsi.toUpperCase().includes(w))));
  for (const a of mirip.sort((x, y) => x.kode_asset.localeCompare(y.kode_asset)).slice(0, 50)) {
    baris.push({ kode_asset: a.kode_asset, deskripsi: a.deskripsi, jenis: a.jenis, merk: a.merk, gudang: a.gudang, fisik: a.fisik ?? null,
      status: "jenis_beda", info: `Jenis di DAT "${a.jenis || "kosong"}" ≠ "${it.jenis}" — tidak ikut disarankan (perbaiki jenisnya di Kelola Data)` });
  }

  const ringkas = ["CGA1", "CGA2"].map((g) => {
    const b = baris.filter((x) => x.gudang === g && x.status !== "jenis_beda");
    return {
      gudang: g, total: b.length,
      bisa: b.filter((x) => x.status === "saran" || x.status === "kandidat").length,
      item_lain: b.filter((x) => x.status === "item_lain").length,
      tidak_bebas: b.filter((x) => x.status === "tidak_bebas").length,
      fisik: b.filter((x) => x.status === "fisik").length,
    };
  });
  const merk_diminta = !adaMerk(it) ? [] : ["CGA1", "CGA2"].map((g) => {
    const b = baris.filter((x) => x.gudang === g && x.status !== "jenis_beda" && same(x.merk, it.merk));
    return { gudang: g, total: b.length, bisa: b.filter((x) => x.status === "saran" || x.status === "kandidat").length };
  });
  return { item: it, ringkas, merk_diminta, baris, jenis_beda: mirip.length };
}
