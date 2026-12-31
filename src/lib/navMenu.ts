// Daftar menu Sidebar — SATU sumber untuk Sidebar dan pilihan "Halaman" di Catatan User, supaya pilihan
// halaman selalu sesuai menu yang ada (bug 18 Des: menu Stock Opname / Data Fisik tidak muncul di Catatan Baru).
// Murni (tanpa React) supaya bisa diuji dan dipakai di server. Ikon dipetakan di Sidebar lewat `icon`.

export type NavIcon =
  | "dashboard" | "upload" | "monitor" | "fisik" | "so" | "stock" | "reconciliation" | "classification"
  | "sj" | "target" | "users" | "notes" | "palette" | "info" | "data" | "gear" | "store" | "globe" | "box";

export interface NavChild {
  id: string; label: string; href: string;
  /** hanya Super Admin */
  adminOnly?: boolean;
}
export interface NavMenu {
  id: string;
  label: string;
  icon: NavIcon;
  href?: string;
  children?: NavChild[];
  /** hanya Super Admin */
  adminOnly?: boolean;
}

// Pengelompokan ulang 18 Des (Catatan User "SIDE BAR - PENGELOMPOKAN ULANG"): 14 menu utama → 8.
// id menu lama DIPERTAHANKAN (dipakai tag menu & penanda menu aktif) — yang baru hanya id grup "grup-*".
export const NAV_MENU: NavMenu[] = [
  { id: "dashboard", label: "Dashboard", icon: "dashboard", href: "/" },
  {
    id: "grup-monitoring", label: "Monitoring", icon: "monitor",
    children: [
      { id: "monitoring",     label: "Monitoring DAT", href: "/monitoring" },
      { id: "fisik",          label: "Data Fisik",     href: "/fisik" },
      { id: "stock-live",     label: "Live Stock",     href: "/stock/live" },
      { id: "reconciliation", label: "Reconciliation", href: "/reconciliation" },
      { id: "rekon-3",        label: "Rekonsiliasi 3 Arah", href: "/reconciliation/3-arah" },
    ],
  },
  { id: "so", label: "Stock Opname", icon: "so", href: "/so" },
  // 31 Des (permintaan user): Rekap BTB menu sendiri; Surat Jalan Manual dipecah per alur kerja — transaksi SJ di sini,
  // Web Tracking menu sendiri, master (tujuan / pembawa / template) ke Kelola Data. id & alamat halaman TIDAK berubah.
  { id: "sj-btb", label: "Rekap BTB", icon: "box", href: "/sj/btb" },
  {
    id: "sj", label: "Surat Jalan Manual", icon: "sj",
    children: [
      { id: "sj-buat",      label: "Buat Surat Jalan",   href: "/sj/buat" },
      { id: "sj-list",      label: "Daftar Surat Jalan", href: "/sj/list" },
      { id: "sj-masuk",     label: "Penerimaan Barang",  href: "/sj/masuk" },
      { id: "sj-report",    label: "Rekap Alokasi",      href: "/sj/report" },
      { id: "sj-pendingan", label: "Pendingan Alokasi",  href: "/sj/pendingan" },
    ],
  },
  {
    id: "grup-wt", label: "Web Tracking", icon: "globe",
    children: [
      { id: "sj-antrian-wt", label: "Antrian SJ Web Tracking", href: "/sj/antrian-wt" },
      { id: "sj-mutasi",    label: "Meja Mutasi",        href: "/sj/mutasi" },
      { id: "sj-cek-wt",    label: "Cek SJ WT Dobel",    href: "/sj/cek-wt-dobel" },
    ],
  },
  {
    id: "bounty", label: "Bounty Hunter", icon: "target",
    children: [
      { id: "bounty-list", label: "Daftar Bounty", href: "/bounty" },
      { id: "bounty-as",   label: "Master AS",     href: "/bounty/as" },
    ],
  },
  {
    // 14c (30 Des): menu sendiri — pemantauan SO aset di toko, bukan workflow gudang (permintaan user).
    id: "so-toko", label: "Monitoring SO Toko", icon: "store",
    children: [
      { id: "so-toko-analisa", label: "Analisa SO AS",  href: "/so-toko" },
      { id: "so-toko-kondisi", label: "Kondisi Aset",   href: "/so-toko/kondisi" },
      { id: "so-toko-gform",   label: "Jawaban Gform",  href: "/so-toko/gform" },
      { id: "so-toko-area",    label: "Pembagian Area", href: "/so-toko/area" },
      { id: "so-toko-data-as", label: "Data SO AS",     href: "/so-toko/data-so-as" },
    ],
  },
  {
    id: "grup-data", label: "Kelola Data", icon: "data",
    children: [
      { id: "upload",         label: "Upload Data",    href: "/upload" },
      { id: "classification", label: "Classification", href: "/review" },
      { id: "sj-tujuan",      label: "Master Tujuan",  href: "/sj/tujuan" },
      { id: "sj-pembawa",     label: "Master Pembawa", href: "/sj/pembawa" },
      { id: "sj-template",    label: "Template Item",  href: "/sj/templates" },
    ],
  },
  {
    id: "grup-pengaturan", label: "Pengaturan", icon: "gear",
    children: [
      { id: "admin-users",   label: "Manajemen User", href: "/admin/users",   adminOnly: true },
      { id: "admin-catatan", label: "Catatan User",   href: "/admin/catatan", adminOnly: true },
      { id: "tema",          label: "Warna Tampilan", href: "/pengaturan/tema" },
    ],
  },
  {
    id: "tentang", label: "Tentang Sistem", icon: "info",
    children: [
      { id: "tentang-sistem", label: "Tentang SmartWMS", href: "/tentang" },
      { id: "tentang-update", label: "Riwayat Update",   href: "/tentang/update" },
    ],
  },
];

/** Menu yang terlihat untuk peran ini: menu / sub-menu khusus Super Admin disaring, grup kosong disembunyikan. */
export function menuUntuk(superAdmin: boolean, menu: NavMenu[] = NAV_MENU): NavMenu[] {
  return menu
    .filter((m) => !m.adminOnly || superAdmin)
    .map((m) => (m.children ? { ...m, children: m.children.filter((c) => !c.adminOnly || superAdmin) } : m))
    .filter((m) => !m.children || m.children.length > 0);
}

/**
 * Pilihan kolom "Halaman" Catatan User: semua menu yang bisa dibuka (sub-menu memakai namanya sendiri —
 * nama sub-menu di SmartWMS sudah unik), urut sesuai Sidebar, ditutup "Lainnya".
 */
export function halamanOptions(menu: NavMenu[] = NAV_MENU): string[] {
  const out: string[] = [];
  for (const m of menu) {
    if (m.children?.length) for (const c of m.children) out.push(c.label);
    else out.push(m.label);
  }
  return [...new Set([...out, "Lainnya"])];
}

// ── Tag menu (Super Admin; tabel menu_tag, migrasi 0011) ──────────────────
export const MENU_TAGS = ["new", "pengembangan"] as const;
export type MenuTagKind = (typeof MENU_TAGS)[number];
export const MENU_TAG_LABEL: Record<MenuTagKind, { label: string; title: string }> = {
  new: { label: "New", title: "Menu / fitur baru" },
  pengembangan: { label: "Pengembangan", title: "Fitur masih dalam pengembangan" },
};

/** Semua id menu & sub-menu (validasi tag di server). */
export function semuaMenuId(menu: NavMenu[] = NAV_MENU): string[] {
  return menu.flatMap((m) => [m.id, ...(m.children ?? []).map((c) => c.id)]);
}
