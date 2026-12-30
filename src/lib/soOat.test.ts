import { describe, expect, it } from "vitest";
import { OatError, bacaNamaSo, olahOat, ringkasPerToko, tanggalOat } from "./soOat";

const J = "Nama SO|Kode Cabang|Kode Toko|Nama Toko|Kode AT|Deskripsi|Total Unit|Tanggal OAT|Jam Mulai OAT|Jam Selesai OAT|Durasi Jam OAT|Qty Rusak OAT|Qty Hilang OAT|Qty Lebih OAT|Tanggal Verifikasi|Stiker Rusak|Qty Rusak Verifikasi|Qty Hilang Verifikasi|Qty Lebih|Flag SO Mobile|Status Comparison SO";
const B = (kdtk: string, at: string, tgl: string, o: Partial<{ unit: number; rusak: number; hilang: number; lebih: number; stiker: number; mobile: string }> = {}) =>
  `SOAS-DEC26REG-SMG|G801|${kdtk}|TOKO ${kdtk}|${at}|RAK|${o.unit ?? 1}|${tgl}|${tgl ? "15:52:11" : "-"}|${tgl ? "16:49:23" : "-"}|5817|${o.rusak ?? 0}|${o.hilang ?? 0}|${o.lebih ?? 0}||${o.stiker ?? 0}|0|0|0|${o.mobile ?? "N"}|ON PROGRESS SO`;

describe("Monitoring SO Toko — data OAT", () => {
  it("Nama SO → sumber, periode, jenis", () => {
    expect(bacaNamaSo("SOAS-DEC26FRC-SMG")).toEqual({ sumber: "AS", periode: "2026-12", jenis: "FRC" });
    expect(bacaNamaSo("SOAS-JAN27REG-SMG")).toEqual({ sumber: "AS", periode: "2027-01", jenis: "REG" });
    expect(bacaNamaSo("SOIC-NOV26REG-SMG")).toEqual({ sumber: "IC", periode: "2026-11", jenis: "REG" });
    expect(bacaNamaSo("LAIN")).toEqual({ sumber: null, periode: null, jenis: null });
  });
  it("Tanggal OAT", () => {
    expect(tanggalOat("04-DEC-26")).toBe("2026-12-04"); expect(tanggalOat("4-dec-2026")).toBe("2026-12-04");
    expect(tanggalOat("")).toBeNull(); expect(tanggalOat("-")).toBeNull(); expect(tanggalOat("31-FEB-26")).toBeNull();
  });
  it("olah + ringkas per toko: sudah / sebagian / belum, qty, stiker, mobile", () => {
    const h = olahOat([J, B("T4R2", "T06.1", "03-DEC-26", { unit: 4, rusak: 1, stiker: 1 }), B("T4R2", "T06.2", "04-DEC-26", { hilang: 2, mobile: "Y" }),
      B("TECQ", "T06.3", "03-DEC-26"), B("TECQ", "T06.4", ""), B("TRVM", "T06.5", ""), "", "x|y|z|w|v"].join("\r\n"));
    expect(h).toMatchObject({ nama_so: "SOAS-DEC26REG-SMG", sumber: "AS", jenis: "REG", periode: "2026-12", cabang: "G801" });
    expect(h.aset).toHaveLength(5);
    expect(h.peringatan.join(" ")).toMatch(/1 baris tanpa kode toko/);
    const t = ringkasPerToko(h.aset, "REG");
    expect(t.map((x) => [x.kdtk, x.status, x.aset, x.aset_oat])).toEqual([["T4R2", "sudah", 2, 2], ["TECQ", "sebagian", 2, 1], ["TRVM", "belum", 1, 0]]);
    expect(t[0]).toMatchObject({ unit: 5, rusak: 1, hilang: 2, stiker_rusak: 1, mobile: true, tgl_awal: "2026-12-03", tgl_akhir: "2026-12-04" });
  });
  it("bukan laporan OAT → error jelas", () => {
    expect(() => olahOat("Nama|Alamat|A|B|C\n1|2|3|4|5")).toThrow(OatError);
    expect(() => olahOat("")).toThrow(/kosong/);
  });
});
