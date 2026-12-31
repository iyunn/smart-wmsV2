"use client";

// Tahap 16a — tombol "Unggah PDF BTB": membaca PDF di browser dengan pdfjs-dist lalu src/lib/btbPdf.ts.
// Dimuat lewat next/dynamic { ssr: false } (seperti UploadWTSJSection): pdfjs-dist memuat modul Node `canvas` yang
// membuat build gagal bila ikut graf SSR.
import type { BTB, PotonganTeks } from "@/lib/btbPdf";
import { bacaBTB } from "@/lib/btbPdf";

export interface HasilBaca { dok: (BTB & { file: string })[]; gagal: { file: string; pesan: string }[] }

export default function TombolUnggahBTB({ busy, onMulai, onHasil }: { busy: boolean; onMulai: () => void; onHasil: (h: HasilBaca) => void }) {
  const baca = async (files: File[]) => {
    onMulai();
    let pdfjs: typeof import("pdfjs-dist");
    try { pdfjs = await import("pdfjs-dist"); pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js"; }
    catch { onHasil({ dok: [], gagal: files.map((f) => ({ file: f.name, pesan: "Pembaca PDF gagal dimuat — muat ulang halaman." })) }); return; }
    const dok: HasilBaca["dok"] = [], gagal: HasilBaca["gagal"] = [];
    for (const f of files) {
      try {
        const pdf = await pdfjs.getDocument({ data: await f.arrayBuffer() }).promise;
        const hal: PotonganTeks[][] = [];
        for (let p = 1; p <= pdf.numPages; p++) {
          const c = await (await pdf.getPage(p)).getTextContent();
          hal.push((c.items as { str?: string; transform?: number[] }[]).filter((i) => i.str && i.transform).map((i) => ({ str: i.str!, x: i.transform![4], y: i.transform![5] })));
        }
        const b = bacaBTB(hal);
        if (!b.length) gagal.push({ file: f.name, pesan: "Bukan PDF Bukti Terima Barang (Nomor BTB tidak ditemukan)." });
        for (const x of b) dok.push({ ...x, file: f.name });
      } catch { gagal.push({ file: f.name, pesan: "PDF tidak bisa dibaca." }); }
    }
    onHasil({ dok, gagal });
  };
  return (
    <label className={`cursor-pointer rounded-xl bg-brand-500 px-4 py-2 text-[13px] font-semibold text-white ${busy ? "pointer-events-none opacity-50" : ""}`}>
      {busy ? "Membaca…" : "Unggah PDF BTB"}
      <input type="file" accept="application/pdf,.pdf" multiple className="hidden" aria-label="Unggah PDF BTB" data-testid="unggah-btb"
        onChange={(e) => {
          // FileList ikut kosong saat value di-reset → salin dulu (reset supaya file yang sama bisa dipilih lagi)
          const files = Array.from(e.target.files ?? []); e.target.value = "";
          if (files.length) baca(files);
        }} />
    </label>
  );
}
