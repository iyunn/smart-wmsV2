import { requireUser } from "@/server/auth/guard";
import { readJson, serverError } from "@/server/http";
import { pratinjauAksi } from "@/server/modules/classification/rules";
import { AksiAturan } from "../skema";

// POST /api/keyword-rules/pratinjau — 13b: dampak aksi aturan TANPA menyimpan.
//   → { jumlah_aset, perubahan: [{ kolom, dari, ke, jumlah, contoh }], kalah: { cocok, kalah, oleh } | null }
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = AksiAturan.safeParse(await readJson(req));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  try {
    return Response.json(await pratinjauAksi(p.data));
  } catch (err) {
    return serverError("keyword-rules/pratinjau", err);
  }
}
