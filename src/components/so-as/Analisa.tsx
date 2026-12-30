"use client";

// SO Aktiva AS — tab Analisa (tahap 14d, dirombak 14d2): pembagian area × jawaban Gform (+ tempelan data EDP) satu periode.
// Meniru & memperbaiki analisa manual Tim Aset (sheet "Resum Per AM" + "List Toko"): progres per AM → AS, toko belum SO,
// kondisi dari jawaban (klik → daftar toko), jawaban yang perlu dicek, cut off per periode (ditentukan user).
//
// Warna: persentase bergradasi 0% merah → 50% kuning → 100% hijau (permintaan user 30 Des; selalu disertai angka).
// Seri "via Gform" / "via data EDP" memakai slot 1–2 palet kategori tervalidasi CVD (biru / oranye) — bukan warna tema,
// karena warna tema bisa diubah user.

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import KotakCari from "@/components/KotakCari";
import { cocokCari } from "@/lib/cariTeks";
import { todayWib, tglPendekWib } from "@/lib/dates";
import { sisaHari, type AlasanLuar, type HasilAnalisa, type TokoHasil } from "@/lib/soAsAnalisa";
import { namaPeriode } from "./PembagianArea";

interface Data {
  periode_list: { periode: string; ada_area: boolean; jawaban: number; aktif: number | null; cutoff: string | null }[];
  periode: string | null; ada_area: boolean; cutoff: string | null; cutoff_oleh?: string | null; hasil: HasilAnalisa | null;
}
type KunciKondisi = "barcode" | "label" | "kendala" | "alat";
const KONDISI: { k: KunciKondisi; judul: string; tanya: string }[] = [
  { k: "barcode", judul: "Barcode dari GA", tanya: "Apa toko sudah menerima barcode di amplop coklat dari GA?" },
  { k: "label", judul: "Label terpasang", tanya: "Toko terpasang label yang mana?" },
  { k: "kendala", judul: "Kendala scan", tanya: "Kendala saat scan label QR aktiva" },
  { k: "alat", judul: "Proses SO", tanya: "Proses SO menggunakan apa?" },
];
const ALASAN: Record<AlasanLuar, string> = {
  kode_tak_terbaca: "Kode toko tidak terbaca", toko_tutup: "Toko tutup", take_over: "Toko take over", tidak_ada: "Tidak ada di pembagian area",
};
const rp = (n: number) => n.toLocaleString("id-ID");
const pct = (n: number) => `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
const WARNA_GFORM = "bg-[#257de0] dark:bg-[#338ced]";
const WARNA_EDP = "bg-[#f47230] dark:bg-[#e76624]";

/** 0% merah → 50% kuning → 100% hijau (hue HSL). */
export const huePersen = (p: number) => { const x = Math.max(0, Math.min(100, p)); return x <= 50 ? (x / 50) * 48 : 48 + ((x - 50) / 50) * 82; };
const gaya = (p: number) => ({ "--h": huePersen(p).toFixed(0) } as React.CSSProperties);

function Persen({ nilai, besar }: { nilai: number; besar?: boolean }) {
  return <span style={gaya(nilai)} data-persen={nilai}
    className={`font-semibold tabular-nums text-[hsl(var(--h)_80%_36%)] dark:text-[hsl(var(--h)_85%_62%)] ${besar ? "text-4xl" : "text-[13px]"}`}>{pct(nilai)}</span>;
}
function Batang({ nilai, lebar = "w-28" }: { nilai: number; lebar?: string }) {
  return (
    <span className={`relative inline-block h-2 overflow-hidden rounded-full bg-black/10 dark:bg-white/10 ${lebar}`} aria-hidden="true">
      <span style={{ ...gaya(nilai), width: `${Math.min(100, nilai)}%` }} className="absolute inset-y-0 left-0 rounded-full bg-[hsl(var(--h)_78%_46%)] dark:bg-[hsl(var(--h)_75%_52%)]" />
    </span>
  );
}

export default function Analisa({ keTab }: { keTab: (t: "area" | "jawaban") => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [periode, setPeriode] = useState("");
  const [buka, setBuka] = useState<Record<string, boolean>>({});
  const [urutAm, setUrutAm] = useState<"nama" | "terendah">("nama");
  const [amBelum, setAmBelum] = useState("");
  const [cari, setCari] = useState("");
  const [kondisi, setKondisi] = useState<{ k: KunciKondisi; nilai: string } | null>(null);
  const [cek, setCek] = useState<"luar" | "as_lain" | "cutoff" | "dobel">("luar");
  const [cutoff, setCutoff] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (p = periode) => {
    const res = await fetch(`/api/so-as/analisa${p ? `?periode=${p}` : ""}`, { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat analisa."); return; }
    setError(""); setData(j); setCutoff(j.cutoff ?? ""); setKondisi(null);
    if (j.periode && j.periode !== p) setPeriode(j.periode);
  }, [periode]);
  useEffect(() => { load(); }, [load]);

  const simpanCutoff = async (tgl: string) => {
    if (!data?.periode) return;
    setCutoff(tgl);
    const res = await fetch("/api/so-as/analisa", { method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ aksi: "cutoff", periode: data.periode, tanggal: tgl || null }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal menyimpan cut off."); return; }
    await load(data.periode);
  };

  const h = data?.hasil;
  const R = h?.ringkasan;
  const sisa = cutoff ? sisaHari(cutoff, todayWib()) : null;
  const perAm = useMemo(() => [...(h?.per_am ?? [])].sort((a, b) => urutAm === "terendah" ? a.persen - b.persen || a.am_nama.localeCompare(b.am_nama) : a.am_nama.localeCompare(b.am_nama)), [h, urutAm]);
  const belum = useMemo(() => (h?.toko ?? []).filter((t) => !t.sudah && (!amBelum || (t.am_nik ?? t.am_nama) === amBelum) &&
    cocokCari(cari, [t.kdtk, t.nama_toko, t.as_ins, t.as_nama, t.as_nik, t.am_ins, t.am_nama])), [h, amBelum, cari]);
  const tokoMap = useMemo(() => new Map((h?.toko ?? []).map((t) => [t.kdtk, t])), [h]);
  const tokoKondisi: TokoHasil[] = useMemo(() => {
    if (!h || !kondisi) return [];
    const kel = h.kondisi[kondisi.k].find((x) => x.nilai === kondisi.nilai);
    return (kel?.toko ?? []).map((k) => tokoMap.get(k)!).filter(Boolean);
  }, [h, kondisi, tokoMap]);

  if (error && !data) return <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>;
  if (!data) return <p className="py-10 text-center text-[13px] text-dim">Memuat…</p>;
  if (!data.periode) return (
    <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">
      Belum ada data. Unggah <button onClick={() => keTab("area")} className="font-semibold text-brand-700 hover:underline">pembagian area</button> dan
      {" "}<button onClick={() => keTab("jawaban")} className="font-semibold text-brand-700 hover:underline">tarik jawaban Gform</button> dulu.</p>
  );

  const cekN = h ? {
    luar: h.luar.length, as_lain: h.toko.filter((t) => t.as_lain).length,
    cutoff: h.toko.filter((t) => t.setelah_cutoff).length, dobel: h.toko.filter((t) => t.jawaban_n > 1).length,
  } : { luar: 0, as_lain: 0, cutoff: 0, dobel: 0 };
  const judul = (t: string, sub?: string) => <h2 className="text-[15px] font-semibold text-heading">{t}{sub && <span className="ml-2 text-[12px] font-normal text-dim">{sub}</span>}</h2>;

  return (
    <div className="space-y-6">
      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}

      {/* Periode & cut off */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="flex items-center gap-2 text-[12px] text-muted">Periode
          <select value={data.periode} onChange={(e) => setPeriode(e.target.value)} aria-label="Periode analisa"
            className="rounded-lg border border-line-strong bg-field px-2 py-1.5 text-[13px] font-semibold text-body">
            {data.periode_list.map((p) => <option key={p.periode} value={p.periode}>{namaPeriode(p.periode)}{p.ada_area ? "" : " (pembagian area belum ada)"}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[12px] text-muted">Cut off
          <input type="date" value={cutoff} onChange={(e) => simpanCutoff(e.target.value)} aria-label="Tanggal cut off"
            className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[13px] text-body" />
          {cutoff && <button onClick={() => simpanCutoff("")} className="text-[11px] text-dim hover:text-body" aria-label="Hapus cut off">hapus</button>}
        </label>
        {sisa !== null ? (
          <span data-testid="cutoff-sisa" className={`rounded-full px-3 py-1 text-[12px] font-semibold ${sisa < 0 ? "bg-danger-50 text-danger-700" : sisa <= 3 ? "bg-warning-50 text-warning-700" : "bg-field text-body"}`}>
            {sisa > 0 ? `⏳ Sisa ${sisa} hari` : sisa === 0 ? "⏰ Hari ini cut off" : `⚠ Lewat cut off ${-sisa} hari`}
          </span>
        ) : <span className="text-[11px] text-dim">Isi tanggal cut off untuk menghitung sisa hari & menandai jawaban terlambat.</span>}
      </div>

      {!data.ada_area || !h || !R ? (
        <p className="rounded-2xl border border-dashed border-warning/40 bg-warning-50 px-6 py-8 text-center text-[13px] text-warning-700">
          Pembagian area {namaPeriode(data.periode)} belum diunggah — progres per AM / AS belum bisa dihitung.{" "}
          <button onClick={() => keTab("area")} className="font-semibold underline">Unggah pembagian area</button></p>
      ) : (<>
        {/* Kartu utama */}
        <section className="grid gap-4 rounded-2xl border border-line bg-panel p-5 lg:grid-cols-[1fr_auto]" data-testid="analisa-ringkasan">
          <div className="min-w-0">
            <p className="text-[12px] font-semibold uppercase tracking-widest text-dim">Progres SO Aktiva AS · {namaPeriode(data.periode)}</p>
            <div className="mt-1 flex flex-wrap items-baseline gap-x-3">
              <Persen nilai={R.persen} besar />
              <span className="text-[15px] text-body"><b className="text-heading">{rp(R.sudah.total)}</b> dari {rp(R.aktif.total)} toko aktif sudah SO</span>
            </div>
            {/* batang bertumpuk: via Gform | via data EDP | belum */}
            <div className="mt-3 flex h-3.5 w-full gap-[2px] overflow-hidden rounded-full bg-black/10 dark:bg-white/10" role="img"
              aria-label={`via Gform ${R.via_gform}, via data EDP ${R.via_edp}, belum ${R.belum}`}>
              <span className={WARNA_GFORM} style={{ width: `${(R.via_gform / R.aktif.total) * 100}%` }} />
              <span className={WARNA_EDP} style={{ width: `${(R.via_edp / R.aktif.total) * 100}%` }} />
            </div>
            <div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12px] text-muted" data-testid="legenda-sumber">
              <span className="flex items-center gap-1.5"><span className={`h-2.5 w-2.5 rounded-sm ${WARNA_GFORM}`} />via Gform <b className="text-body">{rp(R.via_gform)}</b></span>
              <span className="flex items-center gap-1.5" title="Baris tanpa cap waktu yang ditempel Tim Aset dari data EDP (toko sudah SO menurut EDP, AS tidak mengisi Gform)">
                <span className={`h-2.5 w-2.5 rounded-sm ${WARNA_EDP}`} />via data EDP <b className="text-body">{rp(R.via_edp)}</b></span>
              <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-sm bg-black/15 dark:bg-white/15" />belum <b className="text-body">{rp(R.belum)}</b></span>
              <span>F {R.sudah.f}/{R.aktif.f} · T {R.sudah.t}/{R.aktif.t}</span>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 lg:w-[420px]">
            <div className="rounded-xl bg-field/60 px-3 py-2.5">
              <p className="text-[11px] text-dim">AS selesai</p>
              <p className="text-xl font-semibold tabular-nums text-heading">{R.as_lengkap}<span className="text-[13px] font-normal text-dim">/{R.as_total}</span></p>
              <p className="text-[11px] text-muted">{R.as_belum_mulai} belum mulai</p>
            </div>
            <div className="rounded-xl bg-field/60 px-3 py-2.5">
              <p className="text-[11px] text-dim">Belum SO</p>
              <p className="text-xl font-semibold tabular-nums text-heading">{rp(R.belum)}</p>
              <p className="text-[11px] text-muted">toko</p>
            </div>
            <a href="#perlu-dicek" className="rounded-xl bg-field/60 px-3 py-2.5 hover:bg-field">
              <p className="text-[11px] text-dim">Perlu dicek</p>
              <p className="text-xl font-semibold tabular-nums text-heading">{R.luar + R.as_lain + R.setelah_cutoff}</p>
              <p className="text-[11px] text-muted">lihat ↓</p>
            </a>
          </div>
        </section>

        {/* Progres per AM */}
        <section>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            {judul("Progres per AM", "klik AM untuk melihat AS-nya")}
            <span className="ml-auto flex gap-1 text-[12px]" role="group" aria-label="Urutan AM">
              {([["nama", "Urut nama"], ["terendah", "Progres terendah dulu"]] as const).map(([k, l]) => (
                <button key={k} onClick={() => setUrutAm(k)} aria-pressed={urutAm === k}
                  className={`rounded-lg px-3 py-1 font-semibold ${urutAm === k ? "bg-brand-500 text-white" : "border border-line text-body hover:bg-field"}`}>{l}</button>
              ))}
            </span>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
            <table className="w-full min-w-[860px] text-[13px]" data-testid="tabel-am">
              <thead>
                <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                  <th className="px-5 py-2.5">Area Manager</th><th className="px-3 py-2.5 text-right">Toko</th>
                  <th className="px-3 py-2.5 text-right">Sudah SO</th><th className="px-3 py-2.5">Progres</th><th className="px-3 py-2.5 text-right">Belum</th>
                </tr>
              </thead>
              <tbody>
                {perAm.map((a) => {
                  const k = a.am_nik ?? a.am_nama, t = !!buka[k];
                  return (
                    <Fragment key={k}>
                      <tr data-am={a.am_ins} onClick={() => setBuka({ ...buka, [k]: !t })} aria-expanded={t} className="cursor-pointer border-b border-line hover:bg-field/40">
                        <td className="px-5 py-3">
                          <span className="mr-2 inline-block w-3 text-dim">{t ? "▾" : "▸"}</span>
                          <span className="mr-2 rounded bg-brand-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-700">{a.am_ins}</span>
                          <span className="font-semibold text-heading">{a.am_nama}</span>
                          <span className="ml-2 text-[11px] text-dim">{a.as_n} AS</span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums text-body">{a.toko.total}<span className="block text-[10px] text-dim">F {a.toko.f} · T {a.toko.t}</span></td>
                        <td className="px-3 py-3 text-right tabular-nums"><b className="text-heading" data-sudah>{a.sudah.total}</b>
                          <span className="block text-[10px] text-dim">Gform {a.gform} · EDP {a.edp}</span></td>
                        <td className="px-3 py-3"><span className="flex items-center gap-3"><Batang nilai={a.persen} lebar="w-40" /><Persen nilai={a.persen} /></span></td>
                        <td className="px-3 py-3 text-right tabular-nums">{a.belum ? <b className="text-heading">{a.belum}</b> : <span className="text-success-700">✓ 0</span>}</td>
                      </tr>
                      {t && a.per_as.map((s) => (
                        <tr key={s.as_nik ?? s.as_nama} data-as={s.as_ins} className="border-b border-line bg-field/25 align-top">
                          <td className="py-2.5 pl-14 pr-3">
                            <span className="mr-2 font-mono text-[11px] font-semibold text-brand-700">{s.as_ins}</span><span className="text-body">{s.as_nama}</span>
                            {s.belum.length > 0 && (
                              <span className="mt-1.5 flex flex-wrap gap-1" title="Toko belum SO">
                                {s.belum.map((kd) => <span key={kd} title={tokoMap.get(kd)?.nama_toko} className="rounded border border-line bg-panel px-1.5 py-0.5 font-mono text-[10px] text-muted">{kd}</span>)}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-body">{s.toko.total}<span className="block text-[10px] text-dim">F {s.toko.f} · T {s.toko.t}</span></td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-body">{s.sudah.total}<span className="block text-[10px] text-dim">Gform {s.gform} · EDP {s.edp}</span></td>
                          <td className="px-3 py-2.5"><span className="flex items-center gap-3"><Batang nilai={s.persen} lebar="w-40" /><Persen nilai={s.persen} /></span></td>
                          <td className="px-3 py-2.5 text-right tabular-nums">{s.belum.length || <span className="text-success-700">✓ 0</span>}</td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
                <tr className="bg-field/40 font-semibold">
                  <td className="px-5 py-3 text-heading">Total <span className="ml-2 text-[11px] font-normal text-dim">{R.am_total} AM · {R.as_total} AS</span></td>
                  <td className="px-3 py-3 text-right tabular-nums">{R.aktif.total}<span className="block text-[10px] font-normal text-dim">F {R.aktif.f} · T {R.aktif.t}</span></td>
                  <td className="px-3 py-3 text-right tabular-nums">{R.sudah.total}<span className="block text-[10px] font-normal text-dim">Gform {R.via_gform} · EDP {R.via_edp}</span></td>
                  <td className="px-3 py-3"><span className="flex items-center gap-3"><Batang nilai={R.persen} lebar="w-40" /><Persen nilai={R.persen} /></span></td>
                  <td className="px-3 py-3 text-right tabular-nums">{R.belum}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {/* Toko belum SO */}
        <section>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            {judul("Toko belum SO", `${rp(belum.length)} toko`)}
            <select value={amBelum} onChange={(e) => setAmBelum(e.target.value)} aria-label="Filter AM belum SO"
              className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[12px] text-body">
              <option value="">Semua AM</option>
              {h.per_am.map((a) => <option key={a.am_nik ?? a.am_nama} value={a.am_nik ?? a.am_nama}>{a.am_ins} · {a.am_nama} ({a.belum})</option>)}
            </select>
            <KotakCari value={cari} onChange={setCari} placeholder="Cari toko / AS…" ariaLabel="Cari toko belum SO" className="ml-auto w-60"
              inputClassName="rounded-xl border border-line bg-field py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
          </div>
          <div className="max-h-[420px] overflow-y-auto rounded-2xl border border-line bg-panel">
            <table className="w-full text-[13px]" data-testid="tabel-belum">
              <thead className="sticky top-0 bg-panel">
                <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                  <th className="px-5 py-2">Toko</th><th className="px-3 py-2">AS</th><th className="px-3 py-2">AM</th>
                </tr>
              </thead>
              <tbody>
                {!belum.length ? <tr><td colSpan={3} className="px-5 py-6 text-center text-dim">{R.belum ? "Tidak ada yang cocok." : "Semua toko aktif sudah SO. 🎉"}</td></tr>
                  : belum.map((t) => (
                    <tr key={t.kdtk} data-belum={t.kdtk} className="border-b border-line">
                      <td className="px-5 py-2"><span className="font-mono font-bold text-heading">{t.kdtk}</span> <span className="text-muted">{t.nama_toko}</span></td>
                      <td className="px-3 py-2 text-body"><span className="mr-1.5 font-mono text-[11px] text-brand-700">{t.as_ins}</span>{t.as_nama}</td>
                      <td className="px-3 py-2 text-body"><span className="mr-1.5 font-mono text-[11px] text-brand-700">{t.am_ins}</span>{t.am_nama}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Kondisi dari jawaban */}
        <section>
          <div className="mb-2">{judul("Kondisi dari jawaban Gform", `jawaban terbaru dari ${rp(R.via_gform)} toko yang mengisi Gform · klik salah satu untuk melihat tokonya`)}</div>
          <div className="grid gap-3 lg:grid-cols-2">
            {KONDISI.map(({ k, judul: j, tanya }) => {
              const list = h.kondisi[k], maks = Math.max(1, ...list.map((x) => x.n)), total = list.reduce((n, x) => n + x.n, 0);
              return (
                <div key={k} className="rounded-2xl border border-line bg-panel px-4 py-3" data-testid={`kondisi-${k}`}>
                  <p className="text-[13px] font-semibold text-heading">{j}</p>
                  <p className="mb-2 text-[11px] text-dim">{tanya}</p>
                  {!list.length ? <p className="py-2 text-[12px] text-dim">Belum ada jawaban.</p> : list.map((x) => {
                    const aktif = kondisi?.k === k && kondisi.nilai === x.nilai;
                    return (
                      <button key={x.nilai} onClick={() => setKondisi(aktif ? null : { k, nilai: x.nilai })} aria-pressed={aktif}
                        className={`mb-1 block w-full rounded-lg px-2 py-1.5 text-left hover:bg-field/60 ${aktif ? "bg-brand-50 ring-1 ring-brand-500/40" : ""}`}>
                        <span className="flex items-baseline gap-2 text-[12px]">
                          <span className="min-w-0 flex-1 text-body">{x.nilai}</span>
                          <b className="tabular-nums text-heading">{x.n}</b>
                          <span className="w-12 text-right tabular-nums text-dim">{pct(total ? Math.round((x.n / total) * 1000) / 10 : 0)}</span>
                        </span>
                        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                          <span className={`block h-full rounded-full ${WARNA_GFORM}`} style={{ width: `${(x.n / maks) * 100}%` }} />
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
          {kondisi && (
            <div className="mt-3 overflow-hidden rounded-2xl border border-brand-500/40 bg-panel" data-testid="kondisi-detail">
              <div className="flex items-center gap-3 border-b border-line px-5 py-3">
                <p className="text-[13px] text-heading"><span className="text-dim">{KONDISI.find((x) => x.k === kondisi.k)?.judul}:</span> <b>{kondisi.nilai}</b>
                  <span className="ml-2 text-dim">{tokoKondisi.length} toko</span></p>
                <button onClick={() => setKondisi(null)} className="ml-auto text-[12px] text-muted hover:text-body" aria-label="Tutup daftar toko">Tutup ×</button>
              </div>
              <div className="max-h-[380px] overflow-y-auto">
                <table className="w-full text-[13px]">
                  <thead className="sticky top-0 bg-panel">
                    <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                      <th className="px-5 py-2">Toko</th><th className="px-3 py-2">AS</th><th className="px-3 py-2">AM</th><th className="px-3 py-2">Tgl SO</th><th className="px-3 py-2">Bukti</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tokoKondisi.map((t) => (
                      <tr key={t.kdtk} data-kondisi-toko={t.kdtk} className="border-b border-line">
                        <td className="px-5 py-2"><span className="font-mono font-bold text-heading">{t.kdtk}</span> <span className="text-muted">{t.nama_toko}</span></td>
                        <td className="px-3 py-2 text-body"><span className="mr-1.5 font-mono text-[11px] text-brand-700">{t.as_ins}</span>{t.as_nama}</td>
                        <td className="px-3 py-2 text-body"><span className="mr-1.5 font-mono text-[11px] text-brand-700">{t.am_ins}</span>{t.am_nama}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted">{t.terakhir?.tanggal_so ? tglPendekWib(`${t.terakhir.tanggal_so}T00:00:00+07:00`) : "—"}</td>
                        <td className="px-3 py-2">{t.terakhir?.bukti_url ? <a href={t.terakhir.bukti_url.split(/,\s*/)[0]} target="_blank" rel="noopener noreferrer" className="whitespace-nowrap font-semibold text-brand-700 hover:underline">Foto ↗</a> : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>

        {/* Perlu dicek */}
        <section id="perlu-dicek" className="scroll-mt-4">
          <div className="mb-2">{judul("Perlu dicek")}</div>
          <div className="overflow-hidden rounded-2xl border border-line bg-panel" data-testid="perlu-dicek">
            <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3">
              {([["luar", "Di luar pembagian area"], ["as_lain", "Diisi AS lain"], ["cutoff", "Setelah cut off"], ["dobel", "Dijawab lebih dari sekali"]] as const).map(([k, l]) => (
                <button key={k} onClick={() => setCek(k)} aria-pressed={cek === k}
                  className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold ${cek === k ? "bg-brand-500 text-white" : "border border-line text-body hover:bg-field"}`}>{l} · {cekN[k]}</button>
              ))}
              {R.tidak_sah > 0 && <span className="self-center text-[11px] text-dim">{R.tidak_sah} baris bertanda &quot;nok&quot; / tanpa tanda tidak dihitung</span>}
            </div>
            <table className="w-full text-[13px]">
              <tbody>
                {cek === "luar" && (h.luar.length ? h.luar.map((l) => (
                  <tr key={l.jawaban.id} data-luar={l.jawaban.kdtk ?? l.jawaban.toko_teks} className="border-b border-line">
                    <td className="px-5 py-2"><span className="font-mono font-bold text-heading">{l.jawaban.kdtk ?? "?"}</span> <span className="text-muted">{l.jawaban.toko_teks}</span></td>
                    <td className="px-3 py-2 text-body">{ALASAN[l.alasan]}{l.keterangan && l.alasan !== "kode_tak_terbaca" && <span className="text-dim"> · {l.keterangan}</span>}</td>
                    <td className="px-3 py-2 text-muted">{l.jawaban.sumber === "edp" ? "Data EDP" : l.jawaban.nik_nama}</td>
                    <td className="px-3 py-2 text-dim">{l.jawaban.cap_waktu ? `${tglPendekWib(l.jawaban.cap_waktu)} · ` : ""}baris {l.jawaban.baris}</td>
                  </tr>)) : <tr><td className="px-5 py-5 text-center text-dim">Tidak ada.</td></tr>)}
                {cek !== "luar" && (() => {
                  const rows = h.toko.filter((t) => (cek === "as_lain" ? t.as_lain : cek === "cutoff" ? t.setelah_cutoff : t.jawaban_n > 1));
                  return rows.length ? rows.map((t) => (
                    <tr key={t.kdtk} data-cek={t.kdtk} className="border-b border-line">
                      <td className="px-5 py-2"><span className="font-mono font-bold text-heading">{t.kdtk}</span> <span className="text-muted">{t.nama_toko}</span></td>
                      <td className="px-3 py-2 text-body">AS area: <span className="font-mono text-[11px] text-brand-700">{t.as_ins}</span> {t.as_nama}</td>
                      <td className="px-3 py-2 text-muted">Pengisi: {t.terakhir?.nik_nama}{t.jawaban_n > 1 && <span className="text-dim"> · {t.jawaban_n} jawaban</span>}</td>
                      <td className="px-3 py-2 text-dim">{tglPendekWib(t.terakhir?.cap_waktu)}</td>
                    </tr>)) : <tr><td className="px-5 py-5 text-center text-dim">{cek === "cutoff" && !cutoff ? "Isi tanggal cut off dulu." : "Tidak ada."}</td></tr>;
                })()}
              </tbody>
            </table>
          </div>
        </section>
      </>)}
    </div>
  );
}
