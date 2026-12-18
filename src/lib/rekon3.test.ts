import { describe, expect, it } from "vitest";
import { KATEGORI3, klasifikasi3 } from "./rekon3";

describe("rekonsiliasi 3 arah", () => {
  const k = (dat: string | null, lpp: string | null, fisik: Parameters<typeof klasifikasi3>[0]["fisik"], masukTerakhir = false) =>
    klasifikasi3({ dat, lpp, fisik, masukTerakhir });
  it("ketiganya sepakat", () => {
    expect(k("CGA1", "CGA1", "baik")).toBe("sesuai");
    expect(k("CGA1", "CGA1", "rusak")).toBe("sesuai_rusak");
    expect(k(null, null, "mutasi")).toBe("sudah_keluar");
  });
  it("sudah keluar fisik tapi administrasi tertinggal", () => {
    expect(k("CGA1", "CGA1", "mutasi")).toBe("keluar_belum_dua");
    expect(k("CGA1", null, "mutasi")).toBe("keluar_belum_oracle");
    expect(k(null, "CGA1", "mutasi")).toBe("keluar_belum_wt");
  });
  it("hilang / dipinjam / belum dicek", () => {
    expect(k("CGA2", null, "hilang")).toBe("hilang_tercatat");
    expect(k(null, null, "hilang")).toBe("sudah_keluar");
    expect(k("CGA1", "CGA1", "dipinjam")).toBe("dipinjam");
    expect(k(null, null, "dipinjam")).toBe("dipinjam_tak_tercatat");
    expect(k("CGA1", "CGA1", null)).toBe("belum_dicek");
    expect(k("CGA1", "CGA2", null)).toBe("beda_gudang");
  });
  it("ada di gudang tapi salah satu / kedua sistem sudah keluar", () => {
    expect(k("CGA1", null, "baik")).toBe("ada_wt_keluar");
    expect(k(null, "CGA1", "baik")).toBe("ada_oracle_keluar");
    expect(k(null, null, "baik")).toBe("ada_tak_tercatat");
    expect(k(null, null, "rusak", true)).toBe("masuk_menunggu");
    expect(k(null, "CGA2", "baik", true)).toBe("masuk_menunggu");
    expect(k("CGA1", "CGA3", "baik")).toBe("beda_gudang");
  });
  it("setiap kategori punya label & tingkat; kategori tindakan punya saran", () => {
    for (const [id, v] of Object.entries(KATEGORI3)) {
      expect(v.label, id).toBeTruthy();
      if (v.tingkat === "tindakan") expect(v.aksi, id).toBeTruthy();
    }
  });
});
