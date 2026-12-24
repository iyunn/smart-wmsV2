"use client";

// Bagian "AT Lebih" di halaman Data Fisik (tahap 10s, Catatan User 22 Des): barang yang ditemukan saat SO tetapi tidak ada
// di DAT. Ikut Ringkasan Data Fisik bertag AT Lebih sampai ditindaklanjuti: Akui dengan kode aset CGA (Data Fisik kode
// itu diisi sesuai kondisi) atau Hapus (bisa dikembalikan).

import { useCallback, useEffect, useMemo, useState } from "react";
import { tglPendekWib } from "@/lib/dates";
import { AT_LEBIH_STATUS, AT_LEBIH_STATUS_LABEL, type AtLebihFisikRow, type AtLebihStatus } from "@/lib/atLebih";
import { GUDANG_WARNA_KELAS } from "@/lib/stockOpname";

const KONDISI: Record<AtLebihFisikRow["kondisi"], string> = {
  baik: "bg-success-50 text-success-700", rusak: "bg-orange-50 text-orange-700", service: "bg-warning-50 text-warning-700",
};

export default function AtLebihFisik({ onBerubah }: { onBerubah: (pesan: string) => void }) {
  const [tab, setTab] = useState<AtLebihStatus>("aktif");
  const [rows, setRows] = useState<AtLebihFisikRow[] | null>(null);
  const [jumlah, setJumlah] = useState<Record<AtLebihStatus, number>>({ aktif: 0, diakui: 0, dihapus: 0 });
  const [error, setError] = useState("");
  const [akuiId, setAkuiId] = useState<string | null>(null);
  const [kode, setKode] = useState("");
  const [busy, setBusy] = useState(false);
  const [cari, setCari] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/fisik/at-lebih?status=semua", { cache: "no-store" });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal memuat AT Lebih."); return; }
    const all = j.rows as AtLebihFisikRow[];
    setRows(all);
    setJumlah(Object.fromEntries(AT_LEBIH_STATUS.map((s) => [s, all.filter((r) => r.status === s).length])) as Record<AtLebihStatus, number>);
  }, []);
  useEffect(() => { load(); }, [load]);

  const tampil = useMemo(() => {
    const q = cari.trim().toLowerCase();
    return (rows ?? []).filter((r) => r.status === tab
      && (!q || [r.jenis, r.merk, r.serial_number, r.kode_label, r.lokasi, r.keterangan, r.so_nomor, r.kode_asset ?? ""].some((v) => v.toLowerCase().includes(q))));
  }, [rows, tab, cari]);

  const kirim = async (body: Record<string, unknown>) => {
    setBusy(true); setError("");
    try {
      const res = await fetch("/api/fisik/at-lebih", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = await res.json().catch(() => ({}));
      if (res.ok) return j;
      if (j.butuh_konfirmasi && window.confirm(j.error)) return kirim({ ...body, konfirmasi: true });
      if (!j.butuh_konfirmasi) setError(j.error ?? "Gagal menyimpan.");
      return null;
    } finally { setBusy(false); }
  };

  const akui = async (r: AtLebihFisikRow) => {
    const k = kode.trim().toUpperCase();
    if (!k) return;
    const j = await kirim({ id: r.id, aksi: "akui", kode_asset: k });
    if (!j) return;
    setAkuiId(null); setKode("");
    await load();
    onBerubah(`AT Lebih ${r.jenis}${r.merk ? " " + r.merk : ""} diakui sebagai ${j.kode_asset}${j.deskripsi ? ` (${j.deskripsi})` : ""} — Data Fisik kode itu kini ${r.kondisi}.`);
  };
  const hapus = async (r: AtLebihFisikRow) => {
    const alasan = window.prompt(`Hapus AT Lebih ${r.jenis}${r.merk ? " " + r.merk : ""}${r.serial_number ? " SN " + r.serial_number : ""}?\nAlasan (boleh kosong):`, "");
    if (alasan === null) return;
    if (await kirim({ id: r.id, aksi: "hapus", alasan })) { await load(); onBerubah("AT Lebih dihapus (bisa dikembalikan dari tab Dihapus)."); }
  };
  const pulihkan = async (r: AtLebihFisikRow) => {
    if (await kirim({ id: r.id, aksi: "pulihkan" })) { await load(); onBerubah("AT Lebih dikembalikan ke daftar belum ditindaklanjuti."); }
  };

  return (
    <section id="at-lebih" className="scroll-mt-4 rounded-2xl border border-line bg-surface" aria-label="AT Lebih" data-testid="fisik-at-lebih">
      <div className="flex flex-wrap items-center gap-3 border-b border-line px-5 py-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-heading">
            <span className="mr-2 rounded bg-plum-500 px-1.5 py-0.5 align-middle text-[10px] font-bold uppercase tracking-wide text-white">AT Lebih</span>
            Barang ada di gudang, tidak ada di DAT
          </h2>
          <p className="mt-0.5 text-[12px] text-muted">Dari hasil Stock Opname yang sudah selesai. <b className="text-body">Akui</b> bila barang ternyata aset ber-kode di DAT CGA (Data Fisik kode itu diisi sesuai kondisinya), atau <b className="text-body">Hapus</b> bila salah catat / barang sudah tidak ada.</p>
        </div>
        <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari jenis, merk, SN, SO…" aria-label="Cari AT Lebih"
          className="ml-auto w-56 rounded-lg border border-line bg-field px-3 py-1.5 text-[12px] text-body" />
      </div>
      <div className="flex flex-wrap gap-2 px-5 pt-3" role="tablist" aria-label="Status AT Lebih">
        {AT_LEBIH_STATUS.map((s) => (
          <button key={s} role="tab" aria-selected={tab === s} onClick={() => setTab(s)}
            className={`rounded-lg border px-3 py-1 text-[12px] font-semibold ${tab === s ? "border-brand-500/50 bg-brand-50 text-brand-700" : "border-line text-muted hover:text-body"}`}>
            {AT_LEBIH_STATUS_LABEL[s]} <span className="tabular-nums">{jumlah[s]}</span>
          </button>
        ))}
      </div>
      {error && <p role="alert" className="mx-5 mt-3 rounded-lg border border-danger/30 bg-danger-50 px-3 py-2 text-[12px] text-danger-700">{error}</p>}
      {!rows ? <p className="px-5 py-6 text-center text-[13px] text-dim">Memuat…</p> : tampil.length === 0 ? (
        <p className="px-5 py-6 text-center text-[13px] text-dim">{tab === "aktif" ? "Tidak ada AT Lebih yang perlu ditindaklanjuti." : "Belum ada."}</p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="border-y border-line text-left text-[11px] font-semibold uppercase tracking-widest text-dim">
                <th className="px-5 py-2">Barang</th><th className="px-3 py-2">Kondisi</th><th className="px-3 py-2">Gudang · Lokasi</th>
                <th className="px-3 py-2">Asal SO</th><th className="px-3 py-2">Keterangan</th>
                <th className="px-5 py-2 text-right">{tab === "aktif" ? "Tindak lanjut" : tab === "diakui" ? "Kode aset" : "Alasan"}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {tampil.map((r) => (
                <tr key={r.id} data-at={r.id} className="align-top">
                  <td className="px-5 py-2">
                    <b className="text-heading">{r.jenis}</b> <span className="text-body">{r.merk}</span>
                    {(r.serial_number || r.kode_label) && <span className="block font-mono text-[11px] text-muted">{r.serial_number && `SN ${r.serial_number}`}{r.serial_number && r.kode_label && " · "}{r.kode_label && `label ${r.kode_label}`}</span>}
                  </td>
                  <td className="px-3 py-2"><span className={`rounded px-1.5 py-0.5 text-[11px] font-semibold capitalize ${KONDISI[r.kondisi]}`}>{r.kondisi}</span></td>
                  <td className="px-3 py-2">
                    {r.gudang && <b className={`mr-1 ${GUDANG_WARNA_KELAS[r.gudang] ?? ""}`}>{r.gudang}</b>}<span className="text-muted">{r.lokasi || "—"}</span>
                  </td>
                  <td className="px-3 py-2 font-mono text-[11px] text-body">{r.so_nomor}<span className="block text-muted">{r.so_tanggal ?? ""}</span></td>
                  <td className="px-3 py-2 text-muted">{r.keterangan || "—"}</td>
                  <td className="px-5 py-2 text-right">
                    {r.status === "aktif" && (akuiId === r.id ? (
                      <form className="inline-flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); akui(r); }}>
                        <input autoFocus value={kode} onChange={(e) => setKode(e.target.value)} placeholder="Kode aset, mis. C06.041380" aria-label={`Kode aset untuk AT Lebih ${r.jenis}`}
                          className="w-44 rounded-md border border-line bg-field px-2 py-1 font-mono text-[12px] text-body" />
                        <button type="submit" disabled={busy || !kode.trim()} className="rounded-md bg-brand-500 px-2.5 py-1 text-[12px] font-semibold text-white disabled:opacity-40">Akui</button>
                        <button type="button" onClick={() => { setAkuiId(null); setKode(""); }} className="px-1.5 text-[12px] text-muted">Batal</button>
                      </form>
                    ) : (
                      <span className="inline-flex gap-1.5">
                        <button onClick={() => { setAkuiId(r.id); setKode(r.kode_label); }} disabled={busy}
                          className="rounded-md border border-brand-500/40 px-2.5 py-1 text-[12px] font-semibold text-brand-700 hover:bg-brand-50">Akui dengan kode</button>
                        <button onClick={() => hapus(r)} disabled={busy}
                          className="rounded-md border border-danger/40 px-2.5 py-1 text-[12px] font-semibold text-danger-700 hover:bg-danger-50">Hapus</button>
                      </span>
                    ))}
                    {r.status === "diakui" && <span className="font-mono font-semibold text-heading">{r.kode_asset}<span className="block font-sans text-[11px] font-normal text-muted">{r.ditindak_by} · {tglPendekWib(r.ditindak_at)}</span></span>}
                    {r.status === "dihapus" && (
                      <span className="inline-flex items-center gap-2">
                        <span className="text-muted">{r.alasan || "—"}<span className="block text-[11px]">{r.ditindak_by} · {tglPendekWib(r.ditindak_at)}</span></span>
                        <button onClick={() => pulihkan(r)} disabled={busy} className="rounded-md border border-line px-2 py-1 text-[12px] font-semibold text-body">Kembalikan</button>
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="px-5 py-3 text-[11px] text-dim">{tampil.length} baris · 1 baris = 1 unit</p>
    </section>
  );
}
