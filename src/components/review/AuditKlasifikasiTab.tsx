"use client";

// Tahap 13a/13b — Audit Classification: celah aturan keyword, usulan aturan suku cadang (bisa langsung ditandai, dengan
// pratinjau dampak), aturan yang tidak pernah berlaku. Selain tombol "Tandai suku cadang", tab ini hanya membaca.

import { useCallback, useEffect, useState } from "react";
import type { HasilAudit, Perubahan } from "@/lib/auditKlasifikasi";
import PratinjauDampak from "@/components/review/PratinjauDampak";

type Data = HasilAudit & { dibuat_at: string; alarm_dat: { finished_at: string; jumlah: number; perubahan: Perubahan[] } | null };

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

// 13b — usulan aturan suku cadang: aturan yang SEKARANG menang di deskripsi yang juga memuat nama barang lain.
// Menandainya tidak mengubah hasil di sana, tetapi mengamankannya bila urutan bergeser.
function UsulanSukuCadang({ d, onBerubah }: { d: Data; onBerubah: () => void }) {
  const [pilih, setPilih] = useState<Set<string>>(new Set());
  const [konfirmasi, setKonfirmasi] = useState(false);
  const [pesan, setPesan] = useState("");
  const u = d.usulan_suku_cadang;
  return (
    <Bagian testid="audit-usulan" judul="Usulan aturan suku cadang" jumlah={u.length}
      keterangan={`Aturan jenis yang sekarang menang atas nama barang lain di deskripsi yang sama (mis. KOMPRESSOR atas COOLER 2 PINTU). Centang yang memang suku cadang lalu tandai — aturan suku cadang selalu menang walau dihapus & dibuat ulang. Sudah bertanda: ${d.jumlah_suku_cadang}.`}>
      {pesan && <p className="mb-2 text-[12px] text-success-700" data-testid="usulan-pesan">{pesan}</p>}
      {u.length === 0 ? <p className="text-[12px] text-dim">Tidak ada.</p> : (
        <>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <button onClick={() => setPilih(new Set(u.map((x) => x.id)))} className="rounded-lg border border-line px-2.5 py-1 text-[11px] font-semibold text-muted hover:text-heading">Pilih semua</button>
            <button onClick={() => setPilih(new Set())} className="rounded-lg border border-line px-2.5 py-1 text-[11px] font-semibold text-muted hover:text-heading">Kosongkan</button>
            <button disabled={pilih.size === 0} onClick={() => setKonfirmasi(true)} data-testid="tandai-suku-cadang"
              className="ml-auto rounded-lg bg-linear-to-br from-brand-500 to-brand-700 px-3 py-1.5 text-[12px] font-semibold text-white disabled:opacity-40">Tandai suku cadang ({pilih.size})</button>
          </div>
          <table className="w-full text-[12px]"><thead><tr className="text-left text-[11px] uppercase tracking-wide text-dim"><th className="w-6" /><th className="py-1 pr-3">Aturan</th><th className="pr-3">Menang atas</th><th className="pr-3 text-right">Aset</th><th>Contoh</th></tr></thead>
            <tbody className="divide-y divide-line">{u.map((x) => (
              <tr key={x.id} className="align-top" data-usulan={x.keyword}>
                <td className="py-1.5"><input type="checkbox" aria-label={`Pilih ${x.keyword}`} checked={pilih.has(x.id)}
                  onChange={(e) => setPilih((p) => { const n = new Set(p); if (e.target.checked) n.add(x.id); else n.delete(x.id); return n; })} /></td>
                <td className="py-1.5 pr-3"><span className="font-mono font-semibold text-heading">{x.keyword}</span> → {x.value}</td>
                <td className="pr-3 text-muted">{x.atas.join(", ")}</td>
                <td className="pr-3 text-right font-mono">{x.menang}</td>
                <td className="text-[11px] text-dim">{x.contoh[0]}</td>
              </tr>))}</tbody></table>
        </>
      )}
      {konfirmasi && (
        <PratinjauDampak aksi={{ aksi: "suku_cadang", ids: [...pilih], nilai: true }} judul={`Tandai ${pilih.size} aturan sebagai suku cadang?`}
          catatan="Biasanya tidak ada aset yang berubah (aturan-aturan ini sudah menang di tumpang tindihnya) — gunanya mengunci urutan."
          labelTerapkan="Tandai" onClose={() => setKonfirmasi(false)}
          onTerapkan={async () => {
            const r = await fetch("/api/keyword-rules/urutan", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ aksi: "suku_cadang", ids: [...pilih], nilai: true }) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) return j.error ?? "Gagal menandai.";
            setPesan(`${j.diubah} aturan ditandai suku cadang${j.reklasifikasi ? ` · ${j.reklasifikasi} aset diklasifikasi ulang` : " · tidak ada aset yang berubah"}.`);
            setPilih(new Set()); onBerubah();
          }} />
      )}
    </Bagian>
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
          <b className="text-heading">Cek kesehatan aturan.</b> Memeriksa {d ? `${d.total_rules.toLocaleString("id-ID")} aturan & ${d.total_aset.toLocaleString("id-ID")} aset DAT` : "aturan & aset DAT"}
          {d && <span className="text-dim"> · dihitung {new Date(d.dibuat_at).toLocaleString("id-ID")}</span>}
        </p>
        <button onClick={load} disabled={muat} className="ml-auto rounded-lg border border-line px-3 py-1.5 text-[12px] font-semibold text-muted hover:text-heading disabled:opacity-50">{muat ? "Menghitung…" : "Hitung ulang"}</button>
      </div>
      {err && <p role="alert" className="rounded-xl border border-danger/40 bg-danger-50 px-4 py-2 text-[12px] text-danger-700">{err}</p>}
      {!d && !err && <p className="py-10 text-center text-[13px] text-dim">Menghitung…</p>}
      {d && (
        <>
          {d.alarm_dat && (
            <Bagian testid="audit-alarm" judul={`Upload DAT terakhir (${new Date(d.alarm_dat.finished_at).toLocaleString("id-ID")}): aset berubah karena aturan`} jumlah={d.alarm_dat.jumlah}
              keterangan="Deskripsi aset sama dengan DAT sebelumnya tetapi jenis/merk-nya berubah — penyebabnya aturan klasifikasi. Normalnya 0 (perubahan aturan langsung mengklasifikasi ulang); bila tidak 0, cek Riwayat di Keyword Rules.">
              <TabelPerubahan rows={d.alarm_dat.perubahan} />
            </Bagian>
          )}
          <UsulanSukuCadang d={d} onBerubah={load} />
          <Bagian testid="audit-mati" judul="Aturan yang tidak pernah berlaku" jumlah={d.aturan_mati.length}
            keterangan="Keyword-nya ada di deskripsi aset, tetapi aturan ini selalu kalah oleh aturan lain bernilai beda — jadi tidak pernah dipakai. Naikkan prioritasnya / tandai suku cadang bila seharusnya menang, atau hapus bila tidak perlu.">
            {d.aturan_mati.length === 0 ? <p className="text-[12px] text-dim">Tidak ada.</p> : (
              <table className="w-full text-[12px]"><thead><tr className="text-left text-[11px] uppercase tracking-wide text-dim"><th className="py-1 pr-3">Aturan</th><th className="pr-3">Tipe</th><th className="pr-3 text-right">Cocok</th><th>Selalu kalah oleh</th></tr></thead>
                <tbody className="divide-y divide-line">{d.aturan_mati.map((m) => (
                  <tr key={m.id} data-mati={m.keyword}><td className="py-1 pr-3"><span className="font-mono">{m.keyword}</span> → {m.value}</td><td className="pr-3 text-muted">{m.rule_type}</td>
                    <td className="pr-3 text-right font-mono">{m.cocok}</td><td className="font-mono text-muted">{m.oleh.join(", ")}</td></tr>))}</tbody></table>
            )}
          </Bagian>
          <Bagian testid="audit-tertutup" judul="Aturan yang keyword-nya tercakup aturan lain yang dicek lebih dulu" jumlah={d.tertutup.filter((t) => t.aset > 0).length}
            keterangan="Contoh: PC dicek sebelum MESIN KOPI PC → mesin kopi tercatat sebagai PC. Tidak selalu salah (suku cadang memang harus menang) — periksa dan atur dengan ▲▼ / suku cadang di Keyword Rules.">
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
          <Bagian testid="audit-kembar" judul="Aturan dengan waktu dibuat kembar" jumlah={d.kembar_waktu.reduce((a, k) => a + k.jumlah, 0)}
            keterangan="Sejak 13b urutan ditentukan kolom prioritas, jadi ini hanya informasi (dulu urutannya bergantung pada id).">
            {d.kembar_waktu.length === 0 ? <p className="text-[12px] text-dim">Tidak ada.</p> : (
              <ul className="space-y-1 text-[12px]">{d.kembar_waktu.slice(0, 30).map((k, i) => <li key={i}><span className="font-mono text-muted">{new Date(k.created_at).toLocaleString("id-ID")}</span> · {k.jumlah} aturan: {k.keyword.join(", ")}{k.jumlah > k.keyword.length ? ", …" : ""}</li>)}</ul>
            )}
          </Bagian>
          <Bagian testid="audit-basi" judul="Hasil tersimpan yang berbeda dari aturan sekarang" jumlah={d.basi.jumlah}
            keterangan="Sejak 13b setiap perubahan aturan langsung mengklasifikasi ulang semua aset, jadi normalnya 0. Bila ada, tombol Reclassify / upload DAT berikutnya akan menyamakannya.">
            <TabelPerubahan rows={d.basi.perubahan} />
          </Bagian>
        </>
      )}
    </div>
  );
}
