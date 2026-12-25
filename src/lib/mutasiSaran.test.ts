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
    expect(s[2]).toMatchObject({ alasan: "kosong", catatan: "Tidak ada PC yang bisa dipakai di CGA1 / CGA2" });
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

  // ── revisi 11e (Catatan 25 Des) ──
  it("gudang sesuai habis → gudang lain (diberi tanda gudang_lain)", () => {
    const s = buildSaran([I("baru"), I("bekas", { is_baru: false })], [A("K1", { gudang: "CGA2" }), A("K2", { gudang: "CGA2" })]);
    expect(s[0]).toMatchObject({ kode_asset: "K1", gudang: "CGA2", tanda: ["gudang_lain"] });
    expect(s[0].catatan).toContain("CGA1 habis");
    expect(s[1]).toMatchObject({ kode_asset: "K2", gudang: "CGA2", tanda: [] });
  });

  it("fisik: Baik > belum dicek > Rusak/Service (Rusak tetap disarankan paling akhir + tanda); Hilang/Dipinjam/Mutasi tidak pernah", () => {
    const pool = [A("K1", { fisik: "rusak" }), A("K2", { fisik: null }), A("K3", { fisik: "baik" }), A("K4", { fisik: "hilang" }), A("K5", { fisik: "dipinjam" }), A("K6", { fisik: "mutasi" })];
    const s = buildSaran([I("i1"), I("i2"), I("i3"), I("i4")], pool);
    expect(s.map((x) => x.kode_asset)).toEqual(["K3", "K2", "K1", null]);
    expect(s[2]).toMatchObject({ fisik: "rusak", tanda: ["fisik_cek"] });
    expect(s[0].kandidat).toEqual(["K2", "K1"]);
  });

  it("prioritas: fisik tersedia > gudang sesuai > merk sama > Baik > kode terkecil", () => {
    // baru (CGA1), merk HP
    const pool = [
      A("K1", { gudang: "CGA1", merk: "HP", fisik: "service" }),    // gudang & merk cocok tapi Service → paling akhir
      A("K2", { gudang: "CGA2", merk: "HP", fisik: "baik" }),       // gudang lain
      A("K3", { gudang: "CGA1", merk: "LENOVO", fisik: "baik" }),   // merk beda
      A("K4", { gudang: "CGA1", merk: "HP", fisik: null }),         // cocok, belum dicek
      A("K5", { gudang: "CGA1", merk: "HP", fisik: "baik" }),       // cocok, Baik → menang
    ];
    const s = buildSaran([I("i1", { merk: "hp" })], pool)[0];
    expect(s.kode_asset).toBe("K5");
    expect(s.kandidat).toEqual(["K4", "K3", "K2", "K1"]);
    expect(s.jumlah_kandidat).toBe(5);
  });

  it("SN cocok tetap disarankan walau fisik Rusak / gudang CGA2 untuk barang baru (diberi tanda fisik_cek); CGA3 tidak", () => {
    const s = buildSaran([I("i1", { serial_number: "SN77777" })], [A("K1"), A("K9", { deskripsi: "PC SN77777", gudang: "CGA2", fisik: "rusak" })]);
    expect(s[0]).toMatchObject({ kode_asset: "K9", alasan: "sn", gudang: "CGA2", tanda: ["fisik_cek"] });
    const t = buildSaran([I("i1", { serial_number: "SN77777" })], [A("K1"), A("K9", { deskripsi: "PC SN77777", gudang: "CGA3" })]);
    expect(t[0]).toMatchObject({ kode_asset: "K1", alasan: "sejenis" });
    expect(t[0].catatan).toContain("SN cocok dengan K9");
  });
});
