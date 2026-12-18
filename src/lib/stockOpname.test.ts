import { describe, expect, it } from "vitest";
import { ringkasSO, summaryPerGudang, urutKKSO } from "./stockOpname";

describe("stockOpname", () => {
  it("summaryPerGudang: per gudang → jenis → merk, gabung huruf besar/kecil, gudang wajib tetap muncul", () => {
    const s = summaryPerGudang([
      { kode_asset: "A1", jenis: "Gun Scanner", merk: "Honeywell", gudang: "CGA1" },
      { kode_asset: "A2", jenis: "GUN SCANNER", merk: "HONEYWELL", gudang: "CGA1" },
      { kode_asset: "A3", jenis: "GUN SCANNER", merk: "ZEBRA", gudang: "CGA1" },
      { kode_asset: "A4", jenis: "PRINTER THERMAL", merk: "", gudang: "CGA1" },
      { kode_asset: "A5", jenis: "PRINTER THERMAL", merk: "EPSON", gudang: "CGA3" },
    ], ["CGA1", "CGA2", "CGA3"]);
    expect(s.map((g) => [g.gudang, g.total])).toEqual([["CGA1", 4], ["CGA2", 0], ["CGA3", 1]]);
    expect(s[0].jenis).toEqual([
      { jenis: "GUN SCANNER", total: 3, merk: [{ merk: "HONEYWELL", unit: 2 }, { merk: "ZEBRA", unit: 1 }] },
      { jenis: "PRINTER THERMAL", total: 1, merk: [{ merk: "(TANPA MERK)", unit: 1 }] },
    ]);
  });
  it("ringkasSO menghitung terisi, per hasil, berubah (belum dicek → baik tidak dihitung), AT Lebih", () => {
    const r = ringkasSO([
      { hasil: "baik", status_awal: null },
      { hasil: "baik", status_awal: "baik" },
      { hasil: "hilang", status_awal: "baik" },
      { hasil: "mutasi", status_awal: "mutasi" },
      { hasil: null, status_awal: "rusak" },
    ], [{ qty: 2 }, { qty: 1 }]);
    expect(r).toMatchObject({ total: 5, terisi: 4, kosong: 1, berubah: 1, at_lebih_baris: 2, at_lebih_unit: 3 });
    expect(r.per_hasil).toEqual({ baik: 2, mutasi: 1, hilang: 1, rusak: 0, service: 0, dipinjam: 0 });
  });
  it("urutKKSO: jenis → merk → gudang CGA1/2/3 → kode terbesar dulu; kosong di akhir; huruf besar/kecil sama", () => {
    const x = urutKKSO([
      { kode_asset: "C06.000001", jenis: "", merk: "", gudang: "CGA1" },
      { kode_asset: "C06.015352", jenis: "Gun Scanner", merk: "HONEYWELL", gudang: "CGA2" },
      { kode_asset: "C06.041201", jenis: "GUN SCANNER", merk: "Honeywell", gudang: "CGA1" },
      { kode_asset: "C06.040573", jenis: "GUN SCANNER", merk: "HONEYWELL", gudang: "CGA1" },
      { kode_asset: "C06.038291", jenis: "GUN SCANNER", merk: "ZEBRA", gudang: "CGA1" },
      { kode_asset: "C06.039206", jenis: "GUN SCANNER", merk: "", gudang: "CGA1" },
      { kode_asset: "C06.050000", jenis: "GUN SCANNER", merk: "HONEYWELL", gudang: "CGA3" },
      { kode_asset: "C01.000010", jenis: "CPU", merk: "DELL", gudang: "CGA3" },
    ]);
    expect(x.map((i) => i.kode_asset)).toEqual([
      "C01.000010", "C06.041201", "C06.040573", "C06.015352", "C06.050000", "C06.038291", "C06.039206", "C06.000001",
    ]);
  });
});
