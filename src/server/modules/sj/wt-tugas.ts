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

export interface SedangDiisi { oleh: string; dipakai_at: string }
/**
 * 11l — paket sedang dibuka di Web Tracking (bookmarklet sudah membaca tiketnya, belum Submit, belum kedaluwarsa) —
 * bisa dari tab / PC / admin lain. Untuk peringatan di kartu Antrian sebelum paket yang sama dibuka lagi.
 */
export async function sedangDiisi(itemIds: string[]): Promise<SedangDiisi | null> {
  if (!itemIds.length) return null;
  const r = await sql<{ oleh: string; dipakai_at: string }>`
    select dibuat_oleh as oleh, dipakai_at from wt_tugas
    where dipakai_at is not null and submit_at is null and nomor is null and kedaluwarsa_at > now()
      and (payload->'item_ids') ?| ${sql.val(itemIds)}::text[]
    order by dipakai_at desc limit 1`.execute(db);
  const x = r.rows[0];
  return x ? { oleh: x.oleh, dipakai_at: new Date(x.dipakai_at).toISOString() } : null;
}

/** 11l — kode paket yang SUDAH tercatat di SJ WT (dari tiket lain / Catat nomor manual). */
async function kodeTercatat(itemIds: string[]): Promise<{ kode: string; nomor: string }[]> {
  if (!itemIds.length) return [];
  const r = await db.selectFrom("surat_jalan_items").select(["kode_asset", "wt_nomor"])
    .where("id", "in", itemIds).where("wt_nomor", "is not", null).execute();
  return r.map((x) => ({ kode: x.kode_asset ?? "", nomor: x.wt_nomor! }));
}

/**
 * 11l — GERBANG SUBMIT. Dipanggil bookmarklet saat Submit WT diklik; klik ditahan sampai SmartWMS menjawab ok.
 * Atomik: item paket dikunci (FOR UPDATE) → dua tab / PC yang menekan Submit bersamaan dilayani bergantian.
 * Ditolak bila: tiket bernomor / terlalu lama (12 jam) · item sudah tidak ada · ada kode yang sudah tercatat di SJ WT ·
 * tiket LAIN untuk item yang sama sudah menekan Submit SETELAH tiket ini dibuat (nomornya belum tercatat).
 * Submit tiket lain yang terjadi SEBELUM tiket ini dibuat sudah diperingatkan saat membuka paket (dikonfirmasi user).
 * Lolos → submit_at / submit_n tiket ini dicatat (pengganti /api/wt/submit).
 */
export async function gerbangSubmitWT(token: string): Promise<{ ok: true; submit_n: number } | { ok: false; error: string }> {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return { ok: false, error: "Kode paket tidak dikenal." };
  return db.transaction().execute(async (trx) => {
    const t = await trx.selectFrom("wt_tugas").selectAll().where("token", "=", token).forUpdate().executeTakeFirst();
    if (!t) return { ok: false as const, error: "Kode paket tidak dikenal — buka ulang dari SmartWMS (Antrian SJ WT → Isi di Web Tracking)." };
    if (t.nomor) return { ok: false as const, error: `Paket ini sudah tercatat sebagai ${t.nomor} — jangan Submit lagi.` };
    if (Date.now() - new Date(t.dibuat_at as unknown as string).getTime() > BATAS_CATAT_MS) {
      return { ok: false as const, error: "Kode paket sudah lebih dari 12 jam — Tutup, lalu buka ulang dari SmartWMS (Antrian SJ WT → Isi di Web Tracking)." };
    }
    const p = (typeof t.payload === "string" ? JSON.parse(t.payload) : t.payload) as WTPayload;
    const items = await trx.selectFrom("surat_jalan_items").select(["id", "kode_asset", "wt_nomor"])
      .where("id", "in", p.item_ids.length ? p.item_ids : ["00000000-0000-0000-0000-000000000000"]).forUpdate().execute();
    if (items.length !== new Set(p.item_ids).size) {
      return { ok: false as const, error: "Sebagian item paket sudah tidak ada di SmartWMS (SJ diubah / dihapus) — Tutup, muat ulang Antrian SJ WT." };
    }
    const sudah = items.filter((i) => i.wt_nomor);
    if (sudah.length) {
      return { ok: false as const, error: `Sudah tercatat di SJ Web Tracking: ${sudah.map((i) => `${i.kode_asset} (${i.wt_nomor})`).join(", ")} — Submit diblokir supaya tidak dobel.` };
    }
    const lain = await sql<{ oleh: string; submit_at: string }>`
      select dibuat_oleh as oleh, submit_at from wt_tugas
      where token <> ${token} and submit_at is not null and nomor is null and submit_at > ${t.dibuat_at}
        and (payload->'item_ids') ?| ${sql.val(p.item_ids)}::text[]
      order by submit_at desc limit 1`.execute(trx);
    if (lain.rows[0]) {
      const x = lain.rows[0], jam = new Date(x.submit_at).toLocaleTimeString("id-ID", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit" });
      return { ok: false as const, error: `Paket ini sudah di-Submit dari tab / PC lain (${x.oleh}, ${jam}) dan nomornya belum tercatat — Submit diblokir. Cek daftar SJ Web Tracking: bila SJ-nya ada, catat nomornya di SmartWMS; bila memang tidak terbentuk, Tutup lalu buka ulang paket dari SmartWMS.` };
    }
    const r = await trx.updateTable("wt_tugas").set((eb) => ({ submit_at: new Date(), submit_n: eb("submit_n", "+", 1) }))
      .where("token", "=", token).returning(["submit_n"]).executeTakeFirstOrThrow();
    return { ok: true as const, submit_n: Number(r.submit_n) };
  });
}

/** 11f — dipanggil bookmarklet tepat saat Submit WT ditekan (sebelum WT menjawab). 11l: bookmarklet baru memakai gerbangSubmitWT. */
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
  // 31 Des: tiket yang Submit-nya pernah ditekan TIDAK pernah dihapus — itu satu-satunya jejak untuk menelusuri SJ WT dobel
  // (nomor SJ kedua ditolak SmartWMS dan tidak tercatat di item mana pun). Yang dihapus hanya tiket yang tidak pernah di-Submit.
  await db.deleteFrom("wt_tugas").where("dibuat_at", "<", new Date(Date.now() - SIMPAN_MS)).where("submit_at", "is", null).execute();
  await db.insertInto("wt_tugas").values({
    token, payload: JSON.stringify(payload), dibuat_oleh: by, kedaluwarsa_at: new Date(Date.now() + UMUR_MS),
  }).execute();
  return { token, wt_url: wtUrl(), payload };
}

export async function bacaTugasWT(token: string): Promise<(WTPayload & { submit_tertunda: SubmitTertunda | null; nomor: string | null; tercatat: { kode: string; nomor: string }[] }) | null> {
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return null;
  const r = await db.selectFrom("wt_tugas").select(["payload", "kedaluwarsa_at", "nomor"]).where("token", "=", token).executeTakeFirst();
  if (!r || new Date(r.kedaluwarsa_at as unknown as string) < new Date()) return null;
  await db.updateTable("wt_tugas").set({ dipakai_at: new Date() }).where("token", "=", token).execute();
  const p = (typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload) as WTPayload;
  // 11l: tercatat = kode paket yang sudah punya nomor SJ WT (tiket lain / Catat nomor manual) → bookmarklet berhenti
  return { ...p, nomor: r.nomor ?? null, submit_tertunda: await submitTertunda(p.item_ids), tercatat: await kodeTercatat(p.item_ids) };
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
  try {
    return await catatSelesai(t, nomor, kodeTerkirim);
  } catch (e) {
    // 11l: SJ WT bernomor sudah TERBENTUK tetapi tidak tercatat (mis. kode sudah tercatat di SJ WT lain = dobel) → simpan
    // nomornya di tiket sebagai jejak; ditampilkan di fitur cek SJ WT dobel.
    if (e instanceof AntrianWTError && t.nomor !== nomor) {   // nomor sama = ulangan dari tiket yang sudah tercatat, bukan SJ baru
      await db.updateTable("wt_tugas").set({ nomor_ditolak: nomor, ditolak_alasan: e.message.slice(0, 500), ditolak_at: new Date() })
        .where("token", "=", token).execute();
    }
    throw e;
  }
}

/** Item tiket yang dituju nomor: semua, atau hanya kode yang benar-benar terkirim (11i). */
function ditujukan(t: { payload: unknown }, kodeTerkirim?: string[]): string[] {
  const p = (typeof t.payload === "string" ? JSON.parse(t.payload) : t.payload) as WTPayload;
  if (!kodeTerkirim || !kodeTerkirim.length) return p.item_ids;
  const set = new Set(kodeTerkirim.map((k) => k.trim().toUpperCase()));
  return p.item_ids.filter((_, i) => set.has(String(p.kode[i] ?? "").trim().toUpperCase()));
}

async function catatSelesai(t: { token: string; dibuat_at: unknown; nomor: string | null; payload: unknown; dibuat_oleh: string }, nomor: string, kodeTerkirim?: string[]) {
  if (Date.now() - new Date(t.dibuat_at as unknown as string).getTime() > BATAS_CATAT_MS) {
    throw new AntrianWTError("Kode paket sudah terlalu lama — catat nomornya manual di Antrian SJ WT.", 410);
  }
  if (t.nomor && t.nomor !== nomor) throw new AntrianWTError(`Paket ini sudah tercatat dengan nomor ${t.nomor}.`, 409);
  const ids = ditujukan(t, kodeTerkirim);
  if (!ids.length) throw new AntrianWTError("Tidak ada kode paket ini di SJ yang terkirim — catat manual di Antrian SJ WT.", 409);
  const r = await catatNomorWT(ids, nomor, `${t.dibuat_oleh} (otomatis WT)`);
  await db.updateTable("wt_tugas").set({ nomor, selesai_at: new Date() }).where("token", "=", t.token).execute();
  return r;
}
