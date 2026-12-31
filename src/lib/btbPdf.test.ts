import { describe, expect, it } from "vitest";
import { angkaBTB, bacaBTB, bacaKeterangan, noSP, tanggalBTB, type PotonganTeks } from "./btbPdf";

// Tata letak meniru cetakan BTB PPSP (posisi x/y dari contoh user 31 Des); isi data disamarkan.
const T = (y: number, ...xs: [number, string][]): PotonganTeks[] => xs.map(([x, str]) => ({ x, y, str }));
const kepala = (btb: string, sup = "PEMASOK UJI, CV [0099]") => [
  ...T(972, [29, "PT.INDOMARCO PRISMATAMA - SEMARANG [G801]"]), ...T(969, [588, "User ID"], [630, ":"], [641, "PETUGAS UJI"]),
  ...T(957, [29, "Nomor SP: 03G801/1234567/12/2026"]), ...T(953, [588, "Tgl Cetak"], [630, ":"], [641, "31/12/2026"]),
  ...T(941, [29, sup]), ...T(891, [29, "Nomor SJ :"]), ...T(871, [303, "BUKTI TERIMA BARANG"]), ...T(855, [338, `Nomor BTB : ${btb}`]),
  ...T(781, [29, "Kode RPS :"], [615, "Tanggal BTB : 22/December/2026"]),
  ...T(762, [252, "Barang"]), ...T(759, [567, "Harga"], [644, "PPn"], [706, "Total"]), ...T(754, [36, "No"], [491, "Kuantitas"]),
  ...T(749, [572, "(RP)"], [644, "(RP)"], [709, "(RP)"]), ...T(745, [68, "Kode Barang"], [148, "Kode Type"], [307, "Nama"], [441, "Satuan"]),
];
const item = (y: number, no: number, nama: string[], sat: string, qty: string, h: string, p: string, t: string) =>
  T(y, [33, String(no)], [59, "11111"], [141, "2222"], ...nama.map((n, i) => [209 + i * 165, n] as [number, string]), [436, sat], [521, qty], [564, h], [639, p], [705, t]);
const kaki = (y: number, gt: string, ket: string) => [
  ...T(y, [677, "Total"], [705, gt]), ...T(y - 17, [671, "Ongkir"]), ...T(y - 35, [651, "Grand Total"], [705, gt]),
  ...T(y - 57, [33, "Keterangan:"]), ...T(y - 74, [33, ket]),
  ...T(y - 117, [107, "Petugas Supplier"], [351, "Penerima Barang"], [619, "Dibuat"]), ...T(y - 210, [322, "1234567890-PETUGAS UJI"]),
];

describe("btbPdf — pembantu", () => {
  it("tanggal, angka, NO SP", () => {
    expect(tanggalBTB("22/December/2026")).toBe("2026-12-22");
    expect(tanggalBTB("5/Februari/2027")).toBe("2027-02-05");
    expect(tanggalBTB("31/02/2026")).toBeNull();
    expect(angkaBTB("1,750,000.00")).toBe(1750000);
    expect(angkaBTB("1.00")).toBe(1);
    expect(noSP("03G801/2431139/12/2026")).toBe("2431139");
  });
});

describe("bacaBTB", () => {
  it("satu halaman: kepala, barang, total, keterangan; cap RE-PRINT dibuang; '-' penutup nama dibuang", () => {
    const hal = [...kepala("7000001"),
      ...item(728, 1, ["KAMERA CCTV UJI 2 WAY"], "PCS", "1.00", "952,500.00", "104,775.00", "1,057,275"),
      ...item(710, 2, ["HARD DISK UJI 2TB", "-"], "PCS", "1.00", "1,750,000.00", "192,500.00", "1,942,500"),
      ...T(700, [300, "RE-PRINT"]),
      ...item(693, 3, ["- ADAPTOR UJI"], "UNIT", "5.00", "275,000.00", "30,250.00", "1,526,250"),
      ...kaki(614, "4,526,025", "TXYZ IDM UJI SEMARANG SN; ABC123")];
    const [b] = bacaBTB([hal]);
    expect(b).toMatchObject({ nomor_btb: "7000001", tanggal_btb: "2026-12-22", nomor_sp: "03G801/1234567/12/2026", no_sp: "1234567",
      supplier: "PEMASOK UJI, CV", kode_supplier: "0099", nomor_sj: "", keterangan: "TXYZ IDM UJI SEMARANG SN; ABC123",
      grand_total: 4526025, dibuat_ppsp: "1234567890-PETUGAS UJI", peringatan: [] });
    expect(b.items).toEqual([
      { no: 1, kode_barang: "11111", kode_type: "2222", nama: "KAMERA CCTV UJI 2 WAY", satuan: "PCS", qty: 1, harga: 952500, ppn: 104775, total: 1057275 },
      { no: 2, kode_barang: "11111", kode_type: "2222", nama: "HARD DISK UJI 2TB", satuan: "PCS", qty: 1, harga: 1750000, ppn: 192500, total: 1942500 },
      { no: 3, kode_barang: "11111", kode_type: "2222", nama: "- ADAPTOR UJI", satuan: "UNIT", qty: 5, harga: 275000, ppn: 30250, total: 1526250 },
    ]);
  });
  it("dua BTB di dua halaman + halaman lanjutan + nama terlipat; selisih Grand Total diperingatkan", () => {
    const h1 = [...kepala("7000002"), ...item(728, 1, ["MEJA UJI"], "UNIT", "1.00", "100,000.00", "11,000.00", "111,000"), ...T(718, [209, "PANJANG SEKALI"])];
    const h2 = [...item(728, 2, ["KURSI UJI"], "UNIT", "2.00", "50,000.00", "5,500.00", "111,000"), ...kaki(700, "999,999", "GA/BMT")];
    const h3 = [...kepala("7000003", "PEMASOK DUA, PT [0777]"), ...item(728, 1, ["GENSET UJI 7 KW"], "UNIT", "1.00", "6,900,000.00", "759,000.00", "7,659,000"), ...kaki(701, "7,659,000", "TFAA TOKO UJI SN: 987654321")];
    const r = bacaBTB([h1, h2, h3]);
    expect(r.map((b) => [b.nomor_btb, b.items.length, b.supplier])).toEqual([["7000002", 2, "PEMASOK UJI, CV"], ["7000003", 1, "PEMASOK DUA, PT"]]);
    expect(r[0].items[0].nama).toBe("MEJA UJI PANJANG SEKALI");
    expect(r[0].keterangan).toBe("GA/BMT");
    expect(r[0].peringatan[0]).toMatch(/≠ Grand Total/);
    expect(r[1].peringatan).toEqual([]);
  });
  it("potongan teks yang tergabung (pdfjs) tetap terbaca", () => {
    const hal = [...kepala("7000005"), ...T(728, [33, "1"], [59, "11111 2222"], [209, "MEJA UJI"], [436, "UNIT"], [521, "1.00"], [564, "1,000,000.00 110,000.00"], [705, "1,110,000"]),
      ...kaki(700, "1,110,000", "GA")];
    expect(bacaBTB([hal])[0].items[0]).toMatchObject({ kode_barang: "11111", kode_type: "2222", nama: "MEJA UJI", harga: 1000000, ppn: 110000, total: 1110000 });
  });
  it("halaman bukan BTB / tanpa barang", () => {
    expect(bacaBTB([T(500, [10, "Halaman lain"])])).toEqual([]);
    expect(bacaBTB([[...kepala("7000004"), ...kaki(614, "0", "")]])[0].peringatan).toContain("Tidak ada baris barang yang terbaca.");
  });
});

describe("bacaKeterangan", () => {
  it("atas nama · SN · kandidat kode toko", () => {
    expect(bacaKeterangan("TXYZ IDM UJI SEMARANG SN; 987654321")).toEqual({ atas_nama: "TXYZ IDM UJI SEMARANG", sn: "987654321", kode: ["TXYZ"] });
    expect(bacaKeterangan("NAMA ORANG 190 SEMARANG SN; ABCD1234")).toEqual({ atas_nama: "NAMA ORANG 190 SEMARANG", sn: "ABCD1234", kode: [] });
    expect(bacaKeterangan("TOKO UJI S/N: X1,X2")).toEqual({ atas_nama: "TOKO UJI", sn: "X1,X2", kode: [] });   // "TOKO" bukan kode toko
    expect(bacaKeterangan("HRD & PERSONALIA")).toEqual({ atas_nama: "HRD & PERSONALIA", sn: "", kode: [] });
    expect(bacaKeterangan("F57U / T9XD gabungan sn;1")).toMatchObject({ kode: ["F57U", "T9XD"], sn: "1" });
  });
});
