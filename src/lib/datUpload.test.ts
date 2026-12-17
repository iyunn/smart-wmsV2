import { describe, expect, it } from "vitest";
import { type DATStats, datWarnings } from "./datUpload";

const base: DATStats = {
  lama: 1000, baru: 990, keluar: 20, masuk: 10, contoh_keluar: [], catatan_terhapus: 2, catatan_total: 100,
  allocated_lepas: 1, per_toko: [{ toko: "CGA1", lama: 600, baru: 590 }],
};

describe("datWarnings", () => {
  it("perubahan bulanan biasa → tanpa peringatan", () => {
    expect(datWarnings(base)).toEqual([]);
  });
  it("baris turun ≥ 20%", () => {
    expect(datWarnings({ ...base, baru: 790 })).toEqual(["Jumlah baris turun 21% (1.000 → 790). Pastikan file DAT-nya lengkap / bukan file bulan lain."]);
    expect(datWarnings({ ...base, baru: 801 })).toEqual([]);
  });
  it("DAT lama kecil (< 50) tidak dibandingkan persen", () => {
    expect(datWarnings({ ...base, lama: 40, baru: 1, per_toko: [] })).toEqual([]);
  });
  it("cost center hilang total", () => {
    expect(datWarnings({ ...base, per_toko: [{ toko: "CGA2", lama: 300, baru: 0 }, { toko: "CGA1", lama: 1, baru: 5 }] }))
      .toEqual(["Cost center tidak ada sama sekali di file baru: CGA2 (300 aset)."]);
  });
  it("catatan Monitoring banyak terhapus", () => {
    expect(datWarnings({ ...base, catatan_terhapus: 30 })).toEqual(["30 dari 100 catatan Monitoring akan ikut terhapus permanen."]);
    expect(datWarnings({ ...base, catatan_terhapus: 9, catatan_total: 20 })).toEqual([]);
  });
});
