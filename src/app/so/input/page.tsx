"use client";

// Stock Opname — isi hasil (ROADMAP 10c). Cara cepat dari KKSO kertas: ketik kode aset → Enter → tekan
// B / H / R / S / M / D. Setiap perubahan langsung tersimpan. AT Lebih dicatat di bagian bawah.

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { FISIK_LABEL, FISIK_STATUS, type FisikStatus, rasioNilai } from "@/lib/fisik";
import { GUDANG_WARNA_KELAS, type SoAtLebihRow, type SoItemRow, type SoRingkasan, urutKKSO } from "@/lib/stockOpname";

interface Sesi { id: string; nomor: string; gudang: string; jenis_filter: string[]; tanggal: string; petugas: string; catatan: string; status: string; finished_by: string | null; finished_at: string | null }
interface Data { sesi: Sesi; items: SoItemRow[]; at_lebih: SoAtLebihRow[]; ringkasan: SoRingkasan }

const HASIL_CLS: Record<FisikStatus, string> = {
  baik: "bg-success-50 text-success-700 border-success/40", mutasi: "bg-brand-50 text-brand-700 border-brand-500/40",
  hilang: "bg-danger-50 text-danger-700 border-danger/50", rusak: "bg-orange-50 text-orange-700 border-orange-500/40",
  service: "bg-warning-50 text-warning-700 border-warning/40", dipinjam: "bg-plum-50 text-plum-700 border-plum-500/40",
};
const KEY: Record<string, FisikStatus> = { b: "baik", m: "mutasi", h: "hilang", r: "rusak", s: "service", d: "dipinjam" };
const PAGE = 100;
const waktu = (iso: string) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })
  .format(new Date(iso)).replace(":", ".");
type Filter = "all" | "kosong" | FisikStatus;

export default function Page() {
  return <Suspense fallback={null}><InputSO /></Suspense>;
}

function InputSO() {
  const id = useSearchParams().get("id") ?? "";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rowErr, setRowErr] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [aktif, setAktif] = useState<string | null>(null);
  const [selesaiOpen, setSelesaiOpen] = useState(false);
  const [pinjamFor, setPinjamFor] = useState<string | null>(null); // baris yang sedang diisi peminjamnya (hasil D)
  const cariRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/so?id=${encodeURIComponent(id)}`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (res.ok) { setData(json); setError(""); } else setError(json.error ?? "Gagal memuat stock opname.");
  }, [id]);
  useEffect(() => { if (id) load(); }, [id, load]);

  const terkunci = data?.sesi.status !== "berjalan";

  const simpan = useCallback(async (kode: string, patch: Partial<Pick<SoItemRow, "hasil" | "lokasi" | "peminjam" | "keterangan">>) => {
    if (!data || terkunci) return;
    const prev = data.items.find((i) => i.kode_asset === kode);
    // optimistis
    setData((d) => d && { ...d, items: d.items.map((i) => i.kode_asset === kode ? { ...i, ...patch } : i) });
    const res = await fetch("/api/so", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, kode_asset: kode, ...patch }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setRowErr((e) => ({ ...e, [kode]: json.error ?? "Gagal menyimpan." }));
      if (prev) setData((d) => d && { ...d, items: d.items.map((i) => i.kode_asset === kode ? prev : i) });
      return;
    }
    setRowErr((e) => { const n = { ...e }; delete n[kode]; return n; });
    setData((d) => d && { ...d, items: d.items.map((i) => i.kode_asset === kode ? { ...i, ...json } : i) });
  }, [data, id, terkunci]);

  const setHasil = useCallback((it: SoItemRow, h: FisikStatus) => {
    const next = it.hasil === h ? null : h;
    if (next === "dipinjam" && !it.peminjam.trim()) {
      // D wajib ada peminjamnya → tampilkan isian di baris itu; disimpan saat peminjam diisi.
      setPinjamFor(it.kode_asset);
      setTimeout(() => (document.querySelector(`[data-pinjam="${CSS.escape(it.kode_asset)}"]`) as HTMLInputElement | null)?.focus(), 0);
      return;
    }
    if (pinjamFor === it.kode_asset) setPinjamFor(null);
    simpan(it.kode_asset, { hasil: next });
  }, [simpan, pinjamFor]);

  // Urutan sama dengan KKSO: jenis → merk → gudang → kode terbesar dulu.
  const items = useMemo(() => urutKKSO(data?.items ?? []), [data?.items]);
  // Keterangan last update: baris yang paling akhir diisi.
  const terakhir = useMemo(() => items.reduce<SoItemRow | null>((a, i) => (i.diisi_at && (!a || i.diisi_at > (a.diisi_at ?? "")) ? i : a), null), [items]);
  const ring = useMemo(() => {
    const r = { terisi: 0, per: Object.fromEntries(FISIK_STATUS.map((s) => [s, 0])) as Record<FisikStatus, number> };
    for (const i of items) if (i.hasil) { r.terisi++; r.per[i.hasil]++; }
    return r;
  }, [items]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((i) =>
      (filter === "all" || (filter === "kosong" ? !i.hasil : i.hasil === filter)) &&
      (!s || [i.kode_asset, i.deskripsi, i.lokasi, i.jenis].some((v) => v.toLowerCase().includes(s))));
  }, [items, filter, q]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE);
  useEffect(() => { setPage(1); }, [filter, q]);

  // Enter di kotak cari: kode persis → baris aktif (lalu tekan huruf B/H/R/S/M/D).
  const onCariEnter = () => {
    const k = q.trim().toUpperCase();
    const hit = items.find((i) => i.kode_asset.toUpperCase() === k);
    if (!hit) { setNotice(`Kode ${k} tidak ada di daftar SO ini. Bila fisiknya ada, catat sebagai AT Lebih.`); return; }
    setNotice("");
    setAktif(hit.kode_asset);
    setTimeout(() => document.querySelector(`[data-kode="${CSS.escape(hit.kode_asset)}"]`)?.scrollIntoView({ block: "center", inline: "nearest" }), 0);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!aktif || terkunci || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement;
      if (t !== cariRef.current && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      const h = KEY[e.key.toLowerCase()];
      const it = items.find((i) => i.kode_asset === aktif);
      if (!h || !it) return;
      e.preventDefault();
      if (it.hasil !== h) setHasil(it, h);
      setQ(""); setAktif(null);
      // D tanpa peminjam: fokus pindah ke isian peminjam di baris itu, bukan ke kotak cari.
      if (!(h === "dipinjam" && !it.peminjam.trim())) cariRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [aktif, items, setHasil, terkunci]);

  const aksi = async (body: Record<string, unknown>) => {
    setError(""); setNotice("");
    const res = await fetch("/api/so", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...body }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ?? "Gagal."); return null; }
    await load();
    return json;
  };

  if (!id) return null;
  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Stock Opname" />
        <main className="flex-1 overflow-y-auto overflow-x-hidden px-6 py-5 space-y-4">
          {!data ? <p className="py-10 text-center text-[13px] text-dim">{error || "Memuat…"}</p> : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <Link href="/so" className="text-[12px] font-semibold text-brand-700">← Daftar stock opname</Link>
                  <h1 className="mt-1 font-mono text-[20px] font-bold text-heading">{data.sesi.nomor}</h1>
                  <p className="text-[13px] text-muted">
                    {data.sesi.gudang === "SEMUA" ? "Semua gudang" : data.sesi.gudang}
                    {data.sesi.jenis_filter.length > 0 && <> · <b className="text-brand-700">{data.sesi.jenis_filter.join(", ")}</b></>}
                    {" · "}{data.sesi.tanggal}{data.sesi.petugas ? ` · ${data.sesi.petugas}` : ""}
                    {terkunci && <> · <b className="capitalize text-body">{data.sesi.status}</b>{data.sesi.finished_by ? ` oleh ${data.sesi.finished_by}` : ""}</>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link href={`/so/cetak?id=${id}&jenis=kkso`} target="_blank" className="rounded-xl border border-line-strong px-3.5 py-2 text-[13px] font-semibold text-muted hover:text-heading">Cetak KKSO</Link>
                  {data.sesi.status === "selesai" && <Link href={`/so/cetak?id=${id}&jenis=laporan`} target="_blank" className="rounded-xl border border-line-strong px-3.5 py-2 text-[13px] font-semibold text-muted hover:text-heading">Laporan SO</Link>}
                  {!terkunci && (
                    <>
                      <button onClick={async () => {
                        const n = items.length - ring.terisi;
                        if (n === 0 || !window.confirm(`Tandai ${n} aset yang belum diisi sebagai B (Baik)? Pastikan aset yang hilang/rusak/dll sudah ditandai.`)) return;
                        const r = await aksi({ aksi: "isi_sisa_baik" }); if (r) setNotice(`${r.diisi} aset ditandai Baik.`);
                      }} className="rounded-xl border border-line-strong px-3.5 py-2 text-[13px] font-semibold text-muted hover:text-heading">Sisa = Baik</button>
                      <button onClick={() => { if (window.confirm("Batalkan stock opname ini? Hasil yang sudah diisi tidak diterapkan ke Data Fisik.")) aksi({ aksi: "batal" }); }}
                        className="rounded-xl border border-line-strong px-3.5 py-2 text-[13px] font-semibold text-muted hover:text-danger-700">Batalkan</button>
                      <button onClick={() => setSelesaiOpen(true)} className="rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg">Selesaikan SO</button>
                    </>
                  )}
                </div>
              </div>

              {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-3 text-[13px] text-danger-700">{error}</p>}
              {notice && <p role="status" className="rounded-xl border border-brand-500/30 bg-brand-50 px-4 py-2.5 text-[13px] text-brand-700">{notice}</p>}

              <div className="rounded-2xl border border-line bg-surface p-4">
                <div className="flex items-center gap-3">
                  <span className="h-2.5 flex-1 overflow-hidden rounded-full bg-panel">
                    <span className="block h-full rounded-full bg-brand-500 transition-all" style={{ width: `${items.length ? (ring.terisi / items.length) * 100 : 0}%` }} />
                  </span>
                  <span className="text-[13px] tabular-nums text-body"><b>{ring.terisi}</b> / {items.length} terisi</span>
                </div>
                {terakhir && (
                  <p className="mt-1.5 text-[12px] text-muted" data-testid="so-terakhir">
                    Terakhir diisi: <b className="text-body">{terakhir.diisi_oleh}</b> · {waktu(terakhir.diisi_at!)} · <span className="font-mono">{terakhir.kode_asset}</span>
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter hasil">
                  {(["all", "kosong", ...FISIK_STATUS] as Filter[]).map((f) => (
                    <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
                      className={`rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${filter === f ? "border-brand-500/50 bg-brand-50 text-brand-700" : "border-line text-muted hover:text-heading"}`}>
                      {f === "all" ? `Semua ${items.length}` : f === "kosong" ? `Belum diisi ${items.length - ring.terisi}` : `${FISIK_LABEL[f].kode} ${FISIK_LABEL[f].label} ${ring.per[f]}`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <input ref={cariRef} value={q} onChange={(e) => { setQ(e.target.value); setAktif(null); }}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onCariEnter(); } }}
                  placeholder="Ketik kode aset lalu Enter, kemudian tekan B / H / R / S / M / D" aria-label="Cari kode aset" autoFocus
                  className="min-w-[320px] flex-1 rounded-lg border border-line-strong bg-field px-3 py-2 font-mono text-[13px] text-body placeholder:font-sans placeholder:text-dim" />
                {aktif && <span className="text-[12px] text-brand-700">Aktif: <b className="font-mono">{aktif}</b> — tekan B / H / R / S / M / D</span>}
              </div>

              <section className="rounded-2xl border border-line bg-surface" aria-label="Daftar aset SO">
                <div className="grid grid-cols-[118px_48px_minmax(0,1fr)_86px_50px_226px_minmax(0,0.6fr)_minmax(0,0.7fr)] gap-3 border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-dim">
                  <span>Kode aset</span><span>Gudang</span><span>Deskripsi</span><span>Sebelum</span><span className="text-right">Rasio</span><span>Hasil</span><span>Lokasi</span><span>Keterangan</span>
                </div>
                <ul className="divide-y divide-line">
                  {shown.map((it) => {
                    const rasio = rasioNilai(it.biaya_perolehan, it.jumlah_tercatat);
                    return (
                      <li key={it.kode_asset} data-kode={it.kode_asset}
                        className={`grid grid-cols-[118px_48px_minmax(0,1fr)_86px_50px_226px_minmax(0,0.6fr)_minmax(0,0.7fr)] items-center gap-3 px-4 py-1.5 ${aktif === it.kode_asset ? "bg-brand-50 ring-2 ring-inset ring-brand-500/50" : ""}`}>
                        <span className="font-mono text-[12px] font-semibold text-heading">{it.kode_asset}</span>
                        <span className={`text-[11px] font-bold ${GUDANG_WARNA_KELAS[it.gudang] ?? "text-muted"}`}>{it.gudang}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12px] text-body" title={it.deskripsi}>{it.deskripsi}</span>
                          {rowErr[it.kode_asset] && <span className="block text-[11px] text-danger-700">{rowErr[it.kode_asset]}</span>}
                          {it.hasil && it.diisi_at && <span className="block text-[10px] text-dim" title="Terakhir diisi">diisi {it.diisi_oleh} · {waktu(it.diisi_at)}</span>}
                          {it.hasil === "dipinjam" && pinjamFor !== it.kode_asset && (
                            <button type="button" disabled={terkunci} onClick={() => setPinjamFor(it.kode_asset)}
                              className="block truncate text-left text-[11px] text-plum-700" title="Ubah peminjam">→ {it.peminjam}</button>
                          )}
                          {pinjamFor === it.kode_asset && (
                            <span className="mt-1 flex items-center gap-1">
                              <input data-pinjam={it.kode_asset} defaultValue={it.peminjam} maxLength={150} placeholder="Peminjam (toko / departemen) lalu Enter"
                                aria-label={`Peminjam ${it.kode_asset}`}
                                onKeyDown={(e) => {
                                  if (e.key === "Escape") setPinjamFor(null);
                                  if (e.key === "Enter") {
                                    const v = (e.target as HTMLInputElement).value.trim();
                                    if (v) { simpan(it.kode_asset, { hasil: "dipinjam", peminjam: v }); setPinjamFor(null); }
                                  }
                                }}
                                className="min-w-0 flex-1 rounded-md border border-plum-500/50 bg-field px-2 py-1 text-[12px] text-body" />
                              <button type="button" onClick={() => setPinjamFor(null)} className="text-[11px] text-dim">batal</button>
                            </span>
                          )}
                        </span>
                        <span className="text-[11px] text-dim">{FISIK_LABEL[it.status_awal ?? "belum"].label}</span>
                        <span className={`text-right font-mono text-[11px] ${rasio === 0 ? "font-semibold text-danger-700" : "text-muted"}`}>{rasio === null ? "—" : `${rasio}%`}</span>
                        <span className="flex gap-1">
                          {FISIK_STATUS.map((h) => (
                            <button key={h} type="button" disabled={terkunci} onClick={() => setHasil(it, h)} aria-pressed={it.hasil === h}
                              aria-label={`${FISIK_LABEL[h].label} ${it.kode_asset}`} title={FISIK_LABEL[h].label}
                              className={`h-7 w-8 rounded-md border font-mono text-[12px] font-bold transition-colors disabled:cursor-default ${it.hasil === h ? HASIL_CLS[h] : "border-line text-dim hover:text-heading"}`}>
                              {FISIK_LABEL[h].kode}
                            </button>
                          ))}
                        </span>
                        <input defaultValue={it.lokasi} disabled={terkunci} maxLength={100} aria-label={`Lokasi ${it.kode_asset}`} placeholder="—"
                          onBlur={(e) => { if (e.target.value.trim() !== it.lokasi) simpan(it.kode_asset, { lokasi: e.target.value }); }}
                          className="min-w-0 rounded-md border border-line bg-field px-2 py-1 text-[12px] text-body disabled:bg-transparent" />
                        <input defaultValue={it.keterangan} disabled={terkunci} maxLength={500} aria-label={`Keterangan ${it.kode_asset}`} placeholder="—"
                          onBlur={(e) => { if (e.target.value.trim() !== it.keterangan) simpan(it.kode_asset, { keterangan: e.target.value }); }}
                          className="min-w-0 rounded-md border border-line bg-field px-2 py-1 text-[12px] text-body disabled:bg-transparent" />
                      </li>
                    );
                  })}
                  {shown.length === 0 && <li className="px-4 py-8 text-center text-[13px] text-muted">Tidak ada aset yang cocok.</li>}
                </ul>
                <div className="flex items-center gap-2 border-t border-line px-4 py-2.5 text-[12px] text-muted">
                  <span>{filtered.length} aset</span>
                  <span className="ml-auto flex items-center gap-2">
                    <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-line px-2.5 py-1 disabled:opacity-40">‹</button>
                    <span className="tabular-nums">{page} / {pages}</span>
                    <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-line px-2.5 py-1 disabled:opacity-40">›</button>
                  </span>
                </div>
              </section>

              <AtLebih rows={data.at_lebih} terkunci={terkunci} onAksi={aksi} />
            </>
          )}
        </main>
      </div>
      {selesaiOpen && data && (
        <SelesaiModal kosong={items.length - ring.terisi} total={items.length} per={ring.per} atLebih={data.at_lebih.length}
          onClose={() => setSelesaiOpen(false)}
          onSelesai={async (izinkan) => { const r = await aksi({ aksi: "selesai", izinkan_kosong: izinkan }); setSelesaiOpen(false); if (r) setNotice("Stock opname selesai — Data Fisik sudah diperbarui."); }} />
      )}
    </div>
  );
}

function AtLebih({ rows, terkunci, onAksi }: { rows: SoAtLebihRow[]; terkunci: boolean; onAksi: (b: Record<string, unknown>) => Promise<unknown> }) {
  const kosong = { jenis: "", merk: "", serial_number: "", kode_label: "", kondisi: "baik", qty: 1, lokasi: "", keterangan: "" };
  const [f, setF] = useState(kosong);
  const inp = "min-w-0 rounded-md border border-line bg-field px-2 py-1.5 text-[12px] text-body";
  return (
    <section className="rounded-2xl border border-line bg-surface" aria-label="AT Lebih">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-[14px] font-bold text-heading">AT Lebih <span className="font-normal text-muted">— fisik ada di gudang, tidak ada di DAT ({rows.length})</span></h2>
      </div>
      {rows.length > 0 && (
        <ul className="divide-y divide-line">
          {rows.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-[12px]">
              <b className="text-heading">{a.jenis}</b><span className="text-body">{a.merk}</span>
              {a.serial_number && <span className="font-mono text-muted">SN {a.serial_number}</span>}
              {a.kode_label && <span className="font-mono text-muted">label {a.kode_label}</span>}
              <span className="text-muted">{a.qty} unit · {a.kondisi}</span>
              {a.lokasi && <span className="text-muted">@ {a.lokasi}</span>}
              {a.keterangan && <span className="text-dim">{a.keterangan}</span>}
              {!terkunci && <button onClick={() => onAksi({ aksi: "at_lebih_hapus", at_id: a.id })} className="ml-auto text-[12px] font-semibold text-danger-700">Hapus</button>}
            </li>
          ))}
        </ul>
      )}
      {!terkunci && (
        <form className="flex flex-wrap items-center gap-2 border-t border-line px-4 py-3"
          onSubmit={async (e) => { e.preventDefault(); if (!f.jenis.trim()) return; const r = await onAksi({ aksi: "at_lebih_tambah", ...f }); if (r) setF(kosong); }}>
          <input value={f.jenis} onChange={(e) => setF({ ...f, jenis: e.target.value })} placeholder="Jenis *" aria-label="Jenis AT Lebih" className={`${inp} w-36`} />
          <input value={f.merk} onChange={(e) => setF({ ...f, merk: e.target.value })} placeholder="Merk" aria-label="Merk AT Lebih" className={`${inp} w-28`} />
          <input value={f.serial_number} onChange={(e) => setF({ ...f, serial_number: e.target.value })} placeholder="SN" aria-label="SN AT Lebih" className={`${inp} w-32`} />
          <input value={f.kode_label} onChange={(e) => setF({ ...f, kode_label: e.target.value })} placeholder="Kode di label" aria-label="Kode label AT Lebih" className={`${inp} w-32`} />
          <select value={f.kondisi} onChange={(e) => setF({ ...f, kondisi: e.target.value })} aria-label="Kondisi AT Lebih" className={`${inp} w-24`}>
            <option value="baik">Baik</option><option value="rusak">Rusak</option><option value="service">Service</option>
          </select>
          <input type="number" min={1} value={f.qty} onChange={(e) => setF({ ...f, qty: Math.max(1, Number(e.target.value) || 1) })} aria-label="Qty AT Lebih" className={`${inp} w-16`} />
          <input value={f.lokasi} onChange={(e) => setF({ ...f, lokasi: e.target.value })} placeholder="Lokasi" aria-label="Lokasi AT Lebih" className={`${inp} w-28`} />
          <input value={f.keterangan} onChange={(e) => setF({ ...f, keterangan: e.target.value })} placeholder="Keterangan" aria-label="Keterangan AT Lebih" className={`${inp} min-w-[160px] flex-1`} />
          <button type="submit" disabled={!f.jenis.trim()} className="rounded-lg bg-brand-50 px-3 py-1.5 text-[12px] font-semibold text-brand-700 disabled:opacity-40">+ Tambah</button>
        </form>
      )}
    </section>
  );
}

function SelesaiModal({ kosong, total, per, atLebih, onClose, onSelesai }: {
  kosong: number; total: number; per: Record<FisikStatus, number>; atLebih: number; onClose: () => void; onSelesai: (izinkanKosong: boolean) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const go = async (izinkan: boolean) => { setBusy(true); await onSelesai(izinkan); setBusy(false); };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Selesaikan stock opname" className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <h3 className="text-[16px] font-bold text-heading">Selesaikan stock opname?</h3>
        <p className="mt-1 text-[13px] text-muted">Hasil diterapkan ke Data Fisik dan sesi dikunci.</p>
        <ul className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
          {FISIK_STATUS.map((s) => <li key={s} className="rounded-lg border border-line px-2 py-1.5"><b className="font-mono">{FISIK_LABEL[s].kode}</b> {FISIK_LABEL[s].label}: <b className="tabular-nums">{per[s]}</b></li>)}
        </ul>
        <p className="mt-2 text-[12px] text-muted">AT Lebih: {atLebih} baris · Total aset: {total}</p>
        {kosong > 0 && (
          <p className="mt-3 rounded-lg border border-warning/30 bg-warning-50 px-3 py-2 text-[12px] text-warning-700">
            <b>{kosong} aset belum diisi.</b> Bila tetap diselesaikan, Data Fisik aset itu tidak diubah (tetap status sebelumnya).
          </p>
        )}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button onClick={onClose} className="rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading">Kembali</button>
          <button onClick={() => go(kosong > 0)} disabled={busy}
            className="rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg disabled:opacity-50">
            {busy ? "Menyimpan…" : kosong > 0 ? `Selesaikan (${kosong} kosong dibiarkan)` : "Selesaikan"}
          </button>
        </div>
      </div>
    </div>
  );
}
