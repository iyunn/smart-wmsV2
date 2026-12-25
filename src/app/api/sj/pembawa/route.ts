import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { PembawaError, createPembawa, deletePembawa, listPembawa, updatePembawa } from "@/server/modules/sj/pembawa";

// /api/sj/pembawa — Master Pembawa (0017).
//   GET                                   → { pembawa: PembawaRow[] }
//   POST  { nama, departemen, nik? }      → { id }
//   PATCH { id, nama, departemen, nik?, aktif? } → { id }
//   DELETE ?id=                           → { success }
const Isi = { nama: z.string().max(200), departemen: z.string().max(60), nik: z.string().max(40).optional(), aktif: z.boolean().optional() };
const Baru = z.object(Isi).strict();
const Ubah = z.object({ id: z.uuid("ID tidak valid."), ...Isi }).strict();

const gagal = (tag: string, err: unknown) =>
  err instanceof PembawaError ? Response.json({ error: err.message }, { status: err.status }) : serverError(tag, err);

export async function GET() {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try { return Response.json({ pembawa: await listPembawa() }, { headers: { "Cache-Control": "no-store" } }); }
  catch (err) { return gagal("sj/pembawa GET", err); }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Baru.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  try { return Response.json(await createPembawa(p.data, user.username), { status: 201 }); }
  catch (err) { return gagal("sj/pembawa POST", err); }
}

export async function PATCH(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Ubah.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "Data tidak valid." }, { status: 400 });
  const { id, ...isi } = p.data;
  try { return Response.json(await updatePembawa(id, isi)); }
  catch (err) { return gagal("sj/pembawa PATCH", err); }
}

export async function DELETE(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!z.uuid().safeParse(id).success) return Response.json({ error: "ID tidak valid." }, { status: 400 });
  try { await deletePembawa(id); return Response.json({ success: true }); }
  catch (err) { return gagal("sj/pembawa DELETE", err); }
}
