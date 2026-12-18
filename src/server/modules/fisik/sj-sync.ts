import "server-only";
import type { Transaction } from "kysely";
import type { DB } from "@/server/db/types";
import type { FisikStatus } from "@/lib/fisik";

// ══════════════════════════════════════════════════════════════════════════
// Data Fisik otomatis dari Surat Jalan (ROADMAP 10b, ARCHITECTURE D-44).
//
// Dipanggil DI DALAM transaksi SJ setiap kali kode aset sebuah item berubah: SJ dibuat / diedit /
// dihapus, atau kode diisi di Rekap Alokasi / Meja Mutasi. Untuk tiap kode yang terdampak, status
// fisik diturunkan dari transaksi SJ TERAKHIR (tanggal terbaru, pengikat created_at; SJ draft diabaikan):
//   SJ keluar → "mutasi"
//   SJ masuk  → kondisi item di form SJ Masuk (baik / rusak / service; kosong = baik)
//   tidak ada SJ lagi (kode dilepas) → kembali ke status terakhir yang BUKAN dari SJ (manual / stock
//     opname) menurut riwayat; tidak pernah ada → "belum dicek" (baris dihapus)
// Perubahan manual sesudahnya tetap berlaku sampai ada kejadian SJ baru untuk kode itu.
// ══════════════════════════════════════════════════════════════════════════

type Trx = Transaction<DB>;

export async function syncFisikFromSJ(trx: Trx, kodes: Iterable<string | null | undefined>, by: string): Promise<void> {
  const list = [...new Set([...kodes].map((k) => (k ?? "").trim()).filter(Boolean))];
  if (list.length === 0) return;

  const latest = await trx
    .selectFrom("surat_jalan_items as i")
    .innerJoin("surat_jalan as s", "s.id", "i.sj_id")
    .select(["i.kode_asset", "i.kondisi", "s.jenis", "s.no_sj"])
    .distinctOn("i.kode_asset")
    .where("i.kode_asset", "in", list)
    .where("i.is_aktiva", "=", true) // barang non-AT tidak memakai kode aset → tidak memengaruhi Data Fisik
    .where("s.status", "<>", "draft")
    .orderBy("i.kode_asset")
    .orderBy("s.tanggal", "desc")
    .orderBy("s.created_at", "desc")
    .execute();
  const bySj = new Map(latest.map((r) => [r.kode_asset as string, r]));
  const current = new Map(
    (await trx.selectFrom("asset_fisik").selectAll().where("kode_asset", "in", list).forUpdate().execute()).map((r) => [r.kode_asset, r]),
  );

  for (const kode of list) {
    const cur = current.get(kode);
    const sj = bySj.get(kode);

    if (sj) {
      const target: FisikStatus = sj.jenis === "masuk" ? ((sj.kondisi as FisikStatus | null) ?? "baik") : "mutasi";
      if (cur && cur.status === target && cur.sumber === "sj") continue;
      if (cur && cur.status === target) {
        // Status sudah sama (mis. diisi manual) — cukup tandai sumbernya, tanpa riwayat baru.
        await trx.updateTable("asset_fisik").set({ sumber: "sj" }).where("kode_asset", "=", kode).execute();
        continue;
      }
      const values = { status: target, peminjam: "", dipinjam_sejak: null, sumber: "sj" as const, updated_by: by, updated_at: new Date() };
      await trx.insertInto("asset_fisik").values({ kode_asset: kode, lokasi: "", keterangan: "", ...values })
        .onConflict((oc) => oc.column("kode_asset").doUpdateSet(values)).execute();
      await trx.insertInto("asset_fisik_log").values({
        kode_asset: kode, status_lama: cur?.status ?? null, status_baru: target,
        lokasi_lama: cur ? cur.lokasi : null, lokasi_baru: cur?.lokasi ?? "",
        catatan: sj.jenis === "masuk" ? "diterima lewat SJ masuk" : "dikirim lewat SJ keluar",
        sumber: "sj", ref: sj.no_sj ?? "", oleh: by,
      }).execute();
      continue;
    }

    // Kode tidak dipakai SJ mana pun lagi → hanya kembalikan bila status sekarang berasal dari SJ.
    if (!cur || cur.sumber !== "sj") continue;
    // Hanya riwayat yang MENGUBAH status: SO / edit manual yang sekadar membenarkan status dari SJ (mis. SO M untuk
    // aset yang memang dialokasikan, atau hanya mengisi lokasi) bukan "status asli" sebelum SJ (bedah 18 Des).
    const asli = await trx.selectFrom("asset_fisik_log").select(["status_baru", "lokasi_baru"])
      .where("kode_asset", "=", kode).where("sumber", "<>", "sj")
      .where((eb) => eb("status_lama", "is distinct from", eb.ref("status_baru")))
      .orderBy("created_at", "desc").orderBy("id", "desc").limit(1).executeTakeFirst();
    // Peminjam tidak ikut disimpan di riwayat → status "dipinjam" tidak bisa dipulihkan utuh; pakai "baik".
    const pulih = asli ? (asli.status_baru === "dipinjam" ? "baik" : asli.status_baru) : null;
    if (asli && pulih) {
      await trx.updateTable("asset_fisik")
        .set({ status: pulih, sumber: "manual", peminjam: "", dipinjam_sejak: null, updated_by: by, updated_at: new Date() })
        .where("kode_asset", "=", kode).execute();
    } else {
      await trx.deleteFrom("asset_fisik").where("kode_asset", "=", kode).execute();
    }
    await trx.insertInto("asset_fisik_log").values({
      kode_asset: kode, status_lama: cur.status, status_baru: pulih ?? "belum",
      lokasi_lama: cur.lokasi, lokasi_baru: cur.lokasi,
      catatan: "kode dilepas dari Surat Jalan — status dikembalikan", sumber: "sj", ref: "", oleh: by,
    }).execute();
  }
}
