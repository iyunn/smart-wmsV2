import { bacaTugasWT } from "@/server/modules/sj/wt-tugas";

// GET /api/wt/paket?token=…&cb=nama — JSONP untuk bookmarklet di halaman Web Tracking (beda origin, tanpa cookie
// SmartWMS → tidak bisa fetch biasa). Publik di proxy; otorisasi = token acak 192-bit berumur 2 jam (wt_tugas).
// Selalu membalas JavaScript: cb({...isian}) atau cb({ error }).
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cb = u.searchParams.get("cb") ?? "";
  const js = (body: unknown, status = 200) =>
    new Response(`${cb}(${JSON.stringify(body)});`, {
      status, headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  if (!/^[A-Za-z_$][\w$]{0,40}$/.test(cb)) return new Response("// cb tidak valid", { status: 400, headers: { "Content-Type": "application/javascript" } });
  try {
    const p = await bacaTugasWT(u.searchParams.get("token") ?? "");
    if (!p) return js({ error: "Kode paket tidak dikenal atau sudah kedaluwarsa (2 jam). Klik lagi \"Isi di Web Tracking\" di SmartWMS." }, 200);
    return js(p);
  } catch {
    return js({ error: "SmartWMS gagal membaca paket." }, 200);
  }
}
