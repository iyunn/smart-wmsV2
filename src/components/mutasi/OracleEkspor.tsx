"use client";

// Tahap 12a — tab "Siap mutasi Oracle" di Meja Mutasi: pilih item → periksa isian TEMPLATE_ASSIGNMENT (NEW_TOKO /
// NEW_DEPT / NEW_SUB_DEPT) → "Buat CSV Oracle" → upload file itu di Oracle. Item yang diekspor otomatis tercentang
// Mutasi Oracle; "✓ Dimutasi" tetap divalidasi DAT berikutnya (kode sudah tidak di CGA). Riwayat file di bawahnya.

import { useCallback, useEffect, useMemo, useState } from "react";
import { ORACLE_DEFAULT, cekBaris } from "@/lib/oracleAssignment";
import SubCoceInput from "@/components/mutasi/SubCoceInput";
import { tglPendekWib } from "@/lib/dates";

export interface UsulanOracle {
  jenis: "toko" | "dept" | "?"; toko: string; dept: string; yakin: boolean; catatan: string; tujuan: string;
  sub: string; sub_dat: string;
  sub_sumber: "keterangan" | "statistik" | "sj" | "toko" | "default_umum" | "default" | "pilih";
  sub_info: string; sub_opsi: string[]; sub_wajib: boolean;
  dilepas?: string | null;
}
const LABEL_SUMBER: Record<UsulanOracle["sub_sumber"], string> = {
  keterangan: "dari keterangan SJ", statistik: "dari data jenis barang", sj: "dari SJ yang sama", toko: "dari riwayat toko",
  default_umum: "umumnya default", default: "default", pilih: "perlu dipilih",
};
export interface ItemOracle {
  item_id: string; kode_asset: string; jenis: string; merk: string; no_sj: string; tanggal: string; sj_id: string;
  tujuan_kode: string; tujuan_nama: string; oracle?: UsulanOracle;
}
type Isian = { toko: string; dept: string; sub: string };
type StatusItem = "dimutasi" | "menunggu_dat" | "masih_di_cga" | "dilepas" | "diulang";
interface Ekspor {
  id: string; nama_file: string; jumlah: number; status: "aktif" | "batal"; dibuat_oleh: string; dibuat_at: string;
  batal_oleh: string | null; batal_at: string | null;
  hitung: { dimutasi: number; menunggu_dat: number; masih_di_cga: number };
  items: { item_id: string; kode_asset: string; new_toko: string; new_dept: string; new_sub_dept: string; no_sj: string; status: StatusItem; otomatis?: boolean }[];
}
interface DatOracle { dicek: number; dimutasi: number; dilepas_total: number; ditunda: number; dilepas: { kode_asset: string; no_sj: string }[] }

const STATUS_ITEM: Record<StatusItem, { label: string; cls: string }> = {
  dimutasi: { label: "✓ Dimutasi", cls: "text-success-700" },
  menunggu_dat: { label: "Menunggu DAT", cls: "text-muted" },
  masih_di_cga: { label: "⚠ Masih di CGA", cls: "text-danger-700" },
  dilepas: { label: "Dilepas", cls: "text-dim" },
  diulang: { label: "Kembali ke antrean", cls: "text-dim" },
};

/** 12b: kolom mana yang salah (untuk diwarnai merah). */
function kolomSalah(v: Isian): { toko: boolean; dept: boolean; sub: boolean } {
  const tokoIsi = v.toko !== ORACLE_DEFAULT.toko, deptIsi = v.dept !== ORACLE_DEFAULT.dept;
  const dua = tokoIsi && deptIsi;
  return {
    toko: dua || !/^[A-Z0-9]{4}$/.test(v.toko),
    dept: dua || !/^[A-Z0-9]{1,6}$/.test(v.dept),
    sub: !/^[A-Z0-9]{1,10}$/.test(v.sub),
  };
}

function unduh(nama: string, isi: string) {
  const url = URL.createObjectURL(new Blob([isi], { type: "text/csv" }));
  const a = document.createElement("a"); a.href = url; a.download = nama; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export default function OracleEkspor({ items, subCoce, deskripsiOf, onTandai, onBerubah, setNotice, setError }: {
  items: ItemOracle[];
  subCoce: { kode: string; sumber: string }[];
  deskripsiOf: (kode: string) => string;
  onTandai: (it: ItemOracle) => void;
  onBerubah: () => Promise<void>;
  setNotice: (s: string) => void;
  setError: (s: string) => void;
}) {
  const [isian, setIsian] = useState<Record<string, Isian>>({});
  const [pilih, setPilih] = useState<Set<string>>(new Set());
  const [galat, setGalat] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [riwayat, setRiwayat] = useState<{ ekspor: Ekspor[]; dat_terakhir: string | null; dat_oracle?: DatOracle | null } | null>(null);
  const [buka, setBuka] = useState<string | null>(null);

  // isian awal dari usulan server (item baru saja); pilihan TIDAK diisi otomatis
  useEffect(() => {
    setIsian((prev) => {
      const n: Record<string, Isian> = {};
      for (const it of items) n[it.item_id] = prev[it.item_id] ?? {
        toko: it.oracle?.toko ?? ORACLE_DEFAULT.toko, dept: it.oracle?.dept ?? ORACLE_DEFAULT.dept, sub: it.oracle ? it.oracle.sub : ORACLE_DEFAULT.sub,
      };
      return n;
    });
    setPilih((p) => new Set([...p].filter((id) => items.some((x) => x.item_id === id))));
  }, [items]);

  const muatRiwayat = useCallback(async () => {
    const r = await fetch("/api/mutasi/oracle", { cache: "no-store" });
    if (r.ok) setRiwayat(await r.json());
  }, []);
  useEffect(() => { muatRiwayat(); }, [muatRiwayat]);

  const salahOf = useCallback((it: ItemOracle) => {
    const v = isian[it.item_id]; if (!v) return "…";
    if (!v.sub.trim()) return `Pilih Sub Coce dulu${it.oracle?.sub_opsi.length ? ` (${it.oracle.sub_opsi.join(" / ")})` : ""}.`;
    return cekBaris({ serial_number: it.kode_asset, new_toko: v.toko, new_dept: v.dept, new_sub_dept: v.sub });
  }, [isian]);
  const dipilih = useMemo(() => items.filter((it) => pilih.has(it.item_id)), [items, pilih]);
  const adaSalah = dipilih.some((it) => salahOf(it));

  const ubah = (id: string, k: keyof Isian, v: string) => {
    setIsian((s) => ({ ...s, [id]: { ...s[id], [k]: v.toUpperCase().replace(/\s+/g, "") } }));
    setPilih((p) => { const n = new Set(p); n.delete(id); return n; });   // isian berubah → cek & pilih ulang
  };

  const buat = async () => {
    if (!dipilih.length || adaSalah) return;
    if (!window.confirm(`Buat CSV Oracle untuk ${dipilih.length} item?\n\nItem-item ini langsung ditandai Mutasi Oracle ✓ dan tidak bisa diekspor lagi.\nUpload file-nya SEKALI saja di Oracle — upload ulang = pengajuan mutasi baru.`)) return;
    setBusy(true); setError(""); setGalat({});
    try {
      const res = await fetch("/api/mutasi/oracle", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aksi: "buat", rows: dipilih.map((it) => ({
          item_id: it.item_id, serial_number: it.kode_asset, new_toko: isian[it.item_id].toko, new_dept: isian[it.item_id].dept, new_sub_dept: isian[it.item_id].sub,
        })) }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(j.error ?? "Gagal membuat CSV.");
        if (Array.isArray(j.salah)) setGalat(Object.fromEntries(j.salah.map((x: { item_id: string; error: string }) => [x.item_id, x.error])));
        return;
      }
      unduh(j.nama_file, j.isi);
      setNotice(`${j.nama_file} dibuat (${j.jumlah} item) — upload di Oracle. Item ditandai Mutasi Oracle ✓; "✓ Dimutasi" setelah DAT berikutnya.`);
      setPilih(new Set());
      await Promise.all([onBerubah(), muatRiwayat()]);
    } finally { setBusy(false); }
  };

  const unduhUlang = async (e: Ekspor) => {
    if (!window.confirm(`Unduh lagi ${e.nama_file}?\n\nJANGAN upload lagi file yang sudah pernah diupload — Oracle menganggapnya pengajuan mutasi baru.`)) return;
    const r = await fetch(`/api/mutasi/oracle?unduh=${e.id}`, { cache: "no-store" });
    if (r.ok) unduh(e.nama_file, await r.text()); else setError("Gagal mengunduh file.");
  };

  const kembalikan = async (e: Ekspor) => {
    const n = e.items.filter((x) => x.status === "masih_di_cga").length;
    if (!window.confirm(`Kembalikan ${n} item yang masih di CGA ke antrean?\n\nMenurut DAT terbaru kode-kode ini belum pindah (pengajuan di Oracle mungkin gagal). Centang Mutasi Oracle-nya dilepas supaya bisa diekspor ulang — cek dulu log / Assignment di Oracle.`)) return;
    const res = await fetch("/api/mutasi/oracle", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aksi: "ulang", id: e.id }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal mengembalikan item."); return; }
    setNotice(`${j.jumlah} item dari ${e.nama_file} kembali ke antrean "Siap mutasi Oracle".`);
    await Promise.all([onBerubah(), muatRiwayat()]);
  };

  const batal = async (e: Ekspor) => {
    if (!window.confirm(`Batalkan ${e.nama_file} (${new Date(e.dibuat_at).toLocaleString("id-ID")})?\n\nLakukan HANYA bila file ini BELUM diupload ke Oracle.\nCentang Mutasi Oracle item yang masih di DAT akan dilepas dan item kembali ke antrean.`)) return;
    const res = await fetch("/api/mutasi/oracle", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aksi: "batal", id: e.id }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) { setError(j.error ?? "Gagal membatalkan."); return; }
    setNotice(`${j.nama_file} dibatalkan — ${j.dilepas} item kembali ke antrean${j.sudah_termutasi ? ` (${j.sudah_termutasi} sudah termutasi menurut DAT, tidak diubah)` : ""}.`);
    await Promise.all([onBerubah(), muatRiwayat()]);
  };

  const grup = useMemo(() => {
    const m = new Map<string, { no_sj: string; tanggal: string; tujuan_kode: string; tujuan_nama: string; items: ItemOracle[] }>();
    for (const it of items) {
      if (!m.has(it.sj_id)) m.set(it.sj_id, { no_sj: it.no_sj, tanggal: it.tanggal, tujuan_kode: it.tujuan_kode, tujuan_nama: it.tujuan_nama, items: [] });
      m.get(it.sj_id)!.items.push(it);
    }
    return [...m.entries()];
  }, [items]);

  const inp = "rounded-md border bg-field px-1.5 py-1 font-mono text-[12px] text-body focus:outline-none focus:border-accent";
  return (
    <section className="space-y-3" aria-label="Siap mutasi Oracle">
      <p className="text-[12px] text-dim">
        Centang item → periksa <b className="text-body">Toko Tujuan / Dept Tujuan / Sub Coce</b> → <b className="text-body">Buat CSV Oracle</b> → upload file
        TEMPLATE_ASSIGNMENT itu di Oracle (sekali saja). Item yang diekspor langsung tercentang Mutasi Oracle; &quot;✓ Dimutasi&quot; menunggu DAT berikutnya
        (kode sudah tidak di CGA). Toko tujuan <i>atau</i> dept tujuan diisi salah satu — yang lain default (toko 0000, dept 000000; sub coce default 00000000).
        Sub Coce ditebak otomatis: kata di keterangan SJ → jenis barang yang selalu satu sub-coce → barang lain di SJ yang sama →
        riwayat toko tujuan; yang belum bisa ditebak <b className="text-body">wajib dipilih</b> (tombol pilihan cepat di bawah kode).
      </p>
      {riwayat?.dat_oracle && riwayat.dat_oracle.dicek > 0 && (
        <p className="rounded-xl border border-line bg-surface px-4 py-2 text-[12px] text-body" data-testid="banner-validasi">
          DAT terakhir ({riwayat.dat_terakhir ? tglPendekWib(riwayat.dat_terakhir) : "—"}): <b className="text-success-700">{riwayat.dat_oracle.dimutasi} ✓ Dimutasi</b>
          {riwayat.dat_oracle.dilepas_total > 0 && <> · <b className="text-warning-700">{riwayat.dat_oracle.dilepas_total} masih di CGA — centang Mutasi Oracle dilepas otomatis, kembali ke daftar ini</b></>}
          {riwayat.dat_oracle.ditunda > 0 && <> · {riwayat.dat_oracle.ditunda} dicek di DAT berikutnya</>}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-4 py-3">
        <button onClick={() => setPilih(new Set())} className="rounded-lg border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-heading">Kosongkan pilihan</button>
        <span className="text-[12px] text-dim">{items.length} item · <b className="text-body">{dipilih.length} dipilih</b>{adaSalah && <span className="text-danger-700"> · ada isian yang salah</span>}</span>
        <button onClick={buat} disabled={busy || dipilih.length === 0 || adaSalah} data-testid="buat-csv"
          className="ml-auto rounded-xl bg-linear-to-br from-brand-500 to-brand-700 px-4 py-2 text-[13px] font-semibold text-white shadow-lg disabled:opacity-40">
          {busy ? "Membuat…" : `Buat CSV Oracle (${dipilih.length})`}
        </button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-line px-6 py-10 text-center text-[13px] text-muted">Semua sudah dimutasi Oracle.</p>
      ) : grup.map(([sjId, g]) => (
        <div key={sjId} className="rounded-2xl border border-line bg-surface">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2.5">
            <span className="font-mono text-[13px] font-bold text-brand-700">{g.no_sj}</span>
            <span className="text-[12px] text-muted">{g.tanggal}</span>
            <span className="text-[13px] text-body">Tujuan <b className="font-mono">{g.tujuan_kode}</b> {g.tujuan_nama}</span>
            <span className="ml-auto text-[12px] text-dim">{g.items.length} item</span>
          </div>
          <ul className="divide-y divide-line">
            {g.items.map((it) => {
              const v = isian[it.item_id] ?? { toko: "", dept: "", sub: "" };
              const salah = salahOf(it);
              const merah = kolomSalah(v);
              const o = it.oracle;
              return (
                <li key={it.item_id} data-oracle={it.kode_asset} className="grid grid-cols-[24px_minmax(0,1fr)_auto] items-start gap-3 px-4 py-2.5 transition-colors hover:bg-panel focus-within:bg-panel focus-within:shadow-[inset_3px_0_0_var(--accent)]">
                  <input type="checkbox" className="mt-1.5" aria-label={`Pilih ${it.kode_asset}`} checked={pilih.has(it.item_id)} disabled={!!salah}
                    title={salah ?? "Centang setelah isian dicek"}
                    onChange={(e) => setPilih((p) => { const n = new Set(p); if (e.target.checked) n.add(it.item_id); else n.delete(it.item_id); return n; })} />
                  <div className="min-w-0">
                    <p className="font-mono text-[13px] font-semibold text-heading">{it.kode_asset}
                      <span className="ml-2 font-sans text-[12px] font-normal text-body">{it.jenis}{it.merk ? ` · ${it.merk}` : ""}</span></p>
                    <p className="truncate text-[11px] text-dim" title={deskripsiOf(it.kode_asset)}>{deskripsiOf(it.kode_asset)}</p>
                    {o?.dilepas && <p className="text-[11px] font-semibold text-warning-700" data-testid="dilepas-otomatis">↩ {o.dilepas} — cek di Oracle (Assignment) sebelum ekspor ulang</p>}
                    {o && (o.tujuan !== it.tujuan_kode.toUpperCase()) && <p className="text-[11px] text-muted">Tujuan per item (WT): <b className="font-mono">{o.tujuan}</b></p>}
                    {o && !o.yakin && <p className="text-[11px] font-semibold text-warning-700" data-testid="oracle-cek">⚠ {o.catatan}</p>}
                    {o && (
                      <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]" data-testid="sub-saran">
                        {v.sub && v.sub !== o.sub ? (
                          <span className="text-muted">Sub Coce dipilih: <b className="font-mono text-body">{v.sub}</b>{o.sub ? <span className="text-dim"> (saran: {o.sub} · {LABEL_SUMBER[o.sub_sumber]})</span> : null}</span>
                        ) : o.sub_wajib ? (
                          <span className="font-semibold text-warning-700">Sub Coce perlu dipilih — {o.sub_info.replace(/ — pilih salah satu$/, "")}</span>
                        ) : (
                          <span className="text-muted">
                            Sub Coce: <b className="font-mono">{o.sub}</b> · {LABEL_SUMBER[o.sub_sumber]}
                            {["statistik", "toko", "default_umum"].includes(o.sub_sumber) && o.sub_info ? <span className="text-dim"> ({o.sub_info})</span> : null}
                          </span>
                        )}
                        {o.sub_opsi.length > 1 && o.sub_opsi.map((x) => (
                          <button key={x} type="button" onClick={() => ubah(it.item_id, "sub", x)} data-testid="chip-sub"
                            className={`rounded-md border px-1.5 py-0 font-mono text-[10px] font-semibold ${v.sub === x ? "border-accent bg-brand-50 text-brand-700" : "border-line text-body hover:bg-surface"}`}>{x}</button>
                        ))}
                      </div>
                    )}
                    {o?.sub_dat && <p className="text-[11px] text-dim">Sub-coce di DAT sekarang: <span className="font-mono">{o.sub_dat}</span> (info saja — bisa sudah berubah)</p>}
                    {salah && salah !== "…" && <p className="text-[11px] font-semibold text-danger-700" data-testid="oracle-salah">{salah}</p>}
                    {galat[it.item_id] && <p className="text-[11px] font-semibold text-danger-700">{galat[it.item_id]}</p>}
                  </div>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex flex-col text-[10px] font-semibold text-dim">Toko Tujuan
                      <input value={v.toko} onChange={(e) => ubah(it.item_id, "toko", e.target.value)} maxLength={4} aria-label={`Toko Tujuan ${it.kode_asset}`}
                        aria-invalid={merah.toko || undefined}
                        className={`${inp} w-[72px] ${merah.toko ? "border-danger bg-danger-50 text-danger-700" : v.toko !== ORACLE_DEFAULT.toko ? "border-accent" : "border-line"}`} /></label>
                    <label className="flex flex-col text-[10px] font-semibold text-dim">Dept Tujuan
                      <input value={v.dept} onChange={(e) => ubah(it.item_id, "dept", e.target.value)} maxLength={6} aria-label={`Dept Tujuan ${it.kode_asset}`}
                        aria-invalid={merah.dept || undefined}
                        className={`${inp} w-[84px] ${merah.dept ? "border-danger bg-danger-50 text-danger-700" : v.dept !== ORACLE_DEFAULT.dept ? "border-accent" : "border-line"}`} /></label>
                    <div className="flex flex-col text-[10px] font-semibold text-dim">Sub Coce
                      <SubCoceInput value={v.sub} onChange={(x) => ubah(it.item_id, "sub", x)} pilihan={subCoce} label={`Sub Coce ${it.kode_asset}`}
                        salah={merah.sub} className={`${inp} w-[120px] ${merah.sub ? "border-danger bg-danger-50 text-danger-700" : v.sub !== ORACLE_DEFAULT.sub ? "border-accent" : "border-line"}`} /></div>
                    <button onClick={() => onTandai(it)} title="Sudah dimutasi manual di Oracle (tanpa CSV)"
                      className="rounded-lg bg-success-50 px-2.5 py-1.5 text-[12px] font-semibold text-success-700 hover:brightness-95">Oracle ✓</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      ))}

      <div className="rounded-2xl border border-line bg-surface" data-testid="riwayat-oracle">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2.5">
          <b className="text-[13px] text-heading">File CSV Oracle</b>
          <span className="text-[12px] text-dim">DAT terakhir: {riwayat?.dat_terakhir ? tglPendekWib(riwayat.dat_terakhir) : "—"}</span>
        </div>
        {!riwayat ? <p className="px-4 py-4 text-[12px] text-dim">Memuat…</p> : riwayat.ekspor.length === 0 ? (
          <p className="px-4 py-4 text-[12px] text-dim">Belum ada file yang dibuat.</p>
        ) : (
          <ul className="divide-y divide-line">
            {riwayat.ekspor.map((e) => (
              <li key={e.id} data-ekspor={e.id} className="px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                  <button onClick={() => setBuka(buka === e.id ? null : e.id)} className="font-mono font-semibold text-heading underline decoration-dotted underline-offset-2">{e.nama_file}</button>
                  <span className="text-muted">{tglPendekWib(e.dibuat_at)} · {e.dibuat_oleh} · {e.jumlah} item</span>
                  {e.status === "batal" ? <span className="font-semibold text-dim">Dibatalkan {e.batal_oleh ? `oleh ${e.batal_oleh}` : ""}</span> : (
                    <span data-testid="hitung-ekspor">
                      <b className="text-success-700">{e.hitung.dimutasi} ✓ Dimutasi</b>
                      {e.hitung.menunggu_dat > 0 && <> · <span className="text-muted">{e.hitung.menunggu_dat} menunggu DAT</span></>}
                      {e.hitung.masih_di_cga > 0 && <> · <b className="text-danger-700">{e.hitung.masih_di_cga} masih di CGA setelah DAT terbaru — cek di Oracle</b></>}
                      {e.items.some((x) => x.status === "diulang") && <> · <span className="text-muted">{e.items.filter((x) => x.status === "diulang").length} kembali ke antrean</span></>}
                    </span>
                  )}
                  <span className="ml-auto flex gap-2">
                    {e.status === "aktif" && e.hitung.masih_di_cga > 0 && (
                      <button onClick={() => kembalikan(e)} className="rounded-md border border-warning/40 px-2 py-0.5 text-[11px] font-semibold text-warning-700 hover:bg-warning-50"
                        title="Kode yang menurut DAT terbaru masih di CGA dikembalikan ke antrean supaya bisa diekspor ulang">Kembalikan yang masih di CGA</button>
                    )}
                    <button onClick={() => unduhUlang(e)} className="rounded-md border border-line px-2 py-0.5 text-[11px] font-semibold text-body hover:bg-panel">Unduh lagi</button>
                    {e.status === "aktif" && e.hitung.menunggu_dat + e.hitung.masih_di_cga > 0 && (
                      <button onClick={() => batal(e)} className="rounded-md border border-danger/40 px-2 py-0.5 text-[11px] font-semibold text-danger-700 hover:bg-danger-50"
                        title="Hanya untuk file yang BELUM diupload ke Oracle">Batalkan (belum diupload)</button>
                    )}
                  </span>
                </div>
                {buka === e.id && (
                  <table className="mt-2 w-full text-[11px]">
                    <thead><tr className="text-left text-dim"><th className="py-1 pr-3">SERIAL_NUMBER</th><th className="pr-3">Toko</th><th className="pr-3">Dept</th><th className="pr-3">Sub Coce</th><th className="pr-3">SJ</th><th>Status</th></tr></thead>
                    <tbody className="font-mono">
                      {e.items.map((x) => (
                        <tr key={x.item_id} data-status={x.status}>
                          <td className="py-0.5 pr-3 text-heading">{x.kode_asset}</td><td className="pr-3">{x.new_toko}</td><td className="pr-3">{x.new_dept}</td><td className="pr-3">{x.new_sub_dept}</td>
                          <td className="pr-3 text-muted">{x.no_sj}</td><td className={`font-sans font-semibold ${STATUS_ITEM[x.status].cls}`}>{STATUS_ITEM[x.status].label}{x.otomatis ? " (otomatis, DAT)" : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
