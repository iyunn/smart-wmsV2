import { describe, expect, it } from "vitest";
import { jenisToko, kodeToko } from "./kodeToko";

describe("kodeToko", () => {
  it("F/T + 3 karakter, huruf kecil dirapikan", () => {
    expect(kodeToko("trq2")).toBe("TRQ2"); expect(kodeToko(" F75H ")).toBe("F75H");
    expect(kodeToko("R7AP")).toBeNull(); expect(kodeToko("TK5")).toBeNull(); expect(kodeToko("TK520")).toBeNull();
    expect(kodeToko("TOKO")).toBeNull(); expect(kodeToko(null)).toBeNull();
  });
  it("jenis", () => { expect(jenisToko("F75H")).toBe("F"); expect(jenisToko("TK52")).toBe("T"); expect(jenisToko("X")).toBeNull(); });
});
