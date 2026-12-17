import { requireUser } from "@/server/auth/guard";
import { readJson } from "@/server/http";
import { type DATRow, addDATBatch } from "@/server/modules/upload/dat";
import { UUID, datBad, datFail } from "@/server/modules/upload/dat-http";

// POST /api/process — { upload_id, batchIndex, data: DATRow[] } satu batch upload DAT (9r).
// Baris masuk ke tabel SEMENTARA; DAT yang dipakai aplikasi baru berganti di /api/process/commit.
// 400 = data salah (mis. kode kembar) → client menghentikan upload; 5xx boleh diulang.
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const b = await readJson<{ upload_id?: string; batchIndex?: number; data?: DATRow[] }>(req);
  if (!b.upload_id || !UUID.test(b.upload_id)) return datBad("Sesi upload tidak valid. Mulai ulang upload.");
  if (!Number.isInteger(b.batchIndex) || (b.batchIndex as number) < 0) return datBad("Nomor batch tidak valid.");
  if (!Array.isArray(b.data) || b.data.length === 0) return datBad("Batch kosong.");
  if (b.data.length > 1000) return datBad("Batch terlalu besar (maks. 1000 baris).");
  try {
    return Response.json(await addDATBatch(b.upload_id, b.batchIndex as number, b.data));
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (code && (code.startsWith("22") || code.startsWith("23"))) {
      console.error("[process] batch ditolak:", err);
      return datBad(`Data batch ${(b.batchIndex as number) + 1} tidak valid: ${err instanceof Error ? err.message : String(err)}`);
    }
    return datFail("process", err);
  }
}
