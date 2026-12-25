import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { readJson, serverError } from "@/server/http";
import { AturanError, pulihkanAturan, riwayatAturan } from "@/server/modules/classification/rules";

// /api/keyword-rules/riwayat — 13c
//   GET                               → { riwayat: [...] }  (200 terbaru)
//   POST { aksi: "pulihkan", log_id } → { id, prioritas, reklasifikasi }  (aturan terhapus kembali ke posisinya)
const Body = z.object({ aksi: z.literal("pulihkan"), log_id: z.uuid() }).strict();

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    return Response.json({ riwayat: await riwayatAturan() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("keyword-rules/riwayat", err);
  }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Body.safeParse(await readJson(req));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  try {
    return Response.json(await pulihkanAturan(p.data.log_id, user.username));
  } catch (err) {
    if (err instanceof AturanError) return Response.json({ error: err.message }, { status: err.status });
    return serverError("keyword-rules/riwayat", err);
  }
}
