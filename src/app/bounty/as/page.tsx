"use client";

// Master AS (ROADMAP 9p, ARCHITECTURE D-41) — daftar AS resmi untuk Bounty Hunter.
// Catatan bounty hanya boleh memilih AS dari sini. Semua user aktif boleh mengelola.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import SearchableDropdown from "@/components/sj/SearchableDropdown";
import { INISIAL_PATTERN, normalizeInisial, parseAsLines } from "@/lib/bounty";

interface AsRow {
  id: string;
  inisial: string;
  nama: string;
  created_by: string;
  created_at: string;
  catatan: number;
  utang_aktif: number;
  sisa: number;
}

type Modal =
  | { kind: "form"; row: AsRow | null }
  | { kind: "impor" }
  | { kind: "gabung"; row: AsRow }
  | { kind: "hapus"; row: AsRow };

const inputCls = "w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body placeholder:text-dim focus:outline-none focus:border-accent";
const labelCls = "mb-1 block text-[12px] font-semibold text-muted";
const btnPrimary = "rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg disabled:opacity-50";
const btnGhost = "rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading";

async function call(method: string, body?: unknown): Promise<{ ok: boolean; json: Record<string, unknown> }> {
  const res = await fetch("/api/bounty/as", {
    method, cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json };
}

export default function MasterAsPage() {
  const [rows, setRows] = useState<AsRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<Modal | null>(null);

  const load = useCallback(async () => {
    const { ok, json } = await call("GET");
    if (ok) { setRows(json.as as AsRow[]); setError(""); }
    else setError((json.error as string) ?? "Gagal memuat Master AS.");
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const done = useCallback(async (msg: string) => {
    setModal(null);
    setNotice(msg);
    await load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toUpperCase();
    return q ? rows.filter((r) => r.inisial.includes(q) || r.nama.toUpperCase().includes(q)) : rows;
  }, [rows, search]);

  const tanpaNama = rows.filter((r) => !r.nama).length;

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Master AS" />
        <main className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-heading">Master AS</h1>
              <p className="mt-1 max-w-2xl text-[13px] text-muted">
                Daftar resmi Area Supervisor untuk <Link href="/bounty" className="font-semibold text-brand-700 underline underline-offset-2">Bounty Hunter</Link>.
                Catatan bounty hanya bisa memilih AS dari daftar ini. AS dobel / salah ketik? Pakai <b className="text-body">Gabung</b>.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setModal({ kind: "impor" })} className={btnGhost}>Tambah banyak</button>
              <button onClick={() => setModal({ kind: "form", row: null })} className={btnPrimary}>+ Tambah AS</button>
            </div>
          </div>

          {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-3 text-[13px] text-danger-700">{error}</p>}
          {notice && (
            <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-success/30 bg-success-50 px-4 py-3">
              <p className="text-[13px] text-success-700">{notice}</p>
              <button onClick={() => setNotice("")} className="text-[13px] text-success-700/70 hover:text-success-700" aria-label="Tutup pesan">✕</button>
            </div>
          )}

          <section className="rounded-2xl border border-line bg-surface" aria-label="Daftar AS">
            <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
              <span className="text-[13px] text-muted">
                <b className="tabular-nums text-heading">{filtered.length}</b> dari <span className="tabular-nums">{rows.length}</span> AS
                {tanpaNama > 0 && <> · <span className="text-warning">{tanpaNama} belum ada nama</span></>}
              </span>
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari inisial atau nama…" aria-label="Cari AS"
                className="ml-auto w-64 rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body placeholder:text-dim" />
            </div>
            <div className="grid grid-cols-[120px_minmax(0,1fr)_110px_110px_90px_230px] gap-3 border-b border-line px-5 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-dim">
              <span>Inisial</span><span>Nama</span>
              <span className="text-right">Utang aktif</span><span className="text-right">Belum kembali</span><span className="text-right">Catatan</span>
              <span className="text-right">Aksi</span>
            </div>
            {loading ? (
              <p className="px-5 py-10 text-center text-[13px] text-dim">Memuat…</p>
            ) : filtered.length === 0 ? (
              <div className="px-5 py-12 text-center">
                <p className="text-[13px] text-muted">{rows.length === 0 ? "Master AS masih kosong." : "Tidak ada AS yang cocok."}</p>
                {rows.length === 0 && <p className="mt-1 text-[12px] text-dim">Klik &quot;Tambah banyak&quot; untuk menempel daftar AS sekaligus.</p>}
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {filtered.map((r) => (
                  <li key={r.id} data-as={r.inisial}
                    className="grid grid-cols-[120px_minmax(0,1fr)_110px_110px_90px_230px] items-center gap-3 px-5 py-2.5 hover:bg-panel">
                    <span className="font-mono text-[13px] font-bold text-brand-700">{r.inisial}</span>
                    <span className={`truncate text-[13px] ${r.nama ? "text-body" : "italic text-dim"}`}>{r.nama || "belum ada nama"}</span>
                    <span className="text-right text-[13px] tabular-nums text-body">{r.utang_aktif || "—"}</span>
                    <span className={`text-right text-[13px] tabular-nums ${r.sisa ? "font-semibold text-danger-700" : "text-dim"}`}>{r.sisa || "—"}</span>
                    <span className="text-right text-[13px] tabular-nums text-muted">{r.catatan || "—"}</span>
                    <div className="flex justify-end gap-1.5">
                      <button onClick={() => setModal({ kind: "form", row: r })} className="rounded-lg border border-line px-2.5 py-1 text-[12px] font-semibold text-muted hover:text-heading">Edit</button>
                      <button onClick={() => setModal({ kind: "gabung", row: r })} disabled={rows.length < 2}
                        title="Pindahkan semua catatan AS ini ke AS lain, lalu hapus AS ini"
                        className="rounded-lg border border-line px-2.5 py-1 text-[12px] font-semibold text-muted hover:text-heading disabled:opacity-40">Gabung…</button>
                      <button onClick={() => setModal({ kind: "hapus", row: r })}
                        className="rounded-lg border border-line px-2.5 py-1 text-[12px] font-semibold text-muted hover:border-danger/40 hover:text-danger-700">Hapus</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </main>
      </div>

      {modal?.kind === "form" && <AsFormModal row={modal.row} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === "impor" && <ImportModal rows={rows} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === "gabung" && <MergeModal from={modal.row} rows={rows} onClose={() => setModal(null)} onDone={done} />}
      {modal?.kind === "hapus" && <DeleteModal row={modal.row} onClose={() => setModal(null)} onDone={done}
        onMerge={() => setModal({ kind: "gabung", row: modal.row })} />}
    </div>
  );
}

// ─── Kerangka modal ─────────────────────────────────────────────────────────
function Shell({ title, subtitle, children, onClose, width = "max-w-md" }: {
  title: string; subtitle?: React.ReactNode; children: React.ReactNode; onClose: () => void; width?: string;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label={title} className={`w-full ${width} rounded-2xl border border-line bg-surface p-6 shadow-2xl`}>
        <h3 className="text-[16px] font-bold text-heading">{title}</h3>
        {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
const ErrorBox = ({ text }: { text: string }) =>
  text ? <p role="alert" className="mb-3 rounded-lg border border-danger/30 bg-danger-50 px-3 py-2 text-[13px] text-danger-700">{text}</p> : null;

// ─── Tambah / edit satu AS ──────────────────────────────────────────────────
function AsFormModal({ row, onClose, onDone }: { row: AsRow | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [inisial, setInisial] = useState(row?.inisial ?? "");
  const [nama, setNama] = useState(row?.nama ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ini = normalizeInisial(inisial);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!INISIAL_PATTERN.test(ini)) return setError("Inisial hanya huruf/angka (boleh spasi, titik, strip), maksimal 16 karakter.");
    let body: Record<string, string>;
    if (row) {
      body = { id: row.id };
      if (ini !== row.inisial) body.inisial = ini;
      if (nama.trim() !== row.nama) body.nama = nama.trim();
      if (Object.keys(body).length === 1) return onClose();
    } else body = { inisial: ini, nama: nama.trim() };
    setBusy(true); setError("");
    const { ok, json } = await call(row ? "PATCH" : "POST", body);
    setBusy(false);
    if (!ok) return setError((json.error as string) ?? "Gagal menyimpan.");
    onDone(row ? `AS ${ini} diperbarui.` : `AS ${ini} ditambahkan.`);
  };

  return (
    <Shell title={row ? "Edit AS" : "Tambah AS"} onClose={onClose}
      subtitle={row && row.catatan > 0 ? `Mengganti inisial ikut mengubah ${row.catatan} catatan bounty AS ini.` : "Inisial disimpan huruf besar."}>
      <form onSubmit={submit}>
        <ErrorBox text={error} />
        <div className="space-y-3">
          <div>
            <label className={labelCls} htmlFor="as-inisial">Inisial *</label>
            <input id="as-inisial" value={inisial} onChange={(e) => setInisial(e.target.value)} maxLength={16} autoFocus
              placeholder="mis. JTO" className={`${inputCls} font-mono uppercase`} />
          </div>
          <div>
            <label className={labelCls} htmlFor="as-nama">Nama lengkap</label>
            <input id="as-nama" value={nama} onChange={(e) => setNama(e.target.value)} maxLength={100}
              placeholder="mis. Joko Santoso" className={inputCls} />
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btnGhost}>Batal</button>
          <button type="submit" disabled={busy} className={btnPrimary}>{busy ? "Menyimpan…" : "Simpan"}</button>
        </div>
      </form>
    </Shell>
  );
}

// ─── Tambah banyak (tempel daftar) ──────────────────────────────────────────
function ImportModal({ rows, onClose, onDone }: { rows: AsRow[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const parsed = useMemo(() => parseAsLines(text), [text]);
  const byIni = useMemo(() => new Map(rows.map((r) => [r.inisial, r.nama])), [rows]);
  const preview = parsed.rows.map((r) => ({
    ...r,
    status: !byIni.has(r.inisial) ? "baru" : r.nama && r.nama !== byIni.get(r.inisial) ? "ubah nama" : "sudah ada",
  }));
  const nBaru = preview.filter((p) => p.status === "baru").length;
  const nUbah = preview.filter((p) => p.status === "ubah nama").length;

  const submit = async () => {
    if (parsed.rows.length === 0) return setError("Belum ada baris yang valid.");
    setBusy(true); setError("");
    const { ok, json } = await call("POST", { aksi: "impor", rows: parsed.rows });
    setBusy(false);
    if (!ok) return setError((json.error as string) ?? "Gagal menyimpan.");
    onDone(`Tambah banyak selesai: ${json.baru} AS baru, ${json.diperbarui} nama diperbarui, ${json.sama} sudah ada.`);
  };

  return (
    <Shell title="Tambah banyak AS" width="max-w-2xl" onClose={onClose}
      subtitle="Satu baris satu AS: inisial lalu nama. Bisa tempel dua kolom dari Excel, atau pisahkan dengan ; | - = ,">
      <ErrorBox text={error} />
      <div className="grid gap-4 md:grid-cols-2">
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={12} autoFocus aria-label="Teks daftar AS"
          placeholder={"JTO\tJoko Santoso\nABC; Andi Budi\nXYZ - Yudi"} className={`${inputCls} resize-y font-mono`} />
        <div className="min-h-[12rem] rounded-lg border border-line bg-panel p-3 text-[12px]">
          {parsed.rows.length === 0 && parsed.errors.length === 0 ? (
            <p className="text-dim">Pratinjau muncul di sini.</p>
          ) : (
            <>
              <p className="mb-2 font-semibold text-body">
                {parsed.rows.length} AS · <span className="text-success-700">{nBaru} baru</span> · <span className="text-brand-700">{nUbah} ubah nama</span> · {parsed.rows.length - nBaru - nUbah} sudah ada
              </p>
              <ul className="max-h-48 space-y-0.5 overflow-y-auto">
                {preview.map((p) => (
                  <li key={p.inisial} className="flex gap-2">
                    <b className="w-16 shrink-0 font-mono text-heading">{p.inisial}</b>
                    <span className="flex-1 truncate text-body">{p.nama || <i className="text-dim">tanpa nama</i>}</span>
                    <span className={p.status === "baru" ? "text-success-700" : p.status === "ubah nama" ? "text-brand-700" : "text-dim"}>{p.status}</span>
                  </li>
                ))}
              </ul>
              {parsed.duplicates.length > 0 && <p className="mt-2 text-warning">Ganda (dipakai baris terakhir): {[...new Set(parsed.duplicates)].join(", ")}</p>}
              {parsed.errors.map((er) => <p key={er} className="mt-1 text-danger-700">{er}</p>)}
            </>
          )}
        </div>
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className={btnGhost}>Batal</button>
        <button onClick={submit} disabled={busy || parsed.rows.length === 0} className={btnPrimary}>
          {busy ? "Menyimpan…" : `Simpan ${parsed.rows.length} AS`}
        </button>
      </div>
    </Shell>
  );
}

// ─── Gabung ─────────────────────────────────────────────────────────────────
function MergeModal({ from, rows, onClose, onDone }: { from: AsRow; rows: AsRow[]; onClose: () => void; onDone: (msg: string) => void }) {
  const [toId, setToId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const options = useMemo(
    () => rows.filter((r) => r.id !== from.id).map((r) => ({ value: r.id, label: r.inisial, sublabel: r.nama || undefined })),
    [rows, from.id]);
  const to = rows.find((r) => r.id === toId);

  const submit = async () => {
    if (!to) return setError("Pilih AS tujuan.");
    setBusy(true); setError("");
    const { ok, json } = await call("POST", { aksi: "gabung", from_id: from.id, to_id: to.id });
    setBusy(false);
    if (!ok) return setError((json.error as string) ?? "Gagal menggabung.");
    onDone(`AS ${from.inisial} digabung ke ${to.inisial}: ${json.dipindah} catatan dipindahkan.`);
  };

  return (
    <Shell title={`Gabung AS ${from.inisial}`} onClose={onClose}
      subtitle="Untuk AS yang dobel / salah ketik. Semua catatan bounty-nya pindah ke AS tujuan, lalu AS ini dihapus.">
      <ErrorBox text={error} />
      <label className={labelCls}>Gabung ke AS</label>
      <SearchableDropdown options={options} value={toId} onChange={setToId} placeholder="Pilih AS yang benar" />
      {to && (
        <p className="mt-3 rounded-lg border border-line bg-panel px-3 py-2 text-[13px] text-body">
          <b className="font-mono">{from.inisial}</b>{from.nama ? ` (${from.nama})` : ""} → <b className="font-mono">{to.inisial}</b>{to.nama ? ` (${to.nama})` : ""}.{" "}
          {from.catatan} catatan pindah; riwayat tiap catatan mencatat penggabungan ini. Tidak bisa dibatalkan otomatis.
        </p>
      )}
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={onClose} className={btnGhost}>Batal</button>
        <button onClick={submit} disabled={busy || !to} className={btnPrimary}>{busy ? "Menggabung…" : "Gabung"}</button>
      </div>
    </Shell>
  );
}

// ─── Hapus ──────────────────────────────────────────────────────────────────
function DeleteModal({ row, onClose, onDone, onMerge }: { row: AsRow; onClose: () => void; onDone: (msg: string) => void; onMerge: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const submit = async () => {
    setBusy(true); setError("");
    const { ok, json } = await call("DELETE", { id: row.id });
    setBusy(false);
    if (!ok) return setError((json.error as string) ?? "Gagal menghapus.");
    onDone(`AS ${row.inisial} dihapus.`);
  };
  // catatan bounty yang sudah dihapus (soft delete) tidak terhitung di kolom Catatan tapi tetap
  // mengunci AS → server menolak; tawarkan Gabung juga di kasus itu.
  const blocked = row.catatan > 0 || !!error;
  return (
    <Shell title={`Hapus AS ${row.inisial}?`} onClose={onClose}
      subtitle={blocked
        ? `AS ini masih punya ${row.catatan} catatan bounty, jadi tidak bisa dihapus. Gabungkan ke AS yang benar.`
        : "AS dihapus permanen dari Master AS."}>
      <ErrorBox text={error} />
      <div className="mt-2 flex justify-end gap-2">
        <button onClick={onClose} className={btnGhost}>Batal</button>
        {blocked
          ? <button onClick={onMerge} className={btnPrimary}>Gabung…</button>
          : <button onClick={submit} disabled={busy}
              className="rounded-xl bg-danger px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-50">{busy ? "Menghapus…" : "Hapus"}</button>}
      </div>
    </Shell>
  );
}
