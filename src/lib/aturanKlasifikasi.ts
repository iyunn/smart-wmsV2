// Tahap 13b — urutan aturan klasifikasi + pratinjau dampak + usulan aturan suku cadang. Murni supaya bisa diuji.
//
// Mesin klasifikasi TETAP src/lib/classifier.ts (aturan pertama yang cocok menang). Yang berubah hanya URUTAN daftar
// aturan yang diberikan ke mesin:
//   1. aturan bertanda suku_cadang dulu (selalu menang atas aturan barang biasa — mis. KOMPRESSOR atas COOLER 2 PINTU);
//   2. lalu prioritas (kecil dulu; diisi migrasi 0025 sama persis dengan urutan lama created_at, id);
//   3. lalu created_at, id (penentu tetap).
// Hasil 13a (data kantor): "yang paling spesifik menang" SALAH untuk suku cadang vs barang induk, jadi tidak dipakai.
import type { KeywordRule } from "./reviewTypes";
import { NO_MERK_VALUE, classifyAsset, normalizeText } from "./classifier";

export interface Aturan extends KeywordRule { id: string; created_at: string; prioritas: number | null; suku_cadang: boolean }
export interface AsetKlas { kode_asset: string; deskripsi: string; jenis?: string; merk?: string }

export function urutkanAturan<T extends Aturan>(rules: T[]): T[] {
  return rules.slice().sort((a, b) =>
    Number(b.suku_cadang) - Number(a.suku_cadang)
    || (a.prioritas ?? Number.MAX_SAFE_INTEGER) - (b.prioritas ?? Number.MAX_SAFE_INTEGER)
    || (a.created_at || "\uffff").localeCompare(b.created_at || "\uffff")
    || a.id.localeCompare(b.id));
}

/** Aturan jenis/merk mana yang menang untuk satu deskripsi + semua aturan jenis yang cocok (urut). Sama persis dengan classifyAsset. */
export function jejak(deskripsi: string, urut: Aturan[]) {
  const cari = ` ${normalizeText(deskripsi)} `;
  const cocokJenis: Aturan[] = [];
  let jenis: Aturan | null = null, merk: Aturan | null = null;
  for (const r of urut) {
    if (r.rule_type === "no_merk") continue;
    if (!cari.includes(` ${normalizeText(r.keyword)} `)) continue;
    if (r.rule_type === "jenis") { cocokJenis.push(r); if (!jenis) jenis = r; }
    else if (r.rule_type === "merk" && !merk) merk = r;
  }
  return { jenis, merk, cocokJenis };
}

export interface Perubahan { kolom: "jenis" | "merk"; dari: string; ke: string; jumlah: number; contoh: { kode_asset: string; deskripsi: string }[] }

export function kelompokkan(baris: { kode_asset: string; deskripsi: string; kolom: "jenis" | "merk"; dari: string; ke: string }[], contoh = 5): Perubahan[] {
  const m = new Map<string, Perubahan>();
  for (const b of baris) {
    const k = `${b.kolom}\u0000${b.dari}\u0000${b.ke}`;
    if (!m.has(k)) m.set(k, { kolom: b.kolom, dari: b.dari, ke: b.ke, jumlah: 0, contoh: [] });
    const p = m.get(k)!; p.jumlah++;
    if (p.contoh.length < contoh) p.contoh.push({ kode_asset: b.kode_asset, deskripsi: b.deskripsi });
  }
  return [...m.values()].sort((a, b) => b.jumlah - a.jumlah || a.kolom.localeCompare(b.kolom) || a.dari.localeCompare(b.dari));
}

/** Pratinjau: aset yang jenis/merk-nya berubah bila daftar aturan `lama` diganti `baru`. */
export function pratinjauPerubahan(lama: Aturan[], baru: Aturan[], aset: AsetKlas[]) {
  const ul = urutkanAturan(lama), ub = urutkanAturan(baru);
  const baris: Parameters<typeof kelompokkan>[0] = [];
  const kena = new Set<string>();
  for (const a of aset) {
    const r1 = classifyAsset(a.deskripsi, ul), r2 = classifyAsset(a.deskripsi, ub);
    for (const kolom of ["jenis", "merk"] as const) {
      if (r1[kolom] !== r2[kolom]) { baris.push({ kode_asset: a.kode_asset, deskripsi: a.deskripsi, kolom, dari: r1[kolom], ke: r2[kolom] }); kena.add(a.kode_asset); }
    }
  }
  return { jumlah_aset: kena.size, perubahan: kelompokkan(baris) };
}

/** Untuk satu aturan: berapa deskripsi yang cocok, dan berapa yang KALAH oleh aturan lain (siapa). */
export function kalahAturan(target: Aturan, semua: Aturan[], aset: AsetKlas[]) {
  if (target.rule_type === "no_merk") return { cocok: 0, kalah: 0, oleh: [] as { keyword: string; value: string; suku_cadang: boolean; jumlah: number }[] };
  const urut = urutkanAturan(semua);
  const kw = ` ${normalizeText(target.keyword)} `;
  let cocok = 0, kalah = 0;
  const oleh = new Map<string, { keyword: string; value: string; suku_cadang: boolean; jumlah: number }>();
  for (const a of aset) {
    if (!(` ${normalizeText(a.deskripsi)} `).includes(kw)) continue;
    cocok++;
    const j = jejak(a.deskripsi, urut);
    const menang = target.rule_type === "jenis" ? j.jenis : j.merk;
    if (menang && menang.id !== target.id && normalizeText(menang.value) !== normalizeText(target.value)) {
      kalah++;
      const o = oleh.get(menang.id) ?? { keyword: menang.keyword, value: menang.value, suku_cadang: menang.suku_cadang, jumlah: 0 };
      o.jumlah++; oleh.set(menang.id, o);
    }
  }
  return { cocok, kalah, oleh: [...oleh.values()].sort((a, b) => b.jumlah - a.jumlah).slice(0, 5) };
}

export interface UsulanSukuCadang { id: string; keyword: string; value: string; menang: number; atas: string[]; contoh: string[] }
export interface AturanMati { id: string; keyword: string; rule_type: string; value: string; cocok: number; oleh: string[] }

/**
 * Tumpang tindih aturan jenis di data: deskripsi yang cocok ≥ 2 aturan jenis dengan nilai berbeda.
 *  • usulan suku cadang = aturan (belum bertanda) yang SEKARANG menang di tumpang tindih itu → menandainya tidak mengubah
 *    hasil di sana, tetapi mengamankannya bila urutan bergeser (dihapus & dibuat ulang, aturan baru, dst.);
 *  • aturan mati = cocok dengan ≥ 1 deskripsi tetapi tidak pernah menang (selalu kalah aturan lain bernilai beda).
 */
export function analisisTumpangTindih(semua: Aturan[], aset: AsetKlas[]) {
  const urut = urutkanAturan(semua);
  const menangAtas = new Map<string, { r: Aturan; n: number; atas: Map<string, number>; contoh: string[] }>();
  const cocokN = new Map<string, number>(), menangN = new Map<string, number>();
  const dikalahkan = new Map<string, Map<string, number>>();
  for (const a of aset) {
    const cari = ` ${normalizeText(a.deskripsi)} `;
    const j = jejak(a.deskripsi, urut);
    // semua aturan (jenis & merk) yang cocok, untuk aturan mati
    for (const r of urut) {
      if (r.rule_type === "no_merk" || !cari.includes(` ${normalizeText(r.keyword)} `)) continue;
      cocokN.set(r.id, (cocokN.get(r.id) ?? 0) + 1);
      const menang = r.rule_type === "jenis" ? j.jenis : j.merk;
      if (!menang) continue;
      if (menang.id === r.id || normalizeText(menang.value) === normalizeText(r.value)) menangN.set(r.id, (menangN.get(r.id) ?? 0) + 1);
      else { const d = dikalahkan.get(r.id) ?? new Map<string, number>(); d.set(menang.keyword, (d.get(menang.keyword) ?? 0) + 1); dikalahkan.set(r.id, d); }
    }
    const kalahBeda = j.cocokJenis.filter((r) => j.jenis && normalizeText(r.value) !== normalizeText(j.jenis.value));
    if (j.jenis && kalahBeda.length) {
      const e = menangAtas.get(j.jenis.id) ?? { r: j.jenis, n: 0, atas: new Map<string, number>(), contoh: [] as string[] };
      e.n++;
      for (const k of kalahBeda) e.atas.set(k.value, (e.atas.get(k.value) ?? 0) + 1);
      if (e.contoh.length < 3) e.contoh.push(`${a.kode_asset} ${a.deskripsi}`);
      menangAtas.set(j.jenis.id, e);
    }
  }
  const usulan: UsulanSukuCadang[] = [...menangAtas.values()].filter((e) => !e.r.suku_cadang)
    .map((e) => ({ id: e.r.id, keyword: e.r.keyword, value: e.r.value, menang: e.n, atas: [...e.atas.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v).slice(0, 4), contoh: e.contoh }))
    .sort((a, b) => b.menang - a.menang);
  const mati: AturanMati[] = urut.filter((r) => r.rule_type !== "no_merk" && (cocokN.get(r.id) ?? 0) > 0 && !(menangN.get(r.id) ?? 0))
    .map((r) => ({ id: r.id, keyword: r.keyword, rule_type: r.rule_type, value: r.value, cocok: cocokN.get(r.id) ?? 0,
      oleh: [...(dikalahkan.get(r.id) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k).slice(0, 3) }));
  return { usulan, mati };
}

export { NO_MERK_VALUE };
