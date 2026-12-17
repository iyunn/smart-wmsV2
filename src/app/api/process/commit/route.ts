import { requireUser } from "@/server/auth/guard";
import { readJson } from "@/server/http";
import { commitDATUpload } from "@/server/modules/upload/dat";
import { UUID, datBad, datFail } from "@/server/modules/upload/dat-http";

// POST /api/process/commit — { upload_id, confirm? } → ganti DAT dalam satu transaksi (9r).
// 409 + peringatan bila ada peringatan dan confirm bukan true.
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const b = await readJson<{ upload_id?: string; confirm?: boolean }>(req);
  if (!b.upload_id || !UUID.test(b.upload_id)) return datBad("Sesi upload tidak valid.");
  try {
    return Response.json({ success: true, ringkasan: await commitDATUpload(b.upload_id, user.username, b.confirm === true) });
  } catch (err) {
    return datFail("process/commit", err);
  }
}
