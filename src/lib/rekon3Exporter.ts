import * as XLSX from "xlsx";
import { todayWib, tglPendekWib } from "./dates";
import { FISIK_LABEL, type FisikStatus } from "./fisik";
import { KATEGORI3, type Kategori3, URUTAN_KATEGORI } from "./rekon3";

// Ekspor Rekonsiliasi 3 arah: sheet Ringkasan (semua kategori) + Detail (baris sesuai filter di layar).
export interface Rekon3Row {
  kode_asset: string; deskripsi: string; jenis: string; dat: string | null; lpp: string | null;
  fisik: FisikStatus | null; fisik_at: string | null; peminjam: string; tujuan: string; no_sj: string;
  perolehan: number; kategori: Kategori3;
}
const TINGKAT = { tindakan: "Perlu tindakan", cek: "Perlu dicek", sesuai: "Sesuai" } as const;

export function exportRekon3(rows: Rekon3Row[], perKategori: Record<Kategori3, number>, label: string) {
  const wb = XLSX.utils.book_new();
  const ringkas = URUTAN_KATEGORI.map((k) => ({
    Tingkat: TINGKAT[KATEGORI3[k].tingkat], Kesimpulan: KATEGORI3[k].label, Jumlah: perKategori[k] ?? 0, Tindakan: KATEGORI3[k].aksi,
  }));
  const ws1 = XLSX.utils.json_to_sheet(ringkas);
  ws1["!cols"] = [{ wch: 15 }, { wch: 40 }, { wch: 9 }, { wch: 80 }];
  XLSX.utils.book_append_sheet(wb, ws1, "Ringkasan");
  const detail = rows.map((r) => ({
    "Kode Aset": r.kode_asset, "Deskripsi": r.deskripsi, "Jenis": r.jenis,
    "DAT (Oracle)": r.dat ?? "—", "LPP (WT)": r.lpp ?? "—",
    "Fisik": r.fisik ? FISIK_LABEL[r.fisik].label + (r.fisik === "dipinjam" && r.peminjam ? ` (${r.peminjam})` : "") : "Belum dicek",
    "Fisik diperbarui": tglPendekWib(r.fisik_at), "Tujuan alokasi": r.tujuan ? `${r.tujuan} · ${r.no_sj}` : "",
    "Nilai perolehan": r.perolehan, "Tingkat": TINGKAT[KATEGORI3[r.kategori].tingkat],
    "Kesimpulan": KATEGORI3[r.kategori].label, "Tindakan": KATEGORI3[r.kategori].aksi,
  }));
  const ws2 = XLSX.utils.json_to_sheet(detail);
  ws2["!cols"] = [{ wch: 13 }, { wch: 40 }, { wch: 16 }, { wch: 12 }, { wch: 10 }, { wch: 16 }, { wch: 12 }, { wch: 26 }, { wch: 14 }, { wch: 14 }, { wch: 36 }, { wch: 60 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Detail");
  XLSX.writeFile(wb, `Rekonsiliasi-3-Arah-${label}-${todayWib()}.xlsx`);
}
