"use client";

// Ringkasan Data Fisik — Dashboard (ringkas) & halaman Data Fisik (lengkap). Catatan User 18 Des: summary yang berguna
// untuk manager & supervisor: cakupan pengecekan, yang perlu dicek, nilai aset hilang, rusak/service, pinjaman terlama,
// mutasi yang belum diproses Oracle, komposisi per gudang + SO terakhir, SO yang sedang berjalan.
// Warna grafik: 5 kelompok + abu-abu "belum dicek", sudah divalidasi (skill dataviz) untuk tema terang & gelap.

import { useEffect, useState } from "react";
import Link from "next/link";
import { tglPendekWib } from "@/lib/dates";
import { FISIK_LABEL } from "@/lib/fisik";
import { type FisikSummary as Data, KELOMPOK, SEGAR_HARI, perKelompok, perluDicek, persen } from "@/lib/fisikSummary";
import { GUDANG_WARNA_KELAS } from "@/lib/stockOpname";

const rupiah = (n: number) => {
  if (n >= 1e9) return `Rp ${(n / 1e9).toLocaleString("id-ID", { maximumFractionDigits: 1 })} M`;
  if (n >= 1e6) return `Rp ${(n / 1e6).toLocaleString("id-ID", { maximumFractionDigits: 1 })} jt`;
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
};
const tglId = (iso: string) => new Date(iso + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });

export default function FisikSummary({ mode = "lengkap" }: { mode?: "dashboard" | "lengkap" }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    fetch("/api/fisik?ringkasan=1", { cache: "no-store" })
      .then(async (r) => { const j = await r.json().catch(() => ({})); if (r.ok) setData(j); else setError(j.error ?? "Gagal memuat ringkasan."); })
      .catch(() => setError("Gagal memuat ringkasan."));
  }, []);

  const lengkap = mode === "lengkap";
  return (
    <section className="fs-chart rounded-2xl border border-line bg-surface p-4" aria-label="Ringkasan Data Fisik" data-testid="fisik-summary">
      <style>{`
        .fs-chart { --fs-baik:#2E7D55; --fs-mutasi:#2F6FE8; --fs-rs:#E39B2D; --fs-dipinjam:#7650BD; --fs-hilang:#D4483B; --fs-belum:var(--line-strong); }
        .dark .fs-chart { --fs-baik:#4FA67A; --fs-mutasi:#3F6FD8; --fs-rs:#C4862A; --fs-dipinjam:#7652BE; --fs-hilang:#D45A4D; }
      `}</style>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-[15px] font-bold text-heading">Ringkasan Data Fisik</h2>
          <p className="text-[12px] text-muted">Kondisi fisik seluruh aset DAT{data ? ` · ${data.total.toLocaleString("id-ID")} aset` : ""}
            {data && data.at_lebih.total > 0 && <> + <b className="text-plum-700" data-testid="fs-at-lebih-total">{data.at_lebih.total.toLocaleString("id-ID")} AT Lebih</b></>}</p>
        </div>
        {!lengkap && <Link href="/fisik" className="text-[12px] font-semibold text-brand-700 hover:underline">Buka Data Fisik →</Link>}
      </div>

      {!data ? (
        <p className="py-8 text-center text-[13px] text-dim">{error || "Memuat…"}</p>
      ) : (
        <>
          <Tiles d={data} />
          <PerGudang d={data} />
          {data.so_berjalan.length > 0 && (
            <div className="mt-4 space-y-1.5" data-testid="fs-so-berjalan">
              <p className="text-[11px] font-semibold uppercase tracking-widest text-dim">Stock opname berjalan</p>
              {data.so_berjalan.map((s) => (
                <Link key={s.id} href={`/so/input?id=${s.id}`} className="flex items-center gap-3 rounded-lg border border-line px-3 py-1.5 text-[12px] hover:border-brand-500/40">
                  <span className="font-mono font-semibold text-heading">{s.nomor}</span>
                  <span className="text-muted">{s.gudang === "SEMUA" ? "Semua gudang" : s.gudang}{s.jenis.length ? ` · ${s.jenis.join(", ")}` : ""}</span>
                  <span className="ml-auto h-1.5 w-32 overflow-hidden rounded-full bg-panel" aria-hidden="true">
                    <span className="block h-full rounded-full bg-brand-500" style={{ width: `${persen(s.terisi, s.total)}%` }} />
                  </span>
                  <span className="w-28 text-right tabular-nums text-body">{s.terisi}/{s.total} terisi ({persen(s.terisi, s.total)}%)</span>
                </Link>
              ))}
            </div>
          )}
          {lengkap && <Daftar d={data} />}
          {data.masuk_menunggu_dat > 0 && (
            <p className="mt-3 rounded-lg border border-line px-3 py-2 text-[12px] text-body" data-testid="fs-menunggu-dat">
              <b>{data.masuk_menunggu_dat}</b> barang masuk (SJ Penerimaan) belum tercatat di DAT
              {data.masuk_rusak_menunggu_dat > 0 && <> — <b className="text-warning-700">{data.masuk_rusak_menunggu_dat} diterima Rusak / Service</b></>}.
              {" "}Status fisiknya sudah tersimpan dan otomatis tampil di Monitoring & Data Fisik setelah upload DAT berikutnya.
            </p>
          )}
          {data.at_lebih.total > 0 && (
            <p className="mt-3 rounded-lg border border-plum-700/30 bg-plum-50 px-3 py-2 text-[12px] text-body" data-testid="fs-at-lebih">
              <span className="mr-1.5 rounded bg-plum-500 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">AT Lebih</span>
              <b>{data.at_lebih.total}</b> unit ada di gudang tetapi tidak ada di DAT
              {" "}(Baik {data.at_lebih.per_kondisi.baik} · Rusak {data.at_lebih.per_kondisi.rusak} · Service {data.at_lebih.per_kondisi.service}
              {Object.keys(data.at_lebih.per_gudang).length > 0 && <> · {Object.entries(data.at_lebih.per_gudang).sort().map(([g, n]) => `${g} ${n}`).join(" · ")}</>}).
              {" "}{lengkap ? <a href="#at-lebih" className="font-semibold text-plum-700 hover:underline">Akui dengan kode aset atau hapus ↓</a>
                : <Link href="/fisik#at-lebih" className="font-semibold text-plum-700 hover:underline">Tindak lanjuti di Data Fisik →</Link>}
            </p>
          )}
          {lengkap && data.di_luar_dat - data.masuk_menunggu_dat > 0 && (
            <p className="mt-2 text-[12px] text-dim">{data.di_luar_dat - data.masuk_menunggu_dat} data fisik milik kode yang sudah tidak ada di DAT (sudah dimutasi keluar) tidak dihitung.</p>
          )}
        </>
      )}
    </section>
  );
}

function Tile({ judul, nilai, ket, nada, testid, children }: { judul: string; nilai: string; ket: string; nada?: "bahaya" | "peringatan"; testid: string; children?: React.ReactNode }) {
  const warna = nada === "bahaya" ? "text-danger-700" : nada === "peringatan" ? "text-warning-700" : "text-heading";
  return (
    <div className="rounded-xl border border-line px-3 py-2.5" data-testid={testid}>
      <p className="text-[11px] font-semibold uppercase tracking-widest text-dim">{judul}</p>
      <p className={`mt-0.5 text-[20px] font-bold tabular-nums ${warna}`}>{nilai}</p>
      {children}
      <p className="mt-0.5 text-[11px] leading-snug text-muted">{ket}</p>
    </div>
  );
}

function Tiles({ d }: { d: Data }) {
  const ps = d.per_status;
  const perlu = perluDicek(d);
  const lama = d.dicek - d.segar;
  const pinjamTerlama = d.dipinjam[0];
  return (
    <div className="mt-3 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
      <Tile judul="Sudah dicek" nilai={`${persen(d.dicek, d.total)}%`} ket={`${d.dicek.toLocaleString("id-ID")} dari ${d.total.toLocaleString("id-ID")} aset punya data fisik`} testid="fs-dicek">
        <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-panel" aria-hidden="true">
          <span className="block h-full rounded-full bg-[var(--fs-baik)]" style={{ width: `${persen(d.dicek, d.total)}%` }} />
        </span>
      </Tile>
      <Tile judul="Perlu dicek" nilai={perlu.toLocaleString("id-ID")} nada={perlu > 0 ? "peringatan" : undefined} testid="fs-perlu"
        ket={`${ps.belum.n.toLocaleString("id-ID")} belum pernah dicek · ${lama.toLocaleString("id-ID")} terakhir dicek > ${SEGAR_HARI} hari`} />
      <Tile judul="Hilang" nilai={ps.hilang.n.toLocaleString("id-ID")} nada={ps.hilang.n > 0 ? "bahaya" : undefined} testid="fs-hilang"
        ket={`Nilai perolehan ${rupiah(ps.hilang.perolehan)} · nilai buku ${rupiah(ps.hilang.tercatat)}`} />
      <Tile judul="Rusak / Service" nilai={(ps.rusak.n + ps.service.n).toLocaleString("id-ID")} nada={ps.rusak.n + ps.service.n > 0 ? "peringatan" : undefined} testid="fs-rs"
        ket={`Rusak ${ps.rusak.n} · Service ${ps.service.n} — kandidat perbaikan / pemusnahan`} />
      <Tile judul="Dipinjam" nilai={ps.dipinjam.n.toLocaleString("id-ID")} testid="fs-dipinjam"
        ket={pinjamTerlama ? `Terlama ${pinjamTerlama.hari} hari (${pinjamTerlama.peminjam || "—"})` : "Tidak ada pinjaman"} />
      <Tile judul="Mutasi, belum Oracle" nilai={ps.mutasi.n.toLocaleString("id-ID")} testid="fs-mutasi"
        ket="Sudah keluar gudang (SJ) tetapi masih tercatat di DAT — menunggu mutasi Oracle" />
    </div>
  );
}

function PerGudang({ d }: { d: Data }) {
  return (
    <div className="mt-4">
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Keterangan warna">
        {KELOMPOK.map((k) => (
          <span key={k.id} className="inline-flex items-center gap-1.5 text-[11px] text-muted">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: `var(--fs-${k.id})` }} aria-hidden="true" />
            {k.label} <b className="tabular-nums text-body">{perKelompok(d.per_status)[k.id].toLocaleString("id-ID")}</b>
          </span>
        ))}
      </div>
      <ul className="space-y-2.5" aria-label="Komposisi fisik per gudang">
        {d.per_gudang.map((g) => {
          const kel = perKelompok(g.per_status);
          return (
            <li key={g.gudang} className="grid grid-cols-[52px_minmax(0,1fr)] items-center gap-x-3 gap-y-0.5 md:grid-cols-[52px_minmax(0,1fr)_230px]" data-gudang={g.gudang}>
              <span className={`text-[12px] font-bold ${GUDANG_WARNA_KELAS[g.gudang] ?? "text-muted"}`}>{g.gudang === "LAINNYA" ? "Lain" : g.gudang}</span>
              <div className="flex h-4 w-full gap-[2px] overflow-hidden rounded" role="img"
                aria-label={`${g.gudang}: ${KELOMPOK.map((k) => `${k.label} ${kel[k.id]}`).join(", ")}`}>
                {KELOMPOK.filter((k) => kel[k.id] > 0).map((k) => (
                  <span key={k.id} className="h-full first:rounded-l last:rounded-r transition-opacity hover:opacity-80"
                    style={{ flexGrow: kel[k.id], flexBasis: 0, background: `var(--fs-${k.id})`, minWidth: 3 }}
                    title={`${g.gudang} · ${k.label}: ${kel[k.id].toLocaleString("id-ID")} aset (${persen(kel[k.id], g.total)}%)`} />
                ))}
              </div>
              <span className="col-start-2 text-[11px] text-muted md:col-start-auto">
                <b className="tabular-nums text-body">{g.total.toLocaleString("id-ID")}</b> aset
                {(d.at_lebih.per_gudang[g.gudang] ?? 0) > 0 && <> + <b className="text-plum-700">{d.at_lebih.per_gudang[g.gudang]} AT Lebih</b></>} · dicek {persen(g.total - g.per_status.belum.n, g.total)}% ·{" "}
                {g.so_terakhir
                  ? <span title={`${g.so_terakhir.nomor}${g.so_terakhir.jenis.length ? ` (hanya ${g.so_terakhir.jenis.join(", ")})` : ""}`}>SO terakhir {tglId(g.so_terakhir.tanggal)}{g.so_terakhir.jenis.length ? "*" : ""}</span>
                  : <span className="text-warning-700">belum pernah SO</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {d.per_gudang.some((g) => g.so_terakhir?.jenis.length) && <p className="mt-1 text-[11px] text-dim">* SO terakhir hanya untuk sebagian jenis barang.</p>}
    </div>
  );
}

function Daftar({ d }: { d: Data }) {
  return (
    <div className="mt-4 grid gap-3 lg:grid-cols-2">
      <div className="rounded-xl border border-line" data-testid="fs-daftar-dipinjam">
        <p className="border-b border-line px-3 py-2 text-[12px] font-semibold text-heading">Pinjaman terlama</p>
        {d.dipinjam.length === 0 ? <p className="px-3 py-3 text-[12px] text-dim">Tidak ada aset yang dipinjam.</p> : (
          <ul className="divide-y divide-line">
            {d.dipinjam.map((x) => (
              <li key={x.kode_asset} className="grid grid-cols-[96px_minmax(0,1fr)_70px] items-center gap-2 px-3 py-1.5 text-[12px]">
                <span className="font-mono text-heading">{x.kode_asset}</span>
                <span className="min-w-0 truncate text-body" title={x.deskripsi}>{x.peminjam || "—"} <span className="text-dim">· {x.deskripsi}</span></span>
                <span className={`text-right tabular-nums ${x.hari > 30 ? "font-semibold text-warning-700" : "text-muted"}`}>{x.hari} hari</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="rounded-xl border border-line" data-testid="fs-daftar-hilang">
        <p className="border-b border-line px-3 py-2 text-[12px] font-semibold text-heading">{FISIK_LABEL.hilang.label} — nilai terbesar</p>
        {d.hilang.length === 0 ? <p className="px-3 py-3 text-[12px] text-dim">Tidak ada aset yang hilang.</p> : (
          <ul className="divide-y divide-line">
            {d.hilang.map((x) => (
              <li key={x.kode_asset} className="grid grid-cols-[96px_minmax(0,1fr)_90px_64px] items-center gap-2 px-3 py-1.5 text-[12px]">
                <span className="font-mono text-heading">{x.kode_asset}</span>
                <span className="min-w-0 truncate text-body" title={x.deskripsi}>{x.deskripsi}</span>
                <span className="text-right tabular-nums text-body">{rupiah(x.perolehan)}</span>
                <span className="text-right text-[11px] text-dim">{tglPendekWib(x.sejak)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
