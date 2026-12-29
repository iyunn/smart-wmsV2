"use client";

import { useRef } from "react";

/**
 * Kotak cari dengan tombol × (hapus pencarian) — muncul hanya bila ada teks. Esc juga mengosongkan.
 * Fokus tetap di kotak setelah dikosongkan, jadi bisa langsung mengetik kata lain.
 * Dipakai di Antrian SJ WT & Meja Mutasi (catatan user 30 Des).
 */
export default function KotakCari({ value, onChange, placeholder, ariaLabel, className = "", inputClassName = "" }: {
  value: string; onChange: (v: string) => void; placeholder?: string; ariaLabel: string;
  /** kelas pembungkus (mis. lebar / ml-auto) */ className?: string;
  /** kelas tampilan input (border, warna, padding vertikal, ukuran huruf) */ inputClassName?: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const kosongkan = () => { onChange(""); ref.current?.focus(); };
  return (
    <div className={`relative ${className}`}>
      <input ref={ref} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={ariaLabel}
        onKeyDown={(e) => { if (e.key === "Escape" && value) { e.preventDefault(); kosongkan(); } }}
        className={`w-full pl-3 pr-8 ${inputClassName}`} />
      {value && (
        <button type="button" onClick={kosongkan} aria-label="Bersihkan" title="Bersihkan (Esc)" data-testid="hapus-cari"
          className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-dim hover:bg-panel hover:text-body">
          <svg width="9" height="9" viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M1 1l6 6M7 1L1 7" />
          </svg>
        </button>
      )}
    </div>
  );
}
