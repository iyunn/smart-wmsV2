import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { rekonsiliasi3 } from "@/server/modules/reports/rekon3";

// GET /api/reconciliation/3-arah — rekonsiliasi DAT × LPP × Data Fisik per kode aset (ROADMAP 10e).
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    return Response.json(await rekonsiliasi3(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("rekon3", err);
  }
}
