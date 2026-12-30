// SO Aktiva AS (tahap 14a) — logika murni: membaca jawaban Gform "Absen SO Aktiva AS" dari CSV ekspor Google Sheets.
//
// Alur kerja lapangan (catatan user 30 Des): AS SO aset di toko → isi Gform → Tim Aset menarik spreadsheet jawaban →
// analisa. SmartWMS menarik CSV-nya langsung (link "siapa saja yang punya link bisa melihat") saat tombol ditekan.
//
// Kolom dicari dari JUDUL pertanyaan (bukan posisi) — admin Gform boleh menambah / menggeser pertanyaan.
// Kolom bantu di kanan spreadsheet (rumus Tim Aset) diabaikan.
import { jenisToko, kodeToko, type JenisToko } from "./kodeToko";

/** gform = jawaban responden (ber-cap waktu); edp = baris tanpa cap waktu yang ditempel Tim Aset dari data EDP
 *  (toko sudah SO menurut EDP tetapi AS tidak mengisi Gform — temuan 30 Des, ikut dihitung rumus "List Toko"). */
export type SumberJawaban = "gform" | "edp";

export interface JawabanAS {
  baris: number;               // nomor baris di sheet (2 = jawaban pertama)
  sumber: SumberJawaban;
  /** isi kolom tanda ("ok" / "nok") — kolom tanpa judul yang dipakai rumus Tim Aset (Absen Masuk!N) */
  tanda: string;
  /** dihitung? = tanda "ok" (bila kolom tanda ada), sama dengan rumus List Toko COUNTIF(kode & periode & "ok") */
  sah: boolean;
  cap_waktu: string | null;    // ISO dengan zona WIB, mis. "2026-12-29T11:41:05+07:00"
  periode_teks: string;        // "Periode Desember 2026"
  periode: string | null;      // "2026-12"
  nik_nama: string;
  nik: string | null;
  nama_as: string;
  tanggal_so: string | null;   // "2026-12-29"
  toko_teks: string;           // "F75H - WONOREJO DEMAK"
  kdtk: string | null;
  jenis_toko: JenisToko | null;
  nama_toko: string;
  bukti_url: string;
  barcode: string;
  label: string;
  kendala: string;
  jam: string;
  alat: string;
}

type Kunci = "cap_waktu" | "periode" | "nik_nama" | "tanggal" | "toko" | "bukti" | "barcode" | "label" | "kendala" | "jam" | "alat";

/** Awalan judul pertanyaan (huruf kecil, spasi dirapatkan). */
const JUDUL: Record<Kunci, string[]> = {
  cap_waktu: ["cap waktu", "timestamp"],
  periode: ["periode so as"],
  nik_nama: ["nik - nama", "nik-nama"],
  tanggal: ["tanggal so as"],
  toko: ["kode - nama toko", "kode-nama toko"],
  bukti: ["unggah bukti"],
  barcode: ["apa toko ini sudah menerima"],
  label: ["toko ter pasang label", "toko terpasang label"],
  kendala: ["beri tau kami ada kendala", "beritahu kami ada kendala"],
  jam: ["jam mulai"],
  alat: ["proses so menggunakan"],
};
export const KOLOM_WAJIB: Kunci[] = ["cap_waktu", "periode", "nik_nama", "tanggal", "toko"];
const LABEL_KOLOM: Record<Kunci, string> = {
  cap_waktu: "Cap waktu", periode: "Periode SO AS", nik_nama: "NIK - Nama", tanggal: "Tanggal SO AS", toko: "Kode - Nama Toko",
  bukti: "Unggah Bukti", barcode: "Barcode dari GA", label: "Label", kendala: "Kendala scan", jam: "Jam", alat: "Proses SO",
};

const rapat = (v: unknown) => String(v ?? "").replace(/\s+/g, " ").trim();

/** Indeks kolom per kunci dari baris judul. Kolom wajib yang tidak ada → `hilang`. */
export function petaKolom(judul: unknown[]): { kolom: Partial<Record<Kunci, number>>; hilang: string[] } {
  const j = judul.map((x) => rapat(x).toLowerCase());
  const kolom: Partial<Record<Kunci, number>> = {};
  for (const k of Object.keys(JUDUL) as Kunci[]) {
    const i = j.findIndex((h) => JUDUL[k].some((a) => h.startsWith(a)));
    if (i >= 0) kolom[k] = i;
  }
  return { kolom, hilang: KOLOM_WAJIB.filter((k) => kolom[k] === undefined).map((k) => LABEL_KOLOM[k]) };
}

const BULAN: Record<string, number> = {
  jan: 1, januari: 1, january: 1, feb: 2, februari: 2, february: 2, mar: 3, maret: 3, march: 3, apr: 4, april: 4,
  mei: 5, may: 5, jun: 6, juni: 6, june: 6, jul: 7, juli: 7, july: 7, agu: 8, agt: 8, ags: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9, okt: 10, oktober: 10, oct: 10, october: 10, nov: 11, nop: 11, november: 11, nopember: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

/** "Periode Desember 2026" / "Periode Aug 2026" → "2026-12" / "2026-08". */
export function parsePeriode(v: unknown): string | null {
  const m = rapat(v).toLowerCase().match(/([a-z]+)\.?\s+(\d{4})/);
  if (!m || !BULAN[m[1]]) return null;
  return `${m[2]}-${String(BULAN[m[1]]).padStart(2, "0")}`;
}

/** "2013025123-Mohamad Mukhlis" / "2013025123 - X" / "123 coba" → { nik, nama }. */
export function parseNikNama(v: unknown): { nik: string | null; nama: string } {
  const t = rapat(v);
  const m = t.match(/^(\d{6,})\s*[-–—_.,/]?\s*(.*)$/);
  return m ? { nik: m[1], nama: m[2].trim() } : { nik: null, nama: t };
}

/** "F75H - WONOREJO DEMAK" / "T3TB-TAMTAMA" / "tk50 sukarno" → kode + nama. */
export function parseToko(v: unknown): { kdtk: string | null; nama: string } {
  const t = rapat(v);
  const m = t.match(/^([A-Za-z0-9]{4})\s*(?:[-–—:._]\s*|\s+|$)(.*)$/);   // "TAO7_FATMAWATI" juga (data asli)
  const k = m ? kodeToko(m[1]) : null;
  if (k) return { kdtk: k, nama: m![2].trim() };
  // kode tidak di depan: cari satu-satunya token berpola kode toko
  const calon = [...new Set((t.toUpperCase().match(/(?<![A-Z0-9])[FT][A-Z0-9]{3}(?![A-Z0-9])/g) ?? []).map(kodeToko).filter(Boolean) as string[])];
  return calon.length === 1 ? { kdtk: calon[0], nama: t } : { kdtk: null, nama: t };
}

/** Urutan tanggal di CSV (mengikuti lokal spreadsheet): dilihat dari seluruh kolom — angka > 12 menentukan. */
export function urutanTanggal(nilai: string[]): "DMY" | "MDY" {
  let dmy = 0, mdy = 0;
  for (const v of nilai) {
    const m = v.match(/^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/);
    if (!m) continue;
    if (+m[1] > 12) dmy++; else if (+m[2] > 12) mdy++;
  }
  return mdy > dmy ? "MDY" : "DMY";   // seri / tidak ada petunjuk → lokal Indonesia
}

/**
 * "29/12/2026 11.41.05" | "29/12/2026 11:41:05" | "2026-12-29 11:41:05" | "29/12/2026" → { tanggal, jam }.
 * Data asli berisi salah ketik AS: tahun 2 digit ("6/6/0024" → 2024) dan sel ber-urutan lain ("8/17/0024") — bila urutan
 * utama mustahil tetapi kebalikannya sah, dipakai kebalikannya. Tahun di luar 2000–2100 → tidak terbaca.
 */
export function parseWaktu(v: unknown, urut: "DMY" | "MDY"): { tanggal: string | null; jam: string | null } {
  const t = rapat(v);
  const sah = (y: number, mo: number, d: number) => {
    if (y < 100) y += 2000;
    if (y < 2000 || y > 2100 || mo < 1 || mo > 12 || d < 1) return null;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCDate() === d ? `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}` : null;
  };
  let tanggal: string | null, rest: string;
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](.*))?$/);
  if (m) { tanggal = sah(+m[1], +m[2], +m[3]); rest = m[4] ?? ""; }
  else {
    m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})(?:\s+(.*))?$/);
    if (!m) return { tanggal: null, jam: null };
    const [a, b2, y] = [+m[1], +m[2], +m[3]];
    tanggal = urut === "DMY" ? (sah(y, b2, a) ?? sah(y, a, b2)) : (sah(y, a, b2) ?? sah(y, b2, a));
    rest = m[4] ?? "";
  }
  if (!tanggal) return { tanggal: null, jam: null };
  const j = rest.match(/^(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?/);
  const jam = j && +j[1] < 24 && +j[2] < 60 ? `${j[1].padStart(2, "0")}:${j[2]}:${(j[3] ?? "00")}` : null;
  return { tanggal, jam };
}

export interface HasilOlah {
  jawaban: JawabanAS[];
  urutan_tanggal: "DMY" | "MDY";
  dilewati_kosong: number;   // baris tanpa cap waktu (baris kosong di sheet)
  /** baris tanpa cap waktu sah yang juga tidak punya kode toko / periode terbaca — dilewati */
  dilewati_tanpa_cap: number;
  /** indeks kolom tanda ok/nok (null = tidak ditemukan → semua baris dianggap sah) */
  kolom_tanda: number | null;
}

/** Baris CSV (baris 0 = judul) → jawaban. Kolom wajib hilang → throw. */
export function olahJawaban(rows: unknown[][]): HasilOlah {
  if (!rows.length) throw new Error("Spreadsheet kosong.");
  const { kolom, hilang } = petaKolom(rows[0]);
  if (hilang.length) throw new Error(`Bukan sheet jawaban Gform SO Aktiva AS — kolom tidak ditemukan: ${hilang.join(", ")}.`);
  const ambil = (r: unknown[], k: Kunci) => (kolom[k] === undefined ? "" : rapat(r[kolom[k]!]));
  const data = rows.slice(1);
  const urut = urutanTanggal([...data.map((r) => ambil(r, "cap_waktu")), ...data.map((r) => ambil(r, "tanggal"))]);
  const kTanda = cariKolomTanda(rows[0], data, new Set(Object.values(kolom)));
  const jawaban: JawabanAS[] = [];
  let kosong = 0, tanpaCap = 0;
  data.forEach((r, i) => {
    const cap = ambil(r, "cap_waktu");
    if (!cap) { kosong++; return; }
    const w = parseWaktu(cap, urut);
    const gform = !!(w.tanggal && w.jam);
    const tk = parseToko(ambil(r, "toko"));
    const periodeTeks = ambil(r, "periode");
    // baris tanpa cap waktu sah = tempelan data EDP bila kode toko & periode terbaca; selain itu bukan data
    if (!gform && (!tk.kdtk || !parsePeriode(periodeTeks))) { tanpaCap++; return; }
    const strip = (v: string) => (v === "-" ? "" : v);
    const nn = parseNikNama(strip(ambil(r, "nik_nama")));
    const tanda = kTanda === null ? "" : rapat(r[kTanda]).toLowerCase();
    jawaban.push({
      baris: i + 2, sumber: gform ? "gform" : "edp", tanda, sah: kTanda === null || tanda === "ok",
      cap_waktu: gform ? `${w.tanggal}T${w.jam}+07:00` : null,
      periode_teks: periodeTeks, periode: parsePeriode(periodeTeks),
      nik_nama: strip(ambil(r, "nik_nama")), nik: nn.nik, nama_as: nn.nama,
      tanggal_so: parseWaktu(ambil(r, "tanggal"), urut).tanggal,
      toko_teks: ambil(r, "toko"), kdtk: tk.kdtk, jenis_toko: tk.kdtk ? jenisToko(tk.kdtk) : null, nama_toko: tk.nama,
      bukti_url: strip(ambil(r, "bukti")), barcode: strip(ambil(r, "barcode")), label: strip(ambil(r, "label")), kendala: strip(ambil(r, "kendala")),
      jam: strip(ambil(r, "jam")), alat: strip(ambil(r, "alat")),
    });
  });
  return { jawaban, urutan_tanggal: urut, dilewati_kosong: kosong, dilewati_tanpa_cap: tanpaCap, kolom_tanda: kTanda };
}

/**
 * Kolom tanda ok/nok tidak berjudul (Absen Masuk!N di spreadsheet Tim Aset). Dicari dari ISI: kolom di luar pertanyaan
 * Gform yang ≥ 80% sel terisinya "ok" / "nok". Lebih dari satu calon → yang judulnya kosong / paling banyak terisi.
 */
export function cariKolomTanda(judul: unknown[], data: unknown[][], dipakai: Set<number>): number | null {
  const lebar = Math.max(judul.length, ...data.slice(0, 2000).map((r) => r.length));
  let terbaik: { i: number; n: number } | null = null;
  for (let i = 0; i < lebar; i++) {
    if (dipakai.has(i)) continue;
    let isi = 0, cocok = 0;
    for (const r of data) { const v = rapat(r[i]).toLowerCase(); if (!v) continue; isi++; if (v === "ok" || v === "nok") cocok++; }
    if (cocok >= 1 && cocok / isi >= 0.8 && (!terbaik || cocok > terbaik.n)) terbaik = { i, n: cocok };
  }
  return terbaik?.i ?? null;
}

// ── Link Google Sheets ────────────────────────────────────────────────────────

/** Ambil ID spreadsheet + gid dari link yang ditempel user. null = bukan link Google Sheets. */
export function bacaLinkSheet(link: string): { id: string; gid: string } | null {
  const t = link.trim();
  const m = t.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([A-Za-z0-9_-]{20,})(?:[/?#].*)?$/);
  if (!m) return null;
  const g = t.match(/[#?&]gid=(\d+)/);
  return { id: m[1], gid: g ? g[1] : "0" };
}

/** URL ekspor CSV satu tab. `dasar` dapat diganti untuk pengujian. */
export const urlEksporCsv = (id: string, gid: string, dasar = "https://docs.google.com") =>
  `${dasar}/spreadsheets/d/${id}/export?format=csv&gid=${gid}`;

/** Tampilan aman link: hanya ujung ID ("…/d/1Abc…xY9 · tab 0"). Link utuh tidak pernah dikirim ke browser. */
export function samarkanLink(link: string): string {
  const s = bacaLinkSheet(link);
  if (!s) return "(link tidak valid)";
  return `docs.google.com/…/d/${s.id.slice(0, 4)}…${s.id.slice(-3)} · tab ${s.gid}`;
}
