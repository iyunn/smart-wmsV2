import { describe, expect, it } from "vitest";
import { type ItemSub, SUB_DEFAULT, bangunStatJenis, normSub, subDariKeterangan, tebakSubCoce } from "./subCoce";

const stat = bangunStatJenis([
  { jenis: "MESIN KOPI PC", sub: "PCAFE", n: 12 },
  { jenis: "MESIN KOPI YCG", sub: "YCGOLD", n: 9 }, { jenis: "MESIN KOPI YCG", sub: "YCOFFEE", n: 1 },
  { jenis: "MESIN PENYEGEL GELAS", sub: "PCAFE", n: 6 }, { jenis: "MESIN PENYEGEL GELAS", sub: "YCGOLD", n: 4 },
  { jenis: "MEJA DISPLAY D1", sub: "0", n: 20 }, { jenis: "MEJA DISPLAY D1", sub: "GRILLFOOD", n: 5 }, { jenis: "MEJA DISPLAY D1", sub: "SAYB", n: 3 },
  { jenis: "PC", sub: "0", n: 50 },
]);
const ctx = { statJenis: stat, riwayatToko: new Map([["TU46", ["YCGOLD"]]]), kodeDikenal: ["PCAFE", "YCGOLD", "GRILLFOOD", "SAYB", "STEAMED"] };
const I = (id: string, jenis: string, o: Partial<ItemSub> = {}): ItemSub => ({ item_id: id, sj_id: "sj1", jenis, keterangan: "", toko: "TDKF", ...o });

describe("tebakan Sub Coce (12c)", () => {
  it("normSub & keterangan", () => {
    expect(normSub("0")).toBe(SUB_DEFAULT);
    expect(normSub(" pcafe")).toBe("PCAFE");
    expect(subDariKeterangan("untuk display sosis", [])).toBe("GRILLFOOD");
    expect(subDariKeterangan("Yummy Coffee Gold toko baru", [])).toBe("YCGOLD");
    expect(subDariKeterangan("roti saybread", [])).toBe("SAYB");
    expect(subDariKeterangan("ganti unit rusak", ["PCAFE"])).toBeNull();
    expect(subDariKeterangan("ex RTECHILLED", ["RTECHILLED"])).toBe("RTECHILLED");
  });

  it("jenis yang selalu satu sub-coce → otomatis; jenis default → default", () => {
    const t = tebakSubCoce([I("a", "Mesin Kopi PC"), I("b", "PC")], ctx);
    expect(t.get("a")).toMatchObject({ sub: "PCAFE", sumber: "statistik", wajib_pilih: false });
    expect(t.get("b")).toMatchObject({ sub: SUB_DEFAULT, sumber: "statistik" });
  });

  it("Mesin Penyegel Gelas ikut teman satu SJ (Mesin Kopi PC → PCAFE)", () => {
    const t = tebakSubCoce([I("a", "Mesin Kopi PC"), I("b", "Mesin Penyegel Gelas"), I("c", "Mesin Penyegel Gelas", { sj_id: "sj2" })], ctx);
    expect(t.get("b")).toMatchObject({ sub: "PCAFE", sumber: "sj" });
    expect(t.get("c")).toMatchObject({ sub: "", sumber: "pilih", wajib_pilih: true });   // SJ lain, toko tanpa riwayat
    expect(t.get("c")!.opsi).toEqual(["PCAFE", "YCGOLD"]);
  });

  it("riwayat toko tujuan (toko satu merek kopi)", () => {
    const t = tebakSubCoce([I("a", "Mesin Penyegel Gelas", { toko: "tu46" })], ctx);
    expect(t.get("a")).toMatchObject({ sub: "YCGOLD", sumber: "toko" });
  });

  it("Meja Display D1: keterangan menang; tanpa keterangan → default (pilihan lain ditampilkan)", () => {
    const t = tebakSubCoce([I("a", "Meja Display D1", { keterangan: "display sosis" }), I("b", "Meja Display D1")], ctx);
    expect(t.get("a")).toMatchObject({ sub: "GRILLFOOD", sumber: "keterangan" });
    expect(t.get("b")).toMatchObject({ sub: SUB_DEFAULT, sumber: "default_umum", wajib_pilih: false });
    expect(t.get("b")!.opsi).toEqual([SUB_DEFAULT, "GRILLFOOD", "SAYB"]);
  });

  it("Mesin Kopi YCG: data < pasti karena 2 sub-coce → riwayat / wajib pilih", () => {
    const t = tebakSubCoce([I("a", "Mesin Kopi YCG")], ctx);
    expect(t.get("a")).toMatchObject({ sub: "", wajib_pilih: true });
    expect(t.get("a")!.opsi).toEqual(["YCGOLD", "YCOFFEE"]);
  });

  it("jenis tanpa data → default", () => {
    expect(tebakSubCoce([I("a", "Rak Besi")], ctx).get("a")).toMatchObject({ sub: SUB_DEFAULT, sumber: "default" });
  });
});
