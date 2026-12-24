import { describe, expect, it } from "vitest";
import { cocokNilai, cocokSemua, filterAktif } from "./filterKolom";

describe("filter kolom", () => {
  it("mengandung, tanpa beda huruf", () => { expect(cocokNilai("T00A - Toko A", "t00a")).toBe(true); expect(cocokNilai("T00B", "T00A")).toBe(false); });
  it("koma = ATAU", () => { expect(cocokNilai("T00B", "T00A, T00B")).toBe(true); expect(cocokNilai("T00C", "T00A,T00B")).toBe(false); });
  it("= sama persis", () => { expect(cocokNilai("PC ALL IN ONE", "=pc")).toBe(false); expect(cocokNilai("PC", "=pc")).toBe(true); });
  it("antar kolom = DAN", () => {
    const row = { tujuan: "T00A - Toko A", jenis: "CPU" } as Record<string, string>;
    expect(cocokSemua((k) => row[k], { tujuan: "T00A", jenis: "cpu" })).toBe(true);
    expect(cocokSemua((k) => row[k], { tujuan: "T00A", jenis: "PRINTER" })).toBe(false);
    expect(cocokSemua((k) => row[k], { tujuan: " " })).toBe(true);
  });
  it("jumlah aktif", () => expect(filterAktif({ a: "x", b: "", c: " " })).toBe(1));
});
