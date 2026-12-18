import { describe, expect, it } from "vitest";
import { fisikTersedia, rasioNilai } from "./fisik";

describe("fisik", () => {
  it("rasioNilai = tercatat ÷ perolehan, dibulatkan, 0–100", () => {
    expect(rasioNilai(1_000_000, 500_000)).toBe(50);
    expect(rasioNilai(3_000_000, 0)).toBe(0);
    expect(rasioNilai(3, 1)).toBe(33);
    expect(rasioNilai(0, 100)).toBeNull();
    expect(rasioNilai(null, 100)).toBeNull();
  });
  it("fisikTersedia: hanya baik / belum dicek", () => {
    expect([undefined, null, "baik", "mutasi", "hilang", "rusak", "service", "dipinjam"].map((s) => fisikTersedia(s as never)))
      .toEqual([true, true, true, false, false, false, false, false]);
  });
});
