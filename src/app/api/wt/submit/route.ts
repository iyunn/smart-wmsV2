import { AntrianWTError } from "@/server/modules/sj/antrian-wt";
import { submitTugasWT } from "@/server/modules/sj/wt-tugas";

// GET /api/wt/submit?token=…&cb=nama — JSONP (tahap 11f) dari bookmarklet tepat saat tombol Submit Web Tracking ditekan.
// Mencatat submit_at/submit_n di tiket → bila nomor SJ WT tak kunjung tercatat (loading macet / halaman di-refresh),
// SmartWMS memperingatkan sebelum paket yang sama diisi ulang. Publik di proxy; otorisasi = token tiket.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cb = u.searchParams.get("cb") ?? "";
  if (!/^[A-Za-z_$][\w$]{0,40}$/.test(cb)) return new Response("// cb tidak valid", { status: 400, headers: { "Content-Type": "application/javascript" } });
  const js = (body: unknown) => new Response(`${cb}(${JSON.stringify(body)});`, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
  try {
    return js(await submitTugasWT(u.searchParams.get("token") ?? ""));
  } catch (err) {
    if (err instanceof AntrianWTError) return js({ error: err.message });
    return js({ error: "SmartWMS gagal mencatat Submit." });
  }
}
