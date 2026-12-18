"use client";

// Tentang Sistem → Riwayat Update (ROADMAP 10f): daftar update per versi (dari commit git saat deploy).
import { useEffect, useMemo, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { type JenisUpdate, type UpdateEntry, nomorUpdate } from "@/lib/version";

interface Info { versi: string; commit: string; sumber: string; riwayat: UpdateEntry[] }

const JENIS_CLS: Record<JenisUpdate, string> = {
  Fitur: "bg-brand-50 text-brand-700", Perbaikan: "bg-warning-50 text-warning-700",
  Peningkatan: "bg-success-50 text-success-700", Teknis: "bg-panel text-muted",
};
const tgl = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric" });
const bulan = (iso: string) => new Date(iso).toLocaleDateString("id-ID", { timeZone: "Asia/Jakarta", month: "long", year: "numeric" });

export default function RiwayatUpdatePage() {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [teknis, setTeknis] = useState(false);
  const [buka, setBuka] = useState<Set<string>>(new Set());

  useEffect(() => {
    fetch("/api/about?riwayat=1", { cache: "no-store" }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok) setInfo(j); else setError(j.error ?? "Gagal memuat riwayat update.");
    });
  }, []);

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (info?.riwayat ?? []).filter((e) => (teknis || !e.teknis) &&
      (!s || [e.versi, e.judul, ...e.catatan, ...e.poin].some((v) => v.toLowerCase().includes(s))));
  }, [info, q, teknis]);
  const total = (info?.riwayat ?? []).filter((e) => teknis || !e.teknis).length;

  // Nomor urut: 1 = update PERTAMA, terbaru = nomor terbesar (Catatan User 18 Des). Hanya update untuk
  // pengguna yang bernomor, jadi nomornya tetap sama walau perubahan teknis ditampilkan / dicari.
  const nomor = useMemo(() => nomorUpdate(info?.riwayat ?? []), [info]);
  const grup = useMemo(() => {
    const m = new Map<string, { e: UpdateEntry; no: number }[]>();
    for (const e of list) {
      const k = bulan(e.tanggal);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push({ e, no: nomor.get(e.hash) ?? 0 });
    }
    return [...m];
  }, [list, nomor]);

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Riwayat Update" />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div className="space-y-4">
            <div>
              <h1 className="text-[22px] font-bold tracking-tight text-heading">Riwayat Update</h1>
              <p className="mt-1 text-[13px] text-muted">
                Setiap update dengan versinya (<span className="font-mono">V&lt;update besar&gt;.&lt;DDMMYY&gt;.&lt;kode commit&gt;</span>). Versi yang berjalan:{" "}
                <b className="font-mono text-heading">{info?.versi ?? "…"}</b>
              </p>
            </div>
            {error && <p role="alert" className="rounded-xl border border-danger/30 bg-danger-50 px-4 py-3 text-[13px] text-danger-700">{error}</p>}
            {info && info.riwayat.length === 0 && (
              <p className="rounded-xl border border-warning/30 bg-warning-50 px-4 py-3 text-[13px] text-warning-700">
                Riwayat update belum tersedia di server ini. Riwayat dibuat otomatis saat deploy.
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari update, mis. stock opname / bounty / V2.1712" aria-label="Cari update"
                className="min-w-[260px] flex-1 rounded-lg border border-line-strong bg-field px-3 py-2 text-[13px] text-body placeholder:text-dim" />
              <label className="flex items-center gap-2 text-[12px] text-muted">
                <input type="checkbox" checked={teknis} onChange={(e) => setTeknis(e.target.checked)} /> Tampilkan perubahan teknis
              </label>
              <span className="text-[12px] text-dim">{list.length} / {total} update</span>
            </div>

            {grup.map(([b, items]) => (
              <section key={b} aria-label={b}>
                <h2 className="mb-2 mt-4 text-[12px] font-semibold uppercase tracking-widest text-muted">{b}</h2>
                <ol className="space-y-2">
                  {items.map(({ e, no }) => {
                    const terbuka = buka.has(e.hash);
                    const detail = e.catatan.length > 0 ? [e.judul, ...e.poin] : e.poin;
                    return (
                      <li key={e.hash} data-versi={e.versi} className="rounded-2xl border border-line bg-surface px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[12px] tabular-nums text-dim" title={no ? `Update ke-${no}` : "Perubahan teknis (tanpa nomor)"}>{no ? `${no}.` : "·"}</span>
                          <span className="font-mono text-[13px] font-bold text-heading">{e.versi}</span>
                          <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${JENIS_CLS[e.jenis]}`}>{e.jenis}</span>
                          {info?.commit === e.hash && <span className="rounded-md bg-success-50 px-1.5 py-0.5 text-[11px] font-semibold text-success-700">Versi ini</span>}
                          <span className="ml-auto text-[12px] text-dim">{tgl(e.tanggal)}</span>
                        </div>
                        {e.catatan.length > 0 ? (
                          <ul className="mt-1.5 space-y-0.5 text-[13px] text-body">{e.catatan.map((c) => <li key={c}>• {c}</li>)}</ul>
                        ) : (
                          <p className="mt-1.5 text-[13px] text-body">{e.judul}</p>
                        )}
                        {detail.length > 0 && (
                          <>
                            <button type="button" onClick={() => setBuka((s) => { const n = new Set(s); if (n.has(e.hash)) n.delete(e.hash); else n.add(e.hash); return n; })}
                              className="mt-1 text-[12px] font-semibold text-brand-700" aria-expanded={terbuka}>
                              {terbuka ? "Sembunyikan detail" : "Detail"}
                            </button>
                            {terbuka && <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12px] text-muted">{detail.map((p) => <li key={p}>{p}</li>)}</ul>}
                          </>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
        </main>
      </div>
    </div>
  );
}
