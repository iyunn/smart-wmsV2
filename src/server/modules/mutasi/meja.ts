import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import { type PoolAsset, type Saran, buildSaran, diagnosa } from "@/lib/mutasiSaran";
import { type FisikStatus, fisikTersedia } from "@/lib/fisik";
import { latestTujuanByKode } from "@/server/modules/assets/queries";
import { ReportError, listReportItems, patchAllocation } from "@/server/modules/sj/report";
import { daftarSubCoce, petaOracle } from "@/server/modules/mutasi/oracle-ekspor";

// ══════════════════════════════════════════════════════════════════════════
// Meja Mutasi (ROADMAP 9t) — antrean item SJ KELUAR yang perlu dimutasi di Oracle.
//   perlu_kode  : barang aktiva tanpa kode aset → disertai saran kode (src/lib/mutasiSaran.ts)
//   siap_oracle : sudah ber-kode, Mutasi Oracle belum dicentang, kode masih ada di DAT
// SJ draft dan SJ masuk tidak ikut. Data diambil dari Rekap Alokasi (listReportItems) supaya
// aturan "sudah mutasi" sama persis dengan halaman itu.
// ══════════════════════════════════════════════════════════════════════════

export interface AsetInfo { kode_asset: string; deskripsi: string; jenis: string; merk: string; gudang: string; fisik: FisikStatus | null }

const gudangOf = (toko: string | null) => /CGA\s*([123])/i.exec(toko ?? "")?.[0].replace(/\s+/g, "").toUpperCase() ?? (toko ?? "").trim();

/** Kode yang sedang dipakai item SJ aktif (belum dianggap mutasi) → tidak boleh dipakai item lain. */
function activeKodes(items: Awaited<ReturnType<typeof listReportItems>>, exceptItemId?: string) {
  const s = new Map<string, string>();
  for (const it of items) {
    const k = it.kode_asset.trim();
    // barang non-AT tidak memakai kode aset → kodenya diabaikan
    if (k && it.is_aktiva && !it.is_mutated && it.item_id !== exceptItemId && !s.has(k)) s.set(k, it.no_sj);
  }
  return s;
}

async function loadPool(items: Awaited<ReturnType<typeof listReportItems>>): Promise<PoolAsset[]> {
  const [rows, latest] = await Promise.all([
    // 10a: catatan Monitoring TIDAK lagi dipakai (isinya bisa sekadar posisi barang). Yang menentukan adalah Data Fisik —
    // 11e: status fisik ikut dikirim ke buildSaran (Baik > belum dicek > Rusak/Service; Hilang/Dipinjam/Mutasi tidak pernah).
    sql<{ kode_asset: string; deskripsi: string | null; jenis: string | null; merk: string | null; toko: string | null; tag: string | null; fisik: string | null }>`
      select r.kode_asset, r.deskripsi, c.jenis, c.merk, r.toko, c.tag, f.status as fisik
      from assets_raw r
      join assets_clean c on c.raw_id = r.id
      left join asset_fisik f on f.kode_asset = r.kode_asset
      where coalesce(r.kode_asset, '') <> ''`.execute(db),
    latestTujuanByKode(),
  ]);
  const aktif = activeKodes(items);
  return rows.rows.map((r) => ({
    kode_asset: r.kode_asset,
    deskripsi: r.deskripsi ?? "",
    jenis: r.jenis ?? "",
    merk: r.merk ?? "",
    gudang: gudangOf(r.toko),
    bebas: r.tag !== "Allocated" && !aktif.has(r.kode_asset) && !latest.has(r.kode_asset),
    fisik: (r.fisik as FisikStatus | null) ?? null,
    // 11g: alasan tidak bebas — ditampilkan di "Kenapa kode ini?"
    ket: aktif.has(r.kode_asset) ? `Dipakai ${aktif.get(r.kode_asset)} (belum mutasi)`
      : latest.has(r.kode_asset) ? `Punya Kode Tujuan ${latest.get(r.kode_asset)!.kode} (SJ keluar terakhir ${latest.get(r.kode_asset)!.no_sj})`
      : r.tag === "Allocated" ? "Tag Allocated di DAT" : undefined,
  }));
}

async function hitungSaran() {
  const all = await listReportItems();
  const antre = all.filter((it) => it.jenis_sj === "keluar" && it.is_aktiva && it.status !== "draft" && !it.is_mutated && !it.mutasi_oracle);
  const perlu = antre.filter((it) => !it.kode_asset.trim());
  const siap = antre.filter((it) => it.kode_asset.trim());

  const pool = await loadPool(all);
  // Item paling lama dulu supaya SJ yang lebih dulu dibuat mendapat aset lebih dulu.
  const urut = perlu.slice().sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.no_sj.localeCompare(b.no_sj) || a.urutan - b.urutan);
  const saranItems = urut.map((it) => ({ item_id: it.item_id, jenis: it.jenis, merk: it.merk, serial_number: it.serial_number, is_baru: it.is_baru }));
  const saranList = buildSaran(saranItems, pool);
  return { urut, siap, pool, saranItems, saranList };
}

/** 11g — "Kenapa kode ini?": semua aset sejenis untuk satu item + statusnya (bebas / dipakai item lain / tidak bebas …). */
export async function diagnosaItem(itemId: string) {
  const { urut, pool, saranItems, saranList } = await hitungSaran();
  const it = saranItems.find((x) => x.item_id === itemId);
  if (!it) return null;
  const byId = new Map(urut.map((x) => [x.item_id, x]));
  const label = (id: string) => { const x = byId.get(id); return x ? `${x.no_sj} (${x.is_baru ? "baru" : "bekas"}${x.merk ? ` ${x.merk}` : ""})` : "item lain"; };
  return diagnosa(it, pool, saranList, label);
}

export async function getMejaMutasi() {
  const { urut, siap, pool, saranList } = await hitungSaran();
  const saran = new Map<string, Saran>(saranList.map((s) => [s.item_id, s]));

  const byKode = new Map(pool.map((p) => [p.kode_asset, p]));
  const aset: Record<string, AsetInfo> = {};
  const addAset = (k: string | null | undefined) => {
    const p = k ? byKode.get(k) : undefined;
    if (p) aset[p.kode_asset] = { kode_asset: p.kode_asset, deskripsi: p.deskripsi, jenis: p.jenis, merk: p.merk, gudang: p.gudang, fisik: p.fisik ?? null };
  };
  for (const s of saran.values()) { addAset(s.kode_asset); s.kandidat.forEach(addAset); }
  siap.forEach((it) => addAset(it.kode_asset));

  // Stok bebas per jenis & gudang (info kekurangan stok).
  const stok: Record<string, { CGA1: number; CGA2: number }> = {};
  for (const p of pool) {
    if (!p.bebas || !fisikTersedia(p.fisik ?? null) || (p.gudang !== "CGA1" && p.gudang !== "CGA2")) continue;
    const j = p.jenis || "-";
    stok[j] ??= { CGA1: 0, CGA2: 0 };
    stok[j][p.gudang as "CGA1" | "CGA2"]++;
  }

  // 12a: usulan isian CSV TEMPLATE_ASSIGNMENT Oracle untuk item siap mutasi
  const [oracle, sub_coce] = await Promise.all([petaOracle(siap), daftarSubCoce()]);

  return {
    perlu_kode: urut.map((it) => ({ ...it, saran: saran.get(it.item_id)! })),
    siap_oracle: siap.map((it) => ({ ...it, oracle: oracle[it.item_id] })),
    sub_coce,
    aset,
    stok,
  };
}

/** Cari aset untuk dipilih manual: kode / deskripsi / SN (maks. 30, bebas di atas). */
export async function cariAset(q: string) {
  const all = await listReportItems();
  const pool = await loadPool(all);
  const n = q.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (n.length < 3) return [];
  return pool
    .filter((p) => p.kode_asset.toUpperCase().replace(/[^A-Z0-9]/g, "").includes(n) || p.deskripsi.toUpperCase().replace(/[^A-Z0-9]/g, "").includes(n))
    .map((p) => ({ ...p, bebas: p.bebas && p.gudang !== "CGA3" && fisikTersedia(p.fisik ?? null) }))
    .sort((a, b) => Number(b.bebas) - Number(a.bebas) || a.kode_asset.localeCompare(b.kode_asset))
    .slice(0, 30);
}

export interface TerapkanHasil { item_id: string; ok: boolean; error?: string; butuh_konfirmasi?: boolean }

/** Simpan kode aset untuk beberapa item sekaligus. Tiap item divalidasi & disimpan terpisah. */
export async function terapkanKode(assignments: { item_id: string; kode_asset: string; konfirmasi?: boolean }[], by = ""): Promise<TerapkanHasil[]> {
  const all = await listReportItems();
  const byId = new Map(all.map((it) => [it.item_id, it]));
  const datKode = new Set((await db.selectFrom("assets_raw").select("kode_asset").execute()).map((r) => r.kode_asset));
  const dipakai = activeKodes(all);
  const dalamBatch = new Map<string, string>();
  const hasil: TerapkanHasil[] = [];

  for (const a of assignments) {
    const kode = a.kode_asset.trim();
    const it = byId.get(a.item_id);
    const fail = (error: string) => hasil.push({ item_id: a.item_id, ok: false, error });
    if (!it) { fail("Item SJ tidak ditemukan."); continue; }
    if (it.jenis_sj !== "keluar") { fail("Hanya untuk SJ keluar."); continue; }
    if (!kode) { fail("Kode aset kosong."); continue; }
    if (!datKode.has(kode)) { fail(`Kode ${kode} tidak ada di DAT.`); continue; }
    const pemakai = dipakai.get(kode);
    if (pemakai && it.kode_asset.trim() !== kode) { fail(`Kode ${kode} sudah dipakai di ${pemakai}.`); continue; }
    if (dalamBatch.has(kode)) { fail(`Kode ${kode} dipilih dua kali.`); continue; }
    try {
      await patchAllocation({ item_id: it.item_id, kode_asset: kode, konfirmasi: a.konfirmasi === true }, by);
      dalamBatch.set(kode, it.item_id);
      dipakai.set(kode, it.no_sj);
      hasil.push({ item_id: it.item_id, ok: true });
    } catch (err) {
      if (err instanceof ReportError && err.extra?.butuh_konfirmasi) {
        hasil.push({ item_id: a.item_id, ok: false, error: err.message, butuh_konfirmasi: true });
      } else fail(err instanceof ReportError ? err.message : "Gagal menyimpan.");
    }
  }
  return hasil;
}
