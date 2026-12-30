// SO Aktiva AS (tahap 14d → 14c2) — analisa murni: pembagian area (toko → AS → AM) × jawaban Gform × data SO AS satu periode.
// Meniru & memperbaiki analisa manual Tim Aset (sheet "Resum Per AM" + "List Toko").
//
// Aturan (keputusan user 30 Des):
//   • DATA SO AS = laporan Oracle MONITORING_OAT (Tanggal OAT = Opname Aktiva Tetap), per jenis toko FRC / REG.
//     Bila file jenis itu sudah diunggah: toko "sudah SO" = ada Tanggal OAT (sebagian aset pun → sudah, ditandai "sebagian");
//     tempelan "-" di spreadsheet Gform DIABAIKAN. Bila belum diunggah: cadangan = tempelan "-" (salinan data SO AS oleh
//     Tim Aset) ATAU jawaban Gform — sama dengan rumus List Toko.
//   • Gform = absen AS. Selisih dua arah: isi Gform tetapi data SO belum masuk (umur hari: ≤ 1 "Proses H+1", ≥ 2 "Silakan
//     buat CO ke EDP" — rumus Tim Aset) · data SO ada tetapi Gform tidak diisi (daftar AS & tokonya).
//   • Diisi AS lain → tetap dihitung, diberi tanda. Jawaban toko di luar daftar aktif → "di luar pembagian area".
//   • Hanya baris Gform sah (tanda "ok"). Cut off per periode: toko yang SO-nya (Tanggal OAT pertama; tanpa file: jawaban
//     Gform pertama) sesudah tanggal cut off ditandai.

export interface TokoA {
  kdtk: string; jenis_toko: "F" | "T"; nama_toko: string; status: "aktif" | "tutup" | "take_over"; keterangan: string;
  as_ins: string; as_nik: string | null; as_nama: string; am_ins: string; am_nik: string | null; am_nama: string;
}
export interface JawabanA {
  id: number; baris: number; sumber: "gform" | "edp"; sah: boolean; cap_waktu: string | null; nik: string | null; nama_as: string; nik_nama: string;
  tanggal_so: string | null; kdtk: string | null; toko_teks: string; nama_toko: string;
  barcode: string; label: string; kendala: string; alat: string; jam: string; bukti_url: string;
}
/** Ringkasan data SO AS (file OAT) satu toko. */
export interface OatToko { status: "sudah" | "sebagian" | "belum"; tgl_awal: string | null; tgl_akhir: string | null; aset: number; aset_oat: number }
export interface DataSoAs {
  /** jenis toko yang file-nya sudah diunggah untuk periode ini */
  jenis: ("FRC" | "REG")[];
  toko: Map<string, OatToko>;
}

export type Kategori = "lengkap" | "tanpa_gform" | "gform_saja" | "belum";
export interface TokoHasil extends TokoA {
  sudah: boolean;
  /** dasar data SO toko ini: file OAT (jenisnya sudah diunggah) atau tempelan di spreadsheet */
  dasar: "oat" | "tempel";
  data_so: boolean;                  // ada data SO AS (Tanggal OAT / tempelan)
  oat: OatToko | null;
  gform: boolean;                    // ada jawaban Gform sah
  kategori: Kategori;                // lengkap = SO + Gform · tanpa_gform · gform_saja · belum
  /** isi Gform tetapi data SO belum masuk (hanya bila dasar = oat) */
  selisih: { umur: number | null; solusi: "Proses H+1" | "Silakan buat CO ke EDP" | null; tanggal: string | null } | null;
  jawaban_n: number;
  terakhir: JawabanA | null;         // jawaban Gform terbaru
  as_lain: boolean;
  setelah_cutoff: boolean;
}
export interface Hit { f: number; t: number; total: number }
export interface BarisAS { as_ins: string; as_nik: string | null; as_nama: string; toko: Hit; sudah: Hit; lengkap: number; tanpa_gform: number; selisih: number; persen: number; belum: string[] }
export interface BarisAM { am_ins: string; am_nik: string | null; am_nama: string; as_n: number; toko: Hit; sudah: Hit; lengkap: number; tanpa_gform: number; selisih: number; persen: number; belum: number; per_as: BarisAS[] }
export type AlasanLuar = "kode_tak_terbaca" | "toko_tutup" | "take_over" | "tidak_ada";
export interface JawabanLuar { jawaban: JawabanA; alasan: AlasanLuar; keterangan: string }
export interface KelompokKondisi { nilai: string; n: number; toko: string[] }
export interface AsTanpaGform { as_ins: string; as_nik: string | null; as_nama: string; am_ins: string; am_nama: string; toko: string[] }

export interface HasilAnalisa {
  /** oat = semua toko memakai file data SO AS; tempel = belum ada file; campur = hanya satu jenis yang diunggah */
  mode: "oat" | "tempel" | "campur";
  jenis_oat: ("FRC" | "REG")[];
  ringkasan: {
    aktif: Hit; sudah: Hit; belum: number; persen: number;
    lengkap: number; tanpa_gform: number; gform_saja: number; selisih: number; sebagian: number; tidak_sah: number;
    as_total: number; as_lengkap: number; as_belum_mulai: number; am_total: number;
    jawaban: number; luar: number; as_lain: number; setelah_cutoff: number; toko_dobel: number;
  };
  per_am: BarisAM[];
  toko: TokoHasil[];
  luar: JawabanLuar[];
  as_tanpa_gform: AsTanpaGform[];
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

/** Selisih hari kalender cut off − hari ini (WIB). Positif = sisa, 0 = hari ini, negatif = lewat. */
export function sisaHari(cutoff: string, hariIni: string): number {
  return Math.round((Date.parse(`${cutoff}T00:00:00Z`) - Date.parse(`${hariIni}T00:00:00Z`)) / 86_400_000);
}

/** Rumus Tim Aset (List Toko!AC): umur ≤ 1 hari → "Proses H+1", ≥ 2 → "Silakan buat CO ke EDP". */
export const solusiSelisih = (umur: number) => (umur <= 1 ? "Proses H+1" : "Silakan buat CO ke EDP") as "Proses H+1" | "Silakan buat CO ke EDP";

export function analisa(area: TokoA[], jawaban: JawabanA[], cutoff: string | null = null, dataSo: DataSoAs | null = null, hariIni: string | null = null): HasilAnalisa {
  const aktif = area.filter((t) => t.status === "aktif");
  const peta = new Map(area.map((t) => [t.kdtk, t]));
  const perToko = new Map<string, JawabanA[]>();
  const tempel = new Set<string>();
  const luar: JawabanLuar[] = [];
  const sah = jawaban.filter((j) => j.sah !== false);
  const jenisOat = new Set(dataSo?.jenis ?? []);
  for (const j of sah) {
    const t = j.kdtk ? peta.get(j.kdtk) : undefined;
    const pakaiOat = t ? jenisOat.has(t.jenis_toko === "F" ? "FRC" : "REG") : false;
    if (j.sumber === "edp" && pakaiOat) continue;          // tempelan diabaikan bila file jenis itu ada
    if (!j.kdtk) { luar.push({ jawaban: j, alasan: "kode_tak_terbaca", keterangan: j.toko_teks }); continue; }
    if (!t) { luar.push({ jawaban: j, alasan: "tidak_ada", keterangan: "" }); continue; }
    if (t.status === "tutup") { luar.push({ jawaban: j, alasan: "toko_tutup", keterangan: t.keterangan }); continue; }
    if (t.status === "take_over") { luar.push({ jawaban: j, alasan: "take_over", keterangan: t.keterangan }); continue; }
    if (j.sumber === "edp") { tempel.add(j.kdtk); continue; }
    (perToko.get(j.kdtk) ?? perToko.set(j.kdtk, []).get(j.kdtk)!).push(j);
  }
  const urutWaktu = (a: JawabanA, b: JawabanA) => (a.cap_waktu ?? "").localeCompare(b.cap_waktu ?? "") || a.baris - b.baris;
  const hari = hariIni ?? new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
  const toko: TokoHasil[] = aktif.map((t) => {
    const js = (perToko.get(t.kdtk) ?? []).sort(urutWaktu);
    const pertama = js[0], terakhir = js[js.length - 1];
    const dasar: "oat" | "tempel" = jenisOat.has(t.jenis_toko === "F" ? "FRC" : "REG") ? "oat" : "tempel";
    const oat = dasar === "oat" ? dataSo?.toko.get(t.kdtk) ?? null : null;
    const data_so = dasar === "oat" ? !!oat && oat.status !== "belum" : tempel.has(t.kdtk);
    const gform = js.length > 0;
    const sudah = dasar === "oat" ? data_so : data_so || gform;
    const kategori: Kategori = data_so && gform ? "lengkap" : data_so ? "tanpa_gform" : gform ? "gform_saja" : "belum";
    let selisih: TokoHasil["selisih"] = null;
    if (dasar === "oat" && gform && !data_so) {
      const tgl = pertama.tanggal_so ?? tanggalWib(pertama.cap_waktu);
      const umur = tgl ? Math.max(0, -sisaHari(tgl, hari)) : null;
      selisih = { umur, solusi: umur === null ? null : solusiSelisih(umur), tanggal: tgl };
    }
    const tglSo = dasar === "oat" ? oat?.tgl_awal ?? null : pertama ? tanggalWib(pertama.cap_waktu) : null;
    return {
      ...t, sudah, dasar, data_so, oat, gform, kategori, selisih, jawaban_n: js.length, terakhir: terakhir ?? null,
      as_lain: gform && !js.some((j) => samaAS(t, j)),
      setelah_cutoff: !!(cutoff && sudah && tglSo && tglSo > cutoff),
    };
  });

  // per AM → per AS
  const kunciAM = (t: TokoA) => t.am_nik ?? norm(t.am_nama);
  const kunciAS = (t: TokoA) => t.as_nik ?? norm(t.as_nama);
  const kelompok = <T,>(xs: T[], k: (x: T) => string) => { const m = new Map<string, T[]>(); for (const x of xs) (m.get(k(x)) ?? m.set(k(x), []).get(k(x))!).push(x); return [...m.values()]; };
  const angka = (xs: TokoHasil[]) => ({
    lengkap: xs.filter((x) => x.kategori === "lengkap").length, tanpa_gform: xs.filter((x) => x.sudah && x.kategori === "tanpa_gform").length,
    selisih: xs.filter((x) => x.selisih).length,
  });
  const per_am: BarisAM[] = kelompok(toko, kunciAM).map((ts) => {
    const per_as: BarisAS[] = kelompok(ts, kunciAS).map((xs) => {
      const s = xs.filter((x) => x.sudah);
      return { as_ins: xs[0].as_ins, as_nik: xs[0].as_nik, as_nama: xs[0].as_nama, toko: hit(xs), sudah: hit(s), ...angka(xs),
        persen: persen(s.length, xs.length), belum: xs.filter((x) => !x.sudah).map((x) => x.kdtk).sort() };
    }).sort((a, b) => a.as_nama.localeCompare(b.as_nama));
    const s = ts.filter((x) => x.sudah);
    return { am_ins: ts[0].am_ins, am_nik: ts[0].am_nik, am_nama: ts[0].am_nama, as_n: per_as.length, toko: hit(ts), sudah: hit(s), ...angka(ts),
      persen: persen(s.length, ts.length), belum: ts.length - s.length, per_as };
  }).sort((a, b) => a.am_nama.localeCompare(b.am_nama));

  // AS yang punya data SO AS tetapi tidak mengisi Gform (permintaan user 30 Des) — terbanyak dulu
  const as_tanpa_gform: AsTanpaGform[] = kelompok(toko.filter((t) => t.kategori === "tanpa_gform"), kunciAS)
    .map((xs) => ({ as_ins: xs[0].as_ins, as_nik: xs[0].as_nik, as_nama: xs[0].as_nama, am_ins: xs[0].am_ins, am_nama: xs[0].am_nama, toko: xs.map((x) => x.kdtk).sort() }))
    .sort((a, b) => b.toko.length - a.toko.length || a.as_nama.localeCompare(b.as_nama));

  const kel = (ambil: (j: JawabanA) => string): KelompokKondisi[] => {
    const m = new Map<string, string[]>();
    for (const t of toko) if (t.terakhir) { const v = ambil(t.terakhir).trim() || "(tidak diisi)"; (m.get(v) ?? m.set(v, []).get(v)!).push(t.kdtk); }
    return [...m.entries()].map(([nilai, ks]) => ({ nilai, n: ks.length, toko: ks.sort() })).sort((a, b) => b.n - a.n);
  };

  const sudah = toko.filter((t) => t.sudah);
  const semuaAS = per_am.flatMap((a) => a.per_as);
  const dasarSemua = new Set(toko.map((t) => t.dasar));
  return {
    mode: dasarSemua.size > 1 ? "campur" : dasarSemua.has("oat") ? "oat" : "tempel",
    jenis_oat: [...jenisOat].sort() as ("FRC" | "REG")[],
    ringkasan: {
      aktif: hit(toko), sudah: hit(sudah), belum: toko.length - sudah.length, persen: persen(sudah.length, toko.length),
      lengkap: toko.filter((t) => t.kategori === "lengkap").length,
      tanpa_gform: toko.filter((t) => t.kategori === "tanpa_gform").length,
      gform_saja: toko.filter((t) => t.kategori === "gform_saja" && t.sudah).length,
      selisih: toko.filter((t) => t.selisih).length,
      sebagian: toko.filter((t) => t.oat?.status === "sebagian").length,
      tidak_sah: jawaban.length - sah.length,
      as_total: semuaAS.length, as_lengkap: semuaAS.filter((a) => a.belum.length === 0).length,
      as_belum_mulai: semuaAS.filter((a) => a.sudah.total === 0).length, am_total: per_am.length,
      jawaban: sah.filter((j) => j.sumber === "gform").length, luar: luar.length, as_lain: toko.filter((t) => t.as_lain).length,
      setelah_cutoff: toko.filter((t) => t.setelah_cutoff).length, toko_dobel: toko.filter((t) => t.jawaban_n > 1).length,
    },
    per_am, toko, luar, as_tanpa_gform,
    kondisi: { barcode: kel((j) => j.barcode), label: kel((j) => j.label), kendala: kel((j) => j.kendala), alat: kel((j) => j.alat) },
  };
}
