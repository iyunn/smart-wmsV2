"use client";

// Tahap 13a — Audit & Simulasi Classification (hanya membaca, tidak mengubah data).
// Menampilkan celah aturan keyword + simulasi mesin klasifikasi v2 terhadap aset DAT sekarang, supaya dampaknya bisa
// dinilai SEBELUM mesin diganti (13b).

import { useCallback, useEffect, useState } from "react";
import type { HasilAudit, Perubahan } from "@/lib/auditKlasifikasi";

type Data = HasilAudit & { dibuat_at: string };

function Bagian({ judul, jumlah, keterangan, children, testid }: { judul: string; jumlah: number; keterangan: string; children: React.ReactNode; testid: string }) {
  const [buka, setBuka] = useState(false);
  return (
    <section className="rounded-2xl border border-line bg-surface" data-testid={testid}>
      <button onClick={() => setBuka(!buka)} className="flex w-full items-center gap-3 px-5 py-3 text-left">
        <span className={`rounded-md px-2 py-0.5 font-mono text-[12px] font-bold ${jumlah > 0 ? "bg-warning-50 text-warning-700" : "bg-success-50 text-success-700"}`}>{jumlah.toLocaleString("id-ID")}</span>
        <span className="text-[14px] font-semibold text-heading">{judul}</span>
        <span className="ml-auto text-[12px] text-dim">{buka ? "Tutup ▲" : "Lihat ▼"}</span>
      </button>
      <p className="-mt-1 px-5 pb-3 text-[12px] text-muted">{keterangan}</p>
      {buka && <div className="border-t border-line px-5 py-3">{children}</div>}
    </section>
  );
}

function TabelPerubahan({ rows }: { rows: Perubahan[] }) {
  const [buka, setBuka] = useState<number | null>(null);
  if (!rows.length) return <p className="text-[12px] text-dim">Tidak ada.</p>;
  return (
    <table className="w-full text-[12px]">
      <thead><tr className="text-left text-[11px] uppercase tracking-wide text-dim"><th className="py-1 pr-3">Kolom</th><th className="pr-3">Dari</th><th className="pr-3">Menjadi</th><th className="pr-3 text-right">Aset</th><th /></tr></thead>
      <tbody className="divide-y divide-line">
        {rows.map((p, i) => (
          <tr key={i} className="align-top" data-perubahan={`${p.kolom}:${p.dari}>${p.ke}`}>
            <td className="py-1.5 pr-3 text-muted">{p.kolom}</td>
            <td className="pr-3 font-semibold text-danger-700">{p.dari}</td>
            <td className="pr-3 font-semibold text-success-700">{p.ke}</td>
            <td className="pr-3 text-right font-mono text-heading">{p.jumlah}</td>
            <td className="pl-2">
              <button onClick={() => setBuka(buka === i ? null : i)} className="text-[11px] font-semibold text-brand-700 underline underline-offset-2">contoh</button>
              {buka === i && (
                <ul className="mt-1 space-y-0.5 text-[11px] text-body">
                  {p.contoh.map((c) => <li key={c.kode_asset}><span className="font-mono text-muted">{c.kode_asset}</span> {c.deskripsi}</li>)}
                </ul>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function AuditKlasifikasiTab() {
  const [d, setD] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [muat, setMuat] = useState(false);
  const load = useCallback(async () => {
    setMuat(true); setErr("");
    try {
      const r = await fetch("/api/classification/audit", { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setErr(j.error ?? "Gagal memuat audit."); else setD(j);
    } finally { setMuat(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-3" data-testid="audit-klasifikasi">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-3">
        <p className="text-[12px] text-body">
          <b className="text-heading">Hanya membaca — tidak mengubah data.</b> Memeriksa {d ? `${d.total_rules.toLocaleString("id-ID")} aturan & ${d.total_aset.toLocaleString("id-ID")} aset DAT` : "aturan & aset DAT"}
          {d && <span className="text-dim"> · dihitung {new Date(d.dibuat_at).toLocaleString("id-ID")}</span>}
        </p>
        <button onClick={load} disabled={muat} className="ml-auto rounded-lg border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-heading disabled:opacity-50">{muat ? "Menghitung…" : "Hitung ulang"}</button>
      </div>
      {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger-50 px-4 py-2 text-[12px] text-danger-700">{err}</p>}
      {!d && !err && <p className="py-10 text-center text-[13px] text-dim">Menghitung…</p>}
      {d && (
        <>
          <Bagian testid="audit-simulasi" judul="Simulasi mesin baru (v2): aset yang akan berubah" jumlah={d.simulasi.jumlah_aset}
            keterangan={`Perbandingan mesin sekarang vs calon mesin v2 dengan aturan yang sama: aturan paling spesifik menang, semua tanda baca jadi pemisah, merk menempel nomor model terbaca, ejaan nilai disamakan. Jenis Unknown: ${d.simulasi.unknown_v1} → ${d.simulasi.unknown_v2}. Periksa contoh tiap baris — kalau sudah benar, mesin bisa diganti di tahap 13b.`}>
            <TabelPerubahan rows={d.simulasi.perubahan} />
          </Bagian>
          <Bagian testid="audit-tertutup" judul="Aturan spesifik yang kalah oleh aturan umum yang lebih tua" jumlah={d.tertutup.filter((t) => t.aset > 0).length}
            keterangan="Mesin sekarang: aturan terlama menang. Contoh: aturan PC (lama) mengalahkan MESIN KOPI PC (baru), sehingga mesin kopi tercatat sebagai PC.">
            {d.tertutup.length === 0 ? <p className="text-[12px] text-dim">Tidak ada.</p> : (
              <table className="w-full text-[12px]"><thead><tr className="text-left text-[11px] uppercase tracking-wide text-dim"><th className="py-1 pr-3">Tipe</th><th className="pr-3">Aturan umum (menang sekarang)</th><th className="pr-3">Aturan spesifik (kalah)</th><th className="text-right">Aset terdampak</th></tr></thead>
                <tbody className="divide-y divide-line">{d.tertutup.map((t, i) => (
                  <tr key={i} data-tertutup={`${t.umum}>${t.spesifik}`}><td className="py-1 pr-3 text-muted">{t.rule_type}</td>
                    <td className="pr-3"><span className="font-mono">{t.umum}</span> → {t.umum_nilai}</td><td className="pr-3"><span className="font-mono">{t.spesifik}</span> → {t.spesifik_nilai}</td>
                    <td className="text-right font-mono">{t.aset}</td></tr>))}</tbody></table>
            )}
          </Bagian>
          <Bagian testid="audit-ejaan" judul="Nilai jenis/merk dengan ejaan ganda" jumlah={d.ejaan_ganda.length}
            keterangan="Beda huruf besar/kecil, spasi atau tanda baca (mis. PRINTER vs Printer) → stok terpecah jadi dua baris & dropdown jenis SJ ganda.">
            {d.ejaan_ganda.length === 0 ? <p className="text-[12px] text-dim">Tidak ada.</p> : (
              <ul className="space-y-1 text-[12px]">{d.ejaan_ganda.map((e, i) => (
                <li key={i}><span className="text-muted">{e.rule_type}:</span> {e.ejaan.map((x) => <span key={x.nilai} className="mr-3"><b className="font-mono">{x.nilai}</b> <span className="text-dim">({x.aturan} aturan · {x.aset} aset)</span></span>)}</li>))}</ul>
            )}
          </Bagian>
          <Bagian testid="audit-ganda" judul="Keyword sama dengan nilai berbeda" jumlah={d.keyword_ganda.length}
            keterangan="Hanya satu yang dipakai (yang tertua) — yang lain diam-diam tidak berlaku.">
            {d.keyword_ganda.length === 0 ? <p className="text-[12px] text-dim">Tidak ada.</p> : (
              <ul className="space-y-1 text-[12px]">{d.keyword_ganda.map((g, i) => <li key={i}><span className="text-muted">{g.rule_type}:</span> <b className="font-mono">{g.keyword}</b> → {g.nilai.join(" / ")}</li>)}</ul>
            )}
          </Bagian>
          <Bagian testid="audit-kembar" judul="Aturan dengan waktu dibuat kembar (urutan acak di mesin sekarang)" jumlah={d.kembar_waktu.reduce((a, k) => a + k.jumlah, 0)}
            keterangan="Bila waktunya sama persis, mesin sekarang mengurutkan dengan id acak — hasil bisa berbeda tanpa ada yang mengubah aturan. Mesin v2 selalu memakai urutan tetap.">
            {d.kembar_waktu.length === 0 ? <p className="text-[12px] text-dim">Tidak ada.</p> : (
              <ul className="space-y-1 text-[12px]">{d.kembar_waktu.slice(0, 30).map((k, i) => <li key={i}><span className="font-mono text-muted">{new Date(k.created_at).toLocaleString("id-ID")}</span> · {k.jumlah} aturan: {k.keyword.join(", ")}{k.jumlah > k.keyword.length ? ", …" : ""}</li>)}</ul>
            )}
          </Bagian>
          <Bagian testid="audit-basi" judul="Hasil tersimpan yang berbeda dari aturan sekarang" jumlah={d.basi.jumlah}
            keterangan="Aturan diubah setelah upload DAT terakhir; reclassify hanya menyentuh yang Unknown. Baris ini akan berubah sendiri di upload DAT berikutnya (mesin sekarang).">
            <TabelPerubahan rows={d.basi.perubahan} />
          </Bagian>
        </>
      )}
    </div>
  );
}
