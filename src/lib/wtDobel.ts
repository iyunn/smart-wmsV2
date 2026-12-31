// Tahap 15a — deteksi SJ Web Tracking dobel dari "History Alat" (WT → Laporan → Detail Alat, /EDPDetailReport).
// Aturan (user 31 Des): urut tanggal terlama → terbaru; 2 atau lebih dokumen "Surat Jalan …" BERTURUT-TURUT tanpa
// "Penerimaan …" (BTB) di antaranya = SJ dobel (secara teknis barang harus di-BTB di tujuan dulu sebelum dibuat SJ lagi).
// Satu SJ terakhir yang belum di-BTB = aman (barang masih di jalan). Biasanya nomor SJ dobel berurutan (selisih 1) —
// ditandai sebagai keterangan, bukan syarat. Dokumen jenis lain (bukan SJ / BTB) tidak memutus maupun menambah rangkaian.

/** Satu baris History Alat seperti dikirim bookmarklet: [tanggal WT, no dokumen, ket, dari, ke] — urutan tabel WT (terbaru di atas). */
export type BarisWT = [string, string, string, string, string];
export interface DokWT { tanggal: string | null; tanggal_wt: string; nomor: string; ket: string; dari: string; ke: string; jenis: "sj" | "btb" | "lain" }
export interface GrupDobel { sj: DokWT[]; berurutan: boolean }
export interface HasilDobel { status: "dobel" | "aman"; grup: GrupDobel[]; riwayat: DokWT[] }

const BULAN: Record<string, number> = {
  JANUARY: 1, FEBRUARY: 2, MARCH: 3, APRIL: 4, MAY: 5, JUNE: 6, JULY: 7, AUGUST: 8, SEPTEMBER: 9, OCTOBER: 10, NOVEMBER: 11, DECEMBER: 12,
  JAN: 1, FEB: 2, MAR: 3, APR: 4, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12,
};
/** "30-December-2026" → "2026-12-30" (null bila tidak terbaca). */
export function tanggalWT(s: string): string | null {
  const m = /^\s*(\d{1,2})[-\s/]([A-Za-z]+)[-\s/](\d{4})\s*$/.exec(s ?? "");
  if (!m) return null;
  const bl = BULAN[m[2].toUpperCase()], hr = Number(m[1]), th = Number(m[3]);
  if (!bl || hr < 1 || hr > 31) return null;
  const d = new Date(Date.UTC(th, bl - 1, hr));
  if (d.getUTCDate() !== hr) return null;
  return d.toISOString().slice(0, 10);
}
export function jenisDok(ket: string, nomor: string): DokWT["jenis"] {
  if (/^\s*surat\s*jalan/i.test(ket) || /^\s*SJ-/i.test(nomor)) return "sj";
  if (/^\s*penerimaan/i.test(ket) || /^\s*BTB-/i.test(nomor)) return "btb";
  return "lain";
}
const angkaSJ = (nomor: string) => { const m = /^\s*SJ-0*(\d+)/i.exec(nomor); return m ? Number(m[1]) : null; };

export function analisaDobel(baris: BarisWT[]): HasilDobel {
  const dok = baris.map((b, i) => {
    const [tgl, nomor, ket, dari, ke] = b.map((x) => String(x ?? "").replace(/\u00a0/g, " ").trim());
    return { i, d: { tanggal: tanggalWT(tgl), tanggal_wt: tgl, nomor, ket, dari, ke, jenis: jenisDok(ket, nomor) } as DokWT };
  });
  // terlama → terbaru; tanggal sama → kebalikan urutan tabel WT (tabel WT: terbaru di atas)
  dok.sort((a, b) => (a.d.tanggal ?? "").localeCompare(b.d.tanggal ?? "") || b.i - a.i);
  const riwayat = dok.map((x) => x.d);
  const grup: GrupDobel[] = [];
  let run: DokWT[] = [];
  const tutup = () => {
    if (run.length >= 2) {
      const n = run.map((x) => angkaSJ(x.nomor));
      grup.push({ sj: run, berurutan: n.every((v, k) => v !== null && (k === 0 || v === (n[k - 1] as number) + 1)) });
    }
    run = [];
  };
  for (const d of riwayat) {
    if (d.jenis === "sj") run.push(d);
    else if (d.jenis === "btb") tutup();
  }
  tutup();
  return { status: grup.length ? "dobel" : "aman", grup, riwayat };
}

/** Kode aset dari teks (Excel 1 kolom / tempelan): huruf besar, tanpa spasi; baris judul / kosong dibuang. */
export function bacaDaftarKode(nilai: unknown[]): { kode: string[]; dobel: number; salah: string[] } {
  const lihat = new Set<string>(), kode: string[] = [], salah: string[] = [];
  let dobel = 0;
  for (const v of nilai) {
    const k = String(v ?? "").replace(/\s+/g, "").toUpperCase();
    if (!k) continue;
    if (!/^[A-Z]\d{2}\.\d{6}$/.test(k)) { if (!/KODE|ASET|ASSET|SN|SERIAL/.test(k)) salah.push(String(v).trim().slice(0, 40)); continue; }
    if (lihat.has(k)) { dobel++; continue; }
    lihat.add(k); kode.push(k);
  }
  return { kode, dobel, salah };
}
