// Data Fisik (ROADMAP 10a, ARCHITECTURE D-43) — konstanta & label bersama (server + halaman).

export const FISIK_STATUS = ["baik", "mutasi", "hilang", "rusak", "service", "dipinjam"] as const;
export type FisikStatus = (typeof FISIK_STATUS)[number];

/** Label + singkatan kolom KKSO (B/M/H/R/S/D). "belum" = belum pernah dicek (tidak ada baris). */
export const FISIK_LABEL: Record<FisikStatus | "belum", { label: string; kode: string }> = {
  baik: { label: "Baik", kode: "B" },
  mutasi: { label: "Mutasi", kode: "M" },
  hilang: { label: "Hilang", kode: "H" },
  rusak: { label: "Rusak", kode: "R" },
  service: { label: "Service", kode: "S" },
  dipinjam: { label: "Dipinjam", kode: "D" },
  belum: { label: "Belum dicek", kode: "–" },
};

/**
 * Boleh disarankan untuk dikirim (Meja Mutasi): fisiknya ada & layak di gudang.
 * "Belum dicek" ikut, supaya saran tetap jalan sebelum stock opname pertama.
 */
export const fisikTersedia = (s: FisikStatus | null | undefined) => !s || s === "baik";

/** Rasio nilai buku: jumlah tercatat ÷ biaya perolehan (0% = nilai manfaat habis, saatnya diremajakan). */
export function rasioNilai(perolehan: number | null | undefined, tercatat: number | null | undefined): number | null {
  const p = Number(perolehan ?? 0), t = Number(tercatat ?? 0);
  if (!(p > 0)) return null;
  return Math.max(0, Math.min(100, Math.round((t / p) * 100)));
}
