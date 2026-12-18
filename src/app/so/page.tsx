"use client";

// Stock Opname (ROADMAP 10c) — daftar sesi SO + buka sesi baru.
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { todayWib } from "@/lib/dates";
import { SO_GUDANG, type SoGudang } from "@/lib/stockOpname";

interface Sesi {
  id: string; nomor: string; gudang: string; jenis_filter: string[]; tanggal: string; petugas: string; catatan: string; status: string;
  created_by: string; total: number; terisi: number; finished_by: string | null; finished_at: string | null;
}
const STATUS_CLS: Record<string, string> = {
  berjalan: "bg-brand-50 text-brand-700", selesai: "bg-success-50 text-success-700", batal: "bg-panel text-dim",
};
const tgl = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default function StockOpnamePage() {
  const router = useRouter();
  const [rows, setRows] = useState<Sesi[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/so", { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (res.ok) { setRows(json.sesi); setError(""); } else setError(json.error ?? "Gagal memuat stock opname.");
  }, []);
  useEffect(() => { load(); }, [load]);
  const [notice, setNotice] = useState("");

  /** Hapus SO yang sudah dibatalkan (tidak pernah mengubah Data Fisik). */
  const hapus = async (id: string, nomor: string) => {
    if (!window.confirm(`Hapus ${nomor}? SO ini sudah dibatalkan dan tidak pernah mengubah Data Fisik. Daftar aset & AT Lebih-nya ikut terhapus; nomornya tidak akan dipakai ulang.`)) return;
    setError(""); setNotice("");
    const res = await fetch("/api/so", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, aksi: "hapus" }) });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ?? "Gagal menghapus."); return; }
    setNotice(`${nomor} dihapus.`);
    await load();
  };

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Stock Opname" />
        <main className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-heading">Stock Opname</h1>
              <p className="mt-1 max-w-3xl text-[13px] text-muted">
                Buka sesi per gudang → cetak KKSO → isi hasil B / H / R / S / M / D (dan AT Lebih) → selesaikan.
                Hasil yang sudah diselesaikan memperbarui Data Fisik.
              </p>
            </div>
            <button onClick={() => setOpen(true)}
              className="rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2.5 text-[13px] font-semibold text-white shadow-lg">+ Buka stock opname</button>
          </div>
          {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-3 text-[13px] text-danger-700">{error}</p>}
          {notice && <p role="status" className="rounded-xl border border-success/30 bg-success-50 px-4 py-3 text-[13px] text-success-700">{notice}</p>}

          <section className="rounded-2xl border border-line bg-surface" aria-label="Sesi stock opname">
            <div className="grid grid-cols-[150px_120px_110px_minmax(0,1fr)_minmax(0,1.2fr)_90px_250px] gap-3 border-b border-line px-5 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-dim">
              <span>Nomor</span><span>Gudang</span><span>Tanggal</span><span>Petugas</span><span>Progres</span><span>Status</span><span className="text-right">Aksi</span>
            </div>
            {!rows ? <p className="px-5 py-10 text-center text-[13px] text-dim">Memuat…</p>
              : rows.length === 0 ? <p className="px-5 py-10 text-center text-[13px] text-muted">Belum ada stock opname.</p>
              : (
                <ul className="divide-y divide-line">
                  {rows.map((s) => {
                    const pct = s.total ? Math.round((s.terisi / s.total) * 100) : 0;
                    return (
                      <li key={s.id} data-so={s.nomor} className="grid grid-cols-[150px_120px_110px_minmax(0,1fr)_minmax(0,1.2fr)_90px_250px] items-center gap-3 px-5 py-3">
                        <span className="font-mono text-[13px] font-bold text-brand-700">{s.nomor}</span>
                        <span className="min-w-0 text-[13px] text-body">
                          {s.gudang}
                          {s.jenis_filter.length > 0 && <span className="block truncate text-[11px] text-brand-700" title={s.jenis_filter.join(", ")}>{s.jenis_filter.join(", ")}</span>}
                        </span>
                        <span className="text-[13px] text-body">{tgl(s.tanggal)}</span>
                        <span className="truncate text-[12px] text-muted" title={s.catatan}>{s.petugas || s.created_by}</span>
                        <span className="flex items-center gap-2">
                          <span className="h-2 flex-1 overflow-hidden rounded-full bg-panel"><span className="block h-full rounded-full bg-brand-500" style={{ width: `${pct}%` }} /></span>
                          <span className="w-24 text-right text-[12px] tabular-nums text-muted">{s.terisi}/{s.total}</span>
                        </span>
                        <span><span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_CLS[s.status] ?? ""}`}>{s.status}</span></span>
                        <span className="flex justify-end gap-1.5">
                          <Link href={`/so/cetak?id=${s.id}&jenis=kkso`} target="_blank" className="rounded-lg border border-line px-2.5 py-1 text-[12px] font-semibold text-muted hover:text-heading">KKSO</Link>
                          {s.status === "selesai" && <Link href={`/so/cetak?id=${s.id}&jenis=laporan`} target="_blank" className="rounded-lg border border-line px-2.5 py-1 text-[12px] font-semibold text-muted hover:text-heading">Laporan</Link>}
                          <Link href={`/so/input?id=${s.id}`} className="rounded-lg bg-brand-50 px-2.5 py-1 text-[12px] font-semibold text-brand-700">{s.status === "berjalan" ? "Isi hasil" : "Lihat"}</Link>
                          {s.status === "batal" && (
                            <button type="button" aria-label={`Hapus ${s.nomor}`} data-testid="so-hapus"
                              onClick={() => hapus(s.id, s.nomor)}
                              className="rounded-lg border border-danger/40 px-2.5 py-1 text-[12px] font-semibold text-danger-700 hover:bg-danger-50">Hapus</button>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
          </section>
        </main>
      </div>
      {open && <BukaModal onClose={() => setOpen(false)} onDone={(id) => router.push(`/so/input?id=${id}`)} />}
    </div>
  );
}

function BukaModal({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const [gudang, setGudang] = useState<SoGudang>("CGA1");
  const [tanggal, setTanggal] = useState(todayWib());
  const [petugas, setPetugas] = useState("");
  const [catatan, setCatatan] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // SO per jenis barang: kosong = semua jenis
  const [jenisList, setJenisList] = useState<{ jenis: string; n: number }[] | null>(null);
  const [pilihJenis, setPilihJenis] = useState<Set<string>>(new Set());
  const [cariJenis, setCariJenis] = useState("");
  useEffect(() => {
    setJenisList(null); setPilihJenis(new Set());
    fetch(`/api/so?jenis_gudang=${gudang}`, { cache: "no-store" }).then((r) => r.json()).then((j) => setJenisList(j.jenis ?? [])).catch(() => setJenisList([]));
  }, [gudang]);
  const totalAset = (jenisList ?? []).reduce((n, j) => n + (pilihJenis.size === 0 || pilihJenis.has(j.jenis) ? j.n : 0), 0);
  const jenisTampil = (jenisList ?? []).filter((j) => j.jenis.toLowerCase().includes(cariJenis.trim().toLowerCase()));
  const submit = async () => {
    setBusy(true); setError("");
    const res = await fetch("/api/so", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ gudang, tanggal, petugas, catatan, jenis: [...pilihJenis] }) });
    const json = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setError(json.error ?? "Gagal membuka stock opname."); return; }
    onDone(json.id);
  };
  const inp = "w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body";
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Buka stock opname" className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <h3 className="text-[16px] font-bold text-heading">Buka stock opname</h3>
        <p className="mt-0.5 text-[13px] text-muted">Daftar aset diambil dari DAT saat ini (beserta status & lokasi fisik terakhir).</p>
        {error && <p role="alert" className="mt-3 rounded-lg border border-danger/30 bg-danger-50 px-3 py-2 text-[13px] text-danger-700">{error}</p>}
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="mb-1 block text-[12px] font-semibold text-muted" htmlFor="so-gudang">Gudang</label>
              <select id="so-gudang" value={gudang} onChange={(e) => setGudang(e.target.value as SoGudang)} className={inp}>
                {SO_GUDANG.map((g) => <option key={g} value={g}>{g === "SEMUA" ? "Semua gudang" : g}</option>)}
              </select></div>
            <div><label className="mb-1 block text-[12px] font-semibold text-muted" htmlFor="so-tgl">Tanggal SO</label>
              <input id="so-tgl" type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} className={inp} /></div>
          </div>
          <div>
            <div className="mb-1 flex items-center gap-2">
              <span className="text-[12px] font-semibold text-muted">Jenis barang</span>
              <span className="text-[11px] text-dim">{pilihJenis.size === 0 ? "semua jenis" : `${pilihJenis.size} jenis dipilih`} · {totalAset} aset</span>
              {pilihJenis.size > 0 && <button type="button" onClick={() => setPilihJenis(new Set())} className="ml-auto text-[11px] font-semibold text-brand-700">Semua jenis</button>}
            </div>
            <input value={cariJenis} onChange={(e) => setCariJenis(e.target.value)} placeholder="Cari jenis, mis. gun scanner" aria-label="Cari jenis barang" className={inp} />
            <ul className="mt-1.5 max-h-40 overflow-y-auto rounded-lg border border-line bg-panel p-1" aria-label="Pilihan jenis barang">
              {jenisList === null ? <li className="px-2 py-1 text-[12px] text-dim">Memuat…</li>
                : jenisTampil.length === 0 ? <li className="px-2 py-1 text-[12px] text-dim">Tidak ada jenis.</li>
                : jenisTampil.map((j) => (
                  <li key={j.jenis}>
                    <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-[12px] text-body hover:bg-surface">
                      <input type="checkbox" checked={pilihJenis.has(j.jenis)} aria-label={`Jenis ${j.jenis}`}
                        onChange={(e) => setPilihJenis((s) => { const n = new Set(s); if (e.target.checked) n.add(j.jenis); else n.delete(j.jenis); return n; })} />
                      <span className="flex-1 truncate">{j.jenis}</span><span className="tabular-nums text-dim">{j.n}</span>
                    </label>
                  </li>
                ))}
            </ul>
            <p className="mt-1 text-[11px] text-dim">Kosongkan pilihan untuk SO semua jenis. Contoh: centang hanya GUN SCANNER untuk SO gun scanner saja.</p>
          </div>
          <div><label className="mb-1 block text-[12px] font-semibold text-muted" htmlFor="so-petugas">Petugas</label>
            <input id="so-petugas" value={petugas} onChange={(e) => setPetugas(e.target.value)} maxLength={200} placeholder="mis. Fillian, Budi" className={inp} /></div>
          <div><label className="mb-1 block text-[12px] font-semibold text-muted" htmlFor="so-catatan">Catatan</label>
            <textarea id="so-catatan" value={catatan} onChange={(e) => setCatatan(e.target.value)} maxLength={1000} rows={2} className={`${inp} resize-y`} /></div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button onClick={onClose} className="rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading">Batal</button>
          <button onClick={submit} disabled={busy || !tanggal || totalAset === 0} className="rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg disabled:opacity-50">{busy ? "Membuka…" : "Buka"}</button>
        </div>
      </div>
    </div>
  );
}
