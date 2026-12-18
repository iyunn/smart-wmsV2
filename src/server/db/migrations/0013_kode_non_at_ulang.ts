import type { Kysely } from "kysely";
import { up as bereskanNonAT } from "./0012_kode_non_at";

// ══════════════════════════════════════════════════════════════════════════
// 0013 — Jalankan ulang pembersihan 0012 dengan aturan terbaru (item AT kosong/NULL = non-AT). Perlu untuk server yang
// sudah menjalankan versi awal 0012 (yang belum memperhitungkan NULL). Aman diulang: hanya mengubah tag / Data Fisik
// yang masih tidak sesuai aturan; bila sudah bersih, tidak ada yang berubah.
// ══════════════════════════════════════════════════════════════════════════

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function up(db: Kysely<any>): Promise<void> {
  await bereskanNonAT(db);
}

export async function down(): Promise<void> {}
