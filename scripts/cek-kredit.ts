// Pemeriksa kredit pengembang — dijalankan otomatis sebelum `npm run build` (prebuild) dan oleh tes.
// Gagal (exit 1) bila: isi src/lib/credit.ts berubah (sidik jari SHA-256 tidak cocok), NOTICE.md hilang / tanpa nama
// pengembang, atau kredit tidak lagi ditampilkan di Sidebar, halaman login, dan Tentang SmartWMS.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** SHA-256 isi src/lib/credit.ts (akhir baris dinormalkan ke LF supaya sama di Windows & Linux). */
export const SIDIK_KREDIT = "3d9a8e0ecebc18dc44de9b94dd232d210d714ce2568b7852555f8b479efc5434";
export const PENGEMBANG = "Fillian Adriansyah Utomo";
const TAMPIL = ["src/components/Sidebar.tsx", "src/app/login/page.tsx", "src/app/tentang/page.tsx"];

export function sidik(teks: string): string {
  return createHash("sha256").update(teks.replace(/\r\n/g, "\n")).digest("hex");
}

export function cekKredit(root = process.cwd()): string[] {
  const salah: string[] = [];
  const baca = (p: string) => (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : null);
  const kredit = baca("src/lib/credit.ts");
  if (kredit === null) salah.push("src/lib/credit.ts tidak ada.");
  else if (sidik(kredit) !== SIDIK_KREDIT) salah.push("Isi src/lib/credit.ts berubah (sidik jari tidak cocok).");
  const notice = baca("NOTICE.md");
  if (notice === null || !notice.includes(PENGEMBANG)) salah.push("NOTICE.md hilang atau tidak memuat nama pengembang.");
  for (const f of TAMPIL) {
    const isi = baca(f);
    if (isi === null || !/from "@\/lib\/credit"/.test(isi) || !isi.includes("KREDIT.teks")) salah.push(`Kredit tidak ditampilkan di ${f}.`);
  }
  return salah;
}

if (process.argv[1] && /cek-kredit\.ts$/.test(process.argv[1])) {
  const salah = cekKredit();
  if (salah.length) {
    console.error("\n✗ Kredit pengembang SmartWMS dilanggar — build dihentikan:\n  - " + salah.join("\n  - ") + "\n  Lihat NOTICE.md.\n");
    process.exit(1);
  }
  console.log(`✓ Kredit pengembang utuh (${PENGEMBANG}).`);
}
