// Daftar menu Sidebar — SATU sumber untuk Sidebar dan pilihan "Halaman" di Catatan User, supaya pilihan
// halaman selalu sesuai menu yang ada (bug 18 Des: menu Stock Opname / Data Fisik tidak muncul di Catatan Baru).
// Murni (tanpa React) supaya bisa diuji dan dipakai di server. Ikon dipetakan di Sidebar lewat `icon`.

export type NavIcon =
  | "dashboard" | "upload" | "monitor" | "fisik" | "so" | "stock" | "reconciliation" | "classification"
  | "sj" | "target" | "users" | "notes" | "palette" | "info";

export interface NavChild { id: string; label: string; href: string }
export interface NavMenu {
  id: string;
  label: string;
  icon: NavIcon;
  href?: string;
  children?: NavChild[];
  /** hanya Super Admin */
  adminOnly?: boolean;
}

export const NAV_MENU: NavMenu[] = [
  { id: "dashboard",      label: "Dashboard",      icon: "dashboard",      href: "/" },
  { id: "upload",         label: "Upload Data",    icon: "upload",         href: "/upload" },
  { id: "monitoring",     label: "Monitoring",     icon: "monitor",        href: "/monitoring" },
  { id: "fisik",          label: "Data Fisik",     icon: "fisik",          href: "/fisik" },
  { id: "so",             label: "Stock Opname",   icon: "so",             href: "/so" },
  { id: "stock-live",     label: "Live Stock",     icon: "stock",          href: "/stock/live" },
  { id: "reconciliation", label: "Reconciliation", icon: "reconciliation", href: "/reconciliation" },
  { id: "classification", label: "Classification", icon: "classification", href: "/review" },
  {
    id: "sj", label: "Surat Jalan Manual", icon: "sj",
    children: [
      { id: "sj-buat",      label: "Buat Surat Jalan",   href: "/sj/buat" },
      { id: "sj-masuk",     label: "Penerimaan Barang",  href: "/sj/masuk" },
      { id: "sj-list",      label: "Daftar Surat Jalan", href: "/sj/list" },
      { id: "sj-tujuan",    label: "Master Tujuan",      href: "/sj/tujuan" },
      { id: "sj-report",    label: "Rekap Alokasi",      href: "/sj/report" },
      { id: "sj-mutasi",    label: "Meja Mutasi",        href: "/sj/mutasi" },
      { id: "sj-pendingan", label: "Pendingan Alokasi",  href: "/sj/pendingan" },
      { id: "sj-template",  label: "Template Item",      href: "/sj/templates" },
    ],
  },
  {
    id: "bounty", label: "Bounty Hunter", icon: "target",
    children: [
      { id: "bounty-list", label: "Daftar Bounty", href: "/bounty" },
      { id: "bounty-as",   label: "Master AS",     href: "/bounty/as" },
    ],
  },
  { id: "admin-users",   label: "Manajemen User", icon: "users",   href: "/admin/users",    adminOnly: true },
  { id: "admin-catatan", label: "Catatan User",   icon: "notes",   href: "/admin/catatan",  adminOnly: true },
  { id: "tema",          label: "Warna Tampilan", icon: "palette", href: "/pengaturan/tema" },
  {
    id: "tentang", label: "Tentang Sistem", icon: "info",
    children: [
      { id: "tentang-sistem", label: "Tentang SmartWMS", href: "/tentang" },
      { id: "tentang-update", label: "Riwayat Update",   href: "/tentang/update" },
    ],
  },
];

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
