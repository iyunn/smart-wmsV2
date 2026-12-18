import "server-only";
import { db } from "@/server/db";
import { MENU_TAGS, type MenuTagKind, semuaMenuId } from "@/lib/navMenu";

// Tag menu Sidebar (migrasi 0011). Dibaca semua user, diubah hanya Super Admin (dicek di API).

export class MenuTagError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export async function listMenuTags(): Promise<Record<string, MenuTagKind>> {
  const rows = await db.selectFrom("menu_tag").select(["menu_id", "tag"]).execute();
  const ada = new Set(semuaMenuId());
  // menu yang sudah dihapus dari kode diabaikan (barisnya tidak mengganggu)
  return Object.fromEntries(rows.filter((r) => ada.has(r.menu_id)).map((r) => [r.menu_id, r.tag as MenuTagKind]));
}

/** tag null = hapus tag. */
export async function setMenuTag(menuId: string, tag: MenuTagKind | null, by: string) {
  if (!semuaMenuId().includes(menuId)) throw new MenuTagError("Menu tidak dikenal.", 404);
  if (tag !== null && !MENU_TAGS.includes(tag)) throw new MenuTagError("Tag tidak dikenal.");
  if (tag === null) {
    await db.deleteFrom("menu_tag").where("menu_id", "=", menuId).execute();
  } else {
    await db.insertInto("menu_tag").values({ menu_id: menuId, tag, updated_by: by, updated_at: new Date() })
      .onConflict((oc) => oc.column("menu_id").doUpdateSet({ tag, updated_by: by, updated_at: new Date() }))
      .execute();
  }
  return listMenuTags();
}
