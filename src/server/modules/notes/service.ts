import "server-only";
import { sql } from "kysely";
import { db } from "@/server/db";
import type { NoteJenis, NotePrioritas, NoteStatus, UserNote } from "@/lib/userNotes";

// ══════════════════════════════════════════════════════════════════════════
// Catatan User (ROADMAP 9o, ARCHITECTURE D-40). Khusus Super Admin — penjagaan ada di route
// (requireSuperAdmin). selesai_at diisi/dikosongkan bersama status supaya constraint
// "selesai ⇔ selesai_at" selalu terpenuhi.
// ══════════════════════════════════════════════════════════════════════════

export class NoteError extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export interface NoteInput {
  judul: string;
  isi?: string;
  halaman?: string;
  jenis?: NoteJenis;
  prioritas?: NotePrioritas;
  status?: NoteStatus;
  solusi?: string;
}

const COLS = [
  "id", "judul", "isi", "halaman", "jenis", "prioritas", "status", "solusi",
  "created_by", "created_at", "updated_by", "updated_at", "selesai_at",
] as const;

type Row = { [K in (typeof COLS)[number]]: unknown };
const toNote = (r: Row): UserNote => ({
  ...(r as unknown as UserNote),
  created_at: (r.created_at as Date).toISOString(),
  updated_at: (r.updated_at as Date).toISOString(),
  selesai_at: r.selesai_at ? (r.selesai_at as Date).toISOString() : null,
});

export async function listNotes(): Promise<UserNote[]> {
  const rows = await db.selectFrom("user_notes").select([...COLS]).orderBy("created_at", "desc").execute();
  return rows.map(r => toNote(r as Row));
}

export async function createNote(input: NoteInput, by: string): Promise<UserNote> {
  const status = input.status ?? "baru";
  const row = await db
    .insertInto("user_notes")
    .values({
      judul: input.judul.trim(),
      isi: input.isi?.trim() ?? "",
      halaman: input.halaman?.trim() ?? "",
      jenis: input.jenis ?? "bug",
      prioritas: input.prioritas ?? "sedang",
      status,
      solusi: input.solusi?.trim() ?? "",
      created_by: by,
      updated_by: by,
      selesai_at: status === "selesai" ? sql<Date>`now()` : null,
    })
    .returning([...COLS])
    .executeTakeFirstOrThrow();
  return toNote(row as Row);
}

export async function updateNote(id: string, patch: Partial<NoteInput>, by: string): Promise<UserNote> {
  const set: Record<string, unknown> = { updated_by: by, updated_at: sql`now()` };
  for (const k of ["judul", "isi", "halaman", "solusi"] as const) {
    if (patch[k] !== undefined) set[k] = patch[k]!.trim();
  }
  for (const k of ["jenis", "prioritas"] as const) {
    if (patch[k] !== undefined) set[k] = patch[k];
  }
  if (patch.status !== undefined) {
    set.status = patch.status;
    // Tetap pakai waktu selesai lama bila status sudah selesai sebelumnya.
    set.selesai_at = patch.status === "selesai" ? sql`coalesce(selesai_at, now())` : null;
  }
  const row = await db
    .updateTable("user_notes")
    .set(set)
    .where("id", "=", id)
    .returning([...COLS])
    .executeTakeFirst();
  if (!row) throw new NoteError("Catatan tidak ditemukan.", 404);
  return toNote(row as Row);
}

export async function deleteNote(id: string): Promise<void> {
  const res = await db.deleteFrom("user_notes").where("id", "=", id).executeTakeFirst();
  if (Number(res.numDeletedRows) === 0) throw new NoteError("Catatan tidak ditemukan.", 404);
}
