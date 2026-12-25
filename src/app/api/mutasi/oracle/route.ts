import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { EksporError, batalEkspor, buatEkspor, isiEkspor, riwayatEkspor, ulangEkspor } from "@/server/modules/mutasi/oracle-ekspor";

// /api/mutasi/oracle — CSV TEMPLATE_ASSIGNMENT Oracle (12a)
//   GET                       → { ekspor: [...], dat_terakhir }          riwayat file + status item terhadap DAT
//   GET ?unduh=<id>           → file CSV (unduh ulang — upload lagi = pengajuan mutasi baru di Oracle)
//   POST { aksi: "buat", rows: [{ item_id, serial_number, new_toko, new_dept, new_sub_dept }] } → { id, nama_file, isi, jumlah }
//   POST { aksi: "batal", id } → { nama_file, dilepas, sudah_termutasi }  (hanya untuk file yang belum diupload)
//   POST { aksi: "ulang", id } → { jumlah }  (12b: item yang masih di CGA setelah DAT terbaru kembali ke antrean)
const Baris = z.object({
  item_id: z.uuid("Item tidak valid."),
  serial_number: z.string().max(20), new_toko: z.string().max(10), new_dept: z.string().max(10), new_sub_dept: z.string().max(16),
}).strict();
const Aksi = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("buat"), rows: z.array(Baris).min(1, "Pilih minimal 1 item.").max(2000) }).strict(),
  z.object({ aksi: z.literal("batal"), id: z.uuid() }).strict(),
  z.object({ aksi: z.literal("ulang"), id: z.uuid() }).strict(),
]);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const id = new URL(req.url).searchParams.get("unduh");
    if (id !== null) {
      const f = await isiEkspor(id);
      if (!f) return Response.json({ error: "File tidak ditemukan." }, { status: 404 });
      return new Response(f.isi, { headers: {
        "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${f.nama_file}"`, "Cache-Control": "no-store",
      } });
    }
    return Response.json(await riwayatEkspor(), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("mutasi/oracle GET", err);
  }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Aksi.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  try {
    if (p.data.aksi === "buat") return Response.json(await buatEkspor(p.data.rows, user.username));
    if (p.data.aksi === "ulang") return Response.json(await ulangEkspor(p.data.id, user.username));
    return Response.json(await batalEkspor(p.data.id, user.username));
  } catch (err) {
    if (err instanceof EksporError) return Response.json({ error: err.message, ...(err.extra ?? {}) }, { status: err.status });
    return serverError("mutasi/oracle POST", err);
  }
}
