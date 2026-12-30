import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { readJson, serverError } from "@/server/http";
import { SoAsError } from "@/server/modules/so-as";
import { hitungAnalisa, periodeAnalisa, simpanCutoff } from "@/server/modules/so-as/analisa";

// SO Aktiva AS — analisa (tahap 14d)
//   GET ?periode=YYYY-MM (kosong = terbaru yang punya pembagian area) → { periode_list, periode, ada_area, cutoff, hasil }
//   POST { aksi: "cutoff", periode, tanggal | null }                   → { ok }
const Body = z.object({ aksi: z.literal("cutoff"), periode: z.string().regex(/^\d{4}-\d{2}$/), tanggal: z.string().max(10).nullable() }).strict();
const gagal = (e: unknown, tag: string) => e instanceof SoAsError ? Response.json({ error: e.message }, { status: e.status }) : serverError(tag, e);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const minta = new URL(req.url).searchParams.get("periode") ?? "";
    const periode_list = await periodeAnalisa();
    const periode = periode_list.some((p) => p.periode === minta) ? minta
      : periode_list.find((p) => p.ada_area)?.periode ?? periode_list[0]?.periode ?? null;
    if (!periode) return Response.json({ periode_list, periode: null, ada_area: false, cutoff: null, hasil: null });
    return Response.json({ periode_list, ...(await hitungAnalisa(periode)) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) { return gagal(e, "so-as/analisa GET"); }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Body.safeParse(await readJson(req));
  if (!p.success) return Response.json({ error: "Permintaan tidak valid." }, { status: 400 });
  try { await simpanCutoff(p.data.periode, p.data.tanggal || null, user.username); return Response.json({ ok: true }); }
  catch (e) { return gagal(e, "so-as/analisa POST"); }
}
