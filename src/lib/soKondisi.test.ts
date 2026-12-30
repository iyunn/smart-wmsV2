import { describe, expect, it } from "vitest";
import { bermasalah, nilai, nilaiKode, rekapKondisi, type AreaKondisi, type KondisiToko } from "./soKondisi";

const T = (kdtk: string, r: [number, number], h: [number, number], l: [number, number], s: number, aset = 10): KondisiToko => ({
  kdtk, nama_toko: `TOKO ${kdtk}`, jenis: kdtk.startsWith("F") ? "FRC" : "REG", aset_oat: aset, tgl_awal: "2026-12-02", tgl_akhir: "2026-12-02",
  aset, unit: aset * 3, rusak: { unit: r[0], kode: r[1] }, hilang: { unit: h[0], kode: h[1] }, lebih: { unit: l[0], kode: l[1] }, stiker: s,
});
const A = (kdtk: string, as: string, am: string): AreaKondisi => ({ kdtk, as_ins: as, as_nik: `n${as}`, as_nama: `AS ${as}`, am_ins: am, am_nik: `n${am}`, am_nama: `AM ${am}` });

describe("rekapKondisi (14c3)", () => {
  const toko = [T("F001", [5, 2], [0, 0], [0, 0], 1), T("T002", [0, 0], [3, 1], [0, 0], 0), T("T003", [0, 0], [0, 0], [0, 0], 0), T("TZZZ", [1, 1], [0, 0], [4, 2], 0)];
  const area = [A("F001", "AS1", "AM1"), A("T002", "AS1", "AM1"), A("T003", "AS2", "AM1")];
  const r = rekapKondisi(toko, area);

  it("total unit & kode aset per ukuran + jumlah toko terdampak", () => {
    expect(r.total).toMatchObject({ toko: 4, aset: 40, unit: 120, rusak: { unit: 6, kode: 3 }, hilang: { unit: 3, kode: 1 }, lebih: { unit: 4, kode: 2 }, stiker: 1,
      toko_rusak: 2, toko_hilang: 1, toko_lebih: 1, toko_stiker: 1 });
  });
  it("per AM → AS; toko tanpa pembagian area → kelompok terakhir 'Di luar pembagian area'", () => {
    expect(r.per_am.map((a) => a.am_nama)).toEqual(["AM AM1", "Di luar pembagian area"]);
    const am = r.per_am[0];
    expect(am).toMatchObject({ toko: 3, toko_masalah: 2, rusak: { unit: 5, kode: 2 }, hilang: { unit: 3, kode: 1 }, stiker: 1 });
    expect(am.per_as.map((s) => [s.as_ins, s.toko, s.toko_masalah, s.rusak.unit])).toEqual([["AS1", 2, 2, 5], ["AS2", 1, 0, 0]]);
    expect(r.per_am[1]).toMatchObject({ luar: true, am_ins: "—", toko: 1, per_as: [] });
    expect(r.toko.find((t) => t.kdtk === "TZZZ")).toMatchObject({ luar: true, am_nama: "" });
  });
  it("nilai pengurut & bermasalah", () => {
    const f = r.toko[0];
    expect([nilai(f, "rusak"), nilaiKode(f, "rusak"), nilai(f, "stiker"), nilaiKode(f, "stiker")]).toEqual([5, 2, 1, 1]);
    expect(bermasalah(r.toko[2])).toBe(false); expect(bermasalah(r.toko[1])).toBe(true);
  });
});
