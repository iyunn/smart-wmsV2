import { describe, expect, it } from "vitest";
import { buatCSV, cekBaris, namaFileAssignment, petakanTujuan, subDeptDariDAT } from "./oracleAssignment";

describe("CSV TEMPLATE_ASSIGNMENT Oracle (12a)", () => {
  it("memetakan tujuan SJ ke NEW_TOKO / NEW_DEPT sesuai contoh Fillian", () => {
    expect(petakanTujuan("TDKF")).toMatchObject({ jenis: "toko", toko: "TDKF", dept: "000000", yakin: true });
    expect(petakanTujuan("tu46")).toMatchObject({ jenis: "toko", toko: "TU46", dept: "000000" });
    expect(petakanTujuan("CGA3")).toMatchObject({ jenis: "dept", toko: "0000", dept: "CGA3", yakin: true });
    expect(petakanTujuan("HRD")).toMatchObject({ jenis: "dept", dept: "HRD", yakin: true });
    expect(petakanTujuan("GA")).toMatchObject({ jenis: "dept", dept: "GA", yakin: true });
    expect(petakanTujuan("G801")).toMatchObject({ jenis: "dept", dept: "G801", yakin: true });
    expect(petakanTujuan("EDP")).toMatchObject({ jenis: "dept", dept: "EDP", yakin: false });
    expect(petakanTujuan("G028DL")).toMatchObject({ jenis: "dept", dept: "G028DL", yakin: false });
    expect(petakanTujuan("TOKO")).toMatchObject({ jenis: "?", yakin: false });
    expect(petakanTujuan("")).toMatchObject({ jenis: "?" });
    expect(petakanTujuan("TOKO TERLAMPIR X")).toMatchObject({ jenis: "?" });
  });

  it("sub-coce DAT → NEW_SUB_DEPT", () => {
    expect(subDeptDariDAT("0")).toBe("00000000");
    expect(subDeptDariDAT(0)).toBe("00000000");
    expect(subDeptDariDAT(null)).toBe("00000000");
    expect(subDeptDariDAT(" pcafe ")).toBe("PCAFE");
  });

  it("validasi baris: toko ATAU dept, format kolom", () => {
    expect(cekBaris({ serial_number: "Q06.000436", new_toko: "TDKF", new_dept: "000000", new_sub_dept: "00000000" })).toBeNull();
    expect(cekBaris({ serial_number: "C06.049457", new_toko: "0000", new_dept: "CGA3", new_sub_dept: "00000000" })).toBeNull();
    expect(cekBaris({ serial_number: "Q06.000529", new_toko: "0000", new_dept: "CGA2", new_sub_dept: "YCGOLD" })).toBeNull();
    expect(cekBaris({ serial_number: "C06.000001", new_toko: "0000", new_dept: "000000", new_sub_dept: "00000000" })).toMatch(/isi salah satu/);
    expect(cekBaris({ serial_number: "C06.000001", new_toko: "TDKF", new_dept: "GA", new_sub_dept: "00000000" })).toMatch(/salah satu harus default/);
    expect(cekBaris({ serial_number: "C06-1", new_toko: "TDKF", new_dept: "000000", new_sub_dept: "00000000" })).toMatch(/format/);
    expect(cekBaris({ serial_number: "C06.000001", new_toko: "TDK", new_dept: "000000", new_sub_dept: "00000000" })).toMatch(/NEW_TOKO/);
    expect(cekBaris({ serial_number: "C06.000001", new_toko: "TDKF", new_dept: "000000", new_sub_dept: "PC-AFE" })).toMatch(/NEW_SUB_DEPT/);
  });

  it("CSV persis seperti contoh: header, koma, CRLF, tanpa enter di akhir", () => {
    const csv = buatCSV([
      { serial_number: "c06.049457", new_toko: "0000", new_dept: "cga3", new_sub_dept: "00000000" },
      { serial_number: "Q06.000520", new_toko: "TU46", new_dept: "000000", new_sub_dept: "PCAFE" },
    ]);
    expect(csv).toBe("SERIAL_NUMBER,NEW_TOKO,NEW_DEPT,NEW_SUB_DEPT\r\nC06.049457,0000,CGA3,00000000\r\nQ06.000520,TU46,000000,PCAFE");
  });

  it("nama file memakai tanggal WIB", () => {
    expect(namaFileAssignment(new Date("2026-11-11T03:00:00Z"))).toBe("TEMP_ASSIGNMENT_SMG_20261111.csv");
    expect(namaFileAssignment(new Date("2026-12-24T18:30:00Z"))).toBe("TEMP_ASSIGNMENT_SMG_20261225.csv"); // 01.30 WIB
  });
});
