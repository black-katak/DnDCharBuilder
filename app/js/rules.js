/** Semua angka turunan karakter level 1 (aturan 2024). Murni: tidak menyentuh DOM. */
import { ABIL, modOf, titleCase } from "./util.js";

export const STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
export const POINT_COST = { 8: 0, 9: 1, 10: 2, 11: 3, 12: 4, 13: 5, 14: 7, 15: 9 };
export const POINT_BUDGET = 27;
export const ALIGNMENTS = [
  "Lawful Good", "Neutral Good", "Chaotic Good",
  "Lawful Neutral", "Neutral", "Chaotic Neutral",
  "Lawful Evil", "Neutral Evil", "Chaotic Evil",
];

export function baseScores(s) {
  const out = {};
  for (const a of ABIL) {
    if (s.scoreMethod === "standard") out[a] = s.standard[a];
    else if (s.scoreMethod === "pointbuy") out[a] = s.pointbuy[a];
    else {
      const i = s.rolled.assign[a];
      out[a] = i == null ? null : s.rolled.values[i]?.total ?? null;
    }
  }
  return out;
}

export function pointsSpent(s) {
  return ABIL.reduce((sum, a) => sum + POINT_COST[s.pointbuy[a]], 0);
}

/** Opsi kenaikan skor dari background; background lama tanpa data -> bebas keenam skor. */
export function abilityOptions(bg) {
  if (bg?.abilityOptions?.length) {
    const from = bg.abilityOptions[0].from;
    return { from, free: false };
  }
  return { from: ABIL, free: true };
}

export function backgroundBonus(s, bg) {
  const bonus = Object.fromEntries(ABIL.map((a) => [a, 0]));
  if (!bg) return { bonus, complete: false };
  const { from } = abilityOptions(bg);
  const b = s.bgAbility;
  if (b.mode === "21") {
    if (b.plus2 && from.includes(b.plus2)) bonus[b.plus2] += 2;
    if (b.plus1 && from.includes(b.plus1) && b.plus1 !== b.plus2) bonus[b.plus1] += 1;
    return { bonus, complete: !!(b.plus2 && b.plus1 && b.plus1 !== b.plus2) };
  }
  const three = (b.three || []).filter((a) => from.includes(a));
  three.forEach((a) => (bonus[a] += 1));
  return { bonus, complete: three.length === Math.min(3, from.length) };
}

function chosenEquipment(cls, bg, s) {
  const pick = (choices, key) => {
    const slot = choices?.[0];
    if (!slot) return null;
    return slot.find((o) => o.key === key) || slot[0];
  };
  return [pick(cls?.startingEquipment, s.equipClass), pick(bg?.startingEquipment, s.equipBackground)].filter(Boolean);
}

function armorClass(d, cls) {
  const ab = d.abilities;
  const dex = ab.dex.mod;
  const isBarbarian = /barbarian/i.test(cls?.name || "") || cls?.reskinOf?.some((r) => r.startsWith("barbarian"));
  const unarmored = cls?.features.some((f) => f.level === 1 && f.name === "Unarmored Defense");
  const options = [{ value: 10 + dex, note: "Tanpa armor (10 + DEX)", shield: true }];
  if (unarmored) {
    options.push(isBarbarian
      ? { value: 10 + dex + ab.con.mod, note: "Unarmored Defense (10 + DEX + CON)", shield: true }
      : { value: 10 + dex + ab.wis.mod, note: "Unarmored Defense (10 + DEX + WIS)", shield: false });
  }
  let shield = 0;
  for (const it of d.items) {
    const a = it.data;
    if (a?.category !== "armor") continue;
    if (a.armorType === "shield") {
      shield = Math.max(shield, a.ac || 2);
      continue;
    }
    const value = a.armorType === "light" ? a.ac + dex : a.armorType === "medium" ? a.ac + Math.min(dex, 2) : a.ac;
    options.push({ value, note: a.name, shield: true });
  }
  return options
    .map((o) => (o.shield && shield ? { value: o.value + shield, note: `${o.note} + Shield` } : o))
    .reduce((best, o) => (o.value > best.value ? o : best));
}

export function compute(s, data) {
  const cls = data.idx.class.get(s.classId) || null;
  const bg = data.idx.background.get(s.backgroundId) || null;
  const sp = data.idx.species.get(s.speciesId) || null;
  const variant = sp?.variants.find((v) => v.id === s.speciesVariant) || null;
  const feat = bg?.originFeat ? data.idx.feat.get(bg.originFeat) || null : null;
  const pb = 2;

  const base = baseScores(s);
  const { bonus, complete: bonusComplete } = backgroundBonus(s, bg);
  const abilities = {};
  for (const a of ABIL) {
    const total = base[a] == null ? null : Math.min(20, base[a] + bonus[a]);
    abilities[a] = { base: base[a], bonus: bonus[a], total, mod: total == null ? 0 : modOf(total) };
  }
  const scoresReady = ABIL.every((a) => base[a] != null);

  // Proficiency
  const skillProf = new Set([
    ...s.classSkills,
    ...(bg?.proficiencies.skills || []),
    ...(sp?.proficiencies.skills || []),
    ...s.speciesSkills,
  ].map((x) => x.toLowerCase()));
  const saves = new Set(cls?.savingThrows || []);
  const skills = data.skills.map((sk) => {
    const key = sk.name.toLowerCase();
    const prof = skillProf.has(key);
    return { name: sk.name, ability: sk.ability, prof, mod: abilities[sk.ability].mod + (prof ? pb : 0) };
  });
  const saveList = ABIL.map((a) => ({ ability: a, prof: saves.has(a), mod: abilities[a].mod + (saves.has(a) ? pb : 0) }));

  // Perlengkapan
  const equipment = chosenEquipment(cls, bg, s);
  const items = [];
  let gp = 0;
  for (const opt of equipment) {
    gp += opt.gp || 0;
    for (const it of opt.items) items.push({ ...it, data: data.idx.item.get(it.ref) || null });
  }

  const d = { cls, bg, sp, variant, feat, pb, abilities, scoresReady, bonusComplete, skills, saves: saveList, items, gp };

  // Angka utama
  const conMod = abilities.con.mod;
  let hpBonus = 0;
  if (feat && /^tough\|/.test(feat.id)) hpBonus += 2;
  if (sp && /dwarf/i.test(sp.name) && !sp.legacy) hpBonus += 1;
  d.hp = cls ? Math.max(1, cls.hitDie + conMod + hpBonus) : null;
  d.ac = armorClass(d, cls);
  const speed = variant?.overrides?.speed ?? sp?.speed;
  d.speed = speed ? (typeof speed === "number" ? speed : speed.walk ?? 30) : null;
  d.size = s.speciesSize || sp?.size?.[0] || null;
  d.initiative = abilities.dex.mod + (feat && /^alert\|/.test(feat.id) ? pb : 0);
  d.passivePerception = 10 + (skills.find((x) => x.name === "Perception")?.mod ?? 0);

  // Bahasa & alat
  d.languages = ["Common", ...s.languages.filter(Boolean)];
  d.tools = [...(bg?.proficiencies.tools || []).map(titleCase), ...s.bgToolChoices.filter(Boolean),
    ...(cls?.proficiencies.tools || [])];
  d.armorProf = cls?.proficiencies.armor || [];
  d.weaponProf = cls?.proficiencies.weapons || [];

  // Sihir & pilihan level 1
  d.spellAbility = cls?.spellcastingAbility || null;
  if (d.spellAbility) {
    const m = abilities[d.spellAbility].mod;
    d.spellDC = 8 + pb + m;
    d.spellAttack = pb + m;
  }
  d.counts = {
    cantrips: cls?.cantripsByLevel?.[0] || 0,
    spells: cls?.preparedSpellsByLevel?.[0] || 0,
    masteries: cls?.weaponMasteryProgression?.["1"] || cls?.weaponMasteryProgression?.[1] || 0,
    classSkills: cls?.proficiencies.skillChoices?.[0]?.count || 0,
  };
  d.needsFightingStyle = !!cls?.features.some((f) => f.level === 1 && f.name === "Fighting Style");
  d.level1Features = cls ? cls.features.filter((f) => f.level <= 1) : [];
  return d;
}

/** Status per langkah untuk segel di roller atas. */
export function stepStatus(stepId, s, d) {
  switch (stepId) {
    case "aturan":
      return "done";
    case "kelas":
      return d.cls && s.classSkills.length === d.counts.classSkills ? "done" : "todo";
    case "asal-usul": {
      const toolNeed = d.bg?.proficiencies.toolChoices?.length || 0;
      const spNeed = d.sp?.proficiencies.skillChoices?.[0]?.count || 0;
      const ok = d.bg && d.sp && s.languages.every(Boolean) &&
        s.bgToolChoices.filter(Boolean).length >= toolNeed && s.speciesSkills.length >= spNeed &&
        (!d.sp || d.sp.size.length < 2 || s.speciesSize);
      return ok ? "done" : "todo";
    }
    case "skor":
      return d.scoresReady && d.bonusComplete ? "done" : "todo";
    case "fitur": {
      const ok = s.cantrips.length === d.counts.cantrips && s.spells.length === d.counts.spells &&
        s.masteries.length === d.counts.masteries && (!d.needsFightingStyle || s.fightingStyle);
      return d.cls && ok ? "done" : "todo";
    }
    case "identitas":
      return s.identity.name.trim() ? "done" : "todo";
    default:
      return "todo";
  }
}
