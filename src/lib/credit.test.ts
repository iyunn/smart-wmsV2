import { describe, expect, it } from "vitest";
import { KREDIT } from "./credit";
import { PENGEMBANG, cekKredit } from "../../scripts/cek-kredit";

describe("kredit pengembang (terkunci)", () => {
  it("teks kredit tetap atas nama pengembang", () => {
    expect(KREDIT.pengembang).toBe(PENGEMBANG);
    expect(KREDIT.teks).toBe("Developed by Fillian Adriansyah Utomo");
    expect(Object.isFrozen(KREDIT)).toBe(true);
  });
  it("isi credit.ts, NOTICE.md, dan tampilan di Sidebar / login / Tentang utuh", () => {
    expect(cekKredit()).toEqual([]);
  });
});
