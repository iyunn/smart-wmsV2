// Tulis build-info.json (versi + riwayat update dari git log) — dipanggil deploy.ps1 (ROADMAP 10f).
//   node --import tsx scripts/build-info.ts <file-keluaran>
// Dijalankan di folder clone (C:\SmartWMS\src) yang berisi .git.
import { writeFileSync } from "node:fs";
import { collectFromGit } from "../src/server/modules/about/collect";

const out = process.argv[2];
if (!out) {
  console.error("Pakai: node --import tsx scripts/build-info.ts <file-keluaran>");
  process.exit(1);
}
const info = { ...collectFromGit(process.cwd()), sumber: "deploy" as const };
writeFileSync(out, JSON.stringify(info), "utf8");
console.log(`${info.versi} — ${info.riwayat.length} riwayat → ${out}`);
