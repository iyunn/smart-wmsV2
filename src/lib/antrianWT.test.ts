import { describe, expect, it } from "vitest";
import { kelompokkanAntrian, normalisasiNomorWT, saranTokoDariKeterangan, tujuanLangsung, type ItemAntrian } from "./antrianWT";

const it0: ItemAntrian = { item_id: "1", no_sj: "SJ-Manual/CGA/2026/12/0548", tanggal: "2026-12-20", kode_asset: "C06.000001", jenis: "PC", merk: "HP",
  serial_number: "", keterangan: "", pembawa: "GA - KHAKIM", tujuan_kode: "TK52", tujuan_nama: "KRASAK", wt_tujuan: null, cga_lpp: "CGA1", cga_dat: "CGA1" };
const mk = (o: Partial<ItemAntrian>) => ({ ...it0, ...o });

describe("antrian SJ WT", () => {
  it("nomor SJ WT dari teks atau nama PDF", () => {
    expect(normalisasiNomorWT(" sj-000575/GA/G801/XII/2026 ")).toBe("SJ-000575/GA/G801/XII/2026");
    expect(normalisasiNomorWT("SJ-000576-GA-G801-XII-2026.pdf")).toBe("SJ-000576/GA/G801/XII/2026");
    expect(normalisasiNomorWT("SJ-Manual/CGA/2026/12/0548")).toBeNull();
  });
  it("saran toko dari keterangan & tujuan langsung", () => {
    expect(saranTokoDariKeterangan("HP PCAFE / TK52 - KRASAK")).toBe("TK52");
    expect(saranTokoDariKeterangan("TQMX - KYAI SALAH / HP PCAFE")).toBe("TQMX");
    expect(saranTokoDariKeterangan("HP PCAFE")).toBeNull();
    // data asli 30 Des: kode toko saja setelah "/"
    expect(saranTokoDariKeterangan("HP PCAFE / TRQ2")).toBe("TRQ2");
    expect(saranTokoDariKeterangan("HP PCAFE / T6I5")).toBe("T6I5");
    expect(saranTokoDariKeterangan("HP PCAFE / TWUP")).toBe("TWUP");
    expect(saranTokoDariKeterangan("hp pcafe /t4s3 ")).toBe("T4S3");
    expect(saranTokoDariKeterangan("KIRIM KE TOKO TRQ2")).toBe("TRQ2");
    expect(saranTokoDariKeterangan("TRQ2 - KUDUS / HP PCAFE / TRQ2")).toBe("TRQ2");    // kode sama dua kali → tetap satu
    expect(saranTokoDariKeterangan("TRQ2 / TWUP")).toBeNull();                         // dua toko → ambigu
    expect(saranTokoDariKeterangan("HP / UNIT")).toBeNull();
    expect(saranTokoDariKeterangan("FOLLOW UP / 2026")).toBeNull();
    expect(saranTokoDariKeterangan("HP PCAFE / TOKO")).toBeNull();
    expect(saranTokoDariKeterangan("TANPA TOKO")).toBeNull();
    expect(saranTokoDariKeterangan(null)).toBeNull();
    // kode toko selalu F (franchise) / T (reguler) + 3 karakter (keterangan user 30 Des)
    expect(saranTokoDariKeterangan("HP PCAFE / KOPI")).toBeNull();
    expect(saranTokoDariKeterangan("MEJA / R7AP")).toBeNull();
    expect(saranTokoDariKeterangan("HP PCAFE / F75H")).toBe("F75H");
    expect(saranTokoDariKeterangan("FE37 - PENARUBAN")).toBe("FE37");
    expect(tujuanLangsung("G028DL")).toBe(true); expect(tujuanLangsung("cga2")).toBe(true); expect(tujuanLangsung("TK52")).toBe(false);
  });
  it("kelompok per tujuan + pembawa, maks 20, dikirim dari campuran → GA", () => {
    const items = [
      ...Array.from({ length: 23 }, (_, i) => mk({ item_id: `a${i}`, kode_asset: `C06.1${String(i).padStart(5, "0")}`, cga_lpp: i === 22 ? "CGA2" : "CGA1" })),
      mk({ item_id: "b", tujuan_kode: "G028DL", tujuan_nama: "DC", pembawa: "dev - Rama" }),
      mk({ item_id: "c", tujuan_kode: "TOKO", tujuan_nama: "TOKO TERLAMPIR", keterangan: "HP / TK52 - KRASAK" }),
      mk({ item_id: "d", tujuan_kode: "TOKO", tujuan_nama: "TOKO TERLAMPIR", wt_tujuan: "TK52" }),
    ];
    const { paket, perlu_tujuan } = kelompokkanAntrian(items, [{ departemen: "GA", nama: "Khakim", nik: "123" }], new Map([["TK52", "TK52 - KRASAK"]]));
    expect(perlu_tujuan.map((x) => [x.item_id, x.saran])).toEqual([["c", "TK52"]]);
    const tk = paket.filter((p) => p.tujuan_kode === "TK52");
    expect(tk.map((p) => p.items.length)).toEqual([20, 4]);
    expect(tk[0].dikirim_dari).toBe("CGA1");
    expect(tk[1].dikirim_dari).toBe("GA");                       // CGA1 + CGA2
    // 30 Des: kode baru dimutasi WT ke CGA, belum ada di LPP ("-") → GA walau DAT bilang CGA1
    const baru = kelompokkanAntrian([mk({ item_id: "n1", cga_lpp: "CGA1" }), mk({ item_id: "n2", kode_asset: "C06.999999", cga_lpp: "", cga_dat: "CGA1" })], [], new Map());
    expect(baru.paket[0].dikirim_dari).toBe("GA");
    expect(baru.paket[0].cga).toEqual({ CGA1: 1, "?": 1 });
    expect(tk[0].pembawa).toMatchObject({ nik: "123", dibawa_oleh: "GA", terdaftar: true });
    expect(tk[0].dikirim_ke).toBe("TOKO"); expect(tk[0].toko).toBe("TK52");
    const dc = paket.find((p) => p.tujuan_kode === "G028DL")!;
    expect(dc).toMatchObject({ dikirim_ke: "G028DL", toko: null });
    expect(dc.pembawa).toMatchObject({ departemen: "DEV", dibawa_oleh: "GA", nik: "0", terdaftar: false });
    expect(dc.peringatan.join(" ")).toMatch(/belum ada di Master Pembawa/);
  });
  it("satu paket = satu No SJ SmartWMS (catatan 30 Des): SJ lain bertujuan + pembawa sama tidak digabung, urut tanggal", () => {
    const items = [
      mk({ item_id: "x1", no_sj: "SJ/0575", tanggal: "2026-12-29", kode_asset: "C06.000003" }),
      mk({ item_id: "y1", no_sj: "SJ/0504", tanggal: "2026-12-23", kode_asset: "C06.000001" }),
      mk({ item_id: "y2", no_sj: "SJ/0504", tanggal: "2026-12-23", kode_asset: "C06.000002" }),
      // satu SJ TOKO TERLAMPIR dengan dua tujuan WT → dua paket
      mk({ item_id: "t1", no_sj: "SJ/0600", tanggal: "2026-12-30", tujuan_kode: "TOKO", wt_tujuan: "TK52" }),
      mk({ item_id: "t2", no_sj: "SJ/0600", tanggal: "2026-12-30", tujuan_kode: "TOKO", wt_tujuan: "T7LO" }),
    ];
    const { paket } = kelompokkanAntrian(items, [], new Map());
    expect(paket.map((p) => [p.no_sj, p.items.map((i) => i.item_id).join(",")])).toEqual([
      ["SJ/0504", "y1,y2"], ["SJ/0575", "x1"], ["SJ/0600", "t2"], ["SJ/0600", "t1"],
    ]);
    expect(new Set(paket.map((p) => p.key)).size).toBe(paket.length);       // kunci unik
    expect(paket.every((p) => p.key.split("|")[0] === p.tujuan_kode)).toBe(true);
    expect(paket[0].tanggal).toBe("2026-12-23");
  });
});
