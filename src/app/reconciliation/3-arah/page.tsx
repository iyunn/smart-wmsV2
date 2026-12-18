"use client";

// Rekonsiliasi 3 arah (ROADMAP 10e): DAT (Oracle) × LPP (Web Tracking) × Data Fisik per kode aset, dengan
// kesimpulan & saran tindakan. Logika kategori: src/lib/rekon3.ts; data: GET /api/reconciliation/3-arah.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { tglPendekWib } from "@/lib/dates";
import { FISIK_LABEL, type FisikStatus } from "@/lib/fisik";
import { KATEGORI3, type Kategori3, type Tingkat, URUTAN_KATEGORI } from "@/lib/rekon3";
import { type Rekon3Row, exportRekon3 } from "@/lib/rekon3Exporter";
import { GUDANG_WARNA_KELAS } from "@/lib/stockOpname";

interface Data {
  dibuat: string; total: number; per_kategori: Record<Kategori3, number>; per_tingkat: Record<Tingkat, number>;
  nilai_hilang: number; sumber: { dat: number; lpp: number; fisik: number; dat_terakhir: string | null; lpp_terakhir: string | null };
  items: (Rekon3Row & { fisik_sumber: string })[];
}
type FTingkat = "all" | Tingkat;
const PAGE = 50;
const TINGKAT_INFO: Record<Tingkat, { judul: string; ket: string; cls: string; badge: string }> = {
  tindakan: { judul: "Perlu tindakan", ket: "Administrasi Oracle / WT tidak sesuai kenyataan fisik", cls: "border-danger/40 text-danger-700", badge: "bg-danger-50 text-danger-700 border-danger/40" },
  cek:      { judul: "Perlu dicek",    ket: "Belum bisa dipastikan — cek fisik / data",               cls: "border-warning/40 text-warning-700", badge: "bg-warning-50 text-warning-700 border-warning/40" },
  sesuai:   { judul: "Sesuai",         ket: "DAT, LPP, dan fisik sepakat",                            cls: "border-success/40 text-success-700", badge: "bg-success-50 text-success-700 border-success/40" },
};
const FISIK_CLS: Record<FisikStatus, string> = {
  baik: "bg-success-50 text-success-700", mutasi: "bg-brand-50 text-brand-700", hilang: "bg-danger-50 text-danger-700",
  rusak: "bg-orange-50 text-orange-700", service: "bg-warning-50 text-warning-700", dipinjam: "bg-plum-50 text-plum-700",
};
const rupiah = (n: number) => n >= 1e6 ? `Rp ${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt` : `Rp ${Math.round(n).toLocaleString("id-ID")}`;
const waktuUpload = (s: string | null) => tglPendekWib(s) || "—";

function Gudang({ g }: { g: string | null }) {
  if (!g) return <span className="text-dim">—</span>;
  return <span className={`font-semibold ${GUDANG_WARNA_KELAS[g] ?? "text-body"}`}>{g}</span>;
}

export default function Rekon3Page() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [tingkat, setTingkat] = useState<FTingkat>("tindakan");
  const [kategori, setKategori] = useState<Kategori3 | "all">("all");
  const [gudang, setGudang] = useState("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    fetch("/api/reconciliation/3-arah", { cache: "no-store" })
      .then(async (r) => {
        const j = await r.json().catch(() => ({}));
        if (!r.ok) { setError(j.error ?? "Gagal memuat rekonsiliasi."); return; }
        setData(j);
        if (!j.per_tingkat?.tindakan) setTingkat("all");
      })
      .catch(() => setError("Gagal memuat rekonsiliasi."));
  }, []);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data?.items ?? []).filter((it) =>
      (tingkat === "all" || KATEGORI3[it.kategori].tingkat === tingkat) &&
      (kategori === "all" || it.kategori === kategori) &&
      (gudang === "all" || it.dat === gudang || it.lpp === gudang) &&
      (!s || [it.kode_asset, it.deskripsi, it.jenis, it.tujuan, it.no_sj, it.peminjam].some((v) => v.toLowerCase().includes(s))));
  }, [data, tingkat, kategori, gudang, q]);
  useEffect(() => setPage(1), [tingkat, kategori, gudang, q]);
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));

  const pilihTingkat = (t: FTingkat) => { setTingkat(t); setKategori("all"); };
  const kategoriTampil = URUTAN_KATEGORI.filter((k) => (data?.per_kategori[k] ?? 0) > 0 && (tingkat === "all" || KATEGORI3[k].tingkat === tingkat));

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Rekonsiliasi 3 Arah" />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h1 className="text-[22px] font-bold tracking-tight text-heading">Rekonsiliasi 3 Arah</h1>
                <p className="mt-0.5 text-[13px] text-muted">
                  <b>DAT</b> (Oracle) × <b>LPP</b> (Web Tracking) × <b>Data Fisik</b> — per kode aset, lengkap dengan kesimpulan & tindakan.
                </p>
                {data && (
                  <p className="mt-1 text-[12px] text-dim" data-testid="r3-sumber">
                    DAT {data.sumber.dat.toLocaleString("id-ID")} kode (upload {waktuUpload(data.sumber.dat_terakhir)}) ·
                    LPP {data.sumber.lpp.toLocaleString("id-ID")} kode (upload {waktuUpload(data.sumber.lpp_terakhir)}) ·
                    Data Fisik {data.sumber.fisik.toLocaleString("id-ID")} kode
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <Link href="/reconciliation" className="rounded-lg border border-line px-3 py-2 text-[12px] font-semibold text-muted hover:text-heading">DAT vs LPP</Link>
                <button type="button" disabled={!data || filtered.length === 0}
                  onClick={() => data && exportRekon3(filtered, data.per_kategori, kategori !== "all" ? kategori : tingkat)}
                  className="rounded-lg bg-brand-500 px-3 py-2 text-[12px] font-semibold text-white disabled:opacity-40">Export Excel</button>
              </div>
            </div>

            {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-3 text-[13px] text-danger-700">{error}</p>}
            {data && data.sumber.lpp === 0 && (
              <p className="rounded-xl border border-warning/30 bg-warning-50 px-4 py-3 text-[13px] text-warning-700">
                LPP belum di-upload — semua aset akan terlihat "tidak ada di LPP". Upload LPP Web Tracking dulu lewat Kelola Data → Upload Data.
              </p>
            )}

            {!data ? (!error && <p className="py-10 text-center text-[13px] text-dim">Memuat rekonsiliasi…</p>) : (
              <>
                <div className="grid gap-3 md:grid-cols-3">
                  {(["tindakan", "cek", "sesuai"] as Tingkat[]).map((t) => (
                    <button key={t} type="button" onClick={() => pilihTingkat(tingkat === t ? "all" : t)} aria-pressed={tingkat === t}
                      data-testid={`r3-tingkat-${t}`}
                      className={`rounded-2xl border bg-surface p-4 text-left transition-all ${tingkat === t ? `${TINGKAT_INFO[t].cls} ring-2 ring-current/20` : "border-line hover:border-line-strong"}`}>
                      <p className={`text-[11px] font-semibold uppercase tracking-widest ${TINGKAT_INFO[t].cls.split(" ")[1]}`}>{TINGKAT_INFO[t].judul}</p>
                      <p className="mt-1 text-[26px] font-bold tabular-nums text-heading">{data.per_tingkat[t].toLocaleString("id-ID")}</p>
                      <p className="text-[12px] text-muted">
                        {TINGKAT_INFO[t].ket}
                        {t === "tindakan" && data.nilai_hilang > 0 && <> · aset hilang bernilai <b className="text-danger-700">{rupiah(data.nilai_hilang)}</b></>}
                      </p>
                    </button>
                  ))}
                </div>

                <section className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Kesimpulan">
                    <button role="tab" aria-selected={kategori === "all"} onClick={() => setKategori("all")}
                      className={`rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${kategori === "all" ? "border-brand-500/50 bg-brand-50 text-brand-700" : "border-line text-muted hover:text-heading"}`}>
                      {tingkat === "all" ? "Semua" : `Semua ${TINGKAT_INFO[tingkat].judul.toLowerCase()}`} {(tingkat === "all" ? data.total : data.per_tingkat[tingkat]).toLocaleString("id-ID")}
                    </button>
                    {kategoriTampil.map((k) => (
                      <button key={k} role="tab" aria-selected={kategori === k} onClick={() => setKategori(k)} title={KATEGORI3[k].aksi}
                        className={`rounded-lg border px-2.5 py-1 text-[12px] font-semibold ${kategori === k ? TINGKAT_INFO[KATEGORI3[k].tingkat].badge : "border-line text-muted hover:text-heading"}`}>
                        {KATEGORI3[k].label} {data.per_kategori[k].toLocaleString("id-ID")}
                      </button>
                    ))}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari kode aset, deskripsi, jenis, tujuan, No. SJ…" aria-label="Cari"
                      className="w-80 rounded-lg border border-line bg-field px-3 py-1.5 text-[13px] text-body" />
                    <select value={gudang} onChange={(e) => setGudang(e.target.value)} aria-label="Gudang" className="rounded-lg border border-line bg-field px-2 py-1.5 text-[13px] text-body">
                      <option value="all">Semua gudang</option>
                      {["CGA1", "CGA2", "CGA3"].map((g) => <option key={g} value={g}>{g}</option>)}
                    </select>
                    <span className="ml-auto text-[12px] text-muted" data-testid="r3-jumlah">{filtered.length.toLocaleString("id-ID")} kode aset</span>
                  </div>
                  {kategori !== "all" && KATEGORI3[kategori].aksi && (
                    <p className="mt-3 rounded-lg border border-line bg-panel px-3 py-2 text-[12px] text-body"><b>Tindakan:</b> {KATEGORI3[kategori].aksi}</p>
                  )}
                </section>

                <section className="overflow-x-auto rounded-2xl border border-line bg-surface" aria-label="Rincian rekonsiliasi 3 arah">
                  <table className="w-full min-w-[1100px] text-[12px]">
                    <thead>
                      <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-widest text-dim">
                        <th className="px-4 py-2.5">Kode aset</th><th className="px-2 py-2.5">Deskripsi</th>
                        <th className="px-2 py-2.5">DAT</th><th className="px-2 py-2.5">LPP</th><th className="px-2 py-2.5">Fisik</th>
                        <th className="px-2 py-2.5">Tujuan alokasi</th><th className="px-4 py-2.5">Kesimpulan & tindakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {shown.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-dim">Tidak ada kode aset untuk filter ini.</td></tr>}
                      {shown.map((it) => {
                        const k = KATEGORI3[it.kategori];
                        return (
                          <tr key={it.kode_asset} data-kode={it.kode_asset} data-kategori={it.kategori}>
                            <td className="px-4 py-2 font-mono font-semibold text-heading">{it.kode_asset}</td>
                            <td className="max-w-[320px] px-2 py-2 text-body"><span className="line-clamp-2">{it.deskripsi || "—"}</span>{it.jenis && <span className="block text-[11px] text-dim">{it.jenis}</span>}</td>
                            <td className="px-2 py-2"><Gudang g={it.dat} /></td>
                            <td className="px-2 py-2"><Gudang g={it.lpp} /></td>
                            <td className="px-2 py-2">
                              {it.fisik
                                ? <span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold ${FISIK_CLS[it.fisik]}`} title={it.fisik === "dipinjam" && it.peminjam ? `Peminjam: ${it.peminjam}` : undefined}>{FISIK_LABEL[it.fisik].label}</span>
                                : <span className="text-dim">Belum dicek</span>}
                              {it.fisik_at && <span className="block text-[10px] text-dim">{tglPendekWib(it.fisik_at)}</span>}
                            </td>
                            <td className="px-2 py-2 text-body">{it.tujuan ? <>{it.tujuan}<span className="block text-[10px] text-dim">{it.no_sj}</span></> : <span className="text-dim">—</span>}</td>
                            <td className="px-4 py-2">
                              <span className={`inline-block rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${TINGKAT_INFO[k.tingkat].badge}`}>{k.label}</span>
                              {k.aksi && <span className="mt-0.5 block text-[11px] text-muted">{k.aksi}</span>}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  {pages > 1 && (
                    <div className="flex items-center justify-center gap-2 border-t border-line px-4 py-2 text-[12px] text-muted">
                      <button onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="rounded px-2 py-1 hover:text-heading disabled:opacity-30">‹</button>
                      <span>{page} / {pages}</span>
                      <button onClick={() => setPage((p) => Math.min(pages, p + 1))} disabled={page === pages} className="rounded px-2 py-1 hover:text-heading disabled:opacity-30">›</button>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
