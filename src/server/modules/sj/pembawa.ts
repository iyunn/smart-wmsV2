import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { formatPembawa, wtDibawaOleh } from "@/lib/webTracking";
import type { PembawaRow } from "@/lib/sjTypes";

// Master Pembawa (0017) — saran di form Buat SJ & sumber "Dibawa Oleh" / NIK / Nama Web Tracking.

export class PembawaError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export interface PembawaInput { nama: string; departemen: string; nik?: string; aktif?: boolean }

function rapikan(b: PembawaInput) {
  const nama = b.nama.trim().replace(/\s+/g, " ");
  const departemen = (b.departemen.trim() || "GA").toUpperCase();
  const nik = (b.nik ?? "").trim() || "0";
  if (!nama) throw new PembawaError("Nama pembawa wajib diisi.");
  if (nama.length > 100) throw new PembawaError("Nama maksimal 100 karakter.");
  if (departemen.length > 30) throw new PembawaError("Departemen maksimal 30 karakter.");
  if (!/^\d{1,20}$/.test(nik)) throw new PembawaError("NIK hanya angka (isi 0 bila tidak diketahui).");
  return { nama, departemen, nik, aktif: b.aktif ?? true };
}

export async function listPembawa(): Promise<PembawaRow[]> {
  const rows = await sql<{ id: string; nama: string; departemen: string; nik: string; aktif: boolean; dipakai: number; terakhir: string | null }>`
    select p.id, p.nama, p.departemen, p.nik, p.aktif,
           count(s.id)::int as dipakai, max(s.tanggal)::text as terakhir
    from pembawa p
    left join surat_jalan s on coalesce(s.jenis, 'keluar') = 'keluar'
      and upper(btrim(s.pembawa)) = upper(p.departemen || ' - ' || p.nama)
    group by p.id order by p.aktif desc, upper(p.nama)`.execute(db);
  return rows.rows.map((r) => ({ ...r, teks: formatPembawa(r.departemen, r.nama), wt_dibawa_oleh: wtDibawaOleh(r.departemen) }));
}

const unik = (err: unknown) => (err as { code?: string })?.code === "23505";

export async function createPembawa(b: PembawaInput, by: string) {
  const v = rapikan(b);
  try {
    return await db.insertInto("pembawa").values({ ...v, created_by: by }).returning("id").executeTakeFirstOrThrow();
  } catch (err) {
    if (unik(err)) throw new PembawaError(`Pembawa "${formatPembawa(v.departemen, v.nama)}" sudah ada.`, 409);
    throw err;
  }
}

export async function updatePembawa(id: string, b: PembawaInput) {
  const v = rapikan(b);
  try {
    const r = await db.updateTable("pembawa").set({ ...v, updated_at: new Date() }).where("id", "=", id).returning("id").executeTakeFirst();
    if (!r) throw new PembawaError("Pembawa tidak ditemukan.", 404);
    return r;
  } catch (err) {
    if (unik(err)) throw new PembawaError(`Pembawa "${formatPembawa(v.departemen, v.nama)}" sudah ada.`, 409);
    throw err;
  }
}

/** Hapus dari master saja — SJ lama menyimpan teks pembawa sendiri, jadi tidak terpengaruh. */
export async function deletePembawa(id: string) {
  const r = await db.deleteFrom("pembawa").where("id", "=", id).executeTakeFirst();
  if (!Number(r.numDeletedRows)) throw new PembawaError("Pembawa tidak ditemukan.", 404);
}
