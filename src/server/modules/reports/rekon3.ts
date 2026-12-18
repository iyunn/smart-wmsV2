import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { extractCGACodeLoose } from "@/server/modules/assets/cga";
import { latestTujuanByKode } from "@/server/modules/assets/queries";
import type { FisikStatus } from "@/lib/fisik";
import { KATEGORI3, type Kategori3, type Tingkat, URUTAN_KATEGORI, klasifikasi3 } from "@/lib/rekon3";

// Rekonsiliasi 3 arah (ROADMAP 10e): DAT × LPP × Data Fisik per kode aset. Semesta = kode yang ada di DAT, LPP,
// atau Data Fisik. Kode yang hanya muncul di riwayat SJ (tanpa data fisik) tidak ikut — itu urusan rekonsiliasi
// DAT vs LPP (kondisi 5).

export interface Rekon3Item {
  kode_asset: string;
  deskripsi: string;
  jenis: string;
  dat: string | null;
  lpp: string | null;
  fisik: FisikStatus | null;
  fisik_at: string | null;
  fisik_sumber: string;
  peminjam: string;
  tujuan: string;        // kode toko tujuan alokasi (SJ keluar ber-AT terakhir), "" bila tidak ada
  no_sj: string;
  perolehan: number;
  kategori: Kategori3;
}
export interface Rekon3Result {
  dibuat: string;
  total: number;
  per_kategori: Record<Kategori3, number>;
  per_tingkat: Record<Tingkat, number>;
  /** nilai perolehan aset berkategori "hilang_tercatat" */
  nilai_hilang: number;
  sumber: { dat: number; lpp: number; fisik: number; lpp_terakhir: string | null; dat_terakhir: string | null };
  items: Rekon3Item[];
}

/** Timestamp dari pg (Date / teks dengan "T", lihat type parser) → ISO; tidak valid → null. */
function isoAtauNull(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export async function rekonsiliasi3(): Promise<Rekon3Result> {
  const [dat, lpp, fisik, tujuan, masuk, waktu] = await Promise.all([
    db.selectFrom("assets_raw as r").leftJoin("assets_clean as c", "c.raw_id", "r.id")
      .select(["r.kode_asset", "r.toko", "r.deskripsi", "r.biaya_perolehan", "c.jenis"]).execute(),
    db.selectFrom("lpp_raw").select(["kode_asset", "toko", "deskripsi"]).orderBy("kode_asset").orderBy("id").execute(),
    db.selectFrom("asset_fisik").select(["kode_asset", "status", "updated_at", "sumber", "peminjam"]).execute(),
    latestTujuanByKode(),
    sql<{ kode_asset: string }>`
      select kode_asset from (
        select distinct on (btrim(i.kode_asset)) btrim(i.kode_asset) as kode_asset, s.jenis
        from surat_jalan_items i join surat_jalan s on s.id = i.sj_id
        where i.is_aktiva and s.status <> 'draft' and coalesce(btrim(i.kode_asset), '') <> ''
        order by btrim(i.kode_asset), s.tanggal desc, s.created_at desc
      ) t where t.jenis = 'masuk'`.execute(db),
    sql<{ dat: Date | string | null; lpp: Date | string | null }>`
      select (select max(uploaded_at) from assets_raw) as dat, (select max(uploaded_at) from lpp_raw) as lpp`.execute(db),
  ]);

  const datMap = new Map<string, { gudang: string; deskripsi: string; perolehan: number; jenis: string }>();
  for (const r of dat) {
    const k = (r.kode_asset ?? "").trim();
    if (k) datMap.set(k, { gudang: extractCGACodeLoose(r.toko ?? ""), deskripsi: r.deskripsi ?? "", perolehan: Number(r.biaya_perolehan ?? 0), jenis: r.jenis ?? "" });
  }
  const lppMap = new Map<string, { gudang: string; deskripsi: string }>();
  for (const r of lpp) {
    const k = (r.kode_asset ?? "").trim();
    if (k) lppMap.set(k, { gudang: extractCGACodeLoose(r.toko ?? ""), deskripsi: r.deskripsi ?? "" });
  }
  const fisikMap = new Map(fisik.map((f) => [f.kode_asset, f]));
  const masukSet = new Set(masuk.rows.map((r) => r.kode_asset));

  const per_kategori = Object.fromEntries(URUTAN_KATEGORI.map((k) => [k, 0])) as Record<Kategori3, number>;
  const per_tingkat: Record<Tingkat, number> = { tindakan: 0, cek: 0, sesuai: 0 };
  let nilai_hilang = 0;
  const items: Rekon3Item[] = [];
  for (const kode of new Set([...datMap.keys(), ...lppMap.keys(), ...fisikMap.keys()])) {
    const d = datMap.get(kode), l = lppMap.get(kode), f = fisikMap.get(kode);
    const kategori = klasifikasi3({ dat: d?.gudang ?? null, lpp: l?.gudang ?? null, fisik: (f?.status as FisikStatus) ?? null, masukTerakhir: masukSet.has(kode) });
    per_kategori[kategori]++;
    per_tingkat[KATEGORI3[kategori].tingkat]++;
    if (kategori === "hilang_tercatat") nilai_hilang += d?.perolehan ?? 0;
    const t = tujuan.get(kode);
    items.push({
      kode_asset: kode, deskripsi: d?.deskripsi || l?.deskripsi || "", jenis: d?.jenis ?? "",
      dat: d?.gudang ?? null, lpp: l?.gudang ?? null,
      fisik: (f?.status as FisikStatus) ?? null, fisik_at: f ? new Date(f.updated_at).toISOString() : null,
      fisik_sumber: f?.sumber ?? "", peminjam: f?.peminjam ?? "",
      tujuan: t?.kode ?? "", no_sj: t?.no_sj ?? "", perolehan: d?.perolehan ?? 0, kategori,
    });
  }
  const urut = new Map(URUTAN_KATEGORI.map((k, i) => [k, i]));
  items.sort((a, b) => urut.get(a.kategori)! - urut.get(b.kategori)! || a.kode_asset.localeCompare(b.kode_asset));
  return {
    dibuat: new Date().toISOString(), total: items.length, per_kategori, per_tingkat, nilai_hilang,
    sumber: { dat: datMap.size, lpp: lppMap.size, fisik: fisikMap.size, dat_terakhir: isoAtauNull(waktu.rows[0]?.dat), lpp_terakhir: isoAtauNull(waktu.rows[0]?.lpp) },
    items,
  };
}
