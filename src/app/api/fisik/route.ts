import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { FISIK_STATUS } from "@/lib/fisik";
import { FisikError, listFisik, riwayatFisik, updateFisik } from "@/server/modules/fisik/service";
import { ringkasanFisik } from "@/server/modules/fisik/summary";

// /api/fisik — Data Fisik (ROADMAP 10a). Semua user aktif.
//   GET                → { rows, di_luar_dat }   semua aset DAT + kondisi fisik
//   GET ?riwayat=KODE  → { riwayat: [...] }
//   GET ?ringkasan=1   → FisikSummary (Dashboard & halaman Data Fisik)
//   PATCH { kodes: [...], status?, lokasi?, peminjam?, dipinjam_sejak?, keterangan? } → { diubah }
const Patch = z.object({
  kodes: z.array(z.string().trim().min(1).max(40)).min(1, "Pilih minimal satu aset.").max(10000),
  status: z.enum(FISIK_STATUS, { message: "Status fisik tidak dikenal." }).optional(),
  lokasi: z.string().max(100, "Lokasi maksimal 100 karakter.").optional(),
  peminjam: z.string().max(150, "Peminjam maksimal 150 karakter.").optional(),
  dipinjam_sejak: z.iso.date("Tanggal pinjam tidak valid.").nullable().optional(),
  keterangan: z.string().max(500, "Keterangan maksimal 500 karakter.").optional(),
}).strict();

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const sp = new URL(req.url).searchParams;
    if (sp.get("ringkasan") !== null) return Response.json(await ringkasanFisik(), { headers: { "Cache-Control": "no-store" } });
    const kode = sp.get("riwayat");
    if (kode !== null) return Response.json({ riwayat: await riwayatFisik(kode) });
    return Response.json(await listFisik());
  } catch (err) {
    return serverError("fisik GET", err);
  }
}

export async function PATCH(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Patch.safeParse(await req.json().catch(() => null));
  if (!p.success) {
    const i = p.error.issues[0];
    return Response.json({ error: i?.code === "unrecognized_keys" ? `Kolom tidak dikenal: ${i.keys.join(", ")}.` : i?.message ?? "Data tidak valid." }, { status: 400 });
  }
  const { kodes, ...patch } = p.data;
  if (Object.keys(patch).length === 0) return Response.json({ error: "Tidak ada yang diubah." }, { status: 400 });
  try {
    return Response.json(await updateFisik(kodes, patch, user.username));
  } catch (err) {
    if (err instanceof FisikError) return Response.json({ error: err.message }, { status: err.status });
    return serverError("fisik PATCH", err);
  }
}
