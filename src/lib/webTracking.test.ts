import { describe, expect, it } from "vitest";
import { WT_KETERANGAN_MAKS, formatPembawa, keteranganWT, namaValidWT, nikWT, parsePembawa, wtDibawaOleh, wtDikirimDari } from "./webTracking";

describe("aturan Web Tracking", () => {
  it("Dibawa Oleh: departemen di luar daftar WT → GA", () => {
    expect(wtDibawaOleh("edp")).toBe("EDP");
    expect(wtDibawaOleh("DEV")).toBe("GA");
    expect(wtDibawaOleh("")).toBe("GA");
  });
  it("Dikirim Dari: satu CGA → CGA itu, campuran → GA", () => {
    expect(wtDikirimDari(["CGA1", "cga1"])).toBe("CGA1");
    expect(wtDikirimDari(["CGA1", "CGA2"])).toBe("GA");
    expect(wtDikirimDari([null, ""])).toBe("GA");
    expect(wtDikirimDari(["CGA1", null])).toBe("GA");      // satu kode belum ada di LPP → GA (30 Des)
    expect(wtDikirimDari(["CGA2", "-"])).toBe("GA");
    expect(wtDikirimDari([])).toBe("GA");
  });
  it("pembawa: parse & format", () => {
    expect(parsePembawa("GA - KHAKIM")).toEqual({ departemen: "GA", nama: "KHAKIM" });
    expect(parsePembawa("dev - Rama")).toEqual({ departemen: "DEV", nama: "Rama" });
    expect(parsePembawa("NARKO")).toEqual({ departemen: "GA", nama: "NARKO" });
    expect(formatPembawa("ga", " Khakim ")).toBe("GA - Khakim");
  });
  it("NIK & nama untuk WT", () => {
    expect(nikWT("")).toBe("0"); expect(nikWT("2015073200")).toBe("2015073200"); expect(nikWT("12a")).toBe("0");
    expect(namaValidWT("KHAKIM")).toBe(true); expect(namaValidWT("RAMA 2")).toBe(false);
  });
});

describe("keteranganWT (11h)", () => {
  it("apa adanya; kosong tetap kosong; spasi & baris baru dirapikan", () => {
    expect(keteranganWT("TTWM - Bhakti 83")).toEqual({ teks: "TTWM - Bhakti 83", terpotong: false });
    expect(keteranganWT("")).toEqual({ teks: "", terpotong: false });
    expect(keteranganWT(null)).toEqual({ teks: "", terpotong: false });
    expect(keteranganWT("  ganti\n unit   lama ")).toEqual({ teks: "ganti unit lama", terpotong: false });
  });
  it("karakter yang ditolak ASP.NET dibersihkan", () => {
    expect(keteranganWT("rak <A1> &#39;x")).toEqual({ teks: "rak A1 & #39;x", terpotong: false });
  });
  it("dipotong di batas", () => {
    const r = keteranganWT("x".repeat(WT_KETERANGAN_MAKS + 5));
    expect(r.terpotong).toBe(true);
    expect(r.teks.length).toBe(WT_KETERANGAN_MAKS);
  });
});
