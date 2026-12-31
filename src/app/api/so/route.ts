import { z } from "zod";
import { requireUser } from "@/server/auth/guard";
import { serverError } from "@/server/http";
import { FISIK_STATUS } from "@/lib/fisik";
import { SO_GUDANG } from "@/lib/stockOpname";
import {
  SOError, addAtLebih, addAtLebihBanyak, batalSesi, createSesi, deleteAtLebih, getSesi, hapusSesi, isiMassal, isiSisaBaik, jenisTersedia, listSesi, pulihkanItem,
  selesaiSesi, updateItem,
} from "@/server/modules/so/service";

// /api/so — Stock Opname (ROADMAP 10c). Semua user aktif.
//   GET                → { sesi: [...] }
//   GET ?id=           → { sesi, items, at_lebih, ringkasan }
//   GET ?jenis_gudang=CGA1 → { jenis: [{ jenis, n }] }   pilihan SO per jenis barang
//   POST { gudang, tanggal, jenis?: string[], … } — jenis kosong = semua jenis
//   POST { gudang, tanggal, petugas?, catatan? }                         → buka sesi (snapshot DAT)
//   POST { id, aksi: "isi_sisa_baik" | "selesai" (izinkan_kosong?) | "batal" }
//   POST { id, aksi: "at_lebih_tambah", gudang? (wajib bila SO semua gudang), jenis (dari daftar master), merk? (bebas), serial_number?, kode_label?, kondisi?, qty?, lokasi?, keterangan? }
//   POST { id, aksi: "at_lebih_tambah_banyak", rows: [ {…sama dengan at_lebih_tambah tanpa id/aksi} ] (1–200, satu transaksi) }
//   POST { id, aksi: "at_lebih_hapus", at_id }
//   POST { id, aksi: "isi_massal", kodes[], hasil?, lokasi?, peminjam?, keterangan? }  → banyak baris, nilai sama
//   POST { id, aksi: "pulihkan", rows: [{ kode_asset, hasil?, lokasi?, peminjam?, keterangan?, harapan? }] }  → urungkan
//        (Ctrl+Z); baris yang nilainya sudah bukan `harapan` (diubah user lain) dilewati → { dipulihkan, dilewati }
//   Keterangan = Catatan Monitoring (asset_notes) — edit di sini juga mengubah Catatan di Monitoring.
//   PATCH { id, kode_asset, hasil?, lokasi?, peminjam?, keterangan? }   → isi hasil satu aset
const UUID = z.uuid("Sesi tidak valid.");
const Buka = z.object({
  gudang: z.enum(SO_GUDANG, { message: "Gudang tidak dikenal." }),
  tanggal: z.iso.date("Tanggal tidak valid."),
  petugas: z.string().max(200).optional(),
  catatan: z.string().max(1000).optional(),
  jenis: z.array(z.string().trim().min(1).max(100)).max(50, "Maksimal 50 jenis barang per sesi.").optional(),
}).strict();
// Satu baris AT Lebih (dipakai at_lebih_tambah & at_lebih_tambah_banyak)
const AT_LEBIH = {
  gudang: z.enum(["CGA1", "CGA2", "CGA3"], { message: "Gudang tidak dikenal." }).optional(),
  jenis: z.string().trim().min(1, "Jenis AT Lebih wajib diisi.").max(100),
  merk: z.string().max(100).default(""), serial_number: z.string().max(100).default(""), kode_label: z.string().max(40).default(""),
  kondisi: z.enum(["baik", "rusak", "service"]).default("baik"), qty: z.number().int().min(1).max(9999).default(1),
  lokasi: z.string().max(100).default(""), keterangan: z.string().max(500).default(""),
};
const Aksi = z.discriminatedUnion("aksi", [
  z.object({ id: UUID, aksi: z.literal("isi_sisa_baik") }).strict(),
  z.object({ id: UUID, aksi: z.literal("selesai"), izinkan_kosong: z.boolean().optional() }).strict(),
  z.object({ id: UUID, aksi: z.literal("batal") }).strict(),
  z.object({ id: UUID, aksi: z.literal("hapus") }).strict(), // hanya sesi yang sudah dibatalkan
  z.object({ id: UUID, aksi: z.literal("at_lebih_tambah"), ...AT_LEBIH }).strict(),
  z.object({
    id: UUID, aksi: z.literal("at_lebih_tambah_banyak"),
    rows: z.array(z.object(AT_LEBIH).strict()).min(1, "Belum ada baris AT Lebih.").max(200, "Maksimal 200 baris sekali simpan."),
  }).strict(),
  z.object({ id: UUID, aksi: z.literal("at_lebih_hapus"), at_id: z.uuid("Baris tidak valid.") }).strict(),
  z.object({
    id: UUID, aksi: z.literal("isi_massal"),
    kodes: z.array(z.string().trim().min(1).max(40)).min(1, "Tidak ada aset yang dipilih.").max(10000, "Maksimal 10.000 aset sekali isi."),
    hasil: z.enum(FISIK_STATUS, { message: "Hasil tidak dikenal." }).nullable().optional(),
    lokasi: z.string().max(100, "Lokasi maksimal 100 karakter.").optional(),
    peminjam: z.string().max(150).optional(),
    keterangan: z.string().max(500, "Keterangan maksimal 500 karakter.").optional(),
  }).strict(),
  z.object({
    id: UUID, aksi: z.literal("pulihkan"),
    rows: z.array(z.object({
      kode_asset: z.string().trim().min(1).max(40),
      hasil: z.enum(FISIK_STATUS).nullable().optional(),
      lokasi: z.string().max(100).optional(),
      peminjam: z.string().max(150).optional(),
      keterangan: z.string().max(500).optional(),
      harapan: z.object({
        hasil: z.enum(FISIK_STATUS).nullable().optional(),
        lokasi: z.string().max(100).optional(),
        keterangan: z.string().max(500).optional(),
      }).strict().optional(),
    }).strict()).min(1, "Tidak ada yang diurungkan.").max(10000),
  }).strict(),
], { error: "Aksi tidak dikenal." });
const Patch = z.object({
  id: UUID,
  kode_asset: z.string().trim().min(1).max(40),
  hasil: z.enum(FISIK_STATUS, { message: "Hasil tidak dikenal." }).nullable().optional(),
  lokasi: z.string().max(100, "Lokasi maksimal 100 karakter.").optional(),
  peminjam: z.string().max(150).optional(),
  keterangan: z.string().max(500, "Keterangan maksimal 500 karakter.").optional(),
}).strict();

const msg = (e: z.ZodError) => {
  const i = e.issues[0];
  return i?.code === "unrecognized_keys" ? `Kolom tidak dikenal: ${i.keys.join(", ")}.` : i?.message ?? "Data tidak valid.";
};
const bad = (m: string) => Response.json({ error: m }, { status: 400 });
const fail = (tag: string, err: unknown) =>
  err instanceof SOError ? Response.json({ error: err.message, ...err.extra }, { status: err.status }) : serverError(tag, err);

export async function GET(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  try {
    const sp = new URL(req.url).searchParams;
    const jg = sp.get("jenis_gudang");
    if (jg !== null) {
      const g = z.enum(SO_GUDANG).safeParse(jg);
      if (!g.success) return bad("Gudang tidak dikenal.");
      return Response.json({ jenis: await jenisTersedia(g.data) });
    }
    const id = sp.get("id");
    if (id !== null) {
      const p = UUID.safeParse(id);
      if (!p.success) return bad("Sesi tidak valid.");
      return Response.json(await getSesi(p.data));
    }
    return Response.json({ sesi: await listSesi() });
  } catch (err) {
    return fail("so GET", err);
  }
}

export async function POST(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const raw = await req.json().catch(() => null);
  try {
    if (raw && typeof raw === "object" && "aksi" in raw) {
      const p = Aksi.safeParse(raw);
      if (!p.success) return bad(msg(p.error));
      const b = p.data;
      switch (b.aksi) {
        case "isi_sisa_baik": return Response.json(await isiSisaBaik(b.id, user.username));
        case "selesai": return Response.json({ ringkasan: await selesaiSesi(b.id, user.username, b.izinkan_kosong === true) });
        case "batal": await batalSesi(b.id, user.username); return Response.json({ success: true });
        case "hapus": return Response.json(await hapusSesi(b.id, user.username));
        case "at_lebih_tambah_banyak": return Response.json(await addAtLebihBanyak(b.id, b.rows, user.username), { status: 201 });
        case "at_lebih_tambah": {
          const { id, aksi: _a, ...a } = b;
          return Response.json(await addAtLebih(id, a, user.username), { status: 201 });
        }
        case "at_lebih_hapus": await deleteAtLebih(b.id, b.at_id); return Response.json({ success: true });
        case "pulihkan": return Response.json(await pulihkanItem(b.id, b.rows, user.username));
        case "isi_massal": {
          const { id, aksi: _a, ...m } = b;
          return Response.json(await isiMassal(id, m, user.username));
        }
      }
    }
    const p = Buka.safeParse(raw);
    if (!p.success) return bad(msg(p.error));
    return Response.json(await createSesi(p.data, user.username), { status: 201 });
  } catch (err) {
    return fail("so POST", err);
  }
}

export async function PATCH(req: Request) {
  const user = await requireUser();
  if (user instanceof Response) return user;
  const p = Patch.safeParse(await req.json().catch(() => null));
  if (!p.success) return bad(msg(p.error));
  const { id, kode_asset, ...patch } = p.data;
  if (Object.keys(patch).length === 0) return bad("Tidak ada yang diubah.");
  try {
    return Response.json(await updateItem(id, kode_asset, patch, user.username));
  } catch (err) {
    return fail("so PATCH", err);
  }
}
