"use client";

// Tahap 16a — Rekap BTB (Bukti Terima Barang PPSP; bukan BTB Web Tracking). PIC BTB / Tim Aset mengunggah PDF cetakan
// BTB → dibaca di browser (src/lib/btbPdf.ts, PDF tidak dikirim ke server) → pratinjau → simpan. Rekap per baris barang
// meniru Excel "REKAP BARANG DATANG" Tim Aset + kolom PDF (kode barang/type, harga, PPN, total, keterangan), filter per
// kolom seperti Rekap Alokasi, alokasi (atas nama) bisa diubah: pilih Master Tujuan atau ketik bebas.

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import SearchableDropdown from "@/components/sj/SearchableDropdown";
import { useMasterTujuan } from "@/hooks/useSJMaster";
import dynamic from "next/dynamic";
import type { BTB } from "@/lib/btbPdf";
import type { HasilBaca } from "@/components/btb/TombolUnggahBTB";
import { cocokSemua, filterAktif } from "@/lib/filterKolom";
import { tglPendekWib } from "@/lib/dates";

interface Baris {
  nomor_btb: string; tanggal_btb: string | null; nomor_sp: string; no_sp: string; supplier: string; kode_supplier: string; nomor_sj: string; keterangan: string;
  grand_total: number | null; kode_toko: string | null; alokasi: string; alokasi_dicek: boolean; lokasi_kirim: string; nama_file: string; diunggah_oleh: string;
  diunggah_at: string; diubah_oleh: string | null; diubah_at: string | null;
  no: number; kode_barang: string; kode_type: string; nama: string; satuan: string; qty: number; harga: number; ppn: number; total: number; serial_number: string;
}
type Kolom = "no_sp" | "tgl_datang" | "kode_toko" | "alokasi" | "nama" | "qty" | "supplier" | "lokasi_kirim" | "tgl_btb" | "nomor_btb" | "serial_number" |
  "kode_barang" | "kode_type" | "harga" | "ppn" | "total" | "keterangan";
const KOLOM: { id: Kolom; label: string; kanan?: boolean; w: string }[] = [
  { id: "no_sp", label: "No SP", w: "90px" }, { id: "tgl_datang", label: "Tgl Datang", w: "92px" }, { id: "kode_toko", label: "Kode Toko", w: "78px" },
  { id: "alokasi", label: "Alokasi", w: "190px" }, { id: "nama", label: "Nama Barang", w: "230px" }, { id: "qty", label: "Qty", kanan: true, w: "64px" },
  { id: "supplier", label: "Nama Supplier", w: "180px" }, { id: "lokasi_kirim", label: "Lokasi Kirim", w: "92px" }, { id: "tgl_btb", label: "Tgl BTB", w: "92px" },
  { id: "nomor_btb", label: "No BTB", w: "86px" }, { id: "serial_number", label: "Serial Number", w: "170px" }, { id: "kode_barang", label: "Kode Barang", w: "84px" },
  { id: "kode_type", label: "Kode Type", w: "78px" }, { id: "harga", label: "Harga", kanan: true, w: "110px" }, { id: "ppn", label: "PPN", kanan: true, w: "100px" },
  { id: "total", label: "Total", kanan: true, w: "112px" }, { id: "keterangan", label: "Keterangan", w: "240px" },
];
const rp = (n: number) => n.toLocaleString("id-ID", { maximumFractionDigits: 2 });
const tgl = (d: string | null) => (d ? tglPendekWib(`${d}T00:00:00+07:00`).replace(/\s\d{2}[.:]\d{2}$/, "") : "—");
const hariIni = () => new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10);
const awalBulanLalu = () => { const d = new Date(Date.now() + 7 * 3600_000); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 10); };
const nilaiKolom = (b: Baris, k: Kolom): string => {
  switch (k) {
    case "tgl_datang": case "tgl_btb": return b.tanggal_btb ? `${b.tanggal_btb} ${tgl(b.tanggal_btb)}` : "";
    case "kode_toko": return b.kode_toko ?? "";
    case "qty": case "harga": case "ppn": case "total": return String(b[k]);
    default: return String(b[k] ?? "");
  }
};
// pdfjs-dist tidak boleh ikut graf SSR (modul Node `canvas`) → tombol unggah dimuat di browser saja
const TombolUnggahBTB = dynamic(() => import("@/components/btb/TombolUnggahBTB"), { ssr: false,
  loading: () => <span className="rounded-xl bg-brand-500/50 px-4 py-2 text-[13px] font-semibold text-white">Unggah PDF BTB</span> });
type Pratinjau = BTB & { file: string; sudah_ada?: boolean; kode_toko?: string | null; alokasi?: string; alokasi_dicek?: boolean; sn?: string };
const PER_HAL = 100;

export default function RekapBTBPage() {
  const [dari, setDari] = useState(awalBulanLalu());
  const [sampai, setSampai] = useState(hariIni());
  const [data, setData] = useState<{ baris: Baris[]; tanpa_tanggal: number } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [pra, setPra] = useState<{ dok: Pratinjau[]; gagal: { file: string; pesan: string }[] } | null>(null);
  const [draft, setDraft] = useState<Partial<Record<Kolom, string>>>({});
  const [filter, setFilter] = useState<Partial<Record<Kolom, string>>>({});
  const [perluDicek, setPerluDicek] = useState(false);
  const [hal, setHal] = useState(1);
  const [ubah, setUbah] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/btb?dari=${dari}&sampai=${sampai}`, { cache: "no-store" }); const j = await r.json().catch(() => ({}));
    if (!r.ok) { setError(j.error ?? "Gagal memuat rekap BTB."); return; }
    setError(""); setData(j);
  }, [dari, sampai]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { const t = setTimeout(() => { setFilter(draft); setHal(1); }, 250); return () => clearTimeout(t); }, [draft]);
  const terapkan = (f: Partial<Record<Kolom, string>>) => { setDraft(f); setFilter(f); setHal(1); };

  const baris = useMemo(() => (data?.baris ?? []).filter((b) => (!perluDicek || !b.alokasi_dicek) && cocokSemua<Kolom>((k) => nilaiKolom(b, k), filter)), [data, filter, perluDicek]);
  const nBtb = useMemo(() => new Set(baris.map((b) => b.nomor_btb)).size, [baris]);
  const nDicek = useMemo(() => new Set((data?.baris ?? []).filter((b) => !b.alokasi_dicek).map((b) => b.nomor_btb)).size, [data]);
  const totalNilai = useMemo(() => baris.reduce((s, b) => s + b.total, 0), [baris]);
  const halaman = baris.slice((hal - 1) * PER_HAL, hal * PER_HAL), nHal = Math.max(1, Math.ceil(baris.length / PER_HAL));

  // ── unggah PDF (dibaca di TombolUnggahBTB) → pratinjau ke server ──
  const terimaHasil = async ({ dok, gagal }: HasilBaca) => {
    try {
      // Nomor BTB kembar di antara file yang dipilih → ambil yang pertama
      const lihat = new Set<string>(), unik = dok.filter((d) => !lihat.has(d.nomor_btb) && !!lihat.add(d.nomor_btb));
      if (unik.length) {
        const r = await fetch("/api/btb", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aksi: "pratinjau", dok: unik.map((d) => ({ nomor_btb: d.nomor_btb, keterangan: d.keterangan })) }) });
        const j = await r.json().catch(() => null);
        if (!r.ok) { setError(j?.error ?? "Gagal memeriksa BTB."); return; }
        (j as { nomor_btb: string; sudah_ada: boolean; kode_toko: string | null; alokasi: string; alokasi_dicek: boolean; sn: string }[]).forEach((x, i) => Object.assign(unik[i], x));
      }
      setPra({ dok: unik as Pratinjau[], gagal });
    } finally { setBusy(false); }
  };
  const simpan = async () => {
    if (!pra) return;
    const baru = pra.dok.filter((d) => !d.sudah_ada && d.items.length);
    setBusy(true);
    try {
      const r = await fetch("/api/btb", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aksi: "simpan", dok: baru.map((d) => ({
        nomor_btb: d.nomor_btb, tanggal_btb: d.tanggal_btb, nomor_sp: d.nomor_sp, no_sp: d.no_sp, supplier: d.supplier, kode_supplier: d.kode_supplier, nomor_sj: d.nomor_sj,
        keterangan: d.keterangan, grand_total: d.grand_total, dibuat_ppsp: d.dibuat_ppsp, nama_file: d.file, items: d.items })) }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setError(j.error ?? "Gagal menyimpan BTB."); return; }
      setPra(null);
      setNotice(`${j.disimpan.length} BTB tersimpan (${j.baris} baris barang)${j.dilewati.length ? ` · ${j.dilewati.length} sudah ada, dilewati` : ""}.`);
      await load();
    } finally { setBusy(false); }
  };

  const ekspor = async () => {
    const XLSX = await import("xlsx");
    // tanggal sebagai nomor seri Excel + format dd/mm/yyyy (objek Date SheetJS bisa bergeser detik di zona Asia)
    const d = (s: string | null) => (s ? (Date.parse(`${s}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86_400_000 : "");
    const aoa: unknown[][] = [[`REKAP BARANG DATANG ${sampai.slice(0, 4)}`], [`Periode Tgl BTB ${tgl(dari)} – ${tgl(sampai)}${filterAktif(filter) || perluDicek ? " (tersaring)" : ""}`], [], [],
      ["NO SP", "TGL DATANG", "KODE TOKO", "ALOKASI", "NAMA BARANG", "QTY", "NAMA SUPPLIER", "LOKASI KIRIM", "TGL BTB", "NO BTB", "SERIAL NUMBER", "KODE BARANG", "KODE TYPE", "HARGA", "PPN", "TOTAL", "KETERANGAN"],
      ...baris.map((b) => [b.no_sp, d(b.tanggal_btb), b.kode_toko ?? "", b.alokasi, b.nama, b.qty, b.supplier, b.lokasi_kirim, d(b.tanggal_btb), b.nomor_btb,
        b.serial_number, b.kode_barang, b.kode_type, b.harga, b.ppn, b.total, b.keterangan])];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    for (let r = 5; r < aoa.length; r++) for (const c of [1, 8]) { const sel = ws[XLSX.utils.encode_cell({ r, c })]; if (sel && sel.t === "n") sel.z = "dd/mm/yyyy"; }
    ws["!cols"] = [10, 12, 10, 32, 40, 7, 30, 13, 12, 11, 30, 12, 10, 14, 13, 14, 40].map((w) => ({ wch: w }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, "Rekap BTB");
    XLSX.writeFile(wb, `Rekap-BTB-${dari.replace(/-/g, "")}-${sampai.replace(/-/g, "")}.xlsx`);
  };

  const dokUbah = ubah ? (data?.baris ?? []).filter((b) => b.nomor_btb === ubah) : [];
  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Rekap BTB" />
        <main className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-heading">Rekap BTB — Barang Datang</h1>
              <p className="mt-0.5 max-w-3xl text-xs text-dim">Unggah PDF <b>Bukti Terima Barang</b> cetakan PPSP (boleh banyak sekaligus) — direkap otomatis per barang, lengkap dengan atas nama
                (alokasi) dari Keterangan. Bukan BTB Web Tracking. PDF hanya dibaca di browser; yang disimpan hanya isinya.</p>
            </div>
            <TombolUnggahBTB busy={busy} onMulai={() => { setError(""); setNotice(""); setBusy(true); }} onHasil={terimaHasil} />
          </div>
          {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}
          {notice && <p role="status" data-testid="notice" className="rounded-xl border border-brand-500/30 bg-brand-50 px-4 py-2.5 text-[13px] text-brand-700">{notice}</p>}

          {pra && (
            <section className="rounded-2xl border border-brand-500/40 bg-panel" data-testid="pratinjau">
              <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
                <h2 className="text-[15px] font-semibold text-heading">Pratinjau unggahan</h2>
                <span className="text-[12px] text-muted">{pra.dok.filter((d) => !d.sudah_ada).length} BTB baru · {pra.dok.filter((d) => d.sudah_ada).length} sudah ada (dilewati){pra.gagal.length ? ` · ${pra.gagal.length} file gagal` : ""}</span>
                <div className="ml-auto flex gap-2">
                  <button onClick={() => setPra(null)} className="rounded-xl border border-line px-3 py-1.5 text-[12px] font-semibold text-body hover:bg-field">Batal</button>
                  <button onClick={simpan} disabled={busy || !pra.dok.some((d) => !d.sudah_ada && d.items.length)} data-testid="simpan-btb"
                    className="rounded-xl bg-brand-500 px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40">Simpan {pra.dok.filter((d) => !d.sudah_ada && d.items.length).length} BTB</button>
                </div>
              </div>
              <div className="max-h-[360px] overflow-y-auto">
                <table className="w-full text-[12px]">
                  <thead className="sticky top-0 bg-panel"><tr className="border-b border-line text-left text-[10px] font-semibold uppercase tracking-wider text-dim">
                    <th className="px-5 py-2">No BTB</th><th className="px-3 py-2">Tgl BTB</th><th className="px-3 py-2">Supplier</th><th className="px-3 py-2">Barang</th><th className="px-3 py-2">Alokasi</th><th className="px-3 py-2">Status</th>
                  </tr></thead>
                  <tbody>
                    {pra.dok.map((d) => (
                      <tr key={d.nomor_btb} data-pra={d.nomor_btb} className={`border-b border-line align-top ${d.sudah_ada ? "opacity-60" : ""}`}>
                        <td className="px-5 py-2 font-mono font-semibold text-heading">{d.nomor_btb}<span className="block font-sans text-[10px] font-normal text-dim">{d.file}</span></td>
                        <td className="whitespace-nowrap px-3 py-2 text-body">{tgl(d.tanggal_btb)}</td>
                        <td className="px-3 py-2 text-body">{d.supplier}</td>
                        <td className="px-3 py-2 text-body">{d.items.length} baris<span className="block text-[10px] text-dim">{d.items.slice(0, 2).map((x) => x.nama).join(", ")}{d.items.length > 2 ? "…" : ""}</span></td>
                        <td className="px-3 py-2">{d.kode_toko ? <><b className="font-mono text-heading">{d.kode_toko}</b> <span className="text-body">{d.alokasi}</span></>
                          : <span className="text-warning-700" title="Tidak ada kode toko di Keterangan — bisa diubah setelah disimpan">{d.alokasi || "—"} · perlu dicek</span>}
                          {d.sn && <span className="block text-[10px] text-dim">SN {d.sn}</span>}</td>
                        <td className="px-3 py-2 text-[11px]">{d.sudah_ada ? <span className="text-dim">Sudah ada — dilewati</span>
                          : d.peringatan.length ? <span className="text-warning-700">⚠ {d.peringatan.join(" ")}</span> : <span className="text-success-700">Baru</span>}</td>
                      </tr>))}
                    {pra.gagal.map((g) => <tr key={g.file} className="border-b border-line"><td colSpan={6} className="px-5 py-2 text-[12px] text-danger-700">✗ {g.file}: {g.pesan}</td></tr>)}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-line bg-panel">
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3 text-[12px]">
              <label className="flex items-center gap-1.5 text-muted">Tgl BTB
                <input type="date" value={dari} max={sampai} onChange={(e) => setDari(e.target.value)} aria-label="Tgl BTB dari" className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[12px] text-body" /></label>
              <label className="flex items-center gap-1.5 text-muted">s/d
                <input type="date" value={sampai} min={dari} onChange={(e) => setSampai(e.target.value)} aria-label="Tgl BTB sampai" className="rounded-lg border border-line-strong bg-field px-2 py-1 text-[12px] text-body" /></label>
              <button onClick={() => { setPerluDicek((v) => !v); setHal(1); }} aria-pressed={perluDicek} data-testid="perlu-dicek"
                className={`rounded-lg px-3 py-1 font-semibold ${perluDicek ? "bg-warning-50 text-warning-700 ring-1 ring-warning/40" : "border border-line text-body hover:bg-field"}`}>Alokasi perlu dicek · {nDicek}</button>
              <span className="text-muted" data-testid="ringkas"><b className="text-heading">{rp(baris.length)}</b> baris · {rp(nBtb)} BTB · total Rp {rp(totalNilai)}</span>
              {Object.entries(filter).filter(([, v]) => v?.trim()).map(([k, v]) => (
                <span key={k} data-testid="chip-kolom" className="flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[11px] text-cyan-300">
                  <b className="uppercase tracking-wide">{KOLOM.find((c) => c.id === k)?.label}</b>: {v}
                  <button aria-label={`Hapus filter ${k}`} onClick={() => terapkan({ ...filter, [k]: "" })} className="ml-0.5 opacity-70 hover:opacity-100">✕</button></span>))}
              <div className="ml-auto flex gap-2">
                <button onClick={load} className="rounded-xl border border-line px-3 py-1.5 font-semibold text-body hover:bg-field">Muat ulang</button>
                <button onClick={ekspor} disabled={!baris.length} data-testid="ekspor-btb" className="rounded-xl border border-line px-3 py-1.5 font-semibold text-body hover:bg-field disabled:opacity-40">Ekspor Excel</button>
              </div>
            </div>
            {!!data?.tanpa_tanggal && <p className="border-b border-line px-5 py-2 text-[11px] text-warning-700">{data.tanpa_tanggal} BTB tanpa Tanggal BTB tidak masuk rentang tanggal mana pun.</p>}
            <div className="overflow-x-auto">
              <table className="text-[12px]" style={{ minWidth: "100%", tableLayout: "fixed", width: KOLOM.reduce((s, c) => s + parseInt(c.w), 0) }} data-testid="tabel-btb">
                <colgroup>{KOLOM.map((c) => <col key={c.id} style={{ width: c.w }} />)}</colgroup>
                <thead>
                  <tr className="border-b border-line text-left text-[10px] font-semibold uppercase tracking-wider text-dim">
                    {KOLOM.map((c) => <th key={c.id} className={`px-2 pt-2 ${c.kanan ? "text-right" : ""}`}>{c.label}</th>)}
                  </tr>
                  <tr className="border-b border-line">
                    {KOLOM.map((c) => (
                      <th key={c.id} className="px-1.5 pb-2 pt-1">
                        <input value={draft[c.id] ?? ""} placeholder={c.label} aria-label={`Filter ${c.label}`}
                          onChange={(e) => setDraft((d) => ({ ...d, [c.id]: e.target.value }))}
                          onKeyDown={(e) => { if (e.key === "Enter") terapkan({ ...draft, [c.id]: e.currentTarget.value }); if (e.key === "Escape") terapkan({ ...draft, [c.id]: "" }); }}
                          className={`w-full min-w-0 rounded-md border px-2 py-1 text-[11px] font-normal normal-case text-body placeholder:text-dim focus:outline-none focus:border-cyan-500/50 ${filter[c.id]?.trim() ? "border-cyan-500/40 bg-cyan-500/10" : "border-line bg-field"}`} />
                      </th>))}
                  </tr>
                </thead>
                <tbody>
                  {!data ? <tr><td colSpan={KOLOM.length} className="px-5 py-8 text-dim">Memuat…</td></tr>
                    : !halaman.length ? <tr><td colSpan={KOLOM.length} className="px-5 py-8 text-dim">{data.baris.length ? "Tidak ada yang cocok dengan filter." : "Belum ada BTB pada rentang ini — unggah PDF BTB."}</td></tr>
                    : halaman.map((b) => (
                      <tr key={`${b.nomor_btb}-${b.no}`} data-btb={b.nomor_btb} data-no={b.no} onClick={() => setUbah(b.nomor_btb)} title="Klik untuk mengubah alokasi / lokasi kirim / serial number"
                        className="cursor-pointer border-b border-line align-top hover:bg-field/40">
                        <td className="truncate px-2 py-1.5 font-mono text-body">{b.no_sp}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-body">{tgl(b.tanggal_btb)}</td>
                        <td className="px-2 py-1.5 font-mono font-semibold text-heading">{b.kode_toko ?? ""}</td>
                        <td className="px-2 py-1.5 text-body">{b.alokasi || "—"}{!b.alokasi_dicek && <span className="ml-1 rounded bg-warning-50 px-1 text-[10px] font-semibold text-warning-700" data-testid="badge-dicek">perlu dicek</span>}</td>
                        <td className="px-2 py-1.5 text-heading">{b.nama}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-body">{rp(b.qty)}</td>
                        <td className="px-2 py-1.5 text-body">{b.supplier}</td>
                        <td className="px-2 py-1.5 text-body">{b.lokasi_kirim}</td>
                        <td className="whitespace-nowrap px-2 py-1.5 text-body">{tgl(b.tanggal_btb)}</td>
                        <td className="px-2 py-1.5 font-mono text-body">{b.nomor_btb}</td>
                        <td className="break-all px-2 py-1.5 font-mono text-[11px] text-body">{b.serial_number}</td>
                        <td className="px-2 py-1.5 font-mono text-muted">{b.kode_barang}</td>
                        <td className="px-2 py-1.5 font-mono text-muted">{b.kode_type}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-body">{rp(b.harga)}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums text-body">{rp(b.ppn)}</td>
                        <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-heading">{rp(b.total)}</td>
                        <td className="px-2 py-1.5 text-[11px] text-muted">{b.keterangan}</td>
                      </tr>))}
                </tbody>
              </table>
            </div>
            {nHal > 1 && (
              <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-2 text-[12px] text-muted">
                <button disabled={hal <= 1} onClick={() => setHal((h) => h - 1)} className="rounded-lg border border-line px-2 py-0.5 disabled:opacity-30">‹</button>
                <span data-testid="halaman">{hal} / {nHal}</span>
                <button disabled={hal >= nHal} onClick={() => setHal((h) => h + 1)} className="rounded-lg border border-line px-2 py-0.5 disabled:opacity-30">›</button>
              </div>)}
          </section>
          {ubah && dokUbah.length > 0 && <UbahBTB baris={dokUbah} onTutup={() => setUbah(null)} onSelesai={async (pesan) => { setUbah(null); setNotice(pesan); await load(); }} />}
        </main>
      </div>
    </div>
  );
}

function UbahBTB({ baris, onTutup, onSelesai }: { baris: Baris[]; onTutup: () => void; onSelesai: (pesan: string) => Promise<void> }) {
  const d = baris[0];
  const { tujuan } = useMasterTujuan();
  const opsi = useMemo(() => tujuan.map((t) => ({ value: t.kode, label: `${t.kode} — ${t.nama}` })), [tujuan]);
  const [alokasi, setAlokasi] = useState(d.kode_toko ?? d.alokasi);
  const [lokasi, setLokasi] = useState(d.lokasi_kirim);
  const [sn, setSn] = useState<Record<number, string>>(Object.fromEntries(baris.map((b) => [b.no, b.serial_number])));
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const kirim = async (body: Record<string, unknown>) => {
    setBusy(true); setErr("");
    try {
      const r = await fetch("/api/btb", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(j.error ?? "Gagal menyimpan."); return false; }
      return true;
    } finally { setBusy(false); }
  };
  const simpan = async () => {
    const master = tujuan.find((t) => t.kode.toUpperCase() === alokasi.trim().toUpperCase());
    const ok = await kirim({ aksi: "ubah", nomor_btb: d.nomor_btb, ...(master ? { kode_toko: master.kode } : { kode_toko: null, alokasi }), lokasi_kirim: lokasi,
      sn: baris.map((b) => ({ no: b.no, serial_number: sn[b.no] ?? "" })) });
    if (ok) await onSelesai(`BTB ${d.nomor_btb} diperbarui.`);
  };
  const hapus = async () => {
    if (!window.confirm(`Hapus BTB ${d.nomor_btb} (${baris.length} baris barang) dari rekap?\nBisa diunggah ulang dari PDF-nya.`)) return;
    if (await kirim({ aksi: "hapus", nomor_btb: d.nomor_btb })) await onSelesai(`BTB ${d.nomor_btb} dihapus.`);
  };
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-6" role="dialog" aria-modal="true" aria-label={`Ubah BTB ${d.nomor_btb}`} data-testid="ubah-btb">
      <div className="w-full max-w-3xl rounded-2xl border border-line bg-panel shadow-xl">
        <div className="flex items-start gap-3 border-b border-line px-5 py-3">
          <div><h2 className="text-[15px] font-semibold text-heading">BTB {d.nomor_btb}</h2>
            <p className="text-[12px] text-dim">{tgl(d.tanggal_btb)} · SP {d.nomor_sp} · {d.supplier}{d.kode_supplier ? ` [${d.kode_supplier}]` : ""} · total Rp {rp(d.grand_total ?? 0)}</p>
            <p className="text-[11px] text-dim">Diunggah {d.diunggah_oleh} · {tglPendekWib(d.diunggah_at)}{d.diubah_oleh ? ` · diubah ${d.diubah_oleh} · ${tglPendekWib(d.diubah_at)}` : ""} · {d.nama_file}</p></div>
          <button onClick={onTutup} aria-label="Tutup" className="ml-auto text-muted hover:text-heading">✕</button>
        </div>
        <div className="space-y-4 px-5 py-4 text-[12px]">
          <p className="rounded-lg bg-field/60 px-3 py-2 text-muted">Keterangan: <span className="text-body">{d.keterangan || "—"}</span></p>
          <div className="grid gap-3 sm:grid-cols-[1fr_160px]">
            <label className="flex flex-col gap-1 text-muted">Alokasi (atas nama) — pilih Master Tujuan atau ketik bebas
              <div data-testid="pilih-alokasi"><SearchableDropdown options={opsi} value={alokasi} onChange={setAlokasi} placeholder="Pilih / ketik alokasi" allowCustom /></div></label>
            <label className="flex flex-col gap-1 text-muted">Lokasi kirim
              <input value={lokasi} onChange={(e) => setLokasi(e.target.value)} aria-label="Lokasi kirim" className="rounded-lg border border-line-strong bg-field px-2 py-1.5 text-[13px] text-body" /></label>
          </div>
          <table className="w-full">
            <thead><tr className="border-b border-line text-left text-[10px] font-semibold uppercase tracking-wider text-dim"><th className="py-1.5">No</th><th className="py-1.5">Barang</th><th className="py-1.5 text-right">Qty</th><th className="py-1.5 pl-3">Serial Number</th></tr></thead>
            <tbody>{baris.map((b) => (
              <Fragment key={b.no}><tr className="border-b border-line">
                <td className="py-1.5 text-dim">{b.no}</td><td className="py-1.5 text-heading">{b.nama}</td><td className="py-1.5 text-right tabular-nums text-body">{rp(b.qty)} {b.satuan}</td>
                <td className="py-1.5 pl-3"><input value={sn[b.no] ?? ""} onChange={(e) => setSn((s) => ({ ...s, [b.no]: e.target.value }))} aria-label={`Serial number baris ${b.no}`}
                  className="w-full rounded-lg border border-line-strong bg-field px-2 py-1 font-mono text-[12px] text-body" /></td>
              </tr></Fragment>))}</tbody>
          </table>
          {err && <p role="alert" className="rounded-lg border border-danger/30 bg-danger-50 px-3 py-2 text-danger-700">{err}</p>}
        </div>
        <div className="flex items-center gap-2 border-t border-line px-5 py-3">
          <button onClick={hapus} disabled={busy} className="rounded-xl px-3 py-1.5 text-[12px] font-semibold text-danger-700 hover:bg-danger-50">Hapus BTB</button>
          <button onClick={onTutup} className="ml-auto rounded-xl border border-line px-3 py-1.5 text-[12px] font-semibold text-body hover:bg-field">Batal</button>
          <button onClick={simpan} disabled={busy || !alokasi.trim() || !lokasi.trim()} data-testid="simpan-ubah" className="rounded-xl bg-brand-500 px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40">Simpan</button>
        </div>
      </div>
    </div>
  );
}
