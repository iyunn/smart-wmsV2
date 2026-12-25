"use client";

// 12b — kotak Sub Coce: diklik langsung menampilkan SEMUA pilihan (datalist bawaan browser hanya menampilkan yang cocok
// dengan isian sekarang, jadi "00000000" menyembunyikan semuanya). Mengetik menyaring; kode lain tetap boleh diketik.

import { useMemo, useRef, useState } from "react";

const DEFAULT = "00000000";

export default function SubCoceInput({ value, onChange, pilihan, label, className, salah }: {
  value: string;
  onChange: (v: string) => void;
  pilihan: { kode: string; sumber: string }[];
  label: string;
  className?: string;
  salah?: boolean;
}) {
  const [buka, setBuka] = useState(false);
  const [saring, setSaring] = useState(false);   // false = tampilkan semua (baru dibuka), true = user sedang mengetik
  const [aktif, setAktif] = useState(0);
  const tutupT = useRef<ReturnType<typeof setTimeout> | null>(null);

  const semua = useMemo(() => [{ kode: DEFAULT, sumber: "default" }, ...pilihan.filter((p) => p.kode !== DEFAULT)], [pilihan]);
  const daftar = useMemo(() => {
    const q = value.trim().toUpperCase();
    return !saring || !q ? semua : semua.filter((p) => p.kode.includes(q));
  }, [semua, value, saring]);

  const pilih = (k: string) => { onChange(k); setBuka(false); setSaring(false); };

  return (
    <div className="relative">
      <input
        value={value} aria-label={label} aria-invalid={salah || undefined} role="combobox" aria-expanded={buka} aria-autocomplete="list"
        maxLength={10} autoComplete="off" className={className}
        onFocus={(e) => { setBuka(true); setSaring(false); setAktif(0); e.currentTarget.select(); }}
        onClick={() => { setBuka(true); }}
        onBlur={() => { tutupT.current = setTimeout(() => setBuka(false), 150); }}
        onChange={(e) => { onChange(e.target.value); setSaring(true); setBuka(true); setAktif(0); }}
        onKeyDown={(e) => {
          if (!buka && (e.key === "ArrowDown" || e.key === "Enter")) { setBuka(true); return; }
          if (e.key === "ArrowDown") { e.preventDefault(); setAktif((i) => Math.min(i + 1, daftar.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setAktif((i) => Math.max(i - 1, 0)); }
          else if (e.key === "Enter" && buka && daftar[aktif]) { e.preventDefault(); pilih(daftar[aktif].kode); }
          else if (e.key === "Escape") setBuka(false);
        }}
      />
      {buka && daftar.length > 0 && (
        <ul role="listbox" aria-label={`Pilihan ${label}`}
          className="absolute right-0 z-30 mt-1 max-h-60 w-48 overflow-y-auto rounded-lg border border-line bg-surface py-1 text-[12px] shadow-xl"
          onMouseDown={(e) => { e.preventDefault(); if (tutupT.current) clearTimeout(tutupT.current); }}>
          {daftar.map((p, i) => (
            <li key={p.kode} role="option" aria-selected={p.kode === value}
              onMouseEnter={() => setAktif(i)} onClick={() => pilih(p.kode)}
              className={`flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1 font-mono ${i === aktif ? "bg-panel" : ""} ${p.kode === value ? "font-bold text-brand-700" : "text-body"}`}>
              <span>{p.kode}</span>
              <span className="font-sans text-[10px] text-dim">{p.sumber}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
