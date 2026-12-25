"use client";

import { memo, useCallback, useEffect, useState } from "react";

// Cache saran nilai & dropdown SJ di-invalidate oleh server setiap kali rule berubah
// (src/server/modules/classification/rules.ts) — client tidak perlu memanggilnya lagi.
import type { KeywordRule } from "@/lib/reviewTypes";
import { useKeywordRuleValues } from "@/hooks/useKeywordRuleValues";
import AutocompleteInput from "@/components/review/AutocompleteInput";
import PratinjauDampak, { type AksiAturan, type HasilPratinjau, ambilPratinjau } from "@/components/review/PratinjauDampak";
import RiwayatAturan from "@/components/review/RiwayatAturan";

// ─── Edit Modal ───────────────────────────────────────────────────────────────

interface EditRuleModalProps {
  rule: KeywordRule;
  onClose: () => void;
  onSaved: () => void;
}

const inputCls =
  "w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm text-white placeholder-white/30 outline-none transition-all duration-150 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 hover:border-white/20";
const selectCls =
  "w-full rounded-lg border border-white/10 bg-[#0f1724] px-3 py-2 text-sm text-white outline-none transition-all duration-150 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 hover:border-white/20 appearance-none cursor-pointer";

const EditRuleModal = memo(({ rule, onClose, onSaved }: EditRuleModalProps) => {
  const [keyword, setKeyword] = useState(rule.keyword);
  const [ruleType, setRuleType] = useState<"jenis" | "merk" | "no_merk">(rule.rule_type as "jenis" | "merk" | "no_merk");
  const [value, setValue] = useState(rule.value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [valueMismatch, setValueMismatch] = useState(false);

  const isNoMerk = ruleType === "no_merk";
  const suggestionType = isNoMerk ? null : ruleType as "jenis" | "merk";
  const { values: suggestions, loading: loadingSuggestions } = useKeywordRuleValues(suggestionType);

  // ── Filter suggestions: exclude value rule yang sedang di-edit ─────────
  // Supaya kalau user edit rule "CPU" tanpa ubah value, tidak ke-detect mismatch dengan dirinya sendiri
  // Logic: kalau ada multiple rule dengan value sama persis, OK; kalau cuma 1 (yaitu rule ini), filter out
  // Untuk simplicity: tetap pakai suggestions apa adanya, mismatch check tetap valid karena
  // case-sensitive equal akan return null (existing === trimmed check di AutocompleteInput)
  // Selama user tidak ubah casing value, tidak akan trigger mismatch.

  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  useEffect(() => {
    if (isNoMerk && value !== "Non-Merk") setValue("Non-Merk");
  }, [isNoMerk, value]);

  const [pratinjau, setPratinjau] = useState<HasilPratinjau | null>(null);

  const simpan = useCallback(async (): Promise<string | void> => {
    const res = await fetch("/api/keyword-rules", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: rule.id, keyword, rule_type: ruleType, value }),
    });
    if (!res.ok) { const j = await res.json().catch(() => ({})); return j.error ?? `Gagal menyimpan (HTTP ${res.status}).`; }
    onSaved(); onClose();
  }, [keyword, ruleType, value, rule.id, onClose, onSaved]);

  // 13b: hitung dampak dulu — kalau ada aset yang berubah / aturan kalah, tampilkan pratinjau sebelum menyimpan
  const handleSave = useCallback(async () => {
    if (!keyword.trim()) { setError("Keyword wajib diisi"); return; }
    if (!isNoMerk && !value.trim()) { setError("Value wajib diisi"); return; }
    setSaving(true); setError("");
    try {
      const h = await ambilPratinjau({ aksi: "ubah", id: rule.id!, keyword, rule_type: ruleType, value });
      if (h.jumlah_aset > 0 || (h.kalah?.kalah ?? 0) > 0) { setPratinjau(h); return; }
      const e = await simpan(); if (e) setError(e);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSaving(false);
    }
  }, [keyword, ruleType, value, rule.id, isNoMerk, simpan]);


  const handleBackdrop = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  }, [onClose]);

  const isSaveDisabled = saving || valueMismatch;

  return (
    <div onClick={handleBackdrop} style={{ animation: "fadeIn 180ms ease both" }}
      className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <style>{`@keyframes fadeIn{from{opacity:0}to{opacity:1}}@keyframes slideUp{from{opacity:0;transform:translateY(24px) scale(0.97)}to{opacity:1;transform:translateY(0) scale(1)}}`}</style>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" />
      <div style={{ animation: "slideUp 220ms cubic-bezier(0.16,1,0.3,1) both" }}
        className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#0c1421]/95 shadow-2xl shadow-black/60 backdrop-blur-xl">
        <div className="absolute inset-x-0 top-0 h-px rounded-t-2xl bg-gradient-to-r from-transparent via-cyan-500/50 to-transparent" />
        <div className="flex items-start justify-between px-6 pt-5 pb-4">
          <div>
            <h2 className="text-base font-semibold text-white">Edit Keyword Rule</h2>
            <p className="mt-0.5 text-xs text-white/40">Edit tidak mengubah urutan prioritas. Dampaknya ke aset ditampilkan sebelum disimpan.</p>
          </div>
          <button onClick={onClose} className="ml-4 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/40 transition-colors hover:bg-white/10 hover:text-white">
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M1 1l12 12M13 1L1 13" /></svg>
          </button>
        </div>
        <div className="mx-6 h-px bg-white/5" />
        <div className="flex flex-col gap-4 px-6 py-5">
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold tracking-widest uppercase text-cyan-400/80">Keyword <span className="text-cyan-400">*</span></label>
            <input type="text" value={keyword} onChange={(e) => setKeyword(e.target.value)} className={inputCls}
              placeholder="e.g. DAIKIN, AC SPLIT WALL" suppressHydrationWarning />
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold tracking-widest uppercase text-cyan-400/80">Tipe Rule <span className="text-cyan-400">*</span></label>
            <div className="relative">
              <select value={ruleType}
                onChange={(e) => setRuleType(e.target.value as "jenis" | "merk" | "no_merk")}
                className={selectCls} suppressHydrationWarning>
                <option value="merk">Merk</option>
                <option value="jenis">Jenis</option>
                <option value="no_merk">No Merk (barang generic / tidak bermerek)</option>
              </select>
              <svg className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-white/30" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 4l4 4 4-4" /></svg>
            </div>
          </div>

          {!isNoMerk && (
            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold tracking-widest uppercase text-cyan-400/80">
                {ruleType === "merk" ? "Merk" : "Jenis Barang"} <span className="text-cyan-400">*</span>
              </label>
              <AutocompleteInput
                value={value}
                onChange={setValue}
                suggestions={suggestions}
                loading={loadingSuggestions}
                placeholder={ruleType === "merk" ? "Contoh: DAIKIN" : "Contoh: AC Split"}
                className={inputCls}
                onMismatchChange={({ hasMismatch }) => setValueMismatch(hasMismatch)}
              />
              <p className="text-[10.5px] text-white/30 leading-relaxed">
                Value yang sama (case-insensitive) wajib pakai casing yang sudah ada — untuk konsistensi data.
              </p>
            </div>
          )}

          {isNoMerk && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3.5 py-3">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-amber-400 mt-0.5 shrink-0">
                <circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <p className="text-xs text-amber-300/80 leading-relaxed">
                Aset yang cocok dengan keyword ini akan ditandai sebagai <span className="font-semibold text-amber-300">Non-Merk</span>.
              </p>
            </div>
          )}

          {error && <p className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">{error}</p>}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-white/5 px-6 py-4">
          <button onClick={onClose} disabled={saving} className="rounded-lg px-4 py-2 text-sm text-white/50 transition-colors hover:bg-white/5 hover:text-white disabled:opacity-40">Batal</button>
          <button
            onClick={handleSave}
            disabled={isSaveDisabled}
            title={valueMismatch ? "Casing tidak konsisten — pilih suggestion existing dulu" : undefined}
            className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-5 py-2 text-sm font-medium text-cyan-300 shadow-sm transition-all hover:bg-cyan-500/20 hover:text-cyan-200 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-cyan-500/10"
          >
            {saving ? (<><svg className="animate-spin" width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6.5 1.5A5 5 0 1 1 1.5 6.5" /></svg>Menyimpan…</>) : (<><svg width="13" height="13" viewBox="0 0 13 13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M2 6.5l3.5 3.5 5.5-6" /></svg>Simpan</>)}
          </button>
        </div>
      </div>
      {pratinjau && (
        <PratinjauDampak aksi={{ aksi: "ubah", id: rule.id!, keyword, rule_type: ruleType, value }} awal={pratinjau}
          judul={`Simpan perubahan aturan ${keyword.toUpperCase()}?`} labelTerapkan="Simpan" onTerapkan={simpan} onClose={() => setPratinjau(null)} />
      )}
    </div>
  );
});
EditRuleModal.displayName = "EditRuleModal";

// ─── Rule Type Badge ──────────────────────────────────────────────────────────

const RuleTypeBadge = memo(({ type }: { type: string }) => {
  const config = type === "merk"
    ? { label: "Merk", className: "text-violet-400 bg-violet-400/10 border-violet-400/20" }
    : type === "no_merk"
    ? { label: "No Merk", className: "text-slate-400 bg-slate-400/10 border-slate-400/20" }
    : { label: "Jenis", className: "text-blue-400 bg-blue-400/10 border-blue-400/20" };

  return (
    <span className={`inline-flex items-center text-[10px] font-semibold px-2 py-0.5 rounded-lg border ${config.className}`}>
      {config.label}
    </span>
  );
});
RuleTypeBadge.displayName = "RuleTypeBadge";

// ─── Main Component ───────────────────────────────────────────────────────────

interface KeywordRulesTabProps {
  onRulesChanged?: () => void;
}

const URUT_TIPE: Record<string, number> = { jenis: 0, merk: 1, no_merk: 2 };

export default function KeywordRulesTab({ onRulesChanged }: KeywordRulesTabProps) {
  const [rules, setRules] = useState<KeywordRule[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tipe, setTipe] = useState<"semua" | "jenis" | "merk" | "no_merk">("semua");
  const [editTarget, setEditTarget] = useState<KeywordRule | null>(null);
  const [aksi, setAksi] = useState<{ aksi: AksiAturan; judul: string; catatan?: React.ReactNode; label: string; awal?: HasilPratinjau } | null>(null);
  const [notice, setNotice] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [lihatRiwayat, setLihatRiwayat] = useState(false);
  const [riwayatKey, setRiwayatKey] = useState(0);

  const fetchRules = useCallback(async () => {
    setLoading(true);
    const res = await fetch("/api/keyword-rules").catch(() => null);
    const json = res?.ok ? await res.json().catch(() => null) : null;
    setRules((json?.rules as KeywordRule[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { fetchRules(); }, [fetchRules]);

  const handleSaved = useCallback(() => {
    fetchRules();
    onRulesChanged?.();
    setRiwayatKey((k) => k + 1);
  }, [fetchRules, onRulesChanged]);

  // urutan tampilan = urutan pengecekan per tipe (server sudah mengurutkan suku cadang → prioritas)
  const urut = rules.slice().sort((a, b) => (URUT_TIPE[a.rule_type] ?? 9) - (URUT_TIPE[b.rule_type] ?? 9));
  const nomor = new Map<string, number>();
  const hitung: Record<string, number> = {};
  for (const r of urut) { hitung[r.rule_type] = (hitung[r.rule_type] ?? 0) + 1; nomor.set(r.id!, hitung[r.rule_type]); }
  const sekelompok = (r: KeywordRule) => urut.filter((x) => x.rule_type === r.rule_type && !!x.suku_cadang === !!r.suku_cadang);

  const filtered = urut.filter((r) => {
    if (tipe !== "semua" && r.rule_type !== tipe) return false;
    const q = search.toLowerCase().trim();
    if (!q) return true;
    return r.keyword.toLowerCase().includes(q) || r.value.toLowerCase().includes(q);
  });

  const kirimUrutan = useCallback(async (a: Extract<AksiAturan, { aksi: "pindah" | "suku_cadang" }>): Promise<string | void> => {
    const res = await fetch("/api/keyword-rules/urutan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(a) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return j.error ?? "Gagal menyimpan urutan.";
    setNotice(j.reklasifikasi ? `${j.reklasifikasi} aset diklasifikasi ulang.` : "Urutan disimpan — tidak ada aset yang berubah.");
    handleSaved();
  }, [handleSaved]);

  // ▲▼ & suku cadang: bila tidak ada aset yang berubah langsung disimpan, selain itu pratinjau dulu
  const jalankan = useCallback(async (a: Extract<AksiAturan, { aksi: "pindah" | "suku_cadang" }>, judul: string, label: string) => {
    setBusyId(a.aksi === "pindah" ? a.id : a.ids[0]); setNotice("");
    try {
      const h = await ambilPratinjau(a);
      if (h.jumlah_aset === 0) { const e = await kirimUrutan(a); if (e) setNotice(e); }
      else setAksi({ aksi: a, judul, label, awal: h });
    } catch (e) { setNotice(e instanceof Error ? e.message : String(e)); }
    finally { setBusyId(null); }
  }, [kirimUrutan]);

  const hapus = (rule: KeywordRule) => setAksi({
    aksi: { aksi: "hapus", id: rule.id! }, label: "Hapus aturan",
    judul: `Hapus aturan ${rule.keyword}?`,
    catatan: <>Kalau hanya <b>salah ketik</b>, batalkan dan pakai <b>Edit</b> — Edit tidak mengubah urutan prioritas. Aturan yang dihapus lalu dibuat ulang pindah ke urutan paling bawah.</>,
  });

  const tombol = "flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 text-slate-500 transition-all disabled:opacity-30";

  return (
    <div className="overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.03] shadow-xl shadow-black/30">

      <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.06] px-5 py-3">
        <span className="text-[11px] text-white/40">
          <span className="text-white/70 font-mono">{filtered.length}</span> rule
        </span>
        <div className="flex gap-1">
          {(["semua", "jenis", "merk", "no_merk"] as const).map((t) => (
            <button key={t} onClick={() => setTipe(t)}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${tipe === t ? "bg-white/10 text-white" : "text-white/40 hover:text-white/70"}`}>
              {t === "semua" ? "Semua" : t === "no_merk" ? "No Merk" : t === "jenis" ? "Jenis" : "Merk"}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-white/35">Dicek dari atas: <b className="text-amber-300/80">suku cadang</b> dulu, lalu nomor urut. Aturan pertama yang cocok menang.</p>
        <button onClick={() => setLihatRiwayat((v) => !v)} data-testid="toggle-riwayat"
          className={`ml-auto rounded-lg border px-2.5 py-1 text-[11px] font-semibold ${lihatRiwayat ? "border-cyan-500/40 bg-cyan-500/10 text-cyan-300" : "border-white/10 text-white/40 hover:text-white/70"}`}>
          Riwayat
        </button>
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-600 pointer-events-none" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input type="text" value={search} onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari keyword, value..." suppressHydrationWarning
            className="bg-white/[0.04] border border-white/[0.08] text-slate-300 text-[12px] placeholder:text-slate-600 rounded-xl pl-8 pr-3 py-1.5 w-52 focus:outline-none focus:border-cyan-500/50 focus:bg-white/[0.06] transition-all" />
        </div>
      </div>
      {notice && <p className="border-b border-white/[0.06] px-5 py-2 text-[12px] text-cyan-300" data-testid="rules-notice">{notice}</p>}
      {lihatRiwayat && <RiwayatAturan key={riwayatKey} onBerubah={() => { fetchRules(); onRulesChanged?.(); }} />}

      <div className="grid grid-cols-[44px_1fr_80px_1fr_110px_150px] gap-4 border-b border-white/[0.06] px-5 py-3">
        {["#", "Keyword", "Tipe", "Value", "Suku cadang", ""].map((h, i) => (
          <span key={i} className="text-[10px] font-semibold uppercase tracking-widest text-white/25">{h}</span>
        ))}
      </div>

      {loading ? (
        <div className="divide-y divide-white/5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-5 py-3.5">
              <div className="h-3 rounded bg-white/5" style={{ width: `${20 + (i % 3) * 15}%` }} />
              <div className="h-5 w-12 rounded bg-white/5" />
              <div className="h-3 rounded bg-white/5" style={{ width: `${15 + (i % 2) * 10}%` }} />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center">
          <p className="text-sm font-medium text-white/40">
            {search ? "Tidak ada rule yang cocok" : "Belum ada keyword rule"}
          </p>
          <p className="mt-1 text-xs text-white/20">
            {search ? "Coba kata kunci lain" : "Tambah rule dari tab Review Aset"}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-white/[0.04]">
          {filtered.map((rule) => {
            const grup = sekelompok(rule);
            const pos = grup.findIndex((x) => x.id === rule.id);
            return (
            <div key={rule.id} data-rule={rule.keyword}
              className="grid grid-cols-[44px_1fr_80px_1fr_110px_150px] gap-4 items-center px-5 py-3 hover:bg-white/[0.02] transition-colors group">
              <span className="font-mono text-[11px] text-white/35">{nomor.get(rule.id!)}</span>
              <span className="font-mono text-[12px] text-cyan-400/80 truncate">{rule.keyword}</span>
              <div><RuleTypeBadge type={rule.rule_type} /></div>
              <span className="text-slate-300 text-[12px] truncate">{rule.value}</span>
              <div>
                {rule.rule_type === "jenis" ? (
                  <button disabled={busyId === rule.id} data-testid="toggle-suku-cadang"
                    onClick={() => jalankan({ aksi: "suku_cadang", ids: [rule.id!], nilai: !rule.suku_cadang },
                      rule.suku_cadang ? `Lepas tanda suku cadang ${rule.keyword}?` : `Tandai ${rule.keyword} sebagai suku cadang?`, rule.suku_cadang ? "Lepas tanda" : "Tandai suku cadang")}
                    className={`rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition-all ${rule.suku_cadang ? "border-amber-400/40 bg-amber-400/10 text-amber-300" : "border-white/10 text-white/30 hover:text-white/60"}`}
                    title="Aturan suku cadang selalu menang atas aturan barang biasa (mis. KOMPRESSOR atas COOLER 2 PINTU)">
                    {rule.suku_cadang ? "✓ Suku cadang" : "Barang"}
                  </button>
                ) : <span className="text-[10px] text-white/15">—</span>}
              </div>
              <div className="flex items-center justify-end gap-1.5">
                <button disabled={pos <= 0 || busyId === rule.id} onClick={() => jalankan({ aksi: "pindah", id: rule.id!, arah: "naik" }, `Naikkan prioritas ${rule.keyword}?`, "Naikkan")}
                  className={`${tombol} hover:text-cyan-400`} title="Naikkan prioritas (dicek lebih dulu)" aria-label={`Naikkan ${rule.keyword}`}>▲</button>
                <button disabled={pos < 0 || pos >= grup.length - 1 || busyId === rule.id} onClick={() => jalankan({ aksi: "pindah", id: rule.id!, arah: "turun" }, `Turunkan prioritas ${rule.keyword}?`, "Turunkan")}
                  className={`${tombol} hover:text-cyan-400`} title="Turunkan prioritas" aria-label={`Turunkan ${rule.keyword}`}>▼</button>
                <button onClick={() => setEditTarget(rule)}
                  className={`${tombol} hover:text-cyan-400 hover:border-cyan-500/40`} title="Edit rule" aria-label={`Edit ${rule.keyword}`}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                </button>
                <button onClick={() => hapus(rule)}
                  className={`${tombol} hover:text-rose-400 hover:border-rose-500/40`} title="Hapus rule" aria-label={`Hapus ${rule.keyword}`}>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="3 6 5 6 21 6" />
                    <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                    <path d="M10 11v6M14 11v6" />
                  </svg>
                </button>
              </div>
            </div>
          );})}
        </div>
      )}

      {editTarget && <EditRuleModal rule={editTarget} onClose={() => setEditTarget(null)} onSaved={handleSaved} />}
      {aksi && (
        <PratinjauDampak aksi={aksi.aksi} judul={aksi.judul} catatan={aksi.catatan} labelTerapkan={aksi.label} awal={aksi.awal ?? null}
          onClose={() => setAksi(null)}
          onTerapkan={async () => {
            const a = aksi.aksi;
            if (a.aksi === "hapus") {
              const res = await fetch(`/api/keyword-rules?id=${encodeURIComponent(a.id)}`, { method: "DELETE" });
              const j = await res.json().catch(() => ({}));
              if (!res.ok) return j.error ?? "Gagal menghapus.";
              setNotice(`Aturan dihapus${j.reklasifikasi ? ` — ${j.reklasifikasi} aset diklasifikasi ulang` : ""}.`);
              handleSaved(); return;
            }
            if (a.aksi === "pindah" || a.aksi === "suku_cadang") return kirimUrutan(a);
          }} />
      )}
    </div>
  );
}
