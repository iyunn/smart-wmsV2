import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { auditClassification } from "@/server/modules/classification/audit";

// GET /api/classification/audit — tahap 13a: temuan aturan + simulasi mesin v2 (hanya membaca).
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    return Response.json(await auditClassification(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("classification/audit", err);
  }
}
