# Ilustrasi

Ada ribuan opsi (kelas, subkelas, spesies, background, item), jadi gambar dibuat **per kelompok**, bukan per opsi. Sekitar 60 gambar sudah menutupi semuanya.

## Cara aplikasi mencari gambar

Untuk setiap kartu, aplikasi mencoba berurutan (lihat `app/js/art.js`):

1. **Gambar khusus**: `assets/illustrations/<jenis>-<nama>.jpg`, contoh `species-tiefling.jpg`. Opsional, untuk opsi favorit.
2. **Gambar kelompok**: contoh `species-planar.jpg` untuk Tiefling, Aasimar, Genasi, dan Gith.
3. **Emblem cukil kayu**: monogram dengan arsiran yang digambar oleh CSS. Selalu tersedia, jadi tidak ada kartu kosong.

Banner langkah yang gambarnya belum ada otomatis disembunyikan. Cukup simpan file JPG dengan nama yang benar di `assets/illustrations/`, tanpa perlu mengubah kode.

## Daftar file

| Kelompok | Nama file | Jumlah |
|---|---|---|
| Banner langkah | `banner-aturan`, `banner-kelas`, `banner-asal-usul` ✅, `banner-skor`, `banner-fitur`, `banner-identitas` | 6 |
| Kelas | `class-barbarian`, `class-bard`, `class-cleric`, `class-druid`, `class-fighter`, `class-monk`, `class-paladin`, `class-ranger`, `class-rogue`, `class-sorcerer`, `class-warlock`, `class-wizard`, `class-artificer` (kelas reskin WoW memakai gambar kelas aslinya, kecuali kamu membuat `class-death-knight` dan sejenisnya) | 13 |
| Spesies | `species-human`, `species-elf`, `species-dwarf`, `species-halfling`, `species-gnome`, `species-orc`, `species-dragon`, `species-planar`, `species-giantkin`, `species-beastfolk`, `species-fey`, `species-goblinoid`, `species-construct`, `species-aquatic`, `species-undead`, `species-other` | 16 |
| Background | `background-military`, `background-scholar`, `background-criminal`, `background-faith`, `background-noble`, `background-artisan`, `background-commoner`, `background-wanderer`, `background-sailor`, `background-entertainer` | 10 |
| Armor | `armor-light`, `armor-medium`, `armor-heavy`, `armor-shield` | 4 |
| Senjata | `weapon-blade`, `weapon-axe`, `weapon-bludgeon`, `weapon-polearm`, `weapon-ranged`, `weapon-firearm` | 6 |
| Perlengkapan | `equipment-paket`, `equipment-emas-awal`, `gear-pack`, `gear-tools`, `gear-instrument`, `gear-gaming`, `gear-ammo`, `gear-focus`, `gear-treasure`, `gear-mount`, `gear-vehicle`, `gear-food`, `gear-general` | 13 |
| Item sihir | `magic-potion`, `magic-ring`, `magic-wand`, `magic-rod`, `magic-staff`, `magic-scroll`, `magic-weapon`, `magic-armor`, `magic-wondrous` | 9 |
| Feat | `feat-origin`, `feat-general`, `feat-fighting-style`, `feat-epic-boon`, `feat-dragonmark`, `feat-dark-gift` | 6 |

Ukuran yang disarankan: banner 1376×512, gambar lain 768×512 (rasio 3:2). Format JPG, kualitas sekitar 80.

## Prompt Stitch (satu gaya untuk semua gambar)

Ganti bagian `[SUBJEK]`, buat satu gambar per prompt, lalu simpan dengan nama file dari tabel di atas.

```
Woodcut illustration in the style of an old printed book plate: bold black ink linework,
cross-hatching for shadow, limited washes of vermilion (#B5473A) and verdigris (#4F8A7A)
on warm parchment (#EFE2C4). Subject: [SUBJEK]. Centered still-life or single figure,
plain parchment background, generous margin. No text, no letters, no frame, no border,
no burnt edges, no stains, no glow, no gradients, no photorealism.
```

Contoh subjek:
- `species-planar`: "a horned figure in a travelling cloak, tail curled, holding a lantern"
- `background-scholar`: "a stack of books, a quill, a candle, and an open scroll on a desk"
- `weapon-polearm`: "a spear, a glaive, and a halberd crossed on a rack"
- `magic-potion`: "three corked glass flasks of different shapes with a small label tag"
