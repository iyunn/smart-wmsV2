// Tanggal kalender WIB (Asia/Jakarta) sebagai "YYYY-MM-DD" — ROADMAP 9q.
// JANGAN pakai `new Date().toISOString().slice(0, 10)` untuk "hari ini": itu tanggal UTC, sehingga
// jam 00.00–06.59 WIB masih terbaca kemarin. Semua fungsi di sini murni (tanpa zona waktu PC),
// jadi hasilnya sama di browser mana pun dan di server.

const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });

/** Tanggal hari ini di WIB, mis. "2026-12-17". */
export function todayWib(now = new Date()): string {
  return FMT.format(now);
}

/** Geser tanggal "YYYY-MM-DD" sebanyak `days` hari (boleh negatif). Aritmetika kalender murni. */
export function addDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return t.toISOString().slice(0, 10);
}

/** Tanggal 1 di bulan yang sama, mis. "2026-12-17" → "2026-12-01". */
export function monthStartIso(iso: string): string {
  return iso.slice(0, 8) + "01";
}

const BULAN_PENDEK = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/** Waktu (ISO) → tanggal WIB pendek "DD-MMM-YY", mis. "2026-12-18T05:05:00Z" → "18-Des-26". Kosong → "". */
export function tglPendekWib(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const [y, m, dd] = todayWib(d).split("-");
  return `${dd}-${BULAN_PENDEK[Number(m) - 1]}-${y.slice(2)}`;
}
