import Kerangka from "@/components/so-toko/Kerangka";
import DataSo from "@/components/so-toko/DataSo";

export default function DataSoAsPage() {
  return (
    <Kerangka judul="Data SO AS" keterangan="Hasil SO aset toko oleh AS dari laporan Oracle MONITORING_OAT (Tanggal OAT = tanggal Opname Aktiva Tetap), per bulan, file FRC & REG.">
      <DataSo sumber="AS" />
    </Kerangka>
  );
}
