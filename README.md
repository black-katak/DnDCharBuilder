# D&D 5e Character Builder

Pembuat karakter Dungeons & Dragons 5th Edition berbasis web — satu halaman, tanpa build step, tanpa framework. Cukup buka `index.html` di browser.

## Fitur

- **Wizard 6 langkah**: Basics (ras/kelas/background) → Ability Scores → Skills → Level & fitur → Equipment → Spells, plus panel Summary yang menghitung ulang semua nilai turunan secara live.
- **Data resmi dari [5e.tools](https://5e.tools)**: ras, kelas, subclass, spell, dan monster di-`fetch` langsung — bukan hardcode.
- **Mesin aturan lengkap**: hitung otomatis AC, Speed, HP, Saving Throw, proficiency, senses, dan aksi/serangan sesuai aturan 5e — termasuk fitur subclass.
- **Companion / monster**: muat statblock creature dari 5e.tools untuk pet/summon.
- **Export / Import JSON**: simpan karakter ke file dan muat ulang, round-trip identik byte-per-byte.
- **Filter sumber (blocklist DM)**: batasi konten ke sourcebook yang diizinkan.
- **Bantuan pemula**: tooltip glossary istilah D&D di sepanjang wizard.
- Tema **Modern Dark Fantasy** (Tailwind, Space Grotesk), responsif, `prefers-reduced-motion` dihormati.

## Cara pakai

Pengguna akhir: dobel-klik `index.html`. Selesai — jalan di `file://` tanpa server.

## Development

Karena kode dipecah ke `js/*.js` yang dimuat via `<script src>`, saat mengedit jalankan lewat server lokal supaya perubahan file termuat konsisten:

```bash
python -m http.server
# lalu buka http://localhost:8000
```

## Arsitektur

Vanilla JS, 12 file berlapis (SOLID) di `js/`. Detail lengkap ada di [`ARCHITECTURE.md`](ARCHITECTURE.md).

| Lapisan | File | Tanggung jawab |
|---------|------|----------------|
| Data | `00-constants.js`, `01-utils.js` | Konstanta statis & helper teks |
| Repository | `10-repository.js` | Satu-satunya layer `fetch()` ke 5e.tools |
| Logic | `20-rules-engine.js` | Semua kalkulator aturan D&D (tanpa DOM) |
| State | `30-state.js` | Bentuk `characterState` + export/import JSON |
| View | `40..45-view-*.js` | Render + handler per panel |
| Root | `50-app.js` | `init()`, navigasi, `refreshAll()` |

## Lisensi

Konten game D&D 5e milik Wizards of the Coast. Proyek ini alat pihak ketiga tanpa afiliasi resmi.
