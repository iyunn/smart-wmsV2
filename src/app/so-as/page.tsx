import { redirect } from "next/navigation";

// Halaman lama SO Aktiva AS (bertab, 14a–14d2) — sejak 14c pindah ke menu Monitoring SO Toko.
export default function SoAsLama() {
  redirect("/so-toko");
}
