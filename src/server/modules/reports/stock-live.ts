import "server-only";
import { db } from "@/server/db";
import { extractCGA } from "@/server/modules/assets/cga";
import { latestTujuanByKode } from "@/server/modules/assets/queries";
import { type FisikStatus, fisikTersedia } from "@/lib/fisik";

// Live Stock: jumlah item per jenis, CGA1 + CGA2 saja (CGA3 = calon musnah, bukan stock).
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
}
export interface LiveStockResponse {
  success: boolean; jenisList: JenisStock[]; totalStock: number; totalCGA1: number; totalCGA2: number;
  totalTersedia: number; totalDialokasikan: number; totalFisikBermasalah: number;
  updatedAt: string | null; error?: string;
}

export async function getLiveStock(): Promise<LiveStockResponse> {
  const [rows, last, tujuan] = await Promise.all([
    db
      .selectFrom("assets_clean as c")
      .innerJoin("assets_raw as r", "r.id", "c.raw_id")
      .leftJoin("asset_fisik as f", "f.kode_asset", "r.kode_asset")
      .select(["c.jenis", "c.merk", "r.toko", "r.kategori_oracle", "r.sub_coce", "r.kode_asset", "c.tag", "f.status as fisik"])
      .orderBy("r.kode_asset")
      .execute(),
    db.selectFrom("assets_raw").select((eb) => eb.fn.max("uploaded_at").as("t")).executeTakeFirst(),
    latestTujuanByKode(),
  ]);

  const jenisMap = new Map<string, {
    total: number; cga1: number; cga2: number; kategori: string; merk: Map<string, number>;
    nonProdsus: number; nonProdsusCga1: number; nonProdsusCga2: number;
    prodsus: number; prodsusCga1: number; prodsusCga2: number; subCoce: Map<string, number>;
    tersedia: number; tersediaCga1: number; tersediaCga2: number; dialokasikan: number; fisikBermasalah: number;
  }>();
  let totalCGA1 = 0;
  let totalCGA2 = 0;
  let totalTersedia = 0, totalDialokasikan = 0, totalFisikBermasalah = 0;

  for (const row of rows) {
    const cga = extractCGA(row.toko);
    if (cga !== "CGA1" && cga !== "CGA2") continue;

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
      };
      jenisMap.set(jenis, j);
    }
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
    }))
    .sort((a, b) => b.total - a.total || a.jenis.localeCompare(b.jenis));

  return {
    success: true,
    jenisList,
    totalStock: totalCGA1 + totalCGA2,
    totalCGA1,
    totalCGA2,
    totalTersedia, totalDialokasikan, totalFisikBermasalah,
    updatedAt: (last?.t as string | null | undefined) ?? null,
  };
}
