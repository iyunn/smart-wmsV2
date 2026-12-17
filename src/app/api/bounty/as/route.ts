import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { BountyError } from "@/server/modules/bounty/service";
import { createAs, deleteAs, importAs, listAs, mergeAs, updateAs } from "@/server/modules/bounty/as";

// /api/bounty/as — Master AS (ROADMAP 9p). Semua user aktif.
//   GET                                             → { as: [...] }
//   POST   { inisial, nama? }                       → { id }            tambah satu
//   POST   { aksi: "impor", rows: [{inisial,nama}] } → { baru, diperbarui, sama }
//   POST   { aksi: "gabung", from_id, to_id }       → { dipindah }      gabung AS dobel
//   PATCH  { id, inisial?, nama? }
//   DELETE { id }                                    → hanya bila AS tanpa catatan bounty

const Inisial = z.string({ error: "Inisial wajib diisi." }).trim().min(1, "Inisial wajib diisi.").max(32, "Inisial terlalu panjang.");
const Nama = z.string().max(100, "Nama maksimal 100 karakter.");

// Bentuk body POST dipilih dari `aksi` dulu supaya pesan error-nya tepat.
const ImporBody = z.object({
  aksi: z.literal("impor"),
  rows: z.array(z.object({ inisial: Inisial, nama: Nama.default("") }).strict(), { error: "Daftar AS wajib diisi." })
    .min(1, "Tidak ada baris.").max(500, "Maksimal 500 AS sekali tambah."),
}).strict();
const GabungBody = z.object({ aksi: z.literal("gabung"), from_id: z.uuid("AS asal tidak valid."), to_id: z.uuid("AS tujuan tidak valid.") }).strict();
const CreateBody = z.object({ inisial: Inisial, nama: Nama.optional() }).strict();
const PatchBody = z.object({ id: z.uuid("AS tidak valid."), inisial: Inisial.optional(), nama: Nama.optional() }).strict();
const DeleteBody = z.object({ id: z.uuid("AS tidak valid.") }).strict();

const firstIssue = (e: z.ZodError) => {
  const i = e.issues[0];
  if (!i) return "Data tidak valid.";
  if (i.code === "unrecognized_keys") return `Kolom tidak dikenal: ${i.keys.join(", ")}.`;
  return i.message;
};
const bad = (msg: string) => Response.json({ error: msg }, { status: 400 });
const fail = (tag: string, err: unknown) =>
  err instanceof BountyError ? Response.json({ error: err.message }, { status: err.status }) : serverError(tag, err);

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    return Response.json({ as: await listAs() });
  } catch (err) {
    return fail("bounty-as GET", err);
  }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const raw = await req.json().catch(() => null);
  const aksi = raw && typeof raw === "object" ? (raw as { aksi?: unknown }).aksi : undefined;
  try {
    if (aksi === "impor") {
      const p = ImporBody.safeParse(raw);
      return p.success ? Response.json(await importAs(p.data.rows, user.username)) : bad(firstIssue(p.error));
    }
    if (aksi === "gabung") {
      const p = GabungBody.safeParse(raw);
      return p.success ? Response.json({ dipindah: await mergeAs(p.data.from_id, p.data.to_id, user.username) }) : bad(firstIssue(p.error));
    }
    if (aksi !== undefined) return bad("Aksi tidak dikenal (impor / gabung).");
    const p = CreateBody.safeParse(raw);
    if (!p.success) return bad(firstIssue(p.error));
    return Response.json({ id: await createAs(p.data, user.username) }, { status: 201 });
  } catch (err) {
    return fail("bounty-as POST", err);
  }
}

export async function PATCH(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const parsed = PatchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad(firstIssue(parsed.error));
  const { id, ...patch } = parsed.data;
  try {
    await updateAs(id, patch);
    return Response.json({ success: true });
  } catch (err) {
    return fail("bounty-as PATCH", err);
  }
}

export async function DELETE(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const parsed = DeleteBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad(firstIssue(parsed.error));
  try {
    await deleteAs(parsed.data.id);
    return Response.json({ success: true });
  } catch (err) {
    return fail("bounty-as DELETE", err);
  }
}
