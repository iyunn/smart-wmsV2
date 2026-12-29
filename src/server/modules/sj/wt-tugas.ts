import "server-only";
import { randomBytes } from "node:crypto";
import { sql } from "kysely";
import { db } from "@/server/db";
import { WT_DIKIRIM_DARI, WT_TIPE_MUTASI, WT_URL_BAWAAN, keteranganWT, type WTPayload } from "@/lib/webTracking";
import { antrianWT, AntrianWTError, catatNomorWT } from "@/server/modules/sj/antrian-wt";
import { normalisasiNomorWT } from "@/lib/antrianWT";

// Tiket pengisian form Web Tracking (0019). Dibuat dari paket Antrian SJ WT; dibaca bookmarklet lewat JSONP
// /api/wt/paket?token=… (halaman WT tidak membawa cookie SmartWMS, jadi token = otorisasinya). Berumur 2 jam.

const UMUR_MS = 2 * 60 * 60 * 1000;
const SIMPAN_MS = 7 * 24 * 60 * 60 * 1000;

export interface SubmitTertunda { oleh: string; submit_at: string; submit_n: number }

/**
 * 11f — Submit yang sudah ditekan untuk item-item ini tetapi nomornya belum tercatat (loading macet, halaman di-refresh,
 * bookmarklet ditutup). SJ WT mungkin SUDAH terbentuk → user harus cek Web Tracking dulu sebelum mengisi ulang.
 */
export async function submitTertunda(itemIds: string[]): Promise<SubmitTertunda | null> {
  if (!itemIds.length) return null;
  const r = await sql<{ oleh: string; submit_at: string; submit_n: number }>`
    select dibuat_oleh as oleh, submit_at, submit_n from wt_tugas
    where submit_at is not null and nomor is null and (payload->'item_ids') ?| ${sql.val(itemIds)}::text[]
    order by submit_at desc limit 1`.execute(db);
  const x = r.rows[0];
  return x ? { oleh: x.oleh, submit_at: new Date(x.submit_at).toISOString(), submit_n: Number(x.submit_n) } : null;
}

/** 11f — dipanggil bookmarklet tepat saat Submit WT ditekan (sebelum WT menjawab). */
export async function submitTugasWT(token: string) {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) throw new AntrianWTError("Kode paket tidak dikenal.", 404);
  const r = await db.updateTable("wt_tugas").set((eb) => ({ submit_at: new Date(), submit_n: eb("submit_n", "+", 1) }))
    .where("token", "=", token).returning(["submit_n"]).executeTakeFirst();
  if (!r) throw new AntrianWTError("Kode paket tidak dikenal.", 404);
  return { submit_n: Number(r.submit_n) };
}
export const wtUrl = () => process.env.WT_URL?.trim() || WT_URL_BAWAAN;

export async function siapkanTugasWT(paketKey: string, by: string) {
  const { paket } = await antrianWT();
  const p = paket.find((x) => x.key === paketKey);
  if (!p) throw new AntrianWTError("Paket sudah berubah (mungkin sudah dicatat / ada item baru). Muat ulang halaman.", 409);
  const dari = p.dikirim_dari as keyof typeof WT_DIKIRIM_DARI;
  // 11h: keterangan item SJ apa adanya (kosong dibiarkan kosong) → kolom keterangan per baris di WT
  const ket = p.items.map((i) => keteranganWT(i.keterangan));
  const payload: WTPayload = {
    versi: 1,
    judul: `${p.tujuan_nama || p.tujuan_kode} · ${p.pembawa.teks || "—"} · ${p.items.length} item · ${p.no_sj}`,
    tipe: WT_TIPE_MUTASI.value,
    dikirim_dari: WT_DIKIRIM_DARI[dari], dikirim_dari_label: dari,
    kode: p.items.map((i) => i.kode_asset),
    dikirim_ke: p.dikirim_ke, toko: p.toko,
    dibawa_oleh: p.pembawa.dibawa_oleh, nik: p.pembawa.nik, nama: p.pembawa.nama.replace(/\d/g, "").trim(),
    item_ids: p.items.map((i) => i.item_id),
    keterangan: ket.map((k) => k.teks),
    keterangan_terpotong: p.items.filter((_, n) => ket[n].terpotong).map((i) => i.kode_asset),
  };
  const token = randomBytes(24).toString("base64url");
  // 11f: tiket lama disimpan 7 hari (bukan dihapus saat kedaluwarsa) supaya jejak "Submit sudah ditekan" tetap ada.
  await db.deleteFrom("wt_tugas").where("dibuat_at", "<", new Date(Date.now() - SIMPAN_MS)).execute();
  await db.insertInto("wt_tugas").values({
    token, payload: JSON.stringify(payload), dibuat_oleh: by, kedaluwarsa_at: new Date(Date.now() + UMUR_MS),
  }).execute();
  return { token, wt_url: wtUrl(), payload };
}

export async function bacaTugasWT(token: string): Promise<(WTPayload & { submit_tertunda: SubmitTertunda | null; nomor: string | null }) | null> {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
  const r = await db.selectFrom("wt_tugas").select(["payload", "kedaluwarsa_at", "nomor"]).where("token", "=", token).executeTakeFirst();
  if (!r || new Date(r.kedaluwarsa_at as unknown as string) < new Date()) return null;
  await db.updateTable("wt_tugas").set({ dipakai_at: new Date() }).where("token", "=", token).execute();
  const p = (typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload) as WTPayload;
  return { ...p, nomor: r.nomor ?? null, submit_tertunda: await submitTertunda(p.item_ids) };
}

/** Batas pencatatan otomatis setelah tiket dibuat (Submit bisa saja dilakukan agak lama setelah form terisi). */
const BATAS_CATAT_MS = 12 * 60 * 60 * 1000;

/**
 * Tahap 11d — dipanggil bookmarklet setelah Submit berhasil (nomor dibaca dari reportsTemp/SJ-…pdf):
 * nomor SJ WT dicatat ke item paket (sama dengan "Catat nomor" manual → Mutasi WT tercentang).
 * Idempoten untuk nomor yang sama; tiket yang sudah mencatat nomor lain ditolak.
 */
/**
 * @param kodeTerkirim 11i: kode yang BENAR-BENAR ada di Daftar List Alat saat Submit (dibaca bookmarklet). Bila diberikan,
 *   nomor hanya dicatat ke item paket dengan kode itu — item paket yang tidak ikut terkirim tetap di antrean.
 */
export async function selesaiTugasWT(token: string, nomorMasuk: string, kodeTerkirim?: string[]) {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) throw new AntrianWTError("Kode paket tidak dikenal.", 404);
  const nomor = normalisasiNomorWT(nomorMasuk);
  if (!nomor) throw new AntrianWTError("Format nomor SJ Web Tracking tidak dikenal.");
  const t = await db.selectFrom("wt_tugas").selectAll().where("token", "=", token).executeTakeFirst();
  if (!t) throw new AntrianWTError("Kode paket tidak dikenal.", 404);
  if (Date.now() - new Date(t.dibuat_at as unknown as string).getTime() > BATAS_CATAT_MS) {
    throw new AntrianWTError("Kode paket sudah terlalu lama — catat nomornya manual di Antrian SJ WT.", 410);
  }
  if (t.nomor && t.nomor !== nomor) throw new AntrianWTError(`Paket ini sudah tercatat dengan nomor ${t.nomor}.`, 409);
  const p = (typeof t.payload === "string" ? JSON.parse(t.payload) : t.payload) as WTPayload;
  let ids = p.item_ids;
  if (kodeTerkirim && kodeTerkirim.length) {
    const set = new Set(kodeTerkirim.map((k) => k.trim().toUpperCase()));
    ids = p.item_ids.filter((_, i) => set.has(String(p.kode[i] ?? "").trim().toUpperCase()));
    if (!ids.length) throw new AntrianWTError("Tidak ada kode paket ini di SJ yang terkirim — catat manual di Antrian SJ WT.", 409);
  }
  const r = await catatNomorWT(ids, nomor, `${t.dibuat_oleh} (otomatis WT)`);
  await db.updateTable("wt_tugas").set({ nomor, selesai_at: new Date() }).where("token", "=", token).execute();
  return r;
}
