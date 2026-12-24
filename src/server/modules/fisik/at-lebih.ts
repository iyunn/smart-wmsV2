import "server-only";
import { type Transaction, sql } from "kysely";
import { db } from "@/server/db";
import type { DB } from "@/server/db/types";
import { FISIK_LABEL, type FisikStatus } from "@/lib/fisik";
import type { AtLebihFisikRow, AtLebihStatus } from "@/lib/atLebih";
import { latestTujuanByKode } from "@/server/modules/assets/queries";
import { FisikError, updateFisikTrx } from "@/server/modules/fisik/service";

// ══════════════════════════════════════════════════════════════════════════
// AT Lebih di Data Fisik (tahap 10s, Catatan User 22 Des): barang yang ditemukan saat SO tetapi tidak ada di DAT.
// Saat SO diselesaikan tiap unit AT Lebih disalin ke fisik_at_lebih (status "aktif") → tampil di halaman Data Fisik
// (bagian AT Lebih) & ikut Ringkasan Data Fisik bertag AT Lebih. Tindak lanjut:
//   akui   — barang ternyata aset ber-kode di DAT CGA (label hilang / tak terbaca): Data Fisik kode itu diisi sesuai
//            kondisi & lokasi AT Lebih (sumber manual, riwayat menyebut nomor SO); 1 kode hanya untuk 1 AT Lebih.
//   hapus  — salah catat / barang sudah tidak ada (bisa dipulihkan).
// ══════════════════════════════════════════════════════════════════════════

type Trx = Transaction<DB>;

/** Salin AT Lebih satu SO (1 baris per unit) — dipanggil di transaksi selesaiSesi. Aman dipanggil ulang. */
export async function salinAtLebihDariSO(trx: Trx, soId: string) {
  await sql`
    insert into fisik_at_lebih (so_at_lebih_id, so_nomor, so_tanggal, gudang, jenis, merk, serial_number, kode_label, kondisi,
                                lokasi, keterangan, created_by)
    select a.id, s.nomor, s.tanggal, case when s.gudang in ('CGA1', 'CGA2', 'CGA3') then s.gudang else a.gudang end,
           a.jenis, a.merk, a.serial_number, a.kode_label, a.kondisi, a.lokasi, a.keterangan, a.created_by
    from so_at_lebih a join so_sesi s on s.id = a.so_id
    cross join lateral generate_series(1, greatest(a.qty, 1))
    where a.so_id = ${soId} and not exists (select 1 from fisik_at_lebih x where x.so_at_lebih_id = a.id)`.execute(trx);
}

const iso = (v: unknown) => (v == null ? null : new Date(v as string).toISOString());

export async function listAtLebih(status: AtLebihStatus | "semua" = "aktif"): Promise<AtLebihFisikRow[]> {
  let q = db.selectFrom("fisik_at_lebih").selectAll();
  if (status !== "semua") q = q.where("status", "=", status);
  const rows = await q.orderBy("created_at", "desc").orderBy("jenis").limit(5000).execute();
  return rows.map((r) => ({
    id: r.id, so_nomor: r.so_nomor, so_tanggal: r.so_tanggal, gudang: r.gudang, jenis: r.jenis, merk: r.merk,
    serial_number: r.serial_number, kode_label: r.kode_label, kondisi: r.kondisi as AtLebihFisikRow["kondisi"],
    lokasi: r.lokasi, keterangan: r.keterangan, status: r.status as AtLebihStatus, kode_asset: r.kode_asset, alasan: r.alasan,
    created_by: r.created_by, created_at: iso(r.created_at)!, ditindak_by: r.ditindak_by, ditindak_at: iso(r.ditindak_at),
  }));
}

async function kunci(trx: Trx, id: string) {
  const r = await trx.selectFrom("fisik_at_lebih").selectAll().where("id", "=", id).forUpdate().executeTakeFirst();
  if (!r) throw new FisikError("AT Lebih tidak ditemukan.", 404);
  return r;
}

/**
 * Akui AT Lebih dengan kode aset CGA (harus ada di DAT). Bila kode itu sudah tercatat ada di gudang (Baik/Rusak/Service/
 * Mutasi/Dipinjam) atau sedang dialokasikan lewat SJ keluar, minta konfirmasi dulu — bisa jadi barang lain.
 */
export async function akuiAtLebih(id: string, kodeMasuk: string, by: string, konfirmasi = false) {
  const kode = kodeMasuk.trim().toUpperCase();
  if (!kode) throw new FisikError("Isi kode aset.");
  const alokasi = (await latestTujuanByKode()).get(kode);
  return db.transaction().execute(async (trx) => {
    const r = await kunci(trx, id);
    if (r.status !== "aktif") throw new FisikError(`AT Lebih ini sudah ${r.status === "diakui" ? `diakui dengan kode ${r.kode_asset}` : "dihapus"}.`, 409);
    const dat = await trx.selectFrom("assets_raw").select(["kode_asset", "deskripsi"]).where("kode_asset", "=", kode).executeTakeFirst();
    if (!dat) throw new FisikError(`Kode ${kode} tidak ada di DAT. AT Lebih hanya bisa diakui dengan kode aset yang tercatat di DAT CGA.`);
    const lain = await trx.selectFrom("fisik_at_lebih").select(["so_nomor"]).where("kode_asset", "=", kode).where("status", "=", "diakui").executeTakeFirst();
    if (lain) throw new FisikError(`Kode ${kode} sudah dipakai untuk AT Lebih lain (${lain.so_nomor}).`, 409);
    const f = await trx.selectFrom("asset_fisik").select(["status", "lokasi"]).where("kode_asset", "=", kode).executeTakeFirst();
    const peringatan: string[] = [];
    if (f?.status && f.status !== "hilang") {
      peringatan.push(`Kode ${kode} sudah tercatat ${FISIK_LABEL[f.status as FisikStatus].label}${f.lokasi ? ` di ${f.lokasi}` : ""} di Data Fisik.`);
    }
    if (alokasi) peringatan.push(`Kode ${kode} sedang dialokasikan lewat ${alokasi.no_sj} ke ${alokasi.kode}.`);
    if (peringatan.length && !konfirmasi) {
      throw new FisikError(`${peringatan.join(" ")} Yakin AT Lebih ini adalah aset tersebut?`, 409, { butuh_konfirmasi: true, deskripsi: dat.deskripsi ?? "" });
    }
    await updateFisikTrx(trx, [kode], { status: r.kondisi as FisikStatus, ...(r.lokasi ? { lokasi: r.lokasi } : {}) }, by, {
      sumber: "manual", ref: r.so_nomor, catatan: `AT Lebih ${r.so_nomor} diakui`,
    });
    await trx.updateTable("fisik_at_lebih").set({ status: "diakui", kode_asset: kode, ditindak_by: by, ditindak_at: new Date() })
      .where("id", "=", id).execute();
    return { kode_asset: kode, deskripsi: dat.deskripsi ?? "", status_lama: (f?.status ?? null) as FisikStatus | null };
  });
}

export async function hapusAtLebih(id: string, alasan: string, by: string) {
  return db.transaction().execute(async (trx) => {
    const r = await kunci(trx, id);
    if (r.status !== "aktif") throw new FisikError(`AT Lebih ini sudah ${r.status}.`, 409);
    await trx.updateTable("fisik_at_lebih").set({ status: "dihapus", alasan: alasan.trim().slice(0, 500), ditindak_by: by, ditindak_at: new Date() })
      .where("id", "=", id).execute();
    return { ok: true };
  });
}

/** Kembalikan AT Lebih yang dihapus ke "aktif". (Yang sudah diakui tidak bisa — Data Fisik kodenya sudah berubah.) */
export async function pulihkanAtLebih(id: string) {
  return db.transaction().execute(async (trx) => {
    const r = await kunci(trx, id);
    if (r.status !== "dihapus") throw new FisikError("Hanya AT Lebih yang dihapus yang bisa dikembalikan.", 409);
    await trx.updateTable("fisik_at_lebih").set({ status: "aktif", alasan: "", ditindak_by: null, ditindak_at: null }).where("id", "=", id).execute();
    return { ok: true };
  });
}

/** Ringkasan untuk Ringkasan Data Fisik: AT Lebih aktif per kondisi & per gudang. */
export async function ringkasAtLebih() {
  const r = await sql<{ gudang: string; kondisi: string; n: number }>`
    select gudang, kondisi, count(*)::int as n from fisik_at_lebih where status = 'aktif' group by 1, 2`.execute(db);
  const out = { total: 0, per_kondisi: { baik: 0, rusak: 0, service: 0 } as Record<"baik" | "rusak" | "service", number>, per_gudang: {} as Record<string, number> };
  for (const x of r.rows) {
    out.total += x.n;
    out.per_kondisi[x.kondisi as "baik"] = (out.per_kondisi[x.kondisi as "baik"] ?? 0) + x.n;
    const g = x.gudang || "LAINNYA";
    out.per_gudang[g] = (out.per_gudang[g] ?? 0) + x.n;
  }
  return out;
}
