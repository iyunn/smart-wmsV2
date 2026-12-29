import { describe, expect, it } from "vitest";
import { cocokCari, normCari } from "./cariTeks";

describe("cocokCari", () => {
  it("cocok bila mengandung, tanpa beda huruf besar/kecil", () => {
    expect(cocokCari("FOLLO", ["FOLLOW UP SARANA POS RUSAK 2026"])).toBe(true);
    expect(cocokCari("follow up sarana", ["x", "FOLLOW UP SARANA POS RUSAK 2026"])).toBe(true);
    expect(cocokCari("rusak 2026", ["FOLLOW UP SARANA POS RUSAK 2026"])).toBe(true);
    expect(cocokCari("RUSAK 2025", ["FOLLOW UP SARANA POS RUSAK 2026"])).toBe(false);
  });
  it("spasi ganda / baris baru di data maupun kueri dianggap satu spasi", () => {
    expect(cocokCari("follow  up", ["FOLLOW\n  UP SARANA"])).toBe(true);
    expect(cocokCari("  c06.0599 ", ["C06.059965"])).toBe(true);
  });
  it("array diratakan, null/angka aman, kueri kosong selalu cocok", () => {
    expect(cocokCari("tk52", [null, 3, ["T7LO", "TK52 - KRASAK"]])).toBe(true);
    expect(cocokCari("3", [null, 3])).toBe(true);
    expect(cocokCari("", [])).toBe(true);
    expect(cocokCari("x", [null, undefined, ""])).toBe(false);
  });
  it("aksen diabaikan", () => { expect(normCari("Café")).toBe("cafe"); });
});
