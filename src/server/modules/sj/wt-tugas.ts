import "server-only";
import { randomBytes } from "node:crypto";
import { db } from "@/server/db";
import { WT_DIKIRIM_DARI, WT_TIPE_MUTASI, WT_URL_BAWAAN, type WTPayload } from "@/lib/webTracking";
import { antrianWT, AntrianWTError, catatNomorWT } from "@/server/modules/sj/antrian-wt";
import { normalisasiNomorWT } from "@/lib/antrianWT";

// Tiket pengisian form Web Tracking (0019). Dibuat dari paket Antrian SJ WT; dibaca bookmarklet lewat JSONP
// /api/wt/paket?token=… (halaman WT tidak membawa cookie SmartWMS, jadi token = otorisasinya). Berumur 2 jam.

const UMUR_MS = 2 * 60 * 60 * 1000;
export const wtUrl = () => process.env.WT_URL?.trim() || WT_URL_BAWAAN;

export async function siapkanTugasWT(paketKey: string, by: string) {
  const { paket } = await antrianWT();
  const p = paket.find((x) => x.key === paketKey);
  if (!p) throw new AntrianWTError("Paket sudah berubah (mungkin sudah dicatat / ada item baru). Muat ulang halaman.", 409);
  const dari = p.dikirim_dari as keyof typeof WT_DIKIRIM_DARI;
  const payload: WTPayload = {
    versi: 1,
    judul: `${p.tujuan_nama || p.tujuan_kode} · ${p.pembawa.teks || "—"} · ${p.items.length} item`,
    tipe: WT_TIPE_MUTASI.value,
    dikirim_dari: WT_DIKIRIM_DARI[dari], dikirim_dari_label: dari,
    kode: p.items.map((i) => i.kode_asset),
    dikirim_ke: p.dikirim_ke, toko: p.toko,
    dibawa_oleh: p.pembawa.dibawa_oleh, nik: p.pembawa.nik, nama: p.pembawa.nama.replace(/\d/g, "").trim(),
    item_ids: p.items.map((i) => i.item_id),
  };
  const token = randomBytes(24).toString("base64url");
  await db.deleteFrom("wt_tugas").where("kedaluwarsa_at", "<", new Date()).execute();
  await db.insertInto("wt_tugas").values({
    token, payload: JSON.stringify(payload), dibuat_oleh: by, kedaluwarsa_at: new Date(Date.now() + UMUR_MS),
  }).execute();
  return { token, wt_url: wtUrl(), payload };
}

export async function bacaTugasWT(token: string): Promise<WTPayload | null> {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
  const r = await db.selectFrom("wt_tugas").select(["payload", "kedaluwarsa_at"]).where("token", "=", token).executeTakeFirst();
  if (!r || new Date(r.kedaluwarsa_at as unknown as string) < new Date()) return null;
  await db.updateTable("wt_tugas").set({ dipakai_at: new Date() }).where("token", "=", token).execute();
  return (typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload) as WTPayload;
}

/** Batas pencatatan otomatis setelah tiket dibuat (Submit bisa saja dilakukan agak lama setelah form terisi). */
const BATAS_CATAT_MS = 12 * 60 * 60 * 1000;

/**
 * Tahap 11d — dipanggil bookmarklet setelah Submit berhasil (nomor dibaca dari reportsTemp/SJ-…pdf):
 * nomor SJ WT dicatat ke item paket (sama dengan "Catat nomor" manual → Mutasi WT tercentang).
 * Idempoten untuk nomor yang sama; tiket yang sudah mencatat nomor lain ditolak.
 */
export async function selesaiTugasWT(token: string, nomorMasuk: string) {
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
  const r = await catatNomorWT(p.item_ids, nomor, `${t.dibuat_oleh} (otomatis WT)`);
  await db.updateTable("wt_tugas").set({ nomor, selesai_at: new Date() }).where("token", "=", token).execute();
  return r;
}
