"use client";

import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";

/** Kerangka halaman menu Monitoring SO Toko (tahap 14c): sidebar, topbar, judul + keterangan. */
export default function Kerangka({ judul, keterangan, children }: { judul: string; keterangan: string; children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden bg-canvas text-heading">
      <Sidebar />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar title={judul} />
        <main className="flex-1 overflow-y-auto px-6 py-5">
          <div className="mb-5">
            <h1 className="text-lg font-semibold tracking-tight text-heading">{judul}</h1>
            <p className="mt-0.5 text-xs text-dim">{keterangan}</p>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
