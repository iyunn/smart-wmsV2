"use client";

// Cetak Stock Opname (ROADMAP 10c): ?id=…&jenis=kkso   → Kertas Kerja Stock Opname (diisi pulpen)
//                                     ?id=…&jenis=laporan → Laporan / Berita Acara hasil SO (sesi selesai)
// Halaman polos hitam-putih (tidak ikut tema) supaya hasil cetak / "Simpan sebagai PDF" rapi di A4 lanskap.

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FISIK_LABEL, FISIK_STATUS, type FisikStatus, rasioNilai } from "@/lib/fisik";
import { GUDANG_WARNA_CETAK, SUMBER_FISIK_LABEL, type SoAtLebihRow, type SoDilewati, type SoItemRow, type SoRingkasan, summaryPerGudang, urutKKSO } from "@/lib/stockOpname";

interface Sesi { nomor: string; gudang: string; jenis_filter: string[]; tanggal: string; petugas: string; catatan: string; status: string; finished_by: string | null; finished_at: string | null }
interface Data { sesi: Sesi; items: SoItemRow[]; at_lebih: SoAtLebihRow[]; ringkasan: SoRingkasan; dilewati: SoDilewati[] }

const tglPanjang = (s: string) => new Date(s + "T00:00:00").toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
const KOLOM: FisikStatus[] = ["baik", "hilang", "rusak", "service", "mutasi", "dipinjam"]; // urutan KKSO: B H R S M D

export default function Page() {
  return <Suspense fallback={null}><Cetak /></Suspense>;
}

function Cetak() {
  const sp = useSearchParams();
  const id = sp.get("id") ?? "";
  const jenis = sp.get("jenis") === "laporan" ? "laporan" : "kkso";
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    fetch(`/api/so?id=${encodeURIComponent(id)}`, { cache: "no-store" }).then(async (r) => {
      const j = await r.json().catch(() => ({}));
      if (r.ok) setData(j); else setError(j.error ?? "Gagal memuat data.");
    });
  }, [id]);

  const rows = useMemo(() => (data ? urutKKSO(data.items) : []), [data]);
  const judul = jenis === "kkso" ? "KERTAS KERJA STOCK OPNAME (KKSO)" : "LAPORAN HASIL STOCK OPNAME";

  useEffect(() => { if (data) document.title = `${jenis === "kkso" ? "KKSO" : "Laporan SO"} ${data.sesi.nomor}`; }, [data, jenis]);

  if (error) return <p style={{ padding: 24, fontFamily: "sans-serif" }}>{error}</p>;
  if (!data) return <p style={{ padding: 24, fontFamily: "sans-serif" }}>Memuat…</p>;
  const { sesi } = data;
  const gudang = sesi.gudang === "SEMUA" ? "CGA1, CGA2, CGA3" : sesi.gudang;

  return (
    <div className="so-print">
      <style>{`
        @page { size: A4 landscape; margin: 10mm; }
        :root { color-scheme: light !important; }
        html, body { background: #fff !important; }
        .so-print { -webkit-print-color-adjust: exact; print-color-adjust: exact; background: #fff; color: #000; font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; padding: 16px; min-height: 100vh; }
        .so-print h1 { font-size: 13pt; margin: 0; letter-spacing: .5px; }
        .so-print table { width: 100%; border-collapse: collapse; }
        .so-print th, .so-print td { border: 1px solid #000; padding: 3px 4px; vertical-align: middle; }
        .so-print th { background: #e8e8e8; font-weight: bold; text-align: center; }
        .so-print thead { display: table-header-group; }
        .so-print tr { page-break-inside: avoid; }
        .so-print .nw { white-space: nowrap; }
        .so-print .c { text-align: center; } .so-print .r { text-align: right; } .so-print .mono { font-family: "Courier New", monospace; }
        .so-print .kotak { width: 22px; }
        .so-print .gd { font-weight: bold; text-align: center; white-space: nowrap; }
        .so-print .meta td { border: none; padding: 1px 8px 1px 0; }
        .so-print .ttd td { border: none; text-align: center; padding-top: 4px; width: 33%; }
        .so-print .ttd-blok { break-inside: avoid; page-break-inside: avoid; }
        .so-print .alok { font-size: 8pt; font-style: italic; }
        .so-print .sec { margin-top: 12px; font-weight: bold; }
        .so-print .halaman-baru { break-before: page; page-break-before: always; padding-top: 4px; }
        .so-print .sum-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; align-items: start; margin-top: 8px; }
        .so-print .sum-grid table { table-layout: auto; }
        .so-print .sum-gd { font-size: 11pt; font-weight: bold; margin-bottom: 3px; }
        .so-print .jml { background: #f3f3f3; font-weight: bold; }
        @media screen { .so-print .halaman-baru { margin-top: 28px; border-top: 2px dashed #999; padding-top: 18px; } }
        .no-print { margin-bottom: 12px; display: flex; gap: 8px; align-items: center; }
        .no-print button { padding: 6px 14px; border: 1px solid #333; background: #fff; cursor: pointer; border-radius: 6px; font-size: 10pt; }
        @media print { .no-print { display: none; } .so-print { padding: 0; } }
      `}</style>

      <div className="no-print">
        <button onClick={() => window.print()}>Cetak / Simpan PDF</button>
        <span style={{ color: "#555" }}>A4 lanskap · {rows.length} aset{jenis === "kkso" ? " · urut jenis → merk → gudang → kode (terbesar dulu)" : ""}</span>
      </div>

      <Kop judul={judul} sesi={sesi} gudang={gudang} />

      {jenis === "kkso" ? <KKSO rows={rows} /> : <Laporan data={data} rows={rows} />}

      <TandaTangan />

      {jenis === "kkso" && (
        // Lembar AT Lebih berdiri sendiri (Catatan User 18 Des): kop + tabel isian + tanda tangan sendiri.
        <section className="halaman-baru" aria-label="Lembar AT Lebih">
          <Kop judul="KERTAS KERJA STOCK OPNAME — AT LEBIH" sesi={sesi} gudang={gudang} />
          <AtLebihLembar />
          <TandaTangan />
        </section>
      )}

      {jenis === "kkso" && <SummaryLembar sesi={sesi} rows={rows} gudang={gudang} />}
    </div>
  );
}

/** Kop tiap lembar: judul + identitas sesi SO. */
function Kop({ judul, sesi, gudang }: { judul: string; sesi: Sesi; gudang: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginBottom: 6 }}>
      <div>
        <h1>{judul}</h1>
        <div>PT Indomarco Prismatama — General Affairs Semarang</div>
      </div>
      <table className="meta" style={{ width: "auto" }}><tbody>
        <tr><td>No. SO</td><td>: <b className="mono">{sesi.nomor}</b></td></tr>
        <tr><td>Gudang</td><td>: {gudang}</td></tr>
        {sesi.jenis_filter.length > 0 && <tr><td>Jenis</td><td>: {sesi.jenis_filter.join(", ")}</td></tr>}
        <tr><td>Tanggal</td><td>: {tglPanjang(sesi.tanggal)}</td></tr>
        {sesi.petugas && <tr><td>Petugas</td><td>: {sesi.petugas}</td></tr>}
      </tbody></table>
    </div>
  );
}

/** Blok tanda tangan — tidak pernah terpotong ke halaman berikutnya (break-inside: avoid). */
function TandaTangan() {
  return (
    <div className="ttd-blok">
    <table className="ttd" style={{ marginTop: 18 }}><tbody>
      <tr><td>Dibuat oleh,</td><td>Diperiksa oleh,</td><td>Mengetahui,</td></tr>
      <tr><td style={{ height: 56 }} /><td /><td /></tr>
      <tr><td>(................................)</td><td>(................................)</td><td>(................................)</td></tr>
      <tr><td>Petugas SO</td><td>Pemeriksa</td><td>Kepala / SPV GA</td></tr>
    </tbody></table>
    </div>
  );
}

// 12 baris: muat satu halaman A4 lanskap bersama kop & tanda tangan, juga saat browser menambah header/footer cetak.
const BARIS_AT_LEBIH = 12;
/** Lembar isian AT Lebih (fisik ada di gudang, tidak ada di daftar KKSO). */
function AtLebihLembar() {
  return (
    <>
      <p style={{ margin: "2px 0 6px" }}>Catat barang yang fisiknya ada di gudang tetapi <b>tidak ada di daftar KKSO</b> (tidak ada di DAT).</p>
      <table>
        <thead><tr>
          <th style={{ width: 26 }}>No</th><th style={{ width: 130 }}>Jenis</th><th style={{ width: 100 }}>Merk</th><th>Serial Number</th>
          <th style={{ width: 110 }}>Kode di label</th><th style={{ width: 40 }}>Qty</th><th style={{ width: 70 }}>Kondisi</th>
          <th style={{ width: 90 }}>Lokasi</th><th style={{ width: 170 }}>Keterangan</th>
        </tr></thead>
        <tbody>{Array.from({ length: BARIS_AT_LEBIH }, (_, i) => (
          <tr key={i}><td className="c">{i + 1}</td><td style={{ height: 22 }} /><td /><td /><td /><td /><td /><td /><td /></tr>
        ))}</tbody>
      </table>
      <p style={{ marginTop: 4, fontSize: "8pt" }}>Kondisi: Baik / Rusak / Service. Kode di label = kode yang tertempel di barang (bila ada).</p>
    </>
  );
}

/** Gudang DAT kode aset, teks berwarna khas CGA1 (hijau) / CGA2 (oranye) / CGA3 (merah). */
function GudangCell({ g }: { g: string }) {
  return <td className="gd" style={{ color: GUDANG_WARNA_CETAK[g] ?? "#000" }}>{g}</td>;
}

/** Lembar tambahan KKSO: summary jumlah aset per gudang → jenis → merk (dicetak di halaman terpisah). */
function SummaryLembar({ sesi, rows, gudang }: { sesi: Sesi; rows: SoItemRow[]; gudang: string }) {
  const wajib = sesi.gudang === "SEMUA" ? ["CGA1", "CGA2", "CGA3"] : [sesi.gudang];
  const data = summaryPerGudang(rows, wajib);
  return (
    <section className="halaman-baru" aria-label="Summary stock opname">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end" }}>
        <div>
          <h1>SUMMARY STOCK OPNAME</h1>
          <div>Jumlah aset menurut DAT per gudang, jenis barang, dan merk (1 kode aset = 1 unit)</div>
        </div>
        <table className="meta" style={{ width: "auto" }}><tbody>
          <tr><td>No. SO</td><td>: <b className="mono">{sesi.nomor}</b></td></tr>
          <tr><td>Gudang</td><td>: {gudang}</td></tr>
          {sesi.jenis_filter.length > 0 && <tr><td>Jenis</td><td>: {sesi.jenis_filter.join(", ")}</td></tr>}
          <tr><td>Tanggal</td><td>: {tglPanjang(sesi.tanggal)}</td></tr>
          <tr><td>Total</td><td>: <b>{rows.length}</b> aset</td></tr>
        </tbody></table>
      </div>
      <div className="sum-grid">
        {data.map((g) => (
          <div key={g.gudang} data-summary-gudang={g.gudang}>
            <div className="sum-gd" style={{ color: GUDANG_WARNA_CETAK[g.gudang] ?? "#000" }}>{g.gudang}</div>
            <table>
              <thead><tr><th>Jenis Barang</th><th style={{ width: 44 }}>Total Item</th><th>Merk</th><th style={{ width: 36 }}>Unit</th></tr></thead>
              <tbody>
                {g.jenis.length === 0 && <tr><td colSpan={4} className="c" style={{ color: "#555" }}>Tidak ada aset</td></tr>}
                {g.jenis.flatMap((j) => j.merk.map((m, i) => (
                  <tr key={`${j.jenis}|${m.merk}`}>
                    {i === 0 && <td rowSpan={j.merk.length} style={{ verticalAlign: "top" }}>{j.jenis}</td>}
                    {i === 0 && <td rowSpan={j.merk.length} className="c" style={{ verticalAlign: "top" }}>{j.total}</td>}
                    <td>{m.merk}</td>
                    <td className="c">{m.unit}</td>
                  </tr>
                )))}
                <tr className="jml"><td>Jumlah</td><td className="c">{g.total}</td><td /><td className="c">{g.total}</td></tr>
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </section>
  );
}

function KKSO({ rows }: { rows: SoItemRow[] }) {
  return (
    <>
      <table>
        <thead>
          <tr>
            <th rowSpan={2} style={{ width: 26 }}>No</th>
            <th rowSpan={2} style={{ width: 92 }}>Kode Aset</th>
            <th rowSpan={2} style={{ width: 46 }}>Gudang</th>
            <th rowSpan={2}>Deskripsi</th>
            <th rowSpan={2} style={{ width: 84 }}>Tgl Perolehan</th>
            <th rowSpan={2} style={{ width: 44 }}>Rasio</th>
            <th rowSpan={2} style={{ width: 80 }}>Lokasi</th>
            <th colSpan={6}>Hasil (beri tanda ✓)</th>
            <th rowSpan={2} style={{ width: 150 }}>Keterangan</th>
          </tr>
          <tr>{KOLOM.map((k) => <th key={k} className="kotak" title={FISIK_LABEL[k].label}>{FISIK_LABEL[k].kode}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const rasio = rasioNilai(r.biaya_perolehan, r.jumlah_tercatat);
            return (
              <tr key={r.kode_asset}>
                <td className="c">{i + 1}</td>
                <td className="mono">{r.kode_asset}</td>
                <GudangCell g={r.gudang} />
                <td>{r.deskripsi}</td>
                <td className="c nw">{r.tanggal_dokumen}</td>
                <td className="r">{rasio === null ? "-" : `${rasio}%`}</td>
                <td>{r.lokasi_awal}</td>
                {KOLOM.map((k) => <td key={k} className="kotak c">{r.alokasi && r.hasil === "mutasi" && k === "mutasi" ? "✓" : ""}</td>)}
                <td className="alok">{r.alokasi ? `→ ${r.alokasi.kode} · ${r.alokasi.no_sj}` : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p style={{ marginTop: 4, fontSize: "8pt" }}>
        B = Baik (ada) · H = Hilang · R = Rusak · S = Service · M = Mutasi (sudah dipakai) · D = Dipinjam (tulis peminjam di Keterangan).
        Rasio = nilai buku ÷ harga perolehan (0% = nilai manfaat habis).
        <b> → Toko · No. SJ</b> = aset sedang dialokasikan (SJ keluar, belum mutasi Oracle): M sudah dicentang sistem — bila barangnya
        ternyata masih ada di gudang, coret M dan centang B.
      </p>

    </>
  );
}

function Laporan({ data, rows }: { data: Data; rows: SoItemRow[] }) {
  const r = data.ringkasan;
  const selisih = rows.filter((x) => x.hasil && x.hasil !== "baik");
  const kosong = rows.filter((x) => !x.hasil);
  return (
    <>
      {data.sesi.status !== "selesai" && (
        <p style={{ border: "2px solid #000", padding: 6, fontWeight: "bold" }}>DRAF — stock opname belum diselesaikan ({data.sesi.status}).</p>
      )}
      <div className="sec">RINGKASAN</div>
      <table style={{ width: "auto", marginTop: 4 }}>
        <thead><tr><th>Total aset DAT</th>{FISIK_STATUS.map((s) => <th key={s}>{FISIK_LABEL[s].kode} {FISIK_LABEL[s].label}</th>)}<th>Tidak diisi</th><th>AT Lebih</th></tr></thead>
        <tbody><tr>
          <td className="c">{r.total}</td>{FISIK_STATUS.map((s) => <td key={s} className="c">{r.per_hasil[s]}</td>)}
          <td className="c">{r.kosong}</td><td className="c">{r.at_lebih_baris} baris / {r.at_lebih_unit} unit</td>
        </tr></tbody>
      </table>
      {data.sesi.finished_at && <p style={{ marginTop: 4 }}>Diselesaikan oleh {data.sesi.finished_by} pada {new Date(data.sesi.finished_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB.</p>}

      <div className="sec">ASET DENGAN HASIL SELAIN BAIK ({selisih.length})</div>
      {selisih.length === 0 ? <p>Tidak ada.</p> : (
        <table style={{ marginTop: 4 }}>
          <thead><tr><th style={{ width: 26 }}>No</th><th style={{ width: 92 }}>Kode Aset</th><th style={{ width: 46 }}>Gudang</th><th>Deskripsi</th><th style={{ width: 84 }}>Tgl Perolehan</th><th style={{ width: 44 }}>Rasio</th><th style={{ width: 80 }}>Sebelum</th><th style={{ width: 70 }}>Hasil</th><th>Lokasi / Peminjam</th><th>Keterangan</th></tr></thead>
          <tbody>{selisih.map((x, i) => {
            const rasio = rasioNilai(x.biaya_perolehan, x.jumlah_tercatat);
            return (
              <tr key={x.kode_asset}>
                <td className="c">{i + 1}</td><td className="mono">{x.kode_asset}</td><GudangCell g={x.gudang} /><td>{x.deskripsi}</td><td className="c nw">{x.tanggal_dokumen}</td>
                <td className="r">{rasio === null ? "-" : `${rasio}%`}</td><td>{FISIK_LABEL[x.status_awal ?? "belum"].label}</td>
                <td><b>{FISIK_LABEL[x.hasil!].label}</b></td><td>{x.hasil === "dipinjam" ? x.peminjam : x.lokasi}</td><td>{x.keterangan}</td>
              </tr>
            );
          })}</tbody>
        </table>
      )}

      <div className="sec">AT LEBIH ({data.at_lebih.length})</div>
      {data.at_lebih.length === 0 ? <p>Tidak ada.</p> : (
        <table style={{ marginTop: 4 }}>
          <thead><tr><th style={{ width: 26 }}>No</th><th>Jenis</th><th>Merk</th><th>Serial Number</th><th>Kode di label</th><th style={{ width: 40 }}>Qty</th><th>Kondisi</th><th>Lokasi</th><th>Keterangan</th></tr></thead>
          <tbody>{data.at_lebih.map((a, i) => (
            <tr key={a.id}><td className="c">{i + 1}</td><td>{a.jenis}</td><td>{a.merk}</td><td className="mono">{a.serial_number}</td><td className="mono">{a.kode_label}</td><td className="c">{a.qty}</td><td>{a.kondisi}</td><td>{a.lokasi}</td><td>{a.keterangan}</td></tr>
          ))}</tbody>
        </table>
      )}

      {data.dilewati.length > 0 && (
        <>
          <div className="sec">DILEWATI — DATA FISIK BERUBAH SESUDAH DIHITUNG ({data.dilewati.length})</div>
          <p style={{ margin: "2px 0 4px" }}>Hasil SO baris ini tidak diterapkan; status terbaru (dari Surat Jalan / edit manual) dipertahankan.</p>
          <table style={{ marginTop: 4 }}>
            <thead><tr><th style={{ width: 26 }}>No</th><th style={{ width: 92 }}>Kode Aset</th><th style={{ width: 90 }}>Hasil SO</th><th style={{ width: 90 }}>Status sekarang</th><th>Diubah lewat</th><th style={{ width: 150 }}>Waktu</th></tr></thead>
            <tbody>{data.dilewati.map((d, i) => (
              <tr key={d.kode_asset}><td className="c">{i + 1}</td><td className="mono">{d.kode_asset}</td><td>{FISIK_LABEL[d.hasil].label}</td>
                <td><b>{FISIK_LABEL[d.status_sekarang].label}</b></td><td>{SUMBER_FISIK_LABEL[d.sumber] ?? d.sumber}</td>
                <td className="nw">{new Date(d.at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })} WIB</td></tr>
            ))}</tbody>
          </table>
        </>
      )}

      {kosong.length > 0 && <p style={{ marginTop: 8 }}>Catatan: {kosong.length} aset tidak diisi hasilnya; Data Fisik aset tersebut tidak diubah oleh SO ini.</p>}
    </>
  );
}
