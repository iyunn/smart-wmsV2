// Antrian SJ Web Tracking (tahap 11b) — logika murni (bisa diuji): pengelompokan item SJ keluar yang belum dimutasi
// di Web Tracking menjadi "paket" = 1 SJ WT (≤ 20 item, satu tujuan + satu pembawa), plus aturan nomor SJ WT.
import { WT_MAKS_ITEM, wtDibawaOleh, wtDikirimDari, parsePembawa, nikWT, namaValidWT } from "./webTracking";

export interface ItemAntrian {
  item_id: string; no_sj: string; tanggal: string; kode_asset: string; jenis: string; merk: string; serial_number: string;
  keterangan: string; pembawa: string; tujuan_kode: string; tujuan_nama: string; wt_tujuan: string | null;
  /** lokasi kode di LPP Web Tracking (saldo > 0) & di DAT — "CGA1" / "" */
  cga_lpp: string; cga_dat: string;
}
export interface PembawaMaster { departemen: string; nama: string; nik: string }
export interface PaketWT {
  key: string; tujuan_kode: string; tujuan_nama: string;
  /** perkiraan "Dikirim ke": kode non-toko langsung, selain itu TOKO + kode toko (dipastikan bookmarklet dari daftar WT) */
  dikirim_ke: string; toko: string | null;
  dikirim_dari: string; cga: Record<string, number>;
  pembawa: { teks: string; departemen: string; nama: string; nik: string; dibawa_oleh: string; terdaftar: boolean };
  items: ItemAntrian[]; peringatan: string[]; bagian: number; dari: number;
  /** No SJ SmartWMS asal paket (satu paket = satu SJ SmartWMS sejak 30 Des) + tanggalnya */
  no_sj: string; tanggal: string;
}

/** Tujuan "TOKO TERLAMPIR" — toko asli tertulis di keterangan, tujuan WT harus diisi per item. */
export const tujuanTerlampir = (kode: string) => kode.trim().toUpperCase() === "TOKO";

/** Kode tujuan yang di WT dipilih langsung di "Dikirim ke" (bukan TOKO). Sisanya dianggap kode toko. */
export const tujuanLangsung = (kode: string) =>
  /^(EDP|AS|HO|GA|ACL|VIRTUAL|CGA[1-3]|AREA\d+|G\d{3}(DL)?)$/i.test(kode.trim());

/** Kata 4 huruf yang lazim di keterangan tetapi BUKAN kode toko. */
const BUKAN_KODE_TOKO = new Set(["TOKO", "UNIT", "BARU", "LAMA", "SEWA", "PART", "PACK", "MEJA", "KOPI", "ROTI", "SATU", "TIGA", "LIMA", "RUSA", "BAIK", "SAMA"]);

/**
 * Saran kode toko (4 karakter) dari keterangan SJ "TOKO TERLAMPIR". Pola yang dikenali:
 *   1. "TK52 - KRASAK"            (kode, strip, nama toko) — di mana pun dalam keterangan
 *   2. "TOKO TRQ2" / "KE TOKO TRQ2"
 *   3. "HP PCAFE / TRQ2"          (segmen yang dipisah / , ; | isinya persis 4 karakter — data asli 30 Des)
 * Lebih dari satu kode berbeda → null (ambigu, user memilih sendiri).
 */
export function saranTokoDariKeterangan(ket: string | null | undefined): string | null {
  const t = (ket ?? "").toUpperCase();
  const calon = new Set<string>();
  const ok = (k: string) => /^[A-Z0-9]{4}$/.test(k) && !BUKAN_KODE_TOKO.has(k) && !/^\d{4}$/.test(k);   // "2026" bukan toko
  for (const m of t.matchAll(/(?:^|[\s/,;|])([A-Z0-9]{4})\s*-\s*[A-Z]/g)) if (ok(m[1])) calon.add(m[1]);
  for (const m of t.matchAll(/\bTOKO\s*[:.]?\s+([A-Z0-9]{4})\b/g)) if (ok(m[1])) calon.add(m[1]);
  if (!calon.size) {
    for (const seg of t.split(/[/,;|]/).map((x) => x.trim())) if (ok(seg)) calon.add(seg);
  }
  return calon.size === 1 ? [...calon][0] : null;
}

/** Nomor SJ WT: terima "SJ-000575/GA/G801/XII/2026" atau dari nama PDF "SJ-000575-GA-G801-XII-2026(.pdf)". */
export function normalisasiNomorWT(input: string): string | null {
  let t = input.trim().toUpperCase().replace(/\.PDF$/, "").replace(/\s+/g, "");
  const m1 = t.match(/^SJ-(\d{3,8})[-/]([A-Z0-9_]+)[-/]([A-Z0-9]+)[-/]([IVXL]+)[-/](\d{4})$/);
  if (!m1) return null;
  t = `SJ-${m1[1]}/${m1[2]}/${m1[3]}/${m1[4]}/${m1[5]}`;
  return t;
}

const kunci = (s: string) => s.trim().replace(/\s+/g, " ").toUpperCase();

export function kelompokkanAntrian(
  items: ItemAntrian[], master: PembawaMaster[], namaTujuan: Map<string, string>,
): { paket: PaketWT[]; perlu_tujuan: (ItemAntrian & { saran: string | null })[] } {
  const perlu: (ItemAntrian & { saran: string | null })[] = [];
  const grup = new Map<string, ItemAntrian[]>();
  for (const it of items) {
    const tujuan = (it.wt_tujuan ?? "").trim() || (tujuanTerlampir(it.tujuan_kode) ? "" : it.tujuan_kode.trim());
    if (!tujuan) { perlu.push({ ...it, saran: saranTokoDariKeterangan(it.keterangan) }); continue; }
    // Catatan user 30 Des: satu paket = satu No SJ SmartWMS (dulu gabungan semua SJ bertujuan + pembawa sama, sehingga
    // kode dari SJ lain ikut ke SJ WT). Tujuan tetap ikut kunci: SJ "TOKO TERLAMPIR" bisa berisi beberapa tujuan WT.
    // Urutan kunci tujuan|pembawa|No SJ — bagian depan tetap tujuan (dibaca di bawah).
    const key = `${kunci(tujuan)}|${kunci(it.pembawa)}|${kunci(it.no_sj)}`;
    (grup.get(key) ?? grup.set(key, []).get(key)!).push(it);
  }
  const m = new Map(master.map((p) => [kunci(`${p.departemen} - ${p.nama}`), p]));
  const paket: PaketWT[] = [];
  // Paket urut tanggal SJ (terlama dulu), lalu No SJ, lalu tujuan.
  const grupUrut = [...grup.entries()].sort(([ka, a], [kb, b]) =>
    a[0].tanggal.localeCompare(b[0].tanggal) || a[0].no_sj.localeCompare(b[0].no_sj) || ka.localeCompare(kb));
  for (const [key, list] of grupUrut) {
    const tujuan = key.split("|")[0];
    const urut = [...list].sort((a, b) => a.kode_asset.localeCompare(b.kode_asset));
    const potong = Math.ceil(urut.length / WT_MAKS_ITEM);
    const pm = m.get(kunci(urut[0].pembawa));
    const pp = pm ?? parsePembawa(urut[0].pembawa);
    const pembawa = {
      teks: urut[0].pembawa.trim(), departemen: pp.departemen, nama: pp.nama,
      nik: nikWT(pm?.nik), dibawa_oleh: wtDibawaOleh(pp.departemen), terdaftar: !!pm,
    };
    for (let i = 0; i < potong; i++) {
      const isi = urut.slice(i * WT_MAKS_ITEM, (i + 1) * WT_MAKS_ITEM);
      const lokasi = isi.map((x) => x.cga_lpp || x.cga_dat);
      const cga: Record<string, number> = {};
      for (const c of lokasi) cga[c || "?"] = (cga[c || "?"] ?? 0) + 1;
      const peringatan: string[] = [];
      if (!pembawa.nama) peringatan.push("Pembawa kosong — isi di Web Tracking (Nama wajib).");
      else if (!namaValidWT(pembawa.nama)) peringatan.push(`Nama pembawa "${pembawa.nama}" berisi angka — Web Tracking menolak.`);
      if (!pembawa.terdaftar && pembawa.nama) peringatan.push("Pembawa belum ada di Master Pembawa — NIK diisi 0.");
      const tanpaLpp = isi.filter((x) => !x.cga_lpp).map((x) => x.kode_asset);
      if (tanpaLpp.length) peringatan.push(`${tanpaLpp.length} kode tidak ada di LPP Web Tracking (saldo 0 / belum masuk LPP) — bisa tidak muncul saat dicari: ${tanpaLpp.slice(0, 5).join(", ")}${tanpaLpp.length > 5 ? "…" : ""}`);
      const langsung = tujuanLangsung(tujuan);
      paket.push({
        key: `${key}#${i + 1}`, tujuan_kode: tujuan, tujuan_nama: namaTujuan.get(tujuan) ?? isi[0].tujuan_nama,
        dikirim_ke: langsung ? tujuan : "TOKO", toko: langsung ? null : tujuan,
        dikirim_dari: wtDikirimDari(lokasi), cga, pembawa, items: isi, peringatan, bagian: i + 1, dari: potong,
        no_sj: urut[0].no_sj, tanggal: urut[0].tanggal,
      });
    }
  }
  return { paket, perlu_tujuan: perlu };
}
