"use client";

// Antrian SJ Web Tracking (tahap 11b, 25 Des). Item SJ keluar (barang AT ber-kode) yang belum dimutasi di Web Tracking,
// dikelompokkan jadi paket = 1 SJ WT (satu tujuan + satu pembawa, ≤ 20 item). Tiap paket menampilkan isian form WT sesuai
// urutan di Web Tracking; setelah SJ WT dibuat, nomornya dicatat di sini → Mutasi WT tercentang (Rekap Alokasi).
// Tahap 11c menambah tombol "Isi di Web Tracking" (bookmarklet).

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import KotakCari from "@/components/KotakCari";
import type { ItemAntrian, PaketWT } from "@/lib/antrianWT";
import { cocokCari } from "@/lib/cariTeks";
import { normalisasiNomorWT } from "@/lib/antrianWT";
import { WT_KETERANGAN_MAKS, WT_TIPE_MUTASI, keteranganWT } from "@/lib/webTracking";
import { copyText } from "@/lib/clipboard";
import { tglPendekWib } from "@/lib/dates";

type Perlu = ItemAntrian & { saran: string | null };
type Riwayat = { nomor: string; wt_at: string; wt_by: string; jumlah: number; tujuan: string; kode: string[] };
type SubmitTertunda = { oleh: string; submit_at: string; submit_n: number };
type SedangDiisi = { oleh: string; dipakai_at: string };
type Paket = PaketWT & { submit_tertunda?: SubmitTertunda | null; sedang_diisi?: SedangDiisi | null };
interface Data { paket: Paket[]; perlu_tujuan: Perlu[]; riwayat: Riwayat[]; total_item: number; wt_url: string }

/** Semua nilai item yang bisa dicari. */
const nilaiItem = (i: ItemAntrian) => [i.kode_asset, i.no_sj, i.tanggal, i.jenis, i.merk, i.serial_number, i.keterangan, i.pembawa,
  i.tujuan_kode, i.tujuan_nama, i.wt_tujuan, i.cga_lpp, i.cga_dat];
const CGA_KELAS: Record<string, string> = { CGA1: "text-[var(--cga1)]", CGA2: "text-[var(--cga2)]", CGA3: "text-[var(--cga3)]" };

export default function AntrianWTPage() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [cari, setCari] = useState("");
  const [tab, setTab] = useState<"antrian" | "riwayat">("antrian");

  const load = useCallback(async () => {
    const res = await fetch("/api/sj/antrian-wt", { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat antrian."); return; }
    setData(j);
  }, []);
  useEffect(() => { load(); }, [load]);
  // Kembali dari tab Web Tracking → muat ulang (nomor SJ WT mungkin sudah tercatat otomatis, tahap 11d).
  useEffect(() => {
    const f = () => { if (document.visibilityState === "visible") load(); };
    document.addEventListener("visibilitychange", f);
    return () => document.removeEventListener("visibilitychange", f);
  }, [load]);

  const kirim = async (body: Record<string, unknown>) => {
    setBusy(true); setError(""); setNotice("");
    try {
      const res = await fetch("/api/sj/antrian-wt", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) { setError(j.error ?? "Gagal menyimpan."); return null; }
      return j;
    } finally { setBusy(false); }
  };

  // Cari semua kolom (catatan user 30 Des): paket cocok bila tujuan / pembawa / isian WT-nya, atau salah satu item-nya
  // (kode, No SJ, tanggal, jenis, merk, SN, KETERANGAN, lokasi) mengandung teks yang dicari.
  const paket = useMemo(() => (data?.paket ?? []).filter((p) => cocokCari(cari, [
    p.tujuan_kode, p.tujuan_nama, p.dikirim_ke, p.toko, p.dikirim_dari, p.pembawa.teks, p.pembawa.departemen, p.pembawa.nama, p.pembawa.nik,
    p.items.map(nilaiItem),
  ])), [data, cari]);
  const perluTujuan = useMemo(() => (data?.perlu_tujuan ?? []).filter((r) => cocokCari(cari, [nilaiItem(r), r.saran])), [data, cari]);
  // Tab "Sudah dibuat": dicari di server (semua riwayat, bukan hanya 60 terakhir yang dimuat).
  const [riwayatCari, setRiwayatCari] = useState<{ q: string; rows: Riwayat[] } | null>(null);
  useEffect(() => {
    const q = cari.trim();
    if (tab !== "riwayat" || !q) { setRiwayatCari(null); return; }
    const t = setTimeout(async () => {
      const res = await fetch(`/api/sj/antrian-wt/riwayat?cari=${encodeURIComponent(q)}`, { cache: "no-store" });
      const j = await res.json().catch(() => ({}));
      if (res.ok) setRiwayatCari({ q, rows: j.riwayat ?? [] });
    }, 300);
    return () => clearTimeout(t);
  }, [cari, tab]);
  const riwayat = cari.trim() ? (riwayatCari?.q === cari.trim() ? riwayatCari.rows : null) : (data?.riwayat ?? []);

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Antrian SJ Web Tracking" />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-lg font-semibold tracking-tight text-heading">Antrian SJ Web Tracking</h1>
              <p className="mt-0.5 max-w-3xl text-xs text-dim">
                Barang AT ber-kode dari Surat Jalan keluar yang belum dimutasi di Web Tracking, sudah dikelompokkan per No SJ SmartWMS
                (maks 20 item per SJ WT; SJ "TOKO TERLAMPIR" dipisah per tujuan). Isi form Web Tracking sesuai kotak tiap paket, lalu catat nomor SJ WT-nya di sini — centang
                Mutasi WT di Rekap Alokasi ikut terisi.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <KotakCari value={cari} onChange={setCari} placeholder="Cari apa saja: keterangan, kode, No SJ, toko…" ariaLabel="Cari paket"
                className="w-64" inputClassName="rounded-xl border border-line bg-field py-1.5 text-[12px] text-body focus:outline-none focus:border-accent/50" />
              <button onClick={load} className="rounded-xl border border-line px-3 py-1.5 text-[12px] font-semibold text-body hover:bg-field">Muat ulang</button>
            </div>
          </div>

          {data && (
            <div className="mb-4 flex flex-wrap gap-2" role="tablist">
              {([["antrian", `Antrian · ${data.total_item} item · ${data.paket.length} SJ WT${data.perlu_tujuan.length ? ` · ${data.perlu_tujuan.length} perlu tujuan` : ""}`],
                 ["riwayat", `Sudah dibuat · ${cari.trim() && riwayat ? `${riwayat.length} cocok` : data.riwayat.length}`]] as const).map(([id, label]) => (
                <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}
                  className={`rounded-lg border px-3 py-1.5 text-[12px] font-semibold ${tab === id ? "border-brand-500/50 bg-brand-50 text-brand-700" : "border-line text-muted hover:text-body"}`}>{label}</button>
              ))}
            </div>
          )}

          {data && <PasangBookmarklet wtUrl={data.wt_url} />}

          {error && <p role="alert" className="mb-3 rounded-xl border border-danger/30 bg-danger-50 px-4 py-2.5 text-[13px] text-danger-700">{error}</p>}
          {notice && <p role="status" className="mb-3 rounded-xl border border-success/30 bg-success-50 px-4 py-2.5 text-[13px] text-success-700">{notice}</p>}

          {!data ? <p className="py-10 text-center text-[13px] text-dim">Memuat…</p> : tab === "riwayat" ? (
            riwayat === null ? <p className="py-10 text-center text-[13px] text-dim">Mencari…</p> : <RiwayatWT rows={riwayat} dicari={!!cari.trim()} />
          ) : (
            <>
              {perluTujuan.length > 0 && (
                <PerluTujuan rows={perluTujuan} busy={busy} onSimpan={async (ids, kode) => {
                  const j = await kirim({ aksi: "tujuan", item_ids: ids, kode });
                  if (j) { setNotice(`Tujuan WT ${kode.toUpperCase()} dipasang ke ${j.diubah} item.`); await load(); }
                }} />
              )}
              {paket.length === 0 ? (
                <p className="rounded-2xl border border-line bg-panel py-10 text-center text-[13px] text-dim">
                  {data.paket.length === 0 ? "Tidak ada barang yang menunggu SJ Web Tracking. 🎉" : "Tidak ada paket yang cocok dengan pencarian."}
                </p>
              ) : (
                <div className="flex flex-col gap-4">
                  {paket.map((p, i) => (
                    <PaketCard key={p.key} no={i + 1} p={p} busy={busy}
                      onIsiWT={async () => {
                        const sd = p.sedang_diisi;
                        // 11l: paket sedang dibuka di Web Tracking (tab / PC / admin lain) — membuka lagi = dua pengisi untuk kode yang sama
                        if (!p.submit_tertunda && sd && !window.confirm(
                          `Paket ini sedang dibuka di Web Tracking oleh ${sd.oleh} sejak ${tglPendekWib(sd.dipakai_at)} (tab / PC lain).\n\n` +
                          "Membuka lagi berarti dua pengisi untuk kode yang sama. Submit kedua akan diblokir SmartWMS, tetapi sebaiknya selesaikan / tutup dulu yang sudah terbuka.\n\n" +
                          "Tab itu sudah ditutup tanpa Submit? Klik OK untuk membuka lagi.")) return null;
                        const st = p.submit_tertunda;
                        if (st && !window.confirm(
                          `⚠ Submit paket ini sudah pernah ditekan (${tglPendekWib(st.submit_at)}, ${st.oleh}${st.submit_n > 1 ? `, ${st.submit_n}×` : ""}) tetapi nomor SJ WT belum tercatat.\n\n` +
                          "SJ Web Tracking mungkin SUDAH terbentuk. Cek dulu daftar SJ di Web Tracking:\n" +
                          "• Sudah ada → jangan isi ulang; catat nomornya di kolom \"Catat nomor\".\n" +
                          "• Benar-benar belum ada → boleh lanjut isi ulang.\n\nLanjut buka & isi ulang?")) return null;
                        // Jendela dibuka langsung saat klik (tidak diblokir popup blocker), alamatnya diisi setelah tiket siap.
                        const w = window.open("about:blank", "_blank");
                        const j = await kirim({ aksi: "siapkan", paket_key: p.key });
                        if (!j) { w?.close(); return null; }
                        if (w) {
                          w.name = `smartwms-wt:${j.token}`;
                          w.location.href = j.wt_url;
                          setNotice(`Web Tracking dibuka di tab baru. Di sana klik tombol bookmark "SmartWMS → WT" — form terisi otomatis, kamu tinggal periksa & Submit.`);
                        } else {
                          setNotice("Tab baru diblokir browser — buka Web Tracking manual, klik \"SmartWMS → WT\", lalu tempel kode paket.");
                        }
                        return j.token as string;
                      }}
                      onSalin={async (teks, apa) => setNotice((await copyText(teks)) ? `${apa} disalin.` : "Tidak bisa menyalin otomatis — blok & salin manual.")}
                      onCatat={async (nomor) => {
                        const j = await kirim({ aksi: "catat", item_ids: p.items.map((x) => x.item_id), nomor });
                        if (j) { setNotice(`${j.nomor} dicatat untuk ${j.jumlah} item — Mutasi WT tercentang.`); await load(); }
                        return !!j;
                      }} />
                  ))}
                </div>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function Baris({ label, children, id }: { label: string; children: React.ReactNode; id?: string }) {
  return (
    <div className="grid grid-cols-[140px_1fr] items-baseline gap-2 py-1" data-testid={id}>
      <span className="text-[12px] text-muted">{label}</span>
      <span className="min-w-0 text-[13px] text-heading">{children}</span>
    </div>
  );
}

function PaketCard({ no, p, busy, onSalin, onCatat, onIsiWT }: {
  no: number; p: Paket; busy: boolean;
  onSalin: (teks: string, apa: string) => void; onCatat: (nomor: string) => Promise<boolean>;
  onIsiWT: () => Promise<string | null>;
}) {
  const [nomor, setNomor] = useState("");
  const [kodePaket, setKodePaket] = useState<string | null>(null);
  const valid = !!normalisasiNomorWT(nomor);
  const cgaTeks = Object.entries(p.cga).map(([c, n]) => `${c === "?" ? "tidak diketahui" : c} ${n}`).join(" · ");
  return (
    <section className="rounded-2xl border border-line bg-panel" data-paket={p.key} aria-label={`Paket ${no}`}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-5 py-3">
        <span className="rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-bold text-brand-700">SJ WT #{no}</span>
        <span className="font-mono text-[13px] font-bold text-brand-700" data-testid="paket-no-sj">{p.no_sj}</span>
        <span className="text-[12px] text-muted">{p.tanggal}</span>
        <b className="text-[14px] text-heading">{p.tujuan_nama || p.tujuan_kode}</b>
        <span className="text-[12px] text-muted">· {p.pembawa.teks || "pembawa kosong"} · <b className="text-body">{p.items.length}</b> item
          {p.dari > 1 && <> · bagian {p.bagian}/{p.dari}</>}</span>
      </header>
      <div className="grid gap-5 px-5 py-4 lg:grid-cols-[minmax(320px,420px)_1fr]">
        {/* Isian form Web Tracking, urut seperti di halaman WT */}
        <div className="rounded-xl border border-line bg-field/40 px-4 py-2" data-testid="isian-wt">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-widest text-dim">Isian Web Tracking</p>
          <Baris label="Tipe Surat Jalan">{WT_TIPE_MUTASI.label}</Baris>
          <Baris label="Dikirim Dari" id="wt-dikirim-dari"><b>{p.dikirim_dari}</b>{Object.keys(p.cga).length > 1 && <span className="ml-1.5 text-[11px] text-muted">(campuran: {cgaTeks})</span>}</Baris>
          <Baris label="Serial Number">{p.items.length} kode aset ↓</Baris>
          <Baris label="Dikirim ke" id="wt-dikirim-ke"><b>{p.dikirim_ke}</b>{p.toko && <> → Toko <b>{p.toko}</b></>}</Baris>
          <Baris label="Dibawa Oleh" id="wt-dibawa-oleh"><b>{p.pembawa.dibawa_oleh}</b>{p.pembawa.dibawa_oleh !== p.pembawa.departemen && p.pembawa.departemen && <span className="ml-1.5 text-[11px] text-muted">({p.pembawa.departemen} → bawaan GA)</span>}</Baris>
          <Baris label="Keterangan / baris" id="wt-keterangan">{(() => {
            const n = p.items.filter((x) => keteranganWT(x.keterangan).teks).length;
            const potong = p.items.filter((x) => keteranganWT(x.keterangan).terpotong).length;
            return n ? <>{n} dari {p.items.length} item (keterangan SJ){potong > 0 && <span className="ml-1.5 text-[11px] text-warning-700">· {potong} dipotong &gt; {WT_KETERANGAN_MAKS} karakter</span>}</> : <span className="text-muted">kosong</span>;
          })()}</Baris>
          <Baris label="Identitas Pembawa" id="wt-identitas"><span className="font-mono">{p.pembawa.nik}</span> · <b>{p.pembawa.nama || "—"}</b></Baris>
        </div>
        <div className="min-w-0">
          {p.submit_tertunda && (
            <p role="alert" data-testid="submit-tertunda" className="mb-3 rounded-lg border border-danger/40 bg-danger-50 px-3 py-2 text-[12px] text-danger-700">
              <b>⚠ Submit sudah ditekan</b> {tglPendekWib(p.submit_tertunda.submit_at)} oleh {p.submit_tertunda.oleh}
              {p.submit_tertunda.submit_n > 1 && <> ({p.submit_tertunda.submit_n}×)</>} tetapi nomor SJ WT belum tercatat — SJ WT mungkin
              sudah terbentuk. <b>Cek daftar SJ di Web Tracking dulu</b>; bila sudah ada, catat nomornya di bawah (jangan isi ulang).
            </p>
          )}
          {!p.submit_tertunda && p.sedang_diisi && (
            <p data-testid="sedang-diisi" className="mb-3 rounded-lg border border-warning/40 bg-warning-50 px-3 py-2 text-[12px] text-warning-700">
              <b>▶ Sedang dibuka di Web Tracking</b> oleh {p.sedang_diisi.oleh} sejak {tglPendekWib(p.sedang_diisi.dipakai_at)} — jangan dibuka dua kali;
              Submit kedua akan diblokir.
            </p>
          )}
          {p.peringatan.length > 0 && (
            <ul className="mb-3 space-y-1">
              {p.peringatan.map((w) => <li key={w} className="rounded-lg border border-warning/30 bg-warning-50 px-3 py-1.5 text-[12px] text-warning-700">⚠ {w}</li>)}
            </ul>
          )}
          <div className="max-h-[260px] overflow-y-auto rounded-xl border border-line">
            <table className="w-full text-[12px]">
              <thead className="sticky top-0 bg-panel">
                <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
                  <th className="px-3 py-1.5">Kode aset</th><th className="px-3 py-1.5">Barang</th><th className="px-3 py-1.5">Lokasi WT</th><th className="px-3 py-1.5">SJ asal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {p.items.map((it) => (
                  <tr key={it.item_id}>
                    <td className="px-3 py-1.5 font-mono font-semibold text-heading">{it.kode_asset}</td>
                    <td className="px-3 py-1.5 text-body">{it.jenis} {it.merk}{it.serial_number && <span className="text-muted"> · SN {it.serial_number}</span>}
                      {keteranganWT(it.keterangan).teks && <span className="block text-[11px] text-muted" data-testid="ket-wt" title="Diisi ke kolom keterangan baris ini di Web Tracking">Ket: {keteranganWT(it.keterangan).teks}</span>}</td>
                    <td className={`px-3 py-1.5 font-semibold ${CGA_KELAS[it.cga_lpp || it.cga_dat] ?? "text-muted"}`}>
                      {it.cga_lpp || <span className="font-normal text-warning-700" title={`Tidak ada di LPP Web Tracking${it.cga_dat ? ` (DAT: ${it.cga_dat})` : ""}`}>— {it.cga_dat && `(DAT ${it.cga_dat})`}</span>}
                    </td>
                    <td className="px-3 py-1.5 font-mono text-[11px] text-muted">{it.no_sj}<span className="block">{it.tanggal}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button disabled={busy} onClick={async () => setKodePaket(await onIsiWT())} data-testid="isi-wt"
              className="rounded-lg bg-brand-500 px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40"
              title="Buka Web Tracking di tab baru; klik tombol bookmark SmartWMS → WT di sana untuk mengisi form otomatis">Isi di Web Tracking ↗</button>
            {kodePaket && (
              <button onClick={() => onSalin(kodePaket, "Kode paket")} className="rounded-lg border border-line px-2.5 py-1.5 text-[11px] text-muted hover:bg-field"
                title="Untuk ditempel bila Web Tracking dibuka manual (berlaku 2 jam)">Salin kode paket</button>
            )}
            <button onClick={() => onSalin(p.items.map((x) => x.kode_asset).join("\n"), `${p.items.length} kode aset`)}
              className="rounded-lg border border-line px-3 py-1.5 text-[12px] font-semibold text-body hover:bg-field">Salin kode aset</button>
            <form className="ml-auto flex items-center gap-2" onSubmit={async (e) => { e.preventDefault(); if (valid && await onCatat(nomor)) setNomor(""); }}>
              <input value={nomor} onChange={(e) => setNomor(e.target.value)} placeholder="Nomor SJ WT, mis. SJ-000575/GA/G801/XII/2026" aria-label={`Nomor SJ WT paket ${no}`}
                className={`w-80 rounded-lg border bg-field px-3 py-1.5 font-mono text-[12px] text-body focus:outline-none ${nomor && !valid ? "border-danger/60" : "border-line focus:border-accent/50"}`} />
              <button type="submit" disabled={busy || !valid} className="rounded-lg bg-brand-500 px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40">Catat nomor</button>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}

function PerluTujuan({ rows, busy, onSimpan }: { rows: Perlu[]; busy: boolean; onSimpan: (ids: string[], kode: string) => void }) {
  const [isi, setIsi] = useState<Record<string, string>>({});
  const nilai = (r: Perlu) => isi[r.item_id] ?? r.saran ?? "";
  const denganSaran = rows.filter((r) => nilai(r).trim());
  return (
    <section className="mb-4 rounded-2xl border border-warning/40 bg-panel" data-testid="perlu-tujuan" aria-label="Perlu tujuan">
      <header className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <b className="text-[14px] text-heading">Perlu tujuan Web Tracking</b>
        <span className="text-[12px] text-muted">{rows.length} item dari SJ &quot;TOKO TERLAMPIR&quot; — toko aslinya hanya ada di keterangan. Isi kode toko / tujuan WT-nya (saran diambil dari keterangan).</span>
        {denganSaran.length > 1 && (
          <button disabled={busy} onClick={() => { for (const [k, ids] of Object.entries(denganSaran.reduce<Record<string, string[]>>((a, r) => { const v = nilai(r).trim().toUpperCase(); (a[v] ??= []).push(r.item_id); return a; }, {}))) onSimpan(ids, k); }}
            className="ml-auto rounded-lg border border-brand-500/40 px-3 py-1.5 text-[12px] font-semibold text-brand-700 hover:bg-brand-50">Pakai semua isian ({denganSaran.length})</button>
        )}
      </header>
      <table className="w-full text-[12px]">
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.item_id} data-perlu={r.kode_asset}>
              <td className="px-5 py-2 font-mono font-semibold text-heading">{r.kode_asset}</td>
              <td className="px-3 py-2 text-body">{r.jenis} {r.merk}</td>
              <td className="px-3 py-2 text-muted">{r.keterangan || "—"}</td>
              <td className="px-3 py-2 font-mono text-[11px] text-muted">{r.no_sj}</td>
              <td className="px-5 py-2 text-right">
                <form className="inline-flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); if (nilai(r).trim()) onSimpan([r.item_id], nilai(r)); }}>
                  <input value={nilai(r)} onChange={(e) => setIsi({ ...isi, [r.item_id]: e.target.value.toUpperCase() })} placeholder="mis. TK52" aria-label={`Tujuan WT ${r.kode_asset}`}
                    className="w-24 rounded-md border border-line bg-field px-2 py-1 font-mono text-[12px] text-body" />
                  <button type="submit" disabled={busy || !nilai(r).trim()} className="rounded-md bg-brand-500 px-2.5 py-1 text-[12px] font-semibold text-white disabled:opacity-40">Pakai</button>
                </form>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// 11f: tanpa tombol Batalkan — SJ WT yang sudah terbentuk hanya bisa dihapus Head Office, catatannya permanen.
function RiwayatWT({ rows, dicari }: { rows: Riwayat[]; dicari?: boolean }) {
  if (rows.length === 0) return <p className="rounded-2xl border border-line bg-panel py-10 text-center text-[13px] text-dim">{dicari ? "Tidak ada SJ Web Tracking yang cocok dengan pencarian." : "Belum ada nomor SJ Web Tracking yang dicatat."}</p>;
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel" data-testid="riwayat-wt">
      <table className="w-full text-[12px]">
        <thead>
          <tr className="border-b border-line text-left text-[11px] font-semibold uppercase tracking-wider text-dim">
            <th className="px-5 py-2">Nomor SJ WT</th><th className="px-3 py-2">Tujuan</th><th className="px-3 py-2">Item</th><th className="px-5 py-2">Dicatat</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.nomor} data-riwayat={r.nomor} className="align-top">
              <td className="px-5 py-2 font-mono font-semibold text-heading">{r.nomor}</td>
              <td className="px-3 py-2 text-body">{r.tujuan}</td>
              <td className="px-3 py-2 text-muted"><b className="text-body">{r.jumlah}</b> · <span className="font-mono text-[11px]">{r.kode.slice(0, 6).join(", ")}{r.kode.length > 6 ? "…" : ""}</span></td>
              <td className="px-5 py-2 text-muted">{tglPendekWib(r.wt_at)} · {r.wt_by}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Tombol bookmark "SmartWMS → WT": dipasang sekali di bookmark bar browser yang dipakai membuka Web Tracking. */
function PasangBookmarklet({ wtUrl }: { wtUrl: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [buka, setBuka] = useState(false);
  const [kode, setKode] = useState("");
  useEffect(() => {
    const src = `${window.location.origin}/wt/smartwms-wt.js`;
    const js = `javascript:(function(){var s=document.createElement('script');s.src='${src}?t='+Date.now();document.body.appendChild(s);})();`;
    setKode(js);
    // React memblokir href "javascript:" → dipasang langsung ke elemen.
    if (ref.current) ref.current.setAttribute("href", js);
  }, [buka]);
  return (
    <section className="mb-4 rounded-2xl border border-line bg-panel" data-testid="bookmarklet">
      <button onClick={() => setBuka((v) => !v)} className="flex w-full items-center justify-between px-5 py-2.5 text-left text-[12px] text-muted hover:text-body" aria-expanded={buka}>
        <span><b className="text-body">Pengisi otomatis Web Tracking</b> — pasang tombol bookmark &quot;SmartWMS → WT&quot; sekali saja</span>
        <span>{buka ? "▲" : "▼"}</span>
      </button>
      {buka && (
        <div className="grid gap-4 border-t border-line px-5 py-4 text-[12px] text-body md:grid-cols-[auto_1fr]">
          <div className="flex flex-col items-start gap-2">
            {/* eslint-disable-next-line jsx-a11y/anchor-is-valid */}
            <a ref={ref} data-testid="bookmarklet-link" onClick={(e) => e.preventDefault()} draggable
              className="cursor-grab rounded-lg border-2 border-dashed border-brand-500/60 bg-brand-50 px-4 py-2 text-[13px] font-bold text-brand-700">SmartWMS → WT</a>
            <span className="text-[11px] text-dim">seret tombol ini ke bookmark bar</span>
          </div>
          <ol className="list-decimal space-y-1 pl-4">
            <li>Tampilkan bookmark bar (Ctrl+Shift+B), lalu <b>seret</b> tombol biru &quot;SmartWMS → WT&quot; ke bookmark bar.</li>
            <li>Di kartu paket, klik <b>Isi di Web Tracking ↗</b> — Web Tracking ({wtUrl}) terbuka di tab baru (login dulu bila diminta).</li>
            <li>Di tab Web Tracking, klik bookmark <b>SmartWMS → WT</b>. Form Surat Jalan terisi otomatis: tipe, Dikirim Dari, kode aset, Dikirim ke/Toko, Dibawa Oleh, NIK, Nama.</li>
            <li>Periksa isian, lalu klik <b>Submit</b> sendiri (tombol diberi kotak oranye) — <b>sekali saja</b>. Selama Web Tracking memproses,
              form dikunci (klik Submit berikutnya diblokir) dan browser meminta konfirmasi bila halaman mau di-refresh / ditutup. Nomor SJ WT langsung <b>tercatat otomatis</b> di SmartWMS (Mutasi WT tercentang) — kembali ke tab ini, paketnya sudah pindah ke &quot;Sudah dibuat&quot;. Bila gagal, bar memberi tombol <b>Salin nomor</b> untuk dicatat manual.</li>
            <li className="text-dim">Bisa juga seret tidak berhasil: buat bookmark baru, isi URL dengan kode di bawah.</li>
          </ol>
          <textarea readOnly value={kode} aria-label="Kode bookmarklet" className="md:col-span-2 h-14 w-full rounded-lg border border-line bg-field p-2 font-mono text-[11px] text-muted" />
        </div>
      )}
    </section>
  );
}
