// Penyamaan ejaan jenis / merk barang dengan daftar master (hasil klasifikasi DAT) — Catatan User 24 Des: barang di SJ
// jangan sampai salah kategori di Rekap Alokasi hanya karena beda huruf besar/kecil atau spasi ("Gun  scanner" vs
// "GUN SCANNER"). Murni supaya bisa diuji.

/** Kunci pembanding: huruf besar, spasi ganda dirapikan. */
export const kunciEjaan = (s: string | null | undefined) => (s ?? "").trim().replace(/\s+/g, " ").toUpperCase();

/** Nilai → ejaan master bila cocok (tanpa beda huruf/spasi); selain itu nilai yang dirapikan spasinya. */
export function ejaanMaster(nilai: string | null | undefined, master: Map<string, string>): string {
  const rapi = (nilai ?? "").trim().replace(/\s+/g, " ");
  return master.get(kunciEjaan(rapi)) ?? rapi;
}

export function petaMaster(list: string[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const v of list) if (!m.has(kunciEjaan(v))) m.set(kunciEjaan(v), v);
  return m;
}
