import { requireUser } from "@/server/auth/guard";
import { readJson } from "@/server/http";
import { previewDATUpload } from "@/server/modules/upload/dat";
import { UUID, datBad, datFail } from "@/server/modules/upload/dat-http";

// POST /api/process/preview — { upload_id } → { success, preview }   ringkasan sebelum ganti DAT (9r)
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const b = await readJson<{ upload_id?: string }>(req);
  if (!b.upload_id || !UUID.test(b.upload_id)) return datBad("Sesi upload tidak valid.");
  try {
    return Response.json({ success: true, preview: await previewDATUpload(b.upload_id) });
  } catch (err) {
    return datFail("process/preview", err);
  }
}
