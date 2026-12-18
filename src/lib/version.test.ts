import { describe, expect, it } from "vitest";
import { formatVersi, mayorUntuk, nomorUpdate, parseCommit } from "./version";

describe("version", () => {
  it("formatVersi: V<mayor>.<DDMMYY WIB>.<commit>", () => {
    expect(formatVersi("2026-12-18T01:05:00Z", "a986fc3")).toBe("V2.181226.a986fc3");
    // 17 Des 23.30 UTC = 18 Des 06.30 WIB
    expect(formatVersi("2026-12-17T23:30:00Z", "bu68a6f")).toBe("V2.181226.bu68a6f");
    expect(mayorUntuk("2026-12-01T00:00:00+07:00")).toBe(2);
    expect(formatVersi("2026-10-29T17:00:00Z", "a")).toBe("V2.301026.a"); // 30 Okt 00.00 WIB = V2
    expect(formatVersi("2026-10-29T16:59:00Z", "a")).toBe("V1.291026.a");
    expect(formatVersi("2026-07-31T05:00:00Z", "af32fac")).toBe("V1.310726.af32fac");
  });

  it("parseCommit: jenis, judul tanpa awalan & kode tahap, catatan rilis, poin", () => {
    const e = parseCommit("abc1234", "2026-12-18T01:00:00Z", "feat(fisik): Data Fisik, otomatis dari SJ, Stock Opname + KKSO (10a-10c)", [
      "- migrasi 0008: asset_fisik + riwayat; halaman /fisik",
      "  (B/M/H/R/S/D)",
      "- Meja Mutasi berlabel Pengembangan",
      "",
      "Catatan-rilis: Menu baru Data Fisik untuk mencatat kondisi fisik tiap aset.",
      "Catatan-rilis: Stock opname per gudang / per jenis barang, lengkap dengan cetak KKSO.",
    ].join("\n"));
    expect(e).toMatchObject({ versi: "V2.181226.abc1234", jenis: "Fitur", judul: "Data Fisik, otomatis dari SJ, Stock Opname + KKSO", teknis: false });
    expect(e.poin).toEqual(["migrasi 0008: asset_fisik + riwayat; halaman /fisik (B/M/H/R/S/D)", "Meja Mutasi berlabel Pengembangan"]);
    expect(e.catatan).toHaveLength(2);
  });

  it("parseCommit: fix → Perbaikan; docs → teknis; tanpa awalan → Peningkatan", () => {
    expect(parseCommit("a", "2026-12-17T00:00:00Z", "fix(sj): edit/hapus SJ tidak lagi menghapus data alokasi (9l)", "")).toMatchObject({ jenis: "Perbaikan", judul: "Edit/hapus SJ tidak lagi menghapus data alokasi", teknis: false });
    expect(parseCommit("b", "2026-12-17T00:00:00Z", "docs: update ROADMAP", "").teknis).toBe(true);
    expect(parseCommit("c", "2026-12-17T00:00:00Z", "Tahap 9b-2 warna", "")).toMatchObject({ jenis: "Peningkatan", judul: "Tahap 9b-2 warna", teknis: false });
    expect(parseCommit("e", "2026-07-01T00:00:00Z", "Docs : updating docs", "").teknis).toBe(true);
    expect(parseCommit("f", "2026-07-01T00:00:00Z", "Add files via upload", "").teknis).toBe(true);
    expect(parseCommit("d", "2026-12-17T00:00:00Z", "chore: rapikan", "Catatan-rilis: Tampilan lebih cepat").teknis).toBe(false);
  });
});

describe("nomorUpdate (Riwayat Update)", () => {
  it("1 = update paling lama, terbaru = terbesar; teknis tanpa nomor (0)", () => {
    // urutan git log: terbaru dulu
    const m = nomorUpdate([
      { hash: "e", teknis: false }, { hash: "d", teknis: true }, { hash: "c", teknis: false },
      { hash: "b", teknis: false }, { hash: "a", teknis: true },
    ]);
    expect([...m]).toEqual([["e", 3], ["d", 0], ["c", 2], ["b", 1], ["a", 0]]);
  });
});
