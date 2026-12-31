"use client";

// Stock Opname — isi hasil (ROADMAP 10c). Cara cepat dari KKSO kertas: ketik kode aset → Enter → tekan
// B / H / R / S / M / D. Setiap perubahan langsung tersimpan. AT Lebih dicatat di bagian bawah.
// Isi banyak sekaligus: klik hasil di satu baris lalu Shift+klik hasil di baris lain (semua baris di antaranya),
// atau centang baris (Shift+klik = rentang) lalu pakai bar "dipilih" (hasil / lokasi / keterangan).
// Keterangan = Catatan di Monitoring (satu data, edit di mana pun berubah di keduanya).
// Shift+klik lagi pada rentang yang semuanya sudah berisi hasil itu = dibatalkan (dikosongkan).
// Ctrl+Z / tombol Urungkan = kembalikan perubahan terakhir (hasil, lokasi, keterangan; satu-satu maupun massal).

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { tglPendekWib } from "@/lib/dates";
import { useMasterJenis, useMasterMerk } from "@/hooks/useSJMaster";
import SearchableDropdown from "@/components/sj/SearchableDropdown";
import { kunciEjaan } from "@/lib/ejaan";
import { FISIK_LABEL, FISIK_STATUS, type FisikStatus, rasioNilai } from "@/lib/fisik";
import { GUDANG_WARNA_KELAS, SUMBER_FISIK_LABEL, type SoAtLebihRow, type SoItemRow, type SoRingkasan, urutKKSO } from "@/lib/stockOpname";

interface Sesi { id: string; nomor: string; gudang: string; jenis_filter: string[]; tanggal: string; petugas: string; catatan: string; status: string; finished_by: string | null; finished_at: string | null }
interface Data { sesi: Sesi; items: SoItemRow[]; at_lebih: SoAtLebihRow[]; ringkasan: SoRingkasan }

const HASIL_CLS: Record<FisikStatus, string> = {
  baik: "bg-success-50 text-success-700 border-success/40", mutasi: "bg-brand-50 text-brand-700 border-brand-500/40",
  hilang: "bg-danger-50 text-danger-700 border-danger/50", rusak: "bg-orange-50 text-orange-700 border-orange-500/40",
  service: "bg-warning-50 text-warning-700 border-warning/40", dipinjam: "bg-plum-50 text-plum-700 border-plum-500/40",
};
const KEY: Record<string, FisikStatus> = { b: "baik", m: "mutasi", h: "hilang", r: "rusak", s: "service", d: "dipinjam" };
const PAGE = 100;
const GRID = "grid grid-cols-[22px_118px_48px_minmax(0,1fr)_86px_50px_226px_minmax(0,0.6fr)_minmax(0,0.7fr)]";
type GudangF = "all" | "CGA1" | "CGA2" | "CGA3";
/** Nilai lama satu baris untuk Urungkan — hanya kolom yang berubah. `harapan` = nilai yang diisi aksi itu: bila nilai
 *  sekarang sudah lain (diubah user lain / Monitoring), server melewati baris itu supaya isian orang lain tidak terhapus. */
type Harapan = { hasil?: FisikStatus | null; lokasi?: string; keterangan?: string };
type Snap = { kode_asset: string; hasil?: FisikStatus | null; peminjam?: string; lokasi?: string; keterangan?: string; harapan?: Harapan };
type Kolom = "hasil" | "lokasi" | "keterangan";
const MAKS_URUNG = 50;
function potret(rows: (SoItemRow | undefined)[], kolom: Kolom[]): Snap[] {
  return rows.filter((r): r is SoItemRow => !!r).map((r) => ({
    kode_asset: r.kode_asset,
    ...(kolom.includes("hasil") ? { hasil: r.hasil, peminjam: r.peminjam } : {}),
    ...(kolom.includes("lokasi") ? { lokasi: r.lokasi } : {}),
    ...(kolom.includes("keterangan") ? { keterangan: r.keterangan } : {}),
  }));
}
/** Tempelkan nilai sesudah aksi (dari data terbaru) sebagai `harapan` tiap baris. */
function beriHarapan(sebelum: Snap[], sesudah: (SoItemRow | undefined)[], kolom: Kolom[]): Snap[] {
  const by = new Map(sesudah.filter((r): r is SoItemRow => !!r).map((r) => [r.kode_asset, r]));
  return sebelum.map((s) => {
    const r = by.get(s.kode_asset);
    if (!r) return s;
    const h: Harapan = {};
    if (kolom.includes("hasil")) h.hasil = r.hasil;
    if (kolom.includes("lokasi")) h.lokasi = r.lokasi;
    if (kolom.includes("keterangan")) h.keterangan = r.keterangan;
    return { ...s, harapan: h };
  });
}
const kolomDari = (p: object): Kolom[] => (["hasil", "lokasi", "keterangan"] as Kolom[]).filter((k) => k in p || (k === "hasil" && "peminjam" in p));
const waktu = (iso: string) => new Intl.DateTimeFormat("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false })
  .format(new Date(iso)).replace(":", ".");
type Filter = "all" | "kosong" | "alokasi" | "konflik" | FisikStatus;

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
  const [gudangF, setGudangF] = useState<GudangF>("all");
  const [sel, setSel] = useState<Set<string>>(new Set());          // baris yang dicentang (isi massal)
  const [anchor, setAnchor] = useState<string | null>(null);       // baris terakhir diklik — titik awal Shift+klik
  const [massalPinjam, setMassalPinjam] = useState(false);         // bar massal sedang menunggu peminjam (hasil D)
  const [mLokasi, setMLokasi] = useState("");
  const [mKet, setMKet] = useState("");
  const [sibuk, setSibuk] = useState(false);
  const [riwayat, setRiwayat] = useState<{ label: string; rows: Snap[] }[]>([]); // tumpukan Urungkan
  const catatUrung = useCallback((label: string, rows: Snap[]) => {
    if (rows.length) setRiwayat((h) => [...h.slice(-(MAKS_URUNG - 1)), { label, rows }]);
  }, []);
  const pilihOtomatis = useRef(false); // pilihan dibuat oleh Shift+klik D (bukan dicentang user) → dilepas setelah terisi
  const cariRef = useRef<HTMLInputElement>(null);

  const muatTerakhir = useRef<Data | null>(null); // data hasil muat terakhir (untuk nilai "harapan" Urungkan)
  const load = useCallback(async (): Promise<Data | null> => {
    const res = await fetch(`/api/so?id=${encodeURIComponent(id)}`, { cache: "no-store" });
    const json = await res.json().catch(() => ({}));
    if (res.ok) { setData(json); setError(""); muatTerakhir.current = json; return json; }
    setError(json.error ?? "Gagal memuat stock opname.");
    return null;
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
    const apa = "hasil" in patch ? (patch.hasil ? FISIK_LABEL[patch.hasil].kode : "hasil dikosongkan") : "lokasi" in patch ? "lokasi" : "keterangan";
    const kol = kolomDari(patch);
    catatUrung(`${kode} → ${apa}`, beriHarapan(potret([prev], kol), [prev && { ...prev, ...json }], kol));
  }, [catatUrung, data, id, terkunci]);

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
  // "Terakhir diisi" = isian petugas / sistem; hasil "dari Data Fisik" (diambil otomatis) tidak dihitung.
  const terakhir = useMemo(() => items.reduce<SoItemRow | null>((a, i) => (i.diisi_at && i.diisi_oleh !== "data fisik" && (!a || i.diisi_at > (a.diisi_at ?? "")) ? i : a), null), [items]);
  const ring = useMemo(() => {
    const r = { terisi: 0, per: Object.fromEntries(FISIK_STATUS.map((s) => [s, 0])) as Record<FisikStatus, number> };
    for (const i of items) if (i.hasil) { r.terisi++; r.per[i.hasil]++; }
    return r;
  }, [items]);

  const nAlokasi = useMemo(() => items.filter((i) => i.alokasi).length, [items]);
  const nKonflik = useMemo(() => items.filter((i) => i.konflik).length, [items]);
  const perGudang = useMemo(() => {
    const m: Record<string, number> = {};
    for (const i of items) m[i.gudang] = (m[i.gudang] ?? 0) + 1;
    return m;
  }, [items]);
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((i) =>
      (filter === "all" || (filter === "kosong" ? !i.hasil : filter === "alokasi" ? !!i.alokasi : filter === "konflik" ? !!i.konflik : i.hasil === filter)) &&
      (gudangF === "all" || i.gudang === gudangF) &&
      (!s || [i.kode_asset, i.deskripsi, i.lokasi, i.jenis, i.merk, i.keterangan, i.alokasi?.kode ?? "", i.alokasi?.no_sj ?? ""].some((v) => v.toLowerCase().includes(s))));
  }, [items, filter, gudangF, q]);
  useEffect(() => { setSel(new Set()); setMassalPinjam(false); }, [filter, gudangF, q]);

  /** Kode baris dari a sampai b (urutan tampilan saat ini, lintas halaman). */
  const rentang = useCallback((a: string, b: string) => {
    const ia = filtered.findIndex((i) => i.kode_asset === a);
    const ib = filtered.findIndex((i) => i.kode_asset === b);
    if (ia < 0 || ib < 0) return [b];
    const [lo, hi] = ia < ib ? [ia, ib] : [ib, ia];
    return filtered.slice(lo, hi + 1).map((i) => i.kode_asset);
  }, [filtered]);

  const isiMassal = useCallback(async (kodes: string[], patch: { hasil?: FisikStatus | null; lokasi?: string; peminjam?: string; keterangan?: string }) => {
    if (terkunci || kodes.length === 0) return false;
    const byKode = new Map(items.map((i) => [i.kode_asset, i]));
    if (patch.hasil) {
      const timpa = kodes.filter((k) => { const h = byKode.get(k)?.hasil; return h && h !== patch.hasil; }).length;
      if (timpa > 0 && !window.confirm(`${timpa} dari ${kodes.length} aset sudah berisi hasil lain. Ganti semuanya menjadi ${FISIK_LABEL[patch.hasil].kode} (${FISIK_LABEL[patch.hasil].label})?`)) return false;
    }
    if (patch.keterangan !== undefined) {
      const t = patch.keterangan.trim();
      const timpa = kodes.filter((k) => { const v = byKode.get(k)?.keterangan ?? ""; return v !== "" && v !== t; }).length;
      if (timpa > 0 && !window.confirm(`${timpa} aset sudah punya keterangan (= Catatan di Monitoring) dan akan ${t ? "diganti" : "dikosongkan"}. Lanjutkan?`)) return false;
    }
    setSibuk(true); setError(""); setNotice("");
    const sebelum = potret(kodes.map((k) => byKode.get(k)), kolomDari(patch));
    const res = await fetch("/api/so", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, aksi: "isi_massal", kodes, ...patch }) });
    const json = await res.json().catch(() => ({}));
    setSibuk(false);
    if (!res.ok) { setError(json.error ?? "Gagal mengisi."); return false; }
    const baru = await load();
    const apa = patch.hasil !== undefined ? (patch.hasil ? `hasil ${FISIK_LABEL[patch.hasil].kode} (${FISIK_LABEL[patch.hasil].label})` : "hasil dikosongkan")
      : patch.lokasi !== undefined ? `lokasi "${patch.lokasi.trim() || "—"}"` : `keterangan "${(patch.keterangan ?? "").trim() || "—"}"`;
    setNotice(`${json.diubah} aset diisi ${apa}. Ctrl+Z untuk mengurungkan.`);
    const kol = kolomDari(patch);
    const sesudah = new Map((baru?.items ?? []).map((i) => [i.kode_asset, i]));
    catatUrung(`${kodes.length} aset → ${apa}`, beriHarapan(sebelum, kodes.map((k) => sesudah.get(k)), kol));
    return true;
  }, [catatUrung, id, items, load, terkunci]);

  /** Urungkan perubahan terakhir (Ctrl+Z). */
  const urungkan = useCallback(async () => {
    if (terkunci || sibuk) return;
    const last = riwayat[riwayat.length - 1];
    if (!last) { setNotice("Tidak ada perubahan untuk diurungkan."); return; }
    setSibuk(true); setError("");
    const res = await fetch("/api/so", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, aksi: "pulihkan", rows: last.rows }) });
    const json = await res.json().catch(() => ({}));
    setSibuk(false);
    if (!res.ok) { setError(json.error ?? "Gagal mengurungkan."); return; }
    setRiwayat((h) => h.slice(0, -1));
    await load();
    const lewat: string[] = json.dilewati ?? [];
    setNotice(`Diurungkan: ${last.label}.${lewat.length ? ` ${lewat.length} baris tidak diubah karena sudah diisi ulang oleh user lain / Monitoring: ${lewat.slice(0, 5).join(", ")}${lewat.length > 5 ? " …" : ""}.` : ""}`);
  }, [id, load, riwayat, sibuk, terkunci]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "z") return;
      const t = e.target as HTMLElement;
      // Di dalam kotak teks, Ctrl+Z tetap urungkan ketikan bawaan browser.
      if ((t.tagName === "INPUT" && (t as HTMLInputElement).type !== "checkbox") || t.tagName === "TEXTAREA") return;
      e.preventDefault();
      void urungkan();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [urungkan]);

  const klikCentang = (kode: string, shift: boolean) => {
    pilihOtomatis.current = false;
    setSel((prev) => {
      const n = new Set(prev);
      if (shift && anchor) {
        // rentang yang sudah tercentang semua → Shift+klik lagi melepas centangnya
        const r = rentang(anchor, kode);
        const semua = r.every((k) => n.has(k));
        for (const k of r) { if (semua) n.delete(k); else n.add(k); }
      }
      else if (n.has(kode)) n.delete(kode); else n.add(kode);
      return n;
    });
    if (!shift || !anchor) setAnchor(kode);
  };
  const klikHasil = (it: SoItemRow, h: FisikStatus, shift: boolean) => {
    if (shift && anchor && anchor !== it.kode_asset) {
      const r = rentang(anchor, it.kode_asset); // titik awal tetap (seperti Shift+klik di Explorer)
      // Semua baris di rentang sudah berisi hasil ini → Shift+klik lagi = batalkan (kosongkan), sama seperti klik biasa.
      const byKode = new Map(items.map((i) => [i.kode_asset, i]));
      if (r.every((k) => byKode.get(k)?.hasil === h)) { void isiMassal(r, { hasil: null }); return; }
      if (h === "dipinjam") { pilihOtomatis.current = true; setSel(new Set(r)); setMassalPinjam(true); return; } // peminjam diisi di bar
      void isiMassal(r, { hasil: h });
      return;
    }
    setAnchor(it.kode_asset);
    setHasil(it, h);
  };
  const semuaTerpilih = filtered.length > 0 && filtered.every((i) => sel.has(i.kode_asset));
  const pilihan = useMemo(() => filtered.filter((i) => sel.has(i.kode_asset)).map((i) => i.kode_asset), [filtered, sel]);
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
                        const nAlok = items.filter((i) => !i.hasil && i.alokasi).length;
                        if (n === 0 || !window.confirm(`Tandai ${n} aset yang belum diisi sebagai B (Baik)?${nAlok ? ` ${nAlok} di antaranya sedang dialokasikan (SJ keluar) → diisi M (Mutasi).` : ""} Pastikan aset yang hilang/rusak/dll sudah ditandai.`)) return;
                        const sebelum = potret(items.filter((i) => !i.hasil), ["hasil"]);
                        const r = await aksi({ aksi: "isi_sisa_baik" });
                        if (r) {
                          setNotice(`${r.baik} aset ditandai Baik${r.mutasi ? `, ${r.mutasi} aset dialokasikan ditandai Mutasi` : ""}. Ctrl+Z untuk mengurungkan.`);
                          const sesudah = new Map((muatTerakhir.current?.items ?? []).map((i) => [i.kode_asset, i]));
                          catatUrung(`Sisa = Baik (${r.diisi} aset)`, beriHarapan(sebelum, sebelum.map((s) => sesudah.get(s.kode_asset)), ["hasil"]));
                        }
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
                {Object.keys(perGudang).length > 1 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Filter gudang">
                    <span className="mr-1 text-[11px] font-semibold uppercase tracking-widest text-dim">Gudang</span>
                    {(["all", "CGA1", "CGA2", "CGA3"] as GudangF[]).filter((g) => g === "all" || perGudang[g]).map((g) => (
                      <button key={g} role="tab" aria-selected={gudangF === g} onClick={() => setGudangF(g)}
                        className={`rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${gudangF === g ? "border-brand-500/50 bg-brand-50" : "border-line hover:text-heading"} ${g === "all" ? (gudangF === g ? "text-brand-700" : "text-muted") : GUDANG_WARNA_KELAS[g]}`}>
                        {g === "all" ? `Semua ${items.length}` : `${g} ${perGudang[g]}`}
                      </button>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Filter hasil">
                  {(["all", "kosong", ...FISIK_STATUS, ...(nAlokasi ? ["alokasi"] : []), ...(nKonflik ? ["konflik"] : [])] as Filter[]).map((f) => (
                    <button key={f} role="tab" aria-selected={filter === f} onClick={() => setFilter(f)}
                      className={`rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${filter === f ? "border-brand-500/50 bg-brand-50 text-brand-700" : f === "konflik" ? "border-warning/40 text-warning-700" : "border-line text-muted hover:text-heading"}`}>
                      {f === "all" ? `Semua ${items.length}` : f === "kosong" ? `Belum diisi ${items.length - ring.terisi}`
                        : f === "alokasi" ? `→ Dialokasikan ${nAlokasi}` : f === "konflik" ? `⚠ Berubah sesudah dihitung ${nKonflik}`
                        : `${FISIK_LABEL[f].kode} ${FISIK_LABEL[f].label} ${ring.per[f]}`}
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
                {!terkunci && riwayat.length > 0 && (
                  <button type="button" onClick={() => void urungkan()} disabled={sibuk} data-testid="so-urungkan"
                    title="Kembalikan perubahan terakhir (Ctrl+Z)"
                    className="ml-auto max-w-[420px] truncate rounded-lg border border-line-strong px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-heading disabled:opacity-50">
                    ↶ Urungkan: {riwayat[riwayat.length - 1].label} <span className="font-normal text-dim">(Ctrl+Z)</span>
                  </button>
                )}
              </div>
              {!terkunci && (
                <p className="-mt-2 text-[12px] text-dim" data-testid="so-tip-massal">
                  Isi banyak sekaligus: klik <b>B</b> di satu baris, lalu <b>Shift + klik B</b> di baris lain — semua baris di antaranya terisi Baik
                  (berlaku juga M/H/R/S/D); Shift + klik lagi pada rentang yang sama = dibatalkan. Atau centang baris (Shift + klik = rentang,
                  kotak paling atas = semua hasil filter) lalu isi hasil / lokasi / keterangan di bar biru. Salah isi? Tekan <b>Ctrl + Z</b> untuk mengurungkan.
                </p>
              )}

              <section className="rounded-2xl border border-line bg-surface" aria-label="Daftar aset SO">
                {pilihan.length > 0 && !terkunci && (
                  <div className="sticky top-0 z-10 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-t-2xl border-b border-brand-500/40 bg-brand-50 px-4 py-2.5 text-[12px] text-body" role="toolbar" aria-label="Isi massal">
                    <b className="text-brand-700" data-testid="so-dipilih">{pilihan.length} aset dipilih</b>
                    <span className="flex items-center gap-1">
                      <span className="text-muted">Hasil</span>
                      {FISIK_STATUS.map((h) => (
                        <button key={h} type="button" disabled={sibuk} aria-label={`Massal ${FISIK_LABEL[h].label}`} title={FISIK_LABEL[h].label}
                          onClick={() => { if (h === "dipinjam") { setMassalPinjam(true); return; } setMassalPinjam(false); void isiMassal(pilihan, { hasil: h }); }}
                          className={`h-7 w-8 rounded-md border font-mono text-[12px] font-bold ${HASIL_CLS[h]} ${h === "dipinjam" && massalPinjam ? "ring-2 ring-plum-500/60" : ""}`}>
                          {FISIK_LABEL[h].kode}
                        </button>
                      ))}
                      <button type="button" disabled={sibuk} onClick={() => void isiMassal(pilihan, { hasil: null })}
                        className="rounded-md border border-line bg-surface px-2 py-1 text-[11px] font-semibold text-muted hover:text-heading">Kosongkan</button>
                    </span>
                    {massalPinjam && (
                      <input autoFocus maxLength={150} placeholder="Peminjam (toko / departemen) lalu Enter" aria-label="Peminjam massal"
                        onKeyDown={async (e) => {
                          if (e.key === "Escape") setMassalPinjam(false);
                          if (e.key === "Enter") {
                            const v = (e.target as HTMLInputElement).value.trim();
                            if (v && await isiMassal(pilihan, { hasil: "dipinjam", peminjam: v })) {
                              setMassalPinjam(false);
                              if (pilihOtomatis.current) { pilihOtomatis.current = false; setSel(new Set()); }
                            }
                          }
                        }}
                        className="w-64 rounded-md border border-plum-500/50 bg-field px-2 py-1 text-[12px] text-body" />
                    )}
                    <form className="flex items-center gap-1" onSubmit={async (e) => { e.preventDefault(); if (await isiMassal(pilihan, { lokasi: mLokasi })) setMLokasi(""); }}>
                      <span className="text-muted">Lokasi</span>
                      <input value={mLokasi} onChange={(e) => setMLokasi(e.target.value)} maxLength={100} placeholder="mis. Rak A / Gudang CGA1" aria-label="Lokasi massal"
                        className="w-44 rounded-md border border-line bg-field px-2 py-1 text-[12px] text-body" />
                      <button disabled={sibuk} className="rounded-md bg-brand-500 px-2.5 py-1 text-[11px] font-semibold text-white">Terapkan</button>
                    </form>
                    <form className="flex items-center gap-1" onSubmit={async (e) => { e.preventDefault(); if (await isiMassal(pilihan, { keterangan: mKet })) setMKet(""); }}>
                      <span className="text-muted">Keterangan</span>
                      <input value={mKet} onChange={(e) => setMKet(e.target.value)} maxLength={500} placeholder="kosong = hapus keterangan" aria-label="Keterangan massal"
                        className="w-48 rounded-md border border-line bg-field px-2 py-1 text-[12px] text-body" />
                      <button disabled={sibuk} className="rounded-md bg-brand-500 px-2.5 py-1 text-[11px] font-semibold text-white">Terapkan</button>
                    </form>
                    <button type="button" onClick={() => { setSel(new Set()); setMassalPinjam(false); pilihOtomatis.current = false; }} className="ml-auto text-[12px] font-semibold text-muted hover:text-heading">Batal pilih</button>
                  </div>
                )}
                <div className={`${GRID} gap-3 border-b border-line px-4 py-2.5 text-[11px] font-semibold uppercase tracking-widest text-dim`}>
                  <input type="checkbox" checked={semuaTerpilih} disabled={terkunci || filtered.length === 0} aria-label="Pilih semua aset hasil filter"
                    title={`Pilih semua ${filtered.length} aset hasil filter`}
                    onChange={() => setSel(semuaTerpilih ? new Set() : new Set(filtered.map((i) => i.kode_asset)))} className="h-3.5 w-3.5 accent-brand-500" />
                  <span>Kode aset</span><span>Gudang</span><span>Deskripsi</span><span>Sebelum</span><span className="text-right">Rasio</span><span>Hasil</span><span>Lokasi</span><span>Keterangan</span>
                </div>
                <ul className="divide-y divide-line select-none" data-so-list>
                  {shown.map((it) => {
                    const rasio = rasioNilai(it.biaya_perolehan, it.jumlah_tercatat);
                    return (
                      <li key={it.kode_asset} data-kode={it.kode_asset}
                        className={`${GRID} items-center gap-3 px-4 py-1.5 ${aktif === it.kode_asset ? "bg-brand-50 ring-2 ring-inset ring-brand-500/50" : sel.has(it.kode_asset) ? "bg-brand-50/60" : ""}`}>
                        <input type="checkbox" checked={sel.has(it.kode_asset)} disabled={terkunci} aria-label={`Pilih ${it.kode_asset}`}
                          onChange={() => undefined} onClick={(e) => klikCentang(it.kode_asset, e.shiftKey)} className="h-3.5 w-3.5 accent-brand-500" />
                        <span className="font-mono text-[12px] font-semibold text-heading">{it.kode_asset}</span>
                        <span className={`text-[11px] font-bold ${GUDANG_WARNA_KELAS[it.gudang] ?? "text-muted"}`}>{it.gudang}</span>
                        <span className="min-w-0">
                          <span className="block truncate text-[12px] text-body" title={it.deskripsi}>{it.deskripsi}</span>
                          {rowErr[it.kode_asset] && <span className="block text-[11px] text-danger-700">{rowErr[it.kode_asset]}</span>}
                          {it.alokasi && (
                            <span className="block truncate text-[11px] font-semibold text-brand-700" data-testid="so-alokasi"
                              title={`Sedang dialokasikan lewat SJ keluar ${it.alokasi.no_sj} (${it.alokasi.tanggal}) ke ${it.alokasi.kode}${it.alokasi.nama ? " — " + it.alokasi.nama : ""}. Hasil M diisi otomatis; ubah ke B bila barang masih ada di gudang.`}>
                              → {it.alokasi.kode} · {it.alokasi.no_sj}
                            </span>
                          )}
                          {it.konflik && (
                            <span className="block truncate text-[11px] font-semibold text-warning-700" data-testid="so-konflik"
                              title="Data Fisik aset ini berubah sesudah baris ini dihitung. Saat SO diselesaikan baris ini DILEWATI (status terbaru dipertahankan). Isi ulang hasilnya bila hasil SO yang benar.">
                              ⚠ Sesudah dihitung berubah jadi {FISIK_LABEL[it.konflik.status].label} lewat {SUMBER_FISIK_LABEL[it.konflik.sumber] ?? it.konflik.sumber}
                            </span>
                          )}
                          {it.hasil && it.diisi_at && (it.diisi_oleh === "data fisik"
                            ? <span className="block text-[10px] text-dim" data-testid="so-dari-fisik"
                                title="Hasil diambil dari Data Fisik (halaman Fisik / Monitoring). Ubah bila kondisi di gudang berbeda. Bila tidak diubah, Data Fisik & Last Update-nya tidak ditimpa saat SO diselesaikan.">
                                dari Data Fisik · update {tglPendekWib(it.fisik_update ?? "") || "—"}</span>
                            : <span className="block text-[10px] text-dim" title="Terakhir diisi">diisi {it.diisi_oleh} · {waktu(it.diisi_at)}</span>)}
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
                            <button key={h} type="button" disabled={terkunci || sibuk} onClick={(e) => klikHasil(it, h, e.shiftKey)} aria-pressed={it.hasil === h}
                              aria-label={`${FISIK_LABEL[h].label} ${it.kode_asset}`} title={FISIK_LABEL[h].label}
                              className={`h-7 w-8 rounded-md border font-mono text-[12px] font-bold transition-colors disabled:cursor-default ${it.hasil === h ? HASIL_CLS[h] : "border-line text-dim hover:text-heading"}`}>
                              {FISIK_LABEL[h].kode}
                            </button>
                          ))}
                        </span>
                        <Isian value={it.lokasi} disabled={terkunci} max={100} label={`Lokasi ${it.kode_asset}`}
                          onSave={(v) => simpan(it.kode_asset, { lokasi: v })} />
                        <Isian value={it.keterangan} disabled={terkunci} max={500} label={`Keterangan ${it.kode_asset}`} title="Sama dengan Catatan di halaman Monitoring"
                          onSave={(v) => simpan(it.kode_asset, { keterangan: v })} />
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

              <AtLebih soId={id} rows={data.at_lebih} terkunci={terkunci} onAksi={aksi} onTersimpan={async () => { await load(); }} gudangSO={data.sesi.gudang} />
            </>
          )}
        </main>
      </div>
      {selesaiOpen && data && (
        <SelesaiModal kosong={items.length - ring.terisi} total={items.length} per={ring.per} atLebih={data.at_lebih.length} konflik={nKonflik}
          onClose={() => setSelesaiOpen(false)}
          onSelesai={async (izinkan) => {
            const r = await aksi({ aksi: "selesai", izinkan_kosong: izinkan }); setSelesaiOpen(false);
            const lewat = r?.ringkasan?.dilewati?.length ?? 0;
            if (r) setNotice(`Stock opname selesai — Data Fisik sudah diperbarui.${lewat ? ` ${lewat} aset dilewati karena berubah sesudah dihitung (lihat Laporan SO).` : ""}`);
          }} />
      )}
    </div>
  );
}

/** Kotak isian baris: teks dibuat pudar (tegas saat diketik) + tombol × untuk mengosongkan. Simpan saat blur / Enter. */
function Isian({ value, onSave, disabled, max, label, title }: { value: string; onSave: (v: string) => void; disabled: boolean; max: number; label: string; title?: string }) {
  const [v, setV] = useState(value);
  const fokus = useRef(false);
  useEffect(() => { if (!fokus.current) setV(value); }, [value]);
  return (
    <span className="relative flex min-w-0 items-center" title={title}>
      <input value={v} disabled={disabled} maxLength={max} aria-label={label} placeholder="—"
        onChange={(e) => setV(e.target.value)}
        onFocus={() => { fokus.current = true; }}
        onBlur={() => { fokus.current = false; if (v.trim() !== value) onSave(v.trim()); }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
          if (e.key === "Escape") { setV(value); setTimeout(() => (e.target as HTMLInputElement).blur(), 0); }
        }}
        className="w-full min-w-0 rounded-md border border-line bg-field py-1 pl-2 pr-6 text-[12px] text-muted/80 transition-colors placeholder:text-dim focus:text-heading disabled:bg-transparent" />
      {v !== "" && !disabled && (
        <button type="button" aria-label={`Kosongkan ${label}`} title="Kosongkan"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => { setV(""); if (value !== "") onSave(""); }}
          className="absolute right-1 flex h-4 w-4 items-center justify-center rounded-full text-dim hover:bg-line hover:text-heading">
          <svg viewBox="0 0 16 16" className="h-3 w-3" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" /></svg>
        </button>
      )}
    </span>
  );
}

type DraftAT = { gudang: string; jenis: string; merk: string; serial_number: string; kode_label: string; kondisi: string; qty: number; lokasi: string; keterangan: string };
const drafKosong = (gudang = ""): DraftAT => ({ gudang, jenis: "", merk: "", serial_number: "", kode_label: "", kondisi: "baik", qty: 1, lokasi: "", keterangan: "" });
const drafTerisi = (d: DraftAT) => !!(d.jenis || d.merk || d.serial_number || d.kode_label || d.lokasi || d.keterangan);

/**
 * AT Lebih — revisi 31 Des: input seperti Buat Surat Jalan Manual (tabel banyak baris, dropdown yang bisa diketik,
 * duplikat baris ↓ tanpa SN & kode label, simpan semua sekaligus). Jenis tetap dari daftar jenis DAT; merk boleh di luar
 * daftar. Draf yang belum disimpan disimpan di browser per sesi SO (tidak hilang bila halaman dimuat ulang).
 */
function AtLebih({ soId, rows, terkunci, onAksi, onTersimpan, gudangSO }: {
  soId: string; rows: SoAtLebihRow[]; terkunci: boolean; onAksi: (b: Record<string, unknown>) => Promise<unknown>; onTersimpan: () => Promise<void>; gudangSO: string;
}) {
  const { jenis: masterJenis } = useMasterJenis();
  const { merk: masterMerk } = useMasterMerk();
  const pilihGudang = gudangSO === "SEMUA";
  const kunciDraf = `smartwms-so-atlebih:${soId}`;
  const [draf, setDraf] = useState<DraftAT[]>(() => {
    try { const v = JSON.parse(localStorage.getItem(kunciDraf) ?? "null"); if (Array.isArray(v) && v.length) return v; } catch { /* abaikan */ }
    return [drafKosong()];
  });
  const [err, setErr] = useState("");
  const [simpan, setSimpan] = useState(false);
  const fokusSN = useRef<number | null>(null);
  const tabelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    try { if (draf.some(drafTerisi)) localStorage.setItem(kunciDraf, JSON.stringify(draf)); else localStorage.removeItem(kunciDraf); } catch { /* abaikan */ }
    if (fokusSN.current !== null) {
      const el = tabelRef.current?.querySelector<HTMLInputElement>(`[data-sn-baris="${fokusSN.current}"]`);
      fokusSN.current = null; el?.focus();
    }
  }, [draf, kunciDraf]);

  const jenisOpts = useMemo(() => masterJenis.map((j) => ({ value: j, label: j })), [masterJenis]);
  const merkOpts = useMemo(() => masterMerk.map((m) => ({ value: m, label: m })), [masterMerk]);
  const jenisKunci = useMemo(() => new Set(masterJenis.map(kunciEjaan)), [masterJenis]);
  const ubah = (i: number, patch: Partial<DraftAT>) => setDraf((d) => d.map((x, k) => (k === i ? { ...x, ...patch } : x)));
  const duplikat = (i: number) => setDraf((d) => { const n = [...d]; n.splice(i + 1, 0, { ...d[i], serial_number: "", kode_label: "" }); fokusSN.current = i + 1; return n; });
  const hapus = (i: number) => setDraf((d) => (d.length === 1 ? [drafKosong(d[0].gudang)] : d.filter((_, k) => k !== i)));
  const tambah = () => setDraf((d) => { fokusSN.current = null; return [...d, drafKosong(d[d.length - 1]?.gudang ?? "")]; });

  const isi = draf.map((d, i) => ({ d, i })).filter((x) => drafTerisi(x.d));
  const masalah = (d: DraftAT) => !d.jenis ? "Jenis wajib dipilih" : !jenisKunci.has(kunciEjaan(d.jenis)) ? "Jenis tidak ada di daftar" : pilihGudang && !d.gudang ? "Gudang wajib dipilih" : "";
  const salah = isi.filter((x) => masalah(x.d));
  const siap = isi.length > 0 && !salah.length && !simpan;

  const simpanSemua = async () => {
    if (!siap) return;
    setErr(""); setSimpan(true);
    try {
      const res = await fetch("/api/so", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({
        id: soId, aksi: "at_lebih_tambah_banyak",
        rows: isi.map(({ d }) => { const { gudang, ...r } = d; return { ...r, ...(pilihGudang ? { gudang } : {}) }; }),
      }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setErr(j.error ?? "Gagal menyimpan AT Lebih."); return; }
      setDraf([drafKosong(draf[draf.length - 1]?.gudang ?? "")]);
      try { localStorage.removeItem(kunciDraf); } catch { /* abaikan */ }
      await onTersimpan();
    } finally { setSimpan(false); }
  };

  const inp = "w-full min-w-0 rounded-lg border border-white/[0.08] bg-white/[0.04] px-2 py-1.5 text-[12px] text-white/80 placeholder:text-slate-600 focus:border-cyan-500/50 focus:outline-none";
  // lebar kolom lewat style (kelas Tailwind tidak bisa dirakit dinamis)
  const kolom = { gridTemplateColumns: `28px ${pilihGudang ? "84px " : ""}minmax(170px,1.3fr) minmax(150px,1.1fr) 130px 120px 92px 56px minmax(100px,0.8fr) minmax(130px,1fr) 62px` };
  return (
    <section className="rounded-2xl border border-line bg-surface" aria-label="AT Lebih">
      <div className="border-b border-line px-4 py-3">
        <h2 className="text-[14px] font-bold text-heading">AT Lebih <span className="font-normal text-muted">— fisik ada di gudang, tidak ada di DAT ({rows.length})</span></h2>
        <p className="mt-0.5 text-[12px] text-muted">Setelah SO diselesaikan, tiap unit masuk ke halaman <b className="text-body">Data Fisik</b> (bagian AT Lebih) untuk diakui dengan kode aset atau dihapus.</p>
      </div>
      {rows.length > 0 && (
        <ul className="divide-y divide-line">
          {rows.map((a) => (
            <li key={a.id} data-at-lebih={a.id} className="flex flex-wrap items-center gap-3 px-4 py-2 text-[12px]">
              {a.gudang && <b className={GUDANG_WARNA_KELAS[a.gudang] ?? ""}>{a.gudang}</b>}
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
        <div className="border-t border-line px-4 py-3" data-testid="at-lebih-input">
          <div className="overflow-x-auto">
            <div ref={tabelRef} className="min-w-[1100px] rounded-xl border border-white/[0.06] bg-white/[0.02]">
              <div style={kolom} className={`grid gap-2 border-b border-white/[0.06] bg-white/[0.03] px-3 py-2 text-[10px] font-semibold uppercase tracking-widest text-white/40`}>
                <span className="text-center">No</span>{pilihGudang && <span>Gudang *</span>}<span>Jenis *</span><span>Merk</span><span>Serial Number</span>
                <span>Kode label</span><span>Kondisi</span><span className="text-right">Qty</span><span>Lokasi</span><span>Keterangan</span><span className="text-center">Aksi</span>
              </div>
              <div className="divide-y divide-white/[0.04]">
                {draf.map((d, i) => {
                  const m = drafTerisi(d) ? masalah(d) : "";
                  return (
                    <div key={i} data-draf={i} style={kolom} className="grid items-start gap-2 px-3 py-2">
                      <span className="pt-1.5 text-center font-mono text-[11px] text-white/40">{i + 1}</span>
                      {pilihGudang && (
                        <select value={d.gudang} onChange={(e) => ubah(i, { gudang: e.target.value })} aria-label={`Gudang baris ${i + 1}`} className={inp}>
                          <option value="">Pilih</option><option value="CGA1">CGA1</option><option value="CGA2">CGA2</option><option value="CGA3">CGA3</option>
                        </select>
                      )}
                      <div className="min-w-0" data-kolom="jenis">
                        <SearchableDropdown options={jenisOpts} value={d.jenis} onChange={(v) => ubah(i, { jenis: v })} placeholder="Pilih jenis" />
                        {m && <p className="mt-0.5 text-[10px] text-amber-400" data-testid="draf-masalah">{m}</p>}
                      </div>
                      <div className="min-w-0" data-kolom="merk">
                        <SearchableDropdown options={merkOpts} value={d.merk} onChange={(v) => ubah(i, { merk: v })} placeholder="Pilih / ketik merk" allowCustom />
                      </div>
                      <input value={d.serial_number} onChange={(e) => ubah(i, { serial_number: e.target.value })} placeholder="SN..." aria-label={`SN baris ${i + 1}`} data-sn-baris={i} className={inp} />
                      <input value={d.kode_label} onChange={(e) => ubah(i, { kode_label: e.target.value })} placeholder="Kode label" aria-label={`Kode label baris ${i + 1}`} className={inp} />
                      <select value={d.kondisi} onChange={(e) => ubah(i, { kondisi: e.target.value })} aria-label={`Kondisi baris ${i + 1}`} className={inp}>
                        <option value="baik">Baik</option><option value="rusak">Rusak</option><option value="service">Service</option>
                      </select>
                      <input type="text" inputMode="numeric" value={d.qty || ""} aria-label={`Qty baris ${i + 1}`} placeholder="1"
                        onChange={(e) => { const v = e.target.value.replace(/\D/g, ""); ubah(i, { qty: v ? Math.min(9999, parseInt(v)) : 1 }); }} className={`${inp} text-right`} />
                      <input value={d.lokasi} onChange={(e) => ubah(i, { lokasi: e.target.value })} placeholder="Lokasi" aria-label={`Lokasi baris ${i + 1}`} className={inp} />
                      <input value={d.keterangan} onChange={(e) => ubah(i, { keterangan: e.target.value })} placeholder="Catatan..." aria-label={`Keterangan baris ${i + 1}`} className={inp} />
                      <div className="flex items-center justify-center gap-1 pt-0.5">
                        <button type="button" onClick={() => duplikat(i)} title="Duplikat baris ke bawah (tanpa SN & kode label)" aria-label={`Duplikat baris ${i + 1}`}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-cyan-400/70 hover:bg-cyan-500/10 hover:text-cyan-300">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14M5 12l7 7 7-7" /></svg>
                        </button>
                        <button type="button" onClick={() => hapus(i)} title="Hapus baris" aria-label={`Hapus baris ${i + 1}`}
                          className="flex h-6 w-6 items-center justify-center rounded-md text-rose-400/70 hover:bg-rose-500/10 hover:text-rose-300">
                          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6" /><path d="M19 6l-2 14a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2L5 6" /></svg>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <button type="button" onClick={tambah} className="rounded-lg border border-cyan-500/20 bg-cyan-500/[0.04] px-3 py-1.5 text-[11px] font-medium text-cyan-400 hover:bg-cyan-500/10">+ Tambah Baris</button>
            <span className="text-[11px] text-dim">↓ = duplikat baris (SN & kode label dikosongkan, kursor langsung di SN) · draf tersimpan di browser sampai disimpan</span>
            <button type="button" onClick={simpanSemua} disabled={!siap} data-testid="simpan-at-lebih"
              className="ml-auto rounded-lg bg-brand-500 px-4 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40">
              {simpan ? "Menyimpan…" : `Simpan ${isi.length || ""} AT Lebih`.replace("  ", " ")}
            </button>
          </div>
          {salah.length > 0 && <p className="mt-2 text-[12px] text-warning-700">Lengkapi dulu: {salah.map((x) => `baris ${x.i + 1} (${masalah(x.d).toLowerCase()})`).join(", ")}.</p>}
          {err && <p role="alert" className="mt-2 rounded-lg border border-danger/30 bg-danger-50 px-3 py-2 text-[12px] text-danger-700">{err}</p>}
        </div>
      )}
    </section>
  );
}

function SelesaiModal({ kosong, total, per, atLebih, konflik, onClose, onSelesai }: {
  kosong: number; total: number; per: Record<FisikStatus, number>; atLebih: number; konflik: number; onClose: () => void; onSelesai: (izinkanKosong: boolean) => Promise<void>;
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
        {konflik > 0 && (
          <p className="mt-3 rounded-lg border border-warning/30 bg-warning-50 px-3 py-2 text-[12px] text-warning-700" data-testid="selesai-konflik">
            <b>{konflik} aset dilewati:</b> Data Fisik-nya berubah lewat Surat Jalan / edit manual sesudah dihitung, jadi status terbaru
            dipertahankan. Isi ulang hasilnya dulu bila hasil SO yang benar.
          </p>
        )}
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
