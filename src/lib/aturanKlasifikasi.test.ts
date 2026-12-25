import { describe, expect, it } from "vitest";
import { type Aturan, analisisTumpangTindih, kalahAturan, pratinjauPerubahan, urutkanAturan } from "./aturanKlasifikasi";
import { auditKlasifikasi } from "./auditKlasifikasi";
import { classifyAsset } from "./classifier";

const R = (id: string, keyword: string, rule_type: Aturan["rule_type"], value: string, prioritas: number, suku_cadang = false, created_at = "2026-01-01T00:00:00Z"): Aturan =>
  ({ id, keyword, rule_type, value, prioritas, suku_cadang, created_at });
const rules = [
  R("k", "KOMPRESSOR", "jenis", "Kompresor", 10),
  R("c", "COOLER 2 PINTU", "jenis", "Cooler 2 Pintu", 20),
  R("p", "PANASONIC", "merk", "PANASONIC", 30),
  R("m", "MATA PRINTER", "jenis", "Mata Printer", 40),
  R("l", "LQ", "jenis", "Printer LQ", 50),
  R("x", "PRINTER LQ", "jenis", "Printer LQ", 60),
];
const aset = [
  { kode_asset: "S1", deskripsi: "PENGGANTIAN KOMPRESSOR COOLER 2 PINTU PANASONIC" },
  { kode_asset: "S2", deskripsi: "COOLER 2 PINTU PANASONIC" },
  { kode_asset: "C1", deskripsi: "MATA PRINTER EPSON LQ 2190" },
];
const klas = (rs: Aturan[], d: string) => classifyAsset(d, urutkanAturan(rs)).jenis;

describe("urutan aturan (13b)", () => {
  it("prioritas = urutan lama; suku cadang selalu menang", () => {
    expect(klas(rules, aset[0].deskripsi)).toBe("Kompresor");
    // KOMPRESSOR dihapus & dibuat ulang → prioritas paling bawah → kompresor jadi Cooler (masalah lama)
    const dibuatUlang = rules.map((r) => (r.id === "k" ? { ...r, prioritas: 999 } : r));
    expect(klas(dibuatUlang, aset[0].deskripsi)).toBe("Cooler 2 Pintu");
    // ditandai suku cadang → tetap menang walau di bawah
    expect(klas(dibuatUlang.map((r) => (r.id === "k" ? { ...r, suku_cadang: true } : r)), aset[0].deskripsi)).toBe("Kompresor");
  });
  it("tanpa prioritas (aturan lama sebelum migrasi) jatuh ke created_at", () => {
    const a = [R("a", "PC", "jenis", "PC", 0), R("b", "MESIN KOPI PC", "jenis", "Mesin Kopi PC", 0)].map((r, i) => ({ ...r, prioritas: null, created_at: `2026-0${i + 1}-01` }));
    expect(klas(a, "MESIN KOPI PC WMF")).toBe("PC");
  });
});

describe("pratinjau & kalah (13b)", () => {
  it("hapus KOMPRESSOR → 1 aset Kompresor → Cooler 2 Pintu", () => {
    const p = pratinjauPerubahan(rules, rules.filter((r) => r.id !== "k"), aset);
    expect(p.jumlah_aset).toBe(1);
    expect(p.perubahan[0]).toMatchObject({ kolom: "jenis", dari: "Kompresor", ke: "Cooler 2 Pintu", jumlah: 1 });
  });
  it("aturan baru di bawah kalah oleh aturan lama", () => {
    const baru = R("h", "COOLER", "jenis", "Cooler", 70);
    const k = kalahAturan(baru, [...rules, baru], aset);
    expect(k).toMatchObject({ cocok: 2, kalah: 2 });
    expect(k.oleh.map((o) => o.keyword).sort()).toEqual(["COOLER 2 PINTU", "KOMPRESSOR"]);
  });
});

describe("tumpang tindih & audit (13b)", () => {
  it("usulan suku cadang & aturan mati", () => {
    const t = analisisTumpangTindih(rules, aset);
    expect(t.usulan.map((u) => `${u.keyword}>${u.atas.join("/")}`)).toEqual(["KOMPRESSOR>Cooler 2 Pintu", "MATA PRINTER>Printer LQ"]);
    // PRINTER LQ tidak pernah cocok (deskripsi "EPSON LQ"), LQ kalah oleh MATA PRINTER tapi... LQ hanya cocok di C1 → mati
    expect(t.mati.map((m) => m.keyword)).toEqual(["LQ"]);
    expect(t.mati[0].oleh).toEqual(["MATA PRINTER"]);
  });
  it("aturan yang sudah bertanda tidak diusulkan lagi", () => {
    const t = analisisTumpangTindih(rules.map((r) => (r.id === "k" ? { ...r, suku_cadang: true } : r)), aset);
    expect(t.usulan.map((u) => u.keyword)).toEqual(["MATA PRINTER"]);
  });
  it("audit memakai urutan prioritas", () => {
    const h = auditKlasifikasi(rules, aset.map((a) => ({ ...a, jenis: klas(rules, a.deskripsi), merk: a.deskripsi.includes("PANASONIC") ? "PANASONIC" : "Unknown" })));
    expect(h.basi.jumlah).toBe(0);
    expect(h.usulan_suku_cadang.length).toBe(2);
    expect(h.jumlah_suku_cadang).toBe(0);
  });
});
