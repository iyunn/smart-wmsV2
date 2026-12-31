import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { AntrianWTError, antrianWT, catatNomorWT, setTujuanWT } from "@/server/modules/sj/antrian-wt";
import { sedangDiisi, siapkanTugasWT, submitTertunda, wtUrl } from "@/server/modules/sj/wt-tugas";

// /api/sj/antrian-wt — Antrian SJ Web Tracking (11b).
//   GET                                          → { paket, perlu_tujuan, riwayat, total_item }
//   POST { aksi: "catat", item_ids, nomor }      → { nomor, jumlah }   (Mutasi WT tercentang)
//   POST { aksi: "tujuan", item_ids, kode }      → { diubah }          (SJ TOKO TERLAMPIR)
//   POST { aksi: "siapkan", paket_key }          → { token, wt_url, payload }  (tiket bookmarklet WT, 11c)
const IDS = z.array(z.uuid("Item tidak valid.")).min(1, "Pilih item.").max(500);
const Aksi = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("catat"), item_ids: IDS, nomor: z.string().max(80) }).strict(),
  z.object({ aksi: z.literal("tujuan"), item_ids: IDS, kode: z.string().max(20) }).strict(),
  z.object({ aksi: z.literal("siapkan"), paket_key: z.string().min(1).max(400) }).strict(),
]);

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const a = await antrianWT();
    // 11f: tandai paket yang Submit-nya sudah ditekan tapi nomornya belum tercatat
    // 11l: tandai paket yang sedang dibuka di Web Tracking (tab / PC / admin lain) supaya tidak dibuka dua kali
    const paket = await Promise.all(a.paket.map(async (p) => {
      const ids = p.items.map((i) => i.item_id);
      return { ...p, submit_tertunda: await submitTertunda(ids), sedang_diisi: await sedangDiisi(ids) };
    }));
    return Response.json({ ...a, paket, wt_url: wtUrl() }, { headers: { "Cache-Control": "no-store" } });
  }
  catch (err) { return serverError("sj/antrian-wt GET", err); }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Aksi.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  const b = p.data;
  try {
    switch (b.aksi) {
      case "catat": return Response.json(await catatNomorWT(b.item_ids, b.nomor, user.username));
      case "tujuan": return Response.json(await setTujuanWT(b.item_ids, b.kode));
      case "siapkan": return Response.json(await siapkanTugasWT(b.paket_key, user.username));
    }
  } catch (err) {
    if (err instanceof AntrianWTError) return Response.json({ error: err.message }, { status: err.status });
    return serverError("sj/antrian-wt POST", err);
  }
}
