"use client";

// 13b — pratinjau dampak perubahan aturan klasifikasi SEBELUM disimpan: aset yang jenis/merk-nya berubah + aturan yang
// kalah oleh aturan lain. Dipakai Keyword Rules (tambah/ubah/hapus/pindah/suku cadang) & Audit (tandai suku cadang).

import { useEffect, useState } from "react";

export type AksiAturan =
  | { aksi: "buat"; keyword: string; rule_type: string; value: string }
  | { aksi: "ubah"; id: string; keyword: string; rule_type: string; value: string }
  | { aksi: "hapus"; id: string }
  | { aksi: "pindah"; id: string; arah: "naik" | "turun" }
  | { aksi: "suku_cadang"; ids: string[]; nilai: boolean }
  | { aksi: "pulihkan"; log_id: string };

export interface HasilPratinjau {
  jumlah_aset: number;
  perubahan: { kolom: string; dari: string; ke: string; jumlah: number; contoh: { kode_asset: string; deskripsi: string }[] }[];
  kalah: { cocok: number; kalah: number; oleh: { keyword: string; value: string; suku_cadang: boolean; jumlah: number }[] } | null;
}

export async function ambilPratinjau(aksi: AksiAturan): Promise<HasilPratinjau> {
  const r = await fetch("/api/keyword-rules/pratinjau", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(aksi) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "Gagal menghitung dampak.");
  return j as HasilPratinjau;
}

export default function PratinjauDampak({ aksi, judul, catatan, labelTerapkan, onTerapkan, onClose, awal }: {
  aksi: AksiAturan;
  judul: string;
  catatan?: React.ReactNode;
  labelTerapkan: string;
  onTerapkan: () => Promise<string | void>;   // kembalikan pesan galat bila gagal
  onClose: () => void;
  awal?: HasilPratinjau | null;
}) {
  const [hasil, setHasil] = useState<HasilPratinjau | null>(awal ?? null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [buka, setBuka] = useState<number | null>(null);
  useEffect(() => {
    if (awal) return;
    ambilPratinjau(aksi).then(setHasil).catch((e) => setErr(e instanceof Error ? e.message : String(e)));
  }, [aksi, awal]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
    document.addEventListener("keydown", h); return () => document.removeEventListener("keydown", h);
  }, [onClose, busy]);

  const terapkan = async () => {
    setBusy(true); setErr("");
    const e = await onTerapkan().catch((x) => (x instanceof Error ? x.message : String(x)));
    setBusy(false);
    if (e) setErr(e); else onClose();
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <div role="dialog" aria-label="Pratinjau dampak" className="flex max-h-[88vh] w-full max-w-2xl flex-col rounded-2xl border border-line bg-surface p-6 shadow-2xl">
        <h3 className="text-[16px] font-bold text-heading">{judul}</h3>
        {catatan && <div className="mt-1 text-[12px] text-muted">{catatan}</div>}
        <div className="mt-3 min-h-0 flex-1 overflow-y-auto" data-testid="pratinjau-isi">
          {!hasil && !err && <p className="py-6 text-center text-[13px] text-dim">Menghitung dampak ke semua aset…</p>}
          {hasil && (
            <>
              {hasil.jumlah_aset === 0 ? (
                <p className="rounded-lg border border-line bg-panel px-3 py-2 text-[13px] text-body" data-testid="pratinjau-nol">Tidak ada aset yang berubah jenis/merk.</p>
              ) : (
                <>
                  <p className="text-[13px] font-semibold text-warning-700" data-testid="pratinjau-jumlah">{hasil.jumlah_aset.toLocaleString("id-ID")} aset akan berubah:</p>
                  <table className="mt-2 w-full text-[12px]">
                    <thead><tr className="text-left text-[11px] uppercase tracking-wide text-dim"><th className="py-1 pr-3">Kolom</th><th className="pr-3">Dari</th><th className="pr-3">Menjadi</th><th className="pr-3 text-right">Aset</th><th /></tr></thead>
                    <tbody className="divide-y divide-line">
                      {hasil.perubahan.map((p, i) => (
                        <tr key={i} className="align-top" data-perubahan={`${p.kolom}:${p.dari}>${p.ke}`}>
                          <td className="py-1.5 pr-3 text-muted">{p.kolom}</td>
                          <td className="pr-3 font-semibold text-danger-700">{p.dari}</td>
                          <td className={`pr-3 font-semibold ${p.ke === "Unknown" ? "text-danger-700" : "text-success-700"}`}>{p.ke}</td>
                          <td className="pr-3 text-right font-mono">{p.jumlah}</td>
                          <td><button onClick={() => setBuka(buka === i ? null : i)} className="text-[11px] font-semibold text-brand-700 underline">contoh</button>
                            {buka === i && <ul className="mt-1 text-[11px] text-body">{p.contoh.map((c) => <li key={c.kode_asset}><span className="font-mono text-muted">{c.kode_asset}</span> {c.deskripsi}</li>)}</ul>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </>
              )}
              {hasil.kalah && hasil.kalah.kalah > 0 && (
                <div className="mt-3 rounded-lg border border-warning/40 bg-warning-50 px-3 py-2 text-[12px] text-warning-700" data-testid="pratinjau-kalah">
                  ⚠ Aturan ini cocok dengan {hasil.kalah.cocok} aset tetapi <b>kalah di {hasil.kalah.kalah}</b> oleh aturan lain yang dicek lebih dulu:
                  <ul className="mt-1 list-disc pl-5">{hasil.kalah.oleh.map((o) => <li key={o.keyword}><span className="font-mono">{o.keyword}</span> → {o.value}{o.suku_cadang ? " (suku cadang)" : ""} · {o.jumlah} aset</li>)}</ul>
                  <p className="mt-1">Kalau aturan ini yang seharusnya menang: setelah disimpan, naikkan prioritasnya (▲) atau tandai <b>suku cadang</b>.</p>
                </div>
              )}
              {hasil.kalah && hasil.kalah.cocok === 0 && (
                <p className="mt-3 text-[12px] text-dim">Belum ada aset DAT yang deskripsinya memuat keyword ini.</p>
              )}
            </>
          )}
          {err && <p role="alert" className="mt-2 text-[12px] text-danger-700">{err}</p>}
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button onClick={onClose} disabled={busy} className="rounded-xl border border-line px-4 py-2 text-[13px] font-semibold text-muted hover:text-heading disabled:opacity-40">Batal</button>
          <button onClick={terapkan} disabled={busy || !hasil} data-testid="pratinjau-terapkan"
            className="rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-40">
            {busy ? "Menyimpan…" : labelTerapkan}
          </button>
        </div>
      </div>
    </div>
  );
}
