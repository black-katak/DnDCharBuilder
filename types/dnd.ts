/**
 * Skema bundle data D&D 2024 yang dihasilkan tools/build-data.py
 * (output: src/data/dnd2024.json).
 *
 * Aturan umum:
 * - `id` selalu "nama|sumber" huruf kecil, contoh "fireball|xphb". Sama dengan format
 *   referensi di data mentah, jadi id bisa dipakai langsung untuk mencari silang.
 * - Semua teks sudah bersih dari tag {@...}.
 * - `legacy: true` = konten aturan 2014 yang dipakai di meja 2024; frontend menerapkan
 *   aturan konversi (lihat docs/data-pipeline.md, tahap 4).
 */

export type Ability = "str" | "dex" | "con" | "int" | "wis" | "cha";

// ---------- Blok teks ----------

export type Block =
  | { t: "p"; text: string }
  | { t: "list"; items: string[] }
  | { t: "table"; caption?: string; head: string[]; rows: string[][] }
  | { t: "section"; name: string; blocks: Block[] };

// ---------- Dasar ----------

export interface SourceBook {
  code: string; // "XPHB"
  name: string; // "Player's Handbook (2024)"
  group?: string; // "core", "supplement", "setting", ...
  published?: string; // "2024-09-17"
}

export interface Entity {
  id: string;
  name: string;
  source: string; // kode buku, kunci ke Bundle.sources
  page?: number;
  srd52?: boolean; // termasuk SRD 5.2 (CC-BY-4.0)
  legacy?: boolean; // konten era 2014
}

/** Pilihan "pilih N dari daftar". `from: "any"` = bebas dari semua opsi. */
export interface Choice<T = string> {
  count: number;
  from: T[] | "any";
  /** Kalau from = "any": jenis yang boleh dipilih, contoh "gaming set", "artisan's tools". */
  kind?: string;
}

export interface Proficiencies {
  skills: string[];
  skillChoices: Choice[];
  tools: string[];
  toolChoices: Choice[];
  languages: string[];
  languageChoices: Choice[];
  armor: string[];
  weapons: string[];
}

export interface EquipmentItem {
  ref?: string; // id item, contoh "greataxe|xphb"
  name: string;
  quantity: number;
}

/** Satu paket perlengkapan: opsi "A", "B", ... atau "_" (selalu didapat). */
export interface EquipmentOption {
  key: string;
  items: EquipmentItem[];
  gp: number; // uang tunai dalam gp
  special: string[]; // entri bebas seperti "a trinket"
}

/** Satu slot pilihan perlengkapan (pemain memilih satu option). */
export type EquipmentChoice = EquipmentOption[];

// ---------- Kelas ----------

export interface Feature {
  name: string;
  level: number;
  source: string;
  blocks: Block[];
  /** Kelas: penanda level saat subkelas memberi fitur. */
  gainSubclassFeature?: boolean;
  /** Subkelas lama: level asli sebelum disesuaikan ke jadwal 2024. */
  originalLevel?: number;
}

export interface ClassTable {
  title?: string;
  head: string[];
  /** rows[i] = baris untuk level i+1 */
  rows: string[][];
}

export interface Class extends Entity {
  hitDie: number; // 12 untuk d12
  primaryAbility: Ability[][]; // [[str]] atau [[str],[dex]] = salah satu
  savingThrows: Ability[];
  proficiencies: Proficiencies;
  weaponMasteryProgression?: Record<number, number>; // level -> jumlah senjata
  spellcastingAbility?: Ability;
  casterProgression?: "full" | "1/2" | "1/3" | "pact" | "artificer";
  cantripsByLevel?: number[]; // index 0 = level 1
  preparedSpellsByLevel?: number[];
  startingEquipment: EquipmentChoice[];
  multiclassing?: {
    requirements?: Record<string, number> | { or: Record<string, number>[] };
    proficienciesGained?: Partial<Proficiencies>;
  };
  tables: ClassTable[];
  features: Feature[];
  subclassTitle: string;
  subclassLevel: number; // aturan 2024: 3
  subclassIds: string[];
  reskinOf?: string[]; // kelas homebrew yang meminjam kelas lain
}

export interface Subclass extends Entity {
  shortName: string;
  classId: string; // id kelas 2024 yang dipakai
  className: string;
  features: Feature[];
  /** Mantra selalu disiapkan / daftar diperluas, per level kelas. */
  alwaysPrepared?: Record<number, string[]>;
  expandedSpells?: Record<number, string[]>;
  spellcastingAbility?: Ability;
  casterProgression?: "full" | "1/2" | "1/3" | "pact";
}

// ---------- Asal-usul ----------

export interface AbilityOption {
  /** Bobot kenaikan, contoh [2,1] atau [1,1,1]. */
  weights: number[];
  from: Ability[];
}

export interface Background extends Entity {
  /** Kosong pada background lama -> frontend pakai aturan konversi 2024. */
  abilityOptions: AbilityOption[];
  originFeat?: string; // id feat
  proficiencies: Proficiencies;
  startingEquipment: EquipmentChoice[];
  blocks: Block[];
}

export interface SpeciesVariant {
  id: string;
  name: string; // contoh "Dragonborn (Black)" atau nama subrace
  source: string;
  overrides: Partial<Pick<Species, "resist" | "darkvision" | "speed">>;
  blocks: Block[];
}

export interface Species extends Entity {
  size: ("T" | "S" | "M" | "L" | "H" | "G")[];
  speed: Record<string, number>; // { walk: 30, fly: 30 }
  darkvision?: number;
  creatureTypes: string[];
  resist: (string | Choice)[];
  proficiencies: Proficiencies;
  /** Bonus skor dari buku lama: disimpan, tapi diabaikan di aturan 2024. */
  legacyAbility?: unknown;
  traits: Block[];
  variants: SpeciesVariant[];
}

// ---------- Feat ----------

export type FeatCategory =
  | "Origin"
  | "General"
  | "Fighting Style"
  | "Epic Boon"
  | "Dragonmark"
  | "Dark Gift"
  | "Other";

export interface Feat extends Entity {
  category: FeatCategory;
  prerequisite: string[]; // ringkasan teks, contoh ["Level 4+", "Strength 13+"]
  minLevel?: number;
  repeatable: boolean;
  abilityIncrease?: { count: number; amount: number; from: Ability[] }[];
  blocks: Block[];
}

// ---------- Mantra ----------

export interface Spell extends Entity {
  level: number; // 0 = cantrip
  school: string;
  castingTime: string;
  range: string;
  components: string;
  material?: string;
  duration: string;
  concentration: boolean;
  ritual: boolean;
  classes: string[]; // nama kelas, kosong kalau peta mantra tidak tersedia
  damageTypes: string[];
  savingThrows: string[];
  blocks: Block[];
  higherLevels: Block[];
}

// ---------- Item ----------

export type ItemCategory = "armor" | "weapon" | "gear" | "magic";

export interface ItemBase extends Entity {
  category: ItemCategory;
  type: string; // nama tipe, contoh "Heavy Armor", "Potion"
  rarity?: string;
  attunement?: string | true;
  weight?: number; // lb
  valueGp?: number;
  blocks: Block[];
}

export interface Armor extends ItemBase {
  category: "armor";
  armorType: "light" | "medium" | "heavy" | "shield";
  ac: number;
  strength?: number;
  stealthDisadvantage: boolean;
}

export interface Weapon extends ItemBase {
  category: "weapon";
  weaponCategory: "simple" | "martial";
  ranged: boolean;
  damage?: string; // "1d8"
  versatileDamage?: string;
  damageType?: string;
  properties: string[];
  mastery: string[]; // nama Weapon Mastery
  range?: string; // "80/320"
}

export interface Gear extends ItemBase {
  category: "gear";
}

export interface MagicItem extends ItemBase {
  category: "magic";
  baseItem?: string; // id item dasar, contoh "longsword|xphb"
  groupItems?: string[]; // untuk grup seperti "Armor of Resistance"
}

export type Item = Armor | Weapon | Gear | MagicItem;

export interface WeaponMastery {
  name: string;
  source: string;
  blocks: Block[];
}

// ---------- Lainnya ----------

export interface OptionalFeature extends Entity {
  featureType: string[]; // "EI" (Eldritch Invocation), "MM" (Metamagic), dst.
  prerequisite: string[];
  blocks: Block[];
}

export interface Language extends Entity {
  type?: string; // "standard" | "rare" | ...
  script?: string;
}

export interface Skill {
  name: string;
  ability: Ability;
}

// ---------- Bundle ----------

export interface Bundle {
  meta: {
    generatedAt: string;
    rules: "2024";
    counts: Record<string, number>;
    warnings: string[];
    spellClassMap: "lookup" | "missing";
  };
  sources: Record<string, SourceBook>;
  classes: Class[];
  subclasses: Subclass[];
  backgrounds: Background[];
  species: Species[];
  feats: Feat[];
  spells: Spell[];
  items: {
    armor: Armor[];
    weapons: Weapon[];
    gear: Gear[];
    magic: MagicItem[];
  };
  weaponMasteries: WeaponMastery[];
  optionalFeatures: OptionalFeature[];
  languages: Language[];
  skills: Skill[];
  /** nama kelas -> id mantra; untuk filter di langkah mantra. */
  spellsByClass: Record<string, string[]>;
}
