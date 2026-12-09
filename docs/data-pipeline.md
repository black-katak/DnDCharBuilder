# Pipeline data

Mengubah folder JSON berformat 5etools menjadi satu bundle siap pakai untuk frontend.

```
dnd_clean_data/            tools/build-data.py                     src/data/
(milik pengguna)    ──►    1 load → 2 resolve → 3 dedupe →   ──►   dnd2024.json         (bundle)
                           4 normalize → 5 link → 6 write          dnd2024.report.json  (laporan)
                                    ▲
                           types/dnd.ts (skema output)
```

`src/data/` dan `data/private/` masuk `.gitignore`. Isi buku tidak pernah ikut ter-commit atau ter-push.

## Menjalankan

```powershell
python -I tools/build-data.py --input "C:/Users/USER/Downloads/dnd_clean_data" --out src/data/dnd2024.json
```

Opsi:
- `--exclude-sources PHB`: kode buku yang dibuang, dipisah koma. Bawaannya PHB 2014.
- `--pretty`: JSON dengan indentasi, untuk dibaca manusia.

Jalankan ulang setiap kali isi folder data berubah. Hasilnya selalu ditimpa.

## Tahap

| # | Tahap | Yang terjadi |
|---|---|---|
| 1 | **load** | Membaca semua `*.json` (termasuk subfolder `classes/` dan `spells/`), lalu mengelompokkannya per jenis: class, subclass, classFeature, race, background, feat, spell, item, dan seterusnya. |
| 2 | **resolve** | Menerapkan `_copy` + `_mod`, yaitu entri yang mewarisi entri lain (kelas reskin WoW, varian background). Mode yang didukung: `appendArr`, `prependArr`, `insertArr`, `replaceArr` (termasuk regex), `removeArr`, `appendIfNotExistsArr`, `setProp`, `replaceTxt`, `remove`. Entri yang induknya tidak ada di data (biasanya dari PHB 2014 atau VGM) **dibuang** dan dicatat di laporan. |
| 3 | **dedupe** | Membuang sumber yang dikecualikan (PHB), lalu membuang entri yang punya `reprintedAs` ke entri lain yang ada di data. Aturannya: versi terbaru menang. |
| 4 | **normalize** | Mengubah setiap entri ke skema `types/dnd.ts`. Tag `{@...}` dibersihkan (`{@skill Athletics}` → `Athletics`, `{@damage 1d10}` → `1d10`, `{@dc 15}` → `DC 15`). `entries` diubah jadi `Block[]` (p, list, table, section). Aturan konversi 2024 diterapkan di tahap ini (lihat di bawah). |
| 5 | **link** | Fitur dipasang ke kelas dan subkelas sesuai level, subkelas disambungkan ke kelasnya (kelas reskin ikut mengambil subkelas kelas aslinya), item dikelompokkan, mantra dipetakan ke kelas. |
| 6 | **write** | Menulis bundle dan laporan, lalu memeriksa apakah masih ada tag `{@` yang tersisa. |

## Aturan konversi konten lama ke 2024

Konten bertanda `legacy: true` (edition `classic`, atau buku terbit sebelum September 2024):

- **Ras**: bonus skor kemampuan disimpan di `legacyAbility` tapi tidak dipakai. Skor kemampuan selalu berasal dari background.
- **Background tanpa `abilityOptions`**: frontend meminta pemain memilih +2/+1 atau +1/+1/+1 sendiri, plus satu Origin feat.
- **Subkelas**: selalu diambil di level 3. Kalau data memuat versi kelas 2014 sekaligus versi kelas 2024, yang dipakai versi 2024. Kalau hanya ada versi lama, level fiturnya digeser mengikuti jadwal subkelas kelas 2024, dan level aslinya disimpan di `originalLevel`.
- **Feat tanpa kategori**: diperlakukan sebagai General dengan syarat Level 4+.

## Pengelompokan item

| Kelompok | Isi |
|---|---|
| `items.armor` | Light, Medium, Heavy Armor, dan Shield non-magis |
| `items.weapons` | Senjata non-magis, lengkap dengan `properties` dan `mastery` |
| `items.gear` | Semua item non-magis lain: alat, instrumen, perlengkapan, kendaraan, harta |
| `items.magic` | Semua item dengan rarity, attunement, atau wondrous (termasuk +1 Longsword) |

Definisi Weapon Mastery (Cleave, Graze, ...) ada di `weaponMasteries`.

## Peta mantra ke kelas

File mantra 5etools **tidak menyimpan daftar kelas**. Datanya ada di file terpisah dari versi 5etools yang sama:

- `spells/sources.json`, atau
- `generated/gendata-spell-source-lookup.json`

Taruh salah satunya di folder input dengan path relatif yang sama, lalu jalankan ulang. Skrip mendeteksinya otomatis dan mengisi `Spell.classes` serta `spellsByClass`. Tanpa file itu, `meta.spellClassMap` bernilai `"missing"` dan daftar kelasnya kosong. Daftar mantra subkelas (`alwaysPrepared`, `expandedSpells`) tetap terisi karena datanya tersimpan di file kelas.

## Laporan

`dnd2024.report.json` berisi:
- jumlah entri per jenis (sebelum dan sesudah diproses);
- entri yang dibuang karena induknya hilang, karena sudah dicetak ulang, atau karena subkelasnya ganda;
- semua peringatan;
- jumlah tag yang tersisa (seharusnya 0).
