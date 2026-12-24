"use client";

// Data Fisik (ROADMAP 10a, ARCHITECTURE D-43) — kondisi fisik tiap kode aset DAT:
// Baik / Mutasi / Hilang / Rusak / Service / Dipinjam (+ lokasi di gudang, peminjam, keterangan).
// Data utama ke-3 di samping DAT (Oracle) dan LPP (Web Tracking). Stock opname & KKSO menyusul (10c).

import { useCallback, useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import FisikSummary from "@/components/fisik/FisikSummary";
import AtLebihFisik from "@/components/fisik/AtLebihFisik";
import { FISIK_LABEL, FISIK_STATUS, type FisikStatus, rasioNilai } from "@/lib/fisik";
import { todayWib } from "@/lib/dates";

interface Row {
  kode_asset: string; deskripsi: string; jenis: string; merk: string; gudang: string; tanggal_dokumen: string;
  biaya_perolehan: number; jumlah_tercatat: number; status: FisikStatus | null; lokasi: string; peminjam: string;
  dipinjam_sejak: string | null; keterangan: string; updated_by: string; updated_at: string | null;
}
type StatusFilter = FisikStatus | "belum" | "all";

const BADGE: Record<FisikStatus | "belum", string> = {
  baik: "bg-success-50 text-success-700 border-success/30",
  mutasi: "bg-brand-50 text-brand-700 border-brand-500/30",
  hilang: "bg-danger-50 text-danger-700 border-danger/40",
  rusak: "bg-orange-50 text-orange-700 border-orange-500/30",
  service: "bg-warning-50 text-warning-700 border-warning/30",
  dipinjam: "bg-plum-50 text-plum-700 border-plum-500/30",
  belum: "bg-panel text-dim border-line",
};
const PAGE = 100;

const waktu = (iso: string | null) => iso
  ? new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)).replace(":", ".")
  : "";

function FisikBadge({ status }: { status: FisikStatus | null }) {
  const k = status ?? "belum";
  return <span className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${BADGE[k]}`}>
    <b className="font-mono">{FISIK_LABEL[k].kode}</b> {FISIK_LABEL[k].label}
  </span>;
}

export default function DataFisikPage() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [luarDat, setLuarDat] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [ringkasanKey, setRingkasanKey] = useState(0); // muat ulang ringkasan setelah data fisik diubah
  const [status, setStatus] = useState<StatusFilter>("all");
  const [gudang, setGudang] = useState("all");
  const [jenis, setJenis] = useState("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [editKodes, setEditKodes] = useState<string[] | null>(null);
  const [detail, setDetail] = useState<Row | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/fisik", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal memuat Data Fisik.");
      setRows(json.rows); setLuarDat(json.di_luar_dat); setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat Data Fisik.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const base = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows ?? []).filter((r) =>
      (gudang === "all" || r.gudang === gudang) &&
      (jenis === "all" || r.jenis === jenis) &&
      (!q || [r.kode_asset, r.deskripsi, r.lokasi, r.peminjam, r.keterangan].some((v) => v.toLowerCase().includes(q))));
  }, [rows, gudang, jenis, search]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: base.length, belum: 0 };
    for (const s of FISIK_STATUS) c[s] = 0;
    for (const r of base) c[r.status ?? "belum"]++;
    return c;
  }, [base]);

  const filtered = useMemo(() => status === "all" ? base : base.filter((r) => (r.status ?? "belum") === status), [base, status]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE);
  useEffect(() => { setPage(1); }, [status, gudang, jenis, search]);

  const jenisList = useMemo(() => [...new Set((rows ?? []).map((r) => r.jenis).filter(Boolean))].sort(), [rows]);
  const gudangList = useMemo(() => [...new Set((rows ?? []).map((r) => r.gudang).filter(Boolean))].sort(), [rows]);
  const allShownSelected = shown.length > 0 && shown.every((r) => selected.has(r.kode_asset));

  const saved = async (msg: string) => {
    setEditKodes(null); setDetail(null); setSelected(new Set()); setNotice(msg);
    await load();
    setRingkasanKey((k) => k + 1);
  };

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Data Fisik" />
        <main className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-heading">Data Fisik</h1>
            <p className="mt-1 max-w-3xl text-[13px] text-muted">
              Kondisi fisik tiap kode aset di DAT: <b className="text-body">B</b>aik, <b className="text-body">M</b>utasi, <b className="text-body">H</b>ilang,
              <b className="text-body"> R</b>usak, <b className="text-body">S</b>ervice, <b className="text-body">D</b>ipinjam — plus lokasi di gudang.
              Pilih beberapa baris untuk mengubah sekaligus; klik baris untuk detail & riwayat.
            </p>
          </div>

          <FisikSummary key={ringkasanKey} />

          {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-3 text-[13px] text-danger-700">{error}</p>}
          {notice && (
            <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-success/30 bg-success-50 px-4 py-3">
              <p className="text-[13px] text-success-700">{notice}</p>
              <button onClick={() => setNotice("")} className="text-[13px] text-success-700/70" aria-label="Tutup pesan">✕</button>
            </div>
          )}

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Filter status fisik">
            {(["all", "belum", ...FISIK_STATUS] as StatusFilter[]).map((s) => (
              <button key={s} role="tab" aria-selected={status === s} onClick={() => setStatus(s)}
                className={`rounded-xl border px-3 py-1.5 text-[12px] font-semibold transition-colors ${status === s ? "border-brand-500/50 bg-brand-50 text-brand-700" : "border-line bg-surface text-muted hover:text-heading"}`}>
                {s === "all" ? "Semua" : <><span className="font-mono">{FISIK_LABEL[s].kode}</span> {FISIK_LABEL[s].label}</>}
                <span className="ml-1.5 tabular-nums opacity-70">{rows ? counts[s] : "…"}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3">
            <select value={gudang} onChange={(e) => setGudang(e.target.value)} aria-label="Gudang"
              className="rounded-lg border border-line-strong bg-field px-3 py-1.5 text-[13px] text-body">
              <option value="all">Semua gudang</option>
              {gudangList.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <select value={jenis} onChange={(e) => setJenis(e.target.value)} aria-label="Jenis"
              className="rounded-lg border border-line-strong bg-field px-3 py-1.5 text-[13px] text-body">
              <option value="all">Semua jenis</option>
              {jenisList.map((j) => <option key={j} value={j}>{j}</option>)}
            </select>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari kode, deskripsi/SN, lokasi, peminjam…" aria-label="Cari"
              className="min-w-[240px] flex-1 rounded-lg border border-line-strong bg-field px-3 py-1.5 text-[13px] text-body placeholder:text-dim" />
            {selected.size > 0 && (
              <>
                <span className="text-[12px] text-muted"><b className="tabular-nums text-heading">{selected.size}</b> dipilih</span>
                <button onClick={() => setSelected(new Set())} className="rounded-lg border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-heading">Batal pilih</button>
                <button onClick={() => setEditKodes([...selected])}
                  className="rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg">Ubah {selected.size} aset</button>
              </>
            )}
            {filtered.length > 0 && selected.size === 0 && (
              <button onClick={() => setSelected(new Set(filtered.map((r) => r.kode_asset)))}
                className="rounded-lg border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-heading">Pilih semua hasil filter ({filtered.length})</button>
            )}
          </div>

          <section className="rounded-2xl border border-line bg-surface" aria-label="Daftar aset">
            <div className="grid grid-cols-[28px_120px_minmax(0,1fr)_56px_64px_118px_minmax(0,0.7fr)_140px] gap-3 border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-dim">
              <input type="checkbox" aria-label="Pilih semua di halaman ini" checked={allShownSelected}
                onChange={(e) => setSelected((s) => { const n = new Set(s); shown.forEach((r) => e.target.checked ? n.add(r.kode_asset) : n.delete(r.kode_asset)); return n; })} />
              <span>Kode aset</span><span>Deskripsi</span><span>Gudang</span><span className="text-right" title="Jumlah tercatat ÷ biaya perolehan">Rasio</span>
              <span>Fisik</span><span>Lokasi / peminjam</span><span>Diubah</span>
            </div>
            {!rows ? <p className="px-5 py-10 text-center text-[13px] text-dim">Memuat…</p>
              : shown.length === 0 ? <p className="px-5 py-10 text-center text-[13px] text-muted">Tidak ada aset yang cocok.</p>
              : (
                <ul className="divide-y divide-line">
                  {shown.map((r) => {
                    const rasio = rasioNilai(r.biaya_perolehan, r.jumlah_tercatat);
                    return (
                      <li key={r.kode_asset} data-kode={r.kode_asset}
                        className="grid cursor-pointer grid-cols-[28px_120px_minmax(0,1fr)_56px_64px_118px_minmax(0,0.7fr)_140px] items-center gap-3 px-4 py-2 hover:bg-panel"
                        onClick={() => setDetail(r)}>
                        <input type="checkbox" aria-label={`Pilih ${r.kode_asset}`} checked={selected.has(r.kode_asset)} onClick={(e) => e.stopPropagation()}
                          onChange={(e) => setSelected((s) => { const n = new Set(s); if (e.target.checked) n.add(r.kode_asset); else n.delete(r.kode_asset); return n; })} />
                        <span className="font-mono text-[12px] font-semibold text-heading">{r.kode_asset}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12px] text-body" title={r.deskripsi}>{r.deskripsi}</span>
                          <span className="block truncate text-[11px] text-dim">{[r.jenis, r.merk].filter(Boolean).join(" · ")}</span>
                        </span>
                        <span className="text-[12px] text-muted">{r.gudang}</span>
                        <span className={`text-right font-mono text-[12px] ${rasio === 0 ? "font-semibold text-danger-700" : "text-muted"}`}>{rasio === null ? "—" : `${rasio}%`}</span>
                        <span><FisikBadge status={r.status} /></span>
                        <span className="min-w-0 truncate text-[12px] text-body" title={r.status === "dipinjam" ? r.peminjam : r.lokasi}>
                          {r.status === "dipinjam" ? <>→ {r.peminjam}{r.dipinjam_sejak ? <span className="text-dim"> · {r.dipinjam_sejak}</span> : null}</> : r.lokasi || <span className="text-dim">—</span>}
                        </span>
                        <span className="truncate text-[11px] text-dim">{r.updated_at ? [r.updated_by, waktu(r.updated_at)].filter(Boolean).join(" · ") : ""}</span>
                      </li>
                    );
                  })}
                </ul>
              )}
            <div className="flex flex-wrap items-center gap-3 border-t border-line px-5 py-3 text-[12px] text-muted">
              <span>{filtered.length.toLocaleString("id-ID")} aset{luarDat > 0 && <> · {luarDat} data fisik milik kode yang sudah tidak ada di DAT (disimpan sebagai riwayat)</>}</span>
              <span className="ml-auto flex items-center gap-2">
                <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-line px-2.5 py-1 disabled:opacity-40">‹</button>
                <span className="tabular-nums">{page} / {pages}</span>
                <button disabled={page >= pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-line px-2.5 py-1 disabled:opacity-40">›</button>
              </span>
            </div>
          </section>

          <AtLebihFisik onBerubah={(msg) => { setNotice(msg); load(); setRingkasanKey((k) => k + 1); }} />
        </main>
      </div>

      {editKodes && <EditModal kodes={editKodes} single={editKodes.length === 1 ? rows?.find((r) => r.kode_asset === editKodes[0]) ?? null : null}
        onClose={() => setEditKodes(null)} onSaved={saved} />}
      {detail && <DetailModal row={detail} onClose={() => setDetail(null)} onEdit={() => { setEditKodes([detail.kode_asset]); setDetail(null); }} />}
    </div>
  );
}

// ─── Ubah (satu / banyak) ───────────────────────────────────────────────────
function EditModal({ kodes, single, onClose, onSaved }: { kodes: string[]; single: Row | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const [status, setStatus] = useState<FisikStatus | "">(single?.status ?? "");
  const [ubahLokasi, setUbahLokasi] = useState(!!single);
  const [lokasi, setLokasi] = useState(single?.lokasi ?? "");
  const [peminjam, setPeminjam] = useState(single?.peminjam ?? "");
  const [sejak, setSejak] = useState(single?.dipinjam_sejak ?? todayWib());
  const [ubahKet, setUbahKet] = useState(!!single);
  const [keterangan, setKeterangan] = useState(single?.keterangan ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tujuan, setTujuan] = useState<string[]>([]);

  useEffect(() => {
    fetch("/api/sj/tujuan", { cache: "no-store" }).then((r) => r.json())
      .then((j) => setTujuan((j.tujuan ?? []).map((t: { kode: string; nama: string }) => `${t.kode} - ${t.nama}`))).catch(() => {});
  }, []);

  const submit = async () => {
    const body: Record<string, unknown> = { kodes };
    if (status) body.status = status;
    if (ubahLokasi) body.lokasi = lokasi;
    if (status === "dipinjam") { body.peminjam = peminjam; body.dipinjam_sejak = sejak || null; }
    if (ubahKet) body.keterangan = keterangan;
    if (Object.keys(body).length === 1) { setError("Tidak ada yang diubah."); return; }
    if (status === "dipinjam" && !peminjam.trim()) { setError("Isi peminjamnya (toko / departemen)."); return; }
    setBusy(true); setError("");
    const res = await fetch("/api/fisik", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(json.error ?? "Gagal menyimpan."); return; }
    onSaved(`Data fisik ${json.diubah} aset diperbarui.`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Ubah data fisik" className="w-full max-w-lg rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <h3 className="text-[16px] font-bold text-heading">{single ? `Data fisik ${single.kode_asset}` : `Ubah data fisik ${kodes.length} aset`}</h3>
        {single && <p className="mt-0.5 truncate text-[13px] text-muted">{single.deskripsi}</p>}
        {error && <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger-50 px-3 py-2 text-[13px] text-danger-700">{error}</p>}

        <p className="mb-1.5 mt-4 text-[12px] font-semibold text-muted">Status fisik{!single && " (kosongkan bila tidak diubah)"}</p>
        <div className="grid grid-cols-3 gap-1.5">
          {FISIK_STATUS.map((s) => (
            <button key={s} type="button" onClick={() => setStatus(status === s && !single ? "" : s)} aria-pressed={status === s}
              className={`rounded-lg border px-2 py-1.5 text-[12px] font-semibold transition-colors ${status === s ? BADGE[s] : "border-line text-muted hover:text-heading"}`}>
              <span className="font-mono">{FISIK_LABEL[s].kode}</span> {FISIK_LABEL[s].label}
            </button>
          ))}
        </div>

        {status === "dipinjam" && (
          <div className="mt-3 grid grid-cols-[1fr_150px] gap-2">
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-muted" htmlFor="f-peminjam">Peminjam *</label>
              <input id="f-peminjam" list="f-tujuan" value={peminjam} onChange={(e) => setPeminjam(e.target.value)} maxLength={150}
                placeholder="Toko / departemen" className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body" />
              <datalist id="f-tujuan">{tujuan.map((t) => <option key={t} value={t} />)}</datalist>
            </div>
            <div>
              <label className="mb-1 block text-[12px] font-semibold text-muted" htmlFor="f-sejak">Sejak</label>
              <input id="f-sejak" type="date" value={sejak} onChange={(e) => setSejak(e.target.value)}
                className="w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body" />
            </div>
          </div>
        )}

        <label className="mt-4 flex items-center gap-2 text-[12px] font-semibold text-muted">
          {!single && <input type="checkbox" checked={ubahLokasi} onChange={(e) => setUbahLokasi(e.target.checked)} />}
          Lokasi di gudang {!single && <span className="font-normal text-dim">(centang untuk mengubah)</span>}
        </label>
        <input value={lokasi} onChange={(e) => { setLokasi(e.target.value); setUbahLokasi(true); }} maxLength={100} placeholder="mis. Rak A-3 / Area IT"
          aria-label="Lokasi" className="mt-1 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body" />

        <label className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-muted">
          {!single && <input type="checkbox" checked={ubahKet} onChange={(e) => setUbahKet(e.target.checked)} />}
          Keterangan {!single && <span className="font-normal text-dim">(centang untuk mengubah)</span>}
        </label>
        <textarea value={keterangan} onChange={(e) => { setKeterangan(e.target.value); setUbahKet(true); }} maxLength={500} rows={2} aria-label="Keterangan"
          className="mt-1 w-full resize-y rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body" />

        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading">Batal</button>
          <button onClick={submit} disabled={busy}
            className="rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg disabled:opacity-50">
            {busy ? "Menyimpan…" : "Simpan"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Detail + riwayat ───────────────────────────────────────────────────────
interface Log { id: number; status_lama: string | null; status_baru: string; lokasi_lama: string | null; lokasi_baru: string; catatan: string; sumber: string; ref: string; oleh: string; created_at: string }

function DetailModal({ row, onClose, onEdit }: { row: Row; onClose: () => void; onEdit: () => void }) {
  const [log, setLog] = useState<Log[] | null>(null);
  useEffect(() => {
    fetch(`/api/fisik?riwayat=${encodeURIComponent(row.kode_asset)}`, { cache: "no-store" }).then((r) => r.json()).then((j) => setLog(j.riwayat ?? [])).catch(() => setLog([]));
  }, [row.kode_asset]);
  const rasio = rasioNilai(row.biaya_perolehan, row.jumlah_tercatat);
  const lbl = (s: string | null) => FISIK_LABEL[(s ?? "belum") as FisikStatus | "belum"]?.label ?? s;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={`Detail ${row.kode_asset}`} className="w-full max-w-xl rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-mono text-[16px] font-bold text-heading">{row.kode_asset}</h3>
            <p className="text-[13px] text-body">{row.deskripsi}</p>
          </div>
          <FisikBadge status={row.status} />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-[12px]">
          <dt className="text-dim">Gudang · jenis</dt><dd className="text-body">{row.gudang} · {[row.jenis, row.merk].filter(Boolean).join(" ")}</dd>
          <dt className="text-dim">Tgl dokumen</dt><dd className="text-body">{row.tanggal_dokumen || "—"}</dd>
          <dt className="text-dim">Rasio nilai buku</dt><dd className="text-body">{rasio === null ? "—" : `${rasio}%`}</dd>
          <dt className="text-dim">Lokasi</dt><dd className="text-body">{row.lokasi || "—"}</dd>
          {row.status === "dipinjam" && <><dt className="text-dim">Peminjam</dt><dd className="text-body">{row.peminjam} {row.dipinjam_sejak && `· sejak ${row.dipinjam_sejak}`}</dd></>}
          <dt className="text-dim">Keterangan</dt><dd className="text-body">{row.keterangan || "—"}</dd>
        </dl>
        <p className="mb-1 mt-4 text-[12px] font-semibold text-muted">Riwayat</p>
        <ul className="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-line bg-panel p-2 text-[12px]">
          {log === null ? <li className="text-dim">Memuat…</li> : log.length === 0 ? <li className="text-dim">Belum ada riwayat.</li> : log.map((l) => (
            <li key={l.id} className="text-body">
              <span className="text-dim">{waktu(l.created_at)} · {l.oleh} · {l.sumber.toUpperCase()}{l.ref ? ` ${l.ref}` : ""}</span><br />
              {l.status_lama !== l.status_baru && <>{lbl(l.status_lama)} → <b>{lbl(l.status_baru)}</b> </>}
              {l.lokasi_lama !== null && l.lokasi_lama !== l.lokasi_baru && <>· lokasi {l.lokasi_lama || "—"} → {l.lokasi_baru || "—"} </>}
              {l.status_lama === null && l.lokasi_baru && <>· lokasi {l.lokasi_baru} </>}
              {l.catatan && <span className="text-muted">· {l.catatan}</span>}
            </li>
          ))}
        </ul>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading">Tutup</button>
          <button onClick={onEdit} className="rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg">Ubah</button>
        </div>
      </div>
    </div>
  );
}
