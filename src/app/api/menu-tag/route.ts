import { z } from "zod";
import { requireSuperAdmin, requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { MENU_TAGS } from "@/lib/navMenu";
import { MenuTagError, listMenuTags, setMenuTag } from "@/server/modules/menu/tags";

// /api/menu-tag — tag menu Sidebar ("New" / "Pengembangan").
//   GET                         → { tags: { [menu_id]: "new" | "pengembangan" } }   semua user
//   PUT { menu_id, tag | null } → { tags }                                          KHUSUS SUPER ADMIN

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    return Response.json({ tags: await listMenuTags() }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return serverError("menu-tag GET", err);
  }
}

const Body = z.object({
  menu_id: z.string().trim().min(1).max(60),
  tag: z.enum(MENU_TAGS, { message: "Tag tidak dikenal." }).nullable(),
}).strict();

export async function PUT(req: Request) {
  const user = await requireSuperAdmin();
  if (user instanceof Response) return user;
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  try {
    return Response.json({ tags: await setMenuTag(p.data.menu_id, p.data.tag, user.username) });
  } catch (err) {
    if (err instanceof MenuTagError) return Response.json({ error: err.message }, { status: err.status });
    return serverError("menu-tag PUT", err);
  }
}
