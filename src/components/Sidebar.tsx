"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useSession } from "@/components/SessionContext";
import { MENU_TAGS, MENU_TAG_LABEL, type MenuTagKind, NAV_MENU, menuUntuk } from "@/lib/navMenu";
import { KREDIT } from "@/lib/credit";
import { FRESHNESS_EVENT } from "@/lib/freshness";


// Hook ringan untuk timestamp upload DAT & LPP — dipanggil di Sidebar
// supaya terlihat di semua halaman tanpa user harus buka Reconciliation.
function useFreshness() {
  const [dat, setDat] = useState<string | null>(null);
  const [lpp, setLpp] = useState<string | null>(null);
  const [versi, setVersi] = useState<string | null>(null);

  useEffect(() => {
    const muat = () => fetch("/api/freshness", { cache: "no-store" })
      .then(r => r.json())
      .then(j => { setDat(j.datLastUpload ?? null); setLpp(j.lppLastUpload ?? null); setVersi(j.versi ?? null); })
      .catch(() => {});
    muat();
    // dipicu halaman Upload setelah DAT / LPP berhasil di-upload
    window.addEventListener(FRESHNESS_EVENT, muat);
    return () => window.removeEventListener(FRESHNESS_EVENT, muat);
  }, []);

  return { dat, lpp, versi };
}

// Tag menu ("New" / "Pengembangan") — diatur Super Admin, tampil untuk semua user. Disimpan di memori modul
// supaya tidak berkedip saat pindah halaman (Sidebar dipasang ulang di tiap halaman).
type MenuTags = Record<string, MenuTagKind>;
let tagCache: MenuTags | null = null;
function useMenuTags() {
  const [tags, setTags] = useState<MenuTags>(tagCache ?? {});
  useEffect(() => {
    fetch("/api/menu-tag", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j?.tags) { tagCache = j.tags; setTags(j.tags); } })
      .catch(() => {});
  }, []);
  const ubah = async (menu_id: string, tag: MenuTagKind | null): Promise<string | null> => {
    const res = await fetch("/api/menu-tag", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ menu_id, tag }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) return j.error ?? "Gagal menyimpan tag.";
    tagCache = j.tags; setTags(j.tags);
    return null;
  };
  return { tags, ubah };
}

const TAG_CLS: Record<MenuTagKind, string> = {
  new: "bg-success-50 text-success-700",
  pengembangan: "bg-warning-50 text-warning-700",
};
function TagBadge({ tag }: { tag?: MenuTagKind }) {
  if (!tag) return null;
  return (
    <span data-tag={tag} title={MENU_TAG_LABEL[tag].title}
      className={`ml-auto shrink-0 rounded px-1 py-px text-[9px] font-semibold uppercase tracking-wide ${TAG_CLS[tag]}`}>
      {MENU_TAG_LABEL[tag].label}
    </span>
  );
}
/** Titik kecil: ada tag di menu ini / sub-menunya saat label tidak terlihat (Sidebar diciutkan / grup tertutup). */
function TagDot({ tag }: { tag?: MenuTagKind }) {
  if (!tag) return null;
  return <span className={`absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full ${tag === "new" ? "bg-success-700" : "bg-warning-700"}`} aria-hidden="true" />;
}

function formatSidebarTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" })
    + " " + d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

type NavItem = {
  id: string;
  label: string;
  icon: React.ReactNode;
  href?: string;
  children?: { id: string; label: string; href: string; adminOnly?: boolean }[];
  adminOnly?: boolean;
};

const icons = {
  dashboard: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" />
      <rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />
    </svg>
  ),
  upload: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />
    </svg>
  ),
  monitor: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="3" width="20" height="14" rx="2" /><line x1="8" y1="21" x2="16" y2="21" /><line x1="12" y1="17" x2="12" y2="21" />
    </svg>
  ),
  classification: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6h16M4 10h16M4 14h10M4 18h6" />
    </svg>
  ),
  reconciliation: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 3L4 9l7 6" /><path d="M4 9h13a4 4 0 0 1 4 4v1" />
      <path d="M13 21l7-6-7-6" /><path d="M20 15H7a4 4 0 0 1-4-4v-1" />
    </svg>
  ),
  sj: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
      <line x1="9" y1="13" x2="15" y2="13" />
      <line x1="9" y1="17" x2="13" y2="17" />
    </svg>
  ),
  reports: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" /><line x1="16" y1="13" x2="8" y2="13" /><line x1="16" y1="17" x2="8" y2="17" /><polyline points="10 9 9 9 8 9" />
    </svg>
  ),
  users: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  ),
  chevron: (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="6 9 12 15 18 9" />
    </svg>
  ),
  stock: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3v18h18" />
      <rect x="7" y="12" width="3" height="6" />
      <rect x="12" y="8" width="3" height="10" />
      <rect x="17" y="5" width="3" height="13" />
    </svg>
  ),
  target: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" fill="currentColor" />
      <path d="M12 1v3M12 20v3M1 12h3M20 12h3" />
    </svg>
  ),
  fisik: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8 12 3 3 8v8l9 5 9-5Z" /><path d="m3 8 9 5 9-5" /><path d="M12 13v8" />
    </svg>
  ),
  data: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <ellipse cx="12" cy="5.5" rx="7.5" ry="2.8" /><path d="M4.5 5.5v6.5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V5.5" /><path d="M4.5 12v6.5c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V12" />
    </svg>
  ),
  gear: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  ),
  info: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><path d="M12 11v5" /><path d="M12 7.5h.01" />
    </svg>
  ),
  globe: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="9" /><path d="M3 12h18" /><path d="M12 3a14 14 0 010 18a14 14 0 010-18z" />
    </svg>
  ),
  box: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 8l-9-5-9 5 9 5 9-5z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" />
    </svg>
  ),
  store: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 9l1.5-5h15L21 9" /><path d="M3 9h18v2a3 3 0 01-6 0 3 3 0 01-6 0 3 3 0 01-6 0V9z" /><path d="M5 13v7h14v-7" /><path d="M10 20v-4h4v4" />
    </svg>
  ),
  so: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="3" width="14" height="18" rx="2" /><path d="M9 3h6v3H9z" /><path d="m9 13 2 2 4-4" />
    </svg>
  ),
  notes: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
    </svg>
  ),
  palette: (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /><circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /><circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
      <path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />
    </svg>
  ),
};

// Daftar menu ada di src/lib/navMenu.ts (dipakai juga pilihan Halaman di Catatan User).
const navItems: NavItem[] = NAV_MENU.map((m) => ({ ...m, icon: (icons as Record<string, React.ReactNode>)[m.icon] }));
/** Menu sesuai peran (sub-menu khusus Super Admin disaring) — urutan & ikon sama dengan navItems. */
const navItemsUntuk = (superAdmin: boolean): NavItem[] =>
  menuUntuk(superAdmin).map((m) => ({ ...m, icon: (icons as Record<string, React.ReactNode>)[m.icon] }));

function getActiveId(pathname: string): string {
  if (pathname.startsWith("/sj/buat"))     return "sj-buat";
  if (pathname.startsWith("/sj/masuk"))    return "sj-masuk";
  if (pathname.startsWith("/sj/list"))     return "sj-list";
  if (pathname.startsWith("/sj/tujuan"))   return "sj-tujuan";
  if (pathname.startsWith("/sj/pembawa"))  return "sj-pembawa";
  if (pathname.startsWith("/sj/antrian-wt")) return "sj-antrian-wt";
  if (pathname.startsWith("/sj/cek-wt-dobel")) return "sj-cek-wt";
  if (pathname.startsWith("/sj/report"))   return "sj-report";
  if (pathname.startsWith("/sj/btb"))      return "sj-btb";
  if (pathname.startsWith("/sj/mutasi"))   return "sj-mutasi";
  if (pathname.startsWith("/sj/pendingan")) return "sj-pendingan";
  if (pathname.startsWith("/admin/users")) return "admin-users";
  if (pathname.startsWith("/admin/catatan")) return "admin-catatan";
  if (pathname.startsWith("/bounty/as"))   return "bounty-as";
  if (pathname.startsWith("/bounty"))      return "bounty-list";
  if (pathname.startsWith("/pengaturan/tema")) return "tema";
  if (pathname.startsWith("/sj/templates")) return "sj-template";
  if (pathname.startsWith("/sj"))          return "sj";
  if (pathname.startsWith("/stock/live"))   return "stock-live";
  if (pathname.startsWith("/stock"))        return "stock-live";
  if (pathname.startsWith("/upload"))      return "upload";
  if (pathname.startsWith("/monitoring"))  return "monitoring";
  if (pathname.startsWith("/fisik"))       return "fisik";
  if (pathname.startsWith("/tentang/update")) return "tentang-update";
  if (pathname.startsWith("/tentang"))     return "tentang-sistem";
  if (pathname.startsWith("/so-toko/kondisi"))    return "so-toko-kondisi";
  if (pathname.startsWith("/so-toko/gform"))      return "so-toko-gform";
  if (pathname.startsWith("/so-toko/area"))       return "so-toko-area";
  if (pathname.startsWith("/so-toko/data-so-as")) return "so-toko-data-as";
  if (pathname.startsWith("/so-toko") || pathname.startsWith("/so-as")) return "so-toko-analisa";
  if (pathname === "/so" || pathname.startsWith("/so/")) return "so";
  if (pathname.startsWith("/reconciliation/3-arah")) return "rekon-3";
  if (pathname.startsWith("/reconciliation")) return "reconciliation";
  if (pathname.startsWith("/review"))      return "classification";
  if (pathname === "/" || pathname.startsWith("/dashboard")) return "dashboard";
  return "dashboard";
}

export default function Sidebar() {
  const pathname = usePathname();
  const activeId = getActiveId(pathname);
  const { isSuperAdmin, signOut } = useSession();
  const [collapsed, setCollapsed] = useState(false);
  // Grup yang memuat halaman aktif langsung terbuka sejak render pertama (tanpa animasi tiap pindah halaman).
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(navItems.filter((i) => i.children?.some((c) => c.id === activeId)).map((i) => [i.id, true])));
  const { dat: datUpload, lpp: lppUpload, versi } = useFreshness();
  const { tags, ubah: ubahTag } = useMenuTags();
  const [aturTag, setAturTag] = useState(false);
  const [tagErr, setTagErr] = useState("");

  // Auto-expand kalau anak aktif
  useEffect(() => {
    const newExpanded: Record<string, boolean> = {};
    navItems.forEach((item) => {
      if (item.children?.some((c) => c.id === activeId)) {
        newExpanded[item.id] = true;
      }
    });
    setExpandedGroups((prev) => ({ ...prev, ...newExpanded }));
  }, [activeId]);

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside className={`glass relative z-10 flex flex-col h-screen border-r border-line transition-all duration-300 ease-in-out ${collapsed ? "w-[68px]" : aturTag ? "w-[330px]" : "w-[230px]"}`}>
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5 border-b border-line">
        <div className="flex-shrink-0 w-8 h-8 rounded-lg bg-linear-to-br from-brand-500 to-brand-700 flex items-center justify-center shadow-md shadow-brand-500/25">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5">
            <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          </svg>
        </div>
        {!collapsed && (
          <div className="overflow-hidden">
            <p className="text-heading text-[14px] font-bold tracking-tight leading-none">SmartWMS</p>
            <p className="text-muted text-[12px] mt-1 leading-none">Warehouse GA</p>
          </div>
        )}
      </div>

      <button onClick={() => setCollapsed(!collapsed)}
        aria-label={collapsed ? "Lebarkan menu" : "Ciutkan menu"}
        className="absolute -right-3 top-[72px] w-6 h-6 rounded-full border border-line bg-surface shadow-sm flex items-center justify-center text-muted hover:text-heading hover:border-line-strong transition-all z-10">
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          {collapsed ? <polyline points="9 18 15 12 9 6" /> : <polyline points="15 18 9 12 15 6" />}
        </svg>
      </button>

      <nav className="flex-1 px-2.5 py-4 space-y-0.5 overflow-y-auto">
        {!collapsed && (
          <div className="flex items-center justify-between px-3 pb-2">
            <p className="text-[12px] text-muted font-medium">{aturTag ? "Atur tag menu" : "Menu utama"}</p>
            {isSuperAdmin && (
              <button type="button" onClick={() => { setAturTag((v) => !v); setTagErr(""); }} data-testid="atur-tag"
                title="Beri tag New / Pengembangan pada menu (khusus Super Admin)"
                className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${aturTag ? "bg-brand-500 text-white" : "text-dim hover:text-heading hover:bg-brand-50/60"}`}>
                {aturTag ? "Selesai" : "Atur tag"}
              </button>
            )}
          </div>
        )}
        {aturTag && !collapsed && isSuperAdmin ? (
          <TagEditor tags={tags} error={tagErr}
            onChange={async (id, tag) => setTagErr((await ubahTag(id, tag)) ?? "")} />
        ) : navItemsUntuk(isSuperAdmin)
          .map(item => (
            <NavLinkOrGroup
              key={item.id}
              item={item}
              activeId={activeId}
              collapsed={collapsed}
              expanded={!!expandedGroups[item.id]}
              onToggle={() => toggleGroup(item.id)}
              tags={tags}
            />
          ))}
      </nav>

      {/* Freshness indicator — kapan DAT & LPP terakhir diupload */}
      {!collapsed && (
        <div className="mx-3 mb-2 rounded-xl border border-line bg-surface px-3 py-2.5 space-y-2">
          <div>
            <p className="text-[12px] font-medium text-muted">DAT terakhir</p>
            <p className="text-[12px] font-mono text-brand-700 mt-0.5 leading-tight">{formatSidebarTime(datUpload)}</p>
          </div>
          <div>
            <p className="text-[12px] font-medium text-muted">LPP terakhir</p>
            <p className="text-[12px] font-mono text-plum-700 mt-0.5 leading-tight">{formatSidebarTime(lppUpload)}</p>
          </div>
          {versi && (
            <Link href="/tentang/update" title="Riwayat update" className="block">
              <p className="text-[12px] font-medium text-muted">Versi</p>
              <p className="text-[12px] font-mono text-heading mt-0.5 leading-tight hover:text-brand-700">{versi}</p>
            </Link>
          )}
          <p className="border-t border-line pt-1.5 text-[10px] leading-tight text-dim" data-testid="kredit">{KREDIT.teks}</p>
        </div>
      )}

      {/* Logout */}
      <div className={`p-3 border-t border-line ${collapsed ? "flex justify-center" : ""}`}>
        {collapsed ? (
          <button onClick={signOut} title="Logout" aria-label="Logout"
            className="w-9 h-9 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-400 hover:bg-rose-500/15 hover:border-rose-500/40 transition-all flex items-center justify-center">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
          </button>
        ) : (
          <button onClick={signOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] text-rose-400 hover:bg-rose-500/15 hover:border-rose-500/40 hover:text-rose-300 transition-all text-[13px] font-semibold">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
              <polyline points="16 17 21 12 16 7"/>
              <line x1="21" y1="12" x2="9" y2="12"/>
            </svg>
            Logout
          </button>
        )}
      </div>
    </aside>
  );
}

/** Mode "Atur tag" (Super Admin): semua menu & sub-menu dengan pilihan tag. Simpan langsung saat dipilih. */
function TagEditor({ tags, error, onChange }: { tags: MenuTags; error: string; onChange: (id: string, tag: MenuTagKind | null) => void }) {
  const baris = (id: string, label: string, anak = false) => (
    <li key={id} className={`flex items-center gap-2 rounded-lg px-2 py-1 ${anak ? "ml-4" : ""}`}>
      <span className={`min-w-0 flex-1 truncate ${anak ? "text-[12px] text-muted" : "text-[12px] font-semibold text-body"}`}>{label}</span>
      <select value={tags[id] ?? ""} aria-label={`Tag ${label}`}
        onChange={(e) => onChange(id, (e.target.value || null) as MenuTagKind | null)}
        className={`w-[118px] shrink-0 rounded-md border border-line px-1 py-0.5 text-[11px] ${tags[id] ? TAG_CLS[tags[id]] : "bg-field text-dim"}`}>
        <option value="">— tanpa tag</option>
        {MENU_TAGS.map((t) => <option key={t} value={t}>{MENU_TAG_LABEL[t].label}</option>)}
      </select>
    </li>
  );
  return (
    <div>
      <p className="px-3 pb-2 text-[11px] leading-snug text-dim">Tag tampil untuk semua user. Pilihan langsung tersimpan.</p>
      {error && <p role="alert" className="mx-2 mb-2 rounded-md bg-danger-50 px-2 py-1 text-[11px] text-danger-700">{error}</p>}
      <ul className="space-y-0.5" aria-label="Tag menu">
        {NAV_MENU.flatMap((m) => [baris(m.id, m.label), ...(m.children ?? []).map((c) => baris(c.id, c.label, true))])}
      </ul>
    </div>
  );
}

interface NavProps {
  item: NavItem;
  activeId: string;
  collapsed: boolean;
  expanded: boolean;
  onToggle: () => void;
  tags: MenuTags;
}

function NavLinkOrGroup({ item, activeId, collapsed, expanded, onToggle, tags }: NavProps) {
  const hasChildren = !!item.children?.length;
  // tag grup sendiri, atau (bila tertutup / diciutkan) tag pertama dari sub-menunya → titik penanda
  const tagAnak = item.children?.map((c) => tags[c.id]).find(Boolean);

  // Group dengan dropdown
  if (hasChildren) {
    const isParentActive = item.children!.some((c) => c.id === activeId);

    if (collapsed) {
      // Saat collapsed, klik parent → buka link pertama anak
      return (
        <Link
          href={item.children![0].href}
          title={item.label}
          className={`relative w-full flex items-center justify-center px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 ${
            isParentActive
              ? "bg-brand-50 text-brand-700"
              : "text-muted hover:text-heading hover:bg-brand-50/60"
          }`}
        >
          {item.icon}
          <TagDot tag={tags[item.id] ?? tagAnak} />
        </Link>
      );
    }

    return (
      <div>
        <button
          onClick={onToggle}
          aria-expanded={expanded}
          aria-controls={`submenu-${item.id}`}
          className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 group relative ${
            isParentActive
              ? "text-brand-700"
              : "text-muted hover:text-heading hover:bg-brand-50/60"
          }`}
        >
          <span className={`flex-shrink-0 transition-colors ${isParentActive ? "text-brand-700" : "text-muted group-hover:text-heading"}`}>
            {item.icon}
          </span>
          <span className="truncate flex-1 text-left">{item.label}</span>
          <TagBadge tag={tags[item.id]} />
          {!expanded && !tags[item.id] && <TagDot tag={tagAnak} />}
          <span className={`text-faint transition-transform duration-300 ease-in-out ${expanded ? "rotate-180" : ""}`}>
            {icons.chevron}
          </span>
        </button>

        {/* Sub-menu — slide turun/naik (tinggi 0fr ↔ 1fr), durasi & easing sama dengan ciutkan Sidebar */}
        <div id={`submenu-${item.id}`} inert={!expanded} data-expanded={expanded}
          className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${expanded ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"}`}>
          <div className="min-h-0 overflow-hidden">
          <div className="ml-3 mt-0.5 pl-4 border-l border-line space-y-0.5">
            {item.children!.map((child) => (
              <Link
                key={child.id}
                href={child.href}
                aria-current={activeId === child.id ? "page" : undefined}
                className={`flex items-center px-3 py-1.5 rounded-lg text-[12px] font-medium transition-all ${
                  activeId === child.id
                    ? "bg-brand-50 text-brand-700 font-semibold"
                    : "text-muted hover:text-heading hover:bg-brand-50/60"
                }`}
              >
                {child.label}
                <TagBadge tag={tags[child.id]} />
              </Link>
            ))}
          </div>
          </div>
        </div>
      </div>
    );
  }

  // Regular nav item
  const isActive = activeId === item.id;
  return (
    <Link
      href={item.href!}
      title={collapsed ? item.label : undefined}
      aria-current={isActive ? "page" : undefined}
      className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all duration-150 group relative ${
        isActive
          ? "bg-brand-50 text-brand-700 font-semibold"
          : "text-muted hover:text-heading hover:bg-brand-50/60"
      } ${collapsed ? "justify-center" : ""}`}
    >
      {isActive && <span className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-brand-600 rounded-r-full" />}
      <span className={`flex-shrink-0 transition-colors ${isActive ? "text-brand-700" : "text-muted group-hover:text-heading"}`}>
        {item.icon}
      </span>
      {!collapsed && <span className="truncate">{item.label}</span>}
      {!collapsed ? <TagBadge tag={tags[item.id]} /> : <TagDot tag={tags[item.id]} />}
    </Link>
  );
}
