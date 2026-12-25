"use client";

// Master Pembawa (tahap 1 otomatisasi SJ Web Tracking, 25 Des). Pembawa barang SJ keluar: nama, departemen, NIK.
// Dipakai sebagai saran di form Buat SJ (tetap boleh ketik bebas) & nanti mengisi "Dibawa Oleh" + Identitas Pembawa di
// Web Tracking (departemen di luar EDP/AS/TOKO/GA/ACL → GA; NIK tidak diketahui → 0).

import { useCallback, useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import type { PembawaRow } from "@/lib/sjTypes";
import { namaValidWT } from "@/lib/webTracking";

const kosong = { nama: "", departemen: "GA", nik: "0", aktif: true };

export default function MasterPembawaPage() {
  const [rows, setRows] = useState<PembawaRow[] | null>(null);
  const [cari, setCari] = useState("");
  const [form, setForm] = useState<typeof kosong & { id?: string } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/sj/pembawa", { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat pembawa."); return; }
    setRows(j.pembawa);
  }, []);
  useEffect(() => { load(); }, [load]);

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return (rows ?? []).filter((r) => !q || [r.nama, r.departemen, r.nik].some((v) => v.toLowerCase().includes(q)));
  }, [rows, cari]);

  const simpan = async () => {
    if (!form) return;
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/sj/pembawa", {
        method: form.id ? "PATCH" : "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...(form.id ? { id: form.id } : {}), nama: form.nama, departemen: form.departemen, nik: form.nik, aktif: form.aktif }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.error ?? "Gagal menyimpan."); return; }
      setNotice(`${form.departemen.toUpperCase()} - ${form.nama.trim()} disimpan.`); setForm(null); await load();
    } finally { setBusy(false); }
  };

  const hapus = async (r: PembawaRow) => {
    if (!window.confirm(`Hapus ${r.teks} dari master? Surat Jalan yang sudah ada tidak berubah.`)) return;
    const res = await fetch(`/api/sj/pembawa?id=${r.id}`, { method: "DELETE" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal menghapus."); return; }
    setNotice(`${r.teks} dihapus dari master.`); await load();
  };

  const inp = "w-full rounded-lg border border-line bg-field px-3 py-2 text-[13px] text-body focus:outline-none focus:border-accent/50";

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Master Pembawa" />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-heading">Master Pembawa</h1>
              <p className="mt-0.5 text-xs text-dim">Daftar pembawa barang Surat Jalan keluar — jadi saran di form Buat SJ dan pengisi &quot;Dibawa Oleh&quot; + identitas pembawa di Web Tracking.</p>
            </div>
            <button onClick={() => { setForm({ ...kosong }); setError(""); }} data-testid="pembawa-tambah"
              className="flex items-center gap-1.5 rounded-xl border border-accent/30 bg-accent/10 px-4 py-1.5 text-xs font-semibold text-accent hover:bg-accent/20">
              + Tambah Pembawa
            </button>
          </div>

          {error && <p role="alert" className="mb-3 rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}
          {notice && <p role="status" className="mb-3 rounded-xl border border-success/30 bg-success-50 px-4 py-2.5 text-[13px] text-success-700">{notice}</p>}

          {form && (
            <form className="mb-4 rounded-2xl border border-line bg-panel p-4" data-testid="pembawa-form"
              onSubmit={(e) => { e.preventDefault(); simpan(); }}>
              <p className="mb-3 text-[13px] font-semibold text-heading">{form.id ? "Ubah pembawa" : "Pembawa baru"}</p>
              <div className="grid grid-cols-1 gap-3 md:grid-cols-[1fr_160px_200px_auto]">
                <label className="text-[11px] text-muted">Nama *
                  <input autoFocus value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} className={inp} aria-label="Nama pembawa" />
                  {form.nama && !namaValidWT(form.nama) && <span className="mt-1 block text-[11px] text-warning-700">Web Tracking menolak nama yang berisi angka.</span>}
                </label>
                <label className="text-[11px] text-muted">Departemen *
                  <input value={form.departemen} onChange={(e) => setForm({ ...form, departemen: e.target.value.toUpperCase() })} list="dept-wt" className={inp} aria-label="Departemen" />
                  <datalist id="dept-wt">{["GA", "EDP", "AS", "TOKO", "ACL"].map((d) => <option key={d} value={d} />)}</datalist>
                </label>
                <label className="text-[11px] text-muted">NIK (angka, 0 bila tidak tahu)
                  <input value={form.nik} inputMode="numeric" onChange={(e) => setForm({ ...form, nik: e.target.value.replace(/\D/g, "") })} className={`${inp} font-mono`} aria-label="NIK" />
                </label>
                <div className="flex items-end gap-2">
                  {form.id && (
                    <label className="mb-2 flex items-center gap-1.5 text-[12px] text-body">
                      <input type="checkbox" checked={form.aktif} onChange={(e) => setForm({ ...form, aktif: e.target.checked })} /> Aktif
                    </label>
                  )}
                  <button type="submit" disabled={busy || !form.nama.trim()} className="rounded-lg bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-40">Simpan</button>
                  <button type="button" onClick={() => setForm(null)} className="px-2 py-2 text-[13px] text-muted">Batal</button>
                </div>
              </div>
            </form>
          )}

          <div className="overflow-hidden rounded-2xl border border-line bg-panel">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
              <span className="text-[12px] text-dim"><span className="font-mono text-muted">{tampil.length}</span> dari <span className="font-mono">{rows?.length ?? 0}</span> pembawa</span>
              <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, departemen, NIK…" aria-label="Cari pembawa"
                className="w-56 rounded-xl border border-line bg-field px-3 py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
            </div>
            <div className="grid grid-cols-[1fr_120px_150px_160px_120px_120px] gap-3 border-b border-line px-5 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-dim">
              <span>Nama</span><span>Departemen</span><span>WT: Dibawa Oleh</span><span>NIK</span><span>Dipakai SJ</span><span className="text-right">Aksi</span>
            </div>
            {!rows ? <p className="px-5 py-6 text-center text-[13px] text-dim">Memuat…</p> : tampil.length === 0 ? (
              <p className="px-5 py-6 text-center text-[13px] text-dim">Belum ada pembawa.</p>
            ) : tampil.map((r) => (
              <div key={r.id} data-pembawa={r.teks} className={`grid grid-cols-[1fr_120px_150px_160px_120px_120px] items-center gap-3 border-b border-line px-5 py-2.5 text-[13px] ${r.aktif ? "" : "opacity-50"}`}>
                <span className="min-w-0 truncate text-heading" title={r.teks}>{r.nama}{!namaValidWT(r.nama) && <span className="ml-1.5 text-[11px] text-warning-700" title="Web Tracking menolak nama yang berisi angka">⚠ ada angka</span>}{!r.aktif && <span className="ml-1.5 text-[11px] text-dim">(nonaktif)</span>}</span>
                <span className="font-semibold text-body">{r.departemen}</span>
                <span className="text-muted">{r.wt_dibawa_oleh}{r.wt_dibawa_oleh !== r.departemen && <span className="ml-1 text-[11px] text-dim">(bawaan)</span>}</span>
                <span className="font-mono text-body">{r.nik}</span>
                <span className="text-muted tabular-nums">{r.dipakai}{r.terakhir && <span className="block text-[11px] text-dim">terakhir {r.terakhir}</span>}</span>
                <span className="flex justify-end gap-1.5">
                  <button onClick={() => { setForm({ id: r.id, nama: r.nama, departemen: r.departemen, nik: r.nik, aktif: r.aktif }); setError(""); }}
                    className="rounded-md border border-line px-2.5 py-1 text-[12px] font-semibold text-body hover:bg-field">Ubah</button>
                  <button onClick={() => hapus(r)} className="rounded-md border border-danger/40 px-2.5 py-1 text-[12px] font-semibold text-danger-700 hover:bg-danger-50">Hapus</button>
                </span>
              </div>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
