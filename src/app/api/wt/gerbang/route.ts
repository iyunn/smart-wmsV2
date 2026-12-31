import { gerbangSubmitWT } from "@/server/modules/sj/wt-tugas";

// GET /api/wt/gerbang?token=…&cb=nama — JSONP (tahap 11l) GERBANG SUBMIT: bookmarklet menahan klik Submit Web Tracking
// sampai SmartWMS menjawab cb({ ok: true }) — kode belum tercatat di SJ WT, belum di-Submit dari tab / PC lain — lalu
// mencatat submit_at (pengganti /api/wt/submit yang dipanggil tanpa menunggu). Publik di proxy; otorisasi = token tiket.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cb = u.searchParams.get("cb") ?? "";
  if (!/^[A-Za-z_$][\w$]{0,40}$/.test(cb)) return new Response("// cb tidak valid", { status: 400, headers: { "Content-Type": "application/javascript" } });
  const js = (body: unknown) => new Response(`${cb}(${JSON.stringify(body)});`, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
  try {
    return js(await gerbangSubmitWT(u.searchParams.get("token") ?? ""));
  } catch {
    return js({ ok: false, error: "SmartWMS gagal memeriksa paket — Submit dibatalkan supaya aman. Coba klik Submit lagi." });
  }
}
