import Kerangka from "@/components/so-toko/Kerangka";
import PembagianArea from "@/components/so-as/PembagianArea";

export default function PembagianAreaPage() {
  return (
    <Kerangka judul="Pembagian Area" keterangan="Toko → AS → AM per periode, dari file pembagian area hasil meeting cabang.">
      <PembagianArea />
    </Kerangka>
  );
}
