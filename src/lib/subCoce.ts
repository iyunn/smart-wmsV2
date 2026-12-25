// Tahap 12c — tebakan Sub Coce (NEW_SUB_DEPT) untuk CSV TEMPLATE_ASSIGNMENT Oracle, tanpa user mengisi sub-coce di SJ.
// Catatan Fillian 25 Des: sub-coce = peruntukan produk khusus (PCAFE, YCGOLD, GRILLFOOD, SAYB, STEAMED, SRNPNJ, …);
// satu jenis barang bisa beberapa sub-coce (Meja Display D1: GRILLFOOD/SAYB/STEAMED/default; Mesin Penyegel Gelas:
// PCAFE/YCGOLD); sub-coce aset bisa diubah kapan saja (jadi sub-coce DAT per kode bukan patokan); satu toko biasanya
// hanya menjual satu merek kopi (PCAFE atau YCGOLD); data aturan lengkap belum tersedia → SmartWMS BELAJAR dari data.
//
// Urutan sumber (yang pertama punya jawaban dipakai):
//   1. kata di keterangan item SJ ("point cafe", "yummy", "sosis", kode sub-coce, …)
//   2. statistik jenis barang (DAT + riwayat CSV Oracle): bila jenis itu selalu satu sub-coce (≥ 3 data) → itu
//   3. jenis yang paling sering default (Meja Display D1) → default, pilihan lain ditampilkan
//   4. jenis produk khusus "bisa beberapa" (Mesin Penyegel Gelas): teman satu SJ yang sub-coce-nya pasti → ikut
//   5. … riwayat toko tujuan di CSV Oracle (toko biasanya satu merek kopi) → ikut; selain itu WAJIB dipilih user
//   6. tidak ada data → default 00000000
// Murni supaya bisa diuji.

export const SUB_DEFAULT = "00000000";
const kunci = (s: string | null | undefined) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const normSub = (s: string | number | null | undefined) => {
  const v = String(s ?? "").trim().toUpperCase();
  return !v || /^0+$/.test(v) ? SUB_DEFAULT : v;
};

/** Kata di keterangan → sub-coce (merek / produk khusus yang disebut Fillian). Yang lebih panjang dicek dulu. */
const ALIAS: { kata: string; sub: string }[] = [
  { kata: "YUMMY COFFEE GOLD", sub: "YCGOLD" }, { kata: "YUMMYCOFFEEGOLD", sub: "YCGOLD" }, { kata: "YCGOLD", sub: "YCGOLD" },
  { kata: "YUMMY COFFEE", sub: "YCOFFEE" }, { kata: "YCOFFEE", sub: "YCOFFEE" },
  { kata: "POINT CAFE", sub: "PCAFE" }, { kata: "POINT COFFEE", sub: "PCAFE" }, { kata: "PCAFE", sub: "PCAFE" },
  { kata: "SAYBREAD", sub: "SAYB" }, { kata: "SAY BREAD", sub: "SAYB" },
  { kata: "SOSIS", sub: "GRILLFOOD" }, { kata: "GRILLFOOD", sub: "GRILLFOOD" }, { kata: "GRILL", sub: "GRILLFOOD" },
  { kata: "STEAMFOOD", sub: "STEAMED" }, { kata: "STEAMED", sub: "STEAMED" }, { kata: "STEAM", sub: "STEAMED" },
  { kata: "SARANA PENUNJANG", sub: "SRNPNJ" }, { kata: "SRNPNJ", sub: "SRNPNJ" },
];

/** Sub-coce dari keterangan: alias di atas, atau kode sub-coce yang dikenal ditulis sebagai kata utuh. */
export function subDariKeterangan(ket: string | null | undefined, kodeDikenal: Iterable<string> = []): string | null {
  const t = ` ${(ket ?? "").toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim()} `;
  if (t.trim() === "") return null;
  for (const a of ALIAS) if (t.includes(` ${a.kata} `) || (a.kata.length >= 6 && t.includes(a.kata))) return a.sub;
  for (const k of kodeDikenal) if (k !== SUB_DEFAULT && k.length >= 3 && t.includes(` ${k} `)) return k;
  return null;
}

export type SumberSub = "keterangan" | "statistik" | "sj" | "toko" | "default_umum" | "default" | "pilih";
export interface TebakanSub {
  sub: string;              // "" bila wajib dipilih
  sumber: SumberSub;
  info: string;             // penjelasan singkat untuk user
  opsi: string[];           // pilihan yang pernah dipakai untuk jenis ini (urut terbanyak)
  wajib_pilih: boolean;
}

export interface ItemSub { item_id: string; sj_id: string; jenis: string; keterangan: string; toko: string }
export interface KonteksSub {
  /** kunci jenis → (sub-coce → jumlah data) */
  statJenis: Map<string, Map<string, number>>;
  /** toko → sub-coce non-default yang pernah dikirim, terbaru dulu */
  riwayatToko: Map<string, string[]>;
  kodeDikenal: string[];
}

export function bangunStatJenis(rows: { jenis: string; sub: string; n: number }[]): Map<string, Map<string, number>> {
  const m = new Map<string, Map<string, number>>();
  for (const r of rows) {
    const k = kunci(r.jenis); if (!k || k === "UNKNOWN") continue;
    const s = normSub(r.sub);
    if (!m.has(k)) m.set(k, new Map());
    m.get(k)!.set(s, (m.get(k)!.get(s) ?? 0) + r.n);
  }
  return m;
}

const MIN_PASTI = 3;

export function tebakSubCoce(items: ItemSub[], ctx: KonteksSub): Map<string, TebakanSub> {
  const out = new Map<string, TebakanSub>();
  const opsiOf = (jenis: string) => {
    const st = ctx.statJenis.get(kunci(jenis));
    return st ? [...st.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) : [];
  };
  // putaran 1 — keterangan & jenis yang pasti
  for (const it of items) {
    const entri = opsiOf(it.jenis);
    const opsi = entri.map(([s]) => s);
    const k = subDariKeterangan(it.keterangan, ctx.kodeDikenal);
    if (k) { out.set(it.item_id, { sub: k, sumber: "keterangan", info: `dari keterangan SJ`, opsi, wajib_pilih: false }); continue; }
    const total = entri.reduce((a, [, n]) => a + n, 0);
    if (entri.length === 1 && total >= MIN_PASTI) {
      const s = entri[0][0];
      out.set(it.item_id, { sub: s, sumber: "statistik", info: s === SUB_DEFAULT ? `${it.jenis} selalu default (${total} data)` : `${it.jenis} selalu ${s} (${total} data)`, opsi, wajib_pilih: false });
    }
  }
  // putaran 2 — jenis "bisa beberapa"
  for (const it of items) {
    if (out.has(it.item_id)) continue;
    const entri = opsiOf(it.jenis);
    const opsi = entri.map(([s]) => s);
    if (!entri.length) { out.set(it.item_id, { sub: SUB_DEFAULT, sumber: "default", info: "belum ada data sub-coce untuk jenis ini", opsi: [], wajib_pilih: false }); continue; }
    const nonDef = opsi.filter((s) => s !== SUB_DEFAULT);
    // jenis yang paling sering default (mis. Meja Display D1) tidak ikut teman / riwayat toko — terlalu berisiko
    if (entri[0][0] === SUB_DEFAULT) {
      out.set(it.item_id, { sub: SUB_DEFAULT, sumber: "default_umum", info: `${it.jenis} paling sering default — bisa juga ${nonDef.join(" / ")}`, opsi, wajib_pilih: false });
      continue;
    }
    // 3. teman satu SJ yang pasti
    const teman = items.filter((x) => x.sj_id === it.sj_id && x.item_id !== it.item_id).map((x) => out.get(x.item_id))
      .filter((t): t is TebakanSub => !!t && (t.sumber === "keterangan" || t.sumber === "statistik") && t.sub !== SUB_DEFAULT && nonDef.includes(t.sub));
    if (teman.length) { out.set(it.item_id, { sub: teman[0].sub, sumber: "sj", info: `ikut barang lain di SJ yang sama (${teman[0].sub})`, opsi, wajib_pilih: false }); continue; }
    // 4. riwayat toko tujuan
    const rt = (ctx.riwayatToko.get(it.toko.toUpperCase()) ?? []).find((s) => nonDef.includes(s));
    if (rt) { out.set(it.item_id, { sub: rt, sumber: "toko", info: `toko ${it.toko} sebelumnya menerima ${rt}`, opsi, wajib_pilih: false }); continue; }
    // 5. belum bisa ditebak → wajib dipilih user
    out.set(it.item_id, { sub: "", sumber: "pilih", info: `${it.jenis} bisa ${opsi.join(" / ")} — pilih salah satu`, opsi, wajib_pilih: true });
  }
  return out;
}
