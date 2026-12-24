// Indikator "DAT terakhir / LPP terakhir" di Sidebar. Sidebar memuat waktunya sekali saat halaman dibuka; setelah upload
// berhasil halaman upload memanggil segarkanFreshness() supaya Sidebar langsung menampilkan waktu upload yang baru
// (Catatan User 21 Des: jam di Sidebar tidak sesuai waktu upload).
export const FRESHNESS_EVENT = "smartwms:freshness";

export function segarkanFreshness() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(FRESHNESS_EVENT));
}
