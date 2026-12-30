"use client";

// SO Aktiva AS — tab Analisa (tahap 14d): pembagian area × jawaban Gform satu periode. Meniru & memperbaiki analisa
// manual Tim Aset (sheet "Resum Per AM" + "List Toko"): progres per AM → AS, toko belum SO, kondisi barcode / label,
// jawaban yang perlu dicek, cut off per periode (ditentukan user).

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import KotakCari from "@/components/KotakCari";
import { cocokCari } from "@/lib/cariTeks";
import { todayWib, tglPendekWib } from "@/lib/dates";
import { sisaHari, type AlasanLuar, type HasilAnalisa, type KelompokKondisi } from "@/lib/soAsAnalisa";
import { namaPeriode } from "./PembagianArea";

interface Data {
  periode_list: { periode: string; ada_area: boolean; jawaban: number; aktif: number | null; cutoff: string | null }[];
  periode: string | null; ada_area: boolean; cutoff: string | null; cutoff_oleh?: string | null; hasil: HasilAnalisa | null;
}
const ALASAN: Record<AlasanLuar, string> = {
  kode_tak_terbaca: "Kode toko tidak terbaca", toko_tutup: "Toko tutup", take_over: "Toko take over", tidak_ada: "Tidak ada di pembagian area",
};
const rp = (n: number) => n.toLocaleString("id-ID");
const pct = (n: number) => `${n.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;

function Meter({ nilai, kecil }: { nilai: number; kecil?: boolean }) {
  return (
    <span className={`relative inline-block overflow-hidden rounded-full bg-field ${kecil ? "h-1.5 w-20" : "h-2 w-full"}`} aria-hidden="true">
      <span className="absolute inset-y-0 left-0 rounded-full bg-brand-500" style={{ width: `${Math.min(100, nilai)}%` }} />
    </span>
  );
}

export default function Analisa({ keTab }: { keTab: (t: "area" | "jawaban") => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [periode, setPeriode] = useState("");
  const [buka, setBuka] = useState<Record<string, boolean>>({});
  const [amBelum, setAmBelum] = useState("");
  const [cari, setCari] = useState("");
  const [kondisi, setKondisi] = useState<string | null>(null);
  const [cek, setCek] = useState<"luar" | "as_lain" | "cutoff" | "dobel">("luar");
  const [cutoff, setCutoff] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async (p = periode) => {
    const res = await fetch(`/api/so-as/analisa${p ? `?periode=${p}` : ""}`, { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat analisa."); return; }
    setError(""); setData(j); setCutoff(j.cutoff ?? "");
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
  const hariIni = todayWib();
  const sisa = cutoff ? sisaHari(cutoff, hariIni) : null;
  const belum = useMemo(() => (h?.toko ?? []).filter((t) => !t.sudah && (!amBelum || (t.am_nik ?? t.am_nama) === amBelum) &&
    cocokCari(cari, [t.kdtk, t.nama_toko, t.as_ins, t.as_nama, t.as_nik, t.am_ins, t.am_nama])), [h, amBelum, cari]);

  if (error && !data) return <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>;
  if (!data) return <p className="py-10 text-center text-[13px] text-dim">Memuat…</p>;
  if (!data.periode) return (
    <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">
      Belum ada data. Unggah <button onClick={() => keTab("area")} className="font-semibold text-brand-700 hover:underline">pembagian area</button> dan
      {" "}<button onClick={() => keTab("jawaban")} className="font-semibold text-brand-700 hover:underline">tarik jawaban Gform</button> dulu.</p>
  );

  const kartuKondisi = (judul: string, kunci: string, list: KelompokKondisi[]) => {
    const total = list.reduce((n, k) => n + k.n, 0);
    return (
      <div className="rounded-2xl border border-line bg-panel" data-testid={`kondisi-${kunci}`}>
        <p className="border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-dim">{judul}</p>
        {!list.length ? <p className="px-4 py-4 text-[12px] text-dim">Belum ada jawaban.</p> : list.map((k) => {
          const id = `${kunci}:${k.nilai}`, terbuka = kondisi === id;
          return (
            <div key={k.nilai} className="border-b border-line last:border-0">
              <button onClick={() => setKondisi(terbuka ? null : id)} aria-expanded={terbuka}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-[12px] hover:bg-field/40">
                <span className="min-w-0 flex-1 text-body">{k.nilai}</span>
                <span className="font-mono tabular-nums text-heading">{k.n}</span>
                <span className="w-12 text-right tabular-nums text-dim">{pct(total ? Math.round((k.n / total) * 1000) / 10 : 0)}</span>
              </button>
              {terbuka && <p className="px-4 pb-2.5 font-mono text-[11px] leading-5 text-muted">{k.toko.join(" · ")}</p>}
            </div>
          );
        })}
      </div>
    );
  };

  const cekList = h ? {
    luar: h.luar.length, as_lain: h.toko.filter((t) => t.as_lain).length,
    cutoff: h.toko.filter((t) => t.setelah_cutoff).length, dobel: h.toko.filter((t) => t.jawaban_n > 1).length,
  } : { luar: 0, as_lain: 0, cutoff: 0, dobel: 0 };

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="flex items-center gap-2 text-[12px] text-muted">Periode
          <select value={data.periode} onChange={(e) => setPeriode(e.target.value)} aria-label="Periode analisa"
            className="rounded-lg border border-line-strong bg-field px-2 py-1.5 text-[13px] text-body">
            {data.periode_list.map((p) => <option key={p.periode} value={p.periode}>{namaPeriode(p.periode)}{p.ada_area ? "" : " · pembagian area belum ada"}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-[12px] text-muted">Cut off
          <input type="date" value={cutoff} onChange={(e) => simpanCutoff(e.target.value)} aria-label="Tanggal cut off"
            className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[13px] text-body" />
          {cutoff && <button onClick={() => simpanCutoff("")} className="text-[11px] text-dim hover:text-body" aria-label="Hapus cut off">hapus</button>}
        </label>
        {sisa !== null && (
          <span data-testid="cutoff-sisa" className={`text-[12px] font-semibold ${sisa < 0 ? "text-danger-700" : sisa <= 3 ? "text-warning-700" : "text-body"}`}>
            {sisa > 0 ? `Sisa ${sisa} hari` : sisa === 0 ? "Hari ini cut off" : `Lewat cut off ${-sisa} hari`}
          </span>
        )}
        {!cutoff && <span className="text-[11px] text-dim">Isi tanggal cut off untuk menghitung sisa hari & menandai jawaban terlambat.</span>}
      </div>

      {!data.ada_area || !h || !R ? (
        <p className="rounded-2xl border border-dashed border-warning/40 bg-warning-50 px-6 py-8 text-center text-[13px] text-warning-700">
          Pembagian area {namaPeriode(data.periode)} belum diunggah — progres per AM / AS belum bisa dihitung.{" "}
          <button onClick={() => keTab("area")} className="font-semibold underline">Unggah pembagian area</button></p>
      ) : (<>
        {/* Kartu ringkasan */}
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4" data-testid="analisa-ringkasan">
          <div className="rounded-2xl border border-line bg-panel px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-dim">Progres SO AS</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-heading">{pct(R.persen)}</p>
            <Meter nilai={R.persen} />
            <p className="mt-1.5 text-[12px] text-muted"><b className="text-body">{rp(R.sudah.total)}</b> dari {rp(R.aktif.total)} toko aktif · F {R.sudah.f}/{R.aktif.f} · T {R.sudah.t}/{R.aktif.t}</p>
          </div>
          <div className="rounded-2xl border border-line bg-panel px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-dim">Belum SO</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-heading">{rp(R.belum)}</p>
            <p className="mt-1.5 text-[12px] text-muted">toko aktif tanpa jawaban Gform periode ini</p>
          </div>
          <div className="rounded-2xl border border-line bg-panel px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-dim">AS</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-heading">{R.as_lengkap}<span className="text-[14px] font-normal text-dim"> / {R.as_total} selesai</span></p>
            <p className="mt-1.5 text-[12px] text-muted"><b className="text-body">{R.as_belum_mulai}</b> AS belum SO sama sekali · {R.am_total} AM</p>
          </div>
          <div className="rounded-2xl border border-line bg-panel px-4 py-3">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-dim">Perlu dicek</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-heading">{R.luar + R.as_lain + R.setelah_cutoff}</p>
            <p className="mt-1.5 text-[12px] text-muted">{R.luar} di luar area · {R.as_lain} diisi AS lain · {R.setelah_cutoff} setelah cut off · {R.toko_dobel} toko dijawab &gt; 1×</p>
          </div>
        </div>

        {/* Per AM → AS */}
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          <p className="border-b border-line px-5 py-3 text-[13px] font-semibold text-heading">Progres per AM <span className="font-normal text-dim">— klik AM untuk melihat AS-nya</span></p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-[12px]" data-testid="tabel-am">
              <thead>
                <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                  <th className="px-5 py-2">AM / AS</th><th className="px-3 py-2 text-right">AS</th>
                  <th className="px-3 py-2 text-right">Toko F · T</th><th className="px-3 py-2 text-right">Toko</th>
                  <th className="px-3 py-2 text-right">Sudah F · T</th><th className="px-3 py-2 text-right">Sudah</th>
                  <th className="px-3 py-2">Progres</th><th className="px-3 py-2 text-right">Belum</th>
                </tr>
              </thead>
              <tbody>
                {h.per_am.map((a) => {
                  const k = a.am_nik ?? a.am_nama, t = !!buka[k];
                  return (
                    <Fragment key={k}>
                      <tr data-am={a.am_ins} onClick={() => setBuka({ ...buka, [k]: !t })} aria-expanded={t} className="cursor-pointer border-b border-line hover:bg-field/40">
                        <td className="px-5 py-2 font-semibold text-heading"><span className="mr-1.5 inline-block w-3 text-dim">{t ? "▾" : "▸"}</span>
                          <span className="mr-1.5 font-mono text-[11px] text-brand-700">{a.am_ins}</span>{a.am_nama}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{a.as_n}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-muted">{a.toko.f} · {a.toko.t}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{a.toko.total}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-muted">{a.sudah.f} · {a.sudah.t}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-heading">{a.sudah.total}</td>
                        <td className="px-3 py-2"><span className="flex items-center gap-2"><Meter nilai={a.persen} kecil /><span className="tabular-nums text-body">{pct(a.persen)}</span></span></td>
                        <td className="px-3 py-2 text-right tabular-nums">{a.belum}</td>
                      </tr>
                      {t && a.per_as.map((s) => (
                        <tr key={s.as_nik ?? s.as_nama} data-as={s.as_ins} className="border-b border-line bg-field/20 align-top">
                          <td className="py-1.5 pl-12 pr-3 text-body"><span className="mr-1.5 font-mono text-[11px] text-brand-700">{s.as_ins}</span>{s.as_nama}
                            {s.belum.length > 0 && <span className="mt-0.5 block font-mono text-[10px] leading-4 text-dim" title="Toko belum SO">{s.belum.join(" · ")}</span>}</td>
                          <td className="px-3 py-1.5" /><td className="px-3 py-1.5 text-right tabular-nums text-muted">{s.toko.f} · {s.toko.t}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{s.toko.total}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums text-muted">{s.sudah.f} · {s.sudah.t}</td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{s.sudah.total}</td>
                          <td className="px-3 py-1.5"><span className="flex items-center gap-2"><Meter nilai={s.persen} kecil /><span className="tabular-nums text-body">{pct(s.persen)}</span></span></td>
                          <td className="px-3 py-1.5 text-right tabular-nums">{s.belum.length}</td>
                        </tr>
                      ))}
                    </Fragment>
                  );
                })}
                <tr className="bg-field/30 font-semibold">
                  <td className="px-5 py-2 text-heading">Total</td><td className="px-3 py-2 text-right tabular-nums">{R.as_total}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">{R.aktif.f} · {R.aktif.t}</td><td className="px-3 py-2 text-right tabular-nums">{R.aktif.total}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">{R.sudah.f} · {R.sudah.t}</td><td className="px-3 py-2 text-right tabular-nums">{R.sudah.total}</td>
                  <td className="px-3 py-2"><span className="flex items-center gap-2"><Meter nilai={R.persen} kecil /><span className="tabular-nums">{pct(R.persen)}</span></span></td>
                  <td className="px-3 py-2 text-right tabular-nums">{R.belum}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Toko belum SO */}
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
            <p className="text-[13px] font-semibold text-heading">Toko belum SO <span className="font-mono font-normal text-dim">{belum.length}</span></p>
            <select value={amBelum} onChange={(e) => setAmBelum(e.target.value)} aria-label="Filter AM belum SO"
              className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[12px] text-body">
              <option value="">Semua AM</option>
              {h.per_am.map((a) => <option key={a.am_nik ?? a.am_nama} value={a.am_nik ?? a.am_nama}>{a.am_ins} · {a.am_nama} ({a.belum})</option>)}
            </select>
            <KotakCari value={cari} onChange={setCari} placeholder="Cari toko / AS…" ariaLabel="Cari toko belum SO" className="ml-auto w-60"
              inputClassName="rounded-xl border border-line bg-field py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
          </div>
          <div className="max-h-[420px] overflow-y-auto">
            <table className="w-full text-[12px]" data-testid="tabel-belum">
              <thead className="sticky top-0 bg-panel">
                <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                  <th className="px-5 py-2">Toko</th><th className="px-3 py-2">AS</th><th className="px-3 py-2">AM</th>
                </tr>
              </thead>
              <tbody>
                {!belum.length ? <tr><td colSpan={3} className="px-5 py-6 text-center text-[13px] text-dim">{R.belum ? "Tidak ada yang cocok." : "Semua toko aktif sudah SO. 🎉"}</td></tr>
                  : belum.map((t) => (
                    <tr key={t.kdtk} data-belum={t.kdtk} className="border-b border-line">
                      <td className="px-5 py-1.5"><span className="font-mono font-bold text-heading">{t.kdtk}</span> <span className="text-muted">{t.nama_toko}</span></td>
                      <td className="px-3 py-1.5 text-body"><span className="mr-1 font-mono text-[11px] text-brand-700">{t.as_ins}</span>{t.as_nama}</td>
                      <td className="px-3 py-1.5 text-body"><span className="mr-1 font-mono text-[11px] text-brand-700">{t.am_ins}</span>{t.am_nama}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Kondisi dari jawaban */}
        <div>
          <p className="mb-2 text-[13px] font-semibold text-heading">Kondisi dari jawaban <span className="font-normal text-dim">— jawaban terbaru tiap toko yang sudah SO; klik untuk melihat tokonya</span></p>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
            {kartuKondisi("Barcode dari GA", "barcode", h.kondisi.barcode)}
            {kartuKondisi("Label terpasang", "label", h.kondisi.label)}
            {kartuKondisi("Kendala scan", "kendala", h.kondisi.kendala)}
            {kartuKondisi("Proses SO", "alat", h.kondisi.alat)}
          </div>
        </div>

        {/* Perlu dicek */}
        <div className="overflow-hidden rounded-2xl border border-line bg-panel" data-testid="perlu-dicek">
          <div className="flex flex-wrap gap-2 border-b border-line px-5 py-3">
            {([["luar", "Di luar pembagian area"], ["as_lain", "Diisi AS lain"], ["cutoff", "Setelah cut off"], ["dobel", "Dijawab lebih dari sekali"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setCek(k)} aria-pressed={cek === k}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold ${cek === k ? "bg-brand-500 text-white" : "border border-line text-body hover:bg-field"}`}>{l} · {cekList[k]}</button>
            ))}
          </div>
          <table className="w-full text-[12px]">
            <tbody>
              {cek === "luar" && (h.luar.length ? h.luar.map((l) => (
                <tr key={l.jawaban.id} data-luar={l.jawaban.kdtk ?? l.jawaban.toko_teks} className="border-b border-line">
                  <td className="px-5 py-1.5"><span className="font-mono font-bold text-heading">{l.jawaban.kdtk ?? "?"}</span> <span className="text-muted">{l.jawaban.toko_teks}</span></td>
                  <td className="px-3 py-1.5 text-body">{ALASAN[l.alasan]}{l.keterangan && l.alasan !== "kode_tak_terbaca" && <span className="text-dim"> · {l.keterangan}</span>}</td>
                  <td className="px-3 py-1.5 text-muted">{l.jawaban.nik_nama}</td>
                  <td className="px-3 py-1.5 text-dim">{tglPendekWib(l.jawaban.cap_waktu)} · baris {l.jawaban.baris}</td>
                </tr>)) : <tr><td className="px-5 py-5 text-center text-dim">Tidak ada.</td></tr>)}
              {cek !== "luar" && (() => {
                const rows = h.toko.filter((t) => (cek === "as_lain" ? t.as_lain : cek === "cutoff" ? t.setelah_cutoff : t.jawaban_n > 1));
                return rows.length ? rows.map((t) => (
                  <tr key={t.kdtk} data-cek={t.kdtk} className="border-b border-line">
                    <td className="px-5 py-1.5"><span className="font-mono font-bold text-heading">{t.kdtk}</span> <span className="text-muted">{t.nama_toko}</span></td>
                    <td className="px-3 py-1.5 text-body">AS area: <span className="font-mono text-[11px] text-brand-700">{t.as_ins}</span> {t.as_nama}</td>
                    <td className="px-3 py-1.5 text-muted">Pengisi: {t.terakhir?.nik_nama}{t.jawaban_n > 1 && <span className="text-dim"> · {t.jawaban_n} jawaban</span>}</td>
                    <td className="px-3 py-1.5 text-dim">{tglPendekWib(t.terakhir?.cap_waktu)}</td>
                  </tr>)) : <tr><td className="px-5 py-5 text-center text-dim">{cek === "cutoff" && !cutoff ? "Isi tanggal cut off dulu." : "Tidak ada."}</td></tr>;
              })()}
            </tbody>
          </table>
        </div>
      </>)}
    </div>
  );
}
