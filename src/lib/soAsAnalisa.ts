// SO Aktiva AS (tahap 14d) — analisa murni: pembagian area (toko → AS → AM) × jawaban Gform satu periode.
// Meniru & memperbaiki analisa manual Tim Aset (sheet "List Toko" + "Resum Per AM").
//
// Aturan (keputusan user 30 Des):
//   • toko aktif "sudah SO" = ada ≥ 1 jawaban Gform berkode toko itu di periode yang sama;
//   • diisi AS lain (bukan AS di pembagian area) tetap dihitung sudah SO, diberi tanda;
//   • jawaban yang tokonya tidak aktif di pembagian area → daftar "di luar pembagian area" (dengan alasan);
//   • cut off ditentukan user per periode; jawaban setelah cut off tetap dihitung, diberi tanda.
//   • (30 Des) baris tempelan data EDP (tanpa cap waktu, sumber "edp") ikut menghitung sudah SO — sama dengan rumus
//     List Toko Tim Aset — tetapi ditampilkan terpisah; tidak dipakai untuk kondisi / AS lain / cut off (tak ada isinya).
//   • hanya baris sah (tanda "ok") yang dihitung; sisanya → ringkasan.tidak_sah.

export interface TokoA {
  kdtk: string; jenis_toko: "F" | "T"; nama_toko: string; status: "aktif" | "tutup" | "take_over"; keterangan: string;
  as_ins: string; as_nik: string | null; as_nama: string; am_ins: string; am_nik: string | null; am_nama: string;
}
export interface JawabanA {
  id: number; baris: number; sumber: "gform" | "edp"; sah: boolean; cap_waktu: string | null; nik: string | null; nama_as: string; nik_nama: string;
  tanggal_so: string | null; kdtk: string | null; toko_teks: string; nama_toko: string;
  barcode: string; label: string; kendala: string; alat: string; jam: string; bukti_url: string;
}

export interface TokoHasil extends TokoA {
  sudah: boolean;
  /** dari mana sudah SO-nya: Gform, hanya data EDP, atau keduanya */
  via: "gform" | "edp" | "keduanya" | null;
  jawaban_n: number;                // jumlah jawaban Gform
  terakhir: JawabanA | null;        // jawaban Gform terbaru (cap waktu)
  as_lain: boolean;                 // diisi AS lain
  setelah_cutoff: boolean;          // jawaban PERTAMA masuk setelah cut off
}
export interface BarisAS { as_ins: string; as_nik: string | null; as_nama: string; toko: Hit; sudah: Hit; gform: number; edp: number; persen: number; belum: string[] }
export interface BarisAM { am_ins: string; am_nik: string | null; am_nama: string; as_n: number; toko: Hit; sudah: Hit; gform: number; edp: number; persen: number; belum: number; per_as: BarisAS[] }
export interface Hit { f: number; t: number; total: number }
export type AlasanLuar = "kode_tak_terbaca" | "toko_tutup" | "take_over" | "tidak_ada";
export interface JawabanLuar { jawaban: JawabanA; alasan: AlasanLuar; keterangan: string }
export interface KelompokKondisi { nilai: string; n: number; toko: string[] }

export interface HasilAnalisa {
  ringkasan: {
    aktif: Hit; sudah: Hit; belum: number; persen: number;
    /** toko sudah SO lewat Gform (boleh juga ada di EDP) · hanya lewat data EDP */
    via_gform: number; via_edp: number; tidak_sah: number;
    as_total: number; as_lengkap: number; as_belum_mulai: number; am_total: number;
    jawaban: number; luar: number; as_lain: number; setelah_cutoff: number; toko_dobel: number;
  };
  per_am: BarisAM[];
  toko: TokoHasil[];
  luar: JawabanLuar[];
  kondisi: { barcode: KelompokKondisi[]; label: KelompokKondisi[]; kendala: KelompokKondisi[]; alat: KelompokKondisi[] };
}

const norm = (s: string | null | undefined) => (s ?? "").toUpperCase().replace(/[^A-Z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const persen = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
const hit = (ts: { jenis_toko: "F" | "T" }[]): Hit => ({ f: ts.filter((t) => t.jenis_toko === "F").length, t: ts.filter((t) => t.jenis_toko === "T").length, total: ts.length });

/** Pengisi Gform = AS di pembagian area? NIK sama, atau nama sama (NIK sering salah ketik). Tidak ada data → dianggap sama. */
export function samaAS(t: Pick<TokoA, "as_nik" | "as_nama">, j: Pick<JawabanA, "nik" | "nama_as">): boolean {
  if (t.as_nik && j.nik && t.as_nik === j.nik) return true;
  const a = norm(t.as_nama), b = norm(j.nama_as);
  if (a && b && (a === b || (a.length >= 5 && b.length >= 5 && (a.startsWith(b) || b.startsWith(a))))) return true;
  if (!t.as_nik && !a) return true;
  if (!j.nik && !b) return true;
  return false;
}

/** Tanggal WIB "YYYY-MM-DD" dari cap waktu ISO. */
export const tanggalWib = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
};

export function analisa(area: TokoA[], jawaban: JawabanA[], cutoff: string | null = null): HasilAnalisa {
  const aktif = area.filter((t) => t.status === "aktif");
  const peta = new Map(area.map((t) => [t.kdtk, t]));
  const perToko = new Map<string, JawabanA[]>();
  const edp = new Set<string>();
  const luar: JawabanLuar[] = [];
  const sah = jawaban.filter((j) => j.sah !== false);
  for (const j of sah) {
    const t = j.kdtk ? peta.get(j.kdtk) : undefined;
    if (!j.kdtk) { luar.push({ jawaban: j, alasan: "kode_tak_terbaca", keterangan: j.toko_teks }); continue; }
    if (!t) { luar.push({ jawaban: j, alasan: "tidak_ada", keterangan: "" }); continue; }
    if (t.status === "tutup") { luar.push({ jawaban: j, alasan: "toko_tutup", keterangan: t.keterangan }); continue; }
    if (t.status === "take_over") { luar.push({ jawaban: j, alasan: "take_over", keterangan: t.keterangan }); continue; }
    if (j.sumber === "edp") { edp.add(j.kdtk); continue; }
    (perToko.get(j.kdtk) ?? perToko.set(j.kdtk, []).get(j.kdtk)!).push(j);
  }
  const urutWaktu = (a: JawabanA, b: JawabanA) => (a.cap_waktu ?? "").localeCompare(b.cap_waktu ?? "") || a.baris - b.baris;
  const toko: TokoHasil[] = aktif.map((t) => {
    const js = (perToko.get(t.kdtk) ?? []).sort(urutWaktu);
    const pertama = js[0], terakhir = js[js.length - 1];
    const tgl = pertama ? tanggalWib(pertama.cap_waktu) : null;
    const e = edp.has(t.kdtk);
    return {
      ...t, sudah: js.length > 0 || e, via: js.length && e ? "keduanya" : js.length ? "gform" : e ? "edp" : null,
      jawaban_n: js.length, terakhir: terakhir ?? null,
      as_lain: js.length > 0 && !js.some((j) => samaAS(t, j)),
      setelah_cutoff: !!(cutoff && tgl && tgl > cutoff),
    };
  });

  // per AM → per AS
  const kunciAM = (t: TokoA) => t.am_nik ?? norm(t.am_nama);
  const kunciAS = (t: TokoA) => t.as_nik ?? norm(t.as_nama);
  const grupAM = new Map<string, TokoHasil[]>();
  for (const t of toko) (grupAM.get(kunciAM(t)) ?? grupAM.set(kunciAM(t), []).get(kunciAM(t))!).push(t);
  const per_am: BarisAM[] = [...grupAM.values()].map((ts) => {
    const grupAS = new Map<string, TokoHasil[]>();
    for (const t of ts) (grupAS.get(kunciAS(t)) ?? grupAS.set(kunciAS(t), []).get(kunciAS(t))!).push(t);
    const per_as: BarisAS[] = [...grupAS.values()].map((xs) => {
      const s = xs.filter((x) => x.sudah);
      return { as_ins: xs[0].as_ins, as_nik: xs[0].as_nik, as_nama: xs[0].as_nama, toko: hit(xs), sudah: hit(s),
        gform: s.filter((x) => x.via !== "edp").length, edp: s.filter((x) => x.via === "edp").length, persen: persen(s.length, xs.length),
        belum: xs.filter((x) => !x.sudah).map((x) => x.kdtk).sort() };
    }).sort((a, b) => a.as_nama.localeCompare(b.as_nama));
    const s = ts.filter((x) => x.sudah);
    return { am_ins: ts[0].am_ins, am_nik: ts[0].am_nik, am_nama: ts[0].am_nama, as_n: per_as.length, toko: hit(ts), sudah: hit(s),
      gform: s.filter((x) => x.via !== "edp").length, edp: s.filter((x) => x.via === "edp").length,
      persen: persen(s.length, ts.length), belum: ts.length - s.length, per_as };
  }).sort((a, b) => a.am_nama.localeCompare(b.am_nama));

  // kondisi dari jawaban terbaru tiap toko yang sudah SO
  const kel = (ambil: (j: JawabanA) => string): KelompokKondisi[] => {
    const m = new Map<string, string[]>();
    for (const t of toko) if (t.terakhir) { const v = ambil(t.terakhir).trim() || "(tidak diisi)"; (m.get(v) ?? m.set(v, []).get(v)!).push(t.kdtk); }
    return [...m.entries()].map(([nilai, ks]) => ({ nilai, n: ks.length, toko: ks.sort() })).sort((a, b) => b.n - a.n);
  };

  const sudah = toko.filter((t) => t.sudah);
  const semuaAS = per_am.flatMap((a) => a.per_as);
  return {
    ringkasan: {
      aktif: hit(toko), sudah: hit(sudah), belum: toko.length - sudah.length, persen: persen(sudah.length, toko.length),
      via_gform: sudah.filter((t) => t.via !== "edp").length, via_edp: sudah.filter((t) => t.via === "edp").length,
      tidak_sah: jawaban.length - sah.length,
      as_total: semuaAS.length, as_lengkap: semuaAS.filter((a) => a.belum.length === 0).length,
      as_belum_mulai: semuaAS.filter((a) => a.sudah.total === 0).length, am_total: per_am.length,
      jawaban: sah.filter((j) => j.sumber === "gform").length, luar: luar.length, as_lain: toko.filter((t) => t.as_lain).length,
      setelah_cutoff: toko.filter((t) => t.setelah_cutoff).length, toko_dobel: toko.filter((t) => t.jawaban_n > 1).length,
    },
    per_am, toko, luar,
    kondisi: { barcode: kel((j) => j.barcode), label: kel((j) => j.label), kendala: kel((j) => j.kendala), alat: kel((j) => j.alat) },
  };
}

/** Selisih hari kalender cut off − hari ini (WIB). Positif = sisa, 0 = hari ini, negatif = lewat. */
export function sisaHari(cutoff: string, hariIni: string): number {
  return Math.round((Date.parse(`${cutoff}T00:00:00Z`) - Date.parse(`${hariIni}T00:00:00Z`)) / 86_400_000);
}
