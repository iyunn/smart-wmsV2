// Filter per kolom (Rekap Alokasi, Catatan User 24 Des): isi kotak di bawah judul kolom → tabel tersaring.
//   - beberapa kolom = DAN  (TUJUAN "T00A" + JENIS "CPU" → keduanya harus cocok)
//   - koma dalam satu kolom = ATAU ("T00A, T00B")
//   - awali "=" untuk sama persis ("=PC" tidak ikut "PC ALL IN ONE"), selain itu "mengandung"
//   - huruf besar/kecil diabaikan
// Murni supaya bisa diuji.

export function cocokNilai(nilai: string, pola: string): boolean {
  const v = nilai.toLowerCase();
  const istilah = pola.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
  if (istilah.length === 0) return true;
  return istilah.some((t) => (t.startsWith("=") ? v.trim() === t.slice(1).trim() : v.includes(t)));
}

export function cocokSemua<K extends string>(ambil: (kolom: K) => string, filter: Partial<Record<K, string>>): boolean {
  return (Object.entries(filter) as [K, string | undefined][]).every(([k, pola]) => !pola?.trim() || cocokNilai(ambil(k), pola));
}

export const filterAktif = (f: Record<string, string | undefined>) => Object.values(f).filter((v) => v?.trim()).length;
