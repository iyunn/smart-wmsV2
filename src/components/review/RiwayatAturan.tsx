"use client";

// 13c — riwayat perubahan aturan klasifikasi: siapa, kapan, sebelum → sesudah, jumlah aset terdampak; aturan yang
// terhapus bisa dipulihkan ke posisi prioritasnya semula (dengan pratinjau dampak).

import { useCallback, useEffect, useState } from "react";
import PratinjauDampak from "@/components/review/PratinjauDampak";

interface Snap { keyword: string; rule_type: string; value: string; prioritas: number | null; suku_cadang: boolean }
interface Log {
  id: string; aksi: "buat" | "ubah" | "hapus" | "pindah" | "suku_cadang" | "pulihkan"; rule_id: string | null; keyword: string; rule_type: string;
  sebelum: Snap | null; sesudah: Snap | null; dampak: number; oleh: string; dibuat_at: string; dipulihkan_at: string | null;
}
const LABEL: Record<Log["aksi"], { t: string; cls: string }> = {
  buat: { t: "Tambah", cls: "text-emerald-300" }, ubah: { t: "Ubah", cls: "text-cyan-300" }, hapus: { t: "Hapus", cls: "text-rose-300" },
  pindah: { t: "Urutan", cls: "text-violet-300" }, suku_cadang: { t: "Suku cadang", cls: "text-amber-300" }, pulihkan: { t: "Pulihkan", cls: "text-emerald-300" },
};

function detail(l: Log): string {
  const a = l.sebelum, b = l.sesudah;
  if (l.aksi === "buat" || l.aksi === "pulihkan") return b ? `${b.keyword} → ${b.value}` : "";
  if (l.aksi === "hapus") return a ? `${a.keyword} → ${a.value}${a.suku_cadang ? " (suku cadang)" : ""}` : "";
  if (l.aksi === "pindah") return `prioritas ${a?.prioritas ?? "—"} → ${b?.prioritas ?? "—"}`;
  if (l.aksi === "suku_cadang") return `${a?.suku_cadang ? "Suku cadang" : "Barang"} → ${b?.suku_cadang ? "Suku cadang" : "Barang"}`;
  const beda: string[] = [];
  if (a && b) {
    if (a.keyword !== b.keyword) beda.push(`keyword ${a.keyword} → ${b.keyword}`);
    if (a.rule_type !== b.rule_type) beda.push(`tipe ${a.rule_type} → ${b.rule_type}`);
    if (a.value !== b.value) beda.push(`nilai ${a.value} → ${b.value}`);
  }
  return beda.join(" · ") || "tanpa perubahan isi";
}

export default function RiwayatAturan({ onBerubah }: { onBerubah: () => void }) {
  const [rows, setRows] = useState<Log[] | null>(null);
  const [pulih, setPulih] = useState<Log | null>(null);
  const [pesan, setPesan] = useState("");
  const load = useCallback(async () => {
    const r = await fetch("/api/keyword-rules/riwayat", { cache: "no-store" });
    const j = await r.json().catch(() => ({}));
    setRows(r.ok ? j.riwayat : []);
  }, []);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="border-b border-white/[0.06] px-5 py-3" data-testid="riwayat-aturan">
      <p className="mb-2 text-[11px] text-white/40">Riwayat perubahan aturan (200 terbaru). Aturan yang terhapus bisa dipulihkan ke posisinya semula.</p>
      {pesan && <p className="mb-2 text-[12px] text-emerald-300" data-testid="riwayat-pesan">{pesan}</p>}
      {!rows ? <p className="text-[12px] text-white/30">Memuat…</p> : rows.length === 0 ? <p className="text-[12px] text-white/30">Belum ada perubahan tercatat.</p> : (
        <div className="max-h-80 overflow-y-auto">
          <table className="w-full text-[12px]">
            <thead className="sticky top-0 bg-[#0f1724]"><tr className="text-left text-[10px] uppercase tracking-widest text-white/25">
              <th className="py-1 pr-3">Waktu</th><th className="pr-3">Oleh</th><th className="pr-3">Aksi</th><th className="pr-3">Aturan</th><th className="pr-3">Detail</th><th className="pr-3 text-right">Aset berubah</th><th /></tr></thead>
            <tbody className="divide-y divide-white/[0.04]">
              {rows.map((l) => (
                <tr key={l.id} data-log={`${l.aksi}:${l.keyword}`}>
                  <td className="py-1.5 pr-3 font-mono text-[11px] text-white/40">{new Date(l.dibuat_at).toLocaleString("id-ID", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                  <td className="pr-3 text-white/60">{l.oleh}</td>
                  <td className={`pr-3 font-semibold ${LABEL[l.aksi].cls}`}>{LABEL[l.aksi].t}</td>
                  <td className="pr-3 font-mono text-cyan-400/80">{l.keyword} <span className="font-sans text-[10px] text-white/30">{l.rule_type}</span></td>
                  <td className="pr-3 text-slate-300">{detail(l)}</td>
                  <td className="pr-3 text-right font-mono text-white/70">{l.dampak}</td>
                  <td className="text-right">
                    {l.aksi === "hapus" && (l.dipulihkan_at
                      ? <span className="text-[10px] text-white/30">dipulihkan</span>
                      : <button onClick={() => setPulih(l)} className="rounded-md border border-emerald-400/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-400/10">Pulihkan</button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pulih && (
        <PratinjauDampak aksi={{ aksi: "pulihkan", log_id: pulih.id }} judul={`Pulihkan aturan ${pulih.keyword}?`}
          catatan={<>Dibuat lagi dengan nilai, tipe, tanda suku cadang dan <b>prioritas semula</b> ({pulih.sebelum?.prioritas ?? "—"}).</>}
          labelTerapkan="Pulihkan" onClose={() => setPulih(null)}
          onTerapkan={async () => {
            const r = await fetch("/api/keyword-rules/riwayat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aksi: "pulihkan", log_id: pulih.id }) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) return j.error ?? "Gagal memulihkan.";
            setPesan(`${pulih.keyword} dipulihkan${j.reklasifikasi ? ` — ${j.reklasifikasi} aset diklasifikasi ulang` : ""}.`);
            await load(); onBerubah();
          }} />
      )}
    </div>
  );
}
