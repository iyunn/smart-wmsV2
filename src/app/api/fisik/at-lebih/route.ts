import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { AT_LEBIH_STATUS } from "@/lib/atLebih";
import { FisikError } from "@/server/modules/fisik/service";
import { akuiAtLebih, hapusAtLebih, listAtLebih, pulihkanAtLebih } from "@/server/modules/fisik/at-lebih";

// AT Lebih di Data Fisik (tahap 10s).
//   GET  ?status=aktif|diakui|dihapus|semua                         → { rows }
//   POST { id, aksi: "akui", kode_asset, konfirmasi? }              → Data Fisik kode itu = kondisi AT Lebih
//   POST { id, aksi: "hapus", alasan? }  |  { id, aksi: "pulihkan" } → status AT Lebih
const ID = z.uuid("AT Lebih tidak valid.");
const Aksi = z.discriminatedUnion("aksi", [
  z.object({ id: ID, aksi: z.literal("akui"), kode_asset: z.string().trim().min(1, "Isi kode aset.").max(40), konfirmasi: z.boolean().optional() }).strict(),
  z.object({ id: ID, aksi: z.literal("hapus"), alasan: z.string().max(500, "Alasan maksimal 500 karakter.").default("") }).strict(),
  z.object({ id: ID, aksi: z.literal("pulihkan") }).strict(),
]);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const s = new URL(req.url).searchParams.get("status") ?? "aktif";
    const status = s === "semua" || (AT_LEBIH_STATUS as readonly string[]).includes(s) ? (s as "aktif") : "aktif";
    return Response.json({ rows: await listAtLebih(status) }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("fisik/at-lebih GET", err);
  }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Aksi.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  const b = p.data;
  try {
    switch (b.aksi) {
      case "akui": return Response.json(await akuiAtLebih(b.id, b.kode_asset, user.username, b.konfirmasi ?? false));
      case "hapus": return Response.json(await hapusAtLebih(b.id, b.alasan, user.username));
      case "pulihkan": return Response.json(await pulihkanAtLebih(b.id));
    }
  } catch (err) {
    if (err instanceof FisikError) return Response.json({ error: err.message, ...(err.extra ?? {}) }, { status: err.status });
    return serverError("fisik/at-lebih POST", err);
  }
}
