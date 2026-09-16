# Arsitektur

`index.html` dulu satu file ~6.500 baris berisi semuanya (fetch data, kalkulasi aturan, render DOM).
Sekarang dipecah jadi 12 file di `js/`, dimuat lewat `<script src>` biasa (bukan ES module —
`type="module"` diblokir CORS di `file://`, jadi tidak dipakai supaya tetap bisa dibuka langsung
dengan dobel-klik `index.html`).

## Urutan muat & lapisan (SOLID)

| # | File | Tanggung jawab (SRP) |
|---|------|------------------------|
| 1 | `00-constants.js` | Data statis murni: pilihan hardcode, URL 5e.tools, blocklist DM, tabel istilah pemula (`GLOSSARY` dst). Tidak ada fungsi yang baca `characterState` atau sentuh DOM. |
| 2 | `01-utils.js` | Helper teks generik (`escapeHtml`, `cleanTagText`, `parseEntries`, dst) — tidak tahu apa itu Class/Species. |
| 3 | `10-repository.js` | **Satu-satunya** layer yang `fetch()` ke 5e.tools & menyimpan hasilnya (`raceDataMap` dkk). Layer lain bergantung pada BENTUK data yang sudah dinormalisasi di sini, bukan detail fetch/parsing mentahnya (DIP) — kalau 5e.tools ubah skema, perbaikannya cukup di sini. |
| 4 | `20-rules-engine.js` | Mesin aturan: semua kalkulator `getX/isX/computeX` (AC, Speed, HP, Saving Throw, proficiency dari fitur subclass, saran spell, dst). Tidak ada akses DOM. File terbesar (114 fungsi) karena ini jantung logika D&D-nya. |
| 5 | `30-state.js` | Bentuk `characterState`, nilai default, dan satu-satunya jalur export/import JSON. |
| 6–11 | `40..45-view-*.js` | Satu file per panel (P1 Basics, P2+P3 Stats/Skills, P4 Level, P5 Equipment, P6 Spells, Summary). Berisi render DOM **dan** handler `on*Change`-nya sekaligus — disengaja (lihat catatan di bawah). |
| 12 | `50-app.js` | Composition root: `init()`, navigasi step, tooltip/glossary global, `refreshAll()`. Satu-satunya tempat semua layer di atas dirangkai. |

`index.html` sekarang murni markup + 12 tag `<script src>` + `<script>init();</script>` di akhir.

## OCP (Open/Closed)

Banyak detektor di `rules-engine.js` sengaja **data-driven**, bukan rantai if/else: `SPELL_ROLES`,
`GLOSSARY`, `STEP_TIPS`, `OPT_FEATURE_TYPE_LABELS` di `constants.js`. Nambah konten baru
(mis. peran spell baru) = ubah tabel, bukan ubah logika.

## Keputusan pragmatis (bukan SOLID 100% murni — dicatat jujur)

- **View = render + handler digabung per panel**, bukan dipisah lagi jadi "View" vs "Controller".
  Di app vanilla-JS tanpa framework, satu event handler biasanya cuma 2 baris ("ubah state,
  panggil refreshAll()") — memisahkannya ke file lain cuma nambah indirection tanpa manfaat nyata.
- Beberapa kalkulator kecil yang **hanya dipakai satu panel** (mis. `getSpeciesSizeOptions` di P1)
  sengaja tetap di file view-nya, bukan dipindah ke `rules-engine.js`, supaya tidak over-engineering.
  Kalkulator yang dipakai LINTAS panel (AC, Speed, HP, dst — juga tampil di Summary) tetap di
  `rules-engine.js`.
- **Diketahui melanggar DIP satu tempat**: `loadCreature()` (repository.js) memanggil
  `renderCompanions()` (view-summary.js) langsung setelah fetch selesai, supaya UI companion
  auto-refresh begitu data monster datang. Ini sudah ada sejak sebelum refactor ini; dibiarkan
  apa adanya karena memperbaikinya (lewat event/callback) berisiko mengubah perilaku tanpa
  manfaat langsung bagi pengguna.

## Cara reload saat development

Karena filenya dipecah, buka lewat server lokal (`python -m http.server` dari folder ini, atau
`.claude/launch.json` yang sudah disiapkan) supaya `<script src="js/...">` ikut termuat — jangan
cuma dobel-klik `index.html` saat masih mengedit `js/*.js`, sebagian browser (terutama kalau
diakses dari jaringan/onedrive-sync) bisa cache file lokal secara agresif. Untuk PENGGUNA AKHIR,
dobel-klik `index.html` langsung tetap berfungsi normal (`file://` + `<script src>` non-module
didukung semua browser modern).

## Verifikasi setelah refactor ini

- `node --check` bersih di ke-12 file.
- 445 kombinasi class × subclass × level × render Summary → 0 error.
- Export → reset → import → `JSON.stringify` identik byte-per-byte.
- Filter sumber (blocklist DM): 0 kebocoran, source yang lolos persis sama sebelum/sesudah split.
- Nilai turunan (AC, Attack Bonus, HP, Saving Throw, Senses, Attacks/aksi) dicek ulang terhadap
  angka yang sudah diverifikasi manual sebelum refactor — identik.
