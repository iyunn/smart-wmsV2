import "server-only";
import { db } from "@/server/db";
import { extractCGA } from "@/server/modules/assets/cga";
import { latestTujuanByKode } from "@/server/modules/assets/queries";
import { FISIK_STATUS, type FisikStatus, fisikTersedia } from "@/lib/fisik";
import { kunciEjaan } from "@/lib/ejaan";
import { sql } from "kysely";

// Live Stock: jumlah item per jenis, CGA1 + CGA2 (CGA3 = calon musnah, bukan stock). CGA3 ikut dihitung TERPISAH
// (cga3*, kartu ke-3) tetapi tidak masuk total / tersedia / % (keputusan Fillian 24 Des).
//
// DAT vs Fisik (24 Des): per jenis, komposisi Data Fisik (hasil SO / Fisik / SJ) aset CGA1+CGA2 — "ada di gudang" =
// Baik + Rusak + Service, selisih = Dipinjam + Mutasi + Hilang + Belum dicek — ditambah AT Lebih aktif jenis itu.
// Agregasi sama persis dengan V1 (dihitung di JS dari 1 query join); tipe respons
// diekspor ulang dari sini supaya halaman tetap bisa mengimpornya.
//
// Opsi A (bedah 18 Des): angka DAT tetap (bisa dicocokkan dengan Oracle), ditambah "Tersedia" = aset yang benar-benar
// siap kirim: tidak sedang dialokasikan (tag Allocated / SJ keluar terakhir) DAN Data Fisik Baik atau belum dicek —
// aturan yang sama dengan saran Meja Mutasi. Sisanya dirinci: dialokasikan vs fisik bermasalah (M/H/R/S/D).

export interface MerkCount { merk: string; count: number }
export interface SubCoceCount { subCoce: string; count: number }
export interface JenisStock {
  jenis: string; kategori: string; total: number; cga1: number; cga2: number;
  merkBreakdown: MerkCount[];
  nonProdsus: number; nonProdsusCga1: number; nonProdsusCga2: number;
  prodsus: number; prodsusCga1: number; prodsusCga2: number;
  prodsusBreakdown: SubCoceCount[];
  /** siap kirim (lihat catatan di atas) */
  tersedia: number; tersediaCga1: number; tersediaCga2: number;
  /** tidak tersedia karena sedang dialokasikan / Data Fisik bukan Baik */
  dialokasikan: number; fisikBermasalah: number;
  /** CGA3 — di luar total */
  cga3: number; nonProdsusCga3: number; prodsusCga3: number;
  /** Data Fisik aset CGA1+CGA2 jenis ini per status ("belum" = belum pernah dicek) */
  fisik: FisikPerStatus;
  /** AT Lebih aktif (fisik ada, tidak ada di DAT) jenis ini di CGA1/CGA2 */
  atLebih: number;
  /** terakhir ada aset jenis ini yang dicek (Data Fisik diperbarui), ISO */
  terakhirDicek: string | null;
}
export type FisikPerStatus = Record<FisikStatus | "belum", number>;
const fisikNol = (): FisikPerStatus => Object.fromEntries([...FISIK_STATUS, "belum"].map((s) => [s, 0])) as FisikPerStatus;
export interface LiveStockResponse {
  success: boolean; jenisList: JenisStock[]; totalStock: number; totalCGA1: number; totalCGA2: number; totalCGA3: number;
  /** Data Fisik seluruh aset CGA1+CGA2 + AT Lebih aktif — ringkasan di header */
  fisikTotal: FisikPerStatus; atLebihTotal: number;
  totalTersedia: number; totalDialokasikan: number; totalFisikBermasalah: number;
  updatedAt: string | null; error?: string;
}

export async function getLiveStock(): Promise<LiveStockResponse> {
  const [rows, last, tujuan, atl] = await Promise.all([
    db
      .selectFrom("assets_clean as c")
      .innerJoin("assets_raw as r", "r.id", "c.raw_id")
      .leftJoin("asset_fisik as f", "f.kode_asset", "r.kode_asset")
      .select(["c.jenis", "c.merk", "r.toko", "r.kategori_oracle", "r.sub_coce", "r.kode_asset", "c.tag", "f.status as fisik", "f.updated_at as fisik_at"])
      .orderBy("r.kode_asset")
      .execute(),
    db.selectFrom("assets_raw").select((eb) => eb.fn.max("uploaded_at").as("t")).executeTakeFirst(),
    latestTujuanByKode(),
    sql<{ jenis: string; n: number }>`
      select jenis, count(*)::int as n from fisik_at_lebih
      where status = 'aktif' and gudang in ('CGA1', 'CGA2', '') group by jenis`.execute(db),
  ]);
  const atLebihByJenis = new Map<string, number>();
  for (const r of atl.rows) atLebihByJenis.set(kunciEjaan(r.jenis), (atLebihByJenis.get(kunciEjaan(r.jenis)) ?? 0) + r.n);

  const jenisMap = new Map<string, {
    total: number; cga1: number; cga2: number; kategori: string; merk: Map<string, number>;
    nonProdsus: number; nonProdsusCga1: number; nonProdsusCga2: number;
    prodsus: number; prodsusCga1: number; prodsusCga2: number; subCoce: Map<string, number>;
    tersedia: number; tersediaCga1: number; tersediaCga2: number; dialokasikan: number; fisikBermasalah: number;
    cga3: number; nonProdsusCga3: number; prodsusCga3: number; fisik: FisikPerStatus; terakhirDicek: number;
  }>();
  let totalCGA1 = 0;
  let totalCGA2 = 0;
  let totalCGA3 = 0;
  const fisikTotal = fisikNol();
  let totalTersedia = 0, totalDialokasikan = 0, totalFisikBermasalah = 0;

  for (const row of rows) {
    const cga = extractCGA(row.toko);
    if (cga !== "CGA1" && cga !== "CGA2" && cga !== "CGA3") continue;

    const jenis = (row.jenis ?? "").trim() || "Unknown";
    const merk = (row.merk ?? "").trim() || "Unknown";
    const kategori = (row.kategori_oracle ?? "").trim() || "Tanpa Kategori";
    const subCoce = (row.sub_coce ?? "0").toString().trim() || "0";
    const isProdsus = !/^0*$/.test(subCoce);

    let j = jenisMap.get(jenis);
    if (!j) {
      j = {
        total: 0, cga1: 0, cga2: 0, kategori, merk: new Map(),
        nonProdsus: 0, nonProdsusCga1: 0, nonProdsusCga2: 0,
        prodsus: 0, prodsusCga1: 0, prodsusCga2: 0, subCoce: new Map(),
        tersedia: 0, tersediaCga1: 0, tersediaCga2: 0, dialokasikan: 0, fisikBermasalah: 0,
        cga3: 0, nonProdsusCga3: 0, prodsusCga3: 0, fisik: fisikNol(), terakhirDicek: 0,
      };
      jenisMap.set(jenis, j);
    }
    if (cga === "CGA3") {
      // Calon musnah: hanya dihitung di kartu CGA3, tidak ikut total / tersedia / Data Fisik jenis.
      j.cga3 += 1; totalCGA3 += 1;
      if (isProdsus) j.prodsusCga3 += 1; else j.nonProdsusCga3 += 1;
      continue;
    }
    const st = (row.fisik as FisikStatus | null) ?? "belum";
    j.fisik[st] += 1; fisikTotal[st] += 1;
    if (row.fisik_at) j.terakhirDicek = Math.max(j.terakhirDicek, new Date(row.fisik_at as unknown as string).getTime());
    j.total += 1;
    if (cga === "CGA1") { j.cga1 += 1; totalCGA1 += 1; } else { j.cga2 += 1; totalCGA2 += 1; }
    j.merk.set(merk, (j.merk.get(merk) ?? 0) + 1);
    const alokasi = row.tag === "Allocated" || tujuan.has(row.kode_asset ?? "");
    if (alokasi) { j.dialokasikan += 1; totalDialokasikan += 1; }
    else if (!fisikTersedia(row.fisik as FisikStatus | null)) { j.fisikBermasalah += 1; totalFisikBermasalah += 1; }
    else {
      j.tersedia += 1; totalTersedia += 1;
      if (cga === "CGA1") j.tersediaCga1 += 1; else j.tersediaCga2 += 1;
    }
    if (isProdsus) {
      j.prodsus += 1;
      if (cga === "CGA1") j.prodsusCga1 += 1; else j.prodsusCga2 += 1;
      j.subCoce.set(subCoce, (j.subCoce.get(subCoce) ?? 0) + 1);
    } else {
      j.nonProdsus += 1;
      if (cga === "CGA1") j.nonProdsusCga1 += 1; else j.nonProdsusCga2 += 1;
    }
  }

  const jenisList: JenisStock[] = [...jenisMap.entries()]
    .map(([jenis, v]) => ({
      jenis,
      kategori: v.kategori,
      total: v.total,
      cga1: v.cga1,
      cga2: v.cga2,
      merkBreakdown: [...v.merk.entries()].map(([merk, count]) => ({ merk, count }))
        .sort((a, b) => b.count - a.count || a.merk.localeCompare(b.merk)),
      nonProdsus: v.nonProdsus,
      nonProdsusCga1: v.nonProdsusCga1,
      nonProdsusCga2: v.nonProdsusCga2,
      prodsus: v.prodsus,
      prodsusCga1: v.prodsusCga1,
      prodsusCga2: v.prodsusCga2,
      prodsusBreakdown: [...v.subCoce.entries()].map(([subCoce, count]) => ({ subCoce, count }))
        .sort((a, b) => b.count - a.count || a.subCoce.localeCompare(b.subCoce)),
      tersedia: v.tersedia, tersediaCga1: v.tersediaCga1, tersediaCga2: v.tersediaCga2,
      dialokasikan: v.dialokasikan, fisikBermasalah: v.fisikBermasalah,
      cga3: v.cga3, nonProdsusCga3: v.nonProdsusCga3, prodsusCga3: v.prodsusCga3,
      fisik: v.fisik, atLebih: atLebihByJenis.get(kunciEjaan(jenis)) ?? 0,
      terakhirDicek: v.terakhirDicek ? new Date(v.terakhirDicek).toISOString() : null,
    }))
    .sort((a, b) => b.total - a.total || a.jenis.localeCompare(b.jenis));

  return {
    success: true,
    jenisList,
    totalStock: totalCGA1 + totalCGA2,
    totalCGA1,
    totalCGA2,
    totalCGA3,
    fisikTotal,
    atLebihTotal: atl.rows.reduce((n, r) => n + r.n, 0),
    totalTersedia, totalDialokasikan, totalFisikBermasalah,
    updatedAt: (last?.t as string | null | undefined) ?? null,
  };
}
