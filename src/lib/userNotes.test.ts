import { describe, expect, it } from "vitest";
import { type UserNote, buildNotesMarkdown, sortNotes, waktuWib } from "./userNotes";

const base: UserNote = {
  id: "1", judul: "Kota tidak bisa ditutup", isi: "1. Buka Semarang\n2. Klik lagi", halaman: "Pendingan Alokasi",
  jenis: "bug", prioritas: "sedang", status: "baru", solusi: "", created_by: "fillian",
  created_at: "2026-12-17T14:40:00Z", updated_by: "fillian", updated_at: "2026-12-17T14:40:00Z", selesai_at: null,
};

describe("userNotes", () => {
  it("waktuWib memakai zona Jakarta", () => {
    expect(waktuWib("2026-12-17T14:40:00Z")).toBe("17 Des 2026 21.40");
    expect(waktuWib("2026-12-17T17:05:00Z")).toBe("18 Des 2026 00.05");
  });

  it("sortNotes: dikerjakan → baru → selesai, lalu prioritas, lalu terbaru", () => {
    const n = [
      { ...base, id: "a", status: "selesai" as const, prioritas: "tinggi" as const },
      { ...base, id: "b", prioritas: "rendah" as const },
      { ...base, id: "c", prioritas: "tinggi" as const, created_at: "2026-12-16T00:00:00Z" },
      { ...base, id: "d", prioritas: "tinggi" as const, created_at: "2026-12-17T00:00:00Z" },
      { ...base, id: "e", status: "dikerjakan" as const, prioritas: "rendah" as const },
    ];
    expect(sortNotes(n).map(x => x.id)).toEqual(["e", "d", "c", "b", "a"]);
  });

  it("buildNotesMarkdown berisi judul, label, halaman, detail berindentasi & solusi", () => {
    const md = buildNotesMarkdown([
      base,
      { ...base, id: "2", judul: "Ide export", jenis: "ide", status: "selesai", isi: "", halaman: "",
        solusi: "sudah di 9m", updated_by: "admin1", updated_at: "2026-12-18T01:00:00Z", selesai_at: "2026-12-18T01:00:00Z" },
    ], new Date("2026-12-18T02:00:00Z"));
    expect(md).toBe([
      "# Catatan User SmartWMS — 18 Des 2026 09.00 WIB",
      "2 catatan (1 belum selesai).",
      "",
      "## 1. [Bug · Sedang · Baru] Kota tidak bisa ditutup",
      "- Halaman: Pendingan Alokasi",
      "- Dicatat: fillian, 17 Des 2026 21.40",
      "- Detail:",
      "  1. Buka Semarang",
      "  2. Klik lagi",
      "",
      "## 2. [Ide / usulan · Sedang · Selesai] Ide export",
      "- Dicatat: fillian, 17 Des 2026 21.40",
      "- Terakhir diubah: admin1, 18 Des 2026 08.00",
      "- Selesai: 18 Des 2026 08.00",
      "- Solusi / catatan penyelesaian: sudah di 9m",
      "",
    ].join("\n"));
  });
});
