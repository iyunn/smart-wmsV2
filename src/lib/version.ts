// Versi sistem & riwayat update (ROADMAP 10f, ARCHITECTURE D-46).
//
// Format versi: V<mayor>.<DDMMYY>.<commit>   mis. V2.181226.a986fc3
//   mayor   = nomor "update besar" (V1 = Supabase, V2 = server lokal). Naikkan lewat MAYOR_SEJAK.
//   DDMMYY  = tanggal commit (WIB) yang dirilis
//   commit  = kode commit GitHub (pendek)
// Riwayat update diambil dari commit git saat deploy. Kalimat untuk pengguna ditulis di pesan commit
// dengan baris:  Catatan-rilis: Sekarang user bisa …   (boleh lebih dari satu baris).

/** Update besar. Tambahkan baris baru (tanggal WIB YYYY-MM-DD) saat naik mayor; urut dari terlama. */
export const MAYOR_SEJAK: { mayor: number; sejak: string }[] = [
  { mayor: 1, sejak: "2000-01-01" },   // V1 — Next.js + Supabase (cloud)
  { mayor: 2, sejak: "2026-10-30" },   // V2 — server lokal PostgreSQL (commit pertama 028f357)
];

const FMT = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta", year: "numeric", month: "2-digit", day: "2-digit" });
const tglWib = (iso: string) => FMT.format(new Date(iso)); // YYYY-MM-DD

export function mayorUntuk(iso: string): number {
  const d = tglWib(iso);
  let m = MAYOR_SEJAK[0]?.mayor ?? 1;
  for (const x of MAYOR_SEJAK) if (d >= x.sejak) m = x.mayor;
  return m;
}

/** "2026-12-18T01:05:00Z" + "a986fc3" → "V2.181226.a986fc3" */
export function formatVersi(committedAt: string, hash: string): string {
  const [y, mo, d] = tglWib(committedAt).split("-");
  return `V${mayorUntuk(committedAt)}.${d}${mo}${y.slice(2)}.${hash}`;
}

export type JenisUpdate = "Fitur" | "Perbaikan" | "Peningkatan" | "Teknis";

export interface UpdateEntry {
  versi: string;
  hash: string;
  tanggal: string;       // ISO commit
  jenis: JenisUpdate;
  judul: string;         // subject tanpa awalan "feat(x):" & kode tahap
  catatan: string[];     // baris "Catatan-rilis:" (bahasa pengguna)
  poin: string[];        // bullet "- …" di badan commit (detail teknis)
  teknis: boolean;       // docs/chore/test/… — disembunyikan secara bawaan
}

const JENIS: Record<string, JenisUpdate> = {
  feat: "Fitur", fix: "Perbaikan", perf: "Peningkatan", refactor: "Teknis", style: "Teknis",
  docs: "Teknis", chore: "Teknis", test: "Teknis", build: "Teknis", ci: "Teknis", revert: "Perbaikan",
};
const TEKNIS = new Set(["docs", "chore", "test", "build", "ci", "style", "refactor"]);
// Pesan lama (V1) yang tidak memakai awalan baku tapi jelas bukan perubahan untuk pengguna.
const TEKNIS_LAMA = /^(docs?|dosc)\s*:|^add files via upload|^update readme|^initial commit|^merge /i;

/**
 * Nomor urut Riwayat Update: `riwayat` terbaru dulu (urutan git log); update untuk pengguna diberi nomor
 * 1 = paling lama … n = terbaru. Perubahan teknis tidak bernomor (0).
 */
export function nomorUpdate(riwayat: Pick<UpdateEntry, "hash" | "teknis">[]): Map<string, number> {
  let n = riwayat.filter((e) => !e.teknis).length;
  const m = new Map<string, number>();
  for (const e of riwayat) m.set(e.hash, e.teknis ? 0 : n--);
  return m;
}

export function parseCommit(hash: string, committedAt: string, subject: string, body: string): UpdateEntry {
  const m = /^(\w+)(?:\([^)]*\))?!?:\s*(.+)$/.exec(subject.trim());
  const tipe = m ? m[1].toLowerCase() : "";
  let judul = (m ? m[2] : subject).trim();
  judul = judul.replace(/\s*\((?:\d+[a-z]?(?:-\d+[a-z]?)?(?:\s*[,+]\s*\d+[a-z]?(?:-\d+[a-z]?)?)*|\d+[a-z]?\d*-?v?\d*)\)\s*$/i, "").trim();
  if (judul) judul = judul[0].toUpperCase() + judul.slice(1);

  const catatan: string[] = [];
  const poin: string[] = [];
  let last: string[] | null = null;
  for (const raw of body.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const c = /^\s*Catatan-rilis:\s*(.+)$/i.exec(line);
    if (c) { catatan.push(c[1].trim()); last = catatan; continue; }
    if (/^\s*[-*]\s+/.test(line)) { poin.push(line.replace(/^\s*[-*]\s+/, "").trim()); last = poin; continue; }
    if (/^\s{2,}\S/.test(line) && last && last.length) { last[last.length - 1] += " " + line.trim(); continue; }
    if (!line.trim()) last = null;
  }
  return {
    versi: formatVersi(committedAt, hash), hash, tanggal: committedAt,
    jenis: JENIS[tipe] ?? "Peningkatan", judul, catatan, poin,
    teknis: (TEKNIS.has(tipe) || (!m && TEKNIS_LAMA.test(subject.trim()))) && catatan.length === 0,
  };
}
