import { describe, expect, it } from "vitest";
import { KELOMPOK, kosongPerStatus, perKelompok, perluDicek, persen } from "./fisikSummary";

describe("fisikSummary", () => {
  it("kelompok grafik mencakup semua status tepat sekali", () => {
    const s = KELOMPOK.flatMap((k) => k.status);
    expect(new Set(s).size).toBe(s.length);
    expect([...s].sort()).toEqual(["baik", "belum", "dipinjam", "hilang", "mutasi", "rusak", "service"]);
  });
  it("perKelompok menjumlah Rusak + Service; persen & perlu dicek", () => {
    const ps = kosongPerStatus();
    ps.rusak.n = 2; ps.service.n = 3; ps.baik.n = 5; ps.belum.n = 4;
    expect(perKelompok(ps)).toMatchObject({ rs: 5, baik: 5, belum: 4, hilang: 0 });
    expect(persen(1, 3)).toBe(33);
    expect(persen(1, 0)).toBe(0);
    expect(perluDicek({ total: 10, segar: 7 })).toBe(3);
  });
});
