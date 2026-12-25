"use client";

// Meja Mutasi (ROADMAP 9t, tahap 1) — antrean item SJ keluar yang perlu dimutasi di Oracle.
//   Tab "Perlu kode aset" : saran kode otomatis (SN di deskripsi DAT / aset sejenis bebas), bisa
//                           diganti manual, lalu diterapkan sekaligus.
//   Tab "Siap mutasi Oracle": salin kode aset & kode tujuan, centang Oracle ✓ setelah selesai.
// Tahap 2 (lembar Oracle lengkap: Units, Expense Account, Location) menyusul.

import { useCallback, useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { copyText } from "@/lib/clipboard";
import type { BarisDiagnosa, Diagnosa, Saran, SaranAlasan, SaranTanda, StatusDiagnosa } from "@/lib/mutasiSaran";
import { FISIK_LABEL, type FisikStatus } from "@/lib/fisik";

interface Item {
  item_id: string; urutan: number; jenis: string; merk: string; serial_number: string; qty: number;
  is_baru: boolean; keterangan: string; kode_asset: string; no_sj: string; tanggal: string;
  tujuan_kode: string; tujuan_nama: string; sj_id: string;
}
interface PerluItem extends Item { saran: Saran }
interface Aset { kode_asset: string; deskripsi: string; jenis: string; merk: string; gudang: string; bebas?: boolean; fisik?: FisikStatus | null }

const GUDANG_CHIP: Record<string, string> = {
  CGA1: "border-[var(--cga1)]/50 text-[var(--cga1)]", CGA2: "border-[var(--cga2)]/50 text-[var(--cga2)]", CGA3: "border-[var(--cga3)]/50 text-[var(--cga3)]",
};
const FISIK_CHIP: Record<string, string> = {
  baik: "bg-success-50 text-success-700", belum: "bg-panel text-muted", rusak: "bg-orange-50 text-orange-700", service: "bg-warning-50 text-warning-700",
};
function tandaTeks(t: SaranTanda, it: { is_baru: boolean; merk: string }, a?: Aset): string {
  if (t === "gudang_lain") return `${it.is_baru ? "Baru" : "Bekas"} diambil dari ${a?.gudang ?? "gudang lain"} — ${it.is_baru ? "CGA1" : "CGA2"} habis`;
  if (t === "fisik_cek") return `Fisik ${a?.fisik ? FISIK_LABEL[a.fisik].label : "?"} — cek dulu (mungkin sudah selesai service)`;
  return `Merk ${it.merk} tidak ada — merk lain`;
}
interface Data {
  perlu_kode: PerluItem[];
  siap_oracle: Item[];
  aset: Record<string, Aset>;
  stok: Record<string, { CGA1: number; CGA2: number }>;
}

const ALASAN: Record<SaranAlasan, { label: string; cls: string }> = {
  sn: { label: "SN cocok", cls: "bg-success-50 text-success-700" },
  sejenis: { label: "Sejenis", cls: "bg-brand-50 text-brand-700" },
  sejenis_merk_beda: { label: "Merk beda", cls: "bg-warning-50 text-warning-700" },
  sn_terpakai: { label: "SN terpakai", cls: "bg-warning-50 text-warning-700" },
  sn_ganda: { label: "SN ganda", cls: "bg-warning-50 text-warning-700" },
  kosong: { label: "Tidak ada stok", cls: "bg-danger-50 text-danger-700" },
};

const tgl = (s: string) => {
  const d = new Date(s + "T00:00:00");
  return Number.isNaN(d.getTime()) ? s : d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
};

function groupBySJ<T extends Item>(list: T[]) {
  const m = new Map<string, { sj_id: string; no_sj: string; tanggal: string; tujuan_kode: string; tujuan_nama: string; items: T[] }>();
  for (const it of list) {
    if (!m.has(it.sj_id)) m.set(it.sj_id, { sj_id: it.sj_id, no_sj: it.no_sj, tanggal: it.tanggal, tujuan_kode: it.tujuan_kode, tujuan_nama: it.tujuan_nama, items: [] });
    m.get(it.sj_id)!.items.push(it);
  }
  return Array.from(m.values());
}

export default function MejaMutasiPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [tab, setTab] = useState<"kode" | "oracle">("kode");
  const [search, setSearch] = useState("");

  // Tab kode: pilihan kode per item (awal = saran), item yang dicentang untuk diterapkan
  const [pilihan, setPilihan] = useState<Record<string, string>>({});
  const [centang, setCentang] = useState<Set<string>>(new Set());
  const [hasilError, setHasilError] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [cariFor, setCariFor] = useState<PerluItem | null>(null);
  const [diagFor, setDiagFor] = useState<PerluItem | null>(null);
  const [asetExtra, setAsetExtra] = useState<Record<string, Aset>>({});

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/mutasi", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Gagal memuat antrean mutasi.");
      const d = json as Data;
      setData(d);
      // 11e revisi: saran hanya mengisi kode — TIDAK dicentang otomatis. User mengecek & mencentang sendiri per item
      // supaya tidak ada kode yang ikut diterapkan karena asal klik "Terapkan".
      const p: Record<string, string> = {};
      for (const it of d.perlu_kode) if (it.saran.kode_asset) p[it.item_id] = it.saran.kode_asset;
      setPilihan(p); setCentang(new Set()); setHasilError({}); setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat antrean mutasi.");
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const asetOf = useCallback((k: string) => (data?.aset[k] ?? asetExtra[k]), [data, asetExtra]);

  const match = useCallback((it: Item) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [it.no_sj, it.tujuan_kode, it.tujuan_nama, it.jenis, it.merk, it.serial_number, it.kode_asset].some((v) => v.toLowerCase().includes(q));
  }, [search]);

  const perlu = useMemo(() => (data?.perlu_kode ?? []).filter(match), [data, match]);
  const siap = useMemo(() => (data?.siap_oracle ?? []).filter(match), [data, match]);

  // Kode yang dipilih lebih dari sekali di layar ini
  const kembar = useMemo(() => {
    const n = new Map<string, number>();
    for (const [id, k] of Object.entries(pilihan)) if (k.trim() && centang.has(id)) n.set(k.trim(), (n.get(k.trim()) ?? 0) + 1);
    return new Set([...n].filter(([, c]) => c > 1).map(([k]) => k));
  }, [pilihan, centang]);

  const kurangStok = useMemo(() => {
    if (!data) return [];
    const need = new Map<string, number>();
    for (const it of data.perlu_kode) if (it.saran.alasan === "kosong") {
      const k = `${it.jenis || "?"} ${it.is_baru ? "baru" : "bekas"}`;
      need.set(k, (need.get(k) ?? 0) + 1);
    }
    return [...need].map(([k, n]) => `${k}: kurang ${n}`);
  }, [data]);
  // 11e: ringkasan saran yang perlu perhatian
  const perhatian = useMemo(() => {
    const tanda = (t: SaranTanda) => (data?.perlu_kode ?? []).filter((it) => it.saran.kode_asset && (it.saran.tanda ?? []).includes(t)).length;
    return { gudang: tanda("gudang_lain"), fisik: tanda("fisik_cek") };
  }, [data]);

  const terapkan = async () => {
    const assignments = perlu.filter((it) => centang.has(it.item_id) && (pilihan[it.item_id] ?? "").trim())
      .map((it) => ({ item_id: it.item_id, kode_asset: pilihan[it.item_id].trim() }));
    if (assignments.length === 0) return;
    if (kembar.size > 0) { setError(`Kode dipilih lebih dari sekali: ${[...kembar].join(", ")}`); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const kirim = async (a: typeof assignments) => {
        const res = await fetch("/api/mutasi/terapkan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ assignments: a }) });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Gagal menerapkan.");
        return json.hasil as { item_id: string; ok: boolean; error?: string; butuh_konfirmasi?: boolean }[];
      };
      let hasil = await kirim(assignments);
      // Kode yang Data Fisik-nya Hilang / Rusak / Service / Dipinjam → konfirmasi sekali untuk semuanya, lalu kirim ulang.
      const minta = hasil.filter((h) => h.butuh_konfirmasi);
      if (minta.length && window.confirm(`${minta.length} kode perlu konfirmasi:\n\n${minta.map((h) => h.error).join("\n")}\n\nTetap terapkan?`)) {
        const ulang = await kirim(assignments.filter((a) => minta.some((h) => h.item_id === a.item_id)).map((a) => ({ ...a, konfirmasi: true })));
        const byId = new Map(ulang.map((h) => [h.item_id, h]));
        hasil = hasil.map((h) => byId.get(h.item_id) ?? h);
      }
      const ok = hasil.filter((h) => h.ok).length;
      const gagal = Object.fromEntries(hasil.filter((h) => !h.ok).map((h) => [h.item_id, h.error ?? "Gagal"]));
      await load();
      setHasilError(gagal);
      setNotice(`${ok} kode aset disimpan${Object.keys(gagal).length ? `, ${Object.keys(gagal).length} gagal (lihat tanda merah)` : ""}. Item yang sudah ber-kode pindah ke tab "Siap mutasi Oracle".`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal menerapkan.");
    } finally {
      setBusy(false);
    }
  };

  const tandaiOracle = async (it: Item) => {
    setError("");
    const res = await fetch("/api/sj/report", {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ item_id: it.item_id, kode_asset: it.kode_asset, mutasi_oracle_status: true }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ?? "Gagal menandai Oracle."); return; }
    setData((d) => d && { ...d, siap_oracle: d.siap_oracle.filter((x) => x.item_id !== it.item_id) });
    setNotice(`${it.kode_asset} ditandai sudah mutasi Oracle.`);
  };

  const nTerapkan = perlu.filter((it) => centang.has(it.item_id) && (pilihan[it.item_id] ?? "").trim()).length;

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Meja Mutasi" />
        <main className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-heading">Meja Mutasi Oracle</h1>
              <p className="mt-1 max-w-3xl text-[13px] text-muted">
                Barang aktiva di SJ keluar yang belum dimutasi. Kode aset disarankan otomatis — periksa, ganti bila perlu, lalu terapkan.
              </p>
            </div>
            <button onClick={load} className="rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading">Muat ulang</button>
          </div>

          <details className="rounded-xl border border-line bg-surface px-4 py-2.5 text-[12px] text-body" data-testid="cara-pilih">
            <summary className="cursor-pointer font-semibold text-heading">Cara SmartWMS memilih kode aset</summary>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li><b>SN cocok</b> — SN di SJ ditemukan di deskripsi DAT (min. 5 huruf/angka) → aset itu, dari CGA1 / CGA2, walau fisiknya Rusak/Service (diberi tanda).</li>
              <li>Selain itu, <b>jenis barang sama</b>, diurutkan:
                <ol className="mt-1 list-[lower-alpha] space-y-0.5 pl-5">
                  <li>fisik <b>Baik / belum dicek</b> dulu; Rusak / Service paling akhir (mungkin sudah selesai service tapi Data Fisik belum diubah);</li>
                  <li><b>gudang sesuai kondisi</b>: Baru → CGA1, Bekas → CGA2; gudang lain hanya bila yang sesuai habis;</li>
                  <li><b>merk sama</b> dengan di SJ sebelum merk lain;</li>
                  <li>fisik <b>Baik</b> sebelum belum dicek;</li>
                  <li><b>kode aset terkecil</b> (aset paling lama) dulu.</li>
                </ol>
              </li>
              <li>Tidak pernah disarankan: CGA3, fisik Hilang / Dipinjam / Mutasi, aset Allocated / ber-Kode Tujuan / dipakai SJ lain. Satu aset hanya untuk satu item.</li>
              <li><b>Dibagi bertingkat untuk seluruh antrean</b>: semua item dilayani dulu dengan aset paling cocok (fisik tersedia + gudang sesuai + merk sama), baru tingkat berikutnya — jadi item lain tidak &quot;mengambil&quot; aset yang lebih cocok untukmu. Dalam satu tingkat, item yang merk-nya diisi didahulukan, lalu SJ terlama. Klik <b>Kenapa kode ini?</b> untuk melihat semua aset sejenis dan statusnya.</li>
            </ol>
          </details>
          {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-3 text-[13px] text-danger-700">{error}</p>}
          {notice && (
            <div role="status" className="flex items-start justify-between gap-3 rounded-xl border border-success/30 bg-success-50 px-4 py-3">
              <p className="text-[13px] text-success-700">{notice}</p>
              <button onClick={() => setNotice("")} className="text-[13px] text-success-700/70" aria-label="Tutup pesan">✕</button>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-full border border-line bg-panel p-1" role="tablist">
              {([["kode", "Perlu kode aset", data?.perlu_kode.length], ["oracle", "Siap mutasi Oracle", data?.siap_oracle.length]] as const).map(([k, l, n]) => (
                <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${tab === k ? "bg-brand-50 text-brand-700" : "text-muted hover:text-heading"}`}>
                  {l} <span className="tabular-nums opacity-70">{n ?? "…"}</span>
                </button>
              ))}
            </div>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari SJ, toko, jenis, SN, kode…" aria-label="Cari"
              className="ml-auto w-72 rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body placeholder:text-dim" />
          </div>

          {!data ? (
            <p className="py-10 text-center text-[13px] text-dim">Memuat antrean…</p>
          ) : tab === "kode" ? (
            <section className="space-y-3" aria-label="Perlu kode aset">
              {kurangStok.length > 0 && (
                <p className="rounded-xl border border-warning/30 bg-warning-50 px-4 py-2.5 text-[12px] text-warning-700">
                  Tidak ada aset yang bisa dipakai di CGA1 / CGA2 — {kurangStok.join(" · ")}
                </p>
              )}
              {(perhatian.gudang > 0 || perhatian.fisik > 0) && (
                <p className="rounded-xl border border-line bg-surface px-4 py-2.5 text-[12px] text-body" data-testid="ringkas-perhatian">
                  Perlu dicek sebelum diterapkan:{" "}
                  {[perhatian.gudang > 0 && `${perhatian.gudang} saran dari gudang lain (gudang sesuai habis)`,
                    perhatian.fisik > 0 && `${perhatian.fisik} saran berfisik Rusak/Service`].filter(Boolean).join(" · ")}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3">
                <button onClick={() => setCentang(new Set())} className="rounded-lg border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-heading">Kosongkan centang</button>
                <span className="text-[12px] text-dim">{perlu.length} item · {perlu.filter((it) => it.saran.kode_asset).length} punya saran · <b className="text-body">{nTerapkan} dicentang</b> — cek kodenya lalu centang satu per satu</span>
                <button onClick={terapkan} disabled={busy || nTerapkan === 0 || kembar.size > 0}
                  className="ml-auto rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg disabled:opacity-40">
                  {busy ? "Menyimpan…" : `Terapkan ${nTerapkan} kode aset`}
                </button>
              </div>
              {perlu.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">Tidak ada item yang perlu kode aset.</p>
              ) : groupBySJ(perlu).map((g) => (
                <div key={g.sj_id} className="rounded-2xl border border-line bg-surface" data-sj={g.no_sj}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2.5">
                    <span className="font-mono text-[13px] font-bold text-brand-700">{g.no_sj}</span>
                    <span className="text-[12px] text-muted">{tgl(g.tanggal)}</span>
                    <span className="text-[13px] text-body"><b className="font-mono">{g.tujuan_kode}</b> {g.tujuan_nama}</span>
                    <span className="ml-auto text-[12px] text-dim">{g.items.length} item</span>
                  </div>
                  <ul className="divide-y divide-line">
                    {g.items.map((it) => {
                      const kode = pilihan[it.item_id] ?? "";
                      const a = kode ? asetOf(kode) : undefined;
                      const al = ALASAN[it.saran.alasan];
                      const diubah = kode.trim() !== (it.saran.kode_asset ?? "");
                      return (
                        <li key={it.item_id} data-item={it.item_id} className="grid grid-cols-[28px_minmax(0,1.1fr)_minmax(0,1.6fr)] items-start gap-3 px-4 py-2.5">
                          <input type="checkbox" className="mt-1" aria-label={`Konfirmasi kode ${it.jenis}`} title="Centang setelah kode aset dicek" checked={centang.has(it.item_id)} disabled={!kode.trim()}
                            onChange={(e) => setCentang((s) => { const n = new Set(s); if (e.target.checked) n.add(it.item_id); else n.delete(it.item_id); return n; })} />
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold text-heading">{it.jenis} {it.merk && <span className="font-normal text-muted">· {it.merk}</span>}</p>
                            <p className="text-[12px] text-dim">
                              {it.is_baru ? "Baru" : "Bekas"}{it.serial_number ? <> · SN <span className="font-mono text-body">{it.serial_number}</span></> : " · tanpa SN"}
                              {it.qty > 1 && <span className="text-warning-700"> · qty {it.qty} (1 baris = 1 kode)</span>}
                            </p>
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <input value={kode} list={`k-${it.item_id}`} aria-label={`Kode aset ${it.jenis}`}
                                onChange={(e) => { const v = e.target.value.toUpperCase(); setPilihan((p) => ({ ...p, [it.item_id]: v })); setCentang((s) => { const n = new Set(s); n.delete(it.item_id); return n; }); }}
                                placeholder="ketik / pilih kode"
                                className={`w-40 rounded-lg border bg-field px-2.5 py-1.5 font-mono text-[13px] text-body focus:outline-none focus:border-accent ${kembar.has(kode.trim()) || hasilError[it.item_id] ? "border-danger" : "border-line-strong"}`} />
                              <datalist id={`k-${it.item_id}`}>
                                {[it.saran.kode_asset, ...it.saran.kandidat].filter(Boolean).map((k) => {
                                  const x = asetOf(k!);
                                  return <option key={k!} value={k!}>{x ? `${x.gudang} · ${x.fisik ? FISIK_LABEL[x.fisik].label : "belum dicek"} · ${x.deskripsi}` : ""}</option>;
                                })}
                              </datalist>
                              <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${diubah ? "bg-panel text-muted" : al.cls}`}>{diubah ? "Manual" : al.label}</span>
                              <button onClick={() => setCariFor(it)} className="text-[12px] font-semibold text-brand-700 underline underline-offset-2">Cari aset…</button>
                              <button onClick={() => setDiagFor(it)} className="text-[12px] font-semibold text-muted underline decoration-dotted underline-offset-2 hover:text-heading"
                                title="Lihat semua aset sejenis & kenapa kode ini yang disarankan">Kenapa kode ini?</button>
                            </div>
                            <p className="mt-1 flex min-w-0 items-center gap-1.5 text-[12px] text-muted" title={a?.deskripsi}>
                              {a && <span className={`shrink-0 rounded border px-1.5 text-[11px] font-bold ${GUDANG_CHIP[a.gudang] ?? "border-line"}`} data-testid="saran-gudang">{a.gudang}</span>}
                              {a && <span className={`shrink-0 rounded px-1.5 text-[11px] font-semibold ${FISIK_CHIP[a.fisik ?? "belum"] ?? "bg-panel text-muted"}`} data-testid="saran-fisik">{a.fisik ? FISIK_LABEL[a.fisik].label : "belum dicek"}</span>}
                              <span className="min-w-0 truncate">{a ? a.deskripsi : kode.trim() ? <i className="text-dim">kode manual — dicek saat disimpan</i> : null}</span>
                            </p>
                            {!diubah && (it.saran.tanda ?? []).map((t) => (
                              <p key={t} className="mt-0.5 text-[11px] font-semibold text-warning-700" data-testid="saran-tanda">⚠ {tandaTeks(t, it, a)}</p>
                            ))}
                            {!diubah && it.saran.catatan && <p className="text-[11px] text-dim" data-testid="saran-alasan">{it.saran.catatan}</p>}
                            {kembar.has(kode.trim()) && <p className="text-[11px] text-danger-700">Kode ini juga dipilih untuk item lain.</p>}
                            {hasilError[it.item_id] && <p className="text-[11px] text-danger-700">{hasilError[it.item_id]}</p>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          ) : (
            <section className="space-y-3" aria-label="Siap mutasi Oracle">
              <p className="text-[12px] text-dim">
                Salin kode aset → tempel di Oracle (Find Assets, Book IDM_REG_SMG_COM, Assignments) → setelah Done, klik <b className="text-body">Oracle ✓</b>.
                Lembar Oracle lengkap (Units, Expense Account, Location) menyusul di tahap berikutnya.
              </p>
              {siap.length === 0 ? (
                <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">Semua sudah dimutasi Oracle.</p>
              ) : groupBySJ(siap).map((g) => (
                <div key={g.sj_id} className="rounded-2xl border border-line bg-surface">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2.5">
                    <span className="font-mono text-[13px] font-bold text-brand-700">{g.no_sj}</span>
                    <span className="text-[12px] text-muted">{tgl(g.tanggal)}</span>
                    <span className="text-[13px] text-body">Tujuan <CopyChip text={g.tujuan_kode} /> {g.tujuan_nama}</span>
                    <span className="ml-auto text-[12px] text-dim">{g.items.length} item</span>
                  </div>
                  <ul className="divide-y divide-line">
                    {g.items.map((it) => (
                      <li key={it.item_id} className="flex flex-wrap items-center gap-3 px-4 py-2.5" data-oracle={it.kode_asset}>
                        <CopyChip text={it.kode_asset} big />
                        <span className="min-w-0 flex-1 truncate text-[13px] text-body" title={asetOf(it.kode_asset)?.deskripsi}>
                          {it.jenis}{it.merk ? ` · ${it.merk}` : ""} <span className="text-dim">— {asetOf(it.kode_asset)?.deskripsi ?? ""}</span>
                        </span>
                        <button onClick={() => tandaiOracle(it)}
                          className="rounded-lg bg-success-50 px-3 py-1.5 text-[12px] font-semibold text-success-700 hover:brightness-95">Oracle ✓</button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </section>
          )}
        </main>
      </div>

      {diagFor && (
        <DiagnosaModal item={diagFor} onClose={() => setDiagFor(null)}
          onPick={(b) => {
            setAsetExtra((x) => ({ ...x, [b.kode_asset]: { kode_asset: b.kode_asset, deskripsi: b.deskripsi, jenis: b.jenis, merk: b.merk, gudang: b.gudang, fisik: b.fisik } }));
            setPilihan((p) => ({ ...p, [diagFor.item_id]: b.kode_asset }));
            setCentang((st) => { const n = new Set(st); n.delete(diagFor.item_id); return n; });
            setDiagFor(null);
          }} />
      )}
      {cariFor && (
        <CariModal item={cariFor} onClose={() => setCariFor(null)}
          onPick={(a) => {
            setAsetExtra((x) => ({ ...x, [a.kode_asset]: a }));
            setPilihan((p) => ({ ...p, [cariFor.item_id]: a.kode_asset }));
            setCentang((s) => { const n = new Set(s); n.delete(cariFor.item_id); return n; });   // kode baru → cek & centang ulang
            setCariFor(null);
          }} />
      )}
    </div>
  );
}

function CopyChip({ text, big = false }: { text: string; big?: boolean }) {
  const [ok, setOk] = useState(false);
  return (
    <button type="button" title="Klik untuk salin" onClick={async () => { if (await copyText(text)) { setOk(true); setTimeout(() => setOk(false), 1200); } }}
      className={`inline-flex items-center gap-1 rounded-md border border-line-strong bg-field font-mono font-semibold text-heading hover:border-accent ${big ? "px-2.5 py-1 text-[13px]" : "px-1.5 py-0.5 text-[12px]"}`}>
      {text}<span className={`text-[10px] ${ok ? "text-success-700" : "text-dim"}`}>{ok ? "✓ disalin" : "⧉"}</span>
    </button>
  );
}

function CariModal({ item, onClose, onPick }: { item: Item; onClose: () => void; onPick: (a: Aset) => void }) {
  const [q, setQ] = useState(item.serial_number || item.jenis);
  const [hasil, setHasil] = useState<Aset[] | null>(null);
  useEffect(() => {
    const t = setTimeout(async () => {
      if (q.replace(/[^a-z0-9]/gi, "").length < 3) { setHasil([]); return; }
      const res = await fetch(`/api/mutasi?cari=${encodeURIComponent(q)}`, { cache: "no-store" });
      const json = await res.json().catch(() => ({}));
      setHasil(json.hasil ?? []);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Cari aset" className="w-full max-w-2xl rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <h3 className="text-[16px] font-bold text-heading">Cari aset untuk {item.jenis}{item.serial_number ? ` (SN ${item.serial_number})` : ""}</h3>
        <p className="mt-0.5 text-[13px] text-muted">Cari kode aset, SN, atau kata di deskripsi DAT. Aset bebas tampil di atas.</p>
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} aria-label="Kata kunci"
          className="mt-3 w-full rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body focus:outline-none focus:border-accent" />
        <ul className="mt-3 max-h-80 divide-y divide-line overflow-y-auto rounded-lg border border-line">
          {hasil === null ? <li className="px-3 py-4 text-center text-[12px] text-dim">Mencari…</li>
            : hasil.length === 0 ? <li className="px-3 py-4 text-center text-[12px] text-dim">Tidak ada hasil.</li>
            : hasil.map((a) => (
              <li key={a.kode_asset}>
                <button onClick={() => onPick(a)}
                  title={a.bebas ? "Pilih aset ini" : "Aset ini punya catatan / Kode Tujuan / sedang dipakai. Tetap bisa dipilih; server menolak bila dipakai SJ lain yang belum mutasi."}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-panel ${a.bebas ? "" : "opacity-60"}`}>
                  <span className="w-28 shrink-0 font-mono text-[13px] font-semibold text-heading">{a.kode_asset}</span>
                  <span className="min-w-0 flex-1 truncate text-[12px] text-body">{a.deskripsi}</span>
                  <span className="text-[11px] text-dim">{a.gudang} · {a.fisik ? FISIK_LABEL[a.fisik].label : "belum dicek"}</span>
                  <span className={`text-[11px] font-semibold ${a.bebas ? "text-success-700" : "text-danger-700"}`}>{a.bebas ? "bebas" : "tidak bebas"}</span>
                </button>
              </li>
            ))}
        </ul>
        <div className="mt-4 flex justify-end">
          <button onClick={onClose} className="rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading">Tutup</button>
        </div>
      </div>
    </div>
  );
}

// ── 11g: "Kenapa kode ini?" ───────────────────────────────────────────────────
const STATUS_DIAG: Record<StatusDiagnosa, { label: string; cls: string }> = {
  saran: { label: "Saran", cls: "bg-brand-50 text-brand-700" },
  kandidat: { label: "Bisa dipakai", cls: "bg-success-50 text-success-700" },
  item_lain: { label: "Item lain", cls: "bg-plum-50 text-plum-700" },
  tidak_bebas: { label: "Tidak bebas", cls: "bg-danger-50 text-danger-700" },
  fisik: { label: "Fisik", cls: "bg-orange-50 text-orange-700" },
  cga3: { label: "CGA3", cls: "bg-panel text-muted" },
  di_luar_cga: { label: "Bukan CGA", cls: "bg-panel text-muted" },
  jenis_beda: { label: "Jenis DAT beda", cls: "bg-warning-50 text-warning-700" },
};

function DiagnosaModal({ item, onClose, onPick }: { item: Item; onClose: () => void; onPick: (b: BarisDiagnosa) => void }) {
  const [d, setD] = useState<Diagnosa | null>(null);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState<"CGA1" | "CGA2" | "semua">("semua");
  useEffect(() => {
    (async () => {
      const res = await fetch(`/api/mutasi?diagnosa=${encodeURIComponent(item.item_id)}`, { cache: "no-store" });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) setErr(j.error ?? "Gagal memuat rincian."); else setD(j as Diagnosa);
    })();
  }, [item.item_id]);
  const baris = (d?.baris ?? []).filter((b) => filter === "semua" || b.gudang === filter);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-label="Kenapa kode ini" className="flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <h3 className="text-[16px] font-bold text-heading">Aset {item.jenis} untuk item ini</h3>
        <p className="mt-0.5 text-[13px] text-muted">
          {item.is_baru ? "Baru → CGA1 diutamakan" : "Bekas → CGA2 diutamakan"}{item.merk ? ` · merk ${item.merk} diutamakan` : " · merk bebas"} · SJ {item.no_sj}
        </p>
        {err && <p role="alert" className="mt-3 text-[13px] text-danger-700">{err}</p>}
        {!d && !err && <p className="py-8 text-center text-[13px] text-dim">Memuat…</p>}
        {d && (
          <>
            <div className="mt-3 grid gap-2 sm:grid-cols-2" data-testid="diag-ringkas">
              {d.ringkas.map((r) => {
                const m = d.merk_diminta.find((x) => x.gudang === r.gudang);
                return (
                  <div key={r.gudang} className="rounded-xl border border-line bg-panel px-3 py-2 text-[12px] text-body" data-gudang={r.gudang}>
                    <b className="text-heading">{r.gudang}</b>: {r.total} {item.jenis} · <b className="text-success-700">{r.bisa} bisa dipakai</b>
                    {r.item_lain > 0 && <> · {r.item_lain} disarankan ke item lain</>}
                    {r.tidak_bebas > 0 && <> · {r.tidak_bebas} tidak bebas</>}
                    {r.fisik > 0 && <> · {r.fisik} fisik Hilang/Dipinjam/Mutasi</>}
                    {m && <span className="block text-muted">merk {item.merk}: {m.total} ({m.bisa} bisa dipakai)</span>}
                  </div>
                );
              })}
            </div>
            {d.jenis_beda > 0 && (
              <p className="mt-2 rounded-lg border border-warning/30 bg-warning-50 px-3 py-1.5 text-[12px] text-warning-700" data-testid="diag-jenis-beda">
                ⚠ {d.jenis_beda} aset di CGA1/CGA2 deskripsinya mirip &quot;{item.jenis}&quot; tapi jenis di DAT berbeda — tidak pernah ikut disarankan. Perbaiki jenisnya di Kelola Data.
              </p>
            )}
            <div className="mt-3 flex gap-1.5 text-[12px]">
              {(["semua", "CGA1", "CGA2"] as const).map((f) => (
                <button key={f} onClick={() => setFilter(f)} className={`rounded-lg border px-2.5 py-1 font-semibold ${filter === f ? "border-accent bg-brand-50 text-brand-700" : "border-line text-muted"}`}>{f === "semua" ? "Semua" : f}</button>
              ))}
            </div>
            <div className="mt-2 min-h-0 flex-1 overflow-y-auto rounded-lg border border-line">
              <table className="w-full text-[12px]">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                    <th className="px-3 py-1.5">Kode</th><th className="px-3 py-1.5">Gudang</th><th className="px-3 py-1.5">Merk</th><th className="px-3 py-1.5">Fisik</th><th className="px-3 py-1.5">Status</th><th className="px-3 py-1.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-line" data-testid="diag-baris">
                  {baris.map((b) => (
                    <tr key={b.kode_asset} data-kode={b.kode_asset} data-status={b.status} title={b.deskripsi}>
                      <td className="px-3 py-1.5 font-mono font-semibold text-heading">{b.kode_asset}</td>
                      <td className={`px-3 py-1.5 font-semibold ${GUDANG_CHIP[b.gudang]?.split(" ").pop() ?? "text-muted"}`}>{b.gudang}</td>
                      <td className="px-3 py-1.5 text-body">{b.merk}{b.status === "jenis_beda" && <span className="block text-[11px] text-dim">jenis: {b.jenis || "—"}</span>}</td>
                      <td className="px-3 py-1.5 text-muted">{b.fisik ? FISIK_LABEL[b.fisik].label : "belum dicek"}</td>
                      <td className="px-3 py-1.5"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${STATUS_DIAG[b.status].cls}`}>{STATUS_DIAG[b.status].label}</span>
                        <span className="ml-1.5 text-[11px] text-muted">{b.info}</span></td>
                      <td className="px-3 py-1.5 text-right">
                        {b.status === "kandidat" && <button onClick={() => onPick(b)} className="rounded-md border border-line px-2 py-0.5 text-[11px] font-semibold text-brand-700 hover:bg-panel">Pakai</button>}
                      </td>
                    </tr>
                  ))}
                  {baris.length === 0 && <tr><td colSpan={6} className="px-3 py-4 text-center text-dim">Tidak ada aset {item.jenis} di sini.</td></tr>}
                </tbody>
              </table>
            </div>
          </>
        )}
        <div className="mt-4 flex justify-end">
          <button onClick={onClose} className="rounded-xl border border-line-strong px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading">Tutup</button>
        </div>
      </div>
    </div>
  );
}
