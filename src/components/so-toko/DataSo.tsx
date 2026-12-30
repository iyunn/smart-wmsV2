"use client";

// Monitoring SO Toko — Data SO AS (tahap 14c; nanti juga SO IC): unggah laporan Oracle MONITORING_OAT per periode,
// file FRC & REG terpisah (boleh dipilih sekaligus). Pratinjau → simpan (mengganti periode × jenis yang sama) → daftar toko.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KotakCari from "@/components/KotakCari";
import { cocokCari } from "@/lib/cariTeks";
import { tglPendekWib } from "@/lib/dates";
import { namaPeriode } from "@/components/so-as/PembagianArea";

type Jenis = "FRC" | "REG";
interface Unggah { periode: string; sumber: string; jenis: Jenis; nama_so: string; nama_file: string; diunggah_oleh: string; diunggah_at: string;
  ringkasan: { aset: number; toko: number; sudah: number; sebagian: number; belum: number } | null; peringatan: string[] | null }
interface Toko { kdtk: string; nama_toko: string; jenis: Jenis; aset: number; aset_oat: number; unit: number; tgl_awal: string | null; tgl_akhir: string | null;
  jam_mulai: string | null; jam_selesai: string | null; rusak: number; hilang: number; lebih: number; stiker_rusak: number; mobile: boolean; status: "sudah" | "sebagian" | "belum" }
interface Pra { nama: string; teks: string; periode: string; error?: string;
  info?: { nama_so: string; periode: string | null; jenis: Jenis; ringkasan: Unggah["ringkasan"]; peringatan: string[]; sudah_ada: { diunggah_oleh: string; diunggah_at: string } | null } }

const STATUS = { sudah: "Sudah", sebagian: "Sebagian", belum: "Belum" } as const;
const JENIS = { FRC: "Toko franchise (FRC)", REG: "Toko reguler (REG)" } as const;
const rp = (n: number) => n.toLocaleString("id-ID");
const tgl = (d: string | null) => (d ? tglPendekWib(`${d}T00:00:00+07:00`) : "");

export default function DataSo({ sumber }: { sumber: "AS" | "IC" }) {
  const [daftar, setDaftar] = useState<Unggah[] | null>(null);
  const [periode, setPeriode] = useState("");
  const [toko, setToko] = useState<Toko[]>([]);
  const [status, setStatus] = useState<Toko["status"] | "semua">("semua");
  const [jenis, setJenis] = useState<Jenis | "semua">("semua");
  const [cari, setCari] = useState("");
  const [pra, setPra] = useState<Pra[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const api = `/api/so-toko/oat?sumber=${sumber}`;

  const load = useCallback(async (p = periode) => {
    const res = await fetch(`${api}${p ? `&periode=${p}` : ""}`, { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat data."); return; }
    setDaftar(j.daftar); setToko(j.toko); if (j.periode && j.periode !== p) setPeriode(j.periode);
  }, [periode, api]);
  useEffect(() => { load(); }, [load]);

  const pilih = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true); setError(""); setNotice("");
    const hasil: Pra[] = [];
    for (const f of [...files]) {
      const teks = new TextDecoder("windows-1252").decode(await f.arrayBuffer());   // laporan Oracle: bukan UTF-8
      const res = await fetch(`${api}&aksi=pratinjau`, { method: "POST", headers: { "Content-Type": "text/plain; charset=utf-8" }, body: teks });
      const j = await res.json().catch(() => ({}));
      hasil.push(res.ok ? { nama: f.name, teks, periode: j.periode ?? "", info: j } : { nama: f.name, teks, periode: "", error: j.error ?? "Gagal membaca file." });
    }
    setPra(hasil); setBusy(false);
    if (input.current) input.current.value = "";
  };

  const simpan = async () => {
    const siap = pra.filter((p) => p.info && /^\d{4}-\d{2}$/.test(p.periode));
    const ganti = siap.filter((p) => daftar?.some((d) => d.periode === p.periode && d.jenis === p.info!.jenis));
    if (ganti.length && !window.confirm(`Data ${ganti.map((p) => `${p.info!.jenis} ${namaPeriode(p.periode)}`).join(", ")} sudah ada. Ganti dengan file baru?`)) return;
    setBusy(true); setError("");
    const pesan: string[] = [];
    try {
      for (const p of siap) {
        const res = await fetch(`${api}&aksi=simpan&periode=${p.periode}&nama_file=${encodeURIComponent(p.nama)}`,
          { method: "POST", headers: { "Content-Type": "text/plain; charset=utf-8" }, body: p.teks });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(`${p.nama}: ${j.error ?? "gagal disimpan"}`);
        pesan.push(`${j.jenis} ${namaPeriode(j.periode)}: ${rp(j.ringkasan.toko)} toko, ${rp(j.ringkasan.aset)} aset`);
      }
      setNotice(`Disimpan — ${pesan.join(" · ")}.`); setPra([]); setPeriode(siap[0]?.periode ?? periode); await load(siap[0]?.periode ?? periode);
    } catch (e) { setError((e as Error).message); await load(); } finally { setBusy(false); }
  };

  const hapus = async (j: Jenis) => {
    if (!window.confirm(`Hapus data SO ${sumber} ${j} ${namaPeriode(periode)}?`)) return;
    const res = await fetch(`${api}&periode=${periode}&jenis=${j}`, { method: "DELETE" });
    const r = await res.json().catch(() => ({}));
    if (!res.ok) { setError(r.error ?? "Gagal menghapus."); return; }
    setNotice(`Data SO ${sumber} ${j} ${namaPeriode(periode)} dihapus.`); await load(periode);
  };

  const periodeList = useMemo(() => [...new Set((daftar ?? []).map((d) => d.periode))], [daftar]);
  const file = (j: Jenis) => daftar?.find((d) => d.periode === periode && d.jenis === j);
  const hit = useMemo(() => ({
    semua: toko.length, sudah: toko.filter((t) => t.status === "sudah").length, sebagian: toko.filter((t) => t.status === "sebagian").length,
    belum: toko.filter((t) => t.status === "belum").length,
  }), [toko]);
  const tampil = useMemo(() => toko.filter((t) => (status === "semua" || t.status === status) && (jenis === "semua" || t.jenis === jenis) &&
    cocokCari(cari, [t.kdtk, t.nama_toko, t.jenis])), [toko, status, jenis, cari]);

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}
      {notice && <p role="status" className="rounded-xl border border-success/30 bg-success-50 px-4 py-2.5 text-[13px] text-success-700">{notice}</p>}

      <div className="flex flex-wrap items-center gap-3">
        {periodeList.length > 0 && (
          <label className="flex items-center gap-2 text-[12px] text-muted">Periode
            <select value={periode} onChange={(e) => setPeriode(e.target.value)} aria-label="Periode data SO"
              className="rounded-lg border border-line-strong bg-field px-2 py-1.5 text-[13px] font-semibold text-body">
              {periodeList.map((p) => <option key={p} value={p}>{namaPeriode(p)}</option>)}
            </select>
          </label>
        )}
        <span className="ml-auto flex items-center gap-2">
          <span className="text-[11px] text-dim">Laporan Oracle MONITORING_OAT — file FRC & REG boleh dipilih sekaligus</span>
          <button onClick={() => input.current?.click()} disabled={busy} data-testid="oat-unggah"
            className="rounded-xl bg-brand-500 px-4 py-1.5 text-[13px] font-semibold text-white disabled:opacity-40">{busy && !pra.length ? "Membaca file…" : `Unggah data SO ${sumber}`}</button>
          <input ref={input} type="file" multiple accept=".csv,.txt" className="hidden" aria-label={`File data SO ${sumber}`} onChange={(e) => pilih(e.target.files)} />
        </span>
      </div>

      {pra.length > 0 && (
        <section className="rounded-2xl border border-brand-500/40 bg-panel px-5 py-4" data-testid="oat-pratinjau">
          <p className="mb-3 text-[13px] font-semibold text-heading">Pratinjau {pra.length} file</p>
          <div className="space-y-3">
            {pra.map((p, i) => (
              <div key={p.nama} className="rounded-xl border border-line px-4 py-3" data-pra={p.info?.jenis ?? "gagal"}>
                <p className="text-[13px] font-semibold text-heading">{p.nama}</p>
                {p.error ? <p className="mt-1 text-[12px] text-danger-700">⚠ {p.error}</p> : p.info && (<>
                  <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted">
                    <span className="font-mono text-body">{p.info.nama_so}</span>
                    <b className="text-body">{JENIS[p.info.jenis]}</b>
                    <label className="flex items-center gap-1.5">periode
                      <input type="month" value={p.periode} aria-label={`Periode ${p.nama}`}
                        onChange={(e) => setPra(pra.map((x, k) => (k === i ? { ...x, periode: e.target.value } : x)))}
                        className="rounded-md border border-line-strong bg-field px-1.5 py-0.5 text-[12px] text-body" />
                    </label>
                  </p>
                  {p.info.ringkasan && <p className="mt-1 text-[13px] text-body" data-testid="oat-pratinjau-ringkasan">
                    <b>{rp(p.info.ringkasan.toko)}</b> toko · {rp(p.info.ringkasan.aset)} aset — sudah OAT <b>{p.info.ringkasan.sudah}</b> ·
                    sebagian <b>{p.info.ringkasan.sebagian}</b> · belum <b>{p.info.ringkasan.belum}</b></p>}
                  {p.info.peringatan.map((w) => <p key={w} className="mt-1 text-[12px] text-warning-700">⚠ {w}</p>)}
                  {daftar?.some((d) => d.periode === p.periode && d.jenis === p.info!.jenis) &&
                    <p className="mt-1 text-[12px] text-warning-700">{p.info.jenis} {namaPeriode(p.periode)} sudah ada — akan diganti.</p>}
                </>)}
              </div>
            ))}
          </div>
          <div className="mt-3 flex gap-2">
            <button onClick={simpan} disabled={busy || !pra.some((p) => p.info && /^\d{4}-\d{2}$/.test(p.periode))}
              className="rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-40">Simpan {pra.filter((p) => p.info).length} file</button>
            <button onClick={() => setPra([])} className="px-2 text-[13px] text-muted">Batal</button>
          </div>
        </section>
      )}

      {daftar && daftar.length === 0 && !pra.length && (
        <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">
          Belum ada data SO {sumber}. Unggah laporan Oracle MONITORING_OAT (file FRC dan REG) per bulan.</p>
      )}

      {periode && (
        <div className="grid gap-3 md:grid-cols-2" data-testid="oat-file">
          {(["FRC", "REG"] as const).map((j) => { const f = file(j); return (
            <div key={j} className="rounded-2xl border border-line bg-panel px-4 py-3" data-file={j}>
              <p className="flex items-center text-[13px] font-semibold text-heading">{JENIS[j]}
                {f && <button onClick={() => hapus(j)} className="ml-auto text-[11px] font-semibold text-danger-700 hover:underline">Hapus</button>}</p>
              {f?.ringkasan ? <>
                <p className="mt-1 text-[13px] text-body"><b>{rp(f.ringkasan.toko)}</b> toko · sudah OAT <b>{f.ringkasan.sudah}</b> · sebagian {f.ringkasan.sebagian} · belum {f.ringkasan.belum}</p>
                <p className="mt-0.5 text-[11px] text-dim">{f.nama_so} · {f.nama_file} · diunggah {tglPendekWib(f.diunggah_at)} oleh {f.diunggah_oleh}</p>
              </> : <p className="mt-1 text-[12px] text-warning-700">Belum diunggah untuk {namaPeriode(periode)}.</p>}
            </div>
          ); })}
        </div>
      )}

      {periode && toko.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
            {(["semua", "sudah", "sebagian", "belum"] as const).map((s) => (
              <button key={s} onClick={() => setStatus(s)} aria-pressed={status === s}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold ${status === s ? "bg-brand-500 text-white" : "border border-line text-body hover:bg-field"}`}>
                {s === "semua" ? "Semua" : `${STATUS[s]} OAT`} · {hit[s]}</button>
            ))}
            <select value={jenis} onChange={(e) => setJenis(e.target.value as Jenis | "semua")} aria-label="Jenis toko"
              className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[12px] text-body">
              <option value="semua">FRC + REG</option><option value="FRC">FRC</option><option value="REG">REG</option>
            </select>
            <KotakCari value={cari} onChange={setCari} placeholder="Cari kode / nama toko…" ariaLabel="Cari toko data SO" className="ml-auto w-60"
              inputClassName="rounded-xl border border-line bg-field py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
          </div>
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full min-w-[980px] text-[12px]">
              <thead className="sticky top-0 bg-panel">
                <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                  <th className="px-4 py-2">Toko</th><th className="px-3 py-2">Status OAT</th><th className="px-3 py-2">Tanggal OAT</th><th className="px-3 py-2">Jam</th>
                  <th className="px-3 py-2 text-right">Aset</th><th className="px-3 py-2 text-right">Rusak</th><th className="px-3 py-2 text-right">Hilang</th>
                  <th className="px-3 py-2 text-right">Lebih</th><th className="px-3 py-2 text-right">Stiker rusak</th>
                </tr>
              </thead>
              <tbody>
                {!tampil.length ? <tr><td colSpan={9} className="px-5 py-8 text-center text-[13px] text-dim">Tidak ada toko yang cocok.</td></tr>
                  : tampil.map((t) => (
                    <tr key={t.kdtk} data-oat={t.kdtk} className="border-b border-line align-top hover:bg-field/40">
                      <td className="px-4 py-2"><span className="font-mono font-bold text-heading">{t.kdtk}</span> <span className="text-[10px] text-dim">{t.jenis}</span>
                        <span className="block text-[11px] text-muted">{t.nama_toko}</span></td>
                      <td className="px-3 py-2">{t.status === "sudah" ? <span className="font-semibold text-success-700">Sudah</span>
                        : t.status === "sebagian" ? <span className="font-semibold text-warning-700">Sebagian <span className="font-normal">({t.aset - t.aset_oat} aset belum)</span></span>
                        : <span className="font-semibold text-danger-700">Belum</span>}{t.mobile && <span className="ml-1.5 text-[10px] text-dim" title="Flag SO Mobile = Y">mobile</span>}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-body">{t.tgl_awal ? (t.tgl_awal === t.tgl_akhir ? tgl(t.tgl_awal) : `${tgl(t.tgl_awal)} – ${tgl(t.tgl_akhir)}`) : "—"}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-muted">{t.jam_mulai ? `${t.jam_mulai.slice(0, 5)}–${(t.jam_selesai ?? "").slice(0, 5)}` : "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-body">{t.aset_oat}/{t.aset}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-body">{t.rusak || "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-body">{t.hilang || "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-body">{t.lebih || "—"}</td>
                      <td className="px-3 py-2 text-right tabular-nums text-body">{t.stiker_rusak || "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
