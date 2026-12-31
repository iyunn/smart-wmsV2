import "server-only";
import { randomBytes } from "node:crypto";
import { sql } from "kysely";
import { db } from "@/server/db";
import { analisaDobel, type BarisWT } from "@/lib/wtDobel";
import { wtUrl } from "./wt-tugas";

// Tahap 15a — Cek SJ Web Tracking dobel (permintaan user 31 Des). Satu cek = daftar kode aset dari
//   • Antrian SJ WT: kode di tiket pengisian WT yang Submit-nya pernah ditekan (SJ dibuat lewat fitur SmartWMS), atau
//   • upload Excel 1 kolom (SJ yang dibuat di luar Antrian).
// Bookmarklet di tab Web Tracking membaca WT → Laporan → Detail Alat per kode (hanya membaca laporan) dan mengirim
// History Alat ke /api/wt/cek; SmartWMS menilai dobel (src/lib/wtDobel.ts) dan menyimpan hasilnya sebagai riwayat.

export class CekWTError extends Error { constructor(m: string, public status = 400) { super(m); } }
const BERLAKU_MS = 24 * 3600_000;
const MAKS_KODE = 2000;
const MAKS_BARIS = 80;   // baris History Alat terbaru yang dinilai per kode
export const FINAL = ["aman", "dobel", "tidak_ada"] as const;

/** URL halaman Laporan Detail Peralatan WT (dari WT_URL …/suratjalan). */
export const wtDetailUrl = () => { try { return new URL("/EDPDetailReport", wtUrl()).toString(); } catch { return wtUrl(); } };

const tglWib = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00+07:00`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

/** Kode di tiket Antrian SJ WT yang Submit-nya pernah ditekan, tanggal Submit (WIB) dalam rentang. */
async function kodeAntrian(dari: string, sampai: string, belumDicek: boolean): Promise<{ kode: string; submit_at: string }[]> {
  if (!tglWib(dari) || !tglWib(sampai) || dari > sampai) throw new CekWTError("Rentang tanggal tidak valid.");
  const r = await sql<{ kode: string; submit_at: string }>`
    with k as (
      select upper(trim(x.kode)) as kode, max(t.submit_at) as submit_at
      from wt_tugas t cross join lateral jsonb_array_elements_text(t.payload->'kode') as x(kode)
      where t.submit_at is not null
        and t.submit_at >= ${`${dari}T00:00:00+07:00`}::timestamptz and t.submit_at < (${`${sampai}T00:00:00+07:00`}::timestamptz + interval '1 day')
        and trim(x.kode) <> ''
      group by 1
    )
    select k.kode, k.submit_at::text as submit_at from k
    where not ${belumDicek} or not exists (
      select 1 from wt_cek_kode c where c.kode = k.kode and c.status in ('aman', 'dobel', 'tidak_ada') and c.dicek_at > k.submit_at)
    order by k.submit_at, k.kode`.execute(db);
  return r.rows;
}

export async function kandidatAntrian(dari: string, sampai: string) {
  const [semua, belum] = await Promise.all([kodeAntrian(dari, sampai, false), kodeAntrian(dari, sampai, true)]);
  return { jumlah: semua.length, belum_dicek: belum.length };
}

async function buat(sumber: "antrian" | "excel", kode: string[], keterangan: string, by: string) {
  if (!kode.length) throw new CekWTError(sumber === "antrian" ? "Tidak ada kode untuk dicek pada rentang ini." : "Tidak ada kode aset yang terbaca dari file.");
  if (kode.length > MAKS_KODE) throw new CekWTError(`Maksimal ${MAKS_KODE.toLocaleString("id-ID")} kode sekali cek (terbaca ${kode.length.toLocaleString("id-ID")}).`);
  const token = "cek_" + randomBytes(24).toString("base64url");
  return db.transaction().execute(async (trx) => {
    const c = await trx.insertInto("wt_cek").values({
      token, sumber, keterangan: keterangan.slice(0, 200), total: kode.length, dibuat_oleh: by, kedaluwarsa_at: new Date(Date.now() + BERLAKU_MS),
    }).returning("id").executeTakeFirstOrThrow();
    for (let i = 0; i < kode.length; i += 1000) {
      await trx.insertInto("wt_cek_kode").values(kode.slice(i, i + 1000).map((k, j) => ({ cek_id: c.id, kode: k, urutan: i + j }))).execute();
    }
    return { id: c.id, token, wt_url: wtDetailUrl() };
  });
}

export async function buatCekAntrian(dari: string, sampai: string, belumDicek: boolean, by: string) {
  const k = await kodeAntrian(dari, sampai, belumDicek);
  return buat("antrian", k.map((x) => x.kode), `Antrian SJ WT ${dari} s/d ${sampai}${belumDicek ? " · belum pernah dicek" : ""}`, by);
}
export async function buatCekExcel(kode: string[], namaFile: string, by: string) {
  const bersih = [...new Set(kode.map((k) => k.replace(/\s+/g, "").toUpperCase()).filter((k) => /^[A-Z]\d{2}\.\d{6}$/.test(k)))];
  return buat("excel", bersih, namaFile.trim() || "Upload Excel", by);
}

export async function daftarCek() {
  const r = await sql<{ id: string; sumber: string; keterangan: string; total: number; dibuat_oleh: string; dibuat_at: string; selesai_at: string | null; kedaluwarsa_at: string;
    aman: number; dobel: number; tidak_ada: number; gagal: number; antre: number }>`
    select c.id, c.sumber, c.keterangan, c.total, c.dibuat_oleh, c.dibuat_at, c.selesai_at, c.kedaluwarsa_at,
      count(*) filter (where k.status = 'aman')::int as aman, count(*) filter (where k.status = 'dobel')::int as dobel,
      count(*) filter (where k.status = 'tidak_ada')::int as tidak_ada, count(*) filter (where k.status = 'gagal')::int as gagal,
      count(*) filter (where k.status = 'antre')::int as antre
    from wt_cek c left join wt_cek_kode k on k.cek_id = c.id
    group by c.id order by c.dibuat_at desc limit 50`.execute(db);
  return r.rows.map((x) => ({ ...x, dibuat_at: new Date(x.dibuat_at).toISOString(), selesai_at: x.selesai_at ? new Date(x.selesai_at).toISOString() : null,
    kedaluwarsa_at: new Date(x.kedaluwarsa_at).toISOString() }));
}

export async function detailCek(id: string) {
  const c = await db.selectFrom("wt_cek").selectAll().where("id", "=", id).executeTakeFirst();
  if (!c) throw new CekWTError("Riwayat cek tidak ditemukan.", 404);
  const kode = await db.selectFrom("wt_cek_kode").select(["kode", "urutan", "status", "deskripsi", "lokasi", "grup", "riwayat", "pesan", "dicek_at"])
    .where("cek_id", "=", id).orderBy("urutan").execute();
  const { token, ...info } = c;
  // token tetap diberikan selama berlaku & masih ada kode belum dicek / gagal (bisa dilanjutkan / diulang)
  const aktif = new Date(c.kedaluwarsa_at as unknown as string).getTime() > Date.now() && kode.some((k) => k.status === "antre" || k.status === "gagal");
  return { cek: { ...info, token: aktif ? token : null, wt_url: wtDetailUrl() }, kode };
}

// ── Dipanggil bookmarklet (JSONP, otorisasi = token cek) ────────────────────────────────────────────────
async function cekDariToken(token: string) {
  if (!/^cek_[A-Za-z0-9_-]{32}$/.test(token)) throw new CekWTError("Kode cek tidak dikenal.", 404);
  const c = await db.selectFrom("wt_cek").selectAll().where("token", "=", token).executeTakeFirst();
  if (!c) throw new CekWTError("Kode cek tidak dikenal — buat ulang dari SmartWMS (Cek SJ WT Dobel).", 404);
  if (new Date(c.kedaluwarsa_at as unknown as string).getTime() < Date.now()) throw new CekWTError("Kode cek sudah kedaluwarsa (24 jam) — buat cek baru dari SmartWMS.", 410);
  return c;
}

/** Kode yang belum selesai dicek (antre / gagal) — bookmarklet melanjutkan dari sini bila sempat terputus. */
export async function ambilCek(token: string) {
  const c = await cekDariToken(token);
  const sisa = await db.selectFrom("wt_cek_kode").select("kode").where("cek_id", "=", c.id).where("status", "in", ["antre", "gagal"]).orderBy("urutan").execute();
  return { judul: `Cek SJ WT dobel · ${c.keterangan}`, total: c.total, sisa: sisa.map((x) => x.kode) };
}

export interface HasilBookmarklet { kode: string; s: string; d?: string; l?: string; h?: string; p?: string }
export async function simpanHasilCek(token: string, x: HasilBookmarklet) {
  const c = await cekDariToken(token);
  const kode = String(x.kode ?? "").trim().toUpperCase();
  const ada = await db.selectFrom("wt_cek_kode").select("status").where("cek_id", "=", c.id).where("kode", "=", kode).executeTakeFirst();
  if (!ada) throw new CekWTError(`Kode ${kode} tidak ada di daftar cek ini.`, 404);
  const teks = (v: unknown, n: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);
  let isi: { status: string; deskripsi?: string; lokasi?: string; grup?: string | null; riwayat?: string | null; pesan?: string };
  if (x.s === "ok") {
    let baris: BarisWT[];
    try {
      const v = JSON.parse(String(x.h ?? "[]"));
      if (!Array.isArray(v)) throw new Error();
      baris = v.slice(0, MAKS_BARIS).map((b) => {
        if (!Array.isArray(b)) throw new Error();
        return [0, 1, 2, 3, 4].map((i) => teks(b[i], 120)) as BarisWT;
      });
    } catch { throw new CekWTError("Data History Alat tidak terbaca."); }
    const a = analisaDobel(baris);
    isi = { status: a.status, deskripsi: teks(x.d, 200), lokasi: teks(x.l, 40), grup: JSON.stringify(a.grup), riwayat: JSON.stringify(a.riwayat), pesan: "" };
  } else if (x.s === "tidak_ada") {
    isi = { status: "tidak_ada", grup: null, riwayat: null, pesan: "Kode tidak ditemukan di Web Tracking (Detail Alat)." };
  } else {
    isi = { status: "gagal", pesan: teks(x.p, 300) || "Gagal membaca Web Tracking." };
  }
  await db.updateTable("wt_cek_kode").set({ ...isi, dicek_at: new Date() }).where("cek_id", "=", c.id).where("kode", "=", kode).execute();
  // ringkasan seluruh cek (bukan hanya putaran bookmarklet ini — cek bisa dilanjutkan beberapa kali)
  const n = await sql<{ status: string; n: number }>`select status, count(*)::int as n from wt_cek_kode where cek_id = ${c.id} group by status`.execute(db);
  const total = Object.fromEntries(n.rows.map((r) => [r.status, r.n])) as Record<string, number>;
  if (!total.antre) await db.updateTable("wt_cek").set({ selesai_at: new Date() }).where("id", "=", c.id).where("selesai_at", "is", null).execute();
  return { ok: true, status: isi.status, sisa: total.antre ?? 0,
    total: { dobel: total.dobel ?? 0, aman: total.aman ?? 0, tidak_ada: total.tidak_ada ?? 0, gagal: total.gagal ?? 0 } };
}
