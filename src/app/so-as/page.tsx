"use client";

// SO Aktiva AS (tahap 14a) — jawaban Gform "Absen SO Aktiva AS" (Area Supervisor SO aset di toko). Tim Aset menempel link
// spreadsheet jawaban sekali; "Tarik data" mengambil isinya dari Google saat tombol ditekan (tidak otomatis).
// Tab Analisa (14d, bawaan) · Jawaban Gform (14a) · Pembagian Area (14b). Ekspor & template WA menyusul (14e).

import { useCallback, useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import KotakCari from "@/components/KotakCari";
import { cocokCari } from "@/lib/cariTeks";
import { tglPendekWib } from "@/lib/dates";
import PembagianArea from "@/components/so-as/PembagianArea";
import Analisa from "@/components/so-as/Analisa";

interface Jawaban {
  id: number; baris: number; sumber: "gform" | "edp"; tanda: string; sah: boolean; cap_waktu: string | null; periode_teks: string; periode: string | null;
  nik_nama: string; nik: string | null; nama_as: string; tanggal_so: string | null;
  toko_teks: string; kdtk: string | null; jenis_toko: "F" | "T" | null; nama_toko: string;
  bukti_url: string; barcode: string; label: string; kendala: string; jam: string; alat: string;
}
interface Tarik { mulai_at: string; selesai_at: string | null; oleh: string; status: "berhasil" | "gagal"; jumlah: number; pesan: string;
  ringkasan: { durasi_ms?: number; kode_toko_tak_terbaca?: number; periode_tak_terbaca?: number } | null }
interface Data {
  sumber: { ada: false } | { ada: true; samaran: string; diubah_oleh: string; diubah_at: string };
  tarik_terakhir: Tarik | null;
  periode_list: { periode: string; teks: string | null; n: number; edp: number }[];
  periode: string | null;
  jawaban: Jawaban[];
}

const jamWib = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
};
const tglWib = (iso: string | null | undefined) => (iso ? `${tglPendekWib(iso)} ${jamWib(iso)}` : "");
const tgl = (d: string | null) => (d ? tglPendekWib(`${d}T00:00:00+07:00`) : "");
const angka = (n: number) => n.toLocaleString("id-ID");

export default function SoAsPage() {
  const [tab, setTab] = useState<"analisa" | "jawaban" | "area">("analisa");
  const [data, setData] = useState<Data | null>(null);
  const [periode, setPeriode] = useState("");
  const [cari, setCari] = useState("");
  const [sumberTampil, setSumberTampil] = useState<"gform" | "edp" | "semua">("gform");
  const [link, setLink] = useState<string | null>(null);   // null = tidak sedang mengisi link
  const [busy, setBusy] = useState<"" | "simpan" | "tarik">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(async (p = periode) => {
    const res = await fetch(`/api/so-as${p ? `?periode=${p}` : ""}`, { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat data."); return; }
    setData(j);
    if (!j.sumber?.ada) setLink((v) => v ?? "");
  }, [periode]);
  useEffect(() => { load(); }, [load]);

  const kirim = async (body: object) => {
    const res = await fetch("/api/so-as", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error ?? "Gagal.");
    return j;
  };
  const simpanLink = async () => {
    setBusy("simpan"); setError(""); setNotice("");
    try { await kirim({ aksi: "sumber", url: link ?? "" }); setLink(null); setNotice("Link spreadsheet disimpan di server SmartWMS."); await load(); }
    catch (e) { setError((e as Error).message); } finally { setBusy(""); }
  };
  const tarik = async () => {
    setBusy("tarik"); setError(""); setNotice("");
    try {
      const { ringkasan } = await kirim({ aksi: "tarik" });
      setNotice(`Data ditarik: ${angka(ringkasan.gform ?? ringkasan.jumlah)} jawaban Gform${ringkasan.edp ? ` · ${angka(ringkasan.edp)} baris data EDP (tanpa cap waktu)` : ""}${
        ringkasan.tidak_sah ? ` · ${angka(ringkasan.tidak_sah)} baris tidak bertanda "ok" (tidak dihitung)` : ""}${
        ringkasan.kode_toko_tak_terbaca ? ` · ${ringkasan.kode_toko_tak_terbaca} kode toko tidak terbaca` : ""}${
        ringkasan.baris_tanpa_cap_waktu ? ` · ${angka(ringkasan.baris_tanpa_cap_waktu)} baris kosong / tanpa kode toko dilewati` : ""}.`);
      await load();
    } catch (e) { setError((e as Error).message); await load(); } finally { setBusy(""); }
  };

  const semua = useMemo(() => data?.jawaban ?? [], [data]);
  const jawaban = useMemo(() => semua.filter((j) => j.sumber === "gform"), [semua]);
  const nEdp = semua.length - jawaban.length;
  const dobel = useMemo(() => {
    const n = new Map<string, number>();
    for (const j of jawaban) if (j.kdtk) n.set(j.kdtk, (n.get(j.kdtk) ?? 0) + 1);
    return n;
  }, [jawaban]);
  const tampil = useMemo(() => semua.filter((j) => (sumberTampil === "semua" || j.sumber === sumberTampil) &&
    cocokCari(cari, [j.kdtk, j.toko_teks, j.nik_nama, j.tanggal_so, j.barcode, j.label, j.kendala, j.alat, j.jam])), [semua, cari, sumberTampil]);
  const ring = useMemo(() => {
    const toko = new Set(jawaban.map((j) => j.kdtk).filter(Boolean) as string[]);
    return {
      jawaban: jawaban.length, toko: toko.size,
      f: [...toko].filter((k) => k[0] === "F").length, t: [...toko].filter((k) => k[0] === "T").length,
      as: new Set(jawaban.map((j) => j.nik ?? j.nama_as.toUpperCase())).size,
      takTerbaca: jawaban.filter((j) => !j.kdtk).length,
      dobel: [...dobel.values()].filter((n) => n > 1).length,
    };
  }, [jawaban, dobel]);

  const t = data?.tarik_terakhir;
  const sumber = data?.sumber;

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="SO Aktiva AS" />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-5">
            <h1 className="text-lg font-semibold tracking-tight text-heading">SO Aktiva AS</h1>
            <p className="mt-0.5 text-xs text-dim">Jawaban Gform SO aset toko oleh Area Supervisor — ditarik dari spreadsheet jawaban saat tombol &quot;Tarik data&quot; ditekan.</p>
          </div>

          <div role="tablist" className="mb-4 flex gap-1 border-b border-line">
            {([["analisa", "Analisa"], ["jawaban", "Jawaban Gform"], ["area", "Pembagian Area"]] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`-mb-px border-b-2 px-4 py-2 text-[13px] font-semibold ${tab === k ? "border-brand-500 text-brand-700" : "border-transparent text-muted hover:text-body"}`}>{l}</button>
            ))}
          </div>

          {tab === "analisa" && <Analisa keTab={setTab} />}
          {tab === "area" && <PembagianArea />}
          {tab === "jawaban" && <>

          {error && <p role="alert" className="mb-3 rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}
          {notice && <p role="status" className="mb-3 rounded-xl border border-success/30 bg-success-50 px-4 py-2.5 text-[13px] text-success-700">{notice}</p>}

          {/* Sumber data */}
          <section className="mb-4 grid gap-4 rounded-2xl border border-line bg-panel px-5 py-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]" data-testid="so-as-sumber">
            <div className="min-w-0">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-dim">Spreadsheet jawaban Gform</p>
              {link !== null ? (
                <form onSubmit={(e) => { e.preventDefault(); simpanLink(); }} className="space-y-2">
                  <div className="flex gap-2">
                    <input value={link} onChange={(e) => setLink(e.target.value)} autoComplete="off" spellCheck={false} aria-label="Link spreadsheet"
                      placeholder="https://docs.google.com/spreadsheets/d/…"
                      className="min-w-0 flex-1 rounded-lg border border-line-strong bg-field px-3 py-2 font-mono text-[12px] text-body focus:outline-none focus:border-accent/50" />
                    <button type="submit" disabled={!!busy || !link.trim()} className="rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-40">Simpan</button>
                    {sumber?.ada && <button type="button" onClick={() => setLink(null)} className="px-2 text-[13px] text-muted">Batal</button>}
                  </div>
                  <p className="text-[11px] text-dim">Buka spreadsheet jawaban, aktifkan tab jawaban Gform, lalu salin link dari address bar. Akses spreadsheet harus
                    &quot;Siapa saja yang memiliki link&quot; (Pelihat). Link hanya disimpan di server SmartWMS — tidak tampil utuh lagi setelah disimpan.</p>
                </form>
              ) : sumber?.ada ? (
                <p className="text-[13px] text-body">
                  <span className="font-mono text-[12px]" data-testid="so-as-samaran">{sumber.samaran}</span>
                  <span className="ml-2 text-[11px] text-dim">diubah {tglWib(sumber.diubah_at)} oleh {sumber.diubah_oleh}</span>
                  <button onClick={() => { setLink(""); setError(""); }} className="ml-3 text-[12px] font-semibold text-brand-700 hover:underline">Ganti link</button>
                </p>
              ) : <p className="text-[13px] text-dim">Memuat…</p>}
            </div>
            <div className="flex flex-col items-start gap-1 lg:items-end">
              <button onClick={tarik} disabled={!sumber?.ada || !!busy} data-testid="so-as-tarik"
                className="rounded-xl bg-brand-500 px-5 py-2 text-[13px] font-semibold text-white disabled:opacity-40">
                {busy === "tarik" ? "Menarik data…" : "Tarik data dari Gform"}
              </button>
              {t && (
                <span className={`max-w-full break-words text-[11px] lg:text-right ${t.status === "gagal" ? "text-danger-700" : "text-dim"}`} data-testid="so-as-tarik-terakhir">
                  {t.status === "gagal" ? `Tarikan terakhir gagal ${tglWib(t.mulai_at)} oleh ${t.oleh} — ${t.pesan}`
                    : `Terakhir ditarik ${tglWib(t.mulai_at)} oleh ${t.oleh} · ${angka(t.jumlah)} jawaban${t.ringkasan?.durasi_ms ? ` · ${(t.ringkasan.durasi_ms / 1000).toFixed(1)} dtk` : ""}`}
                </span>
              )}
            </div>
          </section>

          {/* Daftar jawaban */}
          <div className="overflow-hidden rounded-2xl border border-line bg-panel">
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
              <label className="flex items-center gap-2 text-[12px] text-muted">Periode
                <select value={data?.periode ?? ""} onChange={(e) => { setPeriode(e.target.value); }} aria-label="Periode"
                  className="rounded-lg border border-line-strong bg-field px-2 py-1.5 text-[13px] text-body">
                  {(data?.periode_list ?? []).map((p) => <option key={p.periode} value={p.periode}>{(p.teks ?? `Periode ${p.periode}`).replace(/^periode\s+/i, "")} · {p.n}{p.edp ? ` + ${p.edp} EDP` : ""}</option>)}
                  {!!t?.ringkasan?.periode_tak_terbaca && <option value="tanpa">Periode tidak terbaca · {t.ringkasan.periode_tak_terbaca}</option>}
                </select>
              </label>
              <span className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted" data-testid="so-as-ringkasan">
                <span><b className="text-body">{angka(ring.jawaban)}</b> jawaban</span>
                <span><b className="text-body">{angka(ring.toko)}</b> toko <span className="text-dim">(F {ring.f} · T {ring.t})</span></span>
                <span><b className="text-body">{angka(ring.as)}</b> AS</span>
                {ring.dobel > 0 && <span className="text-warning-700"><b>{ring.dobel}</b> toko dijawab lebih dari sekali</span>}
                {ring.takTerbaca > 0 && <span className="text-danger-700"><b>{ring.takTerbaca}</b> kode toko tidak terbaca</span>}
              </span>
              {nEdp > 0 && (
                <span className="flex gap-1" role="group" aria-label="Sumber baris">
                  {([["gform", `Gform · ${jawaban.length}`], ["edp", `Data EDP · ${nEdp}`], ["semua", "Semua"]] as const).map(([k, l]) => (
                    <button key={k} onClick={() => setSumberTampil(k)} aria-pressed={sumberTampil === k}
                      className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${sumberTampil === k ? "bg-brand-500 text-white" : "border border-line text-body hover:bg-field"}`}>{l}</button>
                  ))}
                </span>
              )}
              <KotakCari value={cari} onChange={setCari} placeholder="Cari toko, AS, NIK, kendala…" ariaLabel="Cari jawaban" className="ml-auto w-64"
                inputClassName="rounded-xl border border-line bg-field py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1100px] text-[12px]">
                <thead>
                  <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                    <th className="px-4 py-2">Diisi</th><th className="px-3 py-2">Tgl SO</th><th className="px-3 py-2">Toko</th><th className="px-3 py-2">AS</th>
                    <th className="px-3 py-2">Barcode dari GA</th><th className="px-3 py-2">Label</th><th className="px-3 py-2">Kendala scan</th>
                    <th className="px-3 py-2">Proses SO</th><th className="px-3 py-2">Jam</th><th className="px-3 py-2">Bukti</th>
                  </tr>
                </thead>
                <tbody>
                  {!data ? <tr><td colSpan={10} className="px-5 py-8 text-center text-[13px] text-dim">Memuat…</td></tr>
                    : !data.periode_list.length ? <tr><td colSpan={10} className="px-5 py-8 text-center text-[13px] text-dim">
                      {sumber?.ada ? "Belum ada data — klik \"Tarik data dari Gform\"." : "Isi link spreadsheet jawaban Gform dulu, lalu klik \"Tarik data dari Gform\"."}</td></tr>
                    : !tampil.length ? <tr><td colSpan={10} className="px-5 py-8 text-center text-[13px] text-dim">Tidak ada jawaban yang cocok.</td></tr>
                    : tampil.map((j) => (
                      <tr key={j.id} data-jawaban={j.baris} className="border-b border-line align-top hover:bg-field/40">
                        <td className="whitespace-nowrap px-4 py-2 text-muted">{j.sumber === "edp" ? <span className="font-semibold text-[#c25a1e] dark:text-[#f08a52]" title="Baris tanpa cap waktu — tempelan data EDP oleh Tim Aset">Data EDP</span> : tglWib(j.cap_waktu)}
                          <span className="block text-[10px] text-dim">baris {j.baris}{!j.sah && <span className="ml-1 rounded bg-danger-50 px-1 font-semibold text-danger-700" title={`Kolom tanda berisi "${j.tanda || "kosong"}" — tidak dihitung`}>{j.tanda || "tanpa tanda"}</span>}</span></td>
                        <td className="whitespace-nowrap px-3 py-2 text-body">{tgl(j.tanggal_so) || <span className="text-danger-700">?</span>}</td>
                        <td className="px-3 py-2">
                          {j.kdtk ? <span className="font-mono font-bold text-heading">{j.kdtk}</span>
                            : <span className="font-semibold text-danger-700" title="Kode toko tidak terbaca — harus F/T + 3 karakter">⚠ {j.toko_teks || "kosong"}</span>}
                          {j.kdtk && (dobel.get(j.kdtk) ?? 0) > 1 && <span className="ml-1.5 rounded bg-warning-50 px-1 text-[10px] font-semibold text-warning-700" title="Toko ini dijawab lebih dari sekali di periode ini">{dobel.get(j.kdtk)}×</span>}
                          {j.kdtk && <span className="block text-[11px] text-muted">{j.nama_toko}</span>}
                        </td>
                        <td className="px-3 py-2 text-body">{j.nama_as || "—"}<span className="block font-mono text-[11px] text-dim">{j.nik ?? "NIK tidak ada"}</span></td>
                        <td className="px-3 py-2 text-body">{j.barcode || <span className="text-dim">—</span>}</td>
                        <td className="px-3 py-2 text-body">{j.label || <span className="text-dim">—</span>}</td>
                        <td className="max-w-[240px] px-3 py-2 text-body">{j.kendala || <span className="text-dim">—</span>}</td>
                        <td className="px-3 py-2 text-body">{j.alat || <span className="text-dim">—</span>}</td>
                        <td className="whitespace-nowrap px-3 py-2 text-muted">{j.jam}</td>
                        <td className="px-3 py-2">{j.bukti_url ? j.bukti_url.split(/,\s*/).filter(Boolean).map((u, i) => (
                          <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="mr-1.5 whitespace-nowrap font-semibold text-brand-700 hover:underline">Foto{i ? ` ${i + 1}` : ""} ↗</a>
                        )) : <span className="text-dim">—</span>}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
          </>}
        </main>
      </div>
    </div>
  );
}
