import "server-only";
import * as XLSX from "xlsx";
import { sql } from "kysely";
import { db } from "@/server/db";
import { bacaLinkSheet, olahJawaban, samarkanLink, urlEksporCsv } from "@/lib/soAs";

// SO Aktiva AS (tahap 14a): link spreadsheet jawaban Gform + "Tarik data" + daftar jawaban.
//
// KERAHASIAAN LINK: spreadsheet ber-akses "siapa saja yang punya link" berisi NIK, nama AS & link foto bukti — link
// itu kuncinya. Maka: hanya di tabel so_as_sumber (database server), tidak pernah dikirim utuh ke browser (hanya
// samaran), tidak masuk log / pesan error (semua error penarikan diterjemahkan ke pesan tanpa URL).

export class SoAsError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

/** Untuk pengujian (mock Google). Produksi: tidak diisi → docs.google.com. */
const dasarGoogle = () => process.env.SO_AS_GOOGLE_BASE?.trim() || "https://docs.google.com";
const BATAS_UKURAN = 40 * 1024 * 1024;
const BATAS_WAKTU_MS = 90_000;

export async function infoSumber() {
  const r = await db.selectFrom("so_as_sumber").selectAll().where("id", "=", 1).executeTakeFirst();
  return r ? { ada: true, samaran: samarkanLink(r.url), diubah_oleh: r.diubah_oleh, diubah_at: r.diubah_at } : { ada: false as const };
}

export async function simpanSumber(link: string, oleh: string) {
  const s = bacaLinkSheet(link);
  if (!s) throw new SoAsError("Bukan link Google Sheets. Tempel link spreadsheet jawaban Gform (https://docs.google.com/spreadsheets/d/…).");
  // simpan bentuk bersih: tanpa parameter lain selain gid
  const url = `https://docs.google.com/spreadsheets/d/${s.id}/edit#gid=${s.gid}`;
  await db.insertInto("so_as_sumber").values({ id: 1, url, diubah_oleh: oleh })
    .onConflict((oc) => oc.column("id").doUpdateSet({ url, diubah_oleh: oleh, diubah_at: sql`now()` })).execute();
  return infoSumber();
}

/** Unduh CSV tab jawaban. Semua kegagalan → SoAsError tanpa URL. */
async function unduhCsv(link: string): Promise<string> {
  const s = bacaLinkSheet(link);
  if (!s) throw new SoAsError("Link tersimpan tidak valid — simpan ulang link spreadsheet.");
  let res: Response;
  try {
    res = await fetch(urlEksporCsv(s.id, s.gid, dasarGoogle()), { redirect: "follow", signal: AbortSignal.timeout(BATAS_WAKTU_MS), cache: "no-store" });
  } catch (e) {
    const nama = (e as Error)?.name;
    throw new SoAsError(nama === "TimeoutError" || nama === "AbortError"
      ? "Google tidak menjawab dalam 90 detik — coba lagi beberapa saat lagi."
      : "Tidak bisa terhubung ke Google dari server SmartWMS — cek koneksi internet PC server.", 502);
  }
  if (res.status === 401 || res.status === 403 || res.status === 404) {
    throw new SoAsError("Spreadsheet tidak bisa dibaca tanpa login — pastikan aksesnya \"Siapa saja yang memiliki link\" (Pelihat) dan link-nya benar.", 502);
  }
  if (!res.ok) throw new SoAsError(`Google menolak permintaan (HTTP ${res.status}) — coba lagi beberapa saat lagi.`, 502);
  const jenis = res.headers.get("content-type") ?? "";
  if (jenis.includes("text/html")) {
    throw new SoAsError("Google meminta login — akses spreadsheet harus \"Siapa saja yang memiliki link\" (Pelihat).", 502);
  }
  const panjang = Number(res.headers.get("content-length") ?? 0);
  if (panjang > BATAS_UKURAN) throw new SoAsError("Spreadsheet terlalu besar (> 40 MB).", 502);
  const teks = await res.text();
  if (teks.length > BATAS_UKURAN) throw new SoAsError("Spreadsheet terlalu besar (> 40 MB).", 502);
  return teks.replace(/^\uFEFF/, "");
}

/** Tarik data: unduh CSV, olah, GANTI seluruh isi so_as_jawaban dalam satu transaksi. */
export async function tarikData(oleh: string) {
  const sumber = await db.selectFrom("so_as_sumber").select("url").where("id", "=", 1).executeTakeFirst();
  if (!sumber) throw new SoAsError("Link spreadsheet belum diisi.");
  const mulai = Date.now();
  try {
    const csv = await unduhCsv(sumber.url);
    let rows: unknown[][];
    try {
      const wb = XLSX.read(csv, { type: "string", raw: true });
      rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: "" });
    } catch { throw new SoAsError("Isi spreadsheet tidak bisa dibaca sebagai tabel."); }
    let hasil;
    try { hasil = olahJawaban(rows); }
    catch (e) { throw new SoAsError(`${(e as Error).message} Pastikan link mengarah ke tab jawaban Gform (tab pertama, atau link yang dibuka saat tab itu aktif).`); }
    const j = hasil.jawaban;
    const ringkasan = {
      jumlah: j.length, urutan_tanggal: hasil.urutan_tanggal, baris_kosong: hasil.dilewati_kosong, baris_tanpa_cap_waktu: hasil.dilewati_tanpa_cap,
      gform: j.filter((x) => x.sumber === "gform").length, edp: j.filter((x) => x.sumber === "edp").length,
      tidak_sah: j.filter((x) => !x.sah).length, kolom_tanda: hasil.kolom_tanda !== null,
      kode_toko_tak_terbaca: j.filter((x) => x.sumber === "gform" && !x.kdtk).length, periode_tak_terbaca: j.filter((x) => !x.periode).length,
      tanggal_tak_terbaca: j.filter((x) => !x.tanggal_so).length, durasi_ms: 0,
    };
    await db.transaction().execute(async (trx) => {
      // DELETE, bukan TRUNCATE: role aplikasi di server hanya punya select/insert/update/delete (setup-db.sql)
      await trx.deleteFrom("so_as_jawaban").execute();
      for (let i = 0; i < j.length; i += 1000) {
        await trx.insertInto("so_as_jawaban").values(j.slice(i, i + 1000).map((x) => ({ ...x }))).execute();
      }
      ringkasan.durasi_ms = Date.now() - mulai;
      await trx.insertInto("so_as_tarik").values({ oleh, status: "berhasil", jumlah: j.length, selesai_at: sql`now()`, ringkasan: JSON.stringify(ringkasan) }).execute();
    });
    return ringkasan;
  } catch (e) {
    const pesan = e instanceof SoAsError ? e.message : "Gagal menyimpan hasil tarikan.";
    if (!(e instanceof SoAsError)) console.error("[so-as tarik]", (e as Error)?.message);   // tanpa URL
    await db.insertInto("so_as_tarik").values({ oleh, status: "gagal", pesan, selesai_at: sql`now()` }).execute().catch(() => {});
    throw e instanceof SoAsError ? e : new SoAsError(pesan, 500);
  }
}

export async function tarikTerakhir() {
  return (await db.selectFrom("so_as_tarik").selectAll().orderBy("id", "desc").limit(1).executeTakeFirst()) ?? null;
}

/** Daftar periode yang ada di jawaban (terbaru dulu) + jumlah. */
export async function daftarPeriode() {
  const r = await sql<{ periode: string; teks: string; n: number; edp: number }>`
    select periode, max(periode_teks) filter (where sumber = 'gform') as teks,
           count(*) filter (where sumber = 'gform')::int as n, count(*) filter (where sumber = 'edp')::int as edp
    from so_as_jawaban where periode is not null group by periode order by periode desc`.execute(db);
  return r.rows;
}

export async function jawabanPeriode(periode: string | null) {
  let q = db.selectFrom("so_as_jawaban").selectAll().orderBy("cap_waktu", "desc").orderBy("baris", "desc");
  q = periode ? q.where("periode", "=", periode) : q.where("periode", "is", null);
  return q.limit(5000).execute();
}
