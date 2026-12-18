// Meja Mutasi (ROADMAP 9t) — saran kode aset untuk item SJ keluar yang belum ber-kode.
// Murni (tanpa I/O) supaya bisa diuji; dipakai server (src/server/modules/mutasi/meja.ts).
//
// Urutan kerja (meniru cara Fillian memilih kode secara manual):
//   1. Item ber-SN: cari aset DAT yang deskripsinya memuat SN itu (huruf/angka saja, tanpa beda
//      besar-kecil, SN minimal 5 karakter). Tepat 1 aset bebas → saran "SN cocok".
//   2. Sisanya: aset BEBAS (lihat PoolAsset.bebas) dengan jenis sama (merk sama bila diisi di SJ) dari gudang yang sesuai
//      — barang baru → CGA1, bekas → CGA2. CGA3 (calon pemusnahan) tidak pernah disarankan.
//      Kode terkecil dulu (aset paling lama masuk keluar duluan).
//   Satu aset hanya disarankan untuk satu item. User tetap bebas mengganti kode.

export interface SaranItem {
  item_id: string;
  jenis: string;
  merk: string;
  serial_number: string;
  is_baru: boolean;
}

export interface PoolAsset {
  kode_asset: string;
  deskripsi: string;
  jenis: string;
  merk: string;
  gudang: string;    // CGA1 / CGA2 / CGA3 (dari kolom toko DAT)
  bebas: boolean;    // tidak Allocated, tidak dipakai item SJ aktif, tanpa Kode Tujuan, fisik Baik / belum dicek (10a)
}

export type SaranAlasan = "sn" | "sejenis" | "sejenis_merk_beda" | "sn_terpakai" | "sn_ganda" | "kosong";

export interface Saran {
  item_id: string;
  kode_asset: string | null;
  alasan: SaranAlasan;
  catatan: string;          // penjelasan singkat untuk user
  kandidat: string[];       // kode lain yang bisa dipilih (maks. 20)
}

export const norm = (s: string) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const same = (a: string, b: string) => (a ?? "").trim().toUpperCase() === (b ?? "").trim().toUpperCase();
const gudangFor = (it: SaranItem) => (it.is_baru ? "CGA1" : "CGA2");
export const SN_MIN = 5;
const MAX_KANDIDAT = 20;

export function buildSaran(items: SaranItem[], pool: PoolAsset[]): Saran[] {
  const sorted = pool.slice().sort((a, b) => a.kode_asset.localeCompare(b.kode_asset));
  const dipakai = new Set<string>();       // sudah disarankan ke item lain di putaran ini
  const out = new Map<string, Saran>();

  // 1) SN
  for (const it of items) {
    const sn = norm(it.serial_number);
    if (sn.length < SN_MIN) continue;
    const hits = sorted.filter((a) => norm(a.deskripsi).includes(sn));
    if (hits.length === 0) continue;
    const bebas = hits.filter((a) => a.bebas && a.gudang !== "CGA3" && !dipakai.has(a.kode_asset));
    if (bebas.length === 1) {
      dipakai.add(bebas[0].kode_asset);
      out.set(it.item_id, { item_id: it.item_id, kode_asset: bebas[0].kode_asset, alasan: "sn", catatan: `SN ${it.serial_number.trim()} ditemukan di deskripsi DAT`, kandidat: [] });
    } else if (bebas.length > 1) {
      out.set(it.item_id, { item_id: it.item_id, kode_asset: null, alasan: "sn_ganda", catatan: `SN cocok dengan ${bebas.length} aset — pilih sendiri`, kandidat: bebas.slice(0, MAX_KANDIDAT).map((a) => a.kode_asset) });
    } else {
      out.set(it.item_id, { item_id: it.item_id, kode_asset: null, alasan: "sn_terpakai", catatan: `SN cocok dengan ${hits.map((h) => h.kode_asset).join(", ")} tapi sudah terpakai / di CGA3`, kandidat: [] });
    }
  }

  // 2) jenis (+ merk) dari gudang yang sesuai
  for (const it of items) {
    if (out.has(it.item_id) && out.get(it.item_id)!.alasan !== "sn_terpakai") continue;
    const g = gudangFor(it);
    const cocokJenis = sorted.filter((a) => a.bebas && a.gudang === g && same(a.jenis, it.jenis) && !dipakai.has(a.kode_asset));
    const cocokMerk = it.merk.trim() ? cocokJenis.filter((a) => same(a.merk, it.merk)) : cocokJenis;
    const pilihan = cocokMerk.length > 0 ? cocokMerk : cocokJenis;
    const prev = out.get(it.item_id);
    if (pilihan.length === 0) {
      out.set(it.item_id, {
        item_id: it.item_id, kode_asset: null, alasan: prev?.alasan ?? "kosong",
        catatan: prev?.catatan ?? `Tidak ada ${it.jenis || "aset"} bebas di ${g}`, kandidat: [],
      });
      continue;
    }
    const pick = pilihan[0];
    dipakai.add(pick.kode_asset);
    const merkBeda = it.merk.trim() !== "" && cocokMerk.length === 0;
    out.set(it.item_id, {
      item_id: it.item_id,
      kode_asset: pick.kode_asset,
      alasan: merkBeda ? "sejenis_merk_beda" : "sejenis",
      catatan: (prev ? prev.catatan + "; " : "") +
        (merkBeda ? `${it.jenis} ${g} — merk ${it.merk} tidak ada, dipilih ${pick.merk || "merk lain"}` : `${it.jenis} bebas di ${g} (kode terlama)`),
      kandidat: pilihan.slice(1, MAX_KANDIDAT + 1).map((a) => a.kode_asset),
    });
  }

  return items.map((it) => out.get(it.item_id) ?? { item_id: it.item_id, kode_asset: null, alasan: "kosong", catatan: "Tidak ada saran", kandidat: [] });
}
