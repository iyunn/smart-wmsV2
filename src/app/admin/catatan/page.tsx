"use client";

// Catatan User (ROADMAP 9o, ARCHITECTURE D-40) — KHUSUS SUPER ADMIN.
// Mencatat bug / kendala alur / ide yang ditemukan saat memakai SmartWMS supaya tidak lupa,
// lalu "Salin untuk Claude" → markdown siap tempel ke chat pengembang.

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { useSession } from "@/components/SessionContext";
import { copyText } from "@/lib/clipboard";
import {
  HALAMAN_OPTIONS, JENIS_LABEL, NOTE_JENIS, NOTE_PRIORITAS, NOTE_STATUS, PRIORITAS_LABEL, STATUS_LABEL,
  type NoteJenis, type NotePrioritas, type NoteStatus, type UserNote,
  buildNotesMarkdown, sortNotes, waktuWib,
} from "@/lib/userNotes";

type StatusTab = "open" | "selesai" | "all";

const JENIS_STYLE: Record<NoteJenis, string> = {
  bug: "bg-danger/10 border-danger/25 text-danger",
  alur: "bg-warning/10 border-warning/25 text-warning",
  ide: "bg-accent/10 border-accent/25 text-accent",
};
const PRIORITAS_STYLE: Record<NotePrioritas, string> = {
  tinggi: "text-danger",
  sedang: "text-warning",
  rendah: "text-dim",
};
const STATUS_STYLE: Record<NoteStatus, string> = {
  baru: "border-line text-body",
  dikerjakan: "border-accent/40 text-accent",
  selesai: "border-success/40 text-success",
};
// Status pakai tombol ber-ikon, bukan dropdown (Catatan User 18 Des): Proses (jam) & Selesai (centang).
const STATUS_KET: Record<NoteStatus, string> = { baru: "Baru", dikerjakan: "Sedang dikerjakan", selesai: "Selesai" };
const IconJam = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9" /><polyline points="12 7 12 12 15.5 14" />
  </svg>
);
const IconCentang = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);
const IconBaru = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><circle cx="12" cy="12" r="4" /></svg>
);
const STATUS_ICON: Record<NoteStatus, () => React.JSX.Element> = { baru: IconBaru, dikerjakan: IconJam, selesai: IconCentang };
const STATUS_AKTIF: Record<NoteStatus, string> = {
  baru: "border-line-strong bg-field text-heading",
  dikerjakan: "border-accent/50 bg-accent/10 text-accent",
  selesai: "border-success/50 bg-success/10 text-success",
};

function StatusKet({ status }: { status: NoteStatus }) {
  const Ic = STATUS_ICON[status];
  return (
    <span data-status={status} className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-px text-tiny font-semibold ${STATUS_STYLE[status]}`}>
      <Ic /> {STATUS_KET[status]}
    </span>
  );
}

interface FormState {
  judul: string; isi: string; halaman: string; jenis: NoteJenis; prioritas: NotePrioritas; status: NoteStatus; solusi: string;
}
const EMPTY_FORM: FormState = { judul: "", isi: "", halaman: "", jenis: "bug", prioritas: "sedang", status: "baru", solusi: "" };

const inputCls = "w-full bg-field border border-line text-body text-base2 placeholder:text-dim rounded-lg px-3 py-2 focus:outline-none focus:border-accent/50 transition-all";

export default function CatatanUserPage() {
  const router = useRouter();
  const { isSuperAdmin, loading: sessionLoading } = useSession();
  const [notes, setNotes] = useState<UserNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [tab, setTab] = useState<StatusTab>("open");
  const [jenisFilter, setJenisFilter] = useState<NoteJenis | "all">("all");
  const [search, setSearch] = useState("");

  const [editing, setEditing] = useState<UserNote | "new" | null>(null);
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => {
    if (!sessionLoading && !isSuperAdmin) router.push("/");
  }, [sessionLoading, isSuperAdmin, router]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/catatan", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal memuat catatan.");
      setNotes(json.notes);
      setPageError("");
    } catch (e) {
      setPageError(e instanceof Error ? e.message : "Gagal memuat catatan.");
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { if (isSuperAdmin) load(); }, [isSuperAdmin, load]);

  const upsertLocal = useCallback((n: UserNote) => {
    setNotes(prev => prev.some(x => x.id === n.id) ? prev.map(x => x.id === n.id ? n : x) : [n, ...prev]);
  }, []);

  const patchNote = useCallback(async (id: string, patch: Partial<FormState>) => {
    const res = await fetch("/api/catatan", {
      method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, ...patch }),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json.error ?? "Gagal menyimpan.");
    upsertLocal(json.note);
  }, [upsertLocal]);

  const handleStatus = useCallback(async (id: string, status: NoteStatus) => {
    try { await patchNote(id, { status }); } catch (e) { setPageError(e instanceof Error ? e.message : "Gagal mengubah status."); }
  }, [patchNote]);

  const handleDelete = useCallback(async (id: string) => {
    try {
      const res = await fetch("/api/catatan", {
        method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal menghapus.");
      setNotes(prev => prev.filter(n => n.id !== id));
    } catch (e) {
      setPageError(e instanceof Error ? e.message : "Gagal menghapus.");
    }
  }, []);

  const counts = useMemo(() => ({
    open: notes.filter(n => n.status !== "selesai").length,
    selesai: notes.filter(n => n.status === "selesai").length,
    all: notes.length,
  }), [notes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortNotes(notes.filter(n =>
      (tab === "all" || (tab === "selesai" ? n.status === "selesai" : n.status !== "selesai")) &&
      (jenisFilter === "all" || n.jenis === jenisFilter) &&
      (!q || [n.judul, n.isi, n.halaman, n.solusi, n.created_by].some(v => v.toLowerCase().includes(q)))
    ));
  }, [notes, tab, jenisFilter, search]);

  if (sessionLoading || !isSuperAdmin) return null;

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Catatan User" />
        <main className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-heading">Catatan User</h1>
              <p className="mt-0.5 text-xs text-dim">
                Catat bug, kendala alur, atau ide saat memakai SmartWMS supaya tidak lupa. Khusus Super Admin.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={() => setExportOpen(true)} disabled={filtered.length === 0}
                title="Salin catatan yang sedang tampil sebagai teks untuk ditempel ke chat Claude"
                className="flex items-center gap-2 px-4 py-2 rounded-xl border border-line bg-field text-body text-base2 font-medium hover:border-accent/40 hover:text-accent transition-all disabled:opacity-40">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
                Salin untuk Claude ({filtered.length})
              </button>
              <button onClick={() => setEditing("new")}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-heading text-base2 font-semibold hover:from-cyan-400 hover:to-blue-500 transition-all shadow-lg shadow-cyan-500/20">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                Catatan Baru
              </button>
            </div>
          </div>

          {pageError && (
            <div className="flex items-start justify-between gap-3 rounded-xl border border-danger/20 bg-danger/[0.06] px-4 py-3">
              <p className="text-small text-danger">{pageError}</p>
              <button onClick={() => setPageError("")} className="text-small text-danger/70 hover:text-danger" aria-label="Tutup pesan">✕</button>
            </div>
          )}

          {/* Filter */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3">
            <div className="flex items-center gap-1 rounded-xl border border-line bg-field p-1" role="tablist">
              {([["open", "Belum selesai"], ["selesai", "Selesai"], ["all", "Semua"]] as const).map(([key, label]) => (
                <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                  className={`px-3 py-1 rounded-lg text-small font-medium transition-all ${tab === key ? "bg-accent/15 text-accent" : "text-muted hover:text-body"}`}>
                  {label} <span className="tabular-nums opacity-70">{counts[key]}</span>
                </button>
              ))}
            </div>
            <select value={jenisFilter} onChange={e => setJenisFilter(e.target.value as NoteJenis | "all")} aria-label="Filter jenis"
              className="bg-field border border-line text-body text-small rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent/50">
              <option value="all">Semua jenis</option>
              {NOTE_JENIS.map(j => <option key={j} value={j}>{JENIS_LABEL[j]}</option>)}
            </select>
            <input type="text" value={search} onChange={e => setSearch(e.target.value)} placeholder="Cari judul, detail, halaman..."
              className="flex-1 min-w-[200px] bg-field border border-line text-body text-small placeholder:text-dim rounded-lg px-3 py-1.5 focus:outline-none focus:border-accent/50" />
          </div>

          {/* Daftar */}
          {loading ? (
            <p className="text-base2 text-dim text-center py-10">Memuat...</p>
          ) : filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-line px-6 py-12 text-center">
              <p className="text-base2 text-muted">
                {notes.length === 0 ? "Belum ada catatan." : "Tidak ada catatan yang cocok dengan filter."}
              </p>
              {notes.length === 0 && (
                <p className="mt-1 text-small text-dim">Klik &quot;Catatan Baru&quot; saat menemukan bug atau alur yang janggal.</p>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map(n => (
                <NoteCard key={n.id} note={n}
                  onStatus={(s) => handleStatus(n.id, s)}
                  onEdit={() => setEditing(n)}
                  onDelete={() => handleDelete(n.id)} />
              ))}
            </div>
          )}
        </main>
      </div>

      {editing && (
        <NoteModal
          note={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(n) => { upsertLocal(n); setEditing(null); }}
        />
      )}
      {exportOpen && <ExportModal notes={filtered} onClose={() => setExportOpen(false)} />}
    </div>
  );
}

// ─── Kartu catatan ──────────────────────────────────────────────────────────
function NoteCard({ note: n, onStatus, onEdit, onDelete }: {
  note: UserNote; onStatus: (s: NoteStatus) => void; onEdit: () => void; onDelete: () => void;
}) {
  const [confirmDel, setConfirmDel] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const askDelete = () => {
    if (confirmDel) { onDelete(); return; }
    setConfirmDel(true);
    timer.current = setTimeout(() => setConfirmDel(false), 4000);
  };
  const done = n.status === "selesai";

  return (
    <article data-note={n.id} className={`rounded-2xl border border-line bg-surface px-4 py-3 ${done ? "opacity-70" : ""}`}>
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex-1 min-w-[260px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-md border px-1.5 py-px text-nano font-bold uppercase tracking-wider ${JENIS_STYLE[n.jenis]}`}>{JENIS_LABEL[n.jenis]}</span>
            <span className={`text-tiny font-semibold ${PRIORITAS_STYLE[n.prioritas]}`}>● {PRIORITAS_LABEL[n.prioritas]}</span>
            {n.halaman && <span className="rounded-md bg-field px-1.5 py-px text-tiny text-muted">{n.halaman}</span>}
            <StatusKet status={n.status} />
          </div>
          <h3 className={`mt-1 text-base2 font-semibold text-heading ${done ? "line-through decoration-1" : ""}`}>{n.judul}</h3>
          {n.isi && <p className="mt-1 whitespace-pre-wrap break-words text-small text-body">{n.isi}</p>}
          {n.solusi && (
            <p className="mt-1.5 rounded-lg border border-success/20 bg-success/[0.06] px-2 py-1 text-small text-success whitespace-pre-wrap break-words">
              Solusi: {n.solusi}
            </p>
          )}
          <p className="mt-1.5 text-tiny text-dim">
            {n.created_by || "-"} · {waktuWib(n.created_at)}
            {n.updated_at !== n.created_at && <> · diubah {n.updated_by} {waktuWib(n.updated_at)}</>}
            {n.selesai_at && <> · selesai {waktuWib(n.selesai_at)}</>}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Klik tombol yang sedang aktif lagi = kembali ke "Baru" */}
          <button type="button" onClick={() => onStatus(n.status === "dikerjakan" ? "baru" : "dikerjakan")}
            aria-pressed={n.status === "dikerjakan"} aria-label="Proses" data-testid="status-proses"
            title={n.status === "dikerjakan" ? "Sedang dikerjakan — klik lagi untuk kembali ke Baru" : "Tandai sedang dikerjakan"}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-small font-medium transition-all ${
              n.status === "dikerjakan" ? STATUS_AKTIF.dikerjakan : "border-line text-muted hover:text-accent hover:border-accent/40"}`}>
            <IconJam /> Proses
          </button>
          <button type="button" onClick={() => onStatus(done ? "baru" : "selesai")}
            aria-pressed={done} aria-label="Selesai" data-testid="status-selesai"
            title={done ? "Sudah selesai — klik lagi untuk kembali ke Baru" : "Tandai selesai"}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-small font-medium transition-all ${
              done ? STATUS_AKTIF.selesai : "border-line text-muted hover:text-success hover:border-success/40"}`}>
            <IconCentang /> Selesai
          </button>
          <button onClick={onEdit} className="px-2.5 py-1 rounded-lg border border-line text-small text-muted hover:text-accent hover:border-accent/40 transition-all">Edit</button>
          <button onClick={askDelete}
            className={`px-2.5 py-1 rounded-lg border text-small transition-all ${confirmDel ? "border-danger/50 bg-danger/10 text-danger font-semibold" : "border-line text-muted hover:text-danger hover:border-danger/40"}`}>
            {confirmDel ? "Yakin hapus?" : "Hapus"}
          </button>
        </div>
      </div>
    </article>
  );
}

// ─── Modal tambah / edit ────────────────────────────────────────────────────
function NoteModal({ note, onClose, onSaved }: { note: UserNote | null; onClose: () => void; onSaved: (n: UserNote) => void }) {
  const [form, setForm] = useState<FormState>(note
    ? { judul: note.judul, isi: note.isi, halaman: note.halaman, jenis: note.jenis, prioritas: note.prioritas, status: note.status, solusi: note.solusi }
    : EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    if (!form.judul.trim()) { setError("Judul wajib diisi."); return; }
    setSaving(true); setError("");
    try {
      const res = await fetch("/api/catatan", {
        method: note ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(note ? { id: note.id, ...form } : form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal menyimpan.");
      onSaved(json.note);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
      <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-line bg-surface p-6" role="dialog" aria-label={note ? "Edit catatan" : "Catatan baru"}>
        <h3 className="text-sub font-semibold text-heading mb-1">{note ? "Edit Catatan" : "Catatan Baru"}</h3>
        <p className="text-small text-dim mb-4">Tulis langkah sampai masalah muncul, supaya mudah diulang dan diperbaiki.</p>

        {error && <div className="text-small text-danger bg-danger/[0.06] border border-danger/20 rounded-xl px-3 py-2.5 mb-4">{error}</div>}

        <div className="space-y-3">
          <div>
            <label className="block text-small font-medium text-muted mb-1">Judul</label>
            <input value={form.judul} onChange={e => set("judul", e.target.value)} maxLength={150} autoFocus
              placeholder="mis. Dropdown kota Semarang tidak bisa ditutup" className={inputCls} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-small font-medium text-muted mb-1">Jenis</label>
              <div className="flex gap-1">
                {NOTE_JENIS.map(j => (
                  <button key={j} type="button" onClick={() => set("jenis", j)} aria-pressed={form.jenis === j}
                    className={`flex-1 px-2 py-1.5 rounded-lg border text-small font-medium transition-all ${form.jenis === j ? JENIS_STYLE[j] : "border-line text-muted hover:text-body"}`}>
                    {JENIS_LABEL[j]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-small font-medium text-muted mb-1">Prioritas</label>
              <div className="flex gap-1">
                {NOTE_PRIORITAS.map(p => (
                  <button key={p} type="button" onClick={() => set("prioritas", p)} aria-pressed={form.prioritas === p}
                    className={`flex-1 px-2 py-1.5 rounded-lg border text-small font-medium transition-all ${form.prioritas === p ? `border-current bg-field ${PRIORITAS_STYLE[p]}` : "border-line text-muted hover:text-body"}`}>
                    {PRIORITAS_LABEL[p]}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div>
            <label className="block text-small font-medium text-muted mb-1">Halaman / menu</label>
            <input value={form.halaman} onChange={e => set("halaman", e.target.value)} maxLength={100} list="catatan-halaman"
              placeholder="Pilih atau ketik, mis. Pendingan Alokasi" className={inputCls} />
            <datalist id="catatan-halaman">{HALAMAN_OPTIONS.map(h => <option key={h} value={h} />)}</datalist>
          </div>
          <div>
            <label className="block text-small font-medium text-muted mb-1">Detail</label>
            <textarea value={form.isi} onChange={e => set("isi", e.target.value)} maxLength={4000} rows={6}
              placeholder={"Langkah:\n1. Buka ...\n2. Klik ...\nYang terjadi: ...\nSeharusnya: ..."}
              className={`${inputCls} resize-y font-[inherit]`} />
            <p className="mt-0.5 text-right text-nano text-dim tabular-nums">{form.isi.length}/4000</p>
          </div>
          {note && (
            <div className="grid grid-cols-1 sm:grid-cols-[250px_1fr] gap-3">
              <div>
                <span className="block text-small font-medium text-muted mb-1">Status</span>
                <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Status">
                  {NOTE_STATUS.map(s => {
                    const Ic = STATUS_ICON[s];
                    return (
                      <button key={s} type="button" role="radio" aria-checked={form.status === s} onClick={() => set("status", s)}
                        title={STATUS_KET[s]}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-small font-medium ${form.status === s ? STATUS_AKTIF[s] : "border-line text-muted hover:text-heading"}`}>
                        <Ic /> {s === "dikerjakan" ? "Proses" : STATUS_LABEL[s]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block text-small font-medium text-muted mb-1">Solusi / catatan penyelesaian</label>
                <input value={form.solusi} onChange={e => set("solusi", e.target.value)} maxLength={2000}
                  placeholder="mis. diperbaiki di tahap 9n" className={inputCls} />
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 mt-5">
          <button onClick={onClose} className="flex-1 px-4 py-2 rounded-xl border border-line bg-field text-muted text-base2 hover:text-body transition-all">Batal</button>
          <button onClick={submit} disabled={saving}
            className="flex-1 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-heading text-base2 font-semibold hover:from-cyan-400 hover:to-blue-500 transition-all disabled:opacity-50">
            {saving ? "Menyimpan..." : "Simpan"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal "Salin untuk Claude" ─────────────────────────────────────────────
function ExportModal({ notes, onClose }: { notes: UserNote[]; onClose: () => void }) {
  const text = useMemo(() => buildNotesMarkdown(notes), [notes]);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);

  const doCopy = async () => {
    const ok = await copyText(text);
    if (ok) setMsg({ ok: true, text: "Tersalin — tempel (Ctrl+V) di chat Claude." });
    else {
      areaRef.current?.focus(); areaRef.current?.select();
      setMsg({ ok: false, text: "Browser menolak salin otomatis. Teks sudah diblok — tekan Ctrl+C." });
    }
  };
  const doDownload = () => {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `catatan-user-${new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date())}.md`;
    document.body.appendChild(a); a.click(); a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
      <div className="w-full max-w-2xl rounded-2xl border border-line bg-surface p-6" role="dialog" aria-label="Salin untuk Claude">
        <h3 className="text-sub font-semibold text-heading mb-1">Salin untuk Claude</h3>
        <p className="text-small text-dim mb-3">
          {notes.length} catatan sesuai filter yang sedang tampil. Salin lalu tempel di chat, atau unduh sebagai file .md.
        </p>
        <textarea ref={areaRef} readOnly value={text} rows={14} aria-label="Teks catatan"
          className="w-full bg-field border border-line text-body text-small font-mono rounded-lg px-3 py-2 focus:outline-none focus:border-accent/50 resize-y" />
        {msg && <p className={`mt-2 text-small ${msg.ok ? "text-success" : "text-warning"}`}>{msg.text}</p>}
        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="px-4 py-2 rounded-xl border border-line bg-field text-muted text-base2 hover:text-body transition-all">Tutup</button>
          <button onClick={doDownload} className="px-4 py-2 rounded-xl border border-line bg-field text-body text-base2 hover:border-accent/40 hover:text-accent transition-all">Unduh .md</button>
          <button onClick={doCopy}
            className="flex-1 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-heading text-base2 font-semibold hover:from-cyan-400 hover:to-blue-500 transition-all">
            Salin teks
          </button>
        </div>
      </div>
    </div>
  );
}
