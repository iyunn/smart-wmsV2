// Tahap 13a/13b — Audit Classification (hanya membaca): temuan aturan + tumpang tindih (usulan suku cadang & aturan
// yang tidak pernah berlaku) terhadap aset DAT sekarang. Murni; dipakai src/server/modules/classification/audit.ts.
// (Simulasi "mesin v2 — yang paling spesifik menang" dari 13a dihapus: di data kantor hasilnya salah untuk suku cadang.)
import { classifyAsset, normalizeText } from "./classifier";
import { type Aturan, type AturanMati, type Perubahan, type UsulanSukuCadang, analisisTumpangTindih, kelompokkan, urutkanAturan } from "./aturanKlasifikasi";

export type RuleAudit = Aturan;
export interface AsetAudit { kode_asset: string; deskripsi: string; jenis: string; merk: string }
export type { Perubahan };
const kunciNilai = (v: string) => (v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export interface HasilAudit {
  total_rules: number;
  total_aset: number;
  kembar_waktu: { created_at: string; jumlah: number; keyword: string[] }[];
  keyword_ganda: { rule_type: string; keyword: string; nilai: string[] }[];
  ejaan_ganda: { rule_type: string; ejaan: { nilai: string; aturan: number; aset: number }[] }[];
  tertutup: { rule_type: string; umum: string; umum_nilai: string; spesifik: string; spesifik_nilai: string; aset: number }[];
  /** v1 dengan aturan sekarang vs data tersimpan (yang akan berubah sendiri di upload DAT berikutnya) */
  basi: { jumlah: number; perubahan: Perubahan[] };
  usulan_suku_cadang: UsulanSukuCadang[];
  aturan_mati: AturanMati[];
  jumlah_suku_cadang: number;
  unknown_jenis: number;
}

export function auditKlasifikasi(rules: RuleAudit[], aset: AsetAudit[]): HasilAudit {
  const v1Rules = urutkanAturan(rules);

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

  // 5. basi (urutan aturan sekarang vs hasil tersimpan)
  const basiBaris: Parameters<typeof kelompokkan>[0] = [];
  let unknown_jenis = 0;
  for (const a of aset) {
    const r1 = classifyAsset(a.deskripsi, v1Rules);
    if (r1.jenis === "Unknown") unknown_jenis++;
    for (const kolom of ["jenis", "merk"] as const) {
      if ((a[kolom] ?? "Unknown") !== r1[kolom]) basiBaris.push({ kode_asset: a.kode_asset, deskripsi: a.deskripsi, kolom, dari: a[kolom] ?? "Unknown", ke: r1[kolom] });
    }
  }
  // 6. tumpang tindih (13b)
  const tt = analisisTumpangTindih(rules, aset);
  return {
    total_rules: rules.length, total_aset: aset.length, kembar_waktu, keyword_ganda, ejaan_ganda, tertutup,
    basi: { jumlah: new Set(basiBaris.map((b) => b.kode_asset)).size, perubahan: kelompokkan(basiBaris) },
    usulan_suku_cadang: tt.usulan, aturan_mati: tt.mati, jumlah_suku_cadang: rules.filter((r) => r.suku_cadang).length, unknown_jenis,
  };
}
