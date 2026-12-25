import { requireUser } from "@/server/auth/guard";
import { readJson, serverError } from "@/server/http";
import { reklasifikasiSemua, simpanUrutan } from "@/server/modules/classification/rules";
import { AksiAturan } from "../skema";

// POST /api/keyword-rules/urutan — 13b: { aksi: "pindah", id, arah } | { aksi: "suku_cadang", ids, nilai }
//   → { diubah, reklasifikasi }   (semua aset diklasifikasi ulang dengan urutan baru)
export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = AksiAturan.safeParse(await readJson(req));
  if (!p.success || (p.data.aksi !== "pindah" && p.data.aksi !== "suku_cadang")) {
    return Response.json({ error: p.success ? "Aksi tidak dikenal." : p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  }
  try {
    const diubah = await simpanUrutan(p.data);
    return Response.json({ diubah, reklasifikasi: diubah ? await reklasifikasiSemua() : 0 });
  } catch (err) {
    return serverError("keyword-rules/urutan", err);
  }
}
