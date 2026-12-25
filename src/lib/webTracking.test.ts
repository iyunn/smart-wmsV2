import { describe, expect, it } from "vitest";
import { formatPembawa, namaValidWT, nikWT, parsePembawa, wtDibawaOleh, wtDikirimDari } from "./webTracking";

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
