// Salin teks ke clipboard. navigator.clipboard hanya ada di "secure context" (https / localhost);
// SmartWMS dibuka lewat http://192.168.x.x di LAN, jadi di PC lain API itu TIDAK tersedia.
// Cadangan: textarea tersembunyi + document.execCommand("copy") (usang tapi masih didukung browser).
// Mengembalikan false bila keduanya gagal — pemanggil sebaiknya menampilkan teks untuk disalin manual.
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* lanjut ke cadangan */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.top = "-1000px";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
