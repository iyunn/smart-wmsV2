import { describe, expect, it } from "vitest";
import { bacaLinkSheet, olahJawaban, parseNikNama, parsePeriode, parseToko, parseWaktu, petaKolom, samarkanLink, urutanTanggal } from "./soAs";

const JUDUL = ["Cap waktu", "Periode SO AS", "NIK - Nama", "Tanggal SO AS", "Kode - Nama Toko",
  "Unggah Bukti Hasil SO\n\nPerhatikan Contoh Foto", "Apa Toko ini sudah menerima / ada Barcode yang di dalam Amplop Coklat dari GA",
  "Toko ter pasang label yang mana ? ", "Beri tau kami ada kendala apa saat proses scan Label QR", "Jam Mulai - Jam Selesai (09:00 - 10:30)",
  "Proses SO Menggunakan ?", "", "", "nok"];

describe("SO Aktiva AS — olah jawaban Gform", () => {
  it("periode", () => {
    expect(parsePeriode("Periode Desember 2026")).toBe("2026-12");
    expect(parsePeriode("Periode Aug 2026")).toBe("2026-08");
    expect(parsePeriode("periode  mei 2024")).toBe("2024-05");
    expect(parsePeriode("Periode Sept. 2025")).toBe("2025-09");
    expect(parsePeriode("Desember")).toBeNull();
  });
  it("NIK - Nama", () => {
    expect(parseNikNama("2013025123-Mohamad Mukhlis Chanif")).toEqual({ nik: "2013025123", nama: "Mohamad Mukhlis Chanif" });
    expect(parseNikNama("2011003226 - ANDRIYANTO")).toEqual({ nik: "2011003226", nama: "ANDRIYANTO" });
    expect(parseNikNama("123 coba")).toEqual({ nik: null, nama: "123 coba" });
    expect(parseNikNama("ANDRI")).toEqual({ nik: null, nama: "ANDRI" });
  });
  it("Kode - Nama Toko (F/T + 3)", () => {
    expect(parseToko("F75H - WONOREJO DEMAK")).toEqual({ kdtk: "F75H", nama: "WONOREJO DEMAK" });
    expect(parseToko("T3TB-TAMTAMA")).toEqual({ kdtk: "T3TB", nama: "TAMTAMA" });
    expect(parseToko("tk50 sukarnohata weleri")).toEqual({ kdtk: "TK50", nama: "sukarnohata weleri" });
    expect(parseToko("TWR8")).toEqual({ kdtk: "TWR8", nama: "" });
    expect(parseToko("TAO7_FATMAWATI")).toEqual({ kdtk: "TAO7", nama: "FATMAWATI" });
    expect(parseToko("Tw7h_donorejo")).toEqual({ kdtk: "TW7H", nama: "donorejo" });
    expect(parseToko("TOKO_TK50_WELERI").kdtk).toBe("TK50");
    expect(parseToko("TOKO TK50 WELERI").kdtk).toBe("TK50");
    expect(parseToko("R7AP - X").kdtk).toBeNull();
    expect(parseToko("WELERI").kdtk).toBeNull();
  });
  it("urutan tanggal dideteksi dari seluruh kolom", () => {
    expect(urutanTanggal(["01/02/2026", "29/12/2026 11.41.05"])).toBe("DMY");
    expect(urutanTanggal(["12/29/2026 11:41:05", "01/02/2026"])).toBe("MDY");
    expect(urutanTanggal(["01/02/2026"])).toBe("DMY");
  });
  it("waktu: titik / titik dua / ISO, tanggal mustahil ditolak", () => {
    expect(parseWaktu("29/12/2026 11.41.05", "DMY")).toEqual({ tanggal: "2026-12-29", jam: "11:41:05" });
    expect(parseWaktu("12/29/2026 9:05:01", "MDY")).toEqual({ tanggal: "2026-12-29", jam: "09:05:01" });
    expect(parseWaktu("2024-04-26 16:05:27.041", "DMY")).toEqual({ tanggal: "2024-04-26", jam: "16:05:27" });
    expect(parseWaktu("25/04/2024", "DMY")).toEqual({ tanggal: "2024-04-25", jam: null });
    expect(parseWaktu("31/02/2026", "DMY").tanggal).toBeNull();
    expect(parseWaktu("", "DMY").tanggal).toBeNull();
    // salah ketik AS di data asli
    expect(parseWaktu("6/6/0024", "DMY").tanggal).toBe("2024-06-06");
    expect(parseWaktu("8/17/0024", "DMY").tanggal).toBe("2024-08-17");     // urutan utama mustahil → kebalikannya
    expect(parseWaktu("05/05/25", "DMY").tanggal).toBe("2025-05-05");
    expect(parseWaktu("01/01/1900", "DMY").tanggal).toBeNull();
    expect(parseWaktu("10/03/2026", "DMY").tanggal).toBe("2026-03-10");     // keduanya sah → urutan utama
  });
  it("kolom dicari dari judul, bukan posisi", () => {
    const { kolom, hilang } = petaKolom(["x", ...JUDUL]);
    expect(hilang).toEqual([]);
    expect(kolom.cap_waktu).toBe(1); expect(kolom.alat).toBe(11);
    expect(petaKolom(["Cap waktu", "Nama"]).hilang).toEqual(["Periode SO AS", "NIK - Nama", "Tanggal SO AS", "Kode - Nama Toko"]);
  });
  it("olahJawaban: baris kosong dilewati, nomor baris sheet, WIB", () => {
    const rows = [JUDUL,
      ["29/12/2026 11.41.05", "Periode Desember 2026", "2000001502-SUSILOWATI", "29/12/2026", "F75H - WONOREJO DEMAK", "https://drive.google.com/open?id=abc", "Sudah", "Baru (QR)", "Aman tidak ada kendala apapun", "09:00 - 10:30", "PDA", "", "F75H", "ok"],
      ["", "", "", "", ""],
      ["30/12/2026 08.00.00", "Periode Desember 2026", "ANDRI", "30/12/2026", "WELERI"],
    ];
    const h = olahJawaban(rows);
    expect(h.dilewati_kosong).toBe(1); expect(h.urutan_tanggal).toBe("DMY");
    expect(h.jawaban[0]).toMatchObject({ baris: 2, cap_waktu: "2026-12-29T11:41:05+07:00", periode: "2026-12", nik: "2000001502", nama_as: "SUSILOWATI",
      tanggal_so: "2026-12-29", kdtk: "F75H", jenis_toko: "F", nama_toko: "WONOREJO DEMAK", barcode: "Sudah", label: "Baru (QR)", alat: "PDA" });
    expect(h.jawaban[1]).toMatchObject({ baris: 4, kdtk: null, nik: null, bukti_url: "" });
    expect(() => olahJawaban([["Nama", "Alamat"]])).toThrow(/Bukan sheet jawaban Gform/);
  });
  it("baris tanpa cap waktu ber-kode toko = tempelan data EDP; tanda ok/nok dari kolom tak berjudul (rumus List Toko)", () => {
    const rows = [JUDUL,
      ["29/12/2026 11.41.05", "Periode Desember 2026", "2000001502-SUSILOWATI", "29/12/2026", "F75H - WONOREJO DEMAK", "", "", "", "", "", "", "", "F75H", "ok"],
      ["30/12/2026 08.00.00", "Periode Desember 2026", "123 coba", "30/12/2026", "TXXX - Coba", "", "", "", "", "", "", "", "TXXX", "nok"],
      ["-", "Periode Desember 2026", "-", "-", "FK7F-URIP SUMOHARJO NO.238", "-", "", "", "", "", "", "", "FK7F", "ok"],
      ["-", "Periode Mei 2024", "-", "-", "TE3X-FATMAWATI 37", "-", "", "", "", "", "", "", "TE3X", "ok"],
      ["-", "Periode Desember 2026", "-", "-", "TQEQ - ANJASMORO", "-"],            // tanpa tanda → tidak sah
      ["catatan admin", "", "", "", ""],                                              // bukan data
      ["", "Periode Mei 2024", "", "", "TX61-ALUN"],                                  // cap waktu kosong
    ];
    const h = olahJawaban(rows);
    expect(h.kolom_tanda).toBe(13);
    expect(h.jawaban.map((j) => [j.kdtk, j.sumber, j.sah])).toEqual([
      ["F75H", "gform", true], ["TXXX", "gform", false], ["FK7F", "edp", true], ["TE3X", "edp", true], ["TQEQ", "edp", false],
    ]);
    expect(h.jawaban[2]).toMatchObject({ cap_waktu: null, nik: null, nama_as: "", nik_nama: "", tanggal_so: null, bukti_url: "", periode: "2026-12" });
    expect(h.dilewati_tanpa_cap).toBe(1); expect(h.dilewati_kosong).toBe(1);
  });
  it("tanpa kolom tanda → semua baris sah", () => {
    const h = olahJawaban([JUDUL.slice(0, 11), ["29/12/2026 11.41.05", "Periode Desember 2026", "X", "29/12/2026", "F75H"]]);
    expect(h.kolom_tanda).toBeNull(); expect(h.jawaban[0].sah).toBe(true);
  });
  it("link Google Sheets: id + gid, samaran tidak memuat id utuh", () => {
    const L = "https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit?usp=sharing#gid=123456";
    expect(bacaLinkSheet(L)).toEqual({ id: "1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789", gid: "123456" });
    expect(bacaLinkSheet("https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789/edit")!.gid).toBe("0");
    expect(bacaLinkSheet("https://evil.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789")).toBeNull();
    expect(bacaLinkSheet("http://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789")).toBeNull();
    const s = samarkanLink(L);
    expect(s).not.toContain("1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"); expect(s).toContain("tab 123456");
  });
});
