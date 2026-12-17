import { requireUser } from "@/server/auth/guard";

// POST /api/process/clear — DIHENTIKAN sejak 9r. Dulu mengosongkan DAT sebelum upload, sehingga
// upload yang putus meninggalkan data setengah. Sekarang DAT diganti sekaligus di
// /api/process/commit. Route dibiarkan ada (410) supaya halaman lama yang masih terbuka di
// browser tidak menghapus data — user cukup memuat ulang halaman.
export async function POST() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  return Response.json(
    { success: false, error: "Versi halaman Upload sudah usang. Muat ulang halaman (F5) lalu upload lagi — DAT lama tidak diubah." },
    { status: 410 },
  );
}
