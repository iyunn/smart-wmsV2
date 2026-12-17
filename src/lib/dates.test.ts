import { describe, expect, it } from "vitest";
import { addDaysIso, monthStartIso, todayWib } from "./dates";

describe("dates (WIB)", () => {
  it("todayWib: jam 00.00–06.59 WIB sudah tanggal baru (UTC masih kemarin)", () => {
    expect(todayWib(new Date("2026-12-16T17:00:00Z"))).toBe("2026-12-17"); // 00.00 WIB
    expect(todayWib(new Date("2026-12-16T23:59:00Z"))).toBe("2026-12-17"); // 06.59 WIB
    expect(todayWib(new Date("2026-12-16T16:59:00Z"))).toBe("2026-12-16"); // 23.59 WIB
  });
  it("addDaysIso melewati batas bulan / tahun / kabisat", () => {
    expect(addDaysIso("2026-12-01", -1)).toBe("2026-11-30");
    expect(addDaysIso("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDaysIso("2028-03-01", -1)).toBe("2028-02-29");
    expect(addDaysIso("2026-12-17", -6)).toBe("2026-12-11");
  });
  it("monthStartIso", () => {
    expect(monthStartIso("2026-12-17")).toBe("2026-12-01");
  });
});
