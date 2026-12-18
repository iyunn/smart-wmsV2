import { describe, expect, it } from "vitest";
import { ringkasSO, urutKKSO } from "./stockOpname";

describe("stockOpname", () => {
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
  it("urutKKSO: per lokasi (kosong terakhir), lalu jenis, lalu kode", () => {
    const x = urutKKSO([
      { kode_asset: "K3", jenis: "PC", lokasi_awal: "" },
      { kode_asset: "K2", jenis: "UPS", lokasi_awal: "Rak A" },
      { kode_asset: "K1", jenis: "PC", lokasi_awal: "Rak B" },
      { kode_asset: "K0", jenis: "PC", lokasi_awal: "Rak A" },
    ]);
    expect(x.map((i) => i.kode_asset)).toEqual(["K0", "K2", "K1", "K3"]);
  });
});
