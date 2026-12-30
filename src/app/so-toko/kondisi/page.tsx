"use client";

import Kerangka from "@/components/so-toko/Kerangka";
import KondisiAset from "@/components/so-toko/KondisiAset";

export default function KondisiAsetPage() {
  return (
    <Kerangka judul="Kondisi Aset" keterangan="Rekap qty rusak / hilang / lebih / stiker rusak hasil SO AS per AM / AS, per jenis aset, dan per toko.">
      <KondisiAset />
    </Kerangka>
  );
}
