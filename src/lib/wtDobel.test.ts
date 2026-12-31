import { describe, expect, it } from "vitest";
import { analisaDobel, bacaDaftarKode, tanggalWT, type BarisWT } from "./wtDobel";

// contoh berpola sama dengan kasus nyata dari user (31 Des, data disamarkan) — SJ-000101 & SJ-000102 tanpa BTB di antaranya
const ASLI: BarisWT[] = [
  ["30-December-2026", "BTB-000001/TBBB/G801/XII/2026", "Penerimaan Mutasi", "TAAA", "TBBB"],
  ["25-December-2026", "SJ-000102/GA/G801/XII/2026", "Surat Jalan Mutasi", "TAAA", "TBBB"],
  ["25-December-2026", "SJ-000101/GA/G801/XII/2026", "Surat Jalan Mutasi", "CGA1", "TAAA"],
  ["15-December-2026", "BTB-000001/10/G801/XI/2026", "Penerimaan Alokasi Barang", "\u00a0", "CGA1"],
];

describe("tanggalWT", () => {
  it("format WT → ISO", () => {
    expect(tanggalWT("30-December-2026")).toBe("2026-12-30");
    expect(tanggalWT("5-Feb-2027")).toBe("2027-02-05");
    expect(tanggalWT("31-February-2026")).toBeNull();
    expect(tanggalWT("")).toBeNull();
  });
});

describe("analisaDobel (15a)", () => {
  it("contoh asli: SJ-000101 → SJ-000102 dobel, berurutan; urut terlama dulu", () => {
    const h = analisaDobel(ASLI);
    expect(h.status).toBe("dobel");
    expect(h.grup).toHaveLength(1);
    expect(h.grup[0].sj.map((s) => s.nomor)).toEqual(["SJ-000101/GA/G801/XII/2026", "SJ-000102/GA/G801/XII/2026"]);
    expect(h.grup[0].berurutan).toBe(true);
    expect(h.riwayat.map((r) => r.jenis)).toEqual(["btb", "sj", "sj", "btb"]);
    expect(h.riwayat[0].dari).toBe("");
  });
  it("SJ → BTB → SJ (terakhir belum di-BTB) = aman", () => {
    expect(analisaDobel([
      ["30-December-2026", "SJ-000640/GA/G801/XII/2026", "Surat Jalan Mutasi", "CGA1", "T7LO"],
      ["28-December-2026", "BTB-000004/TK52/G801/XII/2026", "Penerimaan Mutasi", "CGA1", "TK52"],
      ["27-December-2026", "SJ-000590/GA/G801/XII/2026", "Surat Jalan Mutasi", "CGA1", "TK52"],
    ]).status).toBe("aman");
  });
  it("2 SJ terakhir tanpa BTB (tidak berurutan) = dobel, berurutan false; 3 SJ = satu grup", () => {
    const h = analisaDobel([
      ["31-December-2026", "SJ-000655/GA/G801/XII/2026", "Surat Jalan Mutasi", "CGA2", "TTWM"],
      ["20-December-2026", "SJ-000610/GA/G801/XII/2026", "Surat Jalan Mutasi", "CGA2", "TTWM"],
    ]);
    expect(h).toMatchObject({ status: "dobel", grup: [{ berurutan: false }] });
    const t = analisaDobel([
      ["26-December-2026", "SJ-000602/GA", "Surat Jalan Mutasi", "", ""], ["26-December-2026", "SJ-000601/GA", "Surat Jalan Mutasi", "", ""],
      ["26-December-2026", "SJ-000600/GA", "Surat Jalan Mutasi", "", ""],
    ]);
    expect(t.grup[0].sj.map((s) => s.nomor)).toEqual(["SJ-000600/GA", "SJ-000601/GA", "SJ-000602/GA"]);
    expect(t.grup[0].berurutan).toBe(true);
  });
  it("dua grup dobel terpisah BTB; dokumen lain tidak memutus rangkaian", () => {
    const h = analisaDobel([
      ["10-December-2026", "SJ-000011/GA", "Surat Jalan Mutasi", "", ""], ["09-December-2026", "PJM-1", "Peminjaman", "", ""],
      ["08-December-2026", "SJ-000010/GA", "Surat Jalan Mutasi", "", ""], ["05-December-2026", "BTB-2", "Penerimaan Mutasi", "", ""],
      ["04-December-2026", "SJ-000002/GA", "Surat Jalan Mutasi", "", ""], ["03-December-2026", "SJ-000001/GA", "Surat Jalan Mutasi", "", ""],
    ]);
    expect(h.grup.map((g) => g.sj.map((s) => s.nomor))).toEqual([["SJ-000001/GA", "SJ-000002/GA"], ["SJ-000010/GA", "SJ-000011/GA"]]);
  });
  it("riwayat kosong / hanya BTB = aman", () => {
    expect(analisaDobel([]).status).toBe("aman");
    expect(analisaDobel([ASLI[3]]).status).toBe("aman");
  });
});

describe("bacaDaftarKode", () => {
  it("kolom Excel: judul dibuang, huruf besar, spasi dibuang, dobel dihitung, salah dilaporkan", () => {
    expect(bacaDaftarKode(["Kode Aset", "c06.000123", " C06.000123 ", "C06.700001", "", null, "ABC", 12345])).toEqual({
      kode: ["C06.000123", "C06.700001"], dobel: 1, salah: ["ABC", "12345"],
    });
  });
});
