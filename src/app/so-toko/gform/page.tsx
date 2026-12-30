import Kerangka from "@/components/so-toko/Kerangka";
import JawabanGform from "@/components/so-as/JawabanGform";

export default function JawabanGformPage() {
  return (
    <Kerangka judul="Jawaban Gform" keterangan={"Jawaban Gform SO aset toko oleh Area Supervisor — ditarik dari spreadsheet jawaban saat tombol \"Tarik data\" ditekan."}>
      <JawabanGform />
    </Kerangka>
  );
}
