import { describe, expect, it } from "vitest";
import { AreaError, barisJudulArea, olahArea, ringkasArea } from "./soAsArea";

const H = ["NO", "", "KODE", "TOKO", "LIST", "KELAS", "TGL BUKA", "EMAIL", "KEC", "INS", "SPV", "INS", "AM", "", "", "", "AM", "INS", "NIK"];
const toko = (no: number, kode: string, nama: string, as: string, am: string, o: Partial<{ email: string; asIns: string; amIns: string }> = {}) =>
  [String(no), kode[0], kode, nama, `${kode}-${nama}`, "STANDARD (SDS)", "2017-09-30", o.email ?? `id${kode}@smg.indomaret.co.id`, "KEC X",
    o.asIns ?? "APO", as, o.amIns ?? "APN", am, "", "", "1", "ANIS PURNAWAN", "APN", "1997001444"];

describe("SO Aktiva AS — pembagian area", () => {
  const rows = [
    ["AREA DEPARTEMENT"], ["PEMBAGIAN AREA SUPERVISOR CABANG SEMARANG"], ["PERIODE  : DESEMBER 2026"], ["3"],
    H, ["CABANG SEMARANG", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "AM", "INS", "NIK"],
    toko(1, "F75H", "WONOREJO DEMAK", "2011010980-AGUS SUPRIYANTO", "1997001444-ANIS PURNAWAN"),
    toko(2, "fc4s", "KUDUS DEMAK KM 10", "2011010980-AGUS SUPRIYANTO", "1997001444-ANIS PURNAWAN"),
    toko(3, "TX88", "BANJARSARI", "2006009989 - DWI RETNONINGSIH", "2003001028-ARIS WIBOWO", { asIns: "dwr", amIns: "ARW" }),
    ["", "TOKO TUTUP PERMANENT", "", "TUTUP TOKO"],
    toko(1, "FCCJ", "SUYUDONO 151 B  (TUTUP 10 OKT 18)", "TOKO TUTUP", "TOKO TUTUP"),
    toko(2, "TU81", "WIRADESA", "TOKO TUTUP", "TOKO TUTUP"),
    ["TOKO TAKE OVER"],
    toko(1, "FT64", "GEMAH RAYA", "TOKO TO", "TOKO TO", { email: "FT64 TO FT3E" }),
    ["21"], [],
  ];
  it("baris judul, periode, angka jumlah, status per baris", () => {
    const h = olahArea(rows);
    expect(barisJudulArea(rows)).toBe(4);
    expect(h).toMatchObject({ periode: "2026-12", jumlah_di_file: 3, peringatan: [] });
    expect(ringkasArea(h)).toEqual({ aktif: 3, f: 2, t: 1, tutup: 2, take_over: 1, as: 2, am: 2 });
    expect(h.toko[0]).toMatchObject({ baris: 7, kdtk: "F75H", jenis_toko: "F", status: "aktif", as_ins: "APO", as_nik: "2011010980", as_nama: "AGUS SUPRIYANTO", am_ins: "APN", am_nama: "ANIS PURNAWAN" });
    expect(h.toko[1].kdtk).toBe("FC4S");
    expect(h.toko[2]).toMatchObject({ as_ins: "DWR", as_nik: "2006009989", as_nama: "DWI RETNONINGSIH", am_ins: "ARW" });
    expect(h.toko.find((t) => t.kdtk === "FCCJ")).toMatchObject({ status: "tutup", nama_toko: "SUYUDONO 151 B", keterangan: "TUTUP 10 OKT 18", as_nama: "" });
    expect(h.toko.find((t) => t.kdtk === "TU81")!.status).toBe("tutup");
    expect(h.toko.find((t) => t.kdtk === "FT64")).toMatchObject({ status: "take_over", keterangan: "FT64 TO FT3E" });
  });
  it("judul turun & kolom bergeser tetap terbaca (bukan dari posisi)", () => {
    const geser = rows.map((r) => ["", ...r]);
    const h = olahArea([["catatan"], ...geser]);
    expect(ringkasArea(h).aktif).toBe(3);
    expect(h.toko[0].as_nama).toBe("AGUS SUPRIYANTO");
  });
  it("peringatan: jumlah beda, kode dobel, kode salah, toko tanpa AS", () => {
    const r2 = [...rows.slice(0, 6), toko(1, "F75H", "A", "2011010980-X", "1997001444-Y"), toko(2, "F75H", "B", "2011010980-X", "1997001444-Y"),
      toko(3, "R7AP", "C", "2011010980-X", "1997001444-Y"), toko(4, "TX99", "D", "", "1997001444-Y")];
    const h = olahArea(r2);
    expect(h.peringatan.join(" | ")).toMatch(/Angka jumlah toko di file 3, yang terbaca aktif 2/);
    expect(h.peringatan.join(" | ")).toMatch(/lebih dari sekali.*F75H/);
    expect(h.peringatan.join(" | ")).toMatch(/R7AP \(baris 9\)/);
    expect(h.peringatan.join(" | ")).toMatch(/Toko aktif tanpa AS: TX99/);
    expect(h.toko.find((t) => t.kdtk === "F75H")!.nama_toko).toBe("B");     // baris terakhir menang
  });
  it("bukan file pembagian area → error jelas", () => {
    expect(() => olahArea([["Nama", "Alamat"], ["a", "b"]])).toThrow(AreaError);
    expect(() => olahArea([H])).toThrow(/Tidak ada baris toko/);
  });
});
