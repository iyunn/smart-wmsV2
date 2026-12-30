// Monitoring SO Toko — tahap 14c3: rekap kondisi aset hasil SO AS (laporan Oracle MONITORING_OAT) per AM → AS → toko.
// Satuan (keputusan user 30 Des): keduanya — jumlah UNIT (qty) dan jumlah KODE ASET (Kode AT yang qty-nya > 0).
// Stiker rusak hanya bermakna per kode aset (nilai 0/1). Qty yang dipakai = kolom OAT (input AS), bukan kolom verifikasi.
// Toko yang ada di file tetapi tidak ada di pembagian area periode itu dikelompokkan "Di luar pembagian area".

export interface Q { unit: number; kode: number }
export interface Kondisi { aset: number; unit: number; rusak: Q; hilang: Q; lebih: Q; stiker: number }
export interface KondisiToko extends Kondisi {
  kdtk: string; nama_toko: string; jenis: "FRC" | "REG"; aset_oat: number; tgl_awal: string | null; tgl_akhir: string | null;
}
export interface AreaKondisi { kdtk: string; as_ins: string; as_nik: string | null; as_nama: string; am_ins: string; am_nik: string | null; am_nama: string }
export interface TokoRekap extends KondisiToko { as_ins: string; as_nama: string; am_ins: string; am_nama: string; luar: boolean }
export interface BarisAsK extends Kondisi { as_ins: string; as_nik: string | null; as_nama: string; toko: number; toko_masalah: number }
export interface BarisAmK extends Kondisi { am_ins: string; am_nik: string | null; am_nama: string; toko: number; toko_masalah: number; luar: boolean; per_as: BarisAsK[] }
export interface RekapKondisi { total: Kondisi & { toko: number; toko_rusak: number; toko_hilang: number; toko_lebih: number; toko_stiker: number }; per_am: BarisAmK[]; toko: TokoRekap[] }

export type Ukuran = "rusak" | "hilang" | "lebih" | "stiker";
export const UKURAN: Ukuran[] = ["rusak", "hilang", "lebih", "stiker"];

export const kosong = (): Kondisi => ({ aset: 0, unit: 0, rusak: { unit: 0, kode: 0 }, hilang: { unit: 0, kode: 0 }, lebih: { unit: 0, kode: 0 }, stiker: 0 });
export function tambah(a: Kondisi, b: Kondisi): Kondisi {
  const q = (x: Q, y: Q) => ({ unit: x.unit + y.unit, kode: x.kode + y.kode });
  return { aset: a.aset + b.aset, unit: a.unit + b.unit, rusak: q(a.rusak, b.rusak), hilang: q(a.hilang, b.hilang), lebih: q(a.lebih, b.lebih), stiker: a.stiker + b.stiker };
}
const jumlah = (xs: Kondisi[]) => xs.reduce<Kondisi>((s, x) => tambah(s, x), kosong());
const pilih = (k: Kondisi): Kondisi => ({ aset: k.aset, unit: k.unit, rusak: k.rusak, hilang: k.hilang, lebih: k.lebih, stiker: k.stiker });

/** Nilai pengurut sebuah ukuran: unit dulu, lalu kode aset (stiker: kode aset). */
export const nilai = (k: Kondisi, u: Ukuran) => (u === "stiker" ? k.stiker : k[u].unit);
export const nilaiKode = (k: Kondisi, u: Ukuran) => (u === "stiker" ? k.stiker : k[u].kode);
export const bermasalah = (k: Kondisi) => k.rusak.kode + k.hilang.kode + k.lebih.kode + k.stiker > 0;

export function rekapKondisi(toko: KondisiToko[], area: AreaKondisi[]): RekapKondisi {
  const peta = new Map(area.map((a) => [a.kdtk, a]));
  const rek: TokoRekap[] = toko.map((t) => {
    const a = peta.get(t.kdtk);
    return { ...t, as_ins: a?.as_ins ?? "", as_nama: a?.as_nama ?? "", am_ins: a?.am_ins ?? "", am_nama: a?.am_nama ?? "", luar: !a };
  });
  const kelompok = <T,>(xs: T[], k: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of xs) (m.get(k(x)) ?? m.set(k(x), []).get(k(x))!).push(x); return [...m.values()]; };
  const per_am: BarisAmK[] = kelompok(rek, (t) => (t.luar ? "\u0000luar" : peta.get(t.kdtk)!.am_nik ?? t.am_nama)).map((ts) => {
    const luar = ts[0].luar, a0 = peta.get(ts[0].kdtk);
    const per_as: BarisAsK[] = luar ? [] : kelompok(ts, (t) => peta.get(t.kdtk)!.as_nik ?? t.as_nama).map((xs) => {
      const a = peta.get(xs[0].kdtk)!;
      return { as_ins: a.as_ins, as_nik: a.as_nik, as_nama: a.as_nama, toko: xs.length, toko_masalah: xs.filter(bermasalah).length, ...jumlah(xs) };
    }).sort((x, y) => x.as_nama.localeCompare(y.as_nama));
    return {
      am_ins: luar ? "—" : a0!.am_ins, am_nik: luar ? null : a0!.am_nik, am_nama: luar ? "Di luar pembagian area" : a0!.am_nama, luar,
      toko: ts.length, toko_masalah: ts.filter(bermasalah).length, ...jumlah(ts), per_as,
    };
  }).sort((x, y) => Number(x.luar) - Number(y.luar) || x.am_nama.localeCompare(y.am_nama));
  const total = jumlah(rek);
  return {
    total: { ...pilih(total), toko: rek.length, toko_rusak: rek.filter((t) => t.rusak.kode > 0).length, toko_hilang: rek.filter((t) => t.hilang.kode > 0).length,
      toko_lebih: rek.filter((t) => t.lebih.kode > 0).length, toko_stiker: rek.filter((t) => t.stiker > 0).length },
    per_am, toko: rek,
  };
}
