// Tahap 16a — baca PDF "Bukti Terima Barang" (BTB) cetakan PPSP. Murni (tanpa pdfjs) supaya bisa diuji:
// masukan = potongan teks per halaman { str, x, y } (koordinat PDF: y besar = atas), keluaran = daftar BTB.
// Tata letak (contoh dari user, 31 Des): kepala "Nomor SP: …", baris supplier "NAMA, CV [0002]", "Nomor SJ :",
// "Nomor BTB : 1234567", "Tanggal BTB : 22/December/2026", tabel (No | Kode Barang | Kode Type | Nama | Satuan |
// Kuantitas | Harga (RP) | PPn (RP) | Total (RP)), "Total", "Ongkir", "Grand Total", "Keterangan:" + teks, tanda tangan.
// Satu halaman yang memuat "Nomor BTB" = BTB baru; halaman tanpa kepala = lanjutan tabel BTB sebelumnya.

import { kodeToko } from "./kodeToko";

export interface PotonganTeks { str: string; x: number; y: number }
export interface ItemBTB { no: number; kode_barang: string; kode_type: string; nama: string; satuan: string; qty: number; harga: number; ppn: number; total: number }
export interface BTB {
  nomor_btb: string; tanggal_btb: string | null; nomor_sp: string; no_sp: string; supplier: string; kode_supplier: string;
  nomor_sj: string; keterangan: string; grand_total: number | null; dibuat_ppsp: string; items: ItemBTB[]; peringatan: string[];
}

const BULAN: Record<string, number> = {
  JANUARY: 1, FEBRUARY: 2, MARCH: 3, APRIL: 4, MAY: 5, JUNE: 6, JULY: 7, AUGUST: 8, SEPTEMBER: 9, OCTOBER: 10, NOVEMBER: 11, DECEMBER: 12,
  JANUARI: 1, FEBRUARI: 2, MARET: 3, MEI: 5, JUNI: 6, JULI: 7, AGUSTUS: 8, OKTOBER: 10, DESEMBER: 12,
};
/** "22/December/2026" → "2026-12-22". */
export function tanggalBTB(s: string): string | null {
  const m = /(\d{1,2})\s*[/-]\s*([A-Za-z]+|\d{1,2})\s*[/-]\s*(\d{4})/.exec(s ?? "");
  if (!m) return null;
  const bl = /^\d+$/.test(m[2]) ? Number(m[2]) : BULAN[m[2].toUpperCase()], hr = Number(m[1]), th = Number(m[3]);
  if (!bl || bl > 12) return null;
  const d = new Date(Date.UTC(th, bl - 1, hr));
  return d.getUTCDate() === hr ? d.toISOString().slice(0, 10) : null;
}
/** "1,750,000.00" → 1750000 (format angka PPSP: koma = ribuan, titik = desimal). */
export const angkaBTB = (s: string) => { const v = Number(String(s ?? "").replace(/,/g, "").trim()); return Number.isFinite(v) ? v : NaN; };
/** "03G801/2431139/12/2026" → "2431139" (NO SP di rekap Excel Tim Aset = angka tengah). */
export const noSP = (s: string) => { const p = String(s ?? "").split("/"); return (p.length >= 2 ? p[1] : p[0]).trim(); };

type Baris = { y: number; t: PotonganTeks[] };
function kelompokBaris(items: PotonganTeks[]): Baris[] {
  // tulisan cap "RE-PRINT" (cetak ulang) melintang di halaman — bukan bagian dari isi BTB
  const urut = items.filter((i) => i.str && i.str.trim() && !/^\s*(RE\s*-?\s*PRINT|REPRINT|COPY)\s*$/i.test(i.str)).map((i) => ({ ...i, str: i.str.replace(/\u00a0/g, " ").trim() })).sort((a, b) => b.y - a.y || a.x - b.x);
  const hasil: Baris[] = [];
  for (const i of urut) {
    const b = hasil[hasil.length - 1];
    if (b && Math.abs(b.y - i.y) <= 2.5) b.t.push(i); else hasil.push({ y: i.y, t: [i] });
  }
  for (const b of hasil) b.t.sort((a, c) => a.x - c.x);
  return hasil;
}
const teksBaris = (b: Baris) => b.t.map((x) => x.str).join(" ").replace(/\s+/g, " ").trim();
const ANGKA = /^-?[\d,]+(\.\d+)?$/;

function bacaItem(b: Baris): ItemBTB | null {
  // potongan teks dipecah per spasi: pdfjs kadang menggabungkan teks yang berdekatan ("1,000,000.00 110,000.00")
  const t = b.t.flatMap((x) => x.str.split(/\s+/)).filter(Boolean);
  if (t.length < 8 || !/^\d{1,3}$/.test(t[0])) return null;
  const n = t.length;
  const [qty, harga, ppn, total] = t.slice(n - 4).map(angkaBTB);
  if ([qty, harga, ppn, total].some((v) => Number.isNaN(v)) || !t.slice(n - 4).every((v) => ANGKA.test(v))) return null;
  const satuan = t[n - 5];
  if (!/^[A-Za-z]{1,10}$/.test(satuan)) return null;
  const nama = t.slice(3, n - 5).join(" ").replace(/\s+-$/, "").replace(/\s+/g, " ").trim();
  return { no: Number(t[0]), kode_barang: t[1], kode_type: t[2], nama, satuan: satuan.toUpperCase(), qty, harga, ppn, total };
}

export function bacaBTB(halaman: PotonganTeks[][]): BTB[] {
  const hasil: BTB[] = [];
  for (const items of halaman) {
    const baris = kelompokBaris(items), teks = baris.map(teksBaris);
    const cari = (re: RegExp) => { for (const s of teks) { const m = re.exec(s); if (m) return m; } return null; };
    const mBtb = cari(/Nomor\s+BTB\s*:\s*(\d+)/i);
    let btb: BTB | undefined;
    if (mBtb) {
      const iSp = teks.findIndex((s) => /Nomor\s+SP\s*:/i.test(s));
      const sp = iSp >= 0 ? (/Nomor\s+SP\s*:\s*(\S+)/i.exec(teks[iSp])?.[1] ?? "") : "";
      // supplier: baris setelah Nomor SP berbentuk "NAMA, CV [0002]"
      let supplier = "", kodeSup = "";
      for (let i = Math.max(0, iSp + 1); i < Math.min(teks.length, iSp + 4); i++) {
        const m = /^(.*?)\s*\[(\w+)\]\s*$/.exec(teks[i]);
        if (m && !/Nomor|Tgl|User/i.test(m[1])) { supplier = m[1].trim(); kodeSup = m[2]; break; }
      }
      const sj = cari(/Nomor\s+SJ\s*:\s*(.*)$/i)?.[1]?.trim() ?? "";
      btb = {
        nomor_btb: mBtb[1], tanggal_btb: tanggalBTB(cari(/Tanggal\s+BTB\s*:\s*(.+)$/i)?.[1] ?? ""), nomor_sp: sp, no_sp: noSP(sp),
        supplier, kode_supplier: kodeSup, nomor_sj: /^(Kode|Nomor)\b/i.test(sj) ? "" : sj, keterangan: "",
        grand_total: null, dibuat_ppsp: "", items: [], peringatan: [],
      };
      hasil.push(btb);
    } else btb = hasil[hasil.length - 1];   // halaman lanjutan
    if (!btb) continue;
    // kaki BTB (Grand Total, Keterangan, pembuat) ada di halaman TERAKHIR BTB — bisa halaman lanjutan
    const iKet = teks.findIndex((s) => /^Keterangan\s*:/i.test(s));
    if (iKet >= 0) {
      const ket: string[] = [];
      const sisa = teks[iKet].replace(/^Keterangan\s*:\s*/i, "");
      if (sisa) ket.push(sisa);
      for (let i = iKet + 1; i < teks.length && !/Petugas\s+Supplier|Penerima\s+Barang|tandatangan/i.test(teks[i]); i++) ket.push(teks[i]);
      btb.keterangan = ket.join(" ").replace(/\s+/g, " ").trim();
    }
    const gt = cari(/^Grand\s+Total\s+([\d,.]+)/i);
    if (gt) btb.grand_total = angkaBTB(gt[1]);
    const dibuat = cari(/^(\d{6,}-[A-Z .'-]+)$/);
    if (dibuat) btb.dibuat_ppsp = dibuat[1];
    // baris barang: di antara kepala tabel (baris berisi "Kode Barang") dan "Total"
    const iKepala = teks.findIndex((s) => /Kode\s+Barang/i.test(s));
    const iTotal = teks.findIndex((s, i) => i > iKepala && /^(Total|Ongkir|Grand\s+Total)\b/i.test(s));
    const mulai = iKepala >= 0 ? iKepala + 1 : 0, akhir = iTotal >= 0 ? iTotal : teks.length;
    for (let i = mulai; i < akhir; i++) {
      const it = bacaItem(baris[i]);
      if (it) { btb.items.push(it); continue; }
      // nama barang yang terlipat ke baris berikutnya → sambung ke barang sebelumnya
      const last = btb.items[btb.items.length - 1];
      if (last && !/^\d/.test(teks[i]) && !/\(RP\)|Kuantitas|Satuan|Harga/i.test(teks[i]) && teks[i].length < 80) last.nama = `${last.nama} ${teks[i]}`.trim();
    }
  }
  for (const b of hasil) {
    if (!b.items.length) b.peringatan.push("Tidak ada baris barang yang terbaca.");
    const jml = Math.round(b.items.reduce((s, x) => s + x.total, 0));
    if (b.grand_total !== null && b.items.length && Math.abs(jml - Math.round(b.grand_total)) > 1) b.peringatan.push(`Jumlah total barang (${jml.toLocaleString("id-ID")}) ≠ Grand Total (${Math.round(b.grand_total).toLocaleString("id-ID")}) — cek PDF.`);
    if (!b.tanggal_btb) b.peringatan.push("Tanggal BTB tidak terbaca.");
  }
  return hasil;
}

/**
 * Keterangan BTB → atas nama, serial number, kandidat kode toko. "TXYZ IDM CONTOH SEMARANG SN; 123456" →
 * { atas_nama: "TXYZ IDM CONTOH SEMARANG", sn: "123456", kode: ["TXYZ"] }. Kode toko = F/T + 3 karakter (src/lib/kodeToko);
 * kecocokan dengan Master Tujuan diperiksa server.
 */
export function bacaKeterangan(ket: string): { atas_nama: string; sn: string; kode: string[] } {
  const s = String(ket ?? "").replace(/\s+/g, " ").trim();
  const m = /\bS\s*\/?\s*N\s*[;:]/i.exec(s);
  const atas = (m ? s.slice(0, m.index) : s).replace(/[\s,;:-]+$/, "").trim();
  const sn = m ? s.slice(m.index + m[0].length).trim() : "";
  const kode = [...new Set(atas.toUpperCase().split(/[^A-Z0-9]+/).map((w) => kodeToko(w)).filter((k): k is string => !!k))];
  return { atas_nama: atas, sn, kode };
}
