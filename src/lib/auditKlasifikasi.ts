// Tahap 13a — Audit Classification (hanya membaca): temuan aturan + simulasi mesin v2 terhadap aset DAT sekarang.
// Murni supaya bisa diuji; dipakai src/server/modules/classification/audit.ts.
import type { KeywordRule } from "./reviewTypes";
import { classifyAsset, normalizeText } from "./classifier";
import { classifyAssetV2, kunciNilai, siapkanRules } from "./classifierV2";

export interface RuleAudit extends KeywordRule { id: string; created_at: string }
export interface AsetAudit { kode_asset: string; deskripsi: string; jenis: string; merk: string }

export interface Perubahan {
  kolom: "jenis" | "merk";
  dari: string;
  ke: string;
  jumlah: number;
  contoh: { kode_asset: string; deskripsi: string }[];
}
export interface HasilAudit {
  total_rules: number;
  total_aset: number;
  kembar_waktu: { created_at: string; jumlah: number; keyword: string[] }[];
  keyword_ganda: { rule_type: string; keyword: string; nilai: string[] }[];
  ejaan_ganda: { rule_type: string; ejaan: { nilai: string; aturan: number; aset: number }[] }[];
  tertutup: { rule_type: string; umum: string; umum_nilai: string; spesifik: string; spesifik_nilai: string; aset: number }[];
  /** v1 dengan aturan sekarang vs data tersimpan (yang akan berubah sendiri di upload DAT berikutnya) */
  basi: { jumlah: number; perubahan: Perubahan[] };
  /** mesin v2 vs v1 (dengan aturan yang sama) */
  simulasi: { jumlah_aset: number; perubahan: Perubahan[]; unknown_v1: number; unknown_v2: number };
}

const CONTOH = 5;

function kelompokkan(baris: { kode_asset: string; deskripsi: string; kolom: "jenis" | "merk"; dari: string; ke: string }[]): Perubahan[] {
  const m = new Map<string, Perubahan>();
  for (const b of baris) {
    const k = `${b.kolom}\u0000${b.dari}\u0000${b.ke}`;
    if (!m.has(k)) m.set(k, { kolom: b.kolom, dari: b.dari, ke: b.ke, jumlah: 0, contoh: [] });
    const p = m.get(k)!; p.jumlah++;
    if (p.contoh.length < CONTOH) p.contoh.push({ kode_asset: b.kode_asset, deskripsi: b.deskripsi });
  }
  return [...m.values()].sort((a, b) => b.jumlah - a.jumlah || a.kolom.localeCompare(b.kolom) || a.dari.localeCompare(b.dari));
}

export function auditKlasifikasi(rules: RuleAudit[], aset: AsetAudit[]): HasilAudit {
  const v1Rules = rules.slice().sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id));
  const v2Rules = siapkanRules(rules);

  // 1. created_at kembar → urutan v1 bergantung pada id acak (hanya yang ≥ 2 aturan jenis/merk)
  const perWaktu = new Map<string, RuleAudit[]>();
  for (const r of rules) { if (!perWaktu.has(r.created_at)) perWaktu.set(r.created_at, []); perWaktu.get(r.created_at)!.push(r); }
  const kembar_waktu = [...perWaktu.entries()].filter(([, rs]) => rs.length > 1)
    .map(([created_at, rs]) => ({ created_at, jumlah: rs.length, keyword: rs.slice(0, 8).map((r) => r.keyword) }))
    .sort((a, b) => b.jumlah - a.jumlah);

  // 2. keyword sama, nilai beda
  const perKw = new Map<string, Set<string>>();
  for (const r of rules) {
    if (r.rule_type === "no_merk") continue;
    const k = `${r.rule_type}\u0000${normalizeText(r.keyword)}`;
    if (!perKw.has(k)) perKw.set(k, new Set());
    perKw.get(k)!.add(r.value.trim());
  }
  const keyword_ganda = [...perKw.entries()].filter(([, v]) => new Set([...v].map(kunciNilai)).size > 1)
    .map(([k, v]) => ({ rule_type: k.split("\u0000")[0], keyword: k.split("\u0000")[1].toUpperCase(), nilai: [...v].sort() }));

  // 3. ejaan nilai ganda (beda huruf/spasi/tanda baca)
  const asetPerNilai = new Map<string, number>();
  for (const a of aset) {
    asetPerNilai.set(`jenis\u0000${a.jenis}`, (asetPerNilai.get(`jenis\u0000${a.jenis}`) ?? 0) + 1);
    asetPerNilai.set(`merk\u0000${a.merk}`, (asetPerNilai.get(`merk\u0000${a.merk}`) ?? 0) + 1);
  }
  const perKunci = new Map<string, Map<string, number>>();
  for (const r of rules) {
    if (r.rule_type === "no_merk") continue;
    const k = `${r.rule_type}\u0000${kunciNilai(r.value)}`;
    if (!perKunci.has(k)) perKunci.set(k, new Map());
    const v = r.value.trim(); perKunci.get(k)!.set(v, (perKunci.get(k)!.get(v) ?? 0) + 1);
  }
  const ejaan_ganda = [...perKunci.entries()].filter(([, m]) => m.size > 1).map(([k, m]) => {
    const tipe = k.split("\u0000")[0];
    return { rule_type: tipe, ejaan: [...m.entries()].map(([nilai, n]) => ({ nilai, aturan: n, aset: asetPerNilai.get(`${tipe}\u0000${nilai}`) ?? 0 })).sort((a, b) => b.aset - a.aset) };
  });

  // 4. aturan spesifik yang tertutup aturan umum yang lebih tua (v1)
  const tertutup: HasilAudit["tertutup"] = [];
  const normDesc = aset.map((a) => ` ${normalizeText(a.deskripsi)} `);
  for (const tipe of ["jenis", "merk"] as const) {
    const rs = v1Rules.filter((r) => r.rule_type === tipe);
    const kw = rs.map((r) => normalizeText(r.keyword));
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) {
      const umum = rs[i], spes = rs[j];   // umum lebih tua
      const ku = kw[i], ks = kw[j];
      if (ku === ks || !(` ${ks} `).includes(` ${ku} `) || kunciNilai(umum.value) === kunciNilai(spes.value)) continue;
      const n = normDesc.filter((d) => d.includes(` ${ks} `)).length;
      tertutup.push({ rule_type: tipe, umum: umum.keyword, umum_nilai: umum.value, spesifik: spes.keyword, spesifik_nilai: spes.value, aset: n });
    }
  }
  tertutup.sort((a, b) => b.aset - a.aset);

  // 5. basi & simulasi
  const basiBaris: Parameters<typeof kelompokkan>[0] = [];
  const simBaris: Parameters<typeof kelompokkan>[0] = [];
  const asetBerubah = new Set<string>();
  let unknown_v1 = 0, unknown_v2 = 0;
  for (const a of aset) {
    const r1 = classifyAsset(a.deskripsi, v1Rules);
    const r2 = classifyAssetV2(a.deskripsi, v2Rules);
    if (r1.jenis === "Unknown") unknown_v1++;
    if (r2.jenis === "Unknown") unknown_v2++;
    for (const kolom of ["jenis", "merk"] as const) {
      if ((a[kolom] ?? "Unknown") !== r1[kolom]) basiBaris.push({ kode_asset: a.kode_asset, deskripsi: a.deskripsi, kolom, dari: a[kolom] ?? "Unknown", ke: r1[kolom] });
      if (r1[kolom] !== r2[kolom]) { simBaris.push({ kode_asset: a.kode_asset, deskripsi: a.deskripsi, kolom, dari: r1[kolom], ke: r2[kolom] }); asetBerubah.add(a.kode_asset); }
    }
  }
  return {
    total_rules: rules.length, total_aset: aset.length, kembar_waktu, keyword_ganda, ejaan_ganda, tertutup,
    basi: { jumlah: new Set(basiBaris.map((b) => b.kode_asset)).size, perubahan: kelompokkan(basiBaris) },
    simulasi: { jumlah_aset: asetBerubah.size, perubahan: kelompokkan(simBaris), unknown_v1, unknown_v2 },
  };
}
