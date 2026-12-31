/*
 * SmartWMS → Web Tracking: pengisi form Surat Jalan (tahap 11c otomatisasi SJ WT).
 *
 * Dimuat oleh bookmarklet "SmartWMS → WT" di halaman Web Tracking (ASP.NET WebForms). Skrip ini TIDAK menekan Submit:
 * ia membuka form Surat Jalan di bingkai (iframe, origin sama dengan halaman WT), mengisi Tipe, Dikirim Dari, kode aset,
 * Dikirim ke (+ Toko), Dibawa Oleh, NIK & Nama sesuai paket Antrian SJ WT, lalu berhenti — user memeriksa dan menekan
 * Submit sendiri. Setelah Submit, nomor SJ WT dibaca dari PDF yang dibuka WT (reportsTemp/SJ-…pdf) dan langsung
 * dicatat ke SmartWMS (/api/wt/selesai — tahap 11d: Mutasi WT tercentang); bila gagal, nomor bisa disalin manual.
 *
 * Paket diambil dengan JSONP dari SmartWMS (/api/wt/paket?token=…). Token dibawa lewat window.name ("smartwms-wt:<token>")
 * yang dipasang tombol "Isi di Web Tracking" di SmartWMS; bila tidak ada, user diminta menempel kode paket.
 * Field WT (dari rekaman jaringan 25 Des): ctl00$bodyx$ddltipe, ctl00$bodyx$ddldikirimdari, ctl00$bodyx$txtsn,
 * ctl00$bodyx$btncari, modal ctl00$modalpopupx$datagrid (checkbox) + ctl00$modalpopupx$btnpilih, bodyx_listalat,
 * ctl00$bottomx$ddldikirimke, combobox bottomx_ctoko2 (TextBox + HiddenField = indeks <li>), ctl00$bottomx$ddldibawaoleh,
 * ctl00$bottomx$txtnik, ctl00$bottomx$txtnama, ctl00$bottomx$btnsimpan.
 *
 * Tahap 11i — tabrakan antar tab (bug 30 Des): Web Tracking menyimpan "Daftar List Alat" sementara di SERVER per sesi
 * login, bukan per tab → dua paket diisi bersamaan di satu browser saling menambah kode ke daftar yang sama (kode paket A
 * ikut ke SJ toko B). Pengaman:
 *   1. kunci per browser (localStorage asal WT + detak 5 dtk, basi 90 dtk): hanya satu tab yang boleh mengisi; tab lain menunggu /
 *      "Ambil alih" (detak berhenti > 90 dtk = tab lama tertutup → bebas);
 *   2. sebelum mengisi: kode di daftar yang bukan milik paket → berhenti, bisa dihapus (tombol Delete WT);
 *   3. saat Submit diklik: daftar harus PERSIS kode paket + Dikirim Dari / Dikirim ke / Toko tidak berubah, selain itu
 *      Submit diblokir (bisa dilanjutkan dengan konfirmasi); nomor hanya dicatat ke kode yang benar-benar terkirim.
 *
 * Tahap 11j — antre otomatis (catatan user 30 Des): tab ke-2 dst. tidak ditolak tetapi ANTRE ("⏳ Antre ke-N"); begitu tab
 *   yang sedang mengisi mendapat nomor SJ (daftar alat WT kosong lagi) / ditutup, tab terdepan langsung mengisi sendiri.
 *   Urutan antre = urutan klik bookmarklet (localStorage "smartwms-wt-antre"); judul tab menandai status
 *   (⏳ antre · ▶ mengisi · ✅ siap Submit · ✓ nomor). "Ambil alih" tetap ada (dengan konfirmasi).
 *
 * Tahap 15a — CEK SJ WT DOBEL: token berawalan "cek_" → mode cek (hanya MEMBACA Web Tracking, tanpa form / kunci antrean).
 *   Daftar kode diambil dari SmartWMS (/api/wt/cek?aksi=ambil); per kode, permintaan "Tampil" Laporan Detail Peralatan
 *   (/EDPDetailReport — sama seperti mengisi Serial Number lalu klik Tampil) dikirim dengan fetch, History Alat
 *   (#bottomx_historyAlat) dibaca lalu dikirim ke SmartWMS (aksi=hasil). SN di #bottomx_lbSN harus sama dengan kode;
 *   bila tidak (WT tetap menampilkan detail kode sebelumnya saat kode tidak ada) → "tidak ditemukan".
 *
 * Tahap 11l — pengaman dobel lintas tab / PC / admin (audit 31 Des; kunci & antrean 11i/11j hanya per browser):
 *   1. GERBANG SUBMIT: klik Submit ditahan, SmartWMS ditanya dulu (/api/wt/gerbang, atomik per item di server). Submit hanya
 *      diteruskan bila belum ada kode yang tercatat di SJ WT dan paket belum di-Submit dari tiket lain sejak tiket ini dibuat.
 *      SmartWMS tidak menjawab → Submit dibatalkan (bukan diteruskan).
 *   2. Saat dibuka & setelah selesai antre: paket diperiksa ulang — ada kode yang sudah tercatat (tiket lain / Catat nomor
 *      manual / tiket lama) → berhenti sebelum form diisi.
 *
 * Tahap 11h — keterangan item SJ SmartWMS diisi ke kolom keterangan tiap baris "Daftar List Alat" (apa adanya; kosong
 * dibiarkan kosong; maks. 100 karakter — batas WT tidak diketahui).
 *
 * Tahap 11f — pengaman SJ WT dobel (WT membuat SJ baru untuk SETIAP Submit yang sampai ke server, dan SJ WT hanya bisa
 * dihapus Head Office): klik Submit pertama diteruskan, klik berikutnya diblokir sampai WT menjawab; form ditutup lapisan
 * "sedang diproses"; refresh / tutup tab dimintai konfirmasi browser (beforeunload); SmartWMS diberi tahu Submit ditekan
 * (/api/wt/submit) supaya paket yang nomornya belum tercatat diberi peringatan sebelum diisi ulang. Bila WT menjawab
 * tanpa nomor SJ, Submit tetap terkunci sampai user menekan "Buka kunci Submit" (setelah memastikan SJ belum terbentuk).
 */
(function () {
  "use strict";
  if (window.__smartwmsWT && window.__smartwmsWT.aktif) { window.__smartwmsWT.fokus(); return; }

  var SRC = (document.currentScript && document.currentScript.src) || "";
  var BASE = SRC.replace(/\/wt\/smartwms-wt\.js.*$/, "");
  var FORM_URL = location.origin + "/suratjalan";
  var N = {
    tipe: "ctl00$bodyx$ddltipe", dari: "ctl00$bodyx$ddldikirimdari", sn: "ctl00$bodyx$txtsn", cari: "ctl00$bodyx$btncari",
    pilih: "ctl00$modalpopupx$btnpilih", ke: "ctl00$bottomx$ddldikirimke", bawa: "ctl00$bottomx$ddldibawaoleh",
    nik: "ctl00$bottomx$txtnik", nama: "ctl00$bottomx$txtnama", simpan: "ctl00$bottomx$btnsimpan",
  };

  // ── Panel status + bingkai form ─────────────────────────────────────────────
  var bar = document.createElement("div");
  bar.setAttribute("data-smartwms-wt", "bar");
  bar.style.cssText = "position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#0f172a;color:#e2e8f0;" +
    "font:13px/1.4 Segoe UI,Arial,sans-serif;padding:8px 14px;display:flex;align-items:center;gap:12px;box-shadow:0 2px 8px rgba(0,0,0,.4)";
  bar.innerHTML = '<b style="color:#38bdf8;white-space:nowrap">SmartWMS → Web Tracking</b>' +
    '<span data-x="judul" style="color:#94a3b8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:32%"></span>' +
    '<span data-x="status" style="flex:1;min-width:0"></span>' +
    '<button data-x="ambil" style="display:none;background:#b45309;color:#fff;border:0;border-radius:6px;padding:5px 10px;cursor:pointer;font-weight:600">Ambil alih</button>' +
    '<button data-x="buka" style="display:none;background:#b45309;color:#fff;border:0;border-radius:6px;padding:5px 10px;cursor:pointer;font-weight:600">Buka kunci Submit</button>' +
    '<button data-x="salin" style="display:none;background:#22c55e;color:#fff;border:0;border-radius:6px;padding:5px 10px;cursor:pointer;font-weight:600">Salin nomor</button>' +
    '<button data-x="tutup" style="background:#334155;color:#fff;border:0;border-radius:6px;padding:5px 10px;cursor:pointer">Tutup</button>';
  var fr = document.createElement("iframe");
  fr.setAttribute("data-smartwms-wt", "frame");
  fr.style.cssText = "position:fixed;left:0;right:0;bottom:0;top:46px;width:100%;height:calc(100% - 46px);border:0;z-index:2147483646;background:#fff";
  // 11f: lapisan penutup form selama Submit diproses (klik apa pun di form tertahan)
  var tirai = document.createElement("div");
  tirai.setAttribute("data-smartwms-wt", "tirai");
  tirai.style.cssText = "position:fixed;left:0;right:0;bottom:0;top:46px;z-index:2147483647;background:rgba(15,23,42,.55);display:none;" +
    "align-items:center;justify-content:center;font:600 16px/1.5 Segoe UI,Arial,sans-serif;color:#fff;text-align:center;padding:20px";
  var $ = function (x) { return bar.querySelector('[data-x="' + x + '"]'); };
  fr.addEventListener("load", function () { pasangPenjaga(); if (kirim) setTimeout(dijawab, 800); });
  var overflowLama = document.documentElement.style.overflow;
  document.documentElement.style.overflow = "hidden";
  document.body.appendChild(bar);

  var nomorWT = null, selesaiIsi = false, sibuk = true;
  // 11f: status Submit — null = belum; { mulai, diblok, dijawab } = sudah ditekan, menunggu / sudah dijawab WT tanpa nomor
  var kirim = null, lepasSatu = false, pantau = null;
  // 11l: gerbang = sedang menunggu jawaban /api/wt/gerbang; lolosGerbang = klik ulang Submit milik gerbang yang lolos;
  // blokirTetap = paket tidak boleh di-Submit sama sekali (kode sudah tercatat di SJ WT)
  var gerbang = false, lolosGerbang = false, blokirTetap = "";
  function status(teks, warna) { var s = $("status"); s.textContent = teks; s.style.color = warna || "#e2e8f0"; }
  function cegahTinggal(e) { e.preventDefault(); e.returnValue = "Submit Web Tracking sedang diproses — jangan refresh / tutup halaman ini."; return e.returnValue; }
  var judulLama = document.title;
  function tandaJudul(t) { try { document.title = t ? t + " " + judulLama : judulLama; } catch (e) { /* abaikan */ } }
  var ditutup = false;   // 15a: menghentikan putaran cek dobel
  function tutup() {
    ditutup = true;
    keluarAntre(); tandaJudul("");
    lepasKunci();
    window.removeEventListener("beforeunload", cegahTinggal);
    if (pantau) clearInterval(pantau);
    bar.remove(); fr.remove(); tirai.remove(); document.documentElement.style.overflow = overflowLama;
    window.__smartwmsWT = null;
  }
  $("tutup").onclick = function () {
    if (kirim && !nomorWT) {
      if (!confirm("⚠ Submit sudah ditekan dan nomor SJ WT belum terbaca.\nMenutup sekarang bisa membuat nomornya tidak tercatat di SmartWMS.\n\nTetap tutup?")) return;
      tutup(); return;
    }
    if (!selesaiIsi || nomorWT || confirm("Tutup pengisi SmartWMS? Isian di form ini ikut tertutup.")) tutup();
  };
  $("buka").onclick = function () {
    if (!kirim) return;
    if (!confirm("Buka kunci Submit?\n\nLakukan HANYA bila kamu sudah memastikan di daftar SJ Web Tracking bahwa SJ untuk paket ini BELUM terbentuk.\nSetiap Submit yang sampai ke Web Tracking membuat SJ baru (penghapusan lewat Head Office).")) return;
    selesaiKirim();
    $("buka").style.display = "none";
    status("Kunci Submit dibuka. Periksa isian, lalu klik Submit sekali.", "#fbbf24");
  };
  $("salin").onclick = function () {
    var ta = document.createElement("textarea"); ta.value = nomorWT || ""; document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); status("Nomor " + nomorWT + " disalin — tempel di SmartWMS (Antrian SJ WT → Catat nomor).", "#86efac"); } catch (e) { /* abaikan */ }
    ta.remove();
  };
  window.__smartwmsWT = { aktif: true, fokus: function () { bar.scrollIntoView(); } };

  // ── Utilitas ────────────────────────────────────────────────────────────────
  var W = function () { return fr.contentWindow; };
  var D = function () { return fr.contentDocument; };
  var el = function (name) { return D().getElementsByName(name)[0] || null; };
  var tidur = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var alertTerakhir = "";

  // ── 11i: kunci per browser ──────────────────────────────────────────────────
  // BASI 90 dtk: Chrome bisa memperlambat timer tab latar sampai ±1×/menit — jangan sampai tab yang masih terbuka
  // dianggap tertutup. Kunci yang masih segar selalu bisa diambil alih lewat konfirmasi.
  var KUNCI = "smartwms-wt-kunci", DETAK_MS = 5000, BASI_MS = 90000;
  var punyaKunci = false, detak = null, diambilAlih = false;
  function bacaKunci() { try { return JSON.parse(localStorage.getItem(KUNCI) || "null"); } catch (e) { return null; } }
  function tulisKunci(k) { try { localStorage.setItem(KUNCI, JSON.stringify(k)); return true; } catch (e) { return false; } }
  function kunciLain() {
    var k = bacaKunci();
    if (!k || k.token === TOKEN || Date.now() - (k.hb || 0) > BASI_MS) return null;
    return k;
  }
  function ambilKunci(judul) {
    if (!tulisKunci({ token: TOKEN, judul: judul, sejak: Date.now(), hb: Date.now() })) return;   // localStorage mati → lapis 2 & 3 tetap jaga
    punyaKunci = true;
    if (detak) clearInterval(detak);
    detak = setInterval(function () {
      var k = bacaKunci();
      if (!k || k.token !== TOKEN) {                       // tab lain mengambil alih
        clearInterval(detak); detak = null; punyaKunci = false;
        if (!nomorWT && !kirim) {
          diambilAlih = true;
          status("⛔ Tab lain mengambil alih pengisian" + (k && k.judul ? " (" + k.judul + ")" : "") + " — form ini TIDAK boleh di-Submit (daftar alat Web Tracking dipakai bersama). Klik Tutup.", "#fca5a5");
        }
        return;
      }
      k.hb = Date.now(); tulisKunci(k);
    }, DETAK_MS);
  }
  function lepasKunci() {
    if (detak) { clearInterval(detak); detak = null; }
    var k = bacaKunci();
    if (punyaKunci && k && k.token === TOKEN) { try { localStorage.removeItem(KUNCI); } catch (e) { /* abaikan */ } }
    punyaKunci = false;
  }
  window.addEventListener("pagehide", function () { keluarAntre(); if (!kirim) lepasKunci(); });

  // ── 11j: antre otomatis ─────────────────────────────────────────────────────
  var ANTRE = "smartwms-wt-antre", detakAntre = null, paksaAmbil = false, sejakAntre = 0;
  function bacaAntre() {
    var a; try { a = JSON.parse(localStorage.getItem(ANTRE) || "[]"); } catch (e) { a = []; }
    if (!Array.isArray(a)) a = [];
    var now = Date.now();
    return a.filter(function (x) { return x && x.token && now - (x.hb || 0) <= BASI_MS; }).sort(function (x, y) { return x.sejak - y.sejak; });
  }
  function tulisAntre(a) { try { localStorage.setItem(ANTRE, JSON.stringify(a)); return true; } catch (e) { return false; } }
  function masukAntre(judul) {
    var a = bacaAntre(), saya = a.filter(function (x) { return x.token === TOKEN; })[0];
    // sejak disimpan sendiri: bila detak tab latar sempat terlambat (timer diperlambat browser), posisi antre tetap
    if (!sejakAntre) sejakAntre = Date.now();
    if (saya) saya.hb = Date.now(); else a.push({ token: TOKEN, judul: judul, sejak: sejakAntre, hb: Date.now() });
    a.sort(function (x, y) { return x.sejak - y.sejak; });
    return tulisAntre(a);
  }
  function keluarAntre() {
    if (detakAntre) { clearInterval(detakAntre); detakAntre = null; }
    if (!TOKEN) return;
    var a = bacaAntre().filter(function (x) { return x.token !== TOKEN; });
    tulisAntre(a);
  }
  var tidur = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  /** Tunggu sampai tidak ada tab lain yang memegang kunci DAN tab ini terdepan di antrean (atau user memilih Ambil alih). */
  async function tungguGiliran(judul) {
    if (!masukAntre(judul)) return;   // localStorage mati → tidak bisa antre; lapis 2 & 3 tetap menjaga
    detakAntre = setInterval(function () { masukAntre(judul); }, DETAK_MS);
    var bangun = null;
    var dengar = function (e) { if ((e.key === KUNCI || e.key === ANTRE) && bangun) bangun(); };
    window.addEventListener("storage", dengar);
    $("ambil").style.display = "";
    $("ambil").onclick = function () {
      var k = kunciLain();
      if (!k || confirm("Ambil alih dari tab yang sedang mengisi \"" + (k.judul || "?") + "\"?\n\nTab itu tidak bisa Submit lagi " +
        "(kode-kodenya tetap ada di Daftar List Alat dan akan ditawarkan untuk dihapus).")) { paksaAmbil = true; if (bangun) bangun(); }
    };
    try {
      for (;;) {
        if (paksaAmbil) return;
        var lain = kunciLain(), a = bacaAntre();
        var ke = 1 + a.findIndex(function (x) { return x.token === TOKEN; });
        if (!lain && ke === 1) {
          // giliran → pegang kunci, lalu pastikan tidak ada tab lain yang menulis di saat yang sama
          ambilKunci(judul); await tidur(400);
          var k = bacaKunci();
          if (k && k.token === TOKEN) return;
          punyaKunci = false; if (detak) { clearInterval(detak); detak = null; }
          continue;
        }
        var depan = lain || a[0] || {};
        status("⏳ Antre ke-" + (ke || "?") + " — menunggu \"" + (depan.judul || "tab lain") + "\" selesai Submit. Form diisi otomatis begitu gilirannya tiba.", "#fbbf24");
        tandaJudul("⏳ Antre " + (ke || "") + " ·");
        await new Promise(function (r) { bangun = r; setTimeout(r, 1000); });
        bangun = null;
      }
    } finally {
      window.removeEventListener("storage", dengar);
      $("ambil").style.display = "none";
      keluarAntre();
    }
  }

  // ── 11i: isi daftar alat vs paket ───────────────────────────────────────────
  var PAKET = null;   // { kode: [...], dari, ke, toko }  — diisi setelah form terisi
  // 11l: kode milik tiket (dibaca saat paket diambil) — patokan daftar alat walau pengisian otomatis gagal di tengah
  var KODE_TIKET = null;
  function bandingDaftar() {
    var ada = daftarDiForm(), mau = (PAKET && PAKET.kode) || KODE_TIKET || [];
    return {
      asing: ada.filter(function (k) { return mau.indexOf(k) < 0; }),
      kurang: mau.filter(function (k) { return ada.indexOf(k) < 0; }),
      ada: ada,
    };
  }
  function cekKepala() {
    if (!PAKET) return [];
    var beda = [];
    var d = el(N.dari), k = el(N.ke), tb = D().getElementById("bottomx_ctoko2_ctoko2_TextBox");
    if (d && PAKET.dari && d.value !== PAKET.dari) beda.push("Dikirim Dari");
    if (k && PAKET.ke && (k.options[k.selectedIndex] || {}).text && k.options[k.selectedIndex].text.trim().toUpperCase() !== PAKET.ke.toUpperCase()) beda.push("Dikirim ke");
    if (PAKET.toko && tb && tb.value.trim() !== PAKET.toko) beda.push("Toko");
    return beda;
  }
  /** Dipanggil saat Submit diklik. true = boleh lanjut. */
  function bolehSubmit() {
    var kk = bacaKunci();
    if (punyaKunci && (!kk || kk.token !== TOKEN)) diambilAlih = true;   // cek seketika, tidak menunggu detak
    if (diambilAlih) {
      status("⛔ Tab lain sedang mengisi paket lain — Submit di tab ini diblokir. Klik Tutup, lalu isi ulang setelah paket itu selesai.", "#fca5a5");
      return false;
    }
    // pengisian gagal di tengah → user mengisi manual: kepala form tanpa patokan, tetapi daftar alat tetap dibandingkan
    // dengan kode tiket (11l — sebelumnya dilewati, kode sisa tab / paket lain bisa ikut ter-Submit)
    if (!PAKET && !KODE_TIKET) return true;
    var b = bandingDaftar(), kepala = cekKepala();
    if (!b.asing.length && !b.kurang.length && !kepala.length) return true;
    var pesan = "⚠ Isi form TIDAK sama dengan paket SmartWMS ini:\n" +
      (b.asing.length ? "\n• Kode BUKAN milik paket ini: " + b.asing.join(", ") + "\n  (kemungkinan dari tab / paket lain — daftar alat Web Tracking dipakai bersama)" : "") +
      (b.kurang.length ? "\n• Kode paket yang TIDAK ada di daftar: " + b.kurang.join(", ") : "") +
      (kepala.length ? "\n• Berubah dari isian SmartWMS: " + kepala.join(", ") : "") +
      "\n\nYang disarankan: klik Batal, perbaiki dulu (hapus baris asing dengan Delete / tambahkan yang kurang).\n" +
      "OK = tetap Submit apa adanya (nomor hanya dicatat ke kode paket yang ikut terkirim).";
    status("⛔ Isi form tidak sama dengan paket — " + [b.asing.length ? "kode asing: " + b.asing.join(", ") : "", b.kurang.length ? "kurang: " + b.kurang.join(", ") : "", kepala.length ? "berubah: " + kepala.join(", ") : ""].filter(Boolean).join(" · "), "#fca5a5");
    return confirm(pesan);
  }
  async function hapusAsing(kodes) {
    for (var i = 0; i < 40; i++) {
      var asing = daftarDiForm().filter(function (k) { return kodes.indexOf(k) < 0; });
      if (!asing.length) return;
      var t = D().getElementById("bodyx_listalat"), a = null;
      Array.prototype.some.call(t.querySelectorAll("tr.rows"), function (tr) {
        var k = ((tr.cells[1] && tr.cells[1].textContent) || "").trim().toUpperCase();
        if (k !== asing[0]) return false;
        a = tr.querySelector("a, input[type=submit], input[type=button]"); return true;
      });
      if (!a) throw new Error("Tombol Delete untuk " + asing[0] + " tidak ditemukan — hapus manual.");
      status("Menghapus " + asing[0] + " dari daftar alat…");
      await postback(function () { a.click(); });
    }
  }

  function pasangPenjaga() {
    // alert()/confirm() WT di dalam bingkai akan membekukan proses → dicatat saja.
    try {
      W().alert = function (m) { alertTerakhir = String(m); status("Pesan Web Tracking: " + m, "#fbbf24"); };
    } catch (e) { /* abaikan */ }
    pasangKunciSubmit();
  }

  // ── 11f: pengaman Submit dobel ─────────────────────────────────────────────────
  function jam(t) { var d = new Date(t); return ("0" + d.getHours()).slice(-2) + ":" + ("0" + d.getMinutes()).slice(-2) + ":" + ("0" + d.getSeconds()).slice(-2); }
  function tombolSubmit(t) {
    for (var x = t; x && x.nodeType === 1; x = x.parentNode) if (x.getAttribute && x.getAttribute("name") === N.simpan) return x;
    return null;
  }
  function blok(e) { e.preventDefault(); e.stopImmediatePropagation(); e.stopPropagation(); }
  function pasangKunciSubmit() {
    var w; try { w = W(); } catch (e) { return; }
    if (!w || w.__smartwmsKunci) return;
    w.__smartwmsKunci = true;
    w.addEventListener("click", function (e) {
      if (!tombolSubmit(e.target)) return;
      if (lolosGerbang) { lolosGerbang = false; mulaiKirim(); return; }   // 11l: klik ulang setelah SmartWMS mengizinkan
      if (nomorWT) { blok(e); status("⛔ SJ " + nomorWT + " sudah dibuat dari paket ini — Submit diblokir supaya tidak dobel. Klik Tutup.", "#fca5a5"); return; }
      if (blokirTetap) { blok(e); status("⛔ " + blokirTetap, "#fca5a5"); return; }
      if (sibuk) { blok(e); status("Tunggu — SmartWMS masih mengisi form. Submit setelah pengisian selesai.", "#fbbf24"); return; }
      if (kirim) {
        blok(e); kirim.diblok++;
        status("⛔ Submit sudah ditekan " + jam(kirim.mulai) + " — klik ke-" + (kirim.diblok + 1) + " DIBLOKIR (mencegah SJ WT dobel)." +
          (kirim.dijawab ? " Web Tracking menjawab tanpa nomor SJ: cek daftar SJ WT, lalu \"Buka kunci Submit\" bila memang belum terbentuk." : " Tunggu jawaban Web Tracking."), "#fca5a5");
        return;
      }
      if (gerbang) { blok(e); status("⏳ Masih memeriksa ke SmartWMS — tunggu sebentar.", "#fbbf24"); return; }
      if (!bolehSubmit()) { blok(e); return; }   // 11i: daftar alat / kepala tidak sama dengan paket
      blok(e); periksaGerbang();                 // 11l: tanya SmartWMS dulu; bila lolos, Submit diklik ulang otomatis
    }, true);
    w.addEventListener("submit", function (e) {
      if (lepasSatu) { lepasSatu = false; return; }   // submit milik klik pertama
      if (kirim || nomorWT) { blok(e); return; }       // Enter / submit lain selama diproses
      // 11l: submit lewat tombol Submit yang tidak melewati gerbang (mis. Enter) → tahan
      if (e.submitter && e.submitter.getAttribute && e.submitter.getAttribute("name") === N.simpan) blok(e);
    }, true);
  }
  // 11l: gerbang Submit — SmartWMS memeriksa (atomik) bahwa paket belum tercatat / belum di-Submit dari tab / PC lain.
  function periksaGerbang() {
    gerbang = true;
    tirai.innerHTML = "🔒 Memeriksa ke SmartWMS…<br><span style=\"font-weight:400;font-size:14px\">memastikan paket ini belum dibuat dari tab / PC lain</span>";
    tirai.style.display = "flex";
    status("🔒 Memeriksa ke SmartWMS sebelum Submit…", "#93c5fd");
    var gagal = function (m) { gerbang = false; tirai.style.display = "none"; status("⛔ " + m, "#fca5a5"); };
    jsonp(BASE + "/api/wt/gerbang?token=" + encodeURIComponent(TOKEN)).then(function (r) {
      if (!r || !r.ok) {
        gagal(((r && r.error) || "SmartWMS menolak Submit.") + " Kode paket ini masih ada di Daftar List Alat Web Tracking — klik Tutup; " +
          "saat mengisi paket berikutnya, kode itu ditawarkan untuk dihapus (pilih OK).");
        return;
      }
      var b = el(N.simpan);
      if (!b) { gagal("Tombol Submit tidak ditemukan setelah pemeriksaan — klik Submit lagi."); return; }
      gerbang = false; lolosGerbang = true;
      try { b.click(); } finally { lolosGerbang = false; }
    }).catch(function (e) {
      gagal("SmartWMS tidak menjawab (" + (e && e.message ? e.message : e) + ") — Submit DIBATALKAN supaya aman. Coba klik Submit lagi.");
    });
  }
  var kodeTerkirim = null;
  function mulaiKirim() {
    kirim = { mulai: Date.now(), diblok: 0, dijawab: false };
    try { kodeTerkirim = daftarDiForm(); } catch (e) { kodeTerkirim = null; }
    lepasSatu = true; setTimeout(function () { lepasSatu = false; }, 1500);
    window.addEventListener("beforeunload", cegahTinggal);
    tirai.style.display = "flex";
    var tick = function () {
      var dtk = Math.round((Date.now() - kirim.mulai) / 1000);
      tirai.innerHTML = "⏳ Web Tracking sedang membuat SJ… (" + dtk + " dtk)<br><span style=\"font-weight:400;font-size:14px\">JANGAN klik Submit lagi dan JANGAN refresh halaman" +
        " — setiap Submit / refresh bisa membuat SJ WT baru.</span>" +
        (dtk >= 90 ? "<br><span style=\"font-weight:400;font-size:13px;color:#fde68a\">Masih belum selesai? Buka daftar SJ Web Tracking di tab lain untuk mengecek apakah SJ sudah terbentuk.</span>" : "");
      if (dtk >= 90) $("buka").style.display = "";
    };
    tick();
    status("⏳ Submit diteruskan ke Web Tracking (" + jam(kirim.mulai) + "). Menunggu nomor SJ…", "#93c5fd");
    // 11l: submit_at sudah dicatat gerbang (/api/wt/gerbang) — /api/wt/submit tidak dipanggil lagi
    var prm = null; try { prm = W().Sys.WebForms.PageRequestManager.getInstance(); } catch (e) { prm = null; }
    if (prm) try { prm.add_endRequest(function h() { try { prm.remove_endRequest(h); } catch (x) { /* abaikan */ } setTimeout(dijawab, 800); }); } catch (e) { /* abaikan */ }
    if (pantau) clearInterval(pantau);
    pantau = setInterval(function () {
      if (!kirim || nomorWT) return;
      tick();
      var n = bacaNomor(); if (n) dapatNomor(n);
    }, 1000);
  }
  function selesaiKirim() {
    kirim = null; lepasSatu = false;
    if (pantau) { clearInterval(pantau); pantau = null; }
    window.removeEventListener("beforeunload", cegahTinggal);
    tirai.style.display = "none";
  }
  function dapatNomor(n) {
    if (nomorWT) return;
    nomorWT = n;
    tandaJudul("✓ " + n + " ·");
    lepasKunci();   // 11i: daftar alat WT kosong lagi setelah SJ terbentuk → tab lain boleh mengisi
    if (pantau) { clearInterval(pantau); pantau = null; }
    window.removeEventListener("beforeunload", cegahTinggal);
    tirai.style.display = "none"; $("buka").style.display = "none";
    $("salin").style.display = "";
    catatKeSmartWMS(n);
  }
  // Web Tracking sudah menjawab Submit (halaman dimuat ulang / UpdatePanel selesai).
  function dijawab() {
    if (!kirim || nomorWT) return;
    var n = bacaNomor();
    if (n) { dapatNomor(n); return; }
    kirim.dijawab = true;
    if (pantau) { clearInterval(pantau); pantau = null; }
    window.removeEventListener("beforeunload", cegahTinggal);
    tirai.style.display = "none"; $("buka").style.display = "";
    status("⚠ Web Tracking menjawab TANPA nomor SJ" + (alertTerakhir ? " (pesan: " + alertTerakhir + ")" : "") +
      ". Submit tetap dikunci. Cek daftar SJ Web Tracking — bila SJ memang belum terbentuk, klik \"Buka kunci Submit\".", "#fbbf24");
  }

  function tungguMuat(ms) {
    return new Promise(function (res, rej) {
      var t = setTimeout(function () { fr.removeEventListener("load", h); rej(new Error("Halaman Web Tracking tidak selesai dimuat.")); }, ms || 90000);
      function h() { fr.removeEventListener("load", h); clearTimeout(t); pasangPenjaga(); setTimeout(res, 350); }
      fr.addEventListener("load", h);
    });
  }

  // Postback: async (UpdatePanel → endRequest) atau penuh (iframe memuat ulang) — mana pun yang terjadi.
  function postback(pemicu) {
    return new Promise(function (res, rej) {
      var beres = false, prm = null;
      try { prm = W().Sys.WebForms.PageRequestManager.getInstance(); } catch (e) { prm = null; }
      var t = setTimeout(function () { if (!beres) { beres = true; rej(new Error("Web Tracking tidak merespons (60 dtk).")); } }, 60000);
      function akhir(err) {
        if (beres) return; beres = true; clearTimeout(t);
        fr.removeEventListener("load", onLoad);
        if (prm) try { prm.remove_endRequest(onEnd); } catch (e) { /* abaikan */ }
        if (err) rej(err); else setTimeout(res, 300);
      }
      function onEnd(sender, args) {
        var e = args && args.get_error && args.get_error();
        if (e) { try { args.set_errorHandled(true); } catch (x) { /* abaikan */ } akhir(new Error("Web Tracking error: " + e.message)); return; }
        akhir();
      }
      function onLoad() { pasangPenjaga(); akhir(); }
      if (prm) prm.add_endRequest(onEnd);
      fr.addEventListener("load", onLoad);
      try { pemicu(); } catch (e) { akhir(e); }
    });
  }

  function opsi(name, cocok) {
    var s = el(name); if (!s) return null;
    for (var i = 0; i < s.options.length; i++) if (cocok(s.options[i])) return s.options[i];
    return null;
  }
  var teksSama = function (t) { return function (o) { return o.text.trim().toUpperCase() === String(t).trim().toUpperCase(); }; };
  var nilaiSama = function (v) { return function (o) { return o.value === v; }; };

  async function pilih(name, cocok, label) {
    var s = el(name);
    if (!s) throw new Error("Kolom " + label + " tidak ditemukan di halaman Web Tracking.");
    var o = opsi(name, cocok);
    if (!o) throw new Error(label + ": pilihan tidak ada di Web Tracking.");
    if (s.value === o.value) return;
    await postback(function () { s.value = o.value; s.dispatchEvent(new (W().Event)("change", { bubbles: true })); });
    var s2 = el(name);
    if (!s2 || s2.value !== o.value) throw new Error(label + " tidak tersimpan di Web Tracking.");
  }

  function klik(name) {
    var b = el(name); if (!b) throw new Error("Tombol " + name + " tidak ditemukan.");
    return postback(function () { b.click(); });
  }

  function daftarDiForm() {
    var t = D().getElementById("bodyx_listalat"); if (!t) return [];
    return Array.prototype.map.call(t.querySelectorAll("tr.rows"), function (tr) {
      return ((tr.cells[1] && tr.cells[1].textContent) || "").trim().toUpperCase();
    });
  }

  function centang(kodes) {
    var grid = D().getElementById("modalpopupx_datagrid"); if (!grid) return [];
    var mau = {}; kodes.forEach(function (k) { mau[k] = true; });
    var dapat = [];
    Array.prototype.forEach.call(grid.querySelectorAll("tr"), function (tr) {
      var cb = tr.querySelector('input[type="checkbox"]'); if (!cb || !tr.cells[1]) return;
      var k = tr.cells[1].textContent.trim().toUpperCase();
      if (mau[k] && dapat.indexOf(k) < 0) { cb.checked = true; dapat.push(k); }
    });
    return dapat;
  }

  async function tambahKode(kodes) {
    var sisa = kodes.filter(function (k) { return daftarDiForm().indexOf(k) < 0; });
    if (!sisa.length) return [];
    // 1) Cari kosong → semua kode di lokasi "Dikirim Dari" → centang sekaligus.
    status("Mencari " + sisa.length + " kode aset di Web Tracking…");
    el(N.sn).value = "";
    await klik(N.cari);
    var dapat = centang(sisa);
    if (dapat.length) { await klik(N.pilih); }
    sisa = kodes.filter(function (k) { return daftarDiForm().indexOf(k) < 0; });
    // 2) Sisanya satu per satu (mis. daftar berhalaman / kode di lokasi lain).
    for (var i = 0; i < sisa.length; i++) {
      var k = sisa[i];
      status("Menambah " + k + " (" + (i + 1) + "/" + sisa.length + ")…");
      el(N.sn).value = k;
      await klik(N.cari);
      if (centang([k]).length) await klik(N.pilih);
    }
    return kodes.filter(function (k) { return daftarDiForm().indexOf(k) < 0; });
  }

  function pasangToko(kode) {
    var ul = D().getElementById("bottomx_ctoko2_ctoko2_OptionList");
    var tb = D().getElementById("bottomx_ctoko2_ctoko2_TextBox");
    var hf = D().getElementById("bottomx_ctoko2_ctoko2_HiddenField") || el("ctl00$bottomx$ctoko2$ctoko2_HiddenField");
    if (!ul || !tb || !hf) throw new Error("Kotak Toko tidak muncul di Web Tracking.");
    var lis = ul.querySelectorAll("li"), idx = -1;
    for (var i = 0; i < lis.length; i++) {
      if (lis[i].textContent.trim().toUpperCase().indexOf(kode.toUpperCase() + " - ") === 0) { idx = i; break; }
    }
    if (idx < 0) throw new Error("Toko " + kode + " tidak ada di daftar toko Web Tracking.");
    tb.value = lis[idx].textContent.trim();
    hf.value = String(idx);
    try { var c = W().$find("bottomx_ctoko2"); if (c && c.set_selectedIndex) c.set_selectedIndex(idx); } catch (e) { /* abaikan */ }
    tb.value = lis[idx].textContent.trim(); hf.value = String(idx);
    return tb.value;
  }

  // 11h: keterangan item SJ → kolom keterangan per baris "Daftar List Alat" (input listalat$ctlNN$sjketer, tanpa postback).
  function isiKeterangan(kodes, ket) {
    var t = D().getElementById("bodyx_listalat"); if (!t || !ket) return 0;
    var map = {}; kodes.forEach(function (k, i) { map[k] = ket[i] || ""; });
    var n = 0;
    Array.prototype.forEach.call(t.querySelectorAll("tr.rows"), function (tr) {
      var k = ((tr.cells[1] && tr.cells[1].textContent) || "").trim().toUpperCase();
      var inp = tr.querySelector('input[name$="$sjketer"]');
      if (!inp || !map[k]) return;   // keterangan kosong → kolom dibiarkan apa adanya
      inp.value = map[k]; n++;
    });
    return n;
  }

  function sorotSubmit() {
    var b = el(N.simpan); if (!b) return;
    b.style.outline = "4px solid #f59e0b"; b.style.outlineOffset = "3px";
    try { b.scrollIntoView({ block: "center" }); } catch (e) { b.scrollIntoView(); }
  }

  function bacaNomor() {
    var d; try { d = D(); } catch (e) { return null; }
    if (!d) return null;
    var html = d.documentElement ? d.documentElement.innerHTML : "";
    var m = html.match(/reportsTemp\/(SJ-\d+-[A-Z0-9_]+-[A-Z0-9]+-[IVXL]+-\d{4})\.pdf/i);
    if (!m) return null;
    var p = m[1].toUpperCase().split("-"); // SJ, 000576, GA, G801, XII, 2026
    return "SJ-" + p[1] + "/" + p[2] + "/" + p[3] + "/" + p[4] + "/" + p[5];
  }

  function jsonp(url) {
    return new Promise(function (res, rej) {
      var cb = "__smartwmsPaket" + Date.now();
      var s = document.createElement("script");
      var t = setTimeout(function () { bersih(); rej(new Error("SmartWMS tidak menjawab.")); }, 20000);
      function bersih() { clearTimeout(t); try { delete window[cb]; } catch (e) { window[cb] = undefined; } s.remove(); }
      window[cb] = function (d) { bersih(); res(d); };
      s.onerror = function () { bersih(); rej(new Error("SmartWMS (" + BASE + ") tidak bisa dihubungi dari PC ini.")); };
      s.src = url + (url.indexOf("?") < 0 ? "?" : "&") + "cb=" + cb;
      document.body.appendChild(s);
    });
  }

  // ── Alur utama ──────────────────────────────────────────────────────────────
  var TOKEN = "";
  async function catatKeSmartWMS(n) {
    status("SJ Web Tracking dibuat: " + n + " — mencatat ke SmartWMS…", "#93c5fd");
    try {
      var r = await jsonp(BASE + "/api/wt/selesai?token=" + encodeURIComponent(TOKEN) + "&nomor=" + encodeURIComponent(n) +
        (kodeTerkirim && kodeTerkirim.length ? "&kode=" + encodeURIComponent(kodeTerkirim.join(",")) : ""));
      if (r && !r.error) {
        status("✓ " + n + " dibuat & tercatat di SmartWMS (" + r.jumlah + " item, Mutasi WT tercentang). Klik Tutup.", "#86efac");
        return;
      }
      status("✓ " + n + " dibuat, tapi gagal dicatat otomatis: " + ((r && r.error) || "?") + " — Salin nomor & catat manual di SmartWMS.", "#fbbf24");
    } catch (e) {
      status("✓ " + n + " dibuat, tapi SmartWMS tidak terhubung — Salin nomor & catat manual.", "#fbbf24");
    }
  }

  /** 11l: paket bernomor / ada kode yang sudah tercatat di SJ WT → berhenti (form tidak diisi, Submit diblokir). */
  function berhentiTercatat(p) {
    if (p.nomor) {
      nomorWT = p.nomor; sibuk = false;
      status("⛔ Paket ini sudah tercatat sebagai " + p.nomor + " — tidak perlu dibuat lagi. Klik Tutup.", "#fca5a5");
      return true;
    }
    var t = p.tercatat || [];
    if (!t.length) return false;
    sibuk = false;
    blokirTetap = "Kode sudah tercatat di SJ Web Tracking: " + t.map(function (x) { return x.kode + " (" + x.nomor + ")"; }).join(", ") +
      " — paket ini tidak boleh dibuat lagi. Klik Tutup, lalu muat ulang Antrian SJ WT di SmartWMS.";
    status("⛔ " + blokirTetap, "#fca5a5");
    tandaJudul("⛔");
    return true;
  }

  // ── 15a: Cek SJ WT dobel (hanya membaca Laporan Detail Peralatan) ─────────────
  var DETAIL_URL = location.origin + "/EDPDetailReport";
  var ND = { sn: "ctl00$bodyx$txtsn", cabang: "ctl00$bodyx$ddlcabang", tampil: "ctl00$bodyx$btncari1" };
  function SesiHabis() { var e = new Error("Sesi Web Tracking habis / bukan halaman Detail Alat."); e.sesi = true; return e; }
  function halamanDetail(html) {
    var d = new DOMParser().parseFromString(html, "text/html");
    var f = d.querySelector("form"), sn = d.getElementsByName(ND.sn)[0], tb = d.getElementsByName(ND.tampil)[0];
    if (!f || !sn || !tb) throw SesiHabis();
    return d;
  }
  async function ambilDetail(url, opsi) {
    var r = await fetch(url, Object.assign({ credentials: "same-origin", cache: "no-store" }, opsi || {}));
    if (!r.ok) throw new Error("Web Tracking menjawab HTTP " + r.status + ".");
    return halamanDetail(await r.text());
  }
  /** Sama seperti mengisi Serial Number lalu klik Tampil: kirim seluruh isian form halaman sebelumnya + kode. */
  async function tampilDetail(d, kode) {
    var f = d.querySelector("form"), b = new URLSearchParams();
    Array.prototype.forEach.call(f.querySelectorAll("input[type=hidden]"), function (i) { if (i.name) b.append(i.name, i.value || ""); });
    var cab = d.getElementsByName(ND.cabang)[0];
    if (cab) {
      var opt = cab.querySelector("option[selected]") || cab.options[cab.selectedIndex];
      var v = opt ? opt.value : "";
      if (!v || /pilih/i.test(v)) { var ec = new Error("Cabang di halaman Detail Alat belum dipilih — pilih cabang di Web Tracking, lalu klik bookmarklet lagi."); ec.cabang = true; throw ec; }
      b.append(ND.cabang, v);
    }
    b.append(ND.sn, kode); b.append(ND.tampil, "Tampil");
    var aksi = new URL(f.getAttribute("action") || DETAIL_URL, DETAIL_URL).toString();
    return ambilDetail(aksi, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: b.toString() });
  }
  function rapiTeks(x) { return (x || "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim(); }
  function teksEl(d, id) { var e = d.getElementById(id); return e ? rapiTeks(e.textContent) : ""; }
  function bacaDetailAlat(d, kode) {
    if (teksEl(d, "bottomx_lbSN").toUpperCase() !== kode.toUpperCase()) return { s: "tidak_ada" };
    var t = d.getElementById("bottomx_historyAlat"), h = [];
    if (t) Array.prototype.forEach.call(t.querySelectorAll("tr"), function (tr) {
      var td = tr.querySelectorAll("td");
      if (td.length < 5 || h.length >= 80) return;
      h.push([0, 1, 2, 3, 4].map(function (i) { return rapiTeks(td[i].textContent); }));
    });
    return { s: "ok", d: teksEl(d, "bottomx_lbDesc"), l: teksEl(d, "bottomx_lbLoc"), h: h };
  }
  async function cekDobel(token) {
    sibuk = false; $("judul").textContent = "Cek SJ WT dobel";
    status("Mengambil daftar kode dari SmartWMS…");
    var t = await jsonp(BASE + "/api/wt/cek?aksi=ambil&token=" + encodeURIComponent(token));
    if (!t || t.error) throw new Error((t && t.error) || "Daftar kode tidak terbaca.");
    $("judul").textContent = t.judul || "";
    if (!t.sisa.length) { status("✓ Semua kode sudah dicek — lihat hasilnya di SmartWMS (Cek SJ WT Dobel).", "#86efac"); return; }
    status("Membuka Laporan Detail Peralatan…");
    var hal = await ambilDetail(DETAIL_URL);
    var sudah = t.total - t.sisa.length, n = { dobel: 0, aman: 0, tidak_ada: 0, gagal: 0 };
    for (var i = 0; i < t.sisa.length; i++) {
      if (ditutup) return;
      var kode = t.sisa[i], x;
      status("🔎 Memeriksa " + kode + " (" + (sudah + 1) + "/" + t.total + ") · dobel " + n.dobel + " · aman " + n.aman +
        (n.tidak_ada ? " · tidak ada " + n.tidak_ada : "") + (n.gagal ? " · gagal " + n.gagal : "") + " — biarkan tab ini terbuka.", "#93c5fd");
      try { hal = await tampilDetail(hal, kode); x = bacaDetailAlat(hal, kode); }
      catch (e) {
        if (e && (e.sesi || e.cabang)) {
          status("⛔ " + e.message + (e.sesi ? " Login ulang Web Tracking, lalu klik bookmarklet lagi dari SmartWMS — kode yang sudah dicek tidak diulang." : ""), "#fca5a5");
          return;
        }
        x = { s: "gagal", p: (e && e.message) || String(e) };
        try { hal = await ambilDetail(DETAIL_URL); } catch (e2) { /* coba lagi di kode berikutnya */ }
      }
      var q = "&kode=" + encodeURIComponent(kode) + "&s=" + x.s;
      if (x.s === "ok") q += "&d=" + encodeURIComponent(x.d) + "&l=" + encodeURIComponent(x.l) + "&h=" + encodeURIComponent(JSON.stringify(x.h));
      if (x.p) q += "&p=" + encodeURIComponent(x.p.slice(0, 200));
      var r = await jsonp(BASE + "/api/wt/cek?aksi=hasil&token=" + encodeURIComponent(token) + q);
      if (!r || r.error) throw new Error((r && r.error) || "SmartWMS gagal menyimpan hasil " + kode + ".");
      if (r.total) n = r.total; else n[r.status] = (n[r.status] || 0) + 1;   // ringkasan seluruh cek dari SmartWMS
      sudah++;
      await new Promise(function (res) { setTimeout(res, 120); });   // jeda kecil — tidak membebani Web Tracking
    }
    tandaJudul("✓");
    status("✓ Selesai " + t.total + " kode — " + (n.dobel ? "⚠ " + n.dobel + " kode SJ DOBEL" : "tidak ada SJ dobel") +
      (n.tidak_ada ? " · " + n.tidak_ada + " tidak ditemukan" : "") + (n.gagal ? " · " + n.gagal + " gagal (klik bookmarklet lagi untuk mengulang)" : "") +
      ". Lihat hasilnya di SmartWMS → Cek SJ WT Dobel.", n.dobel || n.gagal ? "#fbbf24" : "#86efac");
  }

  async function jalan() {
    document.body.appendChild(tirai);
    var token = "";
    var wn = window.name || "";
    if (wn.indexOf("smartwms-wt:") === 0) token = wn.slice(12);
    if (!token) {
      token = (prompt("Tempel kode paket dari SmartWMS (Antrian SJ Web Tracking → Isi di Web Tracking → Salin kode):") || "").trim();
      if (!token) { tutup(); return; }
    }
    if (token.indexOf("cek_") === 0) return cekDobel(token);   // 15a: mode cek SJ WT dobel (hanya membaca)
    TOKEN = token;
    status("Mengambil paket dari SmartWMS…");
    var p = await jsonp(BASE + "/api/wt/paket?token=" + encodeURIComponent(token));
    if (!p || p.error) throw new Error((p && p.error) || "Paket tidak terbaca.");
    $("judul").textContent = p.judul || "";
    KODE_TIKET = (p.kode || []).map(function (k) { return String(k).trim().toUpperCase(); });
    // 11f: paket sudah punya nomor / Submit sudah pernah ditekan tanpa nomor tercatat → jangan asal isi ulang.
    // 11l: ada kode paket yang sudah tercatat di SJ WT (tiket lain / Catat nomor manual / tiket lama) → jangan diisi
    if (berhentiTercatat(p)) return;
    if (p.submit_tertunda) {
      var st = p.submit_tertunda;
      var lanjut = confirm("⚠ Submit paket ini sudah pernah ditekan (" + new Date(st.submit_at).toLocaleString("id-ID") + ", " + st.oleh +
        (st.submit_n > 1 ? ", " + st.submit_n + "×" : "") + ") tetapi nomor SJ WT belum tercatat di SmartWMS.\n\n" +
        "SJ Web Tracking mungkin SUDAH terbentuk. Cek dulu daftar SJ di Web Tracking:\n" +
        "• Sudah ada → klik Batal, lalu catat nomornya di SmartWMS (Antrian SJ WT → Catat nomor).\n" +
        "• Benar-benar belum ada → klik OK untuk mengisi ulang.");
      if (!lanjut) { tutup(); return; }
    }

    // 11i: hanya satu tab per browser yang boleh mengisi (daftar alat WT dipakai bersama per sesi).
    // 11j: tab lain sedang mengisi / ada antrean → antre, lalu mengisi otomatis saat giliran.
    if (kunciLain() || bacaAntre().some(function (x) { return x.token !== TOKEN; })) {
      await tungguGiliran(p.judul || "");
      if (!punyaKunci || paksaAmbil) ambilKunci(p.judul || "");
      // 11l: selama antre, paket yang sama bisa saja sudah dibuat dari tab / PC lain → periksa ulang sebelum mengisi
      status("Memeriksa ulang paket ke SmartWMS…");
      var p2 = await jsonp(BASE + "/api/wt/paket?token=" + encodeURIComponent(token));
      if (!p2 || p2.error) { lepasKunci(); throw new Error((p2 && p2.error) || "Paket tidak terbaca."); }
      if (berhentiTercatat(p2)) { lepasKunci(); tandaJudul(""); return; }
      var st2 = p2.submit_tertunda;
      if (st2 && (!p.submit_tertunda || st2.submit_at !== p.submit_tertunda.submit_at) && !confirm(
        "⚠ Selama antre, paket ini di-Submit dari tab / PC lain (" + new Date(st2.submit_at).toLocaleString("id-ID") + ", " + st2.oleh +
        ") dan nomornya belum tercatat.\n\nSJ Web Tracking mungkin SUDAH terbentuk. Klik Batal lalu cek daftar SJ Web Tracking.\n" +
        "Benar-benar belum ada → OK untuk mengisi.")) { tutup(); return; }
    } else ambilKunci(p.judul || "");
    tandaJudul("▶ Mengisi ·");

    status("Membuka form Surat Jalan…");
    document.body.appendChild(fr);
    var muat = tungguMuat(); fr.src = FORM_URL; await muat;
    if (!el(N.tipe)) throw new Error("Form Surat Jalan tidak terbuka — pastikan sudah login Web Tracking, lalu klik tombol SmartWMS lagi.");

    status("Tipe Surat Jalan: Mutasi Aktiva…");
    await pilih(N.tipe, nilaiSama(p.tipe), "Tipe Surat Jalan");
    status("Dikirim Dari: " + p.dikirim_dari_label + "…");
    await pilih(N.dari, nilaiSama(p.dikirim_dari), "Dikirim Dari");

    var kodePaket = p.kode.map(function (k) { return String(k).trim().toUpperCase(); });
    // 11i: daftar alat sudah berisi kode lain (sisa tab / paket lain yang belum di-Submit)?
    var asingAwal = daftarDiForm().filter(function (k) { return kodePaket.indexOf(k) < 0; });
    if (asingAwal.length) {
      status("⚠ Daftar alat Web Tracking sudah berisi " + asingAwal.length + " kode lain: " + asingAwal.join(", "), "#fbbf24");
      var hapus = confirm("⚠ Daftar List Alat di Web Tracking SUDAH berisi " + asingAwal.length + " kode yang bukan milik paket ini:\n" + asingAwal.join(", ") + "\n\n" +
        "Biasanya sisa dari tab / paket lain yang belum di-Submit (daftar alat dipakai bersama per login).\n" +
        "Kalau paket itu masih mau di-Submit di tab lain, klik Batal dan selesaikan dulu paket itu.\n\n" +
        "OK = hapus kode-kode itu dari daftar lalu lanjut · Batal = berhenti.");
      if (!hapus) throw new Error("Dihentikan: daftar alat berisi kode paket lain (" + asingAwal.join(", ") + ")");
      await hapusAsing(kodePaket);
    }
    var hilang = await tambahKode(kodePaket);

    // Dikirim ke: kode tujuan yang ada persis di daftar dipilih langsung (mis. R7AP, G028DL); selain itu TOKO + toko.
    var langsung = p.toko && opsi(N.ke, teksSama(p.toko));
    var ke = langsung ? p.toko : p.dikirim_ke;
    status("Dikirim ke: " + ke + "…");
    await pilih(N.ke, teksSama(ke), "Dikirim ke");
    var tokoTeks = "";
    if (!langsung && p.toko && ke.toUpperCase() === "TOKO") tokoTeks = pasangToko(p.toko);

    status("Dibawa Oleh: " + p.dibawa_oleh + "…");
    var bawa = opsi(N.bawa, teksSama(p.dibawa_oleh)) ? p.dibawa_oleh : "GA";
    await pilih(N.bawa, teksSama(bawa), "Dibawa Oleh");
    if (tokoTeks) {
      var tb = D().getElementById("bottomx_ctoko2_ctoko2_TextBox");
      if (!tb || tb.value.trim() !== tokoTeks) tokoTeks = pasangToko(p.toko);
    }
    el(N.nik).value = p.nik || "0";
    el(N.nama).value = p.nama || "";
    // diisi paling akhir supaya tidak tertimpa postback dropdown
    var kodeBesar = p.kode.map(function (k) { return String(k).trim().toUpperCase(); });
    var nKet = isiKeterangan(kodeBesar, p.keterangan);

    PAKET = { kode: kodePaket, dari: p.dikirim_dari, ke: ke, toko: tokoTeks };
    var sisaAsing = bandingDaftar().asing;   // tab lain menambah kode selama mengisi?
    selesaiIsi = true; sibuk = false;
    tandaJudul("✅ Siap Submit ·");
    sorotSubmit();
    if (sisaAsing.length) {
      status("⛔ Daftar alat berisi kode bukan milik paket ini: " + sisaAsing.join(", ") + " — hapus dengan Delete sebelum Submit (Submit diperiksa).", "#fca5a5");
      return;
    }
    var catatan = hilang.length ? " ⚠ " + hilang.length + " kode TIDAK ketemu di Web Tracking: " + hilang.join(", ") + " — cek / tambah manual." : "";
    var potong = (p.keterangan_terpotong || []);
    if (potong.length) catatan += " ⚠ Keterangan " + potong.join(", ") + " dipotong (maks. 100 karakter) — cek.";
    status("✓ Terisi " + (p.kode.length - hilang.length) + "/" + p.kode.length + " kode" + (nKet ? ", " + nKet + " keterangan" : "") +
      ". Periksa isian, lalu klik Submit (kotak oranye)." + catatan, hilang.length || potong.length ? "#fbbf24" : "#86efac");
    // Setelah user menekan Submit: lihat mulaiKirim / dijawab (nomor dibaca dari reportsTemp/SJ-…pdf).
  }

  jalan().catch(function (e) {
    sibuk = false; // isi manual tetap boleh, Submit tetap dijaga
    status("✗ " + (e && e.message ? e.message : e) + " — form tetap terbuka, lanjutkan manual atau klik Tutup.", "#fca5a5");
  });
})();
