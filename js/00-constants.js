// --------------------------------------------------------------------------
// 00-constants.js -- KONSTANTA & DATA REFERENSI STATIS
// Semua data yang tidak pernah berubah saat runtime: pilihan hardcoded (ABILITIES/SKILLS),
// URL sumber 5e.tools, blocklist DM, dan tabel istilah untuk pemula (GLOSSARY dkk).
// SRP: file ini TIDAK boleh berisi fungsi yang membaca characterState atau menyentuh DOM.
// --------------------------------------------------------------------------

/* ==========================================================================
   KONSTANTA DASAR
   ========================================================================== */
const ABILITIES = [
  { key: "str", label: "Strength" },
  { key: "dex", label: "Dexterity" },
  { key: "con", label: "Constitution" },
  { key: "int", label: "Intelligence" },
  { key: "wis", label: "Wisdom" },
  { key: "cha", label: "Charisma" }
];


const SKILLS = [
  { key: "acrobatics", label: "Acrobatics", ability: "dex" },
  { key: "animal handling", label: "Animal Handling", ability: "wis" },
  { key: "arcana", label: "Arcana", ability: "int" },
  { key: "athletics", label: "Athletics", ability: "str" },
  { key: "deception", label: "Deception", ability: "cha" },
  { key: "history", label: "History", ability: "int" },
  { key: "insight", label: "Insight", ability: "wis" },
  { key: "intimidation", label: "Intimidation", ability: "cha" },
  { key: "investigation", label: "Investigation", ability: "int" },
  { key: "medicine", label: "Medicine", ability: "wis" },
  { key: "nature", label: "Nature", ability: "int" },
  { key: "perception", label: "Perception", ability: "wis" },
  { key: "performance", label: "Performance", ability: "cha" },
  { key: "persuasion", label: "Persuasion", ability: "cha" },
  { key: "religion", label: "Religion", ability: "int" },
  { key: "sleight of hand", label: "Sleight of Hand", ability: "dex" },
  { key: "stealth", label: "Stealth", ability: "dex" },
  { key: "survival", label: "Survival", ability: "wis" }
];


// Kode school of magic di data 5etools
const SPELL_SCHOOLS = {
  A: "Abjuration", C: "Conjuration", D: "Divination", E: "Enchantment",
  V: "Evocation", I: "Illusion", N: "Necromancy", T: "Transmutation"
};


const LANGUAGES = ["Common", "Dwarvish", "Elvish", "Giant", "Gnomish", "Goblin", "Halfling", "Orc",
  "Abyssal", "Celestial", "Draconic", "Deep Speech", "Infernal", "Primordial", "Sylvan", "Undercommon"];


const ALIGNMENTS = [
  { code: "LG", label: "Lawful Good" }, { code: "NG", label: "Neutral Good" }, { code: "CG", label: "Chaotic Good" },
  { code: "LN", label: "Lawful Neutral" }, { code: "TN", label: "True Neutral" }, { code: "CN", label: "Chaotic Neutral" },
  { code: "LE", label: "Lawful Evil" }, { code: "NE", label: "Neutral Evil" }, { code: "CE", label: "Chaotic Evil" }
];


// Point Buy 27 poin (standar 5e)
const POINT_BUY_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };

const POINT_BUY_TOTAL = 27;

const SCORE_MIN = 8;

const SCORE_MAX = 15;


// Fallback minimal (dipakai kalau fetch ke 5e.tools gagal / offline)
const FALLBACK_CLASSES = {
  "Artificer": { hitDieFaces: 8, primary: "INT" },
  "Barbarian": { hitDieFaces: 12, primary: "STR" }, "Bard": { hitDieFaces: 8, primary: "CHA" },
  "Cleric": { hitDieFaces: 8, primary: "WIS" }, "Druid": { hitDieFaces: 8, primary: "WIS" },
  "Fighter": { hitDieFaces: 10, primary: "STR/DEX" }, "Monk": { hitDieFaces: 8, primary: "DEX/WIS" },
  "Paladin": { hitDieFaces: 10, primary: "STR/CHA" }, "Ranger": { hitDieFaces: 10, primary: "DEX/WIS" },
  "Rogue": { hitDieFaces: 8, primary: "DEX" }, "Sorcerer": { hitDieFaces: 6, primary: "CHA" },
  "Warlock": { hitDieFaces: 8, primary: "CHA" }, "Wizard": { hitDieFaces: 6, primary: "INT" }
};

const FALLBACK_RACES = ["Human", "Elf", "Dwarf", "Halfling", "Dragonborn", "Gnome", "Orc", "Tiefling", "Aasimar", "Goliath"];

const FALLBACK_BACKGROUNDS = ["Acolyte", "Criminal", "Folk Hero", "Noble", "Sage", "Soldier"];


/* ==========================================================================
   SUMBER DATA 5e.tools (Fetch API)
   ========================================================================== */
const RACES_API_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/races.json";

const BACKGROUNDS_API_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/backgrounds.json";

const FEATS_API_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/feats.json";

const ITEMS_API_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/items-base.json";

// "Optional features" 5etools = kumpulan opsi bernama yang dirujuk fitur class lewat
// {type:"refOptionalfeature"} -- Eldritch Invocation (Warlock), Metamagic (Sorcerer),
// Maneuver (Battle Master), dst. Isi/efeknya TIDAK ada di file class, hanya namanya.
// Tanpa file ini, pilihan naik level itu muncul sebagai nama kosong tanpa penjelasan.
const OPTIONALFEATURES_API_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/optionalfeatures.json";

// "Fluff" = teks cerita/deskripsi ("Species ini apa sih?"). Di 5etools memang dipisah
// dari data mekanik (races.json / backgrounds.json cuma berisi trait & angka), jadi
// deskripsi singkat untuk pemula harus diambil dari dua file ini.
const FLUFF_RACES_API_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/fluff-races.json";

const FLUFF_BACKGROUNDS_API_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/fluff-backgrounds.json";

// Spell: daftar spell 2024 (XPHB) + tabel lookup "spell ini bisa dipakai class apa".
// Mapping class->spell TIDAK ada di dalam file spell itu sendiri, melainkan di
// data/generated/gendata-spell-source-lookup.json.
const SPELLS_INDEX_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/spells/index.json";

const SPELLS_BASE_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/spells/";

const SPELL_LOOKUP_API_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/generated/gendata-spell-source-lookup.json";

const MAX_SPELL_ROWS = 10; // batas baris per level spell, sama seperti addSpell() di AideDD

// Data class 5etools dipecah 1 file per kelas (tidak ada classes.json gabungan).
// Daftar kelas TIDAK di-hardcode -- diambil dinamis dari data/class/index.json
// (lihat loadClassData()), supaya Artificer (dan kelas baru lain yang mungkin
// ditambahkan 5etools ke depannya) otomatis ikut termuat tanpa perlu diedit manual.
const CLASS_API_BASE = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/class/class-";

const CLASS_INDEX_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/class/index.json";

// Key di index.json yang SENGAJA di-skip -- bukan karena source-nya diblokir,
// tapi karena bukan opsi Class untuk player character penuh:
// "sidekick" = aturan NPC pendamping sederhana (Expert/Spellcaster/Warrior Sidekick, TCE).
// ("mystic" tidak perlu di-skip manual -- source-nya "UATheMysticClass" ada di
// blocklist DM, jadi otomatis tersaring lewat isExcludedSource() di bawah.)
const CLASS_INDEX_SKIP_KEYS = ["sidekick"];

// Fallback kalau fetch index.json gagal -- termasuk Artificer secara eksplisit
// sesuai permintaan, supaya kelas ini tidak pernah hilang biarpun offline.
const CLASS_FILE_KEYS_FALLBACK = ["artificer", "barbarian", "bard", "cleric", "druid", "fighter", "monk", "paladin", "ranger", "rogue", "sorcerer", "warlock", "wizard"];


// ------------------------------------------------------------------------
// FILTER SOURCE = BLOCKLIST DM (satu-satunya acuan, tidak ada aturan tambahan).
// Disalin apa adanya dari export 5e.tools "content-blocklist.json" milik DM
// (siteVersion 2.35.1, 147 source; semua entri displayName/hash/category = "*",
// artinya SELURUH isi source itu diblokir untuk semua kategori data).
// Dipakai lewat Array.filter() di setiap loader (race/class/background/feat/item/spell).
//
// Buku yang lolos = persis yang dicentang DM di halaman Books 5e.tools:
//   XPHB, XDMG, XMM, AU (Arcana Unleashed), FRAiF, FRHoF, EFA, RHW (Ravenloft),
//   NF (Netheril's Fall), LFL (Lorwyn), ABH (Astarion's Book of Hungers).
// Sisanya yang lolos hanya file bestiary petualangan (HotB, AUD, DrDe-BD).
// TCE & ERLW ikut DIBLOKIR DM -- Artificer tetap ada lewat EFA.
// Kalau DM mengubah blocklist: ganti isi array ini dengan export terbarunya.
// ------------------------------------------------------------------------
const DM_BLOCKLIST_SOURCES = [
  "AAG", "AATM", "AI", "AL", "AWM", "AZfyT", "AitFR-AVT", "AitFR-DN", "AitFR-FCD", "AitFR-ISF",
  "AitFR-THP", "BAM", "BGDIA", "BGG", "BMT", "BQGT", "CM", "CRCotN", "CoA", "CoS",
  "DC", "DD", "DIP", "DMG", "DMTCRG", "DSotDQ", "DitLCoT", "DoD", "DoSI", "EEPC",
  "EET", "EFR", "EGW", "ERLW", "ESK", "FS", "FTD", "GGR", "GoS", "GotSF",
  "HAT-LMI", "HAT-TG", "HBTD", "HF", "HFFotM", "HFStCM", "HftT", "HoL", "HotDQ", "IDRotF",
  "IMR", "JttRC", "KKW", "KftGV", "LK", "LLK", "LMoP", "LR", "LRDT", "LoX",
  "MCV1SC", "MCV2DC", "MCV3MC", "MCV4EC", "MFF", "MGELFT", "MM", "MOT", "MPMM", "MPP",
  "MTF", "MaBJoV", "MisMV1", "NRH-ASS", "NRH-AT", "NRH-AVitW", "NRH-AWoL", "NRH-CoI", "NRH-TCMC", "NRH-TLT",
  "OGA", "OoW", "OotA", "PHB", "PSA", "PSD", "PSI", "PSK", "PSX", "PSZ",
  "PaBTSO", "PaF", "PiP", "PotA", "QftIS", "RMBRE", "RMR", "RoT", "RoTOS", "RtG",
  "SAC", "SADS", "SCAG", "SCC", "SCC-ARiR", "SCC-CK", "SCC-HfMT", "SCC-TMM", "SDW", "SKT",
  "SLW", "SatO", "ScoEE", "Screen", "ScreenDungeonKit", "ScreenSpelljammer", "ScreenWildernessKit", "SjA", "TCE", "TD",
  "TLK", "TTP", "TftYP", "TftYP-AtG", "TftYP-DiT", "TftYP-TFoF", "TftYP-THSoT", "TftYP-TSC", "TftYP-ToH", "TftYP-WPM",
  "ToA", "ToFW", "ToR", "UATheMysticClass", "US", "UtHftLH", "VD", "VEoR", "VGM", "VNotEE",
  "VRGR", "WBtW", "WDH", "WDMM", "WttHC", "XGE", "XMtS"
];

// Case-insensitive: tag 5etools kadang menulis source dengan kapitalisasi lain
// (mis. {@creature X|efa}), jadi bandingkan dalam huruf kecil.
const DM_BLOCKLIST_SET = new Set(DM_BLOCKLIST_SOURCES.map(s => s.toLowerCase()));


function isExcludedSource(sourceCode) {
  if (!sourceCode) return false;
  return DM_BLOCKLIST_SET.has(String(sourceCode).toLowerCase());
}

// Companion / creature (stat block dari data/bestiary)
const BESTIARY_BASE_URL = "https://raw.githubusercontent.com/5etools-mirror-3/5etools-src/main/data/bestiary/";


/* ---- OPTIONAL FEATURES (Eldritch Invocation, Metamagic, Maneuver, ...) ---- */
// Label kode featureType -> nama panjang, disalin dari Parser.OPT_FEATURE_TYPE_TO_FULL
// (js/parser.js milik 5etools) supaya istilahnya persis sama dengan yang pemain lihat
// di 5e.tools. Ini label tampilan, bukan tabel aturan.
const OPT_FEATURE_TYPE_LABELS = {
  "AI": "Artificer Infusion", "ED": "Elemental Discipline", "EI": "Eldritch Invocation",
  "MM": "Metamagic", "MV": "Maneuver", "MV:B": "Maneuver, Battle Master",
  "MV:C2-UA": "Maneuver, Cavalier V2 (UA)", "AS:V1-UA": "Arcane Shot, V1 (UA)",
  "AS:V2-UA": "Arcane Shot, V2 (UA)", "AS": "Arcane Shot", "OTH": "Other",
  "FS:F": "Fighting Style; Fighter", "FS:B": "Fighting Style; Bard",
  "FS:P": "Fighting Style; Paladin", "FS:R": "Fighting Style; Ranger",
  "PB": "Pact Boon", "OR": "Onomancy Resonant", "RN": "Rune Knight Rune",
  "AF": "Alchemical Formula", "TT": "Traveler's Trick", "RP": "Renown Perk"
};


// Label kategori feat, sama dengan Parser.FEAT_CATEGORY_TO_FULL di 5etools.
const FEAT_CATEGORY_LABELS = { O: "Origin", G: "General", FS: "Fighting Style", EB: "Epic Boon", D: "Dragonmark", DG: "Dark Gift" };


// Sebagian besar Species 2024 punya PILIHAN Size (biasanya "Small atau Medium", mis.
// Human/Tiefling/Aasimar/Shifter/dll.) -- lihat data race.size berisi >1 kode.
// Hanya tampil kalau race SAAT INI memang punya >1 opsi; Species dengan size tetap
// (mis. Halfling = Small saja, Goliath = Medium saja) tidak menampilkan dropdown ini.
const SIZE_LABELS = { T: "Tiny", S: "Small", M: "Medium", L: "Large", H: "Huge", G: "Gargantuan" };


// ------------------------------------------------------------------------
// PROFICIENCY TAMBAHAN DARI FITUR CLASS/SUBCLASS.
// Sebagian subclass memberi proficiency armor/senjata/saving throw/skill lewat TEKS
// fiturnya, bukan lewat field `armorProficiencies`/`weaponProficiencies` di data class.
// Contoh nyata (XPHB): College of Valor "Martial Training" (Martial weapon + Medium
// armor + Shield), Battle Smith "Battle Ready" (Martial weapon), Armorer (Heavy armor),
// Artillerist (Martial Ranged), Bladesinger "Training in War and Song" (Melee Martial
// tanpa property 2H/H), Gloom Stalker "Iron Mind" (WIS save), Warrior of Mercy
// "Implements of Mercy" (Insight + Medicine).
// Tanpa ini, AC (bonus Shield), Attack Bonus (Proficiency Bonus), kotak Saving Throw,
// dan kotak Skill di char sheet jadi SALAH.
// ------------------------------------------------------------------------
const ABILITY_FROM_NAME = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };


// Bonus Speed dari fitur yang dimiliki ("Your speed increases by 10 feet ..."), lengkap dengan
// syaratnya: Barbarian Fast Movement (bukan heavy armor), Monk Unarmored Movement (tanpa armor
// & Shield; nilainya naik mengikuti kolom tabel class dgn nama yang sama), Aura of Alacrity.
// Penanda bahwa bonus Speed itu SEMENTARA/bersyarat, bukan bonus tetap yang boleh
// ditulis di kotak Speed char sheet. Dicek di teks SEBELUM & SESUDAH kalimat bonusnya.
const SPEED_ACTIVATION_RE = /\bas a Bonus Action\b|\bas a Magic action\b|\blasts for\b|\bwhile your\b|\bwhile the\b|\bwhen you finish\b|\bat the start of\b|\bfollowing features\b|\bwhich you choose\b|\bfor the duration\b|\bwhen you use\b/i;

const SPEED_TEMPORARY_RE = /until the end of|until you |for 1 minute|for the duration/i;


// ------------------------------------------------------------------------
// SENSES (Darkvision/Blindsight): digabung dari Species + fitur SUBCLASS yang
// benar-benar PERMANEN. Sengaja SELEKTIF, bukan tangkap semua kalimat berisi
// "Darkvision" -- beberapa fitur yang menyebut Darkvision BUKAN bonus otomatis
// buat karaktermu sendiri:
//   - Wild Heart Barbarian "Aspect of the Wilds": PILIH salah satu dari 3 opsi
//     (Darkvision/Climb Speed/Swim Speed), bisa ganti tiap Long Rest.
//   - Wizard Diviner "The Third Eye": aktivasi Bonus Action sementara (sampai
//     Short/Long Rest), salah satu dari beberapa pilihan -- bukan permanen.
//   - Wizard Transmuter "Transmuter's Stone": bonus utk "the bearer" (siapa pun
//     pemegang batunya, belum tentu karaktermu) DAN salah satu dari 3 pilihan.
// Hanya Warrior of Shadow "Darkvision", Gloom Stalker "Umbral Sight", dan Shadow
// Sorcery "Power of Shadow" yang benar-benar "You gain/have Darkvision" tanpa
// syarat pilihan/aktivasi/kepemilikan objek -- itu yang digabung ke sini.
const DARKVISION_CHOICE_OR_TEMP_RE = /as a Bonus Action|as a (?:Magic|Reaction)|The bearer|the stone's bearer|one of the following (?:options|benefits)|lasts until you (?:start|use)/i;


// Berapa kali menyerang dalam SATU Attack action ("Extra Attack" dkk.) -- dibaca dari
// teks fitur ("attack twice/three times/four times instead of once"), bukan hardcode
// per class, supaya Fighter Lv11/20 (Two/Three Extra Attacks) ikut kebaca benar.
const ATTACK_MULTIPLIER_WORDS = { twice: 2, "three times": 3, "four times": 4 };


const WORD_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, a: 1, an: 1 };


// Label ramah utk kode "equipmentType(s)" 5etools -- dipakai ketika paket memberi
// PILIHAN BEBAS 1 jenis alat/instrumen/senjata, bukan item bernama tetap
// (mis. Bard opsi A: "1 alat musik pilihanmu").
const EQUIPMENT_TYPE_LABELS = {
  instrumentMusical: "Musical Instrument", toolArtisan: "Artisan's Tools", toolGaming: "Gaming Set",
  weaponMartial: "Martial Weapon", weaponSimple: "Simple Weapon",
  armorLight: "Light Armor", armorMedium: "Medium Armor", armorHeavy: "Heavy Armor", shield: "Shield"
};


// ------------------------------------------------------------------------
// PERAN SPELL ("spell ini gunanya buat apa") -- dasar saran pemilihan spell di P6.
// Semuanya dibaca dari TAG RESMI 5etools di tiap spell (miscTags/areaTags/
// conditionInflict/damageInflict/savingThrow/spellAttack/damageResist/...), jadi
// tidak ada daftar "spell bagus buat Wizard" yang di-hardcode. Yang berbeda tiap
// class adalah DAFTAR SPELL-nya sendiri, sehingga sarannya otomatis ikut berbeda.
// Arti kode tag: Parser.SP_MISC_TAG_TO_FULL & Parser.SPELL_AREA_TYPE_TO_FULL (js/parser.js).
// ------------------------------------------------------------------------
const SPELL_ROLES = {
  attack:  { icon: "⚔", label: "Serangan",   desc: "Melukai musuh (pakai attack roll atau saving throw + damage). Tiap karakter perlu minimal satu." },
  heal:    { icon: "✚", label: "Penyembuh",  desc: "Memulihkan HP atau memberi Temporary HP. Sangat berharga kalau daftar spell class-mu punya." },
  control: { icon: "🌀", label: "Kontrol",    desc: "Menimpakan kondisi (Charmed, Restrained, Prone, ...) untuk melumpuhkan musuh tanpa harus melukainya." },
  area:    { icon: "💥", label: "Area",       desc: "Mengenai beberapa target sekaligus (Sphere/Cone/Line/Cube atau multi-target). Berguna melawan banyak musuh." },
  defense: { icon: "🛡", label: "Pertahanan", desc: "Melindungi: menaikkan AC, memberi Advantage, atau memberi resistance/immunity." },
  utility: { icon: "🔧", label: "Utility",    desc: "Bukan untuk melukai -- eksplorasi, informasi, sosial, atau menyelesaikan masalah di luar pertarungan." }
};

const SPELL_ROLE_ORDER = ["attack", "heal", "control", "area", "defense", "utility"];

// Bentuk area selain "ST" (Single Target) = kena lebih dari satu sasaran.
const SPELL_AREA_MULTI = ["MT", "C", "N", "Y", "S", "R", "Q", "L", "H", "W", "E"];


// ------------------------------------------------------------------------
// RINGKASAN COMPACT untuk feat / fitur: satu baris yang tetap informatif, dipakai
// sebagai judul yang terlihat walau bagian detailnya sedang dilipat.
// 5etools menamai tiap sub-manfaat di dalam entries (mis. Magic Initiate ->
// "Two Cantrips", "Level 1 Spell", "Spell Change"), dan nama-nama itu jauh lebih
// padat daripada memotong kalimat pertama. Kalau tidak ada sub-nama, baru pakai
// kalimat intinya -- dengan boilerplate "You gain the following benefits." dibuang.
// ------------------------------------------------------------------------
// Nama yang sifatnya meta, bukan efek -- jangan dipakai sebagai ringkasan.
const META_BENEFIT_NAMES = /^(Repeatable|Prerequisite|Special)$/i;


// Bersihkan tag inline 5etools, mis. {@spell Fireball|XPHB} -> "Fireball", {@dc 15} -> "DC 15"
// Tag entitas yang argumen ke-3-nya adalah teks tampilan (alias), mis. {@creature Steel Defender|EFA|defender}
const ALIAS_TAGS = new Set(["spell", "item", "creature", "condition", "variantrule", "action", "skill", "sense",
  "feat", "background", "race", "class", "deity", "status", "hazard", "object", "optfeature", "reward", "vehicle", "trap", "language"]);


/* ==========================================================================
   WIZARD NAVIGATION
   ========================================================================== */
/* ==========================================================================
   RAMAH PEMULA -- glosarium istilah, tooltip ⓘ, panduan per halaman, dan penjelasan
   tiap pilihan di dropdown (hover). Hanya lapisan penjelasan: tidak mengubah perhitungan.
   ========================================================================== */
const GLOSSARY = {
  class: "Class = 'pekerjaan' karaktermu (Fighter, Wizard, dll.). Menentukan Hit Die, keahlian armor/senjata, saving throw, dan fitur yang didapat tiap naik level.",
  level: "Level karakter 1–20. Tiap naik level dapat HP tambahan dan fitur baru. Proficiency Bonus ikut naik di level 5, 9, 13, dan 17.",
  subclass: "Subclass = spesialisasi class (mis. Wizard → Evoker). Dipilih di Level 3 lewat P4 dan memberi fitur tambahan.",
  species: "Species (dulu 'Race') = asal-usul karaktermu (Elf, Dwarf, Human...). Memberi trait bawaan seperti Darkvision, ukuran tubuh, dan kecepatan.",
  lineage: "Sebagian Species punya varian (Lineage/Ancestry/Legacy) yang mengubah 1–2 trait, mis. Elf: Drow/High Elf/Wood Elf. Wajib dipilih kalau muncul.",
  size: "Ukuran tubuh (Small/Medium). Untuk sebagian Species kamu bebas memilih; efeknya kecil di permainan (mis. muat di tempat sempit).",
  background: "Background = latar belakang sebelum berpetualang (Sage, Soldier...). Aturan 2024: memberi 2 skill, 1 feat awal (Origin feat), dan bonus ability score.",
  language: "Semua karakter bisa bahasa Common. Pilih 2 bahasa tambahan — berguna untuk berbicara dengan NPC atau makhluk tertentu.",
  alignment: "Alignment = kompas moral karakter (Lawful–Chaotic, Good–Evil). Tidak mengubah angka apa pun, hanya panduan roleplay.",
  pointbuy: "Point Buy: semua ability mulai dari 8 dan kamu punya 27 poin untuk menaikkannya (maks 15). Skor tinggi makin mahal (14→15 = 2 poin).",
  abilityBonus: "Bonus dari Background (aturan 2024): +2 ke satu ability dan +1 ke ability lain, ATAU +1 ke tiga ability. Atur dengan tombol +/- di kolom ini.",
  modifier: "Modifier = (skor − 10) ÷ 2, dibulatkan ke bawah. Angka inilah yang ditambahkan ke lemparan dadu. Skor 14 → +2, skor 8 → −1.",
  hp: "Hit Points = nyawa karaktermu. Level 1 dapat nilai maksimum Hit Die, level berikutnya nilai rata-rata. Tiap level ditambah modifier CON.",
  hitdice: "Hit Dice = dadu untuk memulihkan HP saat Short Rest. Jumlahnya sama dengan level, jenis dadunya dari class (mis. 5d10 untuk Fighter Lv5).",
  ac: "Armor Class = seberapa sulit kamu dikenai serangan. Musuh harus melempar d20 + bonus serangannya ≥ AC agar kena.",
  initiative: "Initiative = bonus saat melempar d20 untuk menentukan urutan giliran di awal pertarungan. Biasanya sama dengan modifier DEX.",
  proficiency: "Proficiency Bonus = bonus untuk hal yang kamu 'mahiri': skill, saving throw, serangan senjata, dan spell. +2 di Lv1–4, naik tiap 4 level.",
  speed: "Speed = jarak jalan per giliran, dalam feet. 30 ft ≈ 6 kotak di peta grid.",
  passive: "Passive Perception = 10 + bonus Perception. Dipakai DM untuk menentukan apakah kamu menyadari sesuatu tanpa melempar dadu.",
  senses: "Senses tambahan di luar penglihatan normal. Darkvision = bisa melihat dalam gelap (biasanya hitam-putih) sampai jarak tertentu. Blindsight = bisa 'melihat' tanpa mata sampai jarak tertentu, menembus kegelapan/buta. Digabung dari Species dan fitur subclass yang memberinya secara permanen (bukan yang sifatnya pilihan sementara).",
  save: "Saving Throw = lemparan d20 untuk menahan efek (racun, sihir, jebakan). Class memberi proficiency di 2 ability (✔) — bonusnya modifier + Proficiency Bonus.",
  skill: "Skill = kemampuan spesifik (Stealth, Persuasion...). Bonus = modifier ability terkait, ditambah Proficiency Bonus kalau kamu proficient (✔).",
  expertise: "Expertise (★) = Proficiency Bonus dihitung DUA kali untuk skill tersebut.",
  feat: "Feat = kemampuan khusus tambahan. Didapat dari Background (Origin feat), sebagian Species (mis. Human), dan pilihan saat Ability Score Improvement.",
  originFeat: "Origin feat = feat level 1 dari Background. Kalau Background sudah menentukan feat-nya, pilihan ini terkunci otomatis.",
  levelup: "LEVEL UP menaikkan level 1 tingkat. Kalau level baru memberi pilihan wajib (Subclass, feat, dll.), kamu langsung dibawa ke P4.",
  spellmod: "Spellcasting Modifier = modifier ability yang dipakai untuk sihir (INT untuk Wizard, WIS untuk Cleric/Druid, CHA untuk Sorcerer/Warlock/Bard/Paladin).",
  savedc: "Spell Save DC = 8 + Proficiency Bonus + Spellcasting Modifier. Musuh harus melempar saving throw ≥ angka ini untuk menahan spell-mu.",
  spellatk: "Spell Attack Bonus = Proficiency Bonus + Spellcasting Modifier. Ditambahkan ke d20 saat spell butuh serangan (mis. Fire Bolt).",
  prepared: "Prepared = jumlah spell level 1+ yang siap dipakai (sudah dipilih / maksimum). Cantrip tidak dihitung.",
  slots: "Spell Slot = 'energi' untuk merapal spell level 1+. Pulih setelah Long Rest. Cantrip tidak butuh slot.",
  cantrip: "Cantrip = spell level 0, bisa dipakai tanpa batas dan tanpa slot.",
  shield: "Shield menambah +2 AC saat dipegang -- TAPI kalau class-mu tidak mahir Shield, bonus +2 itu tidak berlaku sama sekali (AC-mu tidak bertambah). Monk & Barbarian tanpa armor kehilangan Unarmored Defense kalau memakai Shield.",
  armor: "Light armor: AC + DEX penuh. Medium: AC + DEX (maks +2). Heavy: AC tetap, DEX tidak dihitung. Tanpa armor, beberapa class punya Unarmored Defense.\n\nAturan resmi: aturan TIDAK melarangmu memakai armor yang class-mu tidak mahir, tapi ada penalti berat -- Disadvantage di semua STR/DEX check, saving throw, dan attack roll, DAN kamu tidak bisa merapal spell sama sekali selagi memakainya.",
  weaponProfPenalty: "Aturan TIDAK melarang memakai senjata yang class-mu tidak mahir -- kamu tetap boleh pakai, hanya saja Proficiency Bonus tidak ditambahkan ke Attack Bonus (jadi lebih sering meleset).",
  weapons: "Centang senjata yang dibawa. Tabel serangan di Summary otomatis menghitung bonus serangan dan damage-nya. Senjata yang class-mu tidak mahir tetap bisa dicentang, cuma Attack Bonus-nya lebih kecil (lihat kelompok \"Lainnya\").",
  currency: "1 PP = 10 GP, 1 GP = 10 SP, 1 EP = 5 SP, 1 SP = 10 CP. Harga barang di buku biasanya dalam GP.",
  inventory: "Daftar barang bawaanmu. Isi paket awal otomatis masuk; tambahkan manual kalau dapat barang saat bermain.",
  companion: "Makhluk dari fitur atau spell (Steel Defender, Find Familiar...). Nilai seperti '12 + your Intelligence modifier' sudah dihitung untukmu."
};


const SKILL_INFO = {
  acrobatics: "Tetap seimbang, jungkir balik, dan lolos dari cengkeraman.",
  "animal handling": "Menenangkan atau mengendalikan hewan dan tunggangan.",
  arcana: "Pengetahuan tentang sihir, benda magis, dan dimensi lain.",
  athletics: "Memanjat, melompat, berenang, dan adu kekuatan fisik.",
  deception: "Berbohong dan menyamar dengan meyakinkan.",
  history: "Pengetahuan sejarah, kerajaan, dan peristiwa masa lalu.",
  insight: "Membaca niat dan mendeteksi kebohongan orang lain.",
  intimidation: "Menakut-nakuti atau mengancam.",
  investigation: "Mencari petunjuk dan menarik kesimpulan dari bukti.",
  medicine: "Merawat luka dan mendiagnosis penyakit.",
  nature: "Pengetahuan alam: tumbuhan, hewan, dan cuaca.",
  perception: "Menyadari hal di sekitar (melihat, mendengar, mencium). Skill yang paling sering dipakai.",
  performance: "Menghibur lewat musik, tarian, atau akting.",
  persuasion: "Membujuk dan bernegosiasi dengan baik-baik.",
  religion: "Pengetahuan tentang dewa, ritual, dan makhluk suci maupun terkutuk.",
  "sleight of hand": "Mencopet, menyembunyikan benda kecil, dan trik tangan.",
  stealth: "Bergerak diam-diam dan bersembunyi.",
  survival: "Melacak jejak, berburu, dan bertahan hidup di alam liar."
};


const ABILITY_INFO = {
  str: "Strength (STR): kekuatan fisik — serangan melee, Athletics, daya angkut.",
  dex: "Dexterity (DEX): kelincahan — AC, Initiative, serangan ranged/finesse, Stealth.",
  con: "Constitution (CON): daya tahan — menambah HP tiap level dan menjaga Concentration spell.",
  int: "Intelligence (INT): kecerdasan — sihir Wizard/Artificer, Arcana, Investigation.",
  wis: "Wisdom (WIS): kepekaan — sihir Cleric/Druid/Ranger, Perception, Insight.",
  cha: "Charisma (CHA): karisma — sihir Bard/Sorcerer/Warlock/Paladin, Persuasion."
};


const ALIGNMENT_INFO = {
  LG: "Menjunjung aturan dan kehormatan sambil menolong sesama (mis. ksatria sejati).",
  NG: "Berbuat baik tanpa terlalu terikat aturan.",
  CG: "Bebas, melawan penindasan, dan berhati baik (mis. Robin Hood).",
  LN: "Setia pada hukum atau kode pribadi, netral soal baik-jahat.",
  TN: "Seimbang, tidak memihak ekstrem mana pun.",
  CN: "Mengikuti kata hati dan sangat menghargai kebebasan.",
  LE: "Memakai aturan untuk kepentingan dan kekuasaan diri sendiri.",
  NE: "Mementingkan diri sendiri tanpa peduli aturan maupun orang lain.",
  CE: "Kejam dan merusak demi keinginan sendiri."
};


const LANGUAGE_INFO = {
  Common: "Bahasa umum yang dipakai hampir semua penduduk.", Dwarvish: "Bahasa para Dwarf.", Elvish: "Bahasa para Elf.",
  Giant: "Bahasa raksasa (Giant, Goliath, Ogre).", Gnomish: "Bahasa para Gnome.", Goblin: "Bahasa Goblin, Hobgoblin, dan Bugbear.",
  Halfling: "Bahasa para Halfling.", Orc: "Bahasa para Orc.", Abyssal: "Bahasa demon dari Abyss.", Celestial: "Bahasa makhluk surgawi.",
  Draconic: "Bahasa naga dan Dragonborn; banyak dipakai dalam tulisan sihir.", "Deep Speech": "Bahasa makhluk aneh dari Far Realm.",
  Infernal: "Bahasa devil dari Nine Hells.", Primordial: "Bahasa makhluk elemental.", Sylvan: "Bahasa makhluk Feywild (fairy, dryad).",
  Undercommon: "Bahasa dagang dunia bawah tanah (Underdark)."
};


const STEP_TIPS = {
  1: ["Isi nama, lalu pilih Class — ini yang paling menentukan gaya bermainmu.", "Pilih Species (dan Lineage/Size kalau muncul pilihannya).", "Pilih Background: otomatis memberi 2 skill, 1 feat, dan bonus ability.", "Tiap kali kamu memilih sesuatu, penjelasannya langsung muncul sebagai teks di bawah dropdown-nya — jadi tidak perlu hover (penting di HP).", "Tap ikon ⓘ untuk penjelasan istilah."],
  2: ["Naikkan ability terpenting class-mu dulu (lihat 'Ability utama' di bawah pilihan Class).", "Pakai tombol +/- di kolom Bonus untuk membagi bonus dari Background.", "Belum yakin? Taruh 15 di ability utama dan 14 di CON supaya HP tebal."],
  3: ["Isi slot skill dari Class (dan Species kalau ada). Skill yang sudah dimiliki dari sumber lain otomatis ditandai \"(sudah diambil)\" dan tidak bisa dipilih lagi -- jadi tidak akan pernah dobel.", "Opsi berlabel ★ = disarankan, karena memakai Ability Utama class-mu.", "Perception, Stealth, dan Insight termasuk skill yang paling sering dipakai.", "Skill yang dipilih langsung dijelaskan di bawah dropdown-nya; arahkan kursor ke baris tabel untuk rincian bonusnya."],
  4: ["Kotak berbingkai oranye = pilihan wajib yang belum diisi.", "Subclass muncul di Level 3. Tekan LEVEL UP di P1 untuk naik level.", "Arahkan kursor ke NAMA FITUR (bergaris putus-putus) untuk membaca efek fitur itu, dan ke label di sebelah kiri dropdown untuk tahu jenis pilihannya.", "Begitu sebuah pilihan diambil, efek lengkapnya tampil sebagai teks di bawah dropdown-nya — termasuk Eldritch Invocation, Metamagic, Maneuver, feat, subclass, dan daftar spell. Tidak perlu hover.", "Pilihan berlabel \"⚠ syarat Level N\" belum memenuhi syarat di level sekarang; tetap ditampilkan supaya kamu tahu apa yang menunggu di level berikutnya."],
  5: ["Klik '+ Tambah paket' untuk dapat uang dan barang awal sekaligus (masuk ke Inventory).", "Baru pilih armor & senjata yang benar-benar dipakai. Kelompok \"✓ Direkomendasikan\" = class-mu mahir; \"⚠ Lainnya\" tetap boleh dipilih, cuma efeknya lebih lemah -- ini bukan aturan yang melarang, cuma saran.", "Centang Shield kalau dipakai -- tanpa Armor Training Shield, +2 AC-nya tidak berlaku."],
  6: ["Cantrip bisa dipakai terus tanpa slot; spell level 1+ memakai Spell Slot.", "Tiap level spell punya baris 💡 Saran sendiri: peran yang ADA di daftar spell class-mu tapi belum kamu punya. Jadi Cleric disarankan ambil ✚ Penyembuh, Wizard tidak -- sarannya ikut class, bukan daftar seragam.", "Ikon peran di depan nama spell: ⚔ Serangan · ✚ Penyembuh · 🌀 Kontrol · 💥 Area · 🛡 Pertahanan · 🔧 Utility.", "Spell berlabel ★ dan ada di grup \"★ Disarankan\" = mengisi peran yang belum kamu punya. Begitu perannya terisi, tandanya hilang sendiri.", "Spell yang sudah otomatis kamu punya (dari fitur/feat) ditandai \"(sudah kamu punya)\" dan tidak bisa dipilih lagi di slot lain -- percuma, tidak menambah manfaat.", "Spell yang sudah dipilih langsung menampilkan ringkasan efeknya di bawah baris itu; teks penuh + perannya ada di Summary.", "Kalau class-mu bukan spellcaster, halaman ini boleh dilewati."],
  7: ["Halaman ini contekan untuk mengisi char sheet: Core Stats, Saving Throw, Skill, Spellcasting, dan tabel serangan.", "Tap ⓘ untuk tahu arti dan rincian tiap angka.", "Kartu 🏅 Feats dan Buku Catatan dilipat supaya ringkas — baris abu-abu sudah memberi isinya sekilas, tap judulnya untuk teks lengkap.", "Jangan lupa EXPORT untuk menyimpan karaktermu."]
};
