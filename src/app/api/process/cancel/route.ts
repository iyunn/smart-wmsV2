import { requireUser } from "@/server/auth/guard";
import { readJson } from "@/server/http";
import { cancelDATUpload } from "@/server/modules/upload/dat";
import { UUID, datBad, datFail } from "@/server/modules/upload/dat-http";

// POST /api/process/cancel — { upload_id } → batalkan upload; DAT lama tidak berubah (9r).
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const b = await readJson<{ upload_id?: string }>(req);
  if (!b.upload_id || !UUID.test(b.upload_id)) return datBad("Sesi upload tidak valid.");
  try {
    await cancelDATUpload(b.upload_id, user.username);
    return Response.json({ success: true });
  } catch (err) {
    return datFail("process/cancel", err);
  }
}
