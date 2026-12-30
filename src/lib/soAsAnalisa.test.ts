import { describe, expect, it } from "vitest";
import { analisa, samaAS, sisaHari, tanggalWib, type JawabanA, type TokoA } from "./soAsAnalisa";

const T = (kdtk: string, as: [string, string, string], am: [string, string], status: TokoA["status"] = "aktif", keterangan = ""): TokoA => ({
  kdtk, jenis_toko: kdtk[0] as "F" | "T", nama_toko: `TOKO ${kdtk}`, status, keterangan,
  as_ins: as[0], as_nik: as[1], as_nama: as[2], am_ins: am[0], am_nik: am[1], am_nama: am[1],
});
let id = 0;
const J = (kdtk: string | null, nik: string | null, nama: string, cap: string, o: Partial<JawabanA> = {}): JawabanA => ({
  id: ++id, baris: id + 1, sumber: "gform", sah: true, cap_waktu: cap, nik, nama_as: nama, nik_nama: `${nik ?? ""}-${nama}`, tanggal_so: cap.slice(0, 10),
  kdtk, toko_teks: kdtk ?? "TEST", nama_toko: "", barcode: "Sudah", label: "Baru (QR)", kendala: "Aman tidak ada kendala apapun", alat: "PDA",
  jam: "", bukti_url: "", ...o,
});
const APO: [string, string, string] = ["APO", "2011010980", "AGUS SUPRIYANTO"];
const DWR: [string, string, string] = ["DWR", "2006009989", "DWI RETNONINGSIH"];
const KML: [string, string, string] = ["KML", "2010014355", "KAMAL"];
const APN: [string, string] = ["APN", "1997001444"];
const ARW: [string, string] = ["ARW", "2003001028"];

describe("SO Aktiva AS — analisa", () => {
  const area = [
    { ...T("F75H", APO, APN), am_nama: "ANIS PURNAWAN" }, { ...T("FC4S", APO, APN), am_nama: "ANIS PURNAWAN" }, { ...T("TK52", APO, APN), am_nama: "ANIS PURNAWAN" },
    { ...T("TX88", DWR, APN), am_nama: "ANIS PURNAWAN" },
    { ...T("T7LO", KML, ARW), am_nama: "ARIS WIBOWO" },
    T("FCCJ", ["", "", ""], ["", ""], "tutup", "TUTUP 10 OKT 18"), T("FTPX", ["", "", ""], ["", ""], "take_over", "FTPX TO FDAT"),
  ];
  const jaw = [
    J("F75H", "2011010980", "AGUS SUPRIYANTO", "2026-12-02T09:00:00+07:00", { barcode: "Belum" }),
    J("F75H", "201101098", "Agus Supriyanto", "2026-12-20T09:00:00+07:00", { barcode: "Sudah tapi rusak / hilang (Perlu cetak ulang)" }),   // NIK salah ketik, nama sama
    J("FC4S", "2015073200", "BUDI", "2026-12-28T10:00:00+07:00"),                        // AS lain
    J("TX88", "2006009989", "DWI", "2026-12-27T23:30:00+07:00"),                         // 27 Des WIB
    J("FCCJ", "x", "X", "2026-12-03T08:00:00+07:00"), J("FTPX", "x", "X", "2026-12-03T08:00:00+07:00"),
    J("TZZZ", "x", "X", "2026-12-03T08:00:00+07:00"), J(null, "x", "X", "2026-12-03T08:00:00+07:00"),
  ];
  const h = analisa(area, jaw, "2026-12-27");
  it("ringkasan: aktif, sudah, belum, persen, AS lengkap / belum mulai", () => {
    expect(h.ringkasan).toMatchObject({ aktif: { f: 2, t: 3, total: 5 }, sudah: { f: 2, t: 1, total: 3 }, belum: 2, persen: 60,
      as_total: 3, as_lengkap: 1, as_belum_mulai: 1, am_total: 2, jawaban: 8, luar: 4, as_lain: 1, setelah_cutoff: 1, toko_dobel: 1 });
  });
  it("per AM → per AS, belum SO per AS", () => {
    const anis = h.per_am.find((a) => a.am_ins === "APN")!;
    expect(anis).toMatchObject({ am_nama: "ANIS PURNAWAN", as_n: 2, toko: { total: 4 }, sudah: { total: 3 }, persen: 75, belum: 1 });
    expect(anis.per_as.find((a) => a.as_ins === "APO")).toMatchObject({ toko: { total: 3 }, sudah: { total: 2 }, belum: ["TK52"] });
    expect(h.per_am.find((a) => a.am_ins === "ARW")).toMatchObject({ persen: 0, belum: 1 });
  });
  it("tanda per toko: AS lain, setelah cut off (jawaban pertama), dobel → jawaban terakhir", () => {
    const f = (k: string) => h.toko.find((t) => t.kdtk === k)!;
    expect(f("F75H")).toMatchObject({ sudah: true, jawaban_n: 2, as_lain: false, setelah_cutoff: false });
    expect(f("F75H").terakhir!.barcode).toMatch(/Perlu cetak ulang/);
    expect(f("FC4S")).toMatchObject({ as_lain: true, setelah_cutoff: true });
    expect(f("TX88")).toMatchObject({ as_lain: false, setelah_cutoff: false });    // 27 Des WIB = hari cut off → belum lewat
    expect(f("TK52").sudah).toBe(false);
  });
  it("di luar pembagian area dengan alasan", () => {
    expect(h.luar.map((l) => [l.jawaban.kdtk, l.alasan])).toEqual([["FCCJ", "toko_tutup"], ["FTPX", "take_over"], ["TZZZ", "tidak_ada"], [null, "kode_tak_terbaca"]]);
  });
  it("kondisi dari jawaban terbaru tiap toko", () => {
    expect(h.kondisi.barcode).toEqual([
      { nilai: "Sudah", n: 2, toko: ["FC4S", "TX88"] },
      { nilai: "Sudah tapi rusak / hilang (Perlu cetak ulang)", n: 1, toko: ["F75H"] },
    ]);
  });
  it("samaAS, tanggalWib, sisaHari", () => {
    expect(samaAS({ as_nik: "1", as_nama: "BUDI CAHYONO" }, { nik: "2", nama_as: "budi cahyono" })).toBe(true);
    expect(samaAS({ as_nik: "1", as_nama: "BUDI CAHYONO" }, { nik: "2", nama_as: "SUTARDI" })).toBe(false);
    expect(samaAS({ as_nik: "1", as_nama: "MOHAMAD MUKHLIS CHANIF" }, { nik: null, nama_as: "Mohamad Mukhlis" })).toBe(true);
    expect(tanggalWib("2026-12-27T17:30:00Z")).toBe("2026-12-28");
    expect(sisaHari("2026-12-31", "2026-12-30")).toBe(1); expect(sisaHari("2026-12-25", "2026-12-30")).toBe(-5);
  });
  it("data EDP (tempelan) ikut sudah SO, terpisah; nok tidak dihitung", () => {
    const e = (k: string, o: Partial<JawabanA> = {}) => J(k, null, "", "", { sumber: "edp", cap_waktu: null, tanggal_so: null, ...o });
    const h2 = analisa(area, [...jaw, e("TK52"), e("F75H"), e("T7LO", { sah: false }), J("TK52", "x", "X", "2026-12-04T08:00:00+07:00", { sah: false })], "2026-12-27");
    expect(h2.ringkasan).toMatchObject({ sudah: { total: 4 }, lengkap: 1, tanpa_gform: 1, gform_saja: 2, tidak_sah: 2, persen: 80, jawaban: 8 });
    expect(h2.mode).toBe("tempel");
    const f = (k: string) => h2.toko.find((t) => t.kdtk === k)!;
    expect(f("TK52")).toMatchObject({ sudah: true, kategori: "tanpa_gform", dasar: "tempel", jawaban_n: 0, terakhir: null, as_lain: false, setelah_cutoff: false });
    expect(f("F75H").kategori).toBe("lengkap"); expect(f("T7LO").sudah).toBe(false);
    expect(h2.per_am.find((a) => a.am_ins === "APN")).toMatchObject({ sudah: { total: 4 }, lengkap: 1, tanpa_gform: 1, persen: 100 });
    expect(h2.as_tanpa_gform.map((a) => [a.as_ins, a.toko])).toEqual([["APO", ["TK52"]]]);
    expect(h2.kondisi.barcode.reduce((n, k) => n + k.n, 0)).toBe(3);     // EDP tak punya isi jawaban
  });
  it("14c2: file data SO AS → sudah = Tanggal OAT; tempelan diabaikan; selisih Gform tanpa OAT + solusi; sebagian", () => {
    const e = (k: string) => J(k, null, "", "", { sumber: "edp", cap_waktu: null, tanggal_so: null });
    const oat = (status: "sudah" | "sebagian" | "belum", tgl: string | null) => ({ status, tgl_awal: tgl, tgl_akhir: tgl, aset: 10, aset_oat: status === "sudah" ? 10 : status === "sebagian" ? 4 : 0 });
    const ds = { jenis: ["FRC", "REG"] as ("FRC" | "REG")[], toko: new Map([
      ["F75H", oat("sudah", "2026-12-02")], ["FC4S", oat("belum", null)], ["TK52", oat("sebagian", "2026-12-28")], ["TX88", oat("belum", null)], ["T7LO", oat("sudah", "2026-12-03")],
    ]) };
    const h3 = analisa(area, [...jaw, e("FC4S")], "2026-12-27", ds, "2026-12-30");
    expect(h3.mode).toBe("oat");
    const f = (k: string) => h3.toko.find((t) => t.kdtk === k)!;
    expect(f("F75H")).toMatchObject({ sudah: true, kategori: "lengkap", dasar: "oat", selisih: null });
    expect(f("FC4S")).toMatchObject({ sudah: false, kategori: "gform_saja", data_so: false });          // tempelan diabaikan, OAT belum
    expect(f("FC4S").selisih).toEqual({ umur: 2, solusi: "Silakan buat CO ke EDP", tanggal: "2026-12-28" });
    expect(f("TX88").selisih).toMatchObject({ umur: 3, solusi: "Silakan buat CO ke EDP" });
    expect(f("TK52")).toMatchObject({ sudah: true, kategori: "tanpa_gform", setelah_cutoff: true });   // sebagian = sudah; OAT 28 Des > cut off
    expect(f("T7LO")).toMatchObject({ sudah: true, kategori: "tanpa_gform", setelah_cutoff: false });
    expect(h3.ringkasan).toMatchObject({ sudah: { total: 3 }, persen: 60, lengkap: 1, tanpa_gform: 2, gform_saja: 0, selisih: 2, sebagian: 1, setelah_cutoff: 1 });
    expect(h3.as_tanpa_gform.map((a) => [a.as_ins, a.toko])).toEqual([["APO", ["TK52"]], ["KML", ["T7LO"]]]);
    expect(h3.per_am.find((a) => a.am_ins === "APN")).toMatchObject({ sudah: { total: 2 }, lengkap: 1, tanpa_gform: 1, selisih: 2 });
    // hanya REG yang diunggah → FRC memakai cadangan (tempelan / Gform)
    const h4 = analisa(area, [...jaw, e("FC4S")], null, { jenis: ["REG"], toko: ds.toko }, "2026-12-30");
    expect(h4.mode).toBe("campur");
    expect(h4.toko.find((t) => t.kdtk === "FC4S")).toMatchObject({ dasar: "tempel", sudah: true, kategori: "lengkap", selisih: null });
    expect(h4.toko.find((t) => t.kdtk === "TX88")).toMatchObject({ dasar: "oat", sudah: false, selisih: { umur: 3 } });
  });
  it("solusi selisih: rumus Tim Aset", async () => {
    const { solusiSelisih } = await import("./soAsAnalisa");
    expect(solusiSelisih(0)).toBe("Proses H+1"); expect(solusiSelisih(1)).toBe("Proses H+1"); expect(solusiSelisih(2)).toBe("Silakan buat CO ke EDP");
  });
  it("tanpa cut off → tidak ada tanda terlambat", () => {
    expect(analisa(area, jaw, null).ringkasan.setelah_cutoff).toBe(0);
  });
});
