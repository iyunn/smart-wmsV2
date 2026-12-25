import { z } from "zod";

// 13b — skema aksi aturan klasifikasi (dipakai /pratinjau & /urutan).
const Tipe = z.enum(["jenis", "merk", "no_merk"]);
export const AksiAturan = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("buat"), keyword: z.string().trim().min(1).max(200), rule_type: Tipe, value: z.string().max(200).default("") }),
  z.object({ aksi: z.literal("ubah"), id: z.uuid(), keyword: z.string().trim().min(1).max(200), rule_type: Tipe, value: z.string().max(200).default("") }),
  z.object({ aksi: z.literal("hapus"), id: z.uuid() }),
  z.object({ aksi: z.literal("pindah"), id: z.uuid(), arah: z.enum(["naik", "turun"]) }),
  z.object({ aksi: z.literal("suku_cadang"), ids: z.array(z.uuid()).min(1).max(500), nilai: z.boolean() }),
  z.object({ aksi: z.literal("pulihkan"), log_id: z.uuid() }),
]);
