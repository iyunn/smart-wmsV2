"use client";

// Monitoring SO Toko — Kondisi Aset (tahap 14c3): rekap qty rusak / hilang / lebih / stiker rusak hasil SO AS
// (laporan Oracle MONITORING_OAT, kolom input AS) per AM → AS, per jenis aset, dan per toko (+ rincian aset per toko).
// Satuan: unit (qty) dan kode aset (Kode AT yang qty-nya > 0) — keputusan user 30 Des. Pilihan ukuran di kartu atas
// menentukan urutan semua tabel. Angka tidak memakai warna (bukan status) — ukuran aktif ditandai garis & tebal.

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import KotakCari from "@/components/KotakCari";
import { cocokCari } from "@/lib/cariTeks";
import { tglPendekWib } from "@/lib/dates";
import { bermasalah, nilai, nilaiKode, UKURAN, type BarisAmK, type Kondisi, type RekapKondisi, type TokoRekap, type Ukuran } from "@/lib/soKondisi";
import { namaPeriode } from "@/components/so-as/PembagianArea";

interface Jenis extends Kondisi { deskripsi: string; toko: number; toko_masalah: number }
interface Data {
  periode_list: string[]; periode: string | null; file?: { jenis: string; nama_file: string; diunggah_at: string }[];
  ada_area?: boolean; rekap?: RekapKondisi; jenis?: Jenis[]; error?: string;
}
interface Aset { kode_at: string; deskripsi: string; total_unit: number; tanggal_oat: string | null; qty_rusak: number; qty_hilang: number; qty_lebih: number; stiker_rusak: number }
interface TokoJenis { kdtk: string; nama_toko: string; aset: number; unit: number; rusak: number; hilang: number; lebih: number; stiker: number }

const LABEL: Record<Ukuran, string> = { rusak: "Rusak", hilang: "Hilang", lebih: "Lebih", stiker: "Stiker rusak" };
const rp = (n: number) => n.toLocaleString("id-ID");
const BATAS = 100;

/** Sel angka: unit tebal + kode aset kecil (stiker: kode aset saja). Nol → "—". */
function Sel({ k, u, aktif }: { k: Kondisi; u: Ukuran; aktif: boolean }) {
  const v = nilai(k, u), kd = nilaiKode(k, u);
  return (
    <td className={`px-3 py-2 text-right tabular-nums ${aktif ? "bg-brand-50/40 dark:bg-white/[0.03]" : ""}`} data-ukuran={u}>
      {!v ? <span className="text-dim">—</span> : u === "stiker"
        ? <><b className={aktif ? "text-heading" : "font-medium text-body"}>{rp(kd)}</b><span className="block text-[10px] text-dim">kode aset</span></>
        : <><b className={aktif ? "text-heading" : "font-medium text-body"}>{rp(v)}</b><span className="block text-[10px] text-dim">{rp(kd)} kode</span></>}
    </td>
  );
}
const Kepala = ({ ukuran }: { ukuran: Ukuran }) => <>{UKURAN.map((u) => <th key={u} className={`px-3 py-2 text-right ${u === ukuran ? "text-heading" : ""}`}>{LABEL[u]}{u === ukuran ? " ↓" : ""}</th>)}</>;
const Nol = ({ n }: { n: number }) => (n ? <>{rp(n)}</> : <span className="text-dim">—</span>);

function RincianAset({ periode, kdtk }: { periode: string; kdtk: string }) {
  const [aset, setAset] = useState<Aset[] | null>(null);
  const [semua, setSemua] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => {
    let batal = false;
    fetch(`/api/so-toko/kondisi?periode=${periode}&kdtk=${kdtk}`, { cache: "no-store" }).then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => { if (!batal) { if (ok) setAset(j.aset); else setErr(j.error ?? "Gagal memuat rincian."); } }).catch(() => !batal && setErr("Gagal memuat rincian."));
    return () => { batal = true; };
  }, [periode, kdtk]);
  if (err) return <p className="px-5 py-3 text-[12px] text-danger-700">{err}</p>;
  if (!aset) return <p className="px-5 py-3 text-[12px] text-dim">Memuat rincian aset…</p>;
  const masalah = aset.filter((a) => a.qty_rusak || a.qty_hilang || a.qty_lebih || a.stiker_rusak);
  const tampil = semua ? aset : masalah;
  return (
    <div className="border-t border-line bg-field/30 px-5 py-3" data-testid="rincian-aset">
      <div className="mb-2 flex flex-wrap items-center gap-3 text-[12px]">
        <span className="text-muted"><b className="text-heading">{rp(masalah.length)}</b> dari {rp(aset.length)} kode aset bermasalah</span>
        <label className="ml-auto flex items-center gap-1.5 text-muted"><input type="checkbox" checked={semua} onChange={(e) => setSemua(e.target.checked)} /> Tampilkan semua aset</label>
      </div>
      <div className="max-h-[360px] overflow-y-auto rounded-xl border border-line bg-panel">
        <table className="w-full text-[12px]">
          <thead className="sticky top-0 bg-panel"><tr className="border-b border-line text-left text-[10px] font-semibold uppercase tracking-wider text-dim">
            <th className="px-3 py-2">Kode AT</th><th className="px-3 py-2">Deskripsi</th><th className="px-3 py-2 text-right">Total unit</th><th className="px-3 py-2">Tgl OAT</th>
            <th className="px-3 py-2 text-right">Rusak</th><th className="px-3 py-2 text-right">Hilang</th><th className="px-3 py-2 text-right">Lebih</th><th className="px-3 py-2 text-center">Stiker rusak</th>
          </tr></thead>
          <tbody>
            {!tampil.length ? <tr><td colSpan={8} className="px-3 py-4 text-center text-dim">Tidak ada aset bermasalah.</td></tr> : tampil.map((a) => (
              <tr key={a.kode_at + a.deskripsi} data-aset={a.kode_at} className="border-b border-line last:border-0">
                <td className="px-3 py-1.5 font-mono text-heading">{a.kode_at}</td><td className="px-3 py-1.5 text-body">{a.deskripsi}</td>
                <td className="px-3 py-1.5 text-right tabular-nums text-body">{rp(a.total_unit)}</td>
                <td className="whitespace-nowrap px-3 py-1.5 text-muted">{a.tanggal_oat ? tglPendekWib(`${a.tanggal_oat}T00:00:00+07:00`) : "belum"}</td>
                <td className="px-3 py-1.5 text-right tabular-nums"><Nol n={a.qty_rusak} /></td><td className="px-3 py-1.5 text-right tabular-nums"><Nol n={a.qty_hilang} /></td>
                <td className="px-3 py-1.5 text-right tabular-nums"><Nol n={a.qty_lebih} /></td><td className="px-3 py-1.5 text-center">{a.stiker_rusak ? "✓" : <span className="text-dim">—</span>}</td>
              </tr>))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function TokoDariJenis({ periode, deskripsi, bukaToko }: { periode: string; deskripsi: string; bukaToko: (k: string) => void }) {
  const [toko, setToko] = useState<TokoJenis[] | null>(null);
  useEffect(() => {
    let batal = false;
    fetch(`/api/so-toko/kondisi?periode=${periode}&deskripsi=${encodeURIComponent(deskripsi)}`, { cache: "no-store" }).then((r) => r.json()).then((j) => !batal && setToko(j.toko ?? []));
    return () => { batal = true; };
  }, [periode, deskripsi]);
  if (!toko) return <p className="px-5 py-3 text-[12px] text-dim">Memuat toko…</p>;
  const masalah = toko.filter((t) => t.rusak || t.hilang || t.lebih || t.stiker);
  return (
    <div className="border-t border-line bg-field/30 px-5 py-3" data-testid="toko-jenis">
      <p className="mb-2 text-[12px] text-muted"><b className="text-heading">{masalah.length}</b> dari {toko.length} toko yang memiliki aset ini bermasalah · klik toko untuk rincian asetnya</p>
      <div className="flex max-h-[260px] flex-wrap gap-1.5 overflow-y-auto">
        {masalah.map((t) => (
          <button key={t.kdtk} onClick={() => bukaToko(t.kdtk)} data-toko-jenis={t.kdtk} title={t.nama_toko}
            className="rounded-lg border border-line bg-panel px-2 py-1 text-left text-[11px] hover:border-brand-500/50">
            <span className="font-mono font-bold text-heading">{t.kdtk}</span>
            <span className="ml-1.5 text-muted">{[t.rusak && `R ${rp(t.rusak)}`, t.hilang && `H ${rp(t.hilang)}`, t.lebih && `L ${rp(t.lebih)}`, t.stiker && `S ${rp(t.stiker)}`].filter(Boolean).join(" · ")}</span>
          </button>))}
      </div>
    </div>
  );
}

export default function KondisiAset() {
  const [data, setData] = useState<Data | null>(null);
  const [periode, setPeriode] = useState("");
  const [ukuran, setUkuran] = useState<Ukuran>("rusak");
  const [tab, setTab] = useState<"am" | "jenis" | "toko">("am");
  const [bukaAm, setBukaAm] = useState<Record<string, boolean>>({});
  const [urutAm, setUrutAm] = useState<"nama" | "ukuran">("nama");
  const [cariJenis, setCariJenis] = useState("");
  const [bukaJenis, setBukaJenis] = useState<string | null>(null);
  const [semuaJenis, setSemuaJenis] = useState(false);
  const [cariToko, setCariToko] = useState("");
  const [filterAm, setFilterAm] = useState("");
  const [filterAs, setFilterAs] = useState("");
  const [hanyaMasalah, setHanyaMasalah] = useState(true);
  const [semuaToko, setSemuaToko] = useState(false);
  const [bukaToko, setBukaToko] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async (p = periode) => {
    const res = await fetch(`/api/so-toko/kondisi?sumber=AS${p ? `&periode=${p}` : ""}`, { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat kondisi aset."); return; }
    setError(""); setData(j); setBukaJenis(null); setBukaToko(null);
    if (j.periode && j.periode !== p) setPeriode(j.periode);
  }, [periode]);
  useEffect(() => { load(); }, [load]);

  const R = data?.rekap;
  const perAm = useMemo(() => [...(R?.per_am ?? [])].sort((a, b) => Number(a.luar) - Number(b.luar) ||
    (urutAm === "ukuran" ? nilai(b, ukuran) - nilai(a, ukuran) || nilaiKode(b, ukuran) - nilaiKode(a, ukuran) : 0) || a.am_nama.localeCompare(b.am_nama)), [R, urutAm, ukuran]);
  const jenis = useMemo(() => (data?.jenis ?? []).filter((j) => cocokCari(cariJenis, [j.deskripsi]))
    .sort((a, b) => nilai(b, ukuran) - nilai(a, ukuran) || nilaiKode(b, ukuran) - nilaiKode(a, ukuran) || a.deskripsi.localeCompare(b.deskripsi)), [data, cariJenis, ukuran]);
  const toko = useMemo(() => (R?.toko ?? []).filter((t) => (!hanyaMasalah || bermasalah(t)) &&
    (!filterAm || (filterAm === "—" ? t.luar : t.am_ins === filterAm)) && (!filterAs || t.as_ins === filterAs) &&
    cocokCari(cariToko, [t.kdtk, t.nama_toko, t.as_ins, t.as_nama, t.am_ins, t.am_nama]))
    .sort((a, b) => nilai(b, ukuran) - nilai(a, ukuran) || nilaiKode(b, ukuran) - nilaiKode(a, ukuran) || a.kdtk.localeCompare(b.kdtk)), [R, hanyaMasalah, filterAm, filterAs, cariToko, ukuran]);

  const keToko = (kdtk: string) => { setTab("toko"); setFilterAm(""); setFilterAs(""); setHanyaMasalah(false); setCariToko(kdtk); setBukaToko(kdtk); };

  if (error && !data) return <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>;
  if (!data) return <p className="py-10 text-center text-[13px] text-dim">Memuat…</p>;
  if (!data.periode || !R) return (
    <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">
      Belum ada data SO AS. <a href="/so-toko/data-so-as" className="font-semibold text-brand-700 hover:underline">Unggah file data SO AS (MONITORING_OAT)</a> dulu.</p>
  );
  const T = R.total;
  const tokoN: Record<Ukuran, number> = { rusak: T.toko_rusak, hilang: T.toko_hilang, lebih: T.toko_lebih, stiker: T.toko_stiker };
  const jenisFile = (data.file ?? []).map((f) => f.jenis);
  const judul = (t: string, sub?: string) => <h2 className="text-[15px] font-semibold text-heading">{t}{sub && <span className="ml-2 text-[12px] font-normal text-dim">{sub}</span>}</h2>;
  const pilAm = (a: BarisAmK) => a.luar ? "—" : a.am_ins;

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <label className="flex items-center gap-2 text-[12px] text-muted">Periode
          <select value={data.periode} onChange={(e) => setPeriode(e.target.value)} aria-label="Periode kondisi aset"
            className="rounded-lg border border-line-strong bg-field px-2 py-1.5 text-[13px] font-semibold text-body">
            {data.periode_list.map((p) => <option key={p} value={p}>{namaPeriode(p)}</option>)}
          </select>
        </label>
        <span className="text-[12px] text-muted" data-testid="kondisi-file">Data SO AS: <b className="text-body">{jenisFile.join(" & ")}</b>
          {jenisFile.length < 2 && <span className="text-warning-700"> · file {jenisFile.includes("FRC") ? "REG" : "FRC"} belum diunggah</span>}
          {" "}· {rp(T.toko)} toko · {rp(T.aset)} kode aset · {rp(T.unit)} unit</span>
        {!data.ada_area && <span className="text-[12px] text-warning-700">Pembagian area {namaPeriode(data.periode)} belum diunggah — rekap per AM / AS belum lengkap.</span>}
      </div>

      {/* Kartu ukuran — pilih untuk mengurutkan */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" role="group" aria-label="Ukuran">
        {UKURAN.map((u) => {
          const aktif = u === ukuran;
          return (
            <button key={u} onClick={() => setUkuran(u)} aria-pressed={aktif} data-kartu={u}
              className={`rounded-2xl border bg-panel px-4 py-3 text-left transition ${aktif ? "border-brand-500 ring-2 ring-brand-500/30" : "border-line hover:border-line-strong"}`}>
              <p className="text-[12px] font-semibold text-muted">{LABEL[u]}</p>
              {u === "stiker"
                ? <p className="mt-0.5 text-2xl font-semibold tabular-nums text-heading">{rp(T.stiker)} <span className="text-[13px] font-normal text-dim">kode aset</span></p>
                : <p className="mt-0.5 text-2xl font-semibold tabular-nums text-heading">{rp(T[u].unit)} <span className="text-[13px] font-normal text-dim">unit</span></p>}
              <p className="text-[12px] text-muted">{u !== "stiker" && <>{rp(T[u].kode)} kode aset · </>}{rp(tokoN[u])} toko</p>
            </button>
          );
        })}
      </div>
      <p className="-mt-2 text-[11px] text-dim">Qty dari input AS saat SO (kolom OAT laporan MONITORING_OAT). Klik kartu untuk mengurutkan tabel di bawah berdasarkan ukuran itu.</p>

      <div className="flex flex-wrap gap-1 border-b border-line" role="tablist">
        {([["am", "Per AM / AS"], ["jenis", `Per jenis aset · ${rp((data.jenis ?? []).length)}`], ["toko", "Per toko"]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`-mb-px border-b-2 px-4 py-2 text-[13px] font-semibold ${tab === k ? "border-brand-500 text-heading" : "border-transparent text-muted hover:text-body"}`}>{l}</button>
        ))}
      </div>

      {tab === "am" && (
        <section>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            {judul("Per AM / AS", "klik AM untuk melihat AS-nya · klik AS untuk melihat tokonya")}
            <span className="ml-auto flex gap-1 text-[12px]" role="group" aria-label="Urutan AM">
              {([["nama", "Urut nama"], ["ukuran", `${LABEL[ukuran]} terbanyak`]] as const).map(([k, l]) => (
                <button key={k} onClick={() => setUrutAm(k)} aria-pressed={urutAm === k}
                  className={`rounded-lg px-3 py-1 font-semibold ${urutAm === k ? "bg-brand-500 text-white" : "border border-line text-body hover:bg-field"}`}>{l}</button>))}
            </span>
          </div>
          <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
            <table className="w-full min-w-[900px] text-[13px]" data-testid="kondisi-am">
              <thead><tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                <th className="px-5 py-2.5">Area Manager</th><th className="px-3 py-2.5 text-right">Toko</th><Kepala ukuran={ukuran} />
              </tr></thead>
              <tbody>
                {perAm.map((a) => {
                  const k = a.am_nik ?? a.am_nama, t = !!bukaAm[k];
                  return (
                    <Fragment key={k}>
                      <tr data-am-k={pilAm(a)} onClick={() => a.luar ? keTokoAm("—") : setBukaAm({ ...bukaAm, [k]: !t })} aria-expanded={a.luar ? undefined : t} className="cursor-pointer border-b border-line hover:bg-field/40">
                        <td className="px-5 py-2.5">
                          <span className="mr-2 inline-block w-3 text-dim">{a.luar ? "" : t ? "▾" : "▸"}</span>
                          {!a.luar && <span className="mr-2 rounded bg-brand-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-brand-700">{a.am_ins}</span>}
                          <span className={a.luar ? "italic text-muted" : "font-semibold text-heading"}>{a.am_nama}</span>
                          {!a.luar && <span className="ml-2 text-[11px] text-dim">{a.per_as.length} AS</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-body">{a.toko}<span className="block text-[10px] text-dim">{a.toko_masalah} bermasalah</span></td>
                        {UKURAN.map((u) => <Sel key={u} k={a} u={u} aktif={u === ukuran} />)}
                      </tr>
                      {t && [...a.per_as].sort((x, y) => urutAm === "ukuran" ? nilai(y, ukuran) - nilai(x, ukuran) || x.as_nama.localeCompare(y.as_nama) : 0).map((s) => (
                        <tr key={s.as_nik ?? s.as_nama} data-as-k={s.as_ins} onClick={() => { setTab("toko"); setFilterAm(""); setFilterAs(s.as_ins); setCariToko(""); setHanyaMasalah(true); }}
                          className="cursor-pointer border-b border-line bg-field/25 hover:bg-field/50">
                          <td className="py-2 pl-14 pr-3"><span className="mr-2 font-mono text-[11px] font-semibold text-brand-700">{s.as_ins}</span><span className="text-body">{s.as_nama}</span>
                            <span className="ml-2 text-[11px] text-brand-700">lihat toko →</span></td>
                          <td className="px-3 py-2 text-right tabular-nums text-body">{s.toko}<span className="block text-[10px] text-dim">{s.toko_masalah} bermasalah</span></td>
                          {UKURAN.map((u) => <Sel key={u} k={s} u={u} aktif={u === ukuran} />)}
                        </tr>))}
                    </Fragment>
                  );
                })}
                <tr className="bg-field/40 font-semibold">
                  <td className="px-5 py-2.5 text-heading">Total</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{T.toko}</td>
                  {UKURAN.map((u) => <Sel key={u} k={T} u={u} aktif={u === ukuran} />)}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {tab === "jenis" && (
        <section>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            {judul("Per jenis aset", `urut ${LABEL[ukuran].toLowerCase()} terbanyak · klik untuk melihat tokonya`)}
            <KotakCari value={cariJenis} onChange={setCariJenis} placeholder="Cari jenis aset…" ariaLabel="Cari jenis aset" className="ml-auto w-64"
              inputClassName="rounded-xl border border-line bg-field py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
          </div>
          <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
            <table className="w-full min-w-[900px] text-[13px]" data-testid="kondisi-jenis">
              <thead><tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                <th className="px-5 py-2.5">Jenis aset</th><th className="px-3 py-2.5 text-right">Kode aset</th><th className="px-3 py-2.5 text-right">Toko</th><Kepala ukuran={ukuran} />
              </tr></thead>
              <tbody>
                {!jenis.length ? <tr><td colSpan={7} className="px-5 py-6 text-center text-dim">Tidak ada yang cocok.</td></tr>
                  : (semuaJenis ? jenis : jenis.slice(0, BATAS)).map((j) => {
                    const t = bukaJenis === j.deskripsi;
                    return (
                      <Fragment key={j.deskripsi}>
                        <tr data-jenis={j.deskripsi} onClick={() => setBukaJenis(t ? null : j.deskripsi)} aria-expanded={t} className="cursor-pointer border-b border-line hover:bg-field/40">
                          <td className="px-5 py-2"><span className="mr-2 inline-block w-3 text-dim">{t ? "▾" : "▸"}</span><span className="text-heading">{j.deskripsi}</span></td>
                          <td className="px-3 py-2 text-right tabular-nums text-body">{rp(j.aset)}<span className="block text-[10px] text-dim">{rp(j.unit)} unit</span></td>
                          <td className="px-3 py-2 text-right tabular-nums text-body">{rp(j.toko)}<span className="block text-[10px] text-dim">{rp(j.toko_masalah)} bermasalah</span></td>
                          {UKURAN.map((u) => <Sel key={u} k={j} u={u} aktif={u === ukuran} />)}
                        </tr>
                        {t && <tr><td colSpan={7} className="p-0"><TokoDariJenis periode={data.periode!} deskripsi={j.deskripsi} bukaToko={keToko} /></td></tr>}
                      </Fragment>
                    );
                  })}
              </tbody>
            </table>
            {!semuaJenis && jenis.length > BATAS && <button onClick={() => setSemuaJenis(true)} className="w-full border-t border-line py-2 text-[12px] font-semibold text-brand-700 hover:bg-field/40">Tampilkan semua {rp(jenis.length)} jenis aset</button>}
          </div>
        </section>
      )}

      {tab === "toko" && (
        <section>
          <div className="mb-2 flex flex-wrap items-center gap-3">
            {judul(hanyaMasalah && !cariToko && !filterAm && !filterAs ? "Toko teratas" : "Per toko", `${rp(toko.length)} toko · urut ${LABEL[ukuran].toLowerCase()} terbanyak · klik toko untuk rincian asetnya`)}
            <select value={filterAm} onChange={(e) => { setFilterAm(e.target.value); setFilterAs(""); }} aria-label="Filter AM kondisi"
              className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[12px] text-body">
              <option value="">Semua AM</option>
              {R.per_am.map((a) => <option key={pilAm(a)} value={pilAm(a)}>{a.luar ? a.am_nama : `${a.am_ins} · ${a.am_nama}`}</option>)}
            </select>
            {filterAs && <button onClick={() => setFilterAs("")} className="rounded-lg bg-brand-50 px-2 py-1 text-[12px] font-semibold text-brand-700" aria-label="Hapus filter AS">AS {filterAs} ×</button>}
            <label className="flex items-center gap-1.5 text-[12px] text-muted"><input type="checkbox" checked={hanyaMasalah} onChange={(e) => setHanyaMasalah(e.target.checked)} /> Hanya yang bermasalah</label>
            <KotakCari value={cariToko} onChange={setCariToko} placeholder="Cari toko / AS…" ariaLabel="Cari toko kondisi" className="ml-auto w-60"
              inputClassName="rounded-xl border border-line bg-field py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
          </div>
          <div className="overflow-x-auto rounded-2xl border border-line bg-panel">
            <table className="w-full min-w-[1000px] text-[13px]" data-testid="kondisi-toko">
              <thead><tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                <th className="px-5 py-2.5">Toko</th><th className="px-3 py-2.5">AS</th><th className="px-3 py-2.5 text-right">Kode aset</th><Kepala ukuran={ukuran} />
              </tr></thead>
              <tbody>
                {!toko.length ? <tr><td colSpan={7} className="px-5 py-6 text-center text-dim">Tidak ada yang cocok.</td></tr>
                  : (semuaToko ? toko : toko.slice(0, BATAS)).map((t: TokoRekap) => {
                    const b = bukaToko === t.kdtk;
                    return (
                      <Fragment key={t.kdtk}>
                        <tr data-kondisi={t.kdtk} onClick={() => setBukaToko(b ? null : t.kdtk)} aria-expanded={b} className="cursor-pointer border-b border-line hover:bg-field/40">
                          <td className="px-5 py-2"><span className="mr-2 inline-block w-3 text-dim">{b ? "▾" : "▸"}</span>
                            <span className="font-mono font-bold text-heading">{t.kdtk}</span> <span className="text-muted">{t.nama_toko}</span>
                            <span className="ml-1.5 text-[10px] text-dim">{t.jenis}</span></td>
                          <td className="px-3 py-2 text-body">{t.luar ? <span className="italic text-dim">di luar pembagian area</span>
                            : <><span className="mr-1.5 font-mono text-[11px] text-brand-700">{t.as_ins}</span>{t.as_nama}<span className="block text-[10px] text-dim">AM {t.am_ins}</span></>}</td>
                          <td className="px-3 py-2 text-right tabular-nums text-body">{rp(t.aset)}<span className="block text-[10px] text-dim">{t.aset_oat < t.aset ? `${rp(t.aset_oat)} sudah OAT` : `${rp(t.unit)} unit`}</span></td>
                          {UKURAN.map((u) => <Sel key={u} k={t} u={u} aktif={u === ukuran} />)}
                        </tr>
                        {b && <tr><td colSpan={7} className="p-0"><RincianAset periode={data.periode!} kdtk={t.kdtk} /></td></tr>}
                      </Fragment>
                    );
                  })}
              </tbody>
            </table>
            {!semuaToko && toko.length > BATAS && <button onClick={() => setSemuaToko(true)} className="w-full border-t border-line py-2 text-[12px] font-semibold text-brand-700 hover:bg-field/40">Tampilkan semua {rp(toko.length)} toko</button>}
          </div>
        </section>
      )}
    </div>
  );

  function keTokoAm(am: string) { setTab("toko"); setFilterAm(am); setFilterAs(""); setCariToko(""); setHanyaMasalah(true); }
}
