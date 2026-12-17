// Catatan User (ROADMAP 9o, ARCHITECTURE D-40) — konstanta & format teks yang dipakai
// halaman /admin/catatan dan API. Murni (tanpa I/O) supaya bisa diuji.

export const NOTE_JENIS = ["bug", "alur", "ide"] as const;
export const NOTE_PRIORITAS = ["tinggi", "sedang", "rendah"] as const;
export const NOTE_STATUS = ["baru", "dikerjakan", "selesai"] as const;

export type NoteJenis = (typeof NOTE_JENIS)[number];
export type NotePrioritas = (typeof NOTE_PRIORITAS)[number];
export type NoteStatus = (typeof NOTE_STATUS)[number];

export const JENIS_LABEL: Record<NoteJenis, string> = { bug: "Bug", alur: "Kendala alur", ide: "Ide / usulan" };
export const PRIORITAS_LABEL: Record<NotePrioritas, string> = { tinggi: "Tinggi", sedang: "Sedang", rendah: "Rendah" };
export const STATUS_LABEL: Record<NoteStatus, string> = { baru: "Baru", dikerjakan: "Dikerjakan", selesai: "Selesai" };

/** Pilihan cepat kolom Halaman (boleh diketik bebas). */
export const HALAMAN_OPTIONS = [
  "Dashboard", "Upload Data", "Monitoring", "Live Stock", "Reconciliation", "Classification",
  "Buat Surat Jalan", "Penerimaan Barang", "Daftar Surat Jalan", "Master Tujuan", "Rekap Alokasi",
  "Pendingan Alokasi", "Template Item", "Bounty Hunter", "Manajemen User", "Warna Tampilan", "Lainnya",
];

export interface UserNote {
  id: string;
  judul: string;
  isi: string;
  halaman: string;
  jenis: NoteJenis;
  prioritas: NotePrioritas;
  status: NoteStatus;
  solusi: string;
  created_by: string;
  created_at: string;
  updated_by: string;
  updated_at: string;
  selesai_at: string | null;
}

const PRIORITAS_RANK: Record<NotePrioritas, number> = { tinggi: 0, sedang: 1, rendah: 2 };
const STATUS_RANK: Record<NoteStatus, number> = { dikerjakan: 0, baru: 1, selesai: 2 };

/** Urutan tampil: belum selesai dulu (dikerjakan → baru), lalu prioritas, lalu terbaru. */
export function sortNotes(notes: UserNote[]): UserNote[] {
  return notes.slice().sort((a, b) =>
    STATUS_RANK[a.status] - STATUS_RANK[b.status] ||
    PRIORITAS_RANK[a.prioritas] - PRIORITAS_RANK[b.prioritas] ||
    b.created_at.localeCompare(a.created_at));
}

/** "17 Des 2026 21.40" dalam WIB. */
export function waktuWib(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const parts = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find(p => p.type === t)?.value ?? "";
  return `${get("day")} ${get("month").replace(".", "")} ${get("year")} ${get("hour")}.${get("minute")}`;
}

/**
 * Teks markdown untuk ditempel ke chat Claude / pengembang. Berisi semua yang perlu untuk
 * memahami & mereproduksi masalah, tanpa id internal.
 */
export function buildNotesMarkdown(notes: UserNote[], now = new Date()): string {
  const list = sortNotes(notes);
  const open = list.filter(n => n.status !== "selesai").length;
  const lines: string[] = [
    `# Catatan User SmartWMS — ${waktuWib(now.toISOString())} WIB`,
    `${list.length} catatan (${open} belum selesai).`,
    "",
  ];
  list.forEach((n, i) => {
    lines.push(`## ${i + 1}. [${JENIS_LABEL[n.jenis]} · ${PRIORITAS_LABEL[n.prioritas]} · ${STATUS_LABEL[n.status]}] ${n.judul.trim()}`);
    if (n.halaman.trim()) lines.push(`- Halaman: ${n.halaman.trim()}`);
    lines.push(`- Dicatat: ${n.created_by || "-"}, ${waktuWib(n.created_at)}`);
    if (n.updated_at !== n.created_at && n.updated_by) lines.push(`- Terakhir diubah: ${n.updated_by}, ${waktuWib(n.updated_at)}`);
    if (n.selesai_at) lines.push(`- Selesai: ${waktuWib(n.selesai_at)}`);
    if (n.isi.trim()) {
      lines.push("- Detail:");
      for (const l of n.isi.trim().split(/\r?\n/)) lines.push(`  ${l}`);
    }
    if (n.solusi.trim()) lines.push(`- Solusi / catatan penyelesaian: ${n.solusi.trim().replace(/\r?\n/g, " ")}`);
    lines.push("");
  });
  return lines.join("\n").trimEnd() + "\n";
}
