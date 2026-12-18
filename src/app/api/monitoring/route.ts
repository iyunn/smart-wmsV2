import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { FISIK_STATUS } from "@/lib/fisik";
import { listMonitoringAssets, saveAssetNote } from "@/server/modules/assets/queries";
import { FisikError, fisikSatu, updateFisik } from "@/server/modules/fisik/service";

// GET   /api/monitoring — semua aset DAT + catatan + Data Fisik (filter di client)
// PATCH /api/monitoring — { kode_asset, catatan }                     simpan/hapus catatan
//                       — { kode_asset, fisik?, lokasi?, peminjam? }   ubah Data Fisik (tercatat sebagai Last Update,
//                         riwayat sumber manual · ref "monitoring"). Aset belum dicek yang hanya diberi lokasi → Baik.
export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const assets = await listMonitoringAssets();
    return Response.json({ assets, total: assets.length });
  } catch (err) {
    return serverError("monitoring", err);
  }
}

const Patch = z.object({
  kode_asset: z.string().trim().min(1, "kode_asset wajib").max(40),
  catatan: z.string().max(10000).optional(),
  fisik: z.enum(FISIK_STATUS, { message: "Status fisik tidak dikenal." }).optional(),
  lokasi: z.string().max(100, "Lokasi maksimal 100 karakter.").optional(),
  peminjam: z.string().max(150).optional(),
}).strict();

export async function PATCH(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Patch.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  const { kode_asset, catatan, fisik, lokasi, peminjam } = p.data;
  try {
    if (fisik !== undefined || lokasi !== undefined) {
      await updateFisik([kode_asset], { status: fisik, lokasi, peminjam }, user.username, { sumber: "manual", ref: "monitoring" });
      return Response.json({ success: true, fisik: await fisikSatu(kode_asset) });
    }
    if (catatan === undefined) return Response.json({ error: "Tidak ada yang diubah." }, { status: 400 });
    const saved = await saveAssetNote(kode_asset, catatan);
    return Response.json({ success: true, catatan: saved });
  } catch (err) {
    if (err instanceof FisikError) return Response.json({ error: err.message }, { status: err.status });
    return serverError("monitoring", err);
  }
}
