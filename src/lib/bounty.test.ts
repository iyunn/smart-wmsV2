import { describe, expect, it } from "vitest";
import { BOUNTY_PER_BARANG, INISIAL_PATTERN, buildWaMessage, formatRupiah, nilaiBounty, normalizeInisial, parseAsLines, sisaBarang, todayWib, waLink } from "./bounty";

describe("bounty", () => {
  it("inisial dirapikan jadi huruf besar", () => {
    expect(normalizeInisial("  jto ")).toBe("JTO");
    expect(normalizeInisial("as  budi")).toBe("AS BUDI");
    for (const ok of ["JTO", "A1", "AS-02", "J.T.O"]) expect(INISIAL_PATTERN.test(ok), ok).toBe(true);
    for (const bad of ["", " JTO", "-JT", "JTO!", "A".repeat(17), "jto"]) expect(INISIAL_PATTERN.test(bad), bad).toBe(false);
  });
  it("nilai = Rp10.000 × sisa barang (selesai sebagian mengurangi)", () => {
    expect(BOUNTY_PER_BARANG).toBe(10_000);
    expect(sisaBarang({ qty: 2, qty_selesai: 1 })).toBe(1);
    expect(nilaiBounty([{ qty: 2, qty_selesai: 0 }, { qty: 3, qty_selesai: 1 }, { qty: 1, qty_selesai: 1 }])).toBe(40_000);
    expect(nilaiBounty([])).toBe(0);
    expect(formatRupiah(40_000)).toBe("Rp40.000");
  });
  it("tanggal hari ini memakai WIB, bukan UTC", () => {
    // 2 Nov 2026 20:30 UTC = 3 Nov 2026 03:30 WIB
    expect(todayWib(new Date("2026-11-02T20:30:00Z"))).toBe("2026-11-03");
    expect(todayWib(new Date("2026-11-02T10:00:00Z"))).toBe("2026-11-02");
  });

  it("pesan WA: hanya belum lunas, per AS urut bounty terbesar, sebagian ditulis", () => {
    const it = (as: string, jenis: string, qty: number, qty_selesai: number, tanggal: string, extra = {}) =>
      ({ as_inisial: as, jenis, qty, qty_selesai, tanggal, keterangan: "", tujuan: null, ...extra });
    const msg = buildWaMessage([
      it("JTO", "Printer Dot Matrix", 1, 0, "2026-10-26", { keterangan: "janji minggu depan", tujuan: { kode: "T001", nama: "Toko A" } }),
      it("RDW", "Monitor", 3, 1, "2026-10-12"),
      it("RDW", "UPS", 1, 1, "2026-10-20"),          // lunas → tidak ikut
      it("ABS", "Scanner", 1, 0, "2026-11-02"),
    ], "2026-11-02");
    expect(msg).toBe([
      "*BOUNTY HUNTER — Barang belum kembali*",
      "_Per 2 Nov 2026_",
      "",
      "*AS RDW* — 2 barang · bounty *Rp20.000*",
      "1. Monitor × 2 dari 3 (1 sudah kembali)",
      "    sejak 12 Okt 2026 (21 hari)",
      "",
      "*AS ABS* — 1 barang · bounty *Rp10.000*",
      "1. Scanner × 1",
      "    sejak 2 Nov 2026 (hari ini)",
      "",
      "*AS JTO* — 1 barang · bounty *Rp10.000*",
      "1. Printer Dot Matrix × 1 · T001 Toko A",
      "    sejak 26 Okt 2026 (7 hari) — janji minggu depan",
      "",
      "*Total bounty: Rp40.000*",
      "",
      "Mohon segera dikembalikan ke GA CGA ya 🙏",
    ].join("\n"));
    // 1 AS (chat pribadi): tanpa baris total
    expect(buildWaMessage([it("JTO", "Printer", 1, 0, "2026-11-02")], "2026-11-02")).toBe([
      "*BOUNTY HUNTER — Barang belum kembali*", "_Per 2 Nov 2026_", "",
      "*AS JTO* — 1 barang · bounty *Rp10.000*", "1. Printer × 1", "    sejak 2 Nov 2026 (hari ini)", "",
      "Mohon segera dikembalikan ke GA CGA ya 🙏",
    ].join("\n"));
    expect(buildWaMessage([it("X", "Y", 1, 1, "2026-11-01")], "2026-11-02")).toBe("");
    expect(waLink("a b&c\n🙏")).toBe("https://wa.me/?text=a%20b%26c%0A%F0%9F%99%8F");
  });
});


describe("parseAsLines (Master AS — tambah banyak)", () => {
  it("menerima berbagai pemisah & merapikan inisial", () => {
    const r = parseAsLines("jto\tJoko Santoso\nABC;  Andi  Budi \nxy-1 - Rudi\nDEF | Dewi\nGHI=Gita\nJKL, Jaka\nMNO Mona Lisa\n\nPQR");
    expect(r.errors).toEqual([]);
    expect(r.rows).toEqual([
      { inisial: "JTO", nama: "Joko Santoso" },
      { inisial: "ABC", nama: "Andi Budi" },
      { inisial: "XY-1", nama: "Rudi" },
      { inisial: "DEF", nama: "Dewi" },
      { inisial: "GHI", nama: "Gita" },
      { inisial: "JKL", nama: "Jaka" },
      { inisial: "MNO", nama: "Mona Lisa" },
      { inisial: "PQR", nama: "" },
    ]);
  });

  it("inisial ganda: yang terakhir dipakai; inisial tidak valid dilaporkan per baris", () => {
    const r = parseAsLines("JTO\tJoko\n#X\tSalah\nJTO\tJoko Santoso\nABCDEFGHIJKLMNOPQ\tKepanjangan");
    expect(r.rows).toEqual([{ inisial: "JTO", nama: "Joko Santoso" }]);
    expect(r.duplicates).toEqual(["JTO"]);
    expect(r.errors).toEqual(['Baris 2: inisial "#X" tidak valid.', 'Baris 4: inisial "ABCDEFGHIJKLMNOPQ" tidak valid.']);
  });
});
