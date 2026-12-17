import { describe, expect, it } from "vitest";
import { type PoolAsset, type SaranItem, buildSaran } from "./mutasiSaran";

const A = (kode: string, o: Partial<PoolAsset> = {}): PoolAsset => ({
  kode_asset: kode, deskripsi: "PC", jenis: "PC", merk: "LENOVO", gudang: "CGA1", bebas: true, ...o,
});
const I = (id: string, o: Partial<SaranItem> = {}): SaranItem => ({ item_id: id, jenis: "PC", merk: "", serial_number: "", is_baru: true, ...o });

describe("buildSaran", () => {
  it("SN cocok di deskripsi (tanpa beda huruf/tanda baca) menang atas urutan kode", () => {
    const s = buildSaran([I("i1", { serial_number: "sn-ab12345" })], [A("C06.000001"), A("C06.000009", { deskripsi: "PC LENOVO SN:AB12345 HITAM" })]);
    expect(s[0]).toMatchObject({ kode_asset: "C06.000009", alasan: "sn" });
  });

  it("tanpa SN: kode terlama dari gudang sesuai (baru → CGA1, bekas → CGA2), CGA3 tidak pernah", () => {
    const pool = [A("C06.000003", { gudang: "CGA2" }), A("C06.000002"), A("C06.000001", { gudang: "CGA3" })];
    const s = buildSaran([I("baru"), I("bekas", { is_baru: false })], pool);
    expect(s.map((x) => x.kode_asset)).toEqual(["C06.000002", "C06.000003"]);
  });

  it("satu aset hanya untuk satu item; aset tidak bebas dilewati", () => {
    const s = buildSaran([I("i1"), I("i2"), I("i3")], [A("K1"), A("K2", { bebas: false }), A("K3")]);
    expect(s.map((x) => x.kode_asset)).toEqual(["K1", "K3", null]);
    expect(s[2]).toMatchObject({ alasan: "kosong", catatan: "Tidak ada PC bebas di CGA1" });
    expect(s[0].kandidat).toEqual(["K3"]);
  });

  it("merk diutamakan; bila tidak ada, jenis sama dengan tanda merk beda", () => {
    const pool = [A("K1", { merk: "HP" }), A("K2", { merk: "LENOVO" })];
    expect(buildSaran([I("i1", { merk: "lenovo" })], pool)[0]).toMatchObject({ kode_asset: "K2", alasan: "sejenis" });
    expect(buildSaran([I("i1", { merk: "DELL" })], pool)[0]).toMatchObject({ kode_asset: "K1", alasan: "sejenis_merk_beda" });
  });

  it("SN cocok tapi asetnya terpakai → tetap disarankan sejenis + penjelasan; SN ganda → pilih sendiri", () => {
    const pool = [A("K1", { deskripsi: "PC SN 99999X", bebas: false }), A("K2")];
    const s = buildSaran([I("i1", { serial_number: "99999x" })], pool);
    expect(s[0].kode_asset).toBe("K2");
    expect(s[0].catatan).toContain("SN cocok dengan K1 tapi sudah terpakai");
    const g = buildSaran([I("i1", { serial_number: "ABCDE" })], [A("K1", { deskripsi: "X ABCDE1" }), A("K2", { deskripsi: "Y ABCDE2" })]);
    expect(g[0]).toMatchObject({ kode_asset: null, alasan: "sn_ganda", kandidat: ["K1", "K2"] });
  });

  it("SN pendek (< 5) diabaikan supaya tidak salah cocok", () => {
    const s = buildSaran([I("i1", { serial_number: "12" })], [A("K1", { deskripsi: "PC 12" }), A("K0")]);
    expect(s[0]).toMatchObject({ kode_asset: "K0", alasan: "sejenis" });
  });
});
