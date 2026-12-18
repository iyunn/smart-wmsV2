import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { terapkanKode } from "@/server/modules/mutasi/meja";

// POST /api/mutasi/terapkan { assignments: [{ item_id, kode_asset }] } → { hasil: [{ item_id, ok, error? }] }  (9t)
const Body = z.object({
  assignments: z.array(z.object({
    item_id: z.uuid("Item tidak valid."), kode_asset: z.string().trim().min(1, "Kode aset kosong.").max(40),
    konfirmasi: z.boolean().optional(), // tetap pasang walau Data Fisik Hilang/Rusak/Service/Dipinjam
  }).strict())
    .min(1, "Tidak ada yang diterapkan.").max(500, "Maksimal 500 item sekali terapkan."),
}).strict();

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  try {
    return Response.json({ hasil: await terapkanKode(p.data.assignments, user.username) });
  } catch (err) {
    return serverError("mutasi/terapkan", err);
  }
}
