import "server-only";
import { db } from "@/server/db";
import { sql } from "kysely";
import { CACHE, cached, invalidate } from "@/server/modules/assets/cache";
import { classifyAsset } from "@/lib/classifier";
import { type Aturan, type AsetKlas, kalahAturan, pratinjauPerubahan, urutkanAturan } from "@/lib/aturanKlasifikasi";

// Keyword rules — sumber aturan classifier (src/lib/classifier.ts).
//
// URUTAN PENTING: classifier memakai "aturan pertama yang cocok menang". V1 tidak pernah
// menentukan urutan (Supabase mengembalikan urutan fisik penyimpanan). V2 menetapkan
// aturan TERLAMA menang (created_at, lalu id) — deterministik & tidak berubah saat diedit
// (ARCHITECTURE D-25).

export type RuleType = "jenis" | "merk" | "no_merk";

// 13b: urutan = suku cadang dulu → prioritas → created_at → id (lihat src/lib/aturanKlasifikasi.ts).
export async function loadRulesForClassifier() {
  return db
    .selectFrom("keyword_rules")
    .select(["keyword", "rule_type", "value"])
    .orderBy("suku_cadang", "desc")
    .orderBy(sql`prioritas asc nulls last`)
    .orderBy(sql`created_at asc nulls last`)
    .orderBy("id", "asc")
    .execute() as Promise<{ keyword: string; rule_type: RuleType; value: string }[]>;
}

export async function listRules() {
  return db
    .selectFrom("keyword_rules")
    .select(["id", "keyword", "rule_type", "value", "created_at", "prioritas", "suku_cadang"])
    .orderBy("suku_cadang", "desc")
    .orderBy(sql`prioritas asc nulls last`)
    .orderBy(sql`created_at asc nulls last`)
    .orderBy("id", "asc")
    .execute();
}

/** Semua aturan dalam bentuk lengkap untuk pratinjau / analisis. */
export async function semuaAturan(): Promise<Aturan[]> {
  const rows = await listRules();
  return rows.map((r) => ({ id: r.id, keyword: r.keyword, rule_type: r.rule_type as RuleType, value: r.value, prioritas: r.prioritas,
    suku_cadang: !!r.suku_cadang, created_at: r.created_at ? new Date(r.created_at as unknown as string).toISOString() : "" }));
}

export async function asetUntukKlasifikasi(): Promise<(AsetKlas & { id: string; jenis: string; merk: string; confidence: string | null })[]> {
  const rows = await db.selectFrom("assets_clean as c").leftJoin("assets_raw as r", "r.id", "c.raw_id")
    .select(["c.id", "r.kode_asset", "c.original_description", "c.jenis", "c.merk", "c.confidence"]).execute();
  return rows.map((x) => ({ id: x.id, kode_asset: x.kode_asset ?? "", deskripsi: x.original_description ?? "", jenis: x.jenis ?? "Unknown", merk: x.merk ?? "Unknown", confidence: x.confidence }));
}

/**
 * 13b — setelah aturan berubah, SEMUA aset diklasifikasi ulang dengan urutan baru (dulu reclassify hanya menyentuh
 * yang Unknown, sehingga aset yang telanjur salah baru benar di upload DAT berikutnya).
 */
export async function reklasifikasiSemua(): Promise<number> {
  const rules = await loadRulesForClassifier();
  const aset = await asetUntukKlasifikasi();
  const ubah = aset.map((a) => ({ a, r: classifyAsset(a.deskripsi, rules) }))
    .filter(({ a, r }) => a.jenis !== r.jenis || a.merk !== r.merk || (a.confidence ?? "") !== r.confidence);
  if (ubah.length) {
    await db.transaction().execute(async (trx) => {
      for (let i = 0; i < ubah.length; i += 500) {
        const values = sql.join(ubah.slice(i, i + 500).map(({ a, r }) => sql`(${a.id}::uuid, ${r.jenis}, ${r.merk}, ${r.confidence})`));
        await sql`update assets_clean as c set jenis = v.jenis, merk = v.merk, confidence = v.confidence
          from (values ${values}) as v(id, jenis, merk, confidence) where c.id = v.id`.execute(trx);
      }
    });
  }
  invalidateClassificationCaches();
  return ubah.length;
}

// ── 13c: riwayat perubahan aturan ───────────────────────────────────────────
export interface SnapAturan { keyword: string; rule_type: string; value: string; prioritas: number | null; suku_cadang: boolean }
export const snap = (r: { keyword: string; rule_type: string; value: string; prioritas?: number | null; suku_cadang?: boolean | null }): SnapAturan =>
  ({ keyword: r.keyword, rule_type: r.rule_type, value: r.value, prioritas: r.prioritas ?? null, suku_cadang: !!r.suku_cadang });

export async function catatLog(e: { aksi: "buat" | "ubah" | "hapus" | "pindah" | "suku_cadang" | "pulihkan"; rule_id: string | null; sebelum?: SnapAturan | null; sesudah?: SnapAturan | null; dampak: number; oleh: string }) {
  const ref = e.sesudah ?? e.sebelum;
  await db.insertInto("keyword_rules_log").values({
    aksi: e.aksi, rule_id: e.rule_id, keyword: ref?.keyword ?? "", rule_type: ref?.rule_type ?? "",
    sebelum: e.sebelum ? JSON.stringify(e.sebelum) : null, sesudah: e.sesudah ? JSON.stringify(e.sesudah) : null,
    dampak: e.dampak, oleh: e.oleh,
  }).execute();
}

export async function ambilAturan(id: string) {
  return db.selectFrom("keyword_rules").select(["id", "keyword", "rule_type", "value", "prioritas", "suku_cadang"]).where("id", "=", id).executeTakeFirst();
}

export async function riwayatAturan(limit = 200) {
  const rows = await db.selectFrom("keyword_rules_log").selectAll().orderBy("dibuat_at", "desc").limit(limit).execute();
  const parse = (j: unknown) => (j == null ? null : (typeof j === "string" ? JSON.parse(j) : j) as SnapAturan);
  return rows.map((r) => ({ ...r, sebelum: parse(r.sebelum), sesudah: parse(r.sesudah),
    dibuat_at: new Date(r.dibuat_at as unknown as string).toISOString(),
    dipulihkan_at: r.dipulihkan_at ? new Date(r.dipulihkan_at as unknown as string).toISOString() : null }));
}

export class AturanError extends Error { constructor(message: string, readonly status = 400) { super(message); } }

/** Aturan yang akan dibuat bila entri "hapus" dipulihkan — di posisi prioritasnya semula (geser 1 bila terpakai). */
export async function aturanPulihan(logId: string, rules?: Aturan[]): Promise<Aturan> {
  const log = await db.selectFrom("keyword_rules_log").selectAll().where("id", "=", logId).executeTakeFirst();
  if (!log || log.aksi !== "hapus" || !log.sebelum) throw new AturanError("Entri riwayat ini bukan penghapusan aturan.", 404);
  if (log.dipulihkan_at) throw new AturanError("Aturan ini sudah dipulihkan.", 409);
  const sb = (typeof log.sebelum === "string" ? JSON.parse(log.sebelum) : log.sebelum) as SnapAturan;
  const semua = rules ?? (await semuaAturan());
  if (semua.some((r) => r.rule_type === sb.rule_type && r.keyword.toUpperCase() === sb.keyword.toUpperCase())) {
    throw new AturanError(`Sudah ada aturan ${sb.rule_type} dengan keyword ${sb.keyword} — tidak perlu dipulihkan.`, 409);
  }
  const dipakai = new Set(semua.map((r) => r.prioritas));
  let p = sb.prioritas ?? Math.max(0, ...semua.map((r) => r.prioritas ?? 0)) + 10;
  while (dipakai.has(p)) p -= 1;
  return { id: "__pulih__", keyword: sb.keyword, rule_type: sb.rule_type as RuleType, value: sb.value, prioritas: p, suku_cadang: !!sb.suku_cadang && sb.rule_type === "jenis", created_at: new Date().toISOString() };
}

export async function pulihkanAturan(logId: string, by: string) {
  const t = await aturanPulihan(logId);
  const row = await db.insertInto("keyword_rules").values({ keyword: t.keyword, rule_type: t.rule_type, value: t.value, prioritas: t.prioritas, suku_cadang: t.suku_cadang })
    .returning(["id"]).executeTakeFirstOrThrow();
  await db.updateTable("keyword_rules_log").set({ dipulihkan_at: new Date() }).where("id", "=", logId).execute();
  const dampak = await reklasifikasiSemua();
  await catatLog({ aksi: "pulihkan", rule_id: row.id, sesudah: snap(t), dampak, oleh: by });
  return { id: row.id, prioritas: t.prioritas, reklasifikasi: dampak };
}

export type AksiPratinjau =
  | { aksi: "buat"; keyword: string; rule_type: RuleType; value: string }
  | { aksi: "ubah"; id: string; keyword: string; rule_type: RuleType; value: string }
  | { aksi: "hapus"; id: string }
  | { aksi: "pindah"; id: string; arah: "naik" | "turun" }
  | { aksi: "suku_cadang"; ids: string[]; nilai: boolean }
  | { aksi: "pulihkan"; log_id: string };

/** Daftar aturan sesudah aksi (tanpa menyimpan). */
export function terapkanAksi(rules: Aturan[], a: Exclude<AksiPratinjau, { aksi: "pulihkan" }>): { baru: Aturan[]; target: Aturan | null } {
  const maxP = Math.max(0, ...rules.map((r) => r.prioritas ?? 0));
  switch (a.aksi) {
    case "buat": {
      const t: Aturan = { id: "__baru__", keyword: a.keyword.trim().toUpperCase(), rule_type: a.rule_type, value: a.value.trim(), prioritas: maxP + 10, suku_cadang: false, created_at: new Date().toISOString() };
      return { baru: [...rules, t], target: t };
    }
    case "ubah": {
      const baru = rules.map((r) => (r.id === a.id ? { ...r, keyword: a.keyword.trim().toUpperCase(), rule_type: a.rule_type, value: a.value.trim(), suku_cadang: a.rule_type === "jenis" ? r.suku_cadang : false } : r));
      return { baru, target: baru.find((r) => r.id === a.id) ?? null };
    }
    case "hapus": return { baru: rules.filter((r) => r.id !== a.id), target: null };
    case "pindah": {
      const t = rules.find((r) => r.id === a.id); if (!t) return { baru: rules, target: null };
      const sekelompok = urutkanAturan(rules.filter((r) => r.rule_type === t.rule_type && r.suku_cadang === t.suku_cadang));
      const i = sekelompok.findIndex((r) => r.id === t.id), j = a.arah === "naik" ? i - 1 : i + 1;
      if (j < 0 || j >= sekelompok.length) return { baru: rules, target: t };
      const lain = sekelompok[j];
      // tukar posisi; prioritas kembar / kosong dipisah dulu supaya penukaran selalu berpengaruh
      const pt = t.prioritas ?? maxP + 10, pl = lain.prioritas ?? maxP + 20;
      const [nt, nl] = pt === pl ? (a.arah === "naik" ? [pl - 5, pl] : [pl + 5, pl]) : [pl, pt];
      const baru = rules.map((r) => (r.id === t.id ? { ...r, prioritas: nt } : r.id === lain.id ? { ...r, prioritas: nl } : r));
      return { baru, target: baru.find((r) => r.id === t.id)! };
    }
    case "suku_cadang": {
      const ids = new Set(a.ids);
      return { baru: rules.map((r) => (ids.has(r.id) && r.rule_type === "jenis" ? { ...r, suku_cadang: a.nilai } : r)), target: null };
    }
  }
}

export async function pratinjauAksi(a: AksiPratinjau) {
  const [rules, aset] = await Promise.all([semuaAturan(), asetUntukKlasifikasi()]);
  if (a.aksi === "pulihkan") {
    const t = await aturanPulihan(a.log_id, rules);
    const baru = [...rules, t];
    return { ...pratinjauPerubahan(rules, baru, aset), kalah: kalahAturan(t, baru, aset) };
  }
  const { baru, target } = terapkanAksi(rules, a);
  const p = pratinjauPerubahan(rules, baru, aset);
  const kalah = target && (a.aksi === "buat" || a.aksi === "ubah") ? kalahAturan(target, baru, aset) : null;
  return { ...p, kalah };
}

/** Simpan hasil aksi pindah / suku cadang (prioritas & tanda dari terapkanAksi). */
export async function simpanUrutan(a: Extract<AksiPratinjau, { aksi: "pindah" | "suku_cadang" }>) {
  const rules = await semuaAturan();
  const { baru } = terapkanAksi(rules, a);
  const lamaById = new Map(rules.map((r) => [r.id, r]));
  const berubah = baru.filter((r) => { const l = lamaById.get(r.id)!; return l.prioritas !== r.prioritas || l.suku_cadang !== r.suku_cadang; });
  if (!berubah.length) return { diubah: 0, log: [] as { rule_id: string; sebelum: SnapAturan; sesudah: SnapAturan }[] };
  await db.transaction().execute(async (trx) => {
    for (const r of berubah) await trx.updateTable("keyword_rules").set({ prioritas: r.prioritas, suku_cadang: r.suku_cadang }).where("id", "=", r.id).execute();
  });
  // untuk riwayat: aturan yang dipindah (bukan pasangannya) / aturan yang ditandai
  const utama = a.aksi === "pindah" ? berubah.filter((r) => r.id === a.id) : berubah;
  return { diubah: berubah.length, log: utama.map((r) => ({ rule_id: r.id, sebelum: snap(lamaById.get(r.id)!), sesudah: snap(r) })) };
}

/** Semua cache yang bergantung pada keyword rules / hasil klasifikasi. */
export function invalidateClassificationCaches() {
  invalidate("kr-values-");
  invalidate(CACHE.masterJenis);
  invalidate(CACHE.masterMerk);
}

export async function createRule(input: { keyword: string; rule_type: RuleType; value: string }) {
  // 13b: aturan baru di urutan paling bawah (sama dengan perilaku lama "terbaru dicek terakhir")
  const maxP = await db.selectFrom("keyword_rules").select(sql<number>`coalesce(max(prioritas), 0)`.as("m")).executeTakeFirst();
  const row = await db
    .insertInto("keyword_rules")
    .values({ keyword: input.keyword.trim().toUpperCase(), rule_type: input.rule_type, value: input.value.trim(), prioritas: Number(maxP?.m ?? 0) + 10 })
    .returning(["id", "keyword", "rule_type", "value", "created_at", "prioritas", "suku_cadang"])
    .executeTakeFirstOrThrow();
  invalidateClassificationCaches();
  return row;
}

export async function updateRule(id: string, input: { keyword: string; rule_type: RuleType; value: string }) {
  const r = await db
    .updateTable("keyword_rules")
    .set({ keyword: input.keyword.trim().toUpperCase(), rule_type: input.rule_type, value: input.value.trim(), ...(input.rule_type !== "jenis" ? { suku_cadang: false } : {}) })
    .where("id", "=", id)
    .executeTakeFirst();
  invalidateClassificationCaches();
  return Number(r.numUpdatedRows);
}

export async function deleteRule(id: string) {
  const row = await db
    .deleteFrom("keyword_rules")
    .where("id", "=", id)
    .returning(["id", "keyword", "rule_type", "value", "prioritas", "suku_cadang"])
    .executeTakeFirst();
  invalidateClassificationCaches();
  return row ?? null;
}

/** Nilai unik (beda huruf besar/kecil dianggap sama) untuk saran input di Review. */
export async function ruleValues(type: "jenis" | "merk") {
  return cached(CACHE.krValues(type), async () => {
    const rows = await db
      .selectFrom("keyword_rules")
      .select("value")
      .where("rule_type", "=", type)
      .where("value", "is not", null)
      .orderBy("created_at")
      .orderBy("id")
      .execute();
    const seen = new Set<string>();
    const unique: string[] = [];
    for (const row of rows) {
      const v = (row.value ?? "").trim();
      if (!v) continue;
      const key = v.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        unique.push(v);
      }
    }
    return unique.sort((a, b) => a.localeCompare(b));
  });
}
