import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { type BuildInfo, collectFromGit } from "./collect";

// Versi & riwayat update (ROADMAP 10f, ARCHITECTURE D-46).
//   Produksi: deploy.ps1 menulis build-info.json di folder rilis (cwd server) dari git log.
//   Dev     : file tidak ada → dibaca langsung dari git repo kerja.
//   Tidak ada keduanya → versi "dev".
let cache: BuildInfo | null = null;

export function getBuildInfo(): BuildInfo {
  if (cache) return cache;
  try {
    const raw = JSON.parse(readFileSync(join(process.cwd(), "build-info.json"), "utf8")) as BuildInfo;
    cache = { ...raw, sumber: "deploy" };
    return cache;
  } catch { /* lanjut */ }
  try {
    cache = collectFromGit(process.cwd());
    return cache;
  } catch {
    cache = { versi: "dev", commit: "", committed_at: "", built_at: "", sumber: "tidak-ada", riwayat: [] };
    return cache;
  }
}
