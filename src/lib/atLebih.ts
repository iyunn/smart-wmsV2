// AT Lebih di Data Fisik (tahap 10s) — tipe bersama server (src/server/modules/fisik/at-lebih.ts) & halaman /fisik.
export const AT_LEBIH_STATUS = ["aktif", "diakui", "dihapus"] as const;
export type AtLebihStatus = (typeof AT_LEBIH_STATUS)[number];
export const AT_LEBIH_STATUS_LABEL: Record<AtLebihStatus, string> = { aktif: "Belum ditindaklanjuti", diakui: "Diakui (ber-kode)", dihapus: "Dihapus" };

export interface AtLebihFisikRow {
  id: string; so_nomor: string; so_tanggal: string | null; gudang: string;
  jenis: string; merk: string; serial_number: string; kode_label: string; kondisi: "baik" | "rusak" | "service";
  lokasi: string; keterangan: string; status: AtLebihStatus; kode_asset: string | null; alasan: string;
  created_by: string; created_at: string; ditindak_by: string | null; ditindak_at: string | null;
}

export interface AtLebihRingkas { total: number; per_kondisi: Record<"baik" | "rusak" | "service", number>; per_gudang: Record<string, number> }
