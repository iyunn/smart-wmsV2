import { describe, expect, it } from "vitest";
import { NAV_MENU, halamanOptions, semuaMenuId } from "./navMenu";
import { HALAMAN_OPTIONS } from "./userNotes";

describe("navMenu", () => {
  it("pilihan Halaman Catatan User mengikuti menu Sidebar (bug: Stock Opname tidak ada)", () => {
    for (const h of ["Monitoring", "Data Fisik", "Stock Opname", "Meja Mutasi", "Daftar Bounty", "Master AS", "Riwayat Update"]) {
      expect(HALAMAN_OPTIONS).toContain(h);
    }
    expect(HALAMAN_OPTIONS.at(-1)).toBe("Lainnya");
    expect(new Set(HALAMAN_OPTIONS).size).toBe(HALAMAN_OPTIONS.length);
    expect(halamanOptions([{ id: "x", label: "X", icon: "info", children: [{ id: "y", label: "Y", href: "/y" }] }])).toEqual(["Y", "Lainnya"]);
  });
  it("id menu unik (dipakai untuk menu aktif & tag)", () => {
    const ids = semuaMenuId();
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("sj-mutasi");
    expect(ids.length).toBe(NAV_MENU.length + NAV_MENU.reduce((n, m) => n + (m.children?.length ?? 0), 0));
  });
});
