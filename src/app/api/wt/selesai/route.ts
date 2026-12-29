import { AntrianWTError } from "@/server/modules/sj/antrian-wt";
import { selesaiTugasWT } from "@/server/modules/sj/wt-tugas";

// GET /api/wt/selesai?token=…&nomor=SJ-000575/GA/G801/XII/2026&cb=nama — JSONP (tahap 11d) dari bookmarklet setelah
// Submit di Web Tracking: nomor SJ WT dicatat ke item paket tiket itu (Mutasi WT tercentang). Publik di proxy; otorisasi =
// token tiket (acak 192-bit, dibuat user SmartWMS yang login). Membalas cb({ nomor, jumlah }) atau cb({ error }).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cb = u.searchParams.get("cb") ?? "";
  if (!/^[A-Za-z_$][\w$]{0,40}$/.test(cb)) return new Response("// cb tidak valid", { status: 400, headers: { "Content-Type": "application/javascript" } });
  const js = (body: unknown) => new Response(`${cb}(${JSON.stringify(body)});`, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
  try {
    // 11i: &kode=K1,K2 — kode yang benar-benar terkirim (opsional; bookmarklet lama tidak mengirimnya)
    const kode = (u.searchParams.get("kode") ?? "").split(",").map((k) => k.trim()).filter((k) => /^[A-Za-z0-9.\-]{3,30}$/.test(k)).slice(0, 40);
    return js(await selesaiTugasWT(u.searchParams.get("token") ?? "", u.searchParams.get("nomor") ?? "", kode.length ? kode : undefined));
  } catch (err) {
    if (err instanceof AntrianWTError) return js({ error: err.message });
    return js({ error: "SmartWMS gagal mencatat nomor." });
  }
}
