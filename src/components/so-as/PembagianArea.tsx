"use client";

// SO Aktiva AS — tab Pembagian Area (tahap 14b): unggah file pembagian area (toko → AS → AM) per periode, pratinjau,
// simpan (mengganti periode yang sama), daftar toko.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import KotakCari from "@/components/KotakCari";
import { cocokCari } from "@/lib/cariTeks";
import { tglPendekWib } from "@/lib/dates";
import { barisJudulArea } from "@/lib/soAsArea";

interface Toko {
  id: number; kdtk: string; jenis_toko: "F" | "T"; nama_toko: string; kelas: string; kecamatan: string;
  status: "aktif" | "tutup" | "take_over"; keterangan: string;
  as_ins: string; as_nik: string | null; as_nama: string; am_ins: string; am_nik: string | null; am_nama: string;
}
interface Unggah { periode: string; nama_file: string; diunggah_oleh: string; diunggah_at: string;
  ringkasan: { aktif: number; f: number; t: number; tutup: number; take_over: number; as: number; am: number } | null; peringatan: string[] | null }
interface Pratinjau {
  periode: string | null; periode_teks: string; jumlah_di_file: number | null; peringatan: string[];
  ringkasan: { aktif: number; f: number; t: number; tutup: number; take_over: number; as: number; am: number };
  sudah_ada: { periode: string; diunggah_oleh: string; diunggah_at: string; nama_file: string } | null;
}

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
export const namaPeriode = (p: string) => { const [y, m] = p.split("-"); return `${BULAN[Number(m) - 1] ?? m} ${y}`; };
const STATUS: Record<Toko["status"], string> = { aktif: "Aktif", tutup: "Tutup", take_over: "Take over" };

export default function PembagianArea() {
  const [daftar, setDaftar] = useState<Unggah[] | null>(null);
  const [periode, setPeriode] = useState("");
  const [toko, setToko] = useState<Toko[]>([]);
  const [status, setStatus] = useState<Toko["status"] | "semua">("aktif");
  const [cari, setCari] = useState("");
  const [file, setFile] = useState<{ nama: string; rows: unknown[][]; pra: Pratinjau; periode: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const inputFile = useRef<HTMLInputElement>(null);

  const load = useCallback(async (p = periode) => {
    const res = await fetch(`/api/so-as/area${p ? `?periode=${p}` : ""}`, { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat pembagian area."); return; }
    setDaftar(j.daftar); setToko(j.toko); if (j.periode && j.periode !== p) setPeriode(j.periode);
  }, [periode]);
  useEffect(() => { load(); }, [load]);

  const kirim = async (body: object) => {
    const res = await fetch("/api/so-as/area", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error ?? "Gagal.");
    return j;
  };

  const pilihFile = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true); setError(""); setNotice(""); setFile(null);
    try {
      const XLSX = await import("xlsx");
      const wb = XLSX.read(await f.arrayBuffer(), { type: "array", cellDates: true });
      let rows: unknown[][] | null = null;
      for (const nama of wb.SheetNames) {
        const r = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[nama], { header: 1, raw: false, defval: "" });
        if (barisJudulArea(r) >= 0) { rows = r; break; }
      }
      if (!rows) throw new Error("Tidak ada sheet berisi kolom KODE, SPV dan AM — pastikan ini file pembagian area.");
      // kirim seperlunya: 30 kolom pertama (tabel ringkasan AM di kanan tidak dibutuhkan), baris kosong di akhir dibuang
      const ringkas = rows.map((r) => r.slice(0, 30).map((v) => (v == null ? "" : String(v).slice(0, 500))));
      while (ringkas.length && ringkas[ringkas.length - 1].every((v) => !v)) ringkas.pop();
      const pra: Pratinjau = await kirim({ aksi: "pratinjau", rows: ringkas });
      setFile({ nama: f.name, rows: ringkas, pra, periode: pra.periode ?? "" });
    } catch (e) { setError((e as Error).message); }
    finally { setBusy(false); if (inputFile.current) inputFile.current.value = ""; }
  };

  const simpan = async () => {
    if (!file) return;
    const ada = daftar?.find((d) => d.periode === file.periode);
    if (ada && !window.confirm(`Pembagian area ${namaPeriode(file.periode)} sudah ada (diunggah ${tglPendekWib(ada.diunggah_at)} oleh ${ada.diunggah_oleh}). Ganti dengan file ini?`)) return;
    setBusy(true); setError("");
    try {
      const r = await kirim({ aksi: "simpan", rows: file.rows, periode: file.periode, nama_file: file.nama });
      setNotice(`Pembagian area ${namaPeriode(r.periode)} disimpan: ${r.ringkasan.aktif} toko aktif, ${r.ringkasan.as} AS, ${r.ringkasan.am} AM.`);
      setFile(null); setPeriode(r.periode); await load(r.periode);
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };

  const hapus = async () => {
    if (!periode || !window.confirm(`Hapus pembagian area ${namaPeriode(periode)}? Jawaban Gform tidak ikut terhapus.`)) return;
    const res = await fetch(`/api/so-as/area?periode=${periode}`, { method: "DELETE" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal menghapus."); return; }
    setNotice(`Pembagian area ${namaPeriode(periode)} dihapus.`); setPeriode(""); await load("");
  };

  const ini = daftar?.find((d) => d.periode === periode);
  const hitung = useMemo(() => ({
    aktif: toko.filter((t) => t.status === "aktif").length, tutup: toko.filter((t) => t.status === "tutup").length,
    take_over: toko.filter((t) => t.status === "take_over").length, semua: toko.length,
  }), [toko]);
  const tampil = useMemo(() => toko.filter((t) => (status === "semua" || t.status === status) &&
    cocokCari(cari, [t.kdtk, t.nama_toko, t.kelas, t.kecamatan, t.as_ins, t.as_nik, t.as_nama, t.am_ins, t.am_nik, t.am_nama, t.keterangan])), [toko, status, cari]);

  const R = file?.pra.ringkasan;
  return (
    <div>
      {error && <p role="alert" className="mb-3 rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}
      {notice && <p role="status" className="mb-3 rounded-xl border border-success/30 bg-success-50 px-4 py-2.5 text-[13px] text-success-700">{notice}</p>}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        {daftar && daftar.length > 0 && (
          <label className="flex items-center gap-2 text-[12px] text-muted">Periode
            <select value={periode} onChange={(e) => setPeriode(e.target.value)} aria-label="Periode pembagian area"
              className="rounded-lg border border-line-strong bg-field px-2 py-1.5 text-[13px] text-body">
              {daftar.map((d) => <option key={d.periode} value={d.periode}>{namaPeriode(d.periode)} · {d.ringkasan?.aktif ?? "?"} toko aktif</option>)}
            </select>
          </label>
        )}
        {ini && <span className="text-[11px] text-dim" data-testid="area-info">diunggah {tglPendekWib(ini.diunggah_at)} oleh {ini.diunggah_oleh} · {ini.nama_file}</span>}
        <span className="ml-auto flex gap-2">
          {ini && <button onClick={hapus} className="rounded-xl border border-danger/40 px-3 py-1.5 text-[12px] font-semibold text-danger-700 hover:bg-danger-50">Hapus periode</button>}
          <button onClick={() => inputFile.current?.click()} disabled={busy} data-testid="area-unggah"
            className="rounded-xl bg-brand-500 px-4 py-1.5 text-[13px] font-semibold text-white disabled:opacity-40">{busy && !file ? "Membaca file…" : "Unggah file pembagian area"}</button>
          <input ref={inputFile} type="file" accept=".xlsx,.xls,.csv" className="hidden" aria-label="File pembagian area" onChange={(e) => pilihFile(e.target.files?.[0])} />
        </span>
      </div>

      {file && R && (
        <section className="mb-4 rounded-2xl border border-brand-500/40 bg-panel px-5 py-4" data-testid="area-pratinjau">
          <p className="mb-2 text-[13px] font-semibold text-heading">Pratinjau: {file.nama}</p>
          <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-muted">
            <label className="flex items-center gap-2">Periode
              <input type="month" value={file.periode} onChange={(e) => setFile({ ...file, periode: e.target.value })} aria-label="Periode file"
                className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[13px] text-body" />
            </label>
            {file.pra.periode
              ? <span className="text-dim">dari file: &quot;{file.pra.periode_teks}&quot;</span>
              : <span className="text-warning-700">Periode tidak tertulis di file — pilih sendiri.</span>}
          </div>
          <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-body" data-testid="area-pratinjau-ringkasan">
            <span><b>{R.aktif}</b> toko aktif <span className="text-dim">(F {R.f} · T {R.t})</span></span>
            <span><b>{R.as}</b> AS</span><span><b>{R.am}</b> AM</span>
            <span className="text-muted">{R.tutup} tutup · {R.take_over} take over</span>
            {file.pra.jumlah_di_file !== null && (file.pra.jumlah_di_file === R.aktif
              ? <span className="text-success-700">✓ sama dengan angka di file ({file.pra.jumlah_di_file})</span>
              : <span className="text-warning-700">⚠ angka di file {file.pra.jumlah_di_file}</span>)}
          </p>
          {file.pra.peringatan.length > 0 && (
            <ul className="mb-2 space-y-1">{file.pra.peringatan.map((w) => <li key={w} className="rounded-lg border border-warning/30 bg-warning-50 px-3 py-1.5 text-[12px] text-warning-700">⚠ {w}</li>)}</ul>
          )}
          {daftar?.some((d) => d.periode === file.periode) && (
            <p className="mb-2 text-[12px] text-warning-700">Periode {namaPeriode(file.periode)} sudah ada — isinya akan diganti dengan file ini.</p>
          )}
          <div className="flex gap-2">
            <button onClick={simpan} disabled={busy || !/^\d{4}-\d{2}$/.test(file.periode)} className="rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-40">
              Simpan {file.periode ? namaPeriode(file.periode) : ""}
            </button>
            <button onClick={() => setFile(null)} className="px-2 text-[13px] text-muted">Batal</button>
          </div>
        </section>
      )}

      {daftar && daftar.length === 0 && !file && (
        <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">
          Belum ada pembagian area. Unggah file pembagian area (toko → AS → AM) hasil meeting cabang.</p>
      )}

      {periode && toko.length > 0 && (
        <div className="overflow-hidden rounded-2xl border border-line bg-panel">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
            {(["aktif", "tutup", "take_over", "semua"] as const).map((s) => (
              <button key={s} onClick={() => setStatus(s)} aria-pressed={status === s}
                className={`rounded-lg px-3 py-1.5 text-[12px] font-semibold ${status === s ? "bg-brand-500 text-white" : "border border-line text-body hover:bg-field"}`}>
                {s === "semua" ? "Semua" : STATUS[s]} · {hitung[s]}
              </button>
            ))}
            {ini?.peringatan && ini.peringatan.length > 0 && <span className="text-[11px] text-warning-700" title={ini.peringatan.join("\n")}>⚠ {ini.peringatan.length} catatan saat unggah</span>}
            <KotakCari value={cari} onChange={setCari} placeholder="Cari toko, AS, AM, inisial…" ariaLabel="Cari toko area" className="ml-auto w-64"
              inputClassName="rounded-xl border border-line bg-field py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-[12px]">
              <thead>
                <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                  <th className="px-4 py-2">Toko</th><th className="px-3 py-2">Kelas</th><th className="px-3 py-2">Kecamatan</th>
                  <th className="px-3 py-2">AS</th><th className="px-3 py-2">AM</th><th className="px-3 py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {!tampil.length ? <tr><td colSpan={6} className="px-5 py-8 text-center text-[13px] text-dim">Tidak ada toko yang cocok.</td></tr>
                  : tampil.map((t) => (
                    <tr key={t.id} data-area={t.kdtk} className="border-b border-line align-top hover:bg-field/40">
                      <td className="px-4 py-2"><span className="font-mono font-bold text-heading">{t.kdtk}</span><span className="block text-[11px] text-muted">{t.nama_toko}</span></td>
                      <td className="px-3 py-2 text-body">{t.kelas}</td>
                      <td className="px-3 py-2 text-body">{t.kecamatan}</td>
                      <td className="px-3 py-2 text-body">{t.as_nama ? <><span className="mr-1 font-mono text-[11px] font-semibold text-brand-700">{t.as_ins}</span>{t.as_nama}<span className="block font-mono text-[11px] text-dim">{t.as_nik}</span></> : <span className="text-dim">—</span>}</td>
                      <td className="px-3 py-2 text-body">{t.am_nama ? <><span className="mr-1 font-mono text-[11px] font-semibold text-brand-700">{t.am_ins}</span>{t.am_nama}</> : <span className="text-dim">—</span>}</td>
                      <td className="px-3 py-2">{t.status === "aktif" ? <span className="text-success-700">Aktif</span>
                        : <span className="text-muted">{STATUS[t.status]}{t.keterangan && <span className="block text-[11px] text-dim">{t.keterangan}</span>}</span>}</td>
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
