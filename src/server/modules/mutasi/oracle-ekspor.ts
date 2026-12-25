import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import {
  type BarisAssignment, type PetaTujuan, buatCSV, cekBaris, namaFileAssignment, normalBaris, petakanTujuan, subDeptDariDAT,
} from "@/lib/oracleAssignment";

// ══════════════════════════════════════════════════════════════════════════
// Tahap 12a — CSV TEMPLATE_ASSIGNMENT Oracle dari Meja Mutasi (tab "Siap mutasi Oracle").
//   petaOracle(items)    : usulan NEW_TOKO / NEW_DEPT / NEW_SUB_DEPT per item (tujuan SJ, tujuan WT untuk TOKO TERLAMPIR,
//                          sub-coce aset di DAT)
//   buatEkspor(rows, by) : validasi → catat file + item → Mutasi Oracle tercentang (item hilang dari antrean)
//   riwayatEkspor()      : file yang pernah dibuat + status tiap item terhadap DAT terbaru
//   batalEkspor(id, by)  : HANYA untuk file yang belum diupload ke Oracle → centang Mutasi Oracle dilepas lagi
// Validasi akhir "✓ Dimutasi" tetap dari DAT (kode hilang dari DAT CGA), sama dengan Rekap Alokasi.
// ══════════════════════════════════════════════════════════════════════════

export class EksporError extends Error {
  constructor(message: string, readonly status = 400, readonly extra?: Record<string, unknown>) { super(message); }
}

export interface UsulanOracle extends PetaTujuan {
  tujuan: string;       // kode tujuan yang dipakai (tujuan SJ, atau tujuan WT per item untuk SJ TOKO TERLAMPIR)
  sub: string;          // NEW_SUB_DEPT usulan
  sub_dat: string;      // sub-coce aset di DAT apa adanya ("" bila tidak ada)
}

/** Usulan isian CSV untuk item-item ber-kode. */
export async function petaOracle(items: { item_id: string; kode_asset: string; tujuan_kode: string }[]): Promise<Record<string, UsulanOracle>> {
  if (!items.length) return {};
  const ids = items.map((i) => i.item_id);
  const [wt, sub] = await Promise.all([
    db.selectFrom("surat_jalan_items").select(["id", "wt_tujuan"]).where("id", "in", ids).execute(),
    db.selectFrom("assets_raw").select(["kode_asset", "sub_coce"]).where("kode_asset", "in", items.map((i) => i.kode_asset.trim())).execute(),
  ]);
  const wtOf = new Map(wt.map((r) => [r.id, (r.wt_tujuan ?? "").trim()]));
  const subOf = new Map(sub.map((r) => [r.kode_asset, (r.sub_coce ?? "").toString().trim()]));
  const out: Record<string, UsulanOracle> = {};
  for (const it of items) {
    const tujuanSJ = it.tujuan_kode.trim().toUpperCase();
    const tujuan = tujuanSJ === "TOKO" && wtOf.get(it.item_id) ? wtOf.get(it.item_id)!.toUpperCase() : tujuanSJ;
    const subDat = subOf.get(it.kode_asset.trim()) ?? "";
    out[it.item_id] = { ...petakanTujuan(tujuan), tujuan, sub: subDeptDariDAT(subDat), sub_dat: /^0*$/.test(subDat) ? "" : subDat.toUpperCase() };
  }
  return out;
}

/** Daftar sub-coce yang ada di DAT terbaru (untuk pilihan NEW_SUB_DEPT). */
export async function daftarSubCoce(): Promise<string[]> {
  const r = await sql<{ s: string }>`
    select distinct upper(btrim(sub_coce)) as s from assets_raw
    where coalesce(btrim(sub_coce), '') <> '' and btrim(sub_coce) !~ '^0+$' order by 1`.execute(db);
  return r.rows.map((x) => x.s);
}

export async function buatEkspor(rowsMasuk: (BarisAssignment & { item_id: string })[], by: string) {
  if (!rowsMasuk.length) throw new EksporError("Pilih minimal 1 item.");
  const rows = rowsMasuk.map((r) => ({ ...normalBaris(r), item_id: r.item_id }));
  const salah: { item_id: string; error: string }[] = [];
  for (const r of rows) { const e = cekBaris(r); if (e) salah.push({ item_id: r.item_id, error: e }); }
  const seen = new Map<string, string>();
  for (const r of rows) {
    if (seen.has(r.serial_number)) salah.push({ item_id: r.item_id, error: `Kode ${r.serial_number} dobel di file ini.` });
    seen.set(r.serial_number, r.item_id);
  }
  if (salah.length) throw new EksporError(`${salah.length} baris tidak valid — perbaiki dulu.`, 400, { salah });

  return db.transaction().execute(async (trx) => {
    const ids = rows.map((r) => r.item_id);
    const items = await trx.selectFrom("surat_jalan_items as i").innerJoin("surat_jalan as s", "s.id", "i.sj_id")
      .select(["i.id", "i.kode_asset", "i.is_aktiva", "i.mutasi_oracle_status", "s.jenis", "s.status", "s.no_sj"])
      .where("i.id", "in", ids).forUpdate("i").execute();
    const byId = new Map(items.map((x) => [x.id, x]));
    const diDAT = new Set((await trx.selectFrom("assets_raw").select("kode_asset")
      .where("kode_asset", "in", rows.map((r) => r.serial_number)).execute()).map((x) => x.kode_asset));
    const sudah = new Map((await trx.selectFrom("oracle_ekspor_item as ei").innerJoin("oracle_ekspor as e", "e.id", "ei.ekspor_id")
      .select(["ei.item_id", "e.nama_file", "e.dibuat_at"]).where("ei.item_id", "in", ids).where("e.status", "=", "aktif").execute())
      .map((x) => [x.item_id, x]));
    for (const r of rows) {
      const it = byId.get(r.item_id);
      const gagal = (error: string) => salah.push({ item_id: r.item_id, error });
      if (!it) { gagal("Item SJ tidak ditemukan."); continue; }
      if ((it.jenis ?? "keluar") !== "keluar" || it.status === "draft" || !it.is_aktiva) { gagal("Hanya barang AT di SJ keluar (bukan draft)."); continue; }
      if ((it.kode_asset ?? "").trim().toUpperCase() !== r.serial_number) { gagal(`Kode aset item berubah (sekarang ${it.kode_asset ?? "kosong"}) — muat ulang.`); continue; }
      if (sudah.has(r.item_id)) { gagal(`Sudah diekspor di ${sudah.get(r.item_id)!.nama_file}.`); continue; }
      if (it.mutasi_oracle_status) { gagal("Mutasi Oracle sudah dicentang."); continue; }
      if (!diDAT.has(r.serial_number)) { gagal(`${r.serial_number} tidak ada di DAT (sudah termutasi / kode salah).`); continue; }
    }
    if (salah.length) throw new EksporError(`${salah.length} item tidak bisa diekspor.`, 409, { salah });

    const now = new Date();
    const nama_file = namaFileAssignment(now, process.env.ORACLE_CABANG?.trim() || "SMG");
    const isi = buatCSV(rows);
    const e = await trx.insertInto("oracle_ekspor").values({ nama_file, isi, jumlah: rows.length, dibuat_oleh: by, dibuat_at: now })
      .returning(["id"]).executeTakeFirstOrThrow();
    await trx.insertInto("oracle_ekspor_item").values(rows.map((r) => ({
      ekspor_id: e.id, item_id: r.item_id, kode_asset: r.serial_number, new_toko: r.new_toko, new_dept: r.new_dept, new_sub_dept: r.new_sub_dept,
    }))).execute();
    // Mutasi Oracle tercentang (permintaan Fillian 25 Des); "✓ Dimutasi" menunggu DAT berikutnya.
    await trx.updateTable("surat_jalan_items").set({ mutasi_oracle_status: true, mutasi_oracle_at: now }).where("id", "in", ids).execute();
    return { id: e.id, nama_file, isi, jumlah: rows.length };
  });
}

export type StatusItemEkspor = "dimutasi" | "menunggu_dat" | "masih_di_cga" | "dilepas";

export async function riwayatEkspor(limit = 30) {
  const [batches, datTerakhir] = await Promise.all([
    db.selectFrom("oracle_ekspor").select(["id", "nama_file", "jumlah", "status", "dibuat_oleh", "dibuat_at", "batal_oleh", "batal_at"])
      .orderBy("dibuat_at", "desc").limit(limit).execute(),
    db.selectFrom("dat_uploads").select("finished_at").where("status", "=", "selesai").orderBy("finished_at", "desc").limit(1).executeTakeFirst(),
  ]);
  if (!batches.length) return { ekspor: [], dat_terakhir: datTerakhir?.finished_at ? new Date(datTerakhir.finished_at as unknown as string).toISOString() : null };
  const items = await sql<{ ekspor_id: string; item_id: string; kode_asset: string; new_toko: string; new_dept: string; new_sub_dept: string;
    no_sj: string | null; mutasi_oracle_status: boolean | null; di_dat: boolean }>`
    select ei.ekspor_id, ei.item_id, ei.kode_asset, ei.new_toko, ei.new_dept, ei.new_sub_dept, s.no_sj, i.mutasi_oracle_status,
           exists (select 1 from assets_raw r where r.kode_asset = ei.kode_asset) as di_dat
    from oracle_ekspor_item ei
    left join surat_jalan_items i on i.id = ei.item_id
    left join surat_jalan s on s.id = i.sj_id
    where ei.ekspor_id = any(${sql.val(batches.map((b) => b.id))}::uuid[])
    order by ei.kode_asset`.execute(db);
  const adaDAT = !!(await db.selectFrom("assets_raw").select("id").limit(1).executeTakeFirst());
  const datAt = datTerakhir?.finished_at ? new Date(datTerakhir.finished_at as unknown as string) : null;
  return {
    dat_terakhir: datAt?.toISOString() ?? null,
    ekspor: batches.map((b) => {
      const dibuat = new Date(b.dibuat_at as unknown as string);
      const daftar = items.rows.filter((x) => x.ekspor_id === b.id).map((x) => {
        const status: StatusItemEkspor = adaDAT && !x.di_dat ? "dimutasi"
          : b.status === "batal" || !x.mutasi_oracle_status ? "dilepas"
          : datAt && datAt > dibuat ? "masih_di_cga" : "menunggu_dat";
        return { item_id: x.item_id, kode_asset: x.kode_asset, new_toko: x.new_toko, new_dept: x.new_dept, new_sub_dept: x.new_sub_dept, no_sj: x.no_sj ?? "", status };
      });
      return {
        id: b.id, nama_file: b.nama_file, jumlah: b.jumlah, status: b.status, dibuat_oleh: b.dibuat_oleh, dibuat_at: dibuat.toISOString(),
        batal_oleh: b.batal_oleh, batal_at: b.batal_at ? new Date(b.batal_at as unknown as string).toISOString() : null,
        hitung: {
          dimutasi: daftar.filter((x) => x.status === "dimutasi").length,
          menunggu_dat: daftar.filter((x) => x.status === "menunggu_dat").length,
          masih_di_cga: daftar.filter((x) => x.status === "masih_di_cga").length,
        },
        items: daftar,
      };
    }),
  };
}

export async function isiEkspor(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  return db.selectFrom("oracle_ekspor").select(["nama_file", "isi"]).where("id", "=", id).executeTakeFirst() ?? null;
}

/** Batalkan file yang BELUM diupload ke Oracle: centang Mutasi Oracle item yang masih di DAT dilepas lagi. */
export async function batalEkspor(id: string, by: string) {
  return db.transaction().execute(async (trx) => {
    const e = await trx.selectFrom("oracle_ekspor").select(["id", "status", "nama_file"]).where("id", "=", id).forUpdate().executeTakeFirst();
    if (!e) throw new EksporError("File ekspor tidak ditemukan.", 404);
    if (e.status === "batal") throw new EksporError("File ini sudah dibatalkan.", 409);
    const its = await trx.selectFrom("oracle_ekspor_item").select(["item_id", "kode_asset"]).where("ekspor_id", "=", id).execute();
    const diDAT = new Set(its.length ? (await trx.selectFrom("assets_raw").select("kode_asset").where("kode_asset", "in", its.map((x) => x.kode_asset)).execute()).map((x) => x.kode_asset) : []);
    const lepas = its.filter((x) => diDAT.has(x.kode_asset)).map((x) => x.item_id);
    if (lepas.length) await trx.updateTable("surat_jalan_items").set({ mutasi_oracle_status: false, mutasi_oracle_at: null }).where("id", "in", lepas).execute();
    await trx.updateTable("oracle_ekspor").set({ status: "batal", batal_oleh: by, batal_at: new Date() }).where("id", "=", id).execute();
    return { nama_file: e.nama_file, dilepas: lepas.length, sudah_termutasi: its.length - lepas.length };
  });
}
