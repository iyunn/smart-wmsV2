import { CekWTError, ambilCek, simpanHasilCek } from "@/server/modules/sj/wt-cek";

// GET /api/wt/cek?aksi=ambil|hasil&token=cek_…&cb=nama — JSONP (tahap 15a) dari bookmarklet di tab Web Tracking:
//   ambil → cb({ judul, total, sisa: [kode …] })         kode yang belum selesai dicek
//   hasil → &kode=…&s=ok|tidak_ada|gagal&d=deskripsi&l=lokasi&h=[[tgl,no,ket,dari,ke] …]&p=pesan → cb({ ok, status, sisa })
// Publik di proxy; otorisasi = token cek (acak 192-bit, dibuat user SmartWMS yang login, berlaku 24 jam). Hanya MEMBACA WT.
export async function GET(req: Request) {
  const u = new URL(req.url);
  const cb = u.searchParams.get("cb") ?? "";
  if (!/^[A-Za-z_$][\w$]{0,40}$/.test(cb)) return new Response("// cb tidak valid", { status: 400, headers: { "Content-Type": "application/javascript" } });
  const js = (body: unknown) => new Response(`${cb}(${JSON.stringify(body)});`, {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
  const q = (k: string) => u.searchParams.get(k) ?? "";
  try {
    if (q("aksi") === "ambil") return js(await ambilCek(q("token")));
    if (q("aksi") === "hasil") return js(await simpanHasilCek(q("token"), { kode: q("kode"), s: q("s"), d: q("d"), l: q("l"), h: q("h"), p: q("p") }));
    return js({ error: "Aksi tidak dikenal." });
  } catch (err) {
    if (err instanceof CekWTError) return js({ error: err.message });
    return js({ error: "SmartWMS gagal memproses cek." });
  }
}
