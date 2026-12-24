import { describe, expect, it } from "vitest";
import { ejaanMaster, kunciEjaan, petaMaster } from "./ejaan";

describe("ejaanMaster", () => {
  const m = petaMaster(["GUN SCANNER", "PC", "HONEYWELL"]);
  it("huruf kecil & spasi ganda → ejaan master", () => {
    expect(ejaanMaster(" gun   scanner ", m)).toBe("GUN SCANNER");
    expect(ejaanMaster("Pc", m)).toBe("PC");
  });
  it("tidak ada di master → hanya dirapikan", () => {
    expect(ejaanMaster("  Kabel   LAN ", m)).toBe("Kabel LAN");
    expect(ejaanMaster(null, m)).toBe("");
  });
  it("kunci", () => expect(kunciEjaan("a  b")).toBe("A B"));
});
