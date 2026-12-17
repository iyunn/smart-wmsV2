import { z } from "zod";
import { requireSuperAdmin } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { NOTE_JENIS, NOTE_PRIORITAS, NOTE_STATUS } from "@/lib/userNotes";
import { NoteError, createNote, deleteNote, listNotes, updateNote } from "@/server/modules/notes/service";

// /api/catatan — Catatan User (ROADMAP 9o). KHUSUS SUPER ADMIN (semua method).
//   GET                                                        → { notes: [...] }
//   POST   { judul, isi?, halaman?, jenis?, prioritas?, status?, solusi? } → { note }
//   PATCH  { id, ...field yang diubah }                        → { note }
//   DELETE { id }                                              → { success }

const Fields = {
  judul: z.string().trim().min(1, "Judul wajib diisi.").max(150, "Judul maksimal 150 karakter."),
  isi: z.string().max(4000, "Detail maksimal 4000 karakter.").optional(),
  halaman: z.string().max(100, "Halaman maksimal 100 karakter.").optional(),
  jenis: z.enum(NOTE_JENIS, { message: "Jenis tidak dikenal." }).optional(),
  prioritas: z.enum(NOTE_PRIORITAS, { message: "Prioritas tidak dikenal." }).optional(),
  status: z.enum(NOTE_STATUS, { message: "Status tidak dikenal." }).optional(),
  solusi: z.string().max(2000, "Solusi maksimal 2000 karakter.").optional(),
};
const CreateBody = z.object(Fields).strict();
const PatchBody = z.object({ id: z.uuid("Catatan tidak valid."), ...Fields, judul: Fields.judul.optional() }).strict();
const DeleteBody = z.object({ id: z.uuid("Catatan tidak valid.") }).strict();

const firstIssue = (e: z.ZodError) => {
  const i = e.issues[0];
  if (!i) return "Data tidak valid.";
  if (i.code === "unrecognized_keys") return `Kolom tidak dikenal: ${i.keys.join(", ")}.`;
  return i.message;
};
const bad = (msg: string) => Response.json({ error: msg }, { status: 400 });
const fail = (tag: string, err: unknown) =>
  err instanceof NoteError ? Response.json({ error: err.message }, { status: err.status }) : serverError(tag, err);

export async function GET() {
  const user = await requireSuperAdmin();
  if (user instanceof Response) return user;
  try {
    return Response.json({ notes: await listNotes() });
  } catch (err) {
    return fail("catatan GET", err);
  }
}

export async function POST(req: Request) {
  const user = await requireSuperAdmin();
  if (user instanceof Response) return user;
  const parsed = CreateBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad(firstIssue(parsed.error));
  try {
    return Response.json({ note: await createNote(parsed.data, user.username) }, { status: 201 });
  } catch (err) {
    return fail("catatan POST", err);
  }
}

export async function PATCH(req: Request) {
  const user = await requireSuperAdmin();
  if (user instanceof Response) return user;
  const parsed = PatchBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad(firstIssue(parsed.error));
  const { id, ...patch } = parsed.data;
  if (Object.keys(patch).length === 0) return bad("Tidak ada yang diubah.");
  try {
    return Response.json({ note: await updateNote(id, patch, user.username) });
  } catch (err) {
    return fail("catatan PATCH", err);
  }
}

export async function DELETE(req: Request) {
  const user = await requireSuperAdmin();
  if (user instanceof Response) return user;
  const parsed = DeleteBody.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad(firstIssue(parsed.error));
  try {
    await deleteNote(parsed.data.id);
    return Response.json({ success: true });
  } catch (err) {
    return fail("catatan DELETE", err);
  }
}
