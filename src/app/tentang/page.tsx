"use client";

// Tentang Sistem → Tentang SmartWMS (ROADMAP 10f): penjelasan singkat sistem + versi yang sedang berjalan.
import { useEffect, useState } from "react";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import { KREDIT } from "@/lib/credit";

interface Info { versi: string; commit: string; committed_at: string; built_at: string; sumber: string }

const MODUL: { nama: string; href: string; isi: string }[] = [
  { nama: "Upload Data", href: "/upload", isi: "Upload DAT (Oracle) dan LPP (Web Tracking). DAT diganti sekaligus setelah ringkasan perubahan dikonfirmasi." },
  { nama: "Monitoring DAT", href: "/monitoring", isi: "Daftar aset DAT per gudang beserta catatan, Kode Tujuan, filter, dan cetak PDF." },
  { nama: "Data Fisik", href: "/fisik", isi: "Kondisi fisik tiap kode aset — Baik, Mutasi, Hilang, Rusak, Service, Dipinjam — plus lokasi & riwayat, serta AT Lebih hasil SO (akui dengan kode aset / hapus)." },
  { nama: "Stock Opname", href: "/so", isi: "SO per gudang / per jenis barang, cetak KKSO, isi hasil B/H/R/S/M/D, AT Lebih, laporan hasil SO." },
  { nama: "Live Stock", href: "/stock/live", isi: "Tampilan stok gudang untuk layar pantau, termasuk DAT vs Fisik per jenis & komposisi CGA1/CGA2/CGA3." },
  { nama: "Reconciliation", href: "/reconciliation", isi: "Mencocokkan data DAT dengan LPP Web Tracking." },
  { nama: "Rekonsiliasi 3 Arah", href: "/reconciliation/3-arah", isi: "DAT × LPP × Data Fisik per kode aset, lengkap dengan kesimpulan dan tindakan yang perlu dilakukan." },
  { nama: "Classification", href: "/review", isi: "Aturan kata kunci untuk menentukan jenis & merk aset dari deskripsi DAT." },
  { nama: "Rekap BTB", href: "/sj/btb", isi: "Rekap otomatis barang datang dari PDF Bukti Terima Barang PPSP — atas nama (kode toko), supplier, serial number, harga — sebelum dijadikan kode aset." },
  { nama: "Surat Jalan Manual", href: "/sj/list", isi: "Buat SJ keluar, daftar SJ, penerimaan barang (SJ masuk), rekap alokasi, pendingan alokasi." },
  { nama: "Web Tracking", href: "/sj/antrian-wt", isi: "Antrian SJ Web Tracking (pengisi form otomatis), Meja Mutasi, dan Cek SJ WT Dobel." },
  { nama: "Master Data SJ", href: "/sj/tujuan", isi: "Master Tujuan, Master Pembawa, dan Template Item (menu Kelola Data)." },
  { nama: "Monitoring SO Toko", href: "/so-toko", isi: "SO aset di toko oleh Area Supervisor: jawaban Gform (ditarik dari spreadsheet), pembagian area per periode, data SO AS (laporan Oracle MONITORING_OAT), analisa progres per AM / AS, dan kondisi aset (qty rusak / hilang / lebih / stiker rusak)." },
  { nama: "Bounty Hunter", href: "/bounty", isi: "Catatan barang pinjaman / janji AS yang belum kembali, lengkap dengan Master AS." },
  { nama: "Warna Tampilan", href: "/pengaturan/tema", isi: "Tema terang / gelap dan warna sendiri per akun." },
];

const tgl = (iso: string) => iso ? new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Jakarta", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit" }) + " WIB" : "—";

export default function TentangPage() {
  const [info, setInfo] = useState<Info | null>(null);
  useEffect(() => { fetch("/api/about", { cache: "no-store" }).then((r) => r.json()).then(setInfo).catch(() => {}); }, []);

  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title="Tentang Sistem" />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div className="space-y-5">
            <section className="rounded-2xl border border-line bg-surface p-6">
              <p className="text-[12px] font-semibold uppercase tracking-widest text-brand-700">Tentang SmartWMS</p>
              <h1 className="mt-1 text-[24px] font-bold tracking-tight text-heading">Smart Warehouse Management System</h1>
              <p className="mt-3 text-[14px] leading-relaxed text-body">
                SmartWMS adalah sistem pemantauan dan rekonsiliasi aset gudang <b>General Affairs</b> — gudang <b>CGA1</b> (barang baru),
                <b> CGA2</b> (barang bekas layak pakai), dan <b>CGA3</b> (calon pemusnahan). Sistem ini menyatukan tiga data utama:
              </p>
              <ul className="mt-3 grid gap-2 sm:grid-cols-3">
                {[
                  ["DAT", "Oracle", "Daftar aset tetap menurut sistem ERP."],
                  ["LPP", "Web Tracking", "Data pergerakan aset di Web Tracking."],
                  ["Data Fisik", "Stock opname", "Kondisi nyata barang di gudang."],
                ].map(([a, b, c]) => (
                  <li key={a} className="rounded-xl border border-line bg-panel px-4 py-3">
                    <p className="text-[14px] font-bold text-heading">{a} <span className="text-[12px] font-normal text-muted">· {b}</span></p>
                    <p className="mt-0.5 text-[12px] text-muted">{c}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-[14px] leading-relaxed text-body">
                Di atasnya, SmartWMS mengelola Surat Jalan Manual (keluar & masuk), alokasi dan mutasi aset, stock opname, serta
                pelacakan barang pinjaman. Versi 2 berjalan di server lokal kantor dan diakses lewat jaringan LAN.
              </p>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-6" aria-label="Versi sistem">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold uppercase tracking-widest text-muted">Versi yang berjalan</p>
                  <p className="mt-1 font-mono text-[22px] font-bold text-heading" data-testid="versi">{info?.versi ?? "…"}</p>
                </div>
                <Link href="/tentang/update" className="rounded-xl bg-brand-50 px-4 py-2 text-[13px] font-semibold text-brand-700">Lihat riwayat update →</Link>
              </div>
              <dl className="mt-3 grid grid-cols-[150px_1fr] gap-y-1 text-[13px]">
                <dt className="text-muted">Kode commit</dt><dd className="font-mono text-body">{info?.commit || "—"}</dd>
                <dt className="text-muted">Tanggal commit</dt><dd className="text-body">{tgl(info?.committed_at ?? "")}</dd>
                <dt className="text-muted">Dipasang</dt><dd className="text-body">{info?.sumber === "deploy" ? tgl(info.built_at) : "— (bukan hasil deploy)"}</dd>
              </dl>
              <p className="mt-3 text-[12px] text-dim">
                Format versi: <span className="font-mono text-muted">V&lt;update besar&gt;.&lt;DDMMYY&gt;.&lt;kode commit GitHub&gt;</span> — contoh
                <span className="font-mono text-muted"> V2.181226.a986fc3</span> = versi 2, commit tanggal 18-12-2026, kode a986fc3.
              </p>
            </section>

            <section className="rounded-2xl border border-brand-500/30 bg-brand-50 p-6" aria-label="Pengembang" data-testid="kredit">
              <p className="text-[12px] font-semibold uppercase tracking-widest text-brand-700">Pengembang</p>
              <p className="mt-1 text-[18px] font-bold text-heading">{KREDIT.pengembang}</p>
              <p className="mt-1 text-[13px] text-body">
                {KREDIT.teks} — dirancang dan dikembangkan penuh, dari SmartWMS V1 (Tugas Akhir) sampai V2 yang berjalan di server kantor.
              </p>
              <p className="mt-1 text-[12px] text-muted">© {KREDIT.tahun} {KREDIT.pengembang}</p>
            </section>

            <section className="rounded-2xl border border-line bg-surface p-6">
              <h2 className="text-[16px] font-bold text-heading">Menu utama</h2>
              <ul className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {MODUL.map((m) => (
                  <li key={m.nama}>
                    <Link href={m.href} className="block h-full rounded-xl border border-line px-4 py-3 hover:border-brand-500/40 hover:bg-panel">
                      <p className="text-[14px] font-semibold text-heading">{m.nama}</p>
                      <p className="mt-0.5 text-[12px] text-muted">{m.isi}</p>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
}
