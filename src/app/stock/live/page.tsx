"use client";

/**
 * Live Stock — halaman idle/screensaver.
 * Menampilkan stock per Jenis Barang (akumulasi CGA1 + CGA2; CGA3 = calon musnah, tampil sebagai kartu terpisah dan
 * tidak ikut total / tersedia / %). Panel "DAT vs Fisik" per jenis + pie kecil komposisi CGA1/CGA2/CGA3 (24 Des).
 *
 * Layout:
 *   - Kiri: tabel list Jenis + jumlah item (klik untuk pilih)
 *   - Kanan: angka besar (total item jenis terpilih) + nama jenis
 *            + List Merk (breakdown per merk)
 *            + Pie chart (proporsi jenis ini vs total CGA1+CGA2)
 *
 * Mode idle: auto-cycle antar jenis tiap beberapa detik (bisa di-pause,
 * dan tetap bisa diklik manual di tabel kiri).
 *
 * Theme-aware: pakai CSS token var(--...) agar ikut dark/light.
 */

import { memo, useState, useEffect, useCallback, useRef, useMemo } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import ThemeToggle from "@/components/ThemeToggle";
import {
  PieChart, Pie, Cell,
} from "recharts";
import { KELOMPOK, type KelompokId } from "@/lib/fisikSummary";
import { tglPendekWib } from "@/lib/dates";

type FisikPerStatus = Record<"baik" | "mutasi" | "hilang" | "rusak" | "service" | "dipinjam" | "belum", number>;
const kelompokDari = (f: FisikPerStatus): Record<KelompokId, number> =>
  Object.fromEntries(KELOMPOK.map((k) => [k.id, k.status.reduce((n, s) => n + (f[s as keyof FisikPerStatus] ?? 0), 0)])) as Record<KelompokId, number>;

interface MerkCount { merk: string; count: number }
interface SubCoceCount { subCoce: string; count: number }
interface JenisStock {
  jenis: string;
  kategori: string;
  total: number;
  cga1: number;
  cga2: number;
  merkBreakdown: MerkCount[];
  nonProdsus: number;
  nonProdsusCga1: number;
  nonProdsusCga2: number;
  prodsus: number;
  prodsusCga1: number;
  prodsusCga2: number;
  prodsusBreakdown: SubCoceCount[];
  /** siap kirim: tidak dialokasikan & Data Fisik Baik / belum dicek (opsi A, bedah 18 Des) */
  tersedia: number; tersediaCga1: number; tersediaCga2: number;
  dialokasikan: number; fisikBermasalah: number;
  cga3: number; nonProdsusCga3: number; prodsusCga3: number;
  fisik: FisikPerStatus; atLebih: number; terakhirDicek: string | null;
}
interface LiveStockData {
  jenisList: JenisStock[];
  totalStock: number;
  totalTersedia: number;
  totalCGA1: number;
  totalCGA2: number;
  totalCGA3: number;
  fisikTotal: FisikPerStatus | null;
  atLebihTotal: number;
  updatedAt: string | null;
}

const CYCLE_MS = 6000;         // ganti jenis tiap 6 detik saat auto-cycle
const REFRESH_MS = 60000;      // re-fetch data tiap 60 detik (idle screen)

// Ekstrak kode kategori: "C - PERALATAN KOMPUTER" → "C"
function extractKategoriCode(kategori: string): string {
  const idx = kategori.indexOf(" - ");
  return idx > 0 ? kategori.slice(0, idx).trim() : kategori;
}

// Format timestamp DAT update untuk info bar
function formatUpdatedAt(iso: string | null): string {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }) +
      " " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
  } catch { return "-"; }
}

interface KategoriGroup {
  kategori: string;              // label penuh, mis. "C - PERALATAN KOMPUTER"
  items: { jenis: JenisStock; flatIdx: number }[];
}

function LiveStockPage() {
  const [data, setData]         = useState<LiveStockData | null>(null);
  const [loading, setLoading]   = useState(true);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [autoCycle, setAutoCycle]     = useState(true);
  const [fullscreen, setFullscreen]   = useState(false);
  const [now, setNow]                 = useState<Date | null>(null);
  const [cycleProgress, setCycleProgress] = useState(0);

  const cycleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const pieBoxRef = useRef<HTMLDivElement | null>(null);
  const [pieSize, setPieSize] = useState(260);

  // Ukur kontainer pie → skala pie responsif (andal, tanpa ResponsiveContainer
  // yang bermasalah saat mount). ResizeObserver update saat viewport/zoom berubah.
  useEffect(() => {
    const el = pieBoxRef.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      if (w > 0) setPieSize(Math.max(140, Math.min(300, w)));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [loading, selectedIdx]);

  // Auto-scroll tabel kiri ke item aktif (biar highlight selalu kelihatan saat cycle)
  useEffect(() => {
    activeRowRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedIdx]);

  // ── Fetch data ────────────────────────────────────────────────────────────
  const fetchData = useCallback(async () => {
    try {
      const res = await fetch("/api/stock/live");
      const json = await res.json();
      if (json.success) {
        setData({
          jenisList: json.jenisList ?? [],
          totalStock: json.totalStock ?? 0,
          totalTersedia: json.totalTersedia ?? 0,
          totalCGA1: json.totalCGA1 ?? 0,
          totalCGA2: json.totalCGA2 ?? 0,
          totalCGA3: json.totalCGA3 ?? 0,
          fisikTotal: json.fisikTotal ?? null,
          atLebihTotal: json.atLebihTotal ?? 0,
          updatedAt: json.updatedAt ?? null,
        });
      }
    } catch { /* silent — idle screen, jangan crash */ }
    finally { setLoading(false); }
  }, []);

  useEffect(() => {
    fetchData();
    const t = setInterval(fetchData, REFRESH_MS);
    return () => clearInterval(t);
  }, [fetchData]);

  // ── Auto-cycle antar jenis ─────────────────────────────────────────────────
  useEffect(() => {
    if (cycleRef.current) clearInterval(cycleRef.current);
    setCycleProgress(0);
    if (!autoCycle || !data || data.jenisList.length === 0) return;

    cycleRef.current = setInterval(() => {
      setSelectedIdx(prev => (prev + 1) % data.jenisList.length);
      setCycleProgress(0);
    }, CYCLE_MS);

    return () => { if (cycleRef.current) clearInterval(cycleRef.current); };
  }, [autoCycle, data]);

  // Progress bar auto-cycle — naik smooth dari 0→100 tiap siklus
  useEffect(() => {
    if (!autoCycle) { setCycleProgress(0); return; }
    const STEP = 50; // ms
    const timer = setInterval(() => {
      setCycleProgress(prev => Math.min(100, prev + (STEP / CYCLE_MS) * 100));
    }, STEP);
    return () => clearInterval(timer);
  }, [autoCycle, selectedIdx]);

  // Reset progress tiap ganti jenis (klik manual atau cycle)
  useEffect(() => { setCycleProgress(0); }, [selectedIdx]);

  // Jam live — update tiap detik (untuk info bar idle screen)
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Klik manual: pilih jenis + pause auto-cycle sementara
  const handleSelect = useCallback((idx: number) => {
    setSelectedIdx(idx);
    setAutoCycle(false);
  }, []);

  // ── Fullscreen (mode idle/screensaver untuk monitor kantor) ────────────────
  const toggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await wrapperRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch { /* browser tolak / tidak didukung — abaikan */ }
  }, []);

  // Sync state saat user keluar fullscreen via ESC / tombol browser
  useEffect(() => {
    const onFsChange = () => setFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  // Saat masuk fullscreen, aktifkan auto-cycle otomatis (mode idle)
  useEffect(() => {
    if (fullscreen) setAutoCycle(true);
  }, [fullscreen]);

  // ── Grouping per kategori + sort A-Z ────────────────────────────────────
  // Kategori diurut A-Z (by kode), jenis di dalam tiap kategori diurut A-Z.
  // flatOrder = urutan jenis mengikuti tampilan grouped, untuk auto-cycle.
  const { grouped, flatOrder } = useMemo(() => {
    const list = data?.jenisList ?? [];
    const byKat = new Map<string, JenisStock[]>();
    for (const j of list) {
      const key = j.kategori || "Tanpa Kategori";
      if (!byKat.has(key)) byKat.set(key, []);
      byKat.get(key)!.push(j);
    }
    // Sort kategori A-Z by kode, jenis A-Z by nama
    const sortedKats = Array.from(byKat.keys()).sort((a, b) =>
      extractKategoriCode(a).localeCompare(extractKategoriCode(b), "id") || a.localeCompare(b, "id")
    );
    const flat: JenisStock[] = [];
    const groups: KategoriGroup[] = sortedKats.map(kat => {
      const items = byKat.get(kat)!.slice().sort((a, b) => a.jenis.localeCompare(b.jenis, "id"));
      const withIdx = items.map(j => {
        const flatIdx = flat.length;
        flat.push(j);
        return { jenis: j, flatIdx };
      });
      return { kategori: kat, items: withIdx };
    });
    return { grouped: groups, flatOrder: flat };
  }, [data]);

  const jenisList = flatOrder;
  const selected  = jenisList[selectedIdx] ?? null;

  // Top 10 jenis dengan stock terbanyak (dari seluruh data, bukan cuma terpilih)
  const top10 = useMemo(() => {
    const all = data?.jenisList ?? [];
    return [...all].sort((a, b) => b.total - a.total).slice(0, 10);
  }, [data]);
  const totalCGADisplay = (data?.totalCGA1 ?? 0) + (data?.totalCGA2 ?? 0);

  // Pie: jenis terpilih vs sisa total CGA1+CGA2
  const pieData = useMemo(() => {
    if (!selected || totalCGADisplay === 0) return [];
    return [
      { name: selected.jenis, value: selected.total },
      { name: "Jenis Lain", value: Math.max(0, totalCGADisplay - selected.total) },
    ];
  }, [selected, totalCGADisplay]);

  const pct = selected && totalCGADisplay > 0
    ? ((selected.total / totalCGADisplay) * 100).toFixed(1)
    : "0";

  return (
    <div ref={wrapperRef} className="flex h-screen overflow-hidden theme-surface">
      {!fullscreen && <Sidebar />}
      <div className="flex flex-1 flex-col overflow-hidden">
        {!fullscreen && <Topbar title="Live Stock" />}
        <main className="flex-1 min-h-0 overflow-hidden px-[clamp(0.75rem,2vw,1.5rem)] py-[clamp(0.5rem,1.5vh,1.25rem)] flex flex-col">

          {/* Header bar — info bar ala papan bandara (selalu tampil) */}
          <div className="mb-[clamp(0.5rem,1.5vh,1.25rem)] flex items-start justify-between gap-4 flex-wrap">
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline gap-4">
                <span className="font-mono font-bold tabular-nums leading-none" style={{ color: "var(--text)", fontSize: "clamp(1.8rem, 3vw, 2.5rem)" }}>
                  {now ? now.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" }).replace(/\./g, ".") : "--.--.--"}
                </span>
                <span className="font-semibold tracking-tight" style={{ color: "var(--text)", fontSize: "clamp(1.4rem, 2.4vw, 2rem)" }}>
                  {now ? now.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }).toUpperCase() : ""}
                </span>
              </div>
              <span className="text-[15px]" style={{ color: "var(--text-muted)" }}>
                Live Stock — CGA1 + CGA2 · DAT update: {formatUpdatedAt(data?.updatedAt ?? null)}
                {data && <> · stok DAT {data.totalStock.toLocaleString()} · <b data-testid="ls-total-tersedia">tersedia {data.totalTersedia.toLocaleString()}</b></>}
                {data?.fisikTotal && (() => {
                  const k = kelompokDari(data.fisikTotal);
                  return <> · <span data-testid="ls-header-fisik">ada di gudang {(k.baik + k.rs).toLocaleString()}{data.atLebihTotal > 0 && ` + ${data.atLebihTotal} AT Lebih`}</span></>;
                })()}
                {data && data.totalCGA3 > 0 && <> · CGA3 {data.totalCGA3.toLocaleString()} (di luar stok)</>}
              </span>
            </div>
            <div className="flex items-center gap-3">
              {/* Toggle auto-cycle */}
              <button
                onClick={() => setAutoCycle(v => !v)}
                className="flex items-center gap-2 px-3 py-2 rounded-xl border text-[12px] font-medium transition-all"
                style={{
                  borderColor: "var(--border)",
                  background: autoCycle ? "var(--accent-soft)" : "var(--surface-2)",
                  color: autoCycle ? "var(--accent)" : "var(--text-muted)",
                }}
                title={autoCycle ? "Auto-cycle aktif — klik untuk pause" : "Auto-cycle pause — klik untuk aktifkan"}
              >
                {autoCycle ? <PauseIcon /> : <PlayIcon />}
                {autoCycle ? "Auto" : "Manual"}
              </button>
              {/* Tombol Fullscreen (mode idle/screensaver) */}
              <button
                onClick={toggleFullscreen}
                className="flex items-center gap-2 px-3 py-2 rounded-xl border text-[12px] font-medium transition-all"
                style={{ borderColor: "var(--border)", background: "var(--surface-2)", color: "var(--text-muted)" }}
                title={fullscreen ? "Keluar fullscreen (ESC)" : "Mode layar penuh (idle screen)"}
              >
                {fullscreen ? <ExitFullscreenIcon /> : <FullscreenIcon />}
                {fullscreen ? "Keluar" : "Fullscreen"}
              </button>
              {!fullscreen && <div className="w-[150px]"><ThemeToggle /></div>}
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center flex-1 min-h-0" style={{ color: "var(--text-dim)" }}>
              Memuat data stock...
            </div>
          ) : jenisList.length === 0 ? (
            <div className="flex items-center justify-center flex-1 min-h-0" style={{ color: "var(--text-dim)" }}>
              Belum ada data stock. Upload DAT terlebih dahulu.
            </div>
          ) : (
            <div className="grid grid-cols-[minmax(200px,300px)_1fr] gap-4 flex-1 min-h-0">

              {/* ── KIRI: Tabel Jenis ─────────────────────────────────────── */}
              <div className="rounded-2xl border overflow-hidden flex flex-col"
                style={{ borderColor: "var(--border)", background: "var(--surface)" }}>
                {/* Progress bar auto-cycle — habis tiap siklus, tanda kapan ganti jenis */}
                <div className="h-0.5 w-full" style={{ background: "var(--surface-3)" }}>
                  <div className="h-full transition-none"
                    style={{
                      width: autoCycle ? `${cycleProgress}%` : "0%",
                      background: "var(--accent)",
                    }}
                  />
                </div>
                <div className="px-4 py-3 border-b flex items-center justify-between"
                  style={{ borderColor: "var(--border)" }}>
                  <span className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>
                    Jenis Barang
                  </span>
                  <span className="text-[11px] font-mono" style={{ color: "var(--text-dim)" }}>
                    {jenisList.length} jenis
                  </span>
                </div>
                <div className="flex-1 overflow-y-auto">
                  {grouped.map((group) => (
                    <div key={group.kategori}>
                      {/* Header kategori */}
                      <div className="sticky top-0 z-10 px-4 py-1.5 border-b backdrop-blur-sm"
                        style={{ borderColor: "var(--border)", background: "var(--surface-3)" }}>
                        <span className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>
                          {group.kategori}
                        </span>
                      </div>
                      {group.items.map(({ jenis: j, flatIdx }) => {
                        const active = flatIdx === selectedIdx;
                        return (
                          <button
                            key={j.jenis}
                            ref={active ? activeRowRef : undefined}
                            onClick={() => handleSelect(flatIdx)}
                            className="w-full flex items-center justify-between gap-3 px-4 py-2 text-left transition-all border-l-2"
                            style={{
                              borderLeftColor: active ? "var(--accent)" : "transparent",
                              background: active ? "var(--accent-soft)" : "transparent",
                            }}
                          >
                            <span className="text-[clamp(13px,1vw,16px)] truncate"
                              style={{ color: active ? "var(--accent)" : "var(--text)", fontWeight: active ? 600 : 400 }}
                              title={j.jenis}>
                              {j.jenis}
                            </span>
                            <span className="flex items-baseline gap-1.5 shrink-0" title={`Stok DAT ${j.total} · tersedia ${j.tersedia}`}>
                              {j.tersedia !== j.total && (
                                <span className="text-[clamp(11px,0.8vw,13px)] font-mono" style={{ color: "var(--text-dim)" }} data-testid="ls-tersedia">
                                  {j.tersedia.toLocaleString()} siap ·
                                </span>
                              )}
                              <span className="text-[clamp(13px,1vw,16px)] font-mono font-semibold"
                                style={{ color: active ? "var(--accent)" : "var(--text-muted)" }}>
                                {j.total.toLocaleString()}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {/* ── KANAN: Detail jenis terpilih ──────────────────────────── */}
              {selected && (
                <div className="rounded-2xl border overflow-hidden grid grid-cols-[1fr_minmax(180px,280px)] min-w-0"
                  style={{ borderColor: "var(--border)", background: "var(--surface)" }}>

                  {/* Kolom utama */}
                  <div className="flex flex-col p-[clamp(1rem,2.5vw,2rem)] overflow-y-auto min-w-0">
                    {/* ── ATAS: Total stock + (LIVE STOCK label + pie) ── */}
                    <div className="flex items-start gap-[clamp(1rem,3vw,2.5rem)]">
                      <div className="flex-1 min-w-0">
                        <p className="text-[15px] uppercase tracking-widest mb-2" style={{ color: "var(--text-muted)" }}>
                          Total Stock
                        </p>
                        <div className="flex items-baseline gap-4">
                          <span className="font-mono font-bold leading-none tabular-nums"
                            style={{ color: "var(--accent)", fontSize: "clamp(4rem, 12vmin, 11rem)" }}>
                            {selected.total.toLocaleString()}
                          </span>
                          <span className="text-[22px]" style={{ color: "var(--text-dim)" }}>item</span>
                        </div>
                        {/* Opsi A: stok DAT tetap (cocok dengan Oracle) + yang benar-benar siap kirim */}
                        <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1" data-testid="ls-detail-tersedia">
                          <span className="text-[clamp(15px,1.6vw,22px)] font-semibold" style={{ color: "var(--text)" }}>
                            Tersedia <span className="font-mono">{selected.tersedia.toLocaleString()}</span>
                          </span>
                          <span className="text-[clamp(12px,1.1vw,15px)]" style={{ color: "var(--text-muted)" }}>
                            CGA1 {selected.tersediaCga1.toLocaleString()} · CGA2 {selected.tersediaCga2.toLocaleString()}
                            {selected.dialokasikan > 0 && <> · dialokasikan {selected.dialokasikan.toLocaleString()}</>}
                            {selected.fisikBermasalah > 0 && <> · fisik bukan Baik {selected.fisikBermasalah.toLocaleString()}</>}
                          </span>
                        </div>
                        <h2 className="mt-[clamp(0.5rem,1.5vmin,1.25rem)] font-bold leading-tight [overflow-wrap:normal] [word-break:normal]" style={{ color: "var(--text)", fontSize: "clamp(1.4rem, 2.6vw, 3rem)" }}>
                          {selected.jenis}
                        </h2>
                        <p className="text-[16px] mt-1.5" style={{ color: "var(--text-dim)" }}>
                          {selected.kategori}
                        </p>
                        {/* layar < 1536 px: pie kecil versi ringkas di bawah nama jenis */}
                        <MiniPieCGA cga1={selected.cga1} cga2={selected.cga2} cga3={selected.cga3} varian="ringkas" />
                      </div>

                      {/* Pie kecil: komposisi CGA1 / CGA2 / CGA3 jenis terpilih (mengisi ruang kosong) */}
                      <MiniPieCGA cga1={selected.cga1} cga2={selected.cga2} cga3={selected.cga3} varian="besar" />

                      {/* Kolom kanan: LIVE STOCK label di ATAS, pie di bawahnya */}
                      <div className="flex flex-col items-center w-[clamp(120px,18vw,300px)] shrink-0">
                        <span className="font-bold tracking-tight mb-3" style={{ color: "var(--text)", fontSize: "clamp(1.6rem, 2.6vw, 2.2rem)" }}>
                          LIVE STOCK
                        </span>
                        <div ref={pieBoxRef} className="relative w-full max-w-[300px] aspect-square mx-auto" title={`${selected.total.toLocaleString()} item ${selected.jenis} dari total ${totalCGADisplay.toLocaleString()} item seluruh jenis (CGA1 + CGA2)`}>
                          <PieChart width={pieSize} height={pieSize}>
                            <Pie
                              data={pieData} dataKey="value" nameKey="name"
                              cx="50%" cy="50%"
                              innerRadius={pieSize * 0.347} outerRadius={pieSize * 0.487}
                              startAngle={90} endAngle={-270} stroke="none"
                              isAnimationActive={false}
                            >
                              <Cell fill="var(--accent)" />
                              <Cell fill="var(--surface-3)" />
                            </Pie>
                          </PieChart>
                          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                            <span className="font-mono font-bold leading-none" style={{ color: "var(--accent)", fontSize: "clamp(2.5rem, 4vw, 3.5rem)" }}>{pct}%</span>
                            <span className="text-[13px] mt-2 text-center leading-tight tracking-wide" style={{ color: "var(--text-dim)" }}>DARI TOTAL<br/>CGA</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Divider */}
                    <div className="h-px w-full my-[clamp(0.75rem,2vmin,1.75rem)]" style={{ background: "var(--border)" }} />

                    {/* ── BAWAH: Non-prodsus + Prodsus + List Prodsus ── */}
                    <div className="grid grid-cols-[1fr_1fr_minmax(160px,240px)] gap-4 min-w-0">
                      {/* NON-PRODSUS */}
                      <ProdsusBlock
                        label="NON-PRODSUS"
                        value={selected.nonProdsus}
                        cga1={selected.nonProdsusCga1}
                        cga2={selected.nonProdsusCga2}
                        cga3={selected.nonProdsusCga3}
                      />
                      {/* PRODSUS */}
                      <ProdsusBlock
                        label="PRODSUS"
                        value={selected.prodsus}
                        cga1={selected.prodsusCga1}
                        cga2={selected.prodsusCga2}
                        cga3={selected.prodsusCga3}
                      />
                      {/* LIST PRODSUS */}
                      <div className="rounded-xl border flex flex-col overflow-hidden"
                        style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}>
                        <div className="px-4 py-3 border-b" style={{ borderColor: "var(--border)" }}>
                          <p className="text-[12px] font-semibold uppercase tracking-widest" style={{ color: "var(--text)" }}>
                            List Prodsus
                          </p>
                          <p className="text-[10px] mt-0.5" style={{ color: "var(--text-dim)" }}>
                            {selected.prodsusBreakdown.length} produk khusus
                          </p>
                        </div>
                        <div className="flex-1 overflow-y-auto p-3 max-h-[220px]">
                          {selected.prodsusBreakdown.length === 0 ? (
                            <p className="text-[12px] text-center py-4" style={{ color: "var(--text-dim)" }}>
                              Tidak ada prodsus
                            </p>
                          ) : selected.prodsusBreakdown.map((p) => {
                            const pPct = selected.prodsus > 0 ? (p.count / selected.prodsus) * 100 : 0;
                            return (
                              <div key={p.subCoce} className="px-1 py-1.5">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <span className="text-[12px] truncate" style={{ color: "var(--text)" }} title={p.subCoce}>{p.subCoce}</span>
                                  <span className="text-[12px] font-mono font-semibold shrink-0" style={{ color: "var(--accent)" }}>{p.count.toLocaleString()}</span>
                                </div>
                                <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--surface-3)" }}>
                                  <div className="h-full rounded-full" style={{ width: `${pPct}%`, background: "var(--accent)" }} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>

                    {/* DAT vs Fisik (hasil SO / Data Fisik) */}
                    <DatVsFisik j={selected} />

                    {/* (Legend "x item dari total" dipindah ke tooltip pie besar — ruang untuk panel DAT vs Fisik) */}
                  </div>

                  {/* Kolom kanan: List Merk (atas) + Top 10 (bawah) */}
                  <div className="border-l flex flex-col min-h-0" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }}>
                    {/* ── ATAS: List Merk (setengah) ── */}
                    <div className="flex flex-col min-h-0 basis-1/2">
                      <div className="px-5 py-4 border-b shrink-0" style={{ borderColor: "var(--border)" }}>
                        <p className="text-[12px] font-semibold uppercase tracking-widest" style={{ color: "var(--text)" }}>
                          List Merk
                        </p>
                        <p className="text-[10px] mt-0.5" style={{ color: "var(--text-dim)" }}>
                          {selected.merkBreakdown.length} merk · {selected.jenis}
                        </p>
                      </div>
                      <div className="flex-1 overflow-y-auto p-3 min-h-0">
                        {selected.merkBreakdown.map((m) => {
                          const merkPct = selected.total > 0 ? (m.count / selected.total) * 100 : 0;
                          return (
                            <div key={m.merk} className="px-2 py-2 rounded-lg">
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-[clamp(13px,1vw,16px)] truncate" style={{ color: "var(--text)" }} title={m.merk}>{m.merk}</span>
                                <span className="text-[clamp(13px,1vw,16px)] font-mono font-semibold shrink-0" style={{ color: "var(--accent)" }}>{m.count.toLocaleString()}</span>
                              </div>
                              <div className="h-1.5 rounded-full overflow-hidden" style={{ background: "var(--surface-3)" }}>
                                <div className="h-full rounded-full" style={{ width: `${merkPct}%`, background: "var(--accent)" }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* ── BAWAH: Top 10 stock terbanyak (setengah) ── */}
                    <div className="flex flex-col min-h-0 basis-1/2 border-t" style={{ borderColor: "var(--border)" }}>
                      <div className="px-5 py-4 border-b shrink-0" style={{ borderColor: "var(--border)" }}>
                        <p className="text-[12px] font-semibold uppercase tracking-widest" style={{ color: "var(--text)" }}>
                          Top 10 Stock
                        </p>
                        <p className="text-[10px] mt-0.5" style={{ color: "var(--text-dim)" }}>
                          jenis terbanyak (CGA1 + CGA2)
                        </p>
                      </div>
                      <div className="flex-1 overflow-y-auto p-2 min-h-0">
                        {top10.map((j, idx) => {
                          const isSel = selected && j.jenis === selected.jenis;
                          const flatIdx = flatOrder.findIndex(f => f.jenis === j.jenis);
                          return (
                            <button key={j.jenis}
                              onClick={() => flatIdx >= 0 && handleSelect(flatIdx)}
                              className="w-full flex items-center gap-3 px-2.5 py-2 rounded-lg text-left transition-colors hover:bg-white/[0.03]"
                              style={{ background: isSel ? "var(--accent-soft)" : "transparent" }}>
                              <span className="font-mono font-bold text-[clamp(13px,1vw,16px)] w-5 text-center shrink-0"
                                style={{ color: idx < 3 ? "var(--accent)" : "var(--text-dim)" }}>
                                {idx + 1}
                              </span>
                              <span className="text-[clamp(13px,1vw,16px)] truncate flex-1"
                                style={{ color: isSel ? "var(--accent)" : "var(--text)", fontWeight: isSel ? 600 : 400 }}
                                title={j.jenis}>
                                {j.jenis}
                              </span>
                              <span className="text-[clamp(13px,1vw,16px)] font-mono font-semibold shrink-0" style={{ color: "var(--accent)" }}>
                                {j.total.toLocaleString()}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

// Block angka besar NON-PRODSUS / PRODSUS + kartu CGA1 / CGA2 / CGA3 (berjajar, teks besar — Catatan User 24 Des).
// CGA3 (calon musnah) tidak ikut angka besar; kartunya bergaris putus-putus + "di luar stok".
const ProdsusBlock = ({ label, value, cga1, cga2, cga3 }: { label: string; value: number; cga1: number; cga2: number; cga3: number }) => (
  <div className="flex flex-col min-w-0">
    <p className="font-bold tracking-tight mb-2" style={{ color: "var(--text)", fontSize: "clamp(1.3rem, 2vw, 1.75rem)" }}>{label}</p>
    <div className="flex items-baseline gap-2 mb-2">
      <span className="font-mono font-bold leading-none tabular-nums"
        style={{ color: "var(--accent)", fontSize: "clamp(2.2rem, 6vmin, 4.25rem)" }}>
        {value.toLocaleString()}
      </span>
      <span className="text-[15px]" style={{ color: "var(--text-dim)" }}>item</span>
    </div>
    <div className="grid grid-cols-3 gap-2">
      {([["CGA1", cga1, "var(--cga1)"], ["CGA2", cga2, "var(--cga2)"], ["CGA3", cga3, "var(--cga3)"]] as const).map(([g, n, w]) => (
        <div key={g} className={`rounded-lg border px-3 py-2 min-w-0 ${g === "CGA3" ? "border-dashed" : ""}`}
          style={{ borderColor: "var(--border)", background: "var(--surface-2)" }} data-testid={`ls-kartu-${g}`}
          title={g === "CGA3" ? "CGA3 = calon musnah, tidak dihitung di total stok" : undefined}>
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full shrink-0" style={{ background: w }} />
            <span className="text-[clamp(12px,1vw,14px)] font-bold tracking-wider" style={{ color: w }}>{g}</span>
          </div>
          <span className="flex items-baseline gap-1.5">
            <span className="font-mono font-bold tabular-nums leading-tight text-[clamp(22px,2.2vw,32px)]"
              style={{ color: g === "CGA3" ? "var(--text-muted)" : "var(--text)" }}>{n.toLocaleString()}</span>
            {g === "CGA3" && <span className="text-[10px] leading-tight" style={{ color: "var(--text-dim)" }}>di luar stok</span>}
          </span>
        </div>
      ))}
    </div>
  </div>
);

// Pie kecil komposisi gudang untuk jenis terpilih — basis CGA1 + CGA2 + CGA3.
// varian "besar" = di ruang kosong antara angka besar & LIVE STOCK (layar ≥ 1536 px); "ringkas" = di bawah nama jenis.
const MiniPieCGA = ({ cga1, cga2, cga3, varian }: { cga1: number; cga2: number; cga3: number; varian: "besar" | "ringkas" }) => {
  const total = cga1 + cga2 + cga3;
  if (total === 0) return null;
  const data = [{ g: "CGA1", n: cga1, w: "var(--cga1)" }, { g: "CGA2", n: cga2, w: "var(--cga2)" }, { g: "CGA3", n: cga3, w: "var(--cga3)" }];
  const pct = (n: number) => `${Math.round((n / total) * 100)}%`;
  const besar = varian === "besar";
  const ukuran = besar ? 128 : 64;
  return (
    <div className={besar ? "hidden 2xl:flex shrink-0 flex-col items-center self-center gap-2" : "mt-3 flex 2xl:hidden items-center gap-3"}
      data-testid={`ls-mini-pie-${varian}`} aria-label="Komposisi gudang">
      {besar && <span className="text-[11px] font-semibold uppercase tracking-widest" style={{ color: "var(--text-muted)" }}>Per gudang</span>}
      <PieChart width={ukuran} height={ukuran}>
        <Pie data={data.filter((d) => d.n > 0)} dataKey="n" nameKey="g" cx="50%" cy="50%" innerRadius={ukuran * 0.27} outerRadius={ukuran * 0.47}
          startAngle={90} endAngle={-270} stroke="var(--surface)" strokeWidth={2} isAnimationActive={false}>
          {data.filter((d) => d.n > 0).map((d) => <Cell key={d.g} fill={d.w} />)}
        </Pie>
      </PieChart>
      <div className={besar ? "flex flex-col gap-0.5" : "flex flex-col gap-0"}>
        {data.map((d) => (
          <span key={d.g} className="flex items-center gap-1.5 whitespace-nowrap text-[13px] tabular-nums" style={{ color: "var(--text-muted)" }}>
            <span className="w-2 h-2 rounded-full" style={{ background: d.w }} />
            <b style={{ color: "var(--text)" }}>{d.g}</b> {d.n.toLocaleString()} · {pct(d.n)}
          </span>
        ))}
      </div>
    </div>
  );
};

// DAT vs Fisik untuk jenis terpilih (aset CGA1 + CGA2): ada di gudang = Baik + Rusak + Service; selisih = Dipinjam +
// Mutasi + Hilang + Belum dicek. AT Lebih = fisik ada tetapi tidak ada di DAT. Warna = Ringkasan Data Fisik.
const DatVsFisik = ({ j }: { j: JenisStock }) => {
  const k = kelompokDari(j.fisik);
  const ada = k.baik + k.rs;
  const selisih = j.total - ada;
  const dicek = j.total - k.belum;
  const pctDicek = j.total > 0 ? Math.round((dicek / j.total) * 100) : 0;
  const Tile = ({ judul, nilai, ket, warna, id }: { judul: string; nilai: string; ket: string; warna?: string; id: string }) => (
    <div className="rounded-lg border px-3 py-2 min-w-0" style={{ borderColor: "var(--border)", background: "var(--surface-2)" }} data-testid={id}>
      <p className="text-[clamp(11px,0.9vw,13px)] font-semibold uppercase tracking-wider" style={{ color: "var(--text-muted)" }}>{judul}</p>
      <p className="flex items-baseline gap-2 min-w-0">
        <span className="font-mono font-bold tabular-nums leading-tight text-[clamp(22px,2.2vw,30px)]" style={{ color: warna ?? "var(--text)" }}>{nilai}</span>
        <span className="text-[clamp(11px,0.85vw,13px)] truncate" style={{ color: "var(--text-dim)" }} title={ket}>{ket}</span>
      </p>
    </div>
  );
  return (
    <section className="fs-chart mt-[clamp(0.75rem,2vmin,1.5rem)] rounded-xl border p-[clamp(0.75rem,1.2vw,1.25rem)]"
      style={{ borderColor: "var(--border)", background: "var(--surface)" }} data-testid="ls-dat-fisik" aria-label="DAT vs Fisik">
      {/* warna status = Ringkasan Data Fisik (src/components/fisik/FisikSummary.tsx) */}
      <style>{`
        .fs-chart { --fs-baik:#2E7D55; --fs-mutasi:#2F6FE8; --fs-rs:#E39B2D; --fs-dipinjam:#7650BD; --fs-hilang:#D4483B; --fs-belum:var(--line-strong); }
        .dark .fs-chart { --fs-baik:#4FA67A; --fs-mutasi:#3F6FD8; --fs-rs:#C4862A; --fs-dipinjam:#7652BE; --fs-hilang:#D45A4D; }
      `}</style>
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p className="font-bold tracking-tight" style={{ color: "var(--text)", fontSize: "clamp(1.1rem, 1.6vw, 1.5rem)" }}>DAT vs FISIK</p>
        <p className="text-[clamp(12px,1vw,14px)]" style={{ color: "var(--text-muted)" }}>
          CGA1 + CGA2 · sudah dicek <b style={{ color: "var(--text)" }}>{pctDicek}%</b>
          {j.terakhirDicek && <> · terakhir dicek <b style={{ color: "var(--text)" }}>{tglPendekWib(j.terakhirDicek)}</b></>}
        </p>
      </div>
      <div className="grid grid-cols-4 gap-2">
        <Tile id="ls-df-dat" judul="Data (DAT)" nilai={j.total.toLocaleString()} ket="tercatat" />
        <Tile id="ls-df-ada" judul="Ada di gudang" nilai={ada.toLocaleString()} warna="var(--cga1)"
          ket={k.rs > 0 ? `Baik ${k.baik} · R/S ${k.rs}` : `Baik ${k.baik}`} />
        <Tile id="ls-df-selisih" judul="Selisih" nilai={selisih.toLocaleString()} warna={selisih > 0 ? "var(--cga2)" : undefined}
          ket={([["Dipinjam", k.dipinjam], ["Mutasi", k.mutasi], ["Hilang", k.hilang], ["Belum dicek", k.belum]] as const)
            .filter(([, n]) => n > 0).map(([l, n]) => `${l} ${n}`).join(" · ") || "cocok"} />
        <Tile id="ls-df-atlebih" judul="AT Lebih" nilai={j.atLebih > 0 ? `+${j.atLebih}` : "0"} warna={j.atLebih > 0 ? "var(--plum-700)" : undefined}
          ket="tanpa DAT" />
      </div>
      {j.total > 0 && (
        <>
          <div className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full gap-[2px]" style={{ background: "var(--surface-3)" }} role="img"
            aria-label={KELOMPOK.map((x) => `${x.label} ${k[x.id]}`).join(", ")}>
            {KELOMPOK.filter((x) => k[x.id] > 0).map((x) => (
              <div key={x.id} className="h-full first:rounded-l-full last:rounded-r-full" title={`${x.label} ${k[x.id]}`}
                style={{ width: `${(k[x.id] / j.total) * 100}%`, background: `var(--fs-${x.id})` }} />
            ))}
          </div>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            {KELOMPOK.map((x) => (
              <span key={x.id} className="inline-flex items-center gap-1.5 text-[clamp(12px,0.95vw,14px)]" style={{ color: "var(--text-muted)" }}>
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: `var(--fs-${x.id})` }} aria-hidden="true" />
                {x.label} <b className="tabular-nums" style={{ color: "var(--text)" }}>{k[x.id].toLocaleString()}</b>
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
};

const PlayIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="5 3 19 12 5 21 5 3" /></svg>
);
const PauseIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="4" width="4" height="16" /><rect x="14" y="4" width="4" height="16" /></svg>
);
const FullscreenIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3" />
  </svg>
);
const ExitFullscreenIcon = () => (
  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3" />
  </svg>
);

export default memo(LiveStockPage);
