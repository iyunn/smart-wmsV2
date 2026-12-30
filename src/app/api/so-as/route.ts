import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { readJson, serverError } from "@/server/http";
import { SoAsError, daftarPeriode, infoSumber, jawabanPeriode, simpanSumber, tarikData, tarikTerakhir } from "@/server/modules/so-as";

// SO Aktiva AS (tahap 14a)
//   GET ?periode=YYYY-MM (kosong = terbaru; "tanpa" = periode tak terbaca)
//        → { sumber, tarik_terakhir, periode_list, periode, jawaban }
//   POST { aksi: "sumber", url }  → { sumber }   (link spreadsheet; disimpan di server, dibalas samaran saja)
//   POST { aksi: "tarik" }        → { ringkasan }
const Body = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("sumber"), url: z.string().min(1).max(1000) }).strict(),
  z.object({ aksi: z.literal("tarik") }).strict(),
]);

const gagal = (e: unknown, tag: string) => e instanceof SoAsError ? Response.json({ error: e.message }, { status: e.status }) : serverError(tag, e);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const minta = new URL(req.url).searchParams.get("periode") ?? "";
    const [sumber, tarik, periode_list] = await Promise.all([infoSumber(), tarikTerakhir(), daftarPeriode()]);
    const periode = minta === "tanpa" ? null : /^\d{4}-\d{2}$/.test(minta) ? minta : periode_list[0]?.periode ?? null;
    const jawaban = periode || minta === "tanpa" ? await jawabanPeriode(periode) : [];
    return Response.json({ sumber, tarik_terakhir: tarik, periode_list, periode: periode ?? (minta === "tanpa" ? "tanpa" : null), jawaban },
      { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return gagal(e, "so-as GET"); }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Body.safeParse(await readJson(req));
  if (!p.success) return Response.json({ error: "Permintaan tidak valid." }, { status: 400 });
  try {
    if (p.data.aksi === "sumber") return Response.json({ sumber: await simpanSumber(p.data.url, user.username) });
    return Response.json({ ringkasan: await tarikData(user.username) });
  } catch (e) { return gagal(e, "so-as POST"); }
}
