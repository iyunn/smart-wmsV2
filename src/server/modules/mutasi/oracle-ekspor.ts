import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import {
  type BarisAssignment, type PetaTujuan, buatCSV, cekBaris, namaFileAssignment, normalBaris, petakanTujuan,
} from "@/lib/oracleAssignment";
import { type SumberSub, bangunStatJenis, normSub, tebakSubCoce } from "@/lib/subCoce";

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
  sub: string;          // NEW_SUB_DEPT usulan ("" = wajib dipilih user)
  sub_sumber: SumberSub;
  sub_info: string;
  sub_opsi: string[];   // sub-coce yang pernah dipakai untuk jenis ini (pilihan cepat)
  sub_wajib: boolean;
  sub_dat: string;      // sub-coce aset di DAT apa adanya ("" bila tidak ada) — info saja (bisa sudah berubah)
  dilepas: string | null; // 12d: keterangan bila centang Mutasi Oracle dilepas otomatis oleh DAT
}

/** 12c — bahan tebakan Sub Coce: statistik jenis (DAT + riwayat CSV, riwayat dihitung 2×) & riwayat toko tujuan. */
async function konteksSubCoce() {
  const [dat, eks, toko, kode] = await Promise.all([
    sql<{ jenis: string; sub: string; n: number }>`
      select coalesce(c.jenis, '') as jenis, coalesce(r.sub_coce, '0') as sub, count(*)::int as n
      from assets_raw r join assets_clean c on c.raw_id = r.id group by 1, 2`.execute(db),
    sql<{ jenis: string; sub: string; n: number }>`
      select coalesce(i.jenis, '') as jenis, ei.new_sub_dept as sub, (count(*) * 2)::int as n
      from oracle_ekspor_item ei join oracle_ekspor e on e.id = ei.ekspor_id join surat_jalan_items i on i.id = ei.item_id
      where e.status = 'aktif' group by 1, 2`.execute(db),
    sql<{ toko: string; sub: string }>`
      select upper(ei.new_toko) as toko, upper(ei.new_sub_dept) as sub
      from oracle_ekspor_item ei join oracle_ekspor e on e.id = ei.ekspor_id
      where e.status = 'aktif' and ei.new_toko <> '0000' and ei.new_sub_dept !~ '^0+$'
      group by 1, 2 order by max(e.dibuat_at) desc`.execute(db),
    daftarSubCoce(),
  ]);
  const riwayatToko = new Map<string, string[]>();
  for (const r of toko.rows) { if (!riwayatToko.has(r.toko)) riwayatToko.set(r.toko, []); riwayatToko.get(r.toko)!.push(r.sub); }
  return { statJenis: bangunStatJenis([...dat.rows, ...eks.rows]), riwayatToko, kodeDikenal: kode.map((k) => k.kode) };
}

/** Usulan isian CSV untuk item-item ber-kode. */
export async function petaOracle(items: { item_id: string; kode_asset: string; tujuan_kode: string; sj_id: string; jenis: string; keterangan: string }[]): Promise<Record<string, UsulanOracle>> {
  if (!items.length) return {};
  const ids = items.map((i) => i.item_id);
  const [wt, sub, ctx] = await Promise.all([
    db.selectFrom("surat_jalan_items").select(["id", "wt_tujuan", "oracle_dilepas_ket"]).where("id", "in", ids).execute(),
    db.selectFrom("assets_raw").select(["kode_asset", "sub_coce"]).where("kode_asset", "in", items.map((i) => i.kode_asset.trim())).execute(),
    konteksSubCoce(),
  ]);
  const wtOf = new Map(wt.map((r) => [r.id, (r.wt_tujuan ?? "").trim()]));
  const lepasOf = new Map(wt.map((r) => [r.id, r.oracle_dilepas_ket ?? null]));
  const subOf = new Map(sub.map((r) => [r.kode_asset, (r.sub_coce ?? "").toString().trim()]));
  const peta = new Map(items.map((it) => {
    const tujuanSJ = it.tujuan_kode.trim().toUpperCase();
    const tujuan = tujuanSJ === "TOKO" && wtOf.get(it.item_id) ? wtOf.get(it.item_id)!.toUpperCase() : tujuanSJ;
    return [it.item_id, { ...petakanTujuan(tujuan), tujuan }];
  }));
  const tebak = tebakSubCoce(items.map((it) => ({
    item_id: it.item_id, sj_id: it.sj_id, jenis: it.jenis, keterangan: it.keterangan, toko: peta.get(it.item_id)!.toko,
  })), ctx);
  const out: Record<string, UsulanOracle> = {};
  for (const it of items) {
    const t = tebak.get(it.item_id)!;
    const subDat = normSub(subOf.get(it.kode_asset.trim()) ?? "");
    out[it.item_id] = {
      ...peta.get(it.item_id)!, sub: t.sub, sub_sumber: t.sumber, sub_info: t.info, sub_opsi: t.opsi, sub_wajib: t.wajib_pilih,
      sub_dat: subDat === "00000000" ? "" : subDat,
      dilepas: lepasOf.get(it.item_id) ?? null,
    };
  }
  return out;
}

/** Pilihan Sub Coce: kode yang ada di DAT terbaru + kode yang pernah dipakai di file CSV Oracle. */
export async function daftarSubCoce(): Promise<{ kode: string; sumber: string }[]> {
  const r = await sql<{ s: string; dat: boolean }>`
    select s, bool_or(dat) as dat from (
      select upper(btrim(sub_coce)) as s, true as dat from assets_raw
      where coalesce(btrim(sub_coce), '') <> '' and btrim(sub_coce) !~ '^0+$'
      union all
      select upper(new_sub_dept), false from oracle_ekspor_item where new_sub_dept !~ '^0+$'
    ) x group by s order by s`.execute(db);
  return r.rows.map((x) => ({ kode: x.s, sumber: x.dat ? "DAT" : "pernah dipakai" }));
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
    // 12b: Oracle tidak menolak kode yang sama di upload berikutnya (pengajuan terakhir yang berlaku) → kode yang masih
    // ada di file aktif (belum dikembalikan ke antrean) tidak boleh diekspor lagi, dari item mana pun.
    const sudah = new Map((await trx.selectFrom("oracle_ekspor_item as ei").innerJoin("oracle_ekspor as e", "e.id", "ei.ekspor_id")
      .select(["ei.kode_asset", "e.nama_file", "e.dibuat_at"]).where("ei.kode_asset", "in", rows.map((r) => r.serial_number))
      .where("e.status", "=", "aktif").where("ei.diulang_at", "is", null).execute())
      .map((x) => [x.kode_asset, x]));
    for (const r of rows) {
      const it = byId.get(r.item_id);
      const gagal = (error: string) => salah.push({ item_id: r.item_id, error });
      if (!it) { gagal("Item SJ tidak ditemukan."); continue; }
      if ((it.jenis ?? "keluar") !== "keluar" || it.status === "draft" || !it.is_aktiva) { gagal("Hanya barang AT di SJ keluar (bukan draft)."); continue; }
      if ((it.kode_asset ?? "").trim().toUpperCase() !== r.serial_number) { gagal(`Kode aset item berubah (sekarang ${it.kode_asset ?? "kosong"}) — muat ulang.`); continue; }
      if (sudah.has(r.serial_number)) {
        const x = sudah.get(r.serial_number)!;
        gagal(`Sudah diekspor di ${x.nama_file} (${new Date(x.dibuat_at as unknown as string).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}) — upload ulang membuat lokasi terakhir yang berlaku.`);
        continue;
      }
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
    await trx.updateTable("surat_jalan_items").set({ mutasi_oracle_status: true, mutasi_oracle_at: now, oracle_dilepas_at: null, oracle_dilepas_ket: null }).where("id", "in", ids).execute();
    return { id: e.id, nama_file, isi, jumlah: rows.length };
  });
}

export type StatusItemEkspor = "dimutasi" | "menunggu_dat" | "masih_di_cga" | "dilepas" | "diulang";

export async function riwayatEkspor(limit = 30) {
  const [batches, datTerakhir] = await Promise.all([
    db.selectFrom("oracle_ekspor").select(["id", "nama_file", "jumlah", "status", "dibuat_oleh", "dibuat_at", "batal_oleh", "batal_at"])
      .orderBy("dibuat_at", "desc").limit(limit).execute(),
    db.selectFrom("dat_uploads").select(["finished_at", "ringkasan"]).where("status", "=", "selesai").orderBy("finished_at", "desc").limit(1).executeTakeFirst(),
  ]);
  const rk = datTerakhir?.ringkasan ? (typeof datTerakhir.ringkasan === "string" ? JSON.parse(datTerakhir.ringkasan) : datTerakhir.ringkasan) as { oracle?: unknown } : null;
  const dat_oracle = rk?.oracle ?? null;
  if (!batches.length) return { ekspor: [], dat_oracle, dat_terakhir: datTerakhir?.finished_at ? new Date(datTerakhir.finished_at as unknown as string).toISOString() : null };
  const items = await sql<{ ekspor_id: string; item_id: string; kode_asset: string; new_toko: string; new_dept: string; new_sub_dept: string;
    no_sj: string | null; mutasi_oracle_status: boolean | null; di_dat: boolean; diulang_at: string | null; diulang_oleh: string | null }>`
    select ei.ekspor_id, ei.item_id, ei.kode_asset, ei.new_toko, ei.new_dept, ei.new_sub_dept, s.no_sj, i.mutasi_oracle_status, ei.diulang_at, ei.diulang_oleh,
           exists (select 1 from assets_raw r where r.kode_asset = ei.kode_asset) as di_dat
    from oracle_ekspor_item ei
    left join surat_jalan_items i on i.id = ei.item_id
    left join surat_jalan s on s.id = i.sj_id
    where ei.ekspor_id = any(${sql.val(batches.map((b) => b.id))}::uuid[])
    order by ei.kode_asset`.execute(db);
  const adaDAT = !!(await db.selectFrom("assets_raw").select("id").limit(1).executeTakeFirst());
  const datAt = datTerakhir?.finished_at ? new Date(datTerakhir.finished_at as unknown as string) : null;
  return {
    dat_oracle,
    dat_terakhir: datAt?.toISOString() ?? null,
    ekspor: batches.map((b) => {
      const dibuat = new Date(b.dibuat_at as unknown as string);
      const daftar = items.rows.filter((x) => x.ekspor_id === b.id).map((x) => {
        const status: StatusItemEkspor = adaDAT && !x.di_dat ? "dimutasi"
          : x.diulang_at ? "diulang"
          : b.status === "batal" || !x.mutasi_oracle_status ? "dilepas"
          : datAt && datAt > dibuat ? "masih_di_cga" : "menunggu_dat";
        return { item_id: x.item_id, kode_asset: x.kode_asset, new_toko: x.new_toko, new_dept: x.new_dept, new_sub_dept: x.new_sub_dept, no_sj: x.no_sj ?? "", status,
          otomatis: status === "diulang" && (x.diulang_oleh ?? "").startsWith("otomatis") };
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

/**
 * 12b — item file ini yang menurut DAT terbaru (selesai SETELAH file dibuat) masih di CGA → dikembalikan ke antrean:
 * centang Mutasi Oracle dilepas, item ditandai "diulang" (jejak tetap di file ini) sehingga bisa diekspor ulang.
 */
export async function ulangEkspor(id: string, by: string) {
  return db.transaction().execute(async (trx) => {
    const e = await trx.selectFrom("oracle_ekspor").select(["id", "status", "dibuat_at"]).where("id", "=", id).forUpdate().executeTakeFirst();
    if (!e) throw new EksporError("File ekspor tidak ditemukan.", 404);
    if (e.status !== "aktif") throw new EksporError("File ini sudah dibatalkan.", 409);
    const dat = await trx.selectFrom("dat_uploads").select("finished_at").where("status", "=", "selesai").orderBy("finished_at", "desc").limit(1).executeTakeFirst();
    if (!dat?.finished_at || new Date(dat.finished_at as unknown as string) <= new Date(e.dibuat_at as unknown as string)) {
      throw new EksporError("Belum ada upload DAT setelah file ini dibuat — tunggu DAT berikutnya.", 409);
    }
    const its = await trx.selectFrom("oracle_ekspor_item").select(["item_id", "kode_asset"]).where("ekspor_id", "=", id).where("diulang_at", "is", null).execute();
    const diDAT = new Set(its.length ? (await trx.selectFrom("assets_raw").select("kode_asset").where("kode_asset", "in", its.map((x) => x.kode_asset)).execute()).map((x) => x.kode_asset) : []);
    const ulang = its.filter((x) => diDAT.has(x.kode_asset)).map((x) => x.item_id);
    if (!ulang.length) throw new EksporError("Tidak ada item yang masih di CGA.", 409);
    await trx.updateTable("oracle_ekspor_item").set({ diulang_at: new Date(), diulang_oleh: by }).where("ekspor_id", "=", id).where("item_id", "in", ulang).execute();
    await trx.updateTable("surat_jalan_items").set({ mutasi_oracle_status: false, mutasi_oracle_at: null }).where("id", "in", ulang).execute();
    return { jumlah: ulang.length };
  });
}

/** Batalkan file yang BELUM diupload ke Oracle: centang Mutasi Oracle item yang masih di DAT dilepas lagi. */
export async function batalEkspor(id: string, by: string) {
  return db.transaction().execute(async (trx) => {
    const e = await trx.selectFrom("oracle_ekspor").select(["id", "status", "nama_file"]).where("id", "=", id).forUpdate().executeTakeFirst();
    if (!e) throw new EksporError("File ekspor tidak ditemukan.", 404);
    if (e.status === "batal") throw new EksporError("File ini sudah dibatalkan.", 409);
    const its = await trx.selectFrom("oracle_ekspor_item").select(["item_id", "kode_asset"]).where("ekspor_id", "=", id).where("diulang_at", "is", null).execute();
    const diDAT = new Set(its.length ? (await trx.selectFrom("assets_raw").select("kode_asset").where("kode_asset", "in", its.map((x) => x.kode_asset)).execute()).map((x) => x.kode_asset) : []);
    const lepas = its.filter((x) => diDAT.has(x.kode_asset)).map((x) => x.item_id);
    if (lepas.length) await trx.updateTable("surat_jalan_items").set({ mutasi_oracle_status: false, mutasi_oracle_at: null }).where("id", "in", lepas).execute();
    await trx.updateTable("oracle_ekspor").set({ status: "batal", batal_oleh: by, batal_at: new Date() }).where("id", "=", id).execute();
    return { nama_file: e.nama_file, dilepas: lepas.length, sudah_termutasi: its.length - lepas.length };
  });
}
