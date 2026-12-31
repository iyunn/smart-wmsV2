import { describe, expect, it } from "vitest";
import { NAV_MENU, halamanOptions, menuUntuk, semuaMenuId } from "./navMenu";
import { HALAMAN_OPTIONS } from "./userNotes";

describe("navMenu", () => {
  it("pilihan Halaman Catatan User mengikuti menu Sidebar (bug: Stock Opname tidak ada)", () => {
    for (const h of ["Monitoring DAT", "Data Fisik", "Live Stock", "Reconciliation", "Upload Data", "Manajemen User", "Stock Opname", "Meja Mutasi", "Daftar Bounty", "Master AS", "Riwayat Update"]) {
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
  it("pengelompokan ulang: menu utama ringkas, id lama tetap (tag & menu aktif), sub-menu Super Admin disaring", () => {
    expect(NAV_MENU.length).toBeLessThanOrEqual(11);   // 14c: + Monitoring SO Toko · 31 Des: + Rekap BTB, Web Tracking
    const ids = semuaMenuId();
    for (const id of ["monitoring", "fisik", "stock-live", "reconciliation", "upload", "classification", "admin-users", "admin-catatan", "tema", "so", "sj-mutasi", "tentang-update"]) {
      expect(ids).toContain(id);
    }
    const grup = (m: typeof NAV_MENU, id: string) => m.find((x) => x.id === id)?.children?.map((c) => c.id);
    expect(grup(NAV_MENU, "grup-monitoring")).toEqual(["monitoring", "fisik", "stock-live", "reconciliation", "rekon-3"]);
    // 31 Des: Surat Jalan Manual dipecah per alur kerja
    expect(NAV_MENU.map((m) => m.id).slice(0, 6)).toEqual(["dashboard", "grup-monitoring", "so", "sj-btb", "sj", "grup-wt"]);
    expect(grup(NAV_MENU, "sj")).toEqual(["sj-buat", "sj-list", "sj-masuk", "sj-report", "sj-pendingan"]);
    expect(grup(NAV_MENU, "grup-wt")).toEqual(["sj-antrian-wt", "sj-mutasi", "sj-cek-wt"]);
    expect(grup(NAV_MENU, "grup-data")).toEqual(["upload", "classification", "sj-tujuan", "sj-pembawa", "sj-template"]);
    const btb = NAV_MENU.find((m) => m.id === "sj-btb"); expect(btb?.href).toBe("/sj/btb"); expect(btb?.children).toBeUndefined();
    expect(grup(NAV_MENU, "so-toko")).toEqual(["so-toko-analisa", "so-toko-kondisi", "so-toko-gform", "so-toko-area", "so-toko-data-as"]);
    expect(grup(menuUntuk(false), "grup-pengaturan")).toEqual(["tema"]);
    expect(grup(menuUntuk(true), "grup-pengaturan")).toEqual(["admin-users", "admin-catatan", "tema"]);
  });
});
