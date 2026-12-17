import { requireUser } from "@/server/auth/guard";
import { readJson } from "@/server/http";
import { startDATUpload } from "@/server/modules/upload/dat";
import { datBad, datFail } from "@/server/modules/upload/dat-http";

// POST /api/process/start — { file_name, total_rows, force? } → { upload_id }   (9r)
// 409 + conflict bila ada upload lain yang masih berjalan; force=true mengambil alih (membatalkan yang lain).
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const b = await readJson<{ file_name?: string; total_rows?: number; force?: boolean }>(req);
  if (!Number.isInteger(b.total_rows) || (b.total_rows as number) < 1 || (b.total_rows as number) > 200000) {
    return datBad("Jumlah baris tidak valid (1–200.000).");
  }
  try {
    return Response.json({
      success: true,
      ...(await startDATUpload({ file_name: String(b.file_name ?? ""), total_rows: b.total_rows as number, force: b.force === true }, user.username)),
    });
  } catch (err) {
    return datFail("process/start", err);
  }
}
