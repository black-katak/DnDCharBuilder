/**
 * Ilustrasi: satu gambar per KELOMPOK, bukan per opsi.
 * Urutan pencarian untuk setiap entitas:
 *   1. gambar khusus   assets/illustrations/<jenis>-<nama>.jpg   (opsional, untuk favorit)
 *   2. gambar kelompok assets/illustrations/<kelompok>.jpg
 *   3. emblem cukil kayu yang digambar CSS (selalu ada)
 * Daftar file yang dicari ada di docs/illustrations.md.
 */
import { esc, slug } from "./util.js";

const BASE = "../assets/illustrations/";

const SPECIES_GROUPS = [
  ["species-goblinoid", /goblin|bugbear|boggart/i],
  ["species-orc", /\borc|half-orc|mag'har/i],
  ["species-dragon", /dragon|kobold|dracthyr/i],
  ["species-construct", /warforged|autognome|mechagnome|earthen|construct|plasmoid/i],
  ["species-undead", /dhampir|reborn|hexblood|forsaken|undead|san'layn/i],
  ["species-aquatic", /triton|locathah|grung|sea elf|merfolk|water genasi/i],
  ["species-planar", /tiefling|aasimar|genasi|gith|draenei|flamekin|astral/i],
  ["species-giantkin", /goliath|firbolg|giant|troll|tauren/i],
  ["species-beastfolk", /tabaxi|leonin|kenku|aarakocra|tortle|owlin|harengon|lizardfolk|loxodon|minotaur|centaur|hadozee|thri-kreen|giff|worgen|pandaren|vulpera|shifter|kalashtar|simic/i],
  ["species-fey", /fairy|faerie|satyr|changeling|eladrin|elfling|fey/i],
  ["species-elf", /elf|drow|shadar/i],
  ["species-dwarf", /dwarf|duergar/i],
  ["species-halfling", /halfling|kender/i],
  ["species-gnome", /gnome/i],
  ["species-human", /human|kul tiran|gilnean/i],
];

const BACKGROUND_THEMES = [
  ["background-military", /soldier|guard|knight|mercenar|veteran|warrior|militia|legion|watch|gladiator|marine/i],
  ["background-criminal", /criminal|spy|charlatan|urchin|smuggler|thief|gang|cutpurse|operative|rogue/i],
  ["background-faith", /acolyte|priest|pilgrim|cultist|faith|temple|cloister|luxon|zealot/i],
  ["background-scholar", /sage|scholar|scribe|archaeolog|investigator|academ|student|clerk|lorehold|quandrix|witherbloom|silverquill|prismari|cobalt|archivist|researcher/i],
  ["background-noble", /noble|courtier|aristocrat|heir|ambassador|envoy/i],
  ["background-sailor", /sailor|pirate|ship|fisher|mariner|harbor|astral drifter/i],
  ["background-entertainer", /entertainer|performer|clown|carnival|minstrel|celebrity/i],
  ["background-artisan", /artisan|guild|merchant|crafter|smith|tinker|inventor/i],
  ["background-wanderer", /wanderer|outlander|hermit|nomad|guide|travel|explorer|feylost|haunted|exile|hunter|ranger/i],
  ["background-commoner", /farmer|folk hero|laborer|villager|innkeeper|commoner|urchin/i],
];

function backgroundTheme(b) {
  for (const [key, re] of BACKGROUND_THEMES) if (re.test(b.name)) return key;
  const sk = new Set(b.proficiencies?.skills || []);
  if (sk.has("religion")) return "background-faith";
  if (sk.has("stealth") || sk.has("sleight of hand") || sk.has("deception")) return "background-criminal";
  if (sk.has("arcana") || sk.has("history")) return "background-scholar";
  if (sk.has("athletics") || sk.has("intimidation")) return "background-military";
  if (sk.has("performance")) return "background-entertainer";
  if (sk.has("persuasion")) return "background-noble";
  if (sk.has("survival") || sk.has("nature")) return "background-wanderer";
  return "background-commoner";
}

function weaponGroup(w) {
  const n = w.name.toLowerCase();
  if (/pistol|rifle|musket|gun|laser|revolver/.test(n)) return "weapon-firearm";
  if (/bow|crossbow|sling|dart|blowgun/.test(n)) return "weapon-ranged";
  if (/axe/.test(n)) return "weapon-axe";
  if (/spear|pike|glaive|halberd|trident|lance|javelin|yklwa|hoopak/.test(n)) return "weapon-polearm";
  if (/hammer|mace|club|flail|maul|morningstar|staff|pick|whip|ball/.test(n)) return "weapon-bludgeon";
  return "weapon-blade";
}

function gearGroup(it) {
  const t = it.type || "";
  if (/pack$/i.test(it.name)) return "gear-pack";
  if (/artisan|tool/i.test(t)) return "gear-tools";
  if (/instrument/i.test(t)) return "gear-instrument";
  if (/gaming/i.test(t)) return "gear-gaming";
  if (/ammunition/i.test(t)) return "gear-ammo";
  if (/focus/i.test(t)) return "gear-focus";
  if (/treasure|trade/i.test(t)) return "gear-treasure";
  if (/mount|tack/i.test(t)) return "gear-mount";
  if (/vehicle/i.test(t)) return "gear-vehicle";
  if (/food/i.test(t)) return "gear-food";
  return "gear-general";
}

function magicGroup(it) {
  const t = (it.type || "").toLowerCase();
  for (const k of ["potion", "ring", "wand", "rod", "staff", "scroll"]) if (t.includes(k)) return `magic-${k}`;
  if (/weapon/.test(t)) return "magic-weapon";
  if (/armor|shield/.test(t)) return "magic-armor";
  return "magic-wondrous";
}

/** Daftar nama file (tanpa ekstensi) yang dicoba, dari paling khusus. */
export function artChain(kind, e) {
  if (!e) return [];
  const own = `${kind}-${slug(e.name)}`;
  switch (kind) {
    case "class": {
      const base = e.reskinOf?.[0]?.split("|")[0];
      return base ? [own, `class-${slug(base)}`] : [own];
    }
    case "species": {
      const g = SPECIES_GROUPS.find(([, re]) => re.test(e.name));
      return [own, g ? g[0] : "species-other"];
    }
    case "background":
      return [own, backgroundTheme(e)];
    case "item":
      if (e.category === "armor") return [own, `armor-${e.armorType}`];
      if (e.category === "weapon") return [own, weaponGroup(e)];
      if (e.category === "magic") return [own, magicGroup(e)];
      return [own, gearGroup(e)];
    case "feat":
      return [own, `feat-${slug(e.category)}`];
    default:
      return [own];
  }
}

function initials(name) {
  const words = String(name || "?").replace(/\(.*?\)/g, "").trim().split(/\s+/);
  return (words.length > 1 ? words[0][0] + words[1][0] : words[0].slice(0, 2)).toUpperCase();
}

/**
 * Bingkai ilustrasi. Emblem selalu dirender di bawah; <img> menutupinya kalau file ada.
 * size: "sm" (kartu), "lg" (kartu terpilih), "banner".
 */
export function art(kind, e, size = "sm", label = "") {
  const chain = Array.isArray(kind) ? kind : artChain(kind, e);
  const [first, ...rest] = chain.map((n) => BASE + n + ".jpg");
  const name = e?.name || label;
  const img = first
    ? `<img src="${esc(first)}" data-next="${esc(rest.join(","))}" alt="" loading="lazy" onerror="artNext(this)">`
    : "";
  return `<div class="art art-${size}" aria-hidden="true">
    <div class="emblem"><span>${esc(initials(name))}</span></div>${img}</div>`;
}

export function bannerArt(stepId) {
  return art([`banner-${stepId}`], null, "banner", "");
}

window.artNext = (img) => {
  const next = (img.dataset.next || "").split(",").filter(Boolean);
  if (!next.length) {
    const banner = img.closest(".art-banner");
    (banner || img).remove(); // banner tanpa gambar: hilangkan saja, emblem hanya untuk kartu
    return;
  }
  img.dataset.next = next.slice(1).join(",");
  img.src = next[0];
};
