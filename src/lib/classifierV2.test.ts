import { describe, expect, it } from "vitest";
import { classifyAssetV2, siapkanRules } from "./classifierV2";
import { auditKlasifikasi, type RuleAudit } from "./auditKlasifikasi";

const R = (id: string, keyword: string, rule_type: RuleAudit["rule_type"], value: string, created_at: string): RuleAudit => ({ id, keyword, rule_type, value, created_at });
const rules: RuleAudit[] = [
  R("1", "PC", "jenis", "PC", "2026-01-01T00:00:00Z"),
  R("2", "MEJA", "jenis", "MEJA", "2026-01-02T00:00:00Z"),
  R("3", "EPSON", "merk", "EPSON", "2026-01-03T00:00:00Z"),
  R("4", "PRINTER", "jenis", "PRINTER", "2026-01-04T00:00:00Z"),
  R("5", "HONEYWELL", "merk", "HONEYWELL", "2026-01-05T00:00:00Z"),
  R("6", "MESIN KOPI PC", "jenis", "MESIN KOPI PC", "2026-02-01T00:00:00Z"),
  R("7", "MEJA DISPLAY D1", "jenis", "MEJA DISPLAY D1", "2026-02-02T00:00:00Z"),
  R("8", "GUN SCANNER", "jenis", "GUN SCANNER", "2026-02-03T00:00:00Z"),
  R("9", "PRINTER THERMAL", "jenis", "Printer", "2026-02-04T00:00:00Z"),
  R("10", "MEJA", "jenis", "MEJA KASIR", "2026-02-05T00:00:00Z"),
  R("11", "SCANNER", "jenis", "SCANNER", "2026-03-01T00:00:00Z"),
  R("12", "UPS", "jenis", "UPS", "2026-03-01T00:00:00Z"),
];
const v2 = siapkanRules(rules);
const c = (d: string) => { const r = classifyAssetV2(d, v2); return `${r.jenis}|${r.merk}`; };

describe("mesin klasifikasi v2 (13a, simulasi)", () => {
  it("yang paling spesifik menang", () => {
    expect(c("MESIN KOPI PC WMF 1500S")).toBe("MESIN KOPI PC|Unknown");
    expect(c("MEJA DISPLAY D1 120CM")).toBe("MEJA DISPLAY D1|Unknown");
    expect(c("PC LENOVO M70")).toBe("PC|Unknown");
    expect(c("GUN SCANNER ZEBRA")).toBe("GUN SCANNER|Unknown");
  });
  it("semua tanda baca = pemisah; merk menempel nomor model", () => {
    expect(c("PRINTER(EPSON) L3110")).toBe("PRINTER|EPSON");
    expect(c("PRINTER_EPSON")).toBe("PRINTER|EPSON");
    expect(c("GUN SCANNER HONEYWELL1450G")).toBe("GUN SCANNER|HONEYWELL");
    expect(c("HONEYWELLX")).toBe("Unknown|Unknown");     // menempel huruf → tidak
  });
  it("ejaan nilai disamakan ke aturan terlama", () => {
    expect(c("PRINTER THERMAL EPSON TM82")).toBe("PRINTER|EPSON");   // "Printer" → "PRINTER"
  });
});

describe("audit klasifikasi (13a)", () => {
  const aset = [
    { kode_asset: "A1", deskripsi: "MESIN KOPI PC WMF", jenis: "PC", merk: "Unknown" },
    { kode_asset: "A2", deskripsi: "PRINTER(EPSON) L3110", jenis: "Unknown", merk: "Unknown" },
    { kode_asset: "A3", deskripsi: "PC LENOVO", jenis: "Unknown", merk: "Unknown" },          // basi: aturan PC ditambah setelah upload
    { kode_asset: "A4", deskripsi: "PRINTER THERMAL X", jenis: "Printer", merk: "Unknown" },
  ];
  const h = auditKlasifikasi(rules, aset);
  it("temuan aturan", () => {
    expect(h.kembar_waktu).toEqual([{ created_at: "2026-03-01T00:00:00Z", jumlah: 2, keyword: ["SCANNER", "UPS"] }]);
    expect(h.keyword_ganda).toEqual([{ rule_type: "jenis", keyword: "MEJA", nilai: ["MEJA", "MEJA KASIR"] }]);
    expect(h.ejaan_ganda).toEqual([{ rule_type: "jenis", ejaan: [{ nilai: "Printer", aturan: 1, aset: 1 }, { nilai: "PRINTER", aturan: 1, aset: 0 }] }]);
    const t = h.tertutup.map((x) => `${x.umum}>${x.spesifik}:${x.aset}`);
    expect(t).toContain("PC>MESIN KOPI PC:1");
    expect(t).toContain("MEJA>MEJA DISPLAY D1:0");
    expect(t).not.toContain("SCANNER>GUN SCANNER:0");   // SCANNER lebih baru → GUN SCANNER sudah menang di v1
  });
  it("basi & simulasi", () => {
    expect(h.basi.perubahan.find((p) => p.kolom === "jenis" && p.dari === "Unknown" && p.ke === "PC")?.jumlah).toBe(1);
    const s = h.simulasi.perubahan.map((p) => `${p.kolom}:${p.dari}>${p.ke}:${p.jumlah}`);
    expect(s).toContain("jenis:PC>MESIN KOPI PC:1");
    expect(s).toContain("jenis:Unknown>PRINTER:1");
    expect(s).toContain("merk:Unknown>EPSON:1");
    expect(h.basi.perubahan.map((p) => `${p.dari}>${p.ke}`)).toContain("Printer>PRINTER");
    expect(h.simulasi.jumlah_aset).toBe(2);   // A1 (PC → MESIN KOPI PC), A2 (Unknown → PRINTER · EPSON)
    expect(h.simulasi.unknown_v1).toBe(1);
    expect(h.simulasi.unknown_v2).toBe(0);
  });
});
