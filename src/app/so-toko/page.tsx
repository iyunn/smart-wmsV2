"use client";

import { useRouter } from "next/navigation";
import Kerangka from "@/components/so-toko/Kerangka";
import Analisa from "@/components/so-as/Analisa";

export default function AnalisaSoAsPage() {
  const router = useRouter();
  return (
    <Kerangka judul="Analisa SO AS" keterangan="Progres SO aset toko oleh Area Supervisor per AM / AS — pembagian area × jawaban Gform × data SO AS.">
      <Analisa keTab={(t) => router.push(t === "area" ? "/so-toko/area" : t === "data" ? "/so-toko/data-so-as" : "/so-toko/gform")} />
    </Kerangka>
  );
}
