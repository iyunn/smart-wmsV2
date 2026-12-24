import { describe, expect, it } from "vitest";
import { describeFilters, filterAssets, parseFlagQuery, type FilterableAsset } from "./monitoringFilter";

describe("flag yang diketik", () => {
  it("contoh Fillian: jenis:printer ink jet;merk:canon → 2 flag", () => {
    expect(parseFlagQuery("jenis:printer ink jet;merk:canon", "all")).toEqual({
      tags: [{ field: "jenis", value: "printer ink jet" }, { field: "merk", value: "canon" }], rest: "", hasFlags: true,
    });
  });
  it("spasi, huruf besar, alias kolom, titik koma di akhir", () => {
    expect(parseFlagQuery("  Jenis :  Printer  Ink Jet ; MERK: Canon ; kode aset: 2001 ; kategori:c - per;", "all").tags).toEqual([
      { field: "jenis", value: "Printer Ink Jet" }, { field: "merk", value: "Canon" },
      { field: "kode_asset", value: "2001" }, { field: "kategori_oracle", value: "c - per" },
    ]);
  });
  it("perilaku lama dropdown tetap: teks polos → kolom yang dipilih", () => {
    expect(parseFlagQuery("canon", "merk")).toEqual({ tags: [{ field: "merk", value: "canon" }], rest: "", hasFlags: false });
    expect(parseFlagQuery("cpu;intel", "jenis").tags).toEqual([{ field: "jenis", value: "cpu" }, { field: "jenis", value: "intel" }]);
  });
  it("mode Semua Kolom: bagian polos jadi pencarian biasa", () => {
    expect(parseFlagQuery("jenis:cpu;intel core", "all")).toEqual({ tags: [{ field: "jenis", value: "cpu" }], rest: "intel core", hasFlags: true });
    expect(parseFlagQuery("intel core", "all")).toEqual({ tags: [], rest: "intel core", hasFlags: false });
  });
  it("kolom tak dikenal = teks biasa; nilai kosong diabaikan; duplikat dibuang", () => {
    expect(parseFlagQuery("warna:merah", "all")).toEqual({ tags: [], rest: "warna:merah", hasFlags: false });
    expect(parseFlagQuery("jenis:;merk:canon;MERK:CANON", "all").tags).toEqual([{ field: "merk", value: "canon" }]);
    expect(parseFlagQuery("deskripsi:jam 10:30", "all").tags).toEqual([{ field: "deskripsi", value: "jam 10:30" }]);
  });
});

describe("filter aset (layar & PDF)", () => {
  const base = { kode_asset: "", kategori_oracle: "C - PERALATAN KOMPUTER", deskripsi: "", invoice_number: "", catatan: "", kode_tujuan: "", nama_tujuan: "" };
  const assets: FilterableAsset[] = [
    { ...base, toko: "CGA1 - GUDANG 1", jenis: "Printer Ink Jet", merk: "Canon", kode_asset: "A1", kode_tujuan: "T001", nama_tujuan: "Toko Sentosa" },
    { ...base, toko: "CGA2 - GUDANG 2", jenis: "Printer Ink Jet", merk: "Epson", kode_asset: "A2" },
    { ...base, toko: "CGA1 - GUDANG 1", jenis: "Printer Dot Matrix", merk: "Epson", kode_asset: "A3", catatan: "rusak" },
  ];
  const run = (f: Partial<Parameters<typeof filterAssets>[1]>) =>
    filterAssets(assets, { costCenter: "ALL", quickSearch: "", tags: [], ...f }).map((a) => a.kode_asset);

  it("flag AND, cost center, cari semua kolom, catatan terbaru", () => {
    expect(run({})).toEqual(["A1", "A2", "A3"]);
    expect(run({ tags: parseFlagQuery("jenis:printer ink jet;merk:canon", "all").tags })).toEqual(["A1"]);
    expect(run({ costCenter: "CGA1", tags: [{ field: "merk", value: "epson" }] })).toEqual(["A3"]);
    expect(run({ quickSearch: "RUSAK" })).toEqual(["A3"]);
    expect(filterAssets(assets, { costCenter: "ALL", quickSearch: "", tags: [{ field: "catatan", value: "baru" }] },
      (a) => (a.kode_asset === "A2" ? "baru diperbaiki" : a.catatan)).map((a) => a.kode_asset)).toEqual(["A2"]);
  });
  it("Kode Tujuan: flag tujuan: (kode atau nama toko), ikut pencarian semua kolom", () => {
    expect(parseFlagQuery("tujuan:t001;merk:canon", "all").tags).toEqual([{ field: "kode_tujuan", value: "t001" }, { field: "merk", value: "canon" }]);
    expect(run({ tags: [{ field: "kode_tujuan", value: "t001" }] })).toEqual(["A1"]);
    expect(run({ tags: [{ field: "kode_tujuan", value: "sentosa" }] })).toEqual(["A1"]);
    expect(run({ quickSearch: "T001" })).toEqual(["A1"]);
  });
  it("ringkasan filter untuk PDF", () => {
    expect(describeFilters({ costCenter: "CGA1", quickSearch: " ink ", tags: [{ field: "merk", value: "canon" }] }))
      .toBe('CGA1 · Cari "ink" · Merk: canon');
    expect(describeFilters({ costCenter: "ALL", quickSearch: "", tags: [] })).toBe("");
  });
});

describe("kolom Fisik & Lokasi (Data Fisik)", () => {
  const base = { toko: "CGA1 GA", jenis: "PC", merk: "HP", kategori_oracle: "C", deskripsi: "", invoice_number: "", catatan: "", kode_tujuan: "", nama_tujuan: "" };
  const xs: FilterableAsset[] = [
    { ...base, kode_asset: "A", fisik: "baik", lokasi: "Rak A" },
    { ...base, kode_asset: "B", fisik: "dipinjam", lokasi: "" },
    { ...base, kode_asset: "C", fisik: null, lokasi: "" },
    { ...base, kode_asset: "D" },
  ];
  const kode = (r: FilterableAsset[]) => r.map((a) => a.kode_asset).join("");
  it("chip Fisik: status / belum dicek", () => {
    expect(kode(filterAssets(xs, { costCenter: "ALL", quickSearch: "", tags: [], fisik: "dipinjam" }))).toBe("B");
    expect(kode(filterAssets(xs, { costCenter: "ALL", quickSearch: "", tags: [], fisik: "belum" }))).toBe("CD");
    expect(kode(filterAssets(xs, { costCenter: "ALL", quickSearch: "", tags: [], fisik: "all" }))).toBe("ABCD");
  });
  it("flag fisik: (kode 1 huruf / nama) & lokasi:, cari semua kolom ikut lokasi", () => {
    expect(parseFlagQuery("fisik:d;lokasi:rak", "all").tags).toEqual([{ field: "fisik", value: "d" }, { field: "lokasi", value: "rak" }]);
    expect(kode(filterAssets(xs, { costCenter: "ALL", quickSearch: "", tags: [{ field: "fisik", value: "d" }] }))).toBe("B");
    expect(kode(filterAssets(xs, { costCenter: "ALL", quickSearch: "", tags: [{ field: "fisik", value: "belum" }] }))).toBe("CD");
    expect(kode(filterAssets(xs, { costCenter: "ALL", quickSearch: "", tags: [{ field: "fisik", value: "baik" }] }))).toBe("A");
    expect(kode(filterAssets(xs, { costCenter: "ALL", quickSearch: "", tags: [{ field: "lokasi", value: "rak a" }] }))).toBe("A");
    expect(kode(filterAssets(xs, { costCenter: "ALL", quickSearch: "rak a", tags: [] }))).toBe("A");
    expect(describeFilters({ costCenter: "ALL", quickSearch: "", tags: [], fisik: "belum" })).toBe("Fisik: Belum dicek");
  });
});

describe("filter per kolom (judul tabel)", () => {
  const base = { toko: "CGA1 - GUDANG", jenis: "PC", merk: "HP", kode_asset: "C06.000101", kategori_oracle: "C - PERALATAN KOMPUTER",
    deskripsi: "PC HP", invoice_number: "INV1", catatan: "", kode_tujuan: "T00A", nama_tujuan: "Toko A", fisik: "baik" as const,
    lokasi: "RAK 1", tanggal_dokumen: "2026-01-05", fisik_updated_at: "2026-12-24T03:00:00.000Z" };
  const rows = [base, { ...base, kode_asset: "C06.000102", jenis: "PC ALL IN ONE", toko: "CGA2 - GUDANG", kode_tujuan: "", nama_tujuan: "", fisik: null, fisik_updated_at: null }];
  const f = (kolom: Record<string, string>) => filterAssets(rows, { costCenter: "ALL", quickSearch: "", tags: [], kolom }).map((r) => r.kode_asset);
  it("DAN antar kolom, = sama persis, koma = atau", () => {
    expect(f({ jenis: "pc" })).toEqual(["C06.000101", "C06.000102"]);
    expect(f({ jenis: "=pc" })).toEqual(["C06.000101"]);
    expect(f({ jenis: "pc", cga: "cga2" })).toEqual(["C06.000102"]);
    expect(f({ kode_asset: "101, 102" })).toHaveLength(2);
  });
  it("fisik, tujuan (kode/nama), last update (DD-MMM-YY)", () => {
    expect(f({ fisik: "=b baik" })).toEqual(["C06.000101"]);
    expect(f({ fisik: "=belum dicek" })).toEqual(["C06.000102"]);
    expect(f({ kode_tujuan: "toko a" })).toEqual(["C06.000101"]);
    expect(f({ last_update: "24-Des-26" })).toEqual(["C06.000101"]);
    expect(f({ jenis: " " })).toHaveLength(2);
  });
});
