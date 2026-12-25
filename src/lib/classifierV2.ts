// ═══════════════════════════════════════════════════════════════════════════
// Tahap 13a — CALON mesin klasifikasi v2 (BELUM dipakai upload DAT; hanya untuk simulasi di Audit Classification).
// Perbaikan terhadap src/lib/classifier.ts (v1) — temuan audit 25 Des:
//   1. Urutan aturan: yang PALING SPESIFIK menang (keyword lebih banyak kata, lalu lebih panjang), baru yang terlama,
//      lalu keyword A–Z sebagai penentu tetap. v1: terlama menang → "PC" mengalahkan "MESIN KOPI PC".
//   2. Urutan selalu sama (tidak bergantung pada id acak saat created_at kembar).
//   3. Semua tanda baca dianggap pemisah kata (v1 hanya - / . ,) → "PRINTER(EPSON)" / "PRINTER_EPSON" terbaca.
//   4. Merk (≥ 4 huruf) juga cocok bila menempel ke nomor model: "HONEYWELL1450G" → HONEYWELL.
//   5. Nilai jenis/merk yang beda huruf/spasi disamakan ke ejaan aturan terlama ("Printer" → "PRINTER").
// Murni, tanpa database.
// ═══════════════════════════════════════════════════════════════════════════
import type { KeywordRule } from "./reviewTypes";
import { NO_MERK_VALUE } from "./classifier";

export function normalizeTextV2(text: string): string {
  return (text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
export const kunciNilai = (v: string) => (v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

export interface RuleSiap {
  rule_type: KeywordRule["rule_type"];
  keyword: string;
  value: string;          // sudah dikanonikkan
  kw: string;             // keyword dinormalisasi
  kata: number;
  prefix: RegExp | null;  // merk: cocok di awal kata diikuti angka
  created_at: string;
}

/** Urutkan + kanonikkan aturan sekali, dipakai untuk ribuan aset. */
export function siapkanRules(rules: (KeywordRule & { created_at?: string })[]): RuleSiap[] {
  // ejaan kanonik = ejaan dari aturan terlama untuk tiap (tipe, kunci nilai)
  const kanon = new Map<string, string>();
  const terlama = rules.slice().sort((a, b) => (a.created_at ?? "").localeCompare(b.created_at ?? "") || a.keyword.localeCompare(b.keyword));
  for (const r of terlama) {
    const k = `${r.rule_type}:${kunciNilai(r.value)}`;
    if (!kanon.has(k)) kanon.set(k, (r.value ?? "").trim());
  }
  return rules.map((r) => {
    const kw = normalizeTextV2(r.keyword);
    return {
      rule_type: r.rule_type, keyword: r.keyword, created_at: r.created_at ?? "",
      value: r.rule_type === "no_merk" ? NO_MERK_VALUE : kanon.get(`${r.rule_type}:${kunciNilai(r.value)}`) ?? r.value.trim(),
      kw, kata: kw ? kw.split(" ").length : 0,
      prefix: r.rule_type === "merk" && /^[a-z]{4,}$/.test(kw) ? new RegExp(`(?:^| )${kw}(?=[0-9])`) : null,
    };
  }).filter((r) => r.kw !== "")
    .sort((a, b) => b.kata - a.kata || b.kw.length - a.kw.length || a.created_at.localeCompare(b.created_at) || a.kw.localeCompare(b.kw) || a.value.localeCompare(b.value));
}

export function classifyAssetV2(description: string, rules: RuleSiap[]) {
  const normalized = normalizeTextV2(description);
  const cari = ` ${normalized} `;
  let jenis = "Unknown", merk = "Unknown";
  for (const r of rules) {
    if (r.rule_type === "no_merk") continue;
    if (r.rule_type === "jenis" && jenis !== "Unknown") continue;
    if (r.rule_type === "merk" && merk !== "Unknown") continue;
    const cocok = cari.includes(` ${r.kw} `) || (r.prefix !== null && r.prefix.test(normalized));
    if (!cocok) continue;
    if (r.rule_type === "jenis") jenis = r.value; else merk = r.value;
    if (jenis !== "Unknown" && merk !== "Unknown") break;
  }
  if (merk === "Unknown" && rules.some((r) => r.rule_type === "no_merk" && cari.includes(` ${r.kw} `))) merk = NO_MERK_VALUE;
  const confidence: "high" | "medium" | "low" = jenis !== "Unknown" && merk !== "Unknown" ? "high" : jenis !== "Unknown" ? "medium" : "low";
  return { normalized_description: normalized, jenis, merk, confidence };
}
