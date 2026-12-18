// Kumpulkan info versi + riwayat update dari git (ROADMAP 10f). TANPA "server-only": dipakai juga oleh
// scripts/build-info.ts saat deploy (di luar Next.js).
import { execFileSync } from "node:child_process";
import { type UpdateEntry, formatVersi, parseCommit } from "@/lib/version";

export interface BuildInfo {
  versi: string;
  commit: string;
  committed_at: string;
  built_at: string;
  sumber: "deploy" | "git" | "tidak-ada";
  riwayat: UpdateEntry[];
}

const US = "\x1f", RS = "\x1e";

/** Baca riwayat commit dari repo git di `cwd` (maks. `limit`, 5.000 — cukup untuk seluruh riwayat supaya nomor update 1 = commit pertama). Melempar error bila git / repo tidak ada. */
export function collectFromGit(cwd: string, limit = 5000): BuildInfo {
  // GIT_BIN: path git.exe dari deploy.ps1 (git belum tentu ada di PATH). safe.directory: clone milik akun lain.
  const git = process.env.GIT_BIN || "git";
  const args = ["-c", `safe.directory=${cwd.replace(/\\/g, "/")}`, "log", "--no-merges", `-n${limit}`, `--format=%h${US}%cI${US}%s${US}%b${RS}`];
  const out = execFileSync(git, args, {
    cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"],
  });
  const riwayat = out.split(RS).map((r) => r.replace(/^\s+/, "")).filter(Boolean).map((r) => {
    const [h, at, s, b = ""] = r.split(US);
    return parseCommit(h, at, s, b);
  });
  const head = riwayat[0];
  return {
    versi: head ? formatVersi(head.tanggal, head.hash) : "V?",
    commit: head?.hash ?? "",
    committed_at: head?.tanggal ?? "",
    built_at: new Date().toISOString(),
    sumber: "git",
    riwayat,
  };
}
