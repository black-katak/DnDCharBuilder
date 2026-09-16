// --------------------------------------------------------------------------
// 20-rules-engine.js -- MESIN ATURAN D&D (kalkulator murni)
// Semua fungsi bertipe getX/isX/computeX yang menurunkan nilai dari characterState + data
// repository: AC, Speed, HP, Saving Throw, Skill, proficiency dari fitur subclass, saran
// spell, dst. TIDAK ADA akses DOM di sini -- views tinggal memanggil & menampilkan.
// OCP: banyak detektor di sini data-driven lewat tabel (SPELL_ROLES, dll di constants.js)
// supaya nambah konten baru tidak perlu mengubah logika.
// --------------------------------------------------------------------------


// Skill yang "disarankan" buat pemula: ability-nya sama dengan Ability Utama Class-mu
// (data-driven dari classDataMap[...].primary, bukan daftar hardcode per class).
function getSuggestedSkillKeys() {
  const cls = classDataMap[characterState.class];
  const abilities = cls && cls.primary ? cls.primary.toLowerCase().split("/").map(s => s.trim()) : [];
  return new Set(SKILLS.filter(s => abilities.includes(s.ability)).map(s => s.key));
}


// Kumpulan semua skill yang sudah dimiliki karakter, dari semua sumber.
// Setara `compPris[]` di AideDD (di sana 0/1/2; di sini kita pakai daftar proficient).
//
// DI-MEMO PER RENDER: fungsi ini dipanggil ~60x dalam SATU refreshAll() -- sekali per
// fitur lewat getFeatureChoiceSpecs() (bagian Expertise), plus sekali per slot pilihan
// di P4, plus tabel skill. Hasilnya pasti sama sepanjang satu render, jadi dihitung
// sekali saja. Cache dibuang di awal refreshAll() (lihat `renderGeneration`), dan
// SEMUA perubahan state di app ini berakhir di refreshAll(), jadi tidak pernah basi.
let renderGeneration = 0;

let _takenSkillsCache = { gen: -1, value: null };

function getAllTakenSkills() {
  if (_takenSkillsCache.gen === renderGeneration) return _takenSkillsCache.value;
  const value = computeAllTakenSkills();
  _takenSkillsCache = { gen: renderGeneration, value };
  return value;
}


function computeAllTakenSkills() {
  const bg = backgroundDataMap[characterState.background];
  const race = raceDataMap[characterState.race];
  // Sebagian species memberi skill TETAP (bukan pilihan) -> ikut dihitung proficient.
  const speciesFixed = parseSkillChoice(race && race.raw ? race.raw.skillProficiencies : null).fixed;
  const cls = classDataMap[characterState.class];
  return [
    ...characterState.choices.classSkills.filter(Boolean),
    ...characterState.choices.speciesSkills.filter(Boolean),
    ...speciesFixed,
    ...((cls && cls.skillsFixed) || []),
    ...((bg && bg.skills) || []),
    ...getFeatGrantedSkills(),  // mis. dari feat "Skilled"
    // Skill TETAP dari fitur subclass (mis. Warrior of Mercy "Implements of Mercy" ->
    // Insight + Medicine; Arcane Archer Lore -> Arcana + Nature).
    ...getFeatureProficiencyGrants().skills.flatMap(g => g.keys),
    ...Object.values(characterState.choices.levelChoices)   // dari fitur class/subclass (mis. Otherworldly Glamour)
      .filter(v => typeof v === "string" && v.startsWith("skill:")).map(v => v.slice(6))
  ];
}


// ------------------------------------------------------------------------
// Sub-pilihan dinamis dari Class Feature (mis. Fighting Style, Metamagic).
// Alih-alih hardcode per-class, kita SCAN entries fitur: kalau ada struktur
// {type:"list", items:[{name:"Archery",...}, {name:"Defense",...}, ...]} --
// yaitu daftar opsi bernama -- otomatis dijadikan dropdown pilihan.
// ------------------------------------------------------------------------
function extractFeatureSubOptions(entries) {
  let found = null;
  function walk(node) {
    if (found) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node && typeof node === "object") {
      if (node.type === "list" && Array.isArray(node.items) && node.items.length > 1
        && node.items.every(it => it && typeof it === "object" && it.name)) {
        // Ikut bawa isi tiap opsi, bukan cuma namanya -- dipakai untuk tooltip penjelasan.
        found = node.items.map(it => ({ name: it.name, entries: it.entries !== undefined ? it.entries : it.entry }));
        return;
      }
      if (node.entries !== undefined) walk(node.entries);
    }
  }
  walk(entries);
  return found;
}


// Cari teks tertentu di dalam struktur "entries" bersarang (dipakai buat
// mendeteksi fitur yang menunjuk ke kategori Feat tertentu, mis. Fighting Style).
function entriesContainsText(node, regex) {
  if (node == null) return false;
  if (typeof node === "string") return regex.test(node);
  if (Array.isArray(node)) return node.some(n => entriesContainsText(n, regex));
  if (typeof node === "object") {
    if (entriesContainsText(node.entries, regex)) return true;
    if (entriesContainsText(node.entry, regex)) return true;
    if (entriesContainsText(node.items, regex)) return true;
  }
  return false;
}


// ------------------------------------------------------------------------
// Tentukan slot pilihan yang dibutuhkan sebuah Class Feature.
// Mengembalikan { kind, options[] } atau null kalau fitur itu tidak butuh pilihan.
// Semuanya DIDETEKSI DARI DATA (nama fitur + isi entries), bukan hardcode per class.
// ------------------------------------------------------------------------
// Syarat (prerequisite) optional feature 5etools -> satu baris ringkas buat pemula.
// Bentuk data yang dipakai buku 2024: { level, spell[], optionalfeature[], otherSummary }.
// Beberapa entri dalam array = pilihan "ATAU" (cukup salah satu terpenuhi).
function formatOptFeaturePrereq(prereq) {
  if (!Array.isArray(prereq) || !prereq.length) return "";
  return prereq.map(p => {
    if (!p || typeof p !== "object") return "";
    const bits = [];
    if (p.level) {
      const lv = typeof p.level === "object" ? p.level.level : p.level;
      const clsName = typeof p.level === "object" && p.level.class ? p.level.class.name : "";
      if (lv) bits.push(`Level ${lv}${clsName ? ` ${clsName}` : ""}`);
    }
    if (Array.isArray(p.spell)) {
      const sp = p.spell.map(s => typeof s === "string" ? cleanTagText(String(s).split("#")[0].split("|")[0])
        : cleanTagText(s.entrySummary || s.entry || "")).filter(Boolean);
      if (sp.length) bits.push(`punya ${sp.join(" / ")}`);
    }
    if (Array.isArray(p.optionalfeature)) {
      // Ref-nya lowercase ("pact of the blade|xphb") -> pakai nama asli dari datanya,
      // bukan titleCase (yang bikin "Pact Of The Blade").
      const of = p.optionalfeature.map(x => {
        const found = findOptionalFeature(x);
        return found ? found.name : titleCase(String(x).split("|")[0]);
      }).filter(Boolean);
      if (of.length) bits.push(`sudah ambil ${of.join(" / ")}`);
    }
    if (p.otherSummary) bits.push(cleanTagText(p.otherSummary.entrySummary || p.otherSummary.entry || String(p.otherSummary)));
    if (p.other) bits.push(cleanTagText(String(p.other)));
    return bits.join(", ");
  }).filter(Boolean).join(" ATAU ");
}


// Level class minimum dari prerequisite (0 = tanpa syarat level). Kalau ada beberapa
// entri "ATAU", ambil yang paling ringan supaya tidak salah menandai.
function getOptFeatureMinLevel(prereq) {
  if (!Array.isArray(prereq) || !prereq.length) return 0;
  const levels = prereq.map(p => {
    if (!p || !p.level) return 0;
    return (typeof p.level === "object" ? p.level.level : p.level) || 0;
  });
  return levels.length ? Math.min(...levels) : 0;
}


// Penjelasan lengkap satu OPSI fitur class (blok {type:"options"} atau daftar opsi
// bernama di dalam entries): nama + kategori (mis. Eldritch Invocation) + syarat +
// isi efeknya. Isi optional feature tidak ada di file class, jadi dilengkapi dari
// optionalfeatures.json lewat findOptionalFeature().
// Di-cache karena dipanggil untuk SETIAP opsi di SETIAP refreshAll() (Warlock Lv20 =
// 28 invocation, Battle Master = 20 maneuver). Objek pilihannya dibangun sekali saat
// load, jadi WeakMap aman & presisi; input berupa string di-cache per nama.
const featureChoiceTipCache = new WeakMap();

const featureChoiceTipByName = {};

function featureChoiceTip(choice) {
  if (!choice) return "";
  if (typeof choice === "object") {
    if (featureChoiceTipCache.has(choice)) return featureChoiceTipCache.get(choice);
  } else if (featureChoiceTipByName[choice] !== undefined) {
    return featureChoiceTipByName[choice];
  }
  const text = buildFeatureChoiceTip(choice);
  if (typeof choice === "object") featureChoiceTipCache.set(choice, text);
  else featureChoiceTipByName[choice] = text;
  return text;
}

function buildFeatureChoiceTip(choice) {
  const name = typeof choice === "string" ? choice : choice.name;
  const obj = typeof choice === "string" ? {} : choice;
  const of = findOptionalFeature(name);
  const types = (obj.optFeatureType || (of && of.featureType) || []).map(t => OPT_FEATURE_TYPE_LABELS[t] || t);
  const prereq = formatOptFeaturePrereq(obj.prerequisite || (of && of.prerequisite));
  const body = flattenEntriesToText(obj.entries !== undefined && obj.entries !== null ? obj.entries : (of && of.entries)).slice(0, 700);
  const lines = [`${name}${types.length ? ` [${types.join(", ")}]` : ""}`];
  if (prereq) lines.push(`Syarat: ${prereq}`);
  lines.push("", body || "(Detail opsi ini belum tersedia di data 5e.tools.)");
  return lines.join("\n");
}


// Slot pilihan yang dibutuhkan sebuah fitur (bisa lebih dari satu), dideteksi dari DATA:
// blok "options", nama fitur (ASI/Epic Boon/Subclass), dan pola teks resmi
// (Expertise, pilihan skill, Fighting Style feat).
function getFeatureChoiceSpecs(feature) {
  const featsByCategory = (prefix) => Object.entries(featDataMap)
    .filter(([, meta]) => (meta.category || "").startsWith(prefix))
    .map(([name]) => ({ v: name, t: name, title: formatFeatTooltip(name) }))
    .sort((a, b) => a.t.localeCompare(b.t));
  const base = `${feature.level}::${feature.name}`;
  const skillLabel = k => (SKILLS.find(s => s.key === k) || { label: titleCase(k) }).label;
  const raw = flatEntriesRaw(feature.entries);
  const specs = [];

  // 0) Blok "options" resmi (Divine Order, Primal Order, Elemental Fury, ...)
  (feature.optionGroups || []).forEach((g, gi) => {
    for (let i = 0; i < g.count; i++) {
      specs.push({ key: `${base}::opt${gi}::${i}`, kind: g.count > 1 ? `Pilihan ${i + 1}` : "Pilihan",
        options: g.choices.map(c => {
          // Sebagian opsi punya syarat level (mis. Eldritch Invocation "Level 5 Warlock").
          // Ditandai, bukan dihilangkan -- pemain tetap lihat apa yang menunggu di depan.
          const need = getOptFeatureMinLevel(c.prerequisite);
          return { v: c.name, t: c.name, title: featureChoiceTip(c),
            note: need > characterState.level ? ` (⚠ syarat Level ${need})` : "" };
        }) });
    }
  });

  // 1) ASI -> General feat, 2) Epic Boon, 3) Subclass, 4) Fighting Style feat
  if (/^ability score improvement$/i.test(feature.name)) {
    specs.push({ key: base, kind: "General feat", options: featsByCategory("G") });
  } else if (/epic boon/i.test(feature.name)) {
    specs.push({ key: base, kind: "Epic Boon feat", options: featsByCategory("EB") });
  } else if (/subclass$/i.test(feature.name)) { // "Wizard Subclass" -- bukan "Subclass Feature"
    const cls = classDataMap[characterState.class];
    specs.push({ key: base, kind: "Subclass", options: ((cls && cls.subclasses) || []).map(n => ({ v: n, t: n })) });
  } else if (/fighting style feat/i.test(raw)) {
    specs.push({ key: base, kind: "Fighting Style feat", options: featsByCategory("FS") });
  }

  // 5) Expertise (Rogue/Bard "in two of your skill proficiencies", Ranger "Choose one of your
  //    skill proficiencies with which you lack Expertise", Wizard Scholar "Choose one of the following skills")
  const proficient = new Set(getAllTakenSkills());
  let expCount = 0, expPool = null;
  const mExp = raw.match(/Expertise[^}]*\} in (one|two|three|four) (?:more )?of your skill proficiencies/i)
    || raw.match(/Choose (one|two|three) of your skill proficiencies with which you lack/i);
  if (mExp) expCount = WORD_NUM[mExp[1].toLowerCase()];
  const mScholar = raw.match(/Choose (one|two) of the following skills in which you have proficiency:([^.]*)\./i);
  if (mScholar && /Expertise/i.test(raw)) {
    expCount = WORD_NUM[mScholar[1].toLowerCase()];
    expPool = [...mScholar[2].matchAll(/\{@skill ([^|}]+)/g)].map(x => x[1].toLowerCase());
  }
  // "You have Expertise in those two skills" (Blessings of Knowledge) = Expertise
  // MENGIKUTI skill yang dipilih di fitur ini, bukan pilihan terpisah -> lihat
  // getFeatureExpertiseSkills(); jadi tidak menambah slot di sini.
  if (/Expertise[^}]*\} in (?:those|these) (?:one|two|three) skills/i.test(raw)) expCount = 0;
  for (let i = 0; i < expCount; i++) {
    specs.push({ key: `${base}::exp::${i}`, kind: expCount > 1 ? `Expertise ${i + 1}` : "Expertise",
      options: (expPool || SKILLS.map(s => s.key)).map(k => ({ v: `exp:${k}`, t: skillLabel(k), disabled: !proficient.has(k) })) });
  }

  // 6) Proficiency skill dari fitur subclass. Beberapa bentuk kalimat resmi (XPHB):
  //    a. "proficiency in one of the following skills of your choice: X, Y, Z."
  //    b. "... and in two of the following skills of your choice: ..."  (Blessings of Knowledge)
  //    c. "choose one of the following skills: ... You have proficiency in that skill." (Primal Lore)
  //    d. "proficiency in one skill of your choice from the skills available to Fighters at level 1"
  //    e. "proficiency with three skills of your choice."               (College of Lore)
  //    f. "proficiency in the Arcana skill or one skill of your choice from the skills
  //        available to Clerics at level 1"                             (Student of Arcana)
  const clsForSkills = classDataMap[characterState.class];
  const classSkillPool = (clsForSkills && clsForSkills.skillChoice && clsForSkills.skillChoice.from) || [];
  const pushSkillSlots = (n, pool) => {
    if (!n || !pool.length) return;
    for (let i = 0; i < n; i++) specs.push({ key: `${base}::skill::${i}`,
      kind: n > 1 ? `Skill Proficiency ${i + 1}` : "Skill Proficiency",
      options: pool.map(k => ({ v: `skill:${k}`, t: skillLabel(k) })) });
  };
  const mSkill = raw.match(/(?:proficiency in|and in) (one|two|three) of (?:the following|these) skills of your choice:([^.]*)\./i);
  const mChoose = raw.match(/choose (one|two|three) of the following skills:([^.]*)\./i);
  const mAnySkill = raw.match(/proficiency (?:with|in) (one|two|three) skills of your choice/i);
  const mNamedOrChoice = raw.match(/proficiency in the \{@skill ([^|}]+)[^}]*\} skill or one skill of your choice from the skills available to \w+ at level 1/i);
  if (mSkill) {
    pushSkillSlots(WORD_NUM[mSkill[1].toLowerCase()], [...mSkill[2].matchAll(/\{@skill ([^|}]+)/g)].map(x => x[1].toLowerCase()));
  } else if (mChoose && /proficiency in that skill/i.test(raw)) {
    pushSkillSlots(WORD_NUM[mChoose[1].toLowerCase()], [...mChoose[2].matchAll(/\{@skill ([^|}]+)/g)].map(x => x[1].toLowerCase()));
  } else if (mNamedOrChoice) {
    // Skill yang disebut namanya IKUT jadi opsi (boleh ambil yang itu, atau ganti).
    const named = mNamedOrChoice[1].toLowerCase();
    pushSkillSlots(1, [...new Set([named, ...classSkillPool])]);
  } else if (/proficiency in one skill of your choice from the skills available to \w+ at level 1/i.test(raw)) {
    pushSkillSlots(1, classSkillPool);
  } else if (mAnySkill) {
    pushSkillSlots(WORD_NUM[mAnySkill[1].toLowerCase()], SKILLS.map(s => s.key));
  }

  // 6b) Saving throw dari fitur yang ability-nya SUDAH proficient -> aturannya kasih
  //     ganti ("you instead gain proficiency in Intelligence or Charisma saving throws").
  //     Slot ini hanya muncul kalau benar-benar bentrok, biar tidak bikin bingung.
  getFeatureProficiencyGrants().saves
    .filter(g => g.label === feature.name && g.level === feature.level && g.alternatives.length)
    .forEach(g => {
      const classSaves = new Set(((clsForSkills && clsForSkills.savingThrows) || []).map(s => s.toLowerCase()));
      // "sudah punya" bisa dari class ATAU dari feat (mis. Resilient)
      const featSaves = new Set();
      getActiveFeatNames().forEach(fn => (featDataMap[fn].savingThrowProficiencies || []).forEach(entry =>
        Object.entries(entry).forEach(([k, v]) => { if (v === true) featSaves.add(k); })));
      Object.entries(characterState.choices.featOptions).forEach(([, val]) => {
        if (typeof val === "string" && val.startsWith("ability:")) featSaves.add(val.slice(8));
      });
      const already = k => classSaves.has(k) || featSaves.has(k);
      if (!already(g.ability)) return; // tidak bentrok -> tidak perlu memilih
      const pool = g.alternatives.filter(a => !already(a));
      if (pool.length) specs.push({ key: `${base}::save::0`, kind: "Saving Throw (pengganti)",
        options: pool.map(a => ({ v: `save:${a}`, t: (ABILITIES.find(x => x.key === a) || { label: a }).label,
          title: `Kamu sudah proficient ${g.ability.toUpperCase()} saving throw dari class, jadi fitur ${g.label} memberi ganti ke ability lain.` })) });
    });

  // 6c) Cantrip dari LUAR daftar class-mu yang harus DIPILIH, bukan otomatis:
  //     "You learn two Wizard cantrips of your choice" (Arcana Domain Cleric),
  //     "one cantrip from the Druid spell list"        (College of the Moon Bard).
  //     Dicocokkan ke teks BERSIH karena 5etools menulis nama class-nya di dalam tag
  //     {@filter Wizard cantrips|spells|level=0|class=Wizard}.
  const clean = cleanTagText(raw);
  const mClassCantrips = clean.match(/learn (one|two|three) (\w+) cantrips? of your choice/i)
    || clean.match(/(one|two|three) cantrips? from the (\w+) spell list/i);
  if (mClassCantrips) {
    const n = WORD_NUM[mClassCantrips[1].toLowerCase()];
    const srcClass = titleCase(mClassCantrips[2]);
    const pool = (classSpellsByLevel[srcClass] || {})[0] || [];
    for (let i = 0; i < n; i++) {
      specs.push({ key: `${base}::spell::${i}`, kind: n > 1 ? `Cantrip ${srcClass} ${i + 1}` : `Cantrip ${srcClass}`,
        options: pool.map(nm => ({ v: `spell:${nm}`, t: nm })) });
    }
  }

  // 7) Daftar spell subclass yang dipilih salah satu (Circle of the Land Spells, Vestige Spells)
  const curSub = ((classDataMap[characterState.class] || {}).subclassData || {})[characterState.subclass];
  const listChoice = getSubclassSpellListChoice(curSub);
  if (listChoice && listChoice.feature.name === feature.name && listChoice.feature.level === feature.level) {
    specs.push({ key: listChoice.key, kind: listChoice.named ? "Daftar spell" : "Spell (pilih 1)",
      options: (listChoice.groups || []).map((g, i) => {
        const nm = spellGroupName(g, i);
        return { v: nm, t: nm, title: describeSpellGroup(g, nm) };
      }) });
  }

  // 8) Fallback: daftar opsi bernama di dalam entries
  if (specs.length === 0) {
    const listOptions = extractFeatureSubOptions(feature.entries);
    if (listOptions && listOptions.length) specs.push({ key: base, kind: "Pilihan fitur",
      options: listOptions.map(o => ({ v: o.name, t: o.name, title: featureChoiceTip(o) })) });
  }
  return specs;
}


// Penjelasan JENIS slot pilihan di P4 -- supaya pemula tahu "Metamagic" atau
// "Daftar spell" itu sebetulnya apa, bukan cuma label yang tiba-tiba muncul.
function levelChoiceKindTip(kind) {
  const k = String(kind || "");
  if (/^Subclass$/i.test(k)) return GLOSSARY.subclass;
  if (/^Expertise/i.test(k)) return `${GLOSSARY.expertise}\nHanya skill yang sudah proficient yang bisa dipilih di sini.`;
  if (/^Skill Proficiency$/i.test(k)) return GLOSSARY.skill;
  if (/General feat$/i.test(k)) return `${GLOSSARY.feat}\n\nGeneral feat = feat umum yang boleh diambil saat Ability Score Improvement (Lv 4, 8, 12, 16, 19).`;
  if (/Epic Boon feat$/i.test(k)) return "Epic Boon = feat super kuat khusus level 19. Biasanya menaikkan satu ability di atas 20.";
  if (/Fighting Style feat$/i.test(k)) return "Fighting Style = gaya bertarung (Archery, Defense, Great Weapon Fighting...). Di aturan 2024 bentuknya feat khusus kategori Fighting Style.";
  if (/^Daftar spell$/i.test(k)) return "Fitur ini memberi spell otomatis, tapi kamu harus memilih SATU daftar/tema dulu (mis. Circle of the Land: Arctic/Forest/Swamp...). Arahkan kursor ke tiap pilihan untuk melihat spell apa saja yang didapat.";
  return "Pilihan dari fitur class/subclass ini. Arahkan kursor ke tiap pilihan untuk melihat efek lengkapnya.";
}


// Penjelasan isi/efek sebuah class feature -> tooltip di nama fitur (P4).
const featureEffectTipCache = {};

function featureEffectTip(feature, origin) {
  const key = `${origin || ""}|${feature.level}|${feature.name}`;
  if (featureEffectTipCache[key] !== undefined) return featureEffectTipCache[key];
  const body = flattenEntriesToText(feature.entries).slice(0, 800);
  const head = `${feature.name} — Level ${feature.level}${origin ? ` (dari subclass ${origin})` : " (fitur class)"}`;
  return (featureEffectTipCache[key] = `${head}\n\n${body || "(Teks fitur ini tidak tersedia di data 5e.tools.)"}`);
}


// Hitung berapa slot pilihan level yang masih kosong (untuk notifikasi).
function countPendingLevelChoices() {
  const cls = classDataMap[characterState.class];
  if (!cls || !cls.features) return 0;
  const sub = (cls.subclassData || {})[characterState.subclass];
  const feats = [...cls.features, ...((sub && sub.features) || [])].filter(f => f.level <= characterState.level);
  let pending = 0;
  feats.forEach(f => getFeatureChoiceSpecs(f).forEach(spec => {
    if (spec.options.length > 0 && !characterState.choices.levelChoices[spec.key]) pending++;
  }));
  return pending;
}


// ------------------------------------------------------------------------
// Slot pilihan milik FEAT, dibaca langsung dari data feat 5etools:
//   skillToolLanguageProficiencies: [{choose:[{from:["anySkill","anyTool"],count:3}]}] -> Skilled
//   skillProficiencies: [{any:1}] + expertise: [{anyProficientSkill:1}]                -> Skill Expert
//   toolProficiencies: [{anyMusicalInstrument:3}]                                      -> Musician
//   ability: [{choose:{from:[...],amount:1}}]                                          -> Resilient
//   additionalSpells: [...]                                                            -> Magic Initiate
// Sebelumnya HANYA Magic Initiate yang ditangani (hardcode), sehingga feat seperti
// "Skilled" tampak tidak memberi apa pun padahal menambah 3 proficiency.
// ------------------------------------------------------------------------
function getFeatChoiceSpecs(featName) {
  const meta = featDataMap[featName];
  if (!meta) return [];
  const specs = [];
  const allSkills = SKILLS.map(s => s.key);
  const skillLabel = k => (SKILLS.find(s => s.key === k) || { label: titleCase(k) }).label;

  const pushSlots = (count, label, options) => {
    for (let i = 0; i < count; i++) {
      specs.push({ key: `${featName}::${label}::${i}`, label: count > 1 ? `${label} ${i + 1}` : label, options });
    }
  };

  // 1) Gabungan skill/tool/language (Skilled)
  (meta.skillToolLanguageProficiencies || []).forEach(entry => {
    (entry.choose || []).forEach(ch => {
      const opts = [];
      (ch.from || []).forEach(src => {
        if (src === "anySkill") opts.push(...allSkills.map(k => ({ v: `skill:${k}`, t: `Skill — ${skillLabel(k)}` })));
        else if (src === "anyTool") opts.push(...toolItemList.map(n => ({ v: `tool:${n}`, t: `Tool — ${n}` })));
        else if (src === "anyLanguage") opts.push(...LANGUAGES.map(l => ({ v: `lang:${l}`, t: `Language — ${l}` })));
      });
      if (opts.length) pushSlots(ch.count || 1, "Skill / Tool / Language", opts);
    });
  });

  // 2) Skill proficiency (mis. Skill Expert: any 1)
  (meta.skillProficiencies || []).forEach(entry => {
    const ch = parseSkillChoice([entry]);
    if (ch.count > 0) pushSlots(ch.count, "Skill Proficiency", ch.from.map(k => ({ v: `skill:${k}`, t: skillLabel(k) })));
  });

  // 3) Expertise -- hanya skill yang sudah proficient
  (meta.expertise || []).forEach(entry => {
    Object.entries(entry).forEach(([k, n]) => {
      const count = typeof n === "number" ? n : 1;
      const pool = (k === "anyProficientSkill") ? [...new Set(getAllTakenSkills())] : allSkills;
      if (pool.length) pushSlots(count, "Expertise", pool.map(s => ({ v: `exp:${s}`, t: skillLabel(s) })));
    });
  });

  // 4) Tool proficiency (Musician: 3 alat musik)
  (meta.toolProficiencies || []).forEach(entry => {
    Object.entries(entry).forEach(([k, n]) => {
      const count = typeof n === "number" ? n : 1;
      const pool = (k === "anyMusicalInstrument") ? instrumentItemList : toolItemList;
      if (pool.length) pushSlots(count, k === "anyMusicalInstrument" ? "Alat Musik" : "Tool", pool.map(x => ({ v: `tool:${x}`, t: x })));
    });
  });

  // 5) Bonus ability (Resilient, ASI, dll.)
  (meta.ability || []).forEach(entry => {
    if (entry.choose && Array.isArray(entry.choose.from)) {
      const amount = entry.choose.amount || 1;
      pushSlots(entry.choose.count || 1, `Ability +${amount}`,
        entry.choose.from.map(a => ({ v: `ability:${a}`, t: a.toUpperCase() })));
    }
  });

  // 6) Spell bawaan feat -- Magic Initiate DAN sejenisnya (Arcane Artist/Eloquence/
  //    Infiltrator/dll. dari AU, Blessed Warrior, Aberrant Dragonmark, Fey-Touched,
  //    Shadow-Touched, Ritual Caster, Boon of Magic School Mastery, dst.):
  //    - Entri BERNAMA (mis. Magic Initiate: Cleric/Druid/Wizard) -> pilih 1 "versi" dulu.
  //    - Di dalam versi terpilih: {choose:"level=X[;Y]|class=A[;B]|school=C[;D]", count:N} =
  //      pilih N spell yang cocok (lihat resolveFeatSpellChoosePool -- class/school BOLEH
  //      tidak ada sama sekali, level & school BOLEH multi-value dipisah ";").
  //    - Key ber-angka di luar "choose" (mis. Ritual Caster: "1","5","9"...) = LEVEL KARAKTER
  //      minimum, bukan level spell -- di-skip kalau karakter belum sampai level itu.
  //    - ability string biasa/"inherit" = tetap (tidak perlu slot, lihat getFeatSpellAbility);
  //      {choose:[...]} atau "inherit" TANPA class casting = perlu slot pilihan.
  if (Array.isArray(meta.additionalSpells) && meta.additionalSpells.length) {
    const chosenEntry = getActiveFeatSpellEntry(featName);
    if (meta.additionalSpells.length > 1 && meta.additionalSpells.every(v => v.name)) {
      specs.push({ key: `${featName}::list`, label: "Daftar spell", options: meta.additionalSpells.map(v => ({ v: v.name, t: v.name })) });
    }
    if (chosenEntry && chosenEntry.ability) {
      const ab = chosenEntry.ability;
      const needsChoice = (ab && typeof ab === "object" && Array.isArray(ab.choose))
        || (ab === "inherit" && !getCasterInfo());
      if (needsChoice) {
        const opts = ab === "inherit" ? ["int", "wis", "cha"] : ab.choose;
        specs.push({ key: `${featName}::spellAbility`, label: "Spellcasting Ability",
          options: opts.map(a => ({ v: `ability:${a}`, t: a.toUpperCase() })) });
      }
    }
    if (chosenEntry) {
      ["known", "prepared", "innate"].forEach(kind => {
        const byLevel = chosenEntry[kind];
        if (byLevel === undefined) return;
        const process = node => {
          if (node == null || typeof node !== "object") return; // string biasa = spell TETAP, sudah ditangani getFeatFixedSpellNames()
          if (Array.isArray(node)) { node.forEach(process); return; }
          if (node.choose !== undefined) {
            const pool = resolveFeatSpellChoosePool(node.choose);
            const lvlLabel = (String(node.choose).match(/level=(\d)/) || [])[1];
            pushSlots(node.count || 1, lvlLabel === "0" || lvlLabel === undefined ? "Cantrip" : `Spell Level ${lvlLabel}`,
              pool.map(n => ({ v: `spell:${n}`, t: n })));
            return;
          }
          Object.values(node).forEach(process);
        };
        // Key angka di level TERATAS ("1","5","9",...) = gerbang level karakter (Ritual Caster);
        // key lain ("_", "will", "daily", "1e", dst.) selalu diproses.
        if (typeof byLevel === "object" && !Array.isArray(byLevel) && byLevel.choose === undefined) {
          Object.entries(byLevel).forEach(([key, val]) => {
            const charLvl = parseInt(key, 10);
            if (Number.isFinite(charLvl) && String(charLvl) === key && charLvl > characterState.level) return;
            process(val);
          });
        } else {
          process(byLevel);
        }
      });
    }
  }

  return specs;
}


// Cari daftar spell yang cocok dgn 1 struktur {choose:"level=X[;Y]|class=A[;B]|school=C[;D]"}
// dari additionalSpells feat. "class" & "school" BOLEH tidak ada (berarti tidak difilter --
// mis. Boon of Magic School Mastery/Vampire Touched cuma pakai level+school, tanpa class
// tertentu, jadi dicari langsung dari SEMUA spell yang termuat). "components & miscellaneous=ritual"
// = filter tambahan khusus Ritual Caster (spell.meta.ritual).
function resolveFeatSpellChoosePool(chooseStr) {
  const parts = {};
  String(chooseStr).split("|").forEach(seg => { const [k, v] = seg.split("="); parts[k] = v; });
  const levels = (parts.level !== undefined ? parts.level.split(";") : ["0"]).map(n => parseInt(n, 10)).filter(Number.isFinite);
  const classes = (parts.class || "").split(";").filter(Boolean);
  const schools = (parts.school || "").split(";").filter(Boolean);
  const ritualOnly = parts["components & miscellaneous"] === "ritual";
  const matches = sp => levels.includes(sp.level)
    && (!schools.length || schools.includes(sp.school))
    && (!ritualOnly || !!(sp.meta && sp.meta.ritual));

  const pool = new Set();
  if (classes.length) {
    classes.forEach(cn => {
      const key = Object.keys(classSpellsByLevel).find(k => k.toLowerCase() === cn.toLowerCase());
      if (!key) return;
      levels.forEach(lvl => (classSpellsByLevel[key][lvl] || []).forEach(n => {
        const sp = spellsByName[n.toLowerCase()];
        if (sp && matches(sp)) pool.add(sp.name);
      }));
    });
  } else {
    Object.values(spellsByName).forEach(sp => { if (matches(sp)) pool.add(sp.name); });
  }
  return [...pool].sort((a, b) => a.localeCompare(b));
}


// Feat yang punya additionalSpells bisa punya beberapa "versi" bernama (mis. Magic
// Initiate: Cleric/Druid/Wizard) -- ini versi yang SEDANG dipakai, setelah pilihan
// pemain (kalau ada >1 versi) atau versi satu-satunya (kalau cuma 1).
function getActiveFeatSpellEntry(featName) {
  const meta = featDataMap[featName];
  if (!meta || !Array.isArray(meta.additionalSpells) || !meta.additionalSpells.length) return null;
  const versions = meta.additionalSpells;
  if (versions.length > 1 && versions.every(v => v.name)) {
    const chosenName = characterState.choices.featOptions[`${featName}::list`] || versions[0].name;
    return versions.find(v => v.name === chosenName) || versions[0];
  }
  return versions[0];
}


// Ability spellcasting utk 1 feat (kode 2 huruf: int/wis/cha) -- tetap dari data,
// "inherit" (pakai ability spellcasting class-mu kalau sudah caster; kalau belum,
// perlu dipilih -- lihat getFeatChoiceSpecs), atau hasil pilihan pemain kalau feat
// itu punya {ability:{choose:[...]}}.
function getFeatSpellAbility(featName) {
  const entry = getActiveFeatSpellEntry(featName);
  if (!entry || !entry.ability) return null;
  if (entry.ability === "inherit") {
    const caster = getCasterInfo();
    if (caster && caster.spellcastingAbility) return caster.spellcastingAbility;
    const picked = characterState.choices.featOptions[`${featName}::spellAbility`];
    return (picked && picked.startsWith("ability:")) ? picked.slice(8) : "int";
  }
  if (typeof entry.ability === "string") return entry.ability;
  const picked = characterState.choices.featOptions[`${featName}::spellAbility`];
  if (picked && picked.startsWith("ability:")) return picked.slice(8);
  return (entry.ability.choose && entry.ability.choose[0]) || null;
}


// Spell TETAP (bukan pilihan pemain) dari feat aktif -- mis. feat "Arcane Artist" (AU)
// otomatis dapat cantrip Minor Illusion begitu diambil, tanpa perlu memilih apa pun.
function getFeatFixedSpellNames(featName) {
  const entry = getActiveFeatSpellEntry(featName);
  if (!entry) return [];
  const names = [];
  ["known", "prepared", "innate"].forEach(kind => {
    if (entry[kind] === undefined) return;
    // String biasa "nama|src" = tetap; {choose:...} tidak match pola ini (aman diabaikan
    // di sini -- itu ditangani sebagai slot pilihan oleh getFeatChoiceSpecs()).
    JSON.stringify(entry[kind]).replace(/"([^"|]+)\|[a-z]+(?:#c)?"/gi, (m, nm) => { names.push(nm); return m; });
  });
  return [...new Set(names)];
}


// Semua feat AKTIF yang punya spellcasting (tetap ATAU sudah dipilih pemain), dikelompokkan
// per feat -- dipakai buat kartu "Spellcasting" tambahan di Summary & tabel Weapons/Damage
// Cantrips, supaya non-caster (mis. Fighter + Magic Initiate) tetap kelihatan DC/Attack-nya.
function getActiveFeatNames() {
  return [...new Set([
    characterState.choices.feat, characterState.choices.speciesFeat,
    ...Object.values(characterState.choices.levelChoices)
  ].filter(v => v && featDataMap[v]))];
}


function getFeatSpellcastingSources() {
  return getActiveFeatNames().map(featName => {
    const ability = getFeatSpellAbility(featName);
    if (!ability) return null;
    const fixed = getFeatFixedSpellNames(featName);
    const chosen = Object.entries(characterState.choices.featOptions)
      .filter(([k, v]) => k.startsWith(`${featName}::`) && typeof v === "string" && v.startsWith("spell:"))
      .map(([, v]) => v.slice(6));
    const spells = [...new Set([...fixed, ...chosen])];
    if (!spells.length) return null;
    return { featName, ability, spells };
  }).filter(Boolean);
}


// Skill tambahan hasil pilihan FEAT (mis. Skilled) -> ikut dihitung proficient
function getFeatGrantedSkills() {
  return Object.values(characterState.choices.featOptions)
    .filter(v => typeof v === "string" && v.startsWith("skill:"))
    .map(v => v.slice(6));
}


// Skill yang dapat Expertise dari feat
function getFeatExpertiseSkills() {
  // Expertise dari feat (Skill Expert) + dari fitur class (Expertise Rogue/Bard, Scholar, Deft Explorer)
  return [...Object.values(characterState.choices.featOptions), ...Object.values(characterState.choices.levelChoices)]
    .filter(v => typeof v === "string" && v.startsWith("exp:"))
    .map(v => v.slice(4))
    .concat(getFeatureExpertiseSkills());
}


// Fitur yang bilang "You have Expertise in those two skills" (mis. Knowledge Domain
// "Blessings of Knowledge") -> Expertise-nya MENGIKUTI skill yang dipilih di fitur itu,
// bukan pilihan terpisah. Jadi dibaca dari slot "<level>::<nama fitur>::skill::N".
function getFeatureExpertiseSkills() {
  const out = [];
  getOwnedFeaturesUpToLevel().forEach(f => {
    if (!/Expertise[^}]*\} in (?:those|these) (?:one|two|three) skills/i.test(flatEntriesRaw(f.entries))) return;
    const prefix = `${f.level}::${f.name}::skill::`;
    Object.entries(characterState.choices.levelChoices).forEach(([k, v]) => {
      if (k.startsWith(prefix) && typeof v === "string" && v.startsWith("skill:")) out.push(v.slice(6));
    });
  });
  return out;
}


// Total bonus ability = bonus Species (raceDataMap) + bonus Background.
// Background: kalau formatnya "eligible" (pilihan pemain), ambil dari
// characterState.choices.backgroundAbilityAssign; kalau "fixedBonus" (jarang,
// data non-XPHB), tambahkan otomatis.
function getTotalAbilityBonus(key) {
  let bonus = 0;
  const race = raceDataMap[characterState.race];
  if (race) bonus += race.bonus[key] || 0;
  const bg = backgroundDataMap[characterState.background];
  if (bg && bg.abilityBonus.fixedBonus) bonus += bg.abilityBonus.fixedBonus[key] || 0;
  bonus += characterState.choices.backgroundAbilityAssign[key] || 0;
  return bonus;
}


function getFinalScore(key) {
  return characterState.abilityScores[key] + getTotalAbilityBonus(key);
}


function getHpGrandTotal() {
  const conMod = abilityModifier(getFinalScore("con"));
  let total = 0;
  for (let lvl = 1; lvl <= characterState.level; lvl++) {
    total += (characterState.hp.perLevel[lvl] || 0) + conMod;
  }
  return total + getHpBonusSources().reduce((s, b) => s + b.amount, 0);
}


// Tambahan HP maksimum dari teks 5etools (tidak di-hardcode per nama):
//  - "increases by an amount equal to twice your character level" -> Tough (2 × level)
//  - "increases by N, and it increases by M whenever you gain a/another ... level"
//    -> Dwarven Toughness (1 + 1/level), Draconic Resilience (3 + 1/level sesudahnya)
//  - "increases by N" -> Boon of Fortitude (+40)
function getHpBonusSources() {
  const lvl = characterState.level;
  const out = [];
  const parse = (entries, label, gainedAt) => {
    const t = cleanTagText(flatEntriesRaw(entries));
    let m;
    if (/Hit Points? maximum increases by an amount equal to twice your character level/i.test(t)) out.push({ label, amount: 2 * lvl });
    else if ((m = t.match(/Hit Points? maximum increases by (\d+), and it increases by (\d+) (?:again )?whenever you gain (?:a|another [\w ]+?) level/i)))
      out.push({ label, amount: parseInt(m[1], 10) + parseInt(m[2], 10) * Math.max(0, lvl - gainedAt) });
    else if ((m = t.match(/Hit Points? maximum increases by (\d+)/i))) out.push({ label, amount: parseInt(m[1], 10) });
  };
  getActiveFeatNames().forEach(fn => parse(featDataMap[fn].entries, `Feat ${fn}`, 1));
  const r = getResolvedRace();
  if (r) parse(r.entries, `Species ${characterState.race}`, 1);
  getOwnedFeaturesUpToLevel().forEach(f => parse(f.entries, f.name, f.level));
  return out;
}


// Ability yang saving throw-nya proficient: dari class, feat (Resilient: ability yang dipilih
// di opsi feat itu), dan fitur "proficiency in all saving throws" (Monk Disciplined Survivor).
function getSaveProficiencies() {
  const set = new Set(((classDataMap[characterState.class] || {}).savingThrows || []).map(s => s.toLowerCase()));
  getActiveFeatNames().forEach(fn => {
    (featDataMap[fn].savingThrowProficiencies || []).forEach(entry => {
      Object.entries(entry).forEach(([k, v]) => {
        if (k === "choose") {
          const picked = Object.entries(characterState.choices.featOptions)
            .find(([key, val]) => key.startsWith(`${fn}::`) && typeof val === "string" && val.startsWith("ability:"));
          if (picked) set.add(picked[1].slice(8));
        } else if (v === true) set.add(k);
      });
    });
  });
  if (getOwnedFeaturesUpToLevel().some(f => /proficiency in all saving throws/i.test(cleanTagText(flatEntriesRaw(f.entries))))) {
    ABILITIES.forEach(a => set.add(a.key));
  }
  // Saving throw dari fitur subclass (mis. Gloom Stalker "Iron Mind" -> WIS,
  // Knowledge Domain "Unfettered Mind" -> INT). Kalau ability itu SUDAH proficient
  // dari class, aturannya memberi ganti -- pilihannya jadi slot di P4 (lihat
  // getFeatureChoiceSpecs), dan hasil pilihan itu masuk lewat levelChoices "save:".
  getFeatureProficiencyGrants().saves.forEach(g => set.add(g.ability));
  Object.values(characterState.choices.levelChoices).forEach(v => {
    if (typeof v === "string" && v.startsWith("save:")) set.add(v.slice(5));
  });
  return set;
}


function getProficiencyBonus(level) { return Math.ceil(level / 4) + 1; }


// Rumus AC alternatif dari fitur yang DIMILIKI, dibaca dari teks 5etools:
// "your base Armor Class equals 10 plus your Dexterity and <X> modifiers" -- Barbarian
// & Monk (Unarmored Defense), College of Dance, Draconic Resilience, Genie's Splendor.
// Monk tidak boleh pakai Shield ("aren't wearing armor or wielding a Shield"); Barbarian boleh.
function getUnarmoredDefenseOptions() {
  const out = [];
  getOwnedFeaturesUpToLevel().forEach(f => {
    const t = cleanTagText(flatEntriesRaw(f.entries));
    const m = t.match(/base Armor Class equals 10 plus your Dexterity and (Strength|Constitution|Intelligence|Wisdom|Charisma) modifiers/i);
    if (!m) return;
    // Syaratnya bisa tertulis di fitur INDUK (College of Dance: "Dazzling Footwork"
    // -> "While you aren't wearing armor or wielding a Shield, you gain the following
    // benefits."), jadi teks induk ikut dibaca.
    const ctx = t + " " + cleanTagText(flatEntriesRaw(f.parentEntries));
    out.push({ label: f.name, ability: m[1].slice(0, 3).toLowerCase(),
      noShield: /(?:wielding|using) a Shield/i.test(ctx) && !/can use a Shield/i.test(ctx) });
  });
  return out;
}


// Di-cache: dipanggil puluhan kali per render (isArmorProficient untuk tiap armor di
// dropdown P5, isWeaponProficient untuk tiap weapon, getAllTakenSkills, getSaveProficiencies)
// dan tiap kali men-scan ulang seluruh teks fitur dengan regex. Hasilnya hanya bergantung
// pada Class + Subclass + Level + opsi fitur yang dipilih, jadi itulah kunci cache-nya.
// Memo per render (dibuang di awal refreshAll lewat renderGeneration) -- sebelumnya
// kuncinya JSON.stringify(levelChoices) yang ikut mahal karena dipanggil ~150x/render.
let _profGrantCache = { gen: -1, value: null };

function getFeatureProficiencyGrants() {
  if (_profGrantCache.gen === renderGeneration) return _profGrantCache.value;
  const value = buildFeatureProficiencyGrants();
  _profGrantCache = { gen: renderGeneration, value };
  return value;
}


function buildFeatureProficiencyGrants() {
  const grants = { armor: [], weapons: [], saves: [], skills: [], tools: [] };
  getOwnedFeaturesUpToLevel().forEach(f => {
    const raw = flatEntriesRaw(f.entries);
    const t = cleanTagText(raw);
    const label = f.name;

    // --- Armor / Shield ---
    const armorCats = new Set();
    [...t.matchAll(/(?:training|proficiency) with ([^.]*?)\barmor\b([^.]*)/gi)].forEach(m => {
      const scope = `${m[1]} ${m[2]}`;
      if (/\bHeavy\b/i.test(m[1])) armorCats.add("heavy");
      if (/\bMedium\b/i.test(m[1])) armorCats.add("medium");
      if (/\bLight\b/i.test(m[1])) armorCats.add("light");
      if (/\bShields?\b/i.test(scope)) armorCats.add("shield");
    });
    if (armorCats.size) grants.armor.push({ label, categories: [...armorCats] });

    // --- Senjata (urut dari pola paling spesifik) ---
    if (/proficiency with all Melee Martial weapons that don't have the 2H or H property/i.test(t)) {
      grants.weapons.push({ label, desc: "Melee Martial weapons tanpa property Two-Handed/Heavy",
        test: w => w.category === "martial" && !w.ranged && !w.twoHanded && !w.heavy });
    } else {
      const mq = t.match(/proficiency with (Martial|Simple) (Ranged|Melee) weapons/i);
      const mp = t.match(/proficiency with (Martial|Simple) weapons/i);
      if (mq) {
        const cat = mq[1].toLowerCase(), ranged = /ranged/i.test(mq[2]);
        grants.weapons.push({ label, desc: `${titleCase(cat)} ${titleCase(mq[2])} weapons`,
          test: w => w.category === cat && w.ranged === ranged });
      } else if (mp) {
        const cat = mp[1].toLowerCase();
        grants.weapons.push({ label, desc: `${titleCase(cat)} weapons`, test: w => w.category === cat });
      }
    }

    // --- Saving throw (mis. "You gain proficiency in Wisdom saving throws") ---
    const ms = t.match(/gain (?:saving throw )?proficiency (?:in|with) (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throws/i);
    if (ms) {
      // Kalau sudah proficient, aturannya: ganti ke ability lain -- alternatifnya dibaca
      // dari teks ("instead gain proficiency in Intelligence or Charisma saving throws")
      // atau bebas ("one ability in which you lack it").
      const alt = t.match(/instead gain proficiency in (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma)(?: or (Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma))? saving throws/i);
      const anyAlt = /instead gain saving throw proficiency with one ability in which you lack it/i.test(t);
      const alternatives = anyAlt ? ABILITIES.map(a => a.key)
        : alt ? [alt[1], alt[2]].filter(Boolean).map(x => ABILITY_FROM_NAME[x.toLowerCase()])
        : [];
      grants.saves.push({ label, level: f.level, ability: ABILITY_FROM_NAME[ms[1].toLowerCase()], alternatives });
    }

    // --- Skill TETAP (bukan pilihan): "proficiency in the Insight and Medicine skills" ---
    // Bentuk "... skill or one skill of your choice ..." DILEWATI di sini karena itu
    // pilihan -> ditangani getFeatureChoiceSpecs().
    if (!/skill or one skill of your choice/i.test(t)) {
      const keys = new Set();
      [...raw.matchAll(/proficiency in the ((?:\{@skill [^}]+\}|[A-Za-z]+)(?:,? (?:and )?(?:\{@skill [^}]+\}|[A-Za-z]+))*) skills?\b/gi)].forEach(m => {
        [...m[1].matchAll(/\{@skill ([^|}]+)/gi)].forEach(x => keys.add(x[1].toLowerCase()));
        if (!/\{@skill/.test(m[1])) {
          m[1].split(/,| and /).map(s => s.trim().toLowerCase()).forEach(s => { if (SKILLS.some(k => k.key === s)) keys.add(s); });
        }
      });
      if (keys.size) grants.skills.push({ label, keys: [...keys] });
    }

    // --- Tool: ambil nama item dari kalimat yang menyebut proficiency ---
    const toolNames = new Set();
    raw.split(/(?<=\.)\s+/).forEach(sentence => {
      if (!/proficiency with/i.test(sentence)) return;
      [...sentence.matchAll(/\{@item ([^|}]+)/gi)].forEach(m => {
        const nm = titleCase(m[1]);
        if (/Tools|Kit|Supplies|Set|Instrument/i.test(nm)) toolNames.add(nm);
      });
    });
    if (toolNames.size) grants.tools.push({ label, names: [...toolNames] });
  });
  return grants;
}


// Kategori armor yang EFEKTIF (class + fitur) -- dipakai semua perhitungan AC & P5.
function getEffectiveArmorProf() {
  const cls = classDataMap[characterState.class];
  const set = new Set(((cls && cls.armorProf) || []).map(a => String(a).toLowerCase()));
  getFeatureProficiencyGrants().armor.forEach(g => g.categories.forEach(c => set.add(c)));
  return set;
}


// Proficiency armor/shield -- dipakai buat AC (Shield TANPA proficiency = AC bonus-nya
// hilang total, bukan cuma kehilangan Proficiency Bonus) dan buat peringatan di P5.
// Sumber: variant rule "Armor Training" (XPHB) -- "If you use a Shield and lack training
// with it, you don't gain its AC bonus."
// Parameter `cls` dipertahankan supaya pemanggil lama tetap jalan, tapi sumber
// kebenarannya sekarang getEffectiveArmorProf() (class + grant dari fitur subclass).
function isArmorProficient(armor, cls) {
  if (!armor) return true;
  return getEffectiveArmorProf().has(armor.category);
}

function isShieldProficient(cls) {
  if (!classDataMap[characterState.class]) return true;
  return getEffectiveArmorProf().has("shield");
}


// AC + rincian perhitungannya (dipakai Summary, tooltip Core Stats, dan hint di P5).
function getACBreakdown() {
  const dexMod = abilityModifier(getFinalScore("dex"));
  const armor = armorList.find(a => a.name === characterState.choices.armor);
  const cls = classDataMap[characterState.class];
  const shieldOn = !!characterState.choices.shield;
  const shieldWorks = shieldOn && isShieldProficient(cls);
  const shield = shieldWorks ? 2 : 0;
  let base, text;
  if (armor) {
    if (armor.category === "light") { base = armor.ac + dexMod; text = `${armor.name} ${armor.ac} + DEX ${formatModifier(dexMod)}`; }
    else if (armor.category === "medium") { const c = Math.min(dexMod, 2); base = armor.ac + c; text = `${armor.name} ${armor.ac} + DEX ${formatModifier(c)} (maks +2)`; }
    else { base = armor.ac; text = `${armor.name} ${armor.ac} (heavy armor, DEX tidak dihitung)`; }
  } else {
    base = 10 + dexMod; text = `Tanpa armor: 10 + DEX ${formatModifier(dexMod)}`;
    // Pakai rumus Unarmored Defense yang PALING TINGGI (kalau ada lebih dari satu)
    getUnarmoredDefenseOptions().forEach(o => {
      if (o.noShield && shieldOn) return;
      const mod = abilityModifier(getFinalScore(o.ability));
      if (10 + dexMod + mod > base) { base = 10 + dexMod + mod; text = `${o.label}: 10 + DEX ${formatModifier(dexMod)} + ${o.ability.toUpperCase()} ${formatModifier(mod)}`; }
    });
  }
  if (shieldOn) text += shieldWorks ? " + Shield 2" : " + Shield 0 (tidak mahir Shield -- AC-nya tidak bertambah)";
  return { total: base + shield, text };
}


function computeAC() { return getACBreakdown().total; }


// ------------------------------------------------------------------------
// Stat turunan lain yang ada di char sheet resmi (Initiative, Passive Perception,
// Speed, Size, Hit Dice) -- Summary dipakai sebagai contekan buat nulis ke char
// sheet fisik/D&D Beyond, jadi semua kotak di sheet itu harus ada angkanya di sini.
// ------------------------------------------------------------------------
// Bonus Initiative di luar DEX -- feat yang teksnya "When you roll Initiative, you can add
// your Proficiency Bonus" (Alert). Dibaca dari data, bukan hardcode nama feat.
function getInitiativeBonuses() {
  const pb = getProficiencyBonus(characterState.level);
  return getActiveFeatNames()
    .filter(fn => /roll Initiative, you can add your Proficiency Bonus/i.test(cleanTagText(flatEntriesRaw(featDataMap[fn].entries))))
    .map(fn => ({ label: `Feat ${fn}`, amount: pb }));
}


function getInitiativeMod() {
  return abilityModifier(getFinalScore("dex")) + getInitiativeBonuses().reduce((s, b) => s + b.amount, 0);
}


function getPassivePerception() {
  const pb = getProficiencyBonus(characterState.level);
  const wisMod = abilityModifier(getFinalScore("wis"));
  const proficient = new Set(getAllTakenSkills()).has("perception");
  const expert = proficient && new Set(getFeatExpertiseSkills()).has("perception");
  return 10 + wisMod + (expert ? pb * 2 : proficient ? pb : 0);
}


// Bonus Speed dari fitur yang dimiliki. DIPISAH jadi dua:
//  - permanent: bonus tetap -> ditambahkan ke angka Speed (Barbarian Fast Movement,
//    Monk Unarmored Movement, Paladin Aura of Alacrity).
//  - conditional: cuma aktif saat fiturnya dinyalakan atau di kondisi tertentu
//    (Bladesong, Dread Ambusher turn pertama, Transmuter's Stone, Armorer Infiltrator,
//    Elemental Epitome) -> TIDAK ditambahkan, hanya ditampilkan sebagai catatan.
// Pembedanya: bonus tetap selalu ada di KALIMAT PERTAMA fitur ("Your Speed increases
// by 10 feet ...") tanpa penanda aktivasi; yang bersyarat selalu didahului kalimat
// aktivasi/durasi lebih dulu.
function getSpeedBonusesAll() {
  const armor = armorList.find(a => a.name === characterState.choices.armor);
  const cls = classDataMap[characterState.class];
  const permanent = [], conditional = [];
  getOwnedFeaturesUpToLevel().forEach(f => {
    const t = cleanTagText(flatEntriesRaw(f.entries));
    const m = t.match(/speed increases by (\d+) feet/i);
    if (!m) return;
    let amount = parseInt(m[1], 10);
    ((cls && cls.tableGroups) || []).forEach(g => {
      const idx = (g.colLabels || []).findIndex(l => cleanTagText(String(l)).toLowerCase() === f.name.toLowerCase());
      const cell = idx >= 0 ? ((g.rows || [])[characterState.level - 1] || [])[idx] : null;
      if (cell && typeof cell === "object" && typeof cell.value === "number") amount = cell.value;
    });
    const before = t.slice(0, m.index);
    const after = t.slice(m.index, m.index + 120);
    const isConditional = /\.\s/.test(before) || SPEED_ACTIVATION_RE.test(before) || SPEED_TEMPORARY_RE.test(after);
    if (isConditional) {
      conditional.push({ label: f.name, amount, why: shortenText(after, 110) });
      return;
    }
    // Syarat perlengkapan untuk bonus tetap (Monk tanpa armor/Shield, Barbarian bukan Heavy)
    if (/aren't wearing (?:any )?armor or (?:wielding|using) a Shield/i.test(t) && (armor || characterState.choices.shield)) return;
    if (/aren't wearing Heavy armor/i.test(t) && armor && armor.category === "heavy") return;
    permanent.push({ label: f.name, amount });
  });
  return { permanent, conditional };
}


function getSpeedBonuses() { return getSpeedBonusesAll().permanent; }


function getSpeedText() {
  const r = getResolvedRace();
  if (!r || !r.speed) return "-";
  const bonus = getSpeedBonuses().reduce((s, b) => s + b.amount, 0);
  if (typeof r.speed === "number") return `${r.speed + bonus} ft`;
  const walk = typeof r.speed.walk === "number" ? r.speed.walk : 30;
  return Object.entries(r.speed).filter(([k]) => k !== "canHover")
    .map(([k, v]) => {
      const base = v === true ? walk : (typeof v === "object" ? v.number : v);
      return `${k === "walk" ? "" : titleCase(k) + " "}${k === "walk" ? base + bonus : base} ft`;
    }).join(", ") || "-";
}


function getSizeText() {
  const opts = getSpeciesSizeOptions();
  if (!opts.length) return "-";
  // >1 opsi (mis. Human "Small atau Medium") -> pakai pilihan pemain; kalau belum
  // dipilih, tampilkan semua opsi supaya kelihatan masih perlu diisi di P1.
  if (opts.length > 1) return characterState.choices.speciesSize ? (SIZE_LABELS[characterState.choices.speciesSize] || characterState.choices.speciesSize) : opts.map(s => SIZE_LABELS[s] || s).join("/");
  return SIZE_LABELS[opts[0]] || opts[0];
}


function getHitDiceText() {
  const cls = classDataMap[characterState.class];
  return cls ? `${characterState.level}${cls.hitDie}` : "-";
}

function getSensesInfo() {
  const r = getResolvedRace();
  let range = (r && typeof r.darkvision === "number") ? r.darkvision : 0;
  let blindsight = 0;
  const sources = [];
  if (range > 0) sources.push(`Species ${characterState.race}: ${range} ft`);
  getOwnedFeaturesUpToLevel().forEach(f => {
    const t = cleanTagText(flatEntriesRaw(f.entries));
    if (DARKVISION_CHOICE_OR_TEMP_RE.test(t)) return; // pilihan/sementara/objek lain -- dilewati
    const m = t.match(/(?:gain|have) Darkvision with a range of (\d+) feet/i);
    if (m) {
      const base = parseInt(m[1], 10);
      const inc = t.match(/already have Darkvision[^.]*increases[^.]*by (\d+) feet/i);
      if (range > 0 && inc) range += parseInt(inc[1], 10);
      else range = Math.max(range, base);
      sources.push(`${f.name}: ${base}+ ft${inc ? ` (atau +${inc[1]} ft kalau sudah punya Darkvision)` : ""}`);
    }
    const bm = t.match(/Blindsight with a range of (\d+) feet/i);
    if (bm) { blindsight = Math.max(blindsight, parseInt(bm[1], 10)); sources.push(`${f.name}: Blindsight ${bm[1]} ft`); }
  });
  return { range, blindsight, sources };
}


function getSensesText() {
  const s = getSensesInfo();
  const parts = [];
  if (s.range) parts.push(`Darkvision ${s.range} ft`);
  if (s.blindsight) parts.push(`Blindsight ${s.blindsight} ft`);
  return parts.join(", ") || "-";
}


// Proficient dengan 1 weapon? Blanket kategori (simple/martial), per-nama, atau
// aturan tekstual longgar (mis. Monk: "martial weapons that have the light property").
function isWeaponProficient(w, cls) {
  const profs = (cls && cls.weaponProf) || [];
  if (profs.includes(w.category)) return true;
  if (profs.some(p => p.toLowerCase() === w.name.toLowerCase())) return true;
  if (w.light && w.category === "martial" && profs.some(p => /martial/i.test(p) && /light/i.test(p))) return true;
  // Grant dari fitur subclass (Martial Training, Battle Ready, Training in War and Song, ...)
  return getFeatureProficiencyGrants().weapons.some(g => g.test(w));
}


// Alasan kenapa sebuah senjata proficient -- dipakai di tooltip P5 supaya pemain tahu
// proficiency-nya datang dari mana (class atau fitur subclass tertentu).
function weaponProficiencySource(w, cls) {
  const profs = (cls && cls.weaponProf) || [];
  if (profs.includes(w.category)) return `Class ${characterState.class}`;
  if (profs.some(p => p.toLowerCase() === w.name.toLowerCase())) return `Class ${characterState.class}`;
  if (w.light && w.category === "martial" && profs.some(p => /martial/i.test(p) && /light/i.test(p))) return `Class ${characterState.class}`;
  const g = getFeatureProficiencyGrants().weapons.find(x => x.test(w));
  return g ? `fitur ${g.label}` : "";
}

function getAttacksPerAction() {
  let max = 1;
  let label = "";
  getOwnedFeaturesUpToLevel().forEach(f => {
    const t = cleanTagText(flatEntriesRaw(f.entries));
    const m = t.match(/attack (twice|three times|four times),? instead of once/i);
    if (!m) return;
    const n = ATTACK_MULTIPLIER_WORDS[m[1].toLowerCase()];
    if (n > max) { max = n; label = f.name; }
  });
  return { count: max, label };
}


// Baris tabel "Weapons & Damage Cantrips" (persis nama box di char sheet resmi):
// senjata yang dicentang di P5, PLUS cantrip yang benar-benar menyerang (attack roll/save).
function getAttackRows() {
  const cls = classDataMap[characterState.class];
  const pb = getProficiencyBonus(characterState.level);
  const str = abilityModifier(getFinalScore("str"));
  const dex = abilityModifier(getFinalScore("dex"));
  const attacksPerAction = getAttacksPerAction();

  const weaponRows = (characterState.choices.weapons || []).map(name => {
    const w = weaponList.find(x => x.name === name);
    if (!w) return null;
    const useDex = w.ranged || (w.finesse && dex > str);
    const abMod = useDex ? dex : str;
    const proficient = isWeaponProficient(w, cls);
    const atk = abMod + (proficient ? pb : 0);
    return {
      name: w.name,
      atkText: formatModifier(atk) + (proficient ? "" : " (tak proficient)"),
      dmgText: w.dmg !== "-" ? `${w.dmg}${formatModifier(abMod)} ${w.dmgType}` : "-",
      note: [useDex ? "DEX" : "STR", w.ranged ? "Ranged" : w.finesse ? "Finesse" : "", w.category,
        attacksPerAction.count > 1 ? `×${attacksPerAction.count}/aksi (${attacksPerAction.label})` : ""].filter(Boolean).join(" · ")
    };
  }).filter(Boolean);

  // Cantrip serangan bisa datang dari 2 sumber ability BERBEDA sekaligus: class casting
  // (dari P6 + spell otomatis subclass/fitur) pakai ability class-nya; tiap FEAT (Magic
  // Initiate dkk.) pakai ability feat itu sendiri (bisa beda dari ability class, atau
  // ada sama sekali walau class-nya bukan caster, mis. Fighter + Magic Initiate).
  const caster = getCasterInfo();
  const classAbility = caster ? caster.spellcastingAbility : null;
  const cantripAbility = {}; // nama cantrip (lowercase) -> kode ability yg dipakai
  (characterState.spells[0] || []).filter(Boolean).forEach(n => { cantripAbility[n.toLowerCase()] = classAbility; });
  getGrantedSpells().forEach(s => {
    if (s.level === 0 && !String(s.from || "").startsWith("Feat ")) cantripAbility[s.name.toLowerCase()] = classAbility;
  });
  getFeatSpellcastingSources().forEach(src => {
    src.spells.forEach(nm => {
      const sp = spellsByName[nm.toLowerCase()];
      if (sp && sp.level === 0) cantripAbility[nm.toLowerCase()] = src.ability;
    });
  });

  const cantripRows = Object.entries(cantripAbility).map(([key, ab]) => {
    const s = spellsByName[key];
    if (!s) return null;
    const hasAtk = Array.isArray(s.spellAttack) && s.spellAttack.length;
    const hasSave = Array.isArray(s.savingThrow) && s.savingThrow.length;
    if (!hasAtk && !hasSave) return null; // cantrip non-serangan (mis. Prestidigitation) -- tidak relevan di tabel ini
    const abMod = ab ? abilityModifier(getFinalScore(ab)) : 0;
    const chips = getSpellMechanics(s, { abMod, pb, hasAbility: !!ab });
    const dmgChip = chips.find(c => c.startsWith("🎲"));
    return {
      name: s.name,
      atkText: hasAtk ? formatModifier(pb + abMod) : `DC ${8 + pb + abMod}`,
      dmgText: dmgChip ? dmgChip.replace("🎲 ", "") : "-",
      note: `Cantrip${ab ? " · " + ab.toUpperCase() : ""}`
    };
  }).filter(Boolean);

  return [...weaponRows, ...cantripRows];
}


/* ==========================================================================
   SUMMARY & SPELLS
   ========================================================================== */
/* ==========================================================================
   P6 · SPELLS — meniru model AideDD: blok per level spell, jumlah baris
   dihitung dari progresi class, plus tombol +/- untuk baris tambahan.
   ========================================================================== */

// Slot spell yang tersedia di level karakter sekarang -> [4,3,2,0,...] atau null
// Sumber spellcasting karakter: class-nya sendiri (Wizard, Cleric, ...) ATAU
// subclass kalau class-nya bukan caster (Eldritch Knight, Arcane Trickster).
function getCasterInfo() {
  const cls = classDataMap[characterState.class];
  if (!cls) return null;
  if (cls.casterProgression) {
    return { ...cls, label: characterState.class, spellList: classSpellsByLevel[characterState.class] || {} };
  }
  const sub = cls.subclassData && cls.subclassData[characterState.subclass];
  if (sub && sub.casterProgression) {
    return { ...sub, label: `${characterState.class} (${characterState.subclass})`,
      spellList: subclassSpellsByLevel[`${characterState.class}|${sub.shortName}`] || {} };
  }
  return null;
}


function getSpellSlots() {
  const c = getCasterInfo();
  if (!c || !c.spellSlots) return null;
  return c.spellSlots[characterState.level - 1] || null;
}


// Level spell tertinggi yang bisa dipakai (dari tabel slot)
function getMaxSpellLevel() {
  const slots = getSpellSlots();
  if (!slots) return 0;
  let max = 0;
  slots.forEach((n, i) => { if (n > 0) max = i + 1; });
  return max;
}


// Cantrip dari tabel + cantrip EKSTRA dari opsi fitur yang dipilih
// (Divine Order: Thaumaturge / Primal Order: Magician = "one extra cantrip").
function getCantripCount() {
  const c = getCasterInfo();
  const base = (c && c.cantripProgression) ? (c.cantripProgression[characterState.level - 1] || 0) : 0;
  return base + getExtraCantripCount();
}


function getPreparedSpellCount() {
  const c = getCasterInfo();
  if (!c) return 0;
  return resolvePreparedSpellCount(c, characterState.level);
}


// Distribusi baris default per level spell sehingga TOTAL baris = kuota Prepared.
// Dasar = jumlah slot di level itu (Pact Magic: 1 per level, karena Warlock boleh
// menyiapkan spell level berapa pun sampai level slot-nya). Sisa kuota dibagi
// bergiliran mulai level 1; kelebihan dikurangi dari level tertinggi.
function getDefaultSpellRowDistribution() {
  const max = getMaxSpellLevel();
  const prepared = getPreparedSpellCount();
  const slots = getSpellSlots() || [];
  const c = getCasterInfo();
  const isPact = c && c.casterProgression === "pact";
  const dist = {};
  for (let s = 1; s <= max; s++) dist[s] = isPact ? 1 : Math.max(1, slots[s - 1] || 0);
  let total = Object.values(dist).reduce((a, b) => a + b, 0);
  for (let s = 1; total < prepared && max > 0; s = (s % max) + 1) { dist[s]++; total++; }
  for (let s = max; total > prepared && s >= 1;) {
    if (dist[s] > 1) { dist[s]--; total--; } else { s--; }
  }
  return dist;
}


// Berapa baris dropdown yang ditampilkan untuk satu level spell.
// Bisa diubah user lewat tombol "+" / "−" (disimpan di characterState.spellRowCount).
function getSpellRowCount(spellLevel) {
  const override = characterState.spellRowCount[spellLevel];
  if (typeof override === "number") return override;
  if (spellLevel === 0) return getCantripCount();
  return getDefaultSpellRowDistribution()[spellLevel] || 0;
}


// Total spell berlevel (bukan cantrip) yang sudah dipilih -- dibandingkan
// dengan "Prepared Spells" dari progresi class.
function countChosenLeveledSpells() {
  let n = 0;
  Object.entries(characterState.spells).forEach(([lvl, list]) => {
    if (lvl === "0") return;
    n += (list || []).filter(Boolean).length;
  });
  return n;
}


// ------------------------------------------------------------------------
// Spell yang OTOMATIS selalu siap dari Subclass (additionalSpells.prepared),
// mis. Battle Smith: level 3 -> Heroism & Shield, level 5 -> Shining Smite &
// Warding Bond, dst. Ini tidak dipilih pemain -- langsung melekat.
// ------------------------------------------------------------------------
// Subclass dengan BEBERAPA grup additionalSpells BERNAMA = pemain memilih SATU daftar,
// bukan mendapat semuanya (mis. Circle of the Land: Arid/Polar/Temperate/Tropical Land;
// Vestige Patron: Life/Light/Trickery/War Domain). Slot pilihannya ditempel ke fitur
// "... Spells" milik subclass itu (fallback: fitur subclass pertama).
// Nama tampilan sebuah grup additionalSpells. Grup BERNAMA (Circle of the Land:
// "Arid Land", Warlock Vestige) pakai namanya; grup TANPA nama = bentuk "salah satu
// dari" (mis. Arcane Archer: Druidcraft ATAU Prestidigitation) -> dinamai dari isinya.
function spellGroupName(g, i) {
  if (g && g.name) return g.name;
  const names = [];
  JSON.stringify(g).replace(/"([^"|]+)\|[a-z]+(?:#c)?"/gi, (m, nm) => {
    const sp = spellsByName[nm.toLowerCase()];
    names.push(sp ? sp.name : titleCase(nm)); return m;
  });
  return names.length ? names.join(", ") : `Opsi ${i + 1}`;
}


// Subclass yang additionalSpells-nya berisi >1 grup = pemain harus memilih SATU grup.
// Berlaku untuk grup bernama (Circle of the Land) MAUPUN grup tanpa nama yang artinya
// "salah satu dari" (Arcane Archer Lore: Druidcraft atau Prestidigitation) -- sebelum ini
// grup tanpa nama diberikan SEMUA sekaligus, padahal aturannya cuma boleh satu.
function getSubclassSpellListChoice(sub) {
  const add = sub && sub.additionalSpells;
  if (!Array.isArray(add) || add.length < 2) return null;
  const named = add.every(g => g && g.name);
  const names = add.map((g, i) => spellGroupName(g, i));
  const feats = sub.features || [];
  // Tempelkan slot pilihan ini ke fitur yang MEMBAHAS spell-nya, supaya muncul di
  // baris fitur yang benar di P4 (bukan di blurb subclass).
  const feature = (!named && feats.find(f => {
      const raw = flatEntriesRaw(f.entries);
      return names.some(n => n.split(", ").every(x => new RegExp(`\\{@spell ${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i").test(raw)));
    }))
    || feats.find(f => /spells$/i.test(f.name)) || feats[0];
  if (!feature) return null;
  return { key: `${feature.level}::${feature.name}::spellList`, feature, names, groups: add, named };
}


// Daftar spell apa saja yang didapat kalau sebuah grup bernama dipilih (mis. Circle of
// the Land "Forest"), plus level karakter saat spell itu mulai didapat -> untuk tooltip.
const spellGroupTipCache = new WeakMap();

function describeSpellGroup(group, displayName) {
  if (!group) return "";
  if (spellGroupTipCache.has(group)) return spellGroupTipCache.get(group);
  const text = buildSpellGroupTip(group, displayName);
  // Jangan di-cache selagi data spell belum termuat -- nama spell-nya masih tebakan
  // dari ref (titleCase), bukan nama resmi dari 5e.tools.
  if (Object.keys(spellsByName).length) spellGroupTipCache.set(group, text);
  return text;
}

function buildSpellGroupTip(group, displayName) {
  const rows = [];
  const title = displayName || group.name || "Opsi";
  ["prepared", "known", "innate"].forEach(kind => {
    const byLevel = group[kind];
    if (!byLevel || typeof byLevel !== "object") return;
    Object.entries(byLevel).forEach(([lvlKey, list]) => {
      const lvl = parseInt(lvlKey, 10);
      const names = [];
      JSON.stringify(list).replace(/"([^"|]+)\|[a-z]+(?:#c)?"/gi, (m, nm) => { names.push(nm); return m; });
      if (!names.length) return;
      const pretty = names.map(nm => (spellsByName[nm.toLowerCase()] || {}).name || titleCase(nm));
      rows.push({ at: Number.isFinite(lvl) ? lvl : 1, text: pretty.join(", ") });
    });
  });
  rows.sort((a, b) => a.at - b.at);
  if (!rows.length) return `${title}\n\n(Daftar spell grup ini tidak terbaca dari data.)`;
  return `${title}\nSpell yang otomatis kamu dapat:\n` +
    rows.map(r => `· Lv ${r.at}: ${r.text}`).join("\n");
}


function getSubclassGrantedSpells() {
  const cls = classDataMap[characterState.class];
  const subName = characterState.subclass;
  if (!cls || !subName || !cls.subclassData || !cls.subclassData[subName]) return [];

  const add = cls.subclassData[subName].additionalSpells;
  if (!Array.isArray(add)) return [];

  // Daftar bernama: hanya grup yang dipilih pemain di P4 (belum dipilih -> belum ada spell otomatis).
  let groups = add;
  const listChoice = getSubclassSpellListChoice(cls.subclassData[subName]);
  if (listChoice) {
    const picked = characterState.choices.levelChoices[listChoice.key];
    groups = add.filter((g, i) => spellGroupName(g, i) === picked);
  }

  const out = [];
  groups.forEach(group => {
    ["prepared", "known", "innate"].forEach(kind => {
      const byLevel = group[kind];
      if (!byLevel || typeof byLevel !== "object") return;
      Object.entries(byLevel).forEach(([lvlKey, list]) => {
        const lvl = parseInt(lvlKey, 10);
        // key "_" berarti berlaku sejak awal; angka berarti mulai level itu
        const gainedAt = Number.isFinite(lvl) ? lvl : 1;
        if (gainedAt > characterState.level) return;
        const names = [];
        JSON.stringify(list).replace(/"([^"|]+)\|[a-z]+(?:#c)?"/gi, (m, nm) => { names.push(nm); return m; });
        names.forEach(nm => {
          const spell = spellsByName[nm.toLowerCase()];
          out.push({ name: spell ? spell.name : titleCase(nm), level: spell ? spell.level : null, gainedAt, kind });
        });
      });
    });
  });

  // dedupe per nama, simpan level perolehan terkecil
  const seen = {};
  out.forEach(s => { if (!seen[s.name] || s.gainedAt < seen[s.name].gainedAt) seen[s.name] = s; });
  return Object.values(seen).sort((a, b) => a.gainedAt - b.gainedAt || a.name.localeCompare(b.name));
}


// Semua fitur class+subclass yang DIMILIKI sampai level sekarang, plus fitur
// OPSI yang sudah dipilih pemain (mis. Thaumaturge dari Divine Order).
function getOwnedFeaturesUpToLevel() {
  const cls = classDataMap[characterState.class];
  if (!cls) return [];
  const lvl = characterState.level;
  const out = [];
  const addWithChoices = (f, origin) => {
    out.push({ ...f, origin });
    (f.optionGroups || []).forEach((g, gi) => {
      for (let i = 0; i < g.count; i++) {
        const picked = characterState.choices.levelChoices[`${f.level}::${f.name}::opt${gi}::${i}`];
        const choice = g.choices.find(c => c.name === picked);
        if (choice) out.push({ ...choice, level: choice.level || f.level, origin, chosenFrom: f.name, optionGroups: [] });
      }
    });
  };
  (cls.features || []).filter(f => f.level <= lvl).forEach(f => addWithChoices(f, "class"));
  const sub = cls.subclassData && cls.subclassData[characterState.subclass];
  if (sub) (sub.features || []).filter(f => f.level <= lvl).forEach(f => addWithChoices(f, "subclass"));
  return out;
}


// "You know one extra cantrip ..." dari fitur/opsi yang dimiliki
function getExtraCantripCount() {
  let n = 0;
  getOwnedFeaturesUpToLevel().forEach(f => {
    const m = flatEntriesRaw(f.entries).match(/know (one|two|three|\d+) extra cantrips?/i);
    if (m) n += WORD_NUM[m[1].toLowerCase()] || parseInt(m[1], 10) || 0;
  });
  return n;
}


// Spell yang didapat OTOMATIS (tidak dipilih): additionalSpells subclass +
// cantrip tetap dari teks fitur ("You know the Mending cantrip").
function getGrantedSpells() {
  const out = getSubclassGrantedSpells().map(s => ({ ...s, from: `Subclass ${characterState.subclass}` }));
  getOwnedFeaturesUpToLevel().forEach(f => {
    const raw = flatEntriesRaw(f.entries);
    [...raw.matchAll(/know the \{@spell ([^|}]+)[^}]*\} cantrip/gi)].forEach(m => {
      const spell = spellsByName[m[1].toLowerCase()];
      out.push({ name: spell ? spell.name : titleCase(m[1]), level: spell ? spell.level : 0, gainedAt: f.level, from: f.name });
    });
  });
  // Cantrip/spell hasil PILIHAN di slot fitur P4 (nilai "spell:<Nama>") -- mis. Arcane
  // Archer Lore, Student of Arcana (2 cantrip Wizard), Primal Lore (1 cantrip Druid).
  // Ini tidak memakai slot cantrip class, jadi ikut dihitung sebagai spell bawaan.
  Object.entries(characterState.choices.levelChoices).forEach(([k, v]) => {
    if (typeof v !== "string" || !v.startsWith("spell:") || !/::spell::/.test(k)) return;
    const nm = v.slice(6);
    const spell = spellsByName[nm.toLowerCase()];
    out.push({ name: spell ? spell.name : nm, level: spell ? spell.level : 0,
      gainedAt: parseInt(k.split("::")[0], 10) || 1, from: k.split("::")[1] });
  });
  // Spell TETAP dari feat aktif (mis. Arcane Artist -> Minor Illusion otomatis) --
  // spell yang PILIHAN pemain (Magic Initiate dkk.) TIDAK di sini, itu tetap tampil
  // lewat characterState.choices.featOptions (renderSpellList) supaya jelas itu hasil pilih.
  getActiveFeatNames().forEach(featName => {
    getFeatFixedSpellNames(featName).forEach(nm => {
      const spell = spellsByName[nm.toLowerCase()];
      out.push({ name: spell ? spell.name : titleCase(nm), level: spell ? spell.level : 0, gainedAt: 1, from: `Feat ${featName}` });
    });
  });
  const seen = {};
  out.forEach(s => { if (!seen[s.name] || s.gainedAt < seen[s.name].gainedAt) seen[s.name] = s; });
  return Object.values(seen).sort((a, b) => a.gainedAt - b.gainedAt || a.name.localeCompare(b.name));
}


// Semua spell yang SUDAH dimiliki karakter dari MANA PUN -- granted otomatis (subclass/feat),
// pilihan Mystic Arcanum dkk. (featureSpells), pilihan feat (Magic Initiate dst. via
// featOptions "spell:..."), dan spell yang sudah dipilih normal di P6 -- dipakai supaya
// spell yang SAMA tidak kepilih lagi lewat mekanisme lain (buang-buang slot pilihan,
// walau aturan resmi tidak tegas melarangnya). `exceptKey` = slot yang sedang diisi sendiri,
// supaya pilihan slot itu tidak dianggap "sudah dipakai di tempat lain" oleh dirinya sendiri.
function getOwnedSpellNamesLower(exceptKey) {
  const names = new Set();
  getGrantedSpells().forEach(s => names.add(s.name.toLowerCase()));
  Object.entries(characterState.featureSpells || {}).forEach(([k, v]) => { if (v && k !== exceptKey) names.add(String(v).toLowerCase()); });
  Object.entries(characterState.choices.featOptions || {}).forEach(([k, v]) => {
    if (typeof v === "string" && v.startsWith("spell:") && k !== exceptKey) names.add(v.slice(6).toLowerCase());
  });
  Object.entries(characterState.spells || {}).forEach(([lvl, list]) => {
    (list || []).forEach((n, idx) => { if (n && `spells::${lvl}::${idx}` !== exceptKey) names.add(String(n).toLowerCase()); });
  });
  return names;
}


// Label yang membedakan LEVEL SPELL dari level karakter
function spellLevelLabel(level) {
  return level === 0 ? "Cantrip" : (level == null ? "Spell" : `Spell Lv ${level}`);
}


// Spell pilihan dari fitur class, mis. Mystic Arcanum Warlock
// ("Choose one level 6 Warlock spell" / "You gain a level 7 Warlock Spell of your choice").
function getFeatureSpellChoices() {
  const c = getCasterInfo();
  const list = c ? c.spellList : {};
  const out = [];
  getOwnedFeaturesUpToLevel().forEach(f => {
    const m = flatEntriesRaw(f.entries).match(/(?:choose one|gain a) level (\d) \w+ spell/i);
    if (!m) return;
    const spellLevel = parseInt(m[1], 10);
    out.push({ key: `${f.level}::${f.name}`, feature: f.name, gainedAt: f.level, spellLevel, options: list[spellLevel] || [] });
  });
  return out;
}


/* ---- Companion & creature dari fitur ---------------------------------- */
// Cari tag {@creature Nama|SRC} di dalam entries mana pun (fitur class/subclass ATAU
// spell) -- dipakai bareng oleh fitur dan spell supaya makhluknya konsisten.
function extractCreatureRefs(entries, label, level, origin) {
  const out = [];
  [...flatEntriesRaw(entries).matchAll(/\{@creature ([^}|]+)\|?([^}|]*)[^}]*\}/g)].forEach(m => {
    // Tanpa source, tag {@creature} di 5etools default ke "MM" (yang diblokir DM).
    const src = (m[2] || "MM").trim();
    if (isExcludedSource(src)) return;
    out.push({ name: m[1].trim(), source: src, feature: label, level, origin });
  });
  return out;
}


function getCompanionRefs() {
  let out = [];
  getOwnedFeaturesUpToLevel().forEach(f => {
    out = out.concat(extractCreatureRefs(f.entries, f.name, f.level, f.origin));
  });

  // Spell yang DIMILIKI karaktermu sekarang (dipilih di P6 + otomatis dari fitur/feat)
  // dan men-summon sesuatu (mis. Find Familiar, Summon Undead, Animate Dead, Find Steed)
  // -- makhluknya ikut ditampilkan di sini, bukan cuma di daftar spell.
  const ownedSpellNames = new Set();
  Object.values(characterState.spells || {}).forEach(list => (list || []).forEach(n => { if (n) ownedSpellNames.add(n); }));
  getGrantedSpells().forEach(s => ownedSpellNames.add(s.name));
  Object.values(characterState.featureSpells || {}).forEach(n => { if (n) ownedSpellNames.add(n); });
  ownedSpellNames.forEach(name => {
    const sp = spellsByName[name.toLowerCase()];
    if (sp) out = out.concat(extractCreatureRefs(sp.entries, sp.name, sp.level, "spell"));
  });

  const seen = new Set();
  return out.filter(r => {
    const k = `${r.name.toLowerCase()}|${r.source}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}


// Nilai uang di data 5etools disimpan dalam COPPER (5000 = 50 GP)
function copperToText(cp) {
  const gp = Math.floor(cp / 100), sp = Math.floor((cp % 100) / 10), c = cp % 10;
  return [gp ? `${gp} GP` : "", sp ? `${sp} SP` : "", c ? `${c} CP` : ""].filter(Boolean).join(" ") || "0 GP";
}


function getCurrencyTotalCp() {
  const c = characterState.currency || {};
  return (c.pp || 0) * 1000 + (c.gp || 0) * 100 + (c.ep || 0) * 50 + (c.sp || 0) * 10 + (c.cp || 0);
}

function equipmentTypeLabel(code) {
  return EQUIPMENT_TYPE_LABELS[code] || titleCase(String(code).replace(/([a-z])([A-Z])/g, "$1 $2"));
}


// 1 baris item dari startingEquipment -- datanya 5etools punya 3 bentuk berbeda:
// string polos ("dagger|xphb"), objek {item,quantity,displayName}, objek {value} (uang),
// objek {special} (teks bebas, mis. "Spellbook"), objek {equipmentType(s)} (pilih bebas 1 jenis alat).
// Dikembalikan sebagai {name,qty} (null utk entri uang) supaya bisa dipakai baik untuk teks
// tampilan (getStartingGoldOptions) maupun ditambahkan sungguhan ke Inventory (addStartingPackage).
function equipmentEntryToItem(it) {
  if (typeof it === "string") return { name: titleCase(it.split("|")[0]), qty: 1 };
  if (!it || typeof it !== "object") return null;
  if (typeof it.value === "number") return null; // uang ditangani terpisah lewat cp, bukan sebagai "item"
  if (it.displayName) return { name: it.displayName, qty: it.quantity || 1 };
  if (it.special) return { name: it.special, qty: it.quantity || 1 };
  if (it.item) return { name: titleCase(String(it.item).split("|")[0]), qty: it.quantity || 1 };
  if (Array.isArray(it.equipmentTypes)) return { name: `${it.equipmentTypes.map(equipmentTypeLabel).join("/")} pilihan`, qty: 1 };
  if (it.equipmentType) return { name: `${equipmentTypeLabel(it.equipmentType)} pilihan`, qty: 1 };
  return null;
}

function formatEquipmentEntry(it) {
  const p = equipmentEntryToItem(it);
  return p ? (p.qty > 1 ? `${p.qty}× ${p.name}` : p.name) : "";
}


// Opsi uang awal dari startingEquipment class & background (A = paket + uang, B = uang saja).
// `items` (bentuk {name,qty}) dipakai addStartingPackage() utk mengisi Inventory sungguhan;
// `itemsText` cuma teks tampilan di kartu paket.
function getStartingGoldOptions() {
  const out = [];
  const pick = (label, arr) => (arr || []).forEach(grp => Object.entries(grp).forEach(([opt, items]) => {
    if (!Array.isArray(items)) return;
    const cp = items.reduce((sum, it) => sum + (it && typeof it.value === "number" ? it.value : 0), 0);
    const parsedItems = items.map(equipmentEntryToItem).filter(Boolean);
    const itemsText = parsedItems.map(p => p.qty > 1 ? `${p.qty}× ${p.name}` : p.name).join(", ");
    if (cp > 0) out.push({ label: `${label} opsi ${opt.toUpperCase()}`, cp, itemsText, items: parsedItems });
  }));
  const cls = classDataMap[characterState.class];
  if (cls && cls.startingEquipment) pick(`Class ${characterState.class}`, cls.startingEquipment.defaultData);
  const bg = backgroundDataMap[characterState.background];
  if (bg && bg.startingEquipment) pick(`Background ${characterState.background}`, bg.startingEquipment);
  return out;
}


// Ringkasan 1 baris untuk spell (dipakai di bawah dropdown)
// Tanda ⚔ untuk cantrip/spell yang benar-benar menyerang (attack roll/save + damage) --
// dipakai sebagai penanda "cocok buat combat" di dropdown pilihan, murni dari data
// 5etools (damageInflict/spellAttack/savingThrow), bukan daftar hardcode per class.
function isCombatSpell(spell) {
  const hasAtkOrSave = (Array.isArray(spell.spellAttack) && spell.spellAttack.length) || (Array.isArray(spell.savingThrow) && spell.savingThrow.length);
  return hasAtkOrSave && Array.isArray(spell.damageInflict) && spell.damageInflict.length > 0;
}


const spellRoleCache = {};

function getSpellRoles(spell) {
  if (!spell || !spell.name) return [];
  const key = spell.name.toLowerCase();
  if (spellRoleCache[key]) return spellRoleCache[key];
  const has = (field, list) => Array.isArray(spell[field]) && spell[field].some(v => list.includes(String(v)));
  const nonEmpty = field => Array.isArray(spell[field]) && spell[field].length > 0;
  const roles = [];
  if (isCombatSpell(spell)) roles.push("attack");
  if (has("miscTags", ["HL", "THP"])) roles.push("heal");
  if (nonEmpty("conditionInflict")) roles.push("control");
  if (has("areaTags", SPELL_AREA_MULTI)) roles.push("area");
  if (has("miscTags", ["MAC", "ADV"]) || nonEmpty("damageResist") || nonEmpty("damageImmune") || nonEmpty("conditionImmune")) roles.push("defense");
  if (!roles.length) roles.push("utility");
  return (spellRoleCache[key] = roles);
}


// Ikon peran untuk label <option> (dibatasi 2 supaya nama spell tetap terbaca).
function spellRoleIcons(spell, max = 2) {
  return getSpellRoles(spell).slice(0, max).map(r => SPELL_ROLES[r].icon).join("");
}

function spellRoleText(spell) {
  return getSpellRoles(spell).map(r => `${SPELL_ROLES[r].icon} ${SPELL_ROLES[r].label}`).join(" · ");
}


// Peran yang SUDAH dipunyai karakter (dari semua sumber: pilihan, otomatis, fitur, feat).
function getOwnedSpellRoles() {
  const roles = new Set();
  getOwnedSpellNamesLower().forEach(n => {
    const sp = spellsByName[n];
    if (sp) getSpellRoles(sp).forEach(r => roles.add(r));
  });
  return roles;
}


// Saran untuk SATU level spell: peran apa saja yang tersedia di daftar spell class ini
// pada level tsb, dan mana yang belum dimiliki karakter. "utility" tidak pernah
// disarankan (terlalu umum, bukan kekurangan).
function getSpellRoleSuggestion(availableNames, ownedRoles) {
  const byRole = {};
  (availableNames || []).forEach(n => {
    const sp = spellsByName[String(n).toLowerCase()];
    if (!sp) return;
    getSpellRoles(sp).forEach(r => { (byRole[r] = byRole[r] || []).push(sp.name); });
  });
  // Dibatasi 3 peran teratas (urutan SPELL_ROLE_ORDER = dari yang paling penting dulu).
  // Tanpa batas ini, karakter baru "kekurangan" hampir semua peran sekaligus, jadi
  // sarannya tidak menunjukkan apa pun dan grup ★ jadi berisi hampir seluruh daftar.
  const missingAll = SPELL_ROLE_ORDER.filter(r => r !== "utility" && byRole[r] && !ownedRoles.has(r));
  const missing = missingAll.slice(0, 3);
  return { byRole, missing, missingMore: missingAll.length - missing.length, missingSet: new Set(missing) };
}


// Bangun <option> untuk satu dropdown spell: dikelompokkan "★ Disarankan" (mengisi peran
// yang belum dimiliki) vs "Lainnya", plus ikon peran & penanda duplikat.
// Pembagian "★ Disarankan" vs "Lainnya" hanya bergantung pada daftar spell level ini +
// peran yang kurang -- jadi dihitung SEKALI per level, bukan per baris dropdown.
function partitionSpellsBySuggestion(available, sugg) {
  const sug = [], rest = [];
  (available || []).forEach(n => {
    const sp = spellsByName[n.toLowerCase()];
    (sp && isSuggestedSpell(sp, sugg) ? sug : rest).push(n);
  });
  return { sug, rest };
}

function isSuggestedSpell(spell, sugg) {
  return !!sugg && getSpellRoles(spell).some(r => sugg.missingSet.has(r));
}


function formatSpellMeta(spell) {
  const lvl = spell.level === 0 ? "Cantrip" : `Level ${spell.level}`;
  const school = SPELL_SCHOOLS[spell.school] || spell.school || "";
  const parts = [lvl, school].filter(Boolean);
  if (spell.time && spell.time[0]) {
    const t = spell.time[0];
    parts.push(`Casting: ${t.number || 1} ${t.unit || ""}`.trim());
  }
  if (spell.range) {
    const r = spell.range;
    if (r.distance && r.distance.amount) parts.push(`Range: ${r.distance.amount} ${r.distance.type || ""}`.trim());
    else if (r.distance && r.distance.type) parts.push(`Range: ${titleCase(r.distance.type)}`);
    else if (r.type) parts.push(`Range: ${titleCase(r.type)}`);
  }
  if (spell.duration && spell.duration[0]) {
    const d = spell.duration[0];
    if (d.type === "instant") parts.push("Durasi: Instantaneous");
    else if (d.duration) parts.push(`Durasi: ${d.duration.amount || ""} ${d.duration.type || ""}`.trim() + (d.concentration ? " (Concentration)" : ""));
    else if (d.type) parts.push(`Durasi: ${titleCase(d.type)}`);
  }
  if (spell.components) {
    const c = [];
    if (spell.components.v) c.push("V");
    if (spell.components.s) c.push("S");
    if (spell.components.m) c.push("M");
    if (c.length) parts.push(`Komponen: ${c.join("/")}`);
  }
  return parts.join(" · ");
}


// Ringkasan 1 baris "spell ini ngapain" -- ditampilkan langsung di bawah spell yang
// dipilih (tanpa perlu hover), sejalan dengan deskripsi singkat Species & Background.
const spellShortCache = {};

function spellShortDesc(spellName, max = 160) {
  const key = `${(spellName || "").toLowerCase()}|${max}`;
  if (spellShortCache[key] !== undefined) return spellShortCache[key];
  const spell = spellsByName[(spellName || "").toLowerCase()];
  if (!spell) return (spellShortCache[key] = "");
  return (spellShortCache[key] = shortenText(flattenEntriesToText(spell.entries), max));
}


// Teks penjelasan lengkap (plain text) untuk atribut title -> tooltip saat hover.
// Di-cache: spellsByName tidak berubah setelah load, sementara tooltip ini dipakai di
// banyak dropdown (P6, opsi feat Magic Initiate dkk.) yang dirender ulang tiap refreshAll().
const spellTooltipCache = {};

function formatSpellTooltip(spellName) {
  const key = (spellName || "").toLowerCase();
  if (spellTooltipCache[key] !== undefined) return spellTooltipCache[key];
  const spell = spellsByName[key];
  if (!spell) return "";
  const body = flattenEntriesToText(spell.entries).slice(0, 600);
  const higher = spell.entriesHigherLevel ? "\n\nDi level lebih tinggi: " + flattenEntriesToText(spell.entriesHigherLevel).slice(0, 300) : "";
  return (spellTooltipCache[key] = `${spell.name} [${spell.source}]\n${formatSpellMeta(spell)}\nPeran: ${spellRoleText(spell)}\n\n${body}${higher}`);
}


// Teks penjelasan lengkap (plain text) untuk feat -> tooltip saat hover, sama seperti
// formatSpellTooltip. Dipakai di semua <select> yang isinya nama feat (Background Feat,
// Species Feat, General/Epic Boon/Fighting Style feat di P4) -- termasuk featsByCategory()
// yang dipanggil per-fitur ASI/Epic Boon di SETIAP refreshAll(), jadi di-cache (featDataMap
// tidak pernah berubah setelah load5eData() sekali jalan) supaya tidak menghitung ulang
// ~95-197 feat tiap render dan bikin app lemot.
const featTooltipCache = {};

function formatFeatTooltip(featName) {
  if (featTooltipCache[featName] !== undefined) return featTooltipCache[featName];
  const feat = featDataMap[featName];
  if (!feat) return "";
  const cat = FEAT_CATEGORY_LABELS[feat.category] || feat.category || "";
  const body = flattenEntriesToText(feat.entries).slice(0, 700);
  return (featTooltipCache[featName] = `${featName}${cat ? " [" + cat + "]" : ""}\n\n${body}`);
}


// Mekanik spell dari data 5etools: dadu damage (termasuk scaling cantrip sesuai level
// karakter lewat scalingLevelDice), jenis damage, saving throw + DC, spell attack, kondisi.
function getSpellMechanics(s, { abMod, pb, hasAbility }) {
  const chips = [];
  const dmgTypes = (s.damageInflict || []).map(titleCase);
  const lvl = characterState.level;

  const scalings = Array.isArray(s.scalingLevelDice) ? s.scalingLevelDice : (s.scalingLevelDice ? [s.scalingLevelDice] : []);
  let diceShown = false;
  scalings.forEach(sc => {
    let cur = null;
    Object.entries(sc.scaling || {}).map(([k, v]) => [parseInt(k, 10), v]).sort((a, b) => a[0] - b[0])
      .forEach(([k, v]) => { if (lvl >= k) cur = v; });
    if (cur) {
      chips.push(`🎲 ${cur}${sc.label ? " " + sc.label : (dmgTypes.length ? " " + dmgTypes.join("/") : "")} (di Lv ${lvl})`);
      diceShown = true;
    }
  });
  if (!diceShown) {
    const dice = [...flatEntriesRaw(s.entries).matchAll(/\{@(?:damage|dice) ([^}|]+)/g)].map(m => m[1].trim());
    if (dice.length) chips.push(`🎲 ${[...new Set(dice)].slice(0, 3).join(" / ")}${dmgTypes.length ? " " + dmgTypes.join("/") : ""}`);
    else if (dmgTypes.length) chips.push(`Damage: ${dmgTypes.join("/")}`);
  }
  if (Array.isArray(s.savingThrow) && s.savingThrow.length) {
    chips.push(`Save ${s.savingThrow.map(titleCase).join("/")}${hasAbility ? ` · DC ${8 + pb + abMod}` : ""}`);
  }
  if (Array.isArray(s.spellAttack) && s.spellAttack.length) {
    chips.push(`${s.spellAttack.map(x => ({ M: "Melee", R: "Ranged" })[x] || x).join("/")} spell attack${hasAbility ? ` ${formatModifier(pb + abMod)}` : ""}`);
  }
  if ((s.conditionInflict || []).length) chips.push(`Kondisi: ${s.conditionInflict.map(titleCase).join(", ")}`);
  if (s.duration && s.duration[0] && s.duration[0].concentration) chips.push("Concentration");
  if (s.meta && s.meta.ritual) chips.push("Ritual");
  return chips;
}


// ------------------------------------------------------------------------
// Semua yang DIDAPAT OTOMATIS (tanpa perlu memilih) dari Class/Species/Background:
// proficiency armor & weapon, saving throw, tool, skill tetap, spell bawaan,
// feat bawaan, dan equipment awal. Dikumpulkan supaya pemain tidak perlu
// menebak mana yang sudah otomatis dimiliki dan mana yang harus dipilih.
// ------------------------------------------------------------------------
function collectAutoGrants() {
  const out = [];
  const cls = classDataMap[characterState.class];
  const race = raceDataMap[characterState.race];
  const bg = backgroundDataMap[characterState.background];
  const label = k => (SKILLS.find(s => s.key === k) || { label: titleCase(k) }).label;

  if (cls) {
    const g = [];
    if ((cls.armorProf || []).length) g.push(["Armor Training", cls.armorProf.map(a => titleCase(String(a))).join(", ")]);
    if ((cls.weaponProf || []).length) g.push(["Weapon Proficiency", cls.weaponProf.map(w => titleCase(String(w))).join(", ")]);
    if ((cls.toolProf || []).length) g.push(["Tool Proficiency", cls.toolProf.join(", ")]);
    if ((cls.savingThrows || []).length) g.push(["Saving Throw Proficiency", cls.savingThrows.join(", ")]);
    if ((cls.skillsFixed || []).length) g.push(["Skill (otomatis)", cls.skillsFixed.map(label).join(", ")]);
    g.push(["Hit Die", cls.hitDie]);
    if (cls.spellcastingAbility) g.push(["Spellcasting Ability", cls.spellcastingAbility.toUpperCase()]);
    const featGranted = getGrantedSpells().filter(s => !String(s.from).startsWith("Subclass"));
    if (featGranted.length) g.push(["Spell/cantrip tetap dari fitur", featGranted.map(s => `${s.name} (${spellLevelLabel(s.level)}, dari ${s.from})`).join(", ")]);
    const chosenOpts = getOwnedFeaturesUpToLevel().filter(f => f.chosenFrom);
    if (chosenOpts.length) g.push(["Opsi fitur yang dipilih", chosenOpts.map(f => `${f.chosenFrom}: ${f.name}`).join(", ")]);
    const extraCantrips = getExtraCantripCount();
    if (extraCantrips) g.push(["Cantrip ekstra dari opsi fitur", `+${extraCantrips} (sudah ditambahkan ke slot cantrip P6)`]);
    if (g.length) out.push({ sumber: `Class — ${characterState.class}`, items: g });
  }

  if (race) {
    // Trait sesungguhnya (darkvision/speed/spell bawaan, dll.) dibaca dari sub-species
    // TERPILIH kalau Species ini punya varian (lihat getResolvedRace()) -- base race
    // dipakai fallback kalau varian belum dipilih.
    const r = getResolvedRace();
    const g = [];
    const fixedSkills = parseSkillChoice(r.skillProficiencies).fixed;
    if (fixedSkills.length) g.push(["Skill (otomatis)", fixedSkills.map(label).join(", ")]);
    if (r.speed) g.push(["Speed", typeof r.speed === "number" ? `${r.speed} ft` : Object.entries(r.speed).map(([k, v]) => `${titleCase(k)} ${v} ft`).join(", ")]);
    if (Array.isArray(r.size) && r.size.length) g.push(["Size", getSizeText() + (r.size.length > 1 && !characterState.choices.speciesSize ? " (belum dipilih, lihat P1)" : "")]);
    if (r.darkvision) g.push(["Darkvision", `${r.darkvision} ft`]);
    if (Array.isArray(r.resist)) {
      // resist bisa berisi string ("acid") ATAU struktur pilihan {choose:{from:[...]}}
      // (mis. Dragonborn/Tiefling SEBELUM lineage-nya dipilih -- placeholder "salah satu dari").
      const parts = r.resist.map(x => {
        if (typeof x === "string") return titleCase(x);
        if (x && x.choose && Array.isArray(x.choose.from)) return `pilih 1: ${x.choose.from.map(titleCase).join("/")}`;
        return null;
      }).filter(Boolean);
      if (parts.length) g.push(["Damage Resistance", parts.join(", ")]);
    }
    if (Array.isArray(r.creatureTypes)) g.push(["Creature Type", r.creatureTypes.map(titleCase).join(", ")]);
    if ((r.traitTags || []).length) g.push(["Trait Tags", r.traitTags.join(", ")]);
    if (Array.isArray(r.additionalSpells)) {
      const spellNames = [];
      r.additionalSpells.forEach(entry => {
        JSON.stringify(entry).replace(/"([a-z'’\- ]+)\|xphb(?:#c)?"/gi, (m, nm) => { spellNames.push(titleCase(nm)); return m; });
      });
      if (spellNames.length) g.push(["Spell bawaan Species", [...new Set(spellNames)].map(n => {
        const sp = spellsByName[n.toLowerCase()];
        return sp ? `${sp.name} (${spellLevelLabel(sp.level)})` : n;
      }).join(", ")]);
    }
    if (race.variants.length && !characterState.choices.speciesVariant) g.push([`⚠ ${race.variantLabel}`, "belum dipilih -- lihat P1."]);
    if (g.length) out.push({ sumber: `Species — ${characterState.race}`, items: g });
  }

  // Subclass: spell yang selalu siap + fitur bawaan
  const subName = characterState.subclass;
  const sub = cls && cls.subclassData ? cls.subclassData[subName] : null;
  if (sub) {
    const g = [];
    const grantedSpells = getSubclassGrantedSpells();
    if (grantedSpells.length) {
      g.push(["Spell selalu siap", grantedSpells.map(s => `${s.name} (${spellLevelLabel(s.level)}, sejak Lv karakter ${s.gainedAt})`).join(", ")]);
    }
    const feats = (sub.features || []).filter(f => f.level <= characterState.level);
    if (feats.length) g.push(["Fitur Subclass", feats.map(f => `${f.name} (Lv ${f.level})`).join(", ")]);
    if (g.length) out.push({ sumber: `Subclass — ${subName}`, items: g });
  }

  // Proficiency EKSTRA yang datang dari teks fitur class/subclass (bukan dari field
  // proficiency data class) -- mis. Martial Training, Battle Ready, Iron Mind.
  // Ditampilkan terpisah supaya pemain tahu kenapa angkanya beda dari class dasarnya.
  const fg = getFeatureProficiencyGrants();
  const fgItems = [];
  fg.armor.forEach(x => fgItems.push([`Armor Training (${x.label})`, x.categories.map(c => titleCase(c)).join(", ")]));
  fg.weapons.forEach(x => fgItems.push([`Weapon Proficiency (${x.label})`, x.desc]));
  fg.saves.forEach(x => fgItems.push([`Saving Throw (${x.label})`, x.ability.toUpperCase()]));
  fg.skills.forEach(x => fgItems.push([`Skill otomatis (${x.label})`, x.keys.map(label).join(", ")]));
  fg.tools.forEach(x => fgItems.push([`Tool Proficiency (${x.label})`, x.names.join(", ")]));
  const featureExp = getFeatureExpertiseSkills();
  if (featureExp.length) fgItems.push(["Expertise dari fitur", featureExp.map(label).join(", ")]);
  const spdCond = getSpeedBonusesAll().conditional;
  if (spdCond.length) fgItems.push(["Bonus Speed bersyarat (bukan Speed normal)", spdCond.map(b => `${b.label} +${b.amount} ft`).join(", ")]);
  if (fgItems.length) out.push({ sumber: "Dari fitur Class/Subclass", items: fgItems });

  if (bg) {
    const g = [];
    if (bg.skills.length) g.push(["Skill (otomatis)", bg.skills.map(label).join(", ")]);
    if (findFeatName(bg.featKey)) g.push(["Feat Background (otomatis)", findFeatName(bg.featKey)]);
    if (bg.abilityBonus && bg.abilityBonus.note) g.push(["Bonus Ability", bg.abilityBonus.note]);
    if (g.length) out.push({ sumber: `Background — ${characterState.background}`, items: g });
  }

  // Feat yang sudah dipilih/diberikan -> efeknya otomatis berlaku
  const feats = [];
  if (characterState.choices.feat) feats.push(characterState.choices.feat);
  if (characterState.choices.speciesFeat) feats.push(characterState.choices.speciesFeat);
  Object.values(characterState.choices.levelChoices).forEach(v => {
    if (v && featDataMap[v]) feats.push(v);
  });
  if (feats.length) {
    out.push({ sumber: "Feat yang aktif", items: [...new Set(feats)].map(f => [f, (featDataMap[f] && featDataMap[f].category === "O") ? "Origin feat" : "berlaku otomatis"]) });
  }

  return out;
}


// ------------------------------------------------------------------------
// Kartu "🏅 Feats" ringkas di ATAS Summary (char sheet resmi 2024 punya kotak Feats
// sendiri, jadi ini harus gampang dicari -- bukan terkubur di dasar Buku Catatan).
// Yang terlihat: nama + kategori + satu baris manfaat inti. Detail penuhnya dibuka
// dengan tap, jadi tetap padat tapi tidak kehilangan informasi.
// ------------------------------------------------------------------------
function getActiveFeatEntries() {
  const seen = new Map();
  const add = (name, from) => {
    if (!name || !featDataMap[name]) return;
    if (!seen.has(name)) seen.set(name, { name, meta: featDataMap[name], from: [from] });
    else seen.get(name).from.push(from);
  };
  add(characterState.choices.feat, "Background");
  add(characterState.choices.speciesFeat, "Species");
  Object.entries(characterState.choices.levelChoices).forEach(([key, v]) => {
    if (typeof v === "string" && featDataMap[v]) add(v, `Level ${key.split("::")[0]}`);
  });
  return [...seen.values()];
}


// --- Penjelasan per pilihan (dipakai untuk title <option>, title <select>, dan hint di P1) ---
function describeClass(name) {
  const c = classDataMap[name];
  if (!c) return "";
  const clean = arr => (arr || []).map(x => titleCase(cleanTagText(String(x)))).join(", ") || "-";
  return `${name}\nHit Die: ${c.hitDie} · Ability utama: ${c.primary || "-"}\nSaving Throw: ${(c.savingThrows || []).join(", ") || "-"}\nArmor: ${clean(c.armorProf)}\nSenjata: ${clean(c.weaponProf)}\n${c.casterProgression ? `Spellcaster (pakai ${(c.spellcastingAbility || "").toUpperCase()}).` : "Bukan spellcaster (kecuali lewat subclass tertentu)."}`;
}


function describeSpecies(key) {
  if (!raceDataMap[key]) return "";
  // Deskripsi cerita "Species ini apa sih?" dari fluff-races.json (5e.tools memisahkan
  // teks cerita dari data mekanik) -- ditaruh paling atas karena itu yang pertama
  // dicari pemula sebelum melihat angka.
  const story = getSpeciesStory(key);
  return `${key}${story ? `\n\n${shortenText(story, 500)}\n` : ""}\n${describeSpeciesMechanics(key)}`;
}


// Teks cerita Species. Nama di dropdown bisa berlabel "(SOURCE)" untuk nama kembar
// antarbuku, jadi dicari pakai nama asli + source dari data race-nya.
function getSpeciesStory(key) {
  const race = raceDataMap[key];
  if (!race) return "";
  const baseName = (race.raw && race.raw.name) || key;
  return getFluffText(raceFluffMap, baseName, race.source);
}


function getBackgroundStory(name) {
  const bg = backgroundDataMap[name];
  if (!bg) return "";
  return getFluffText(backgroundFluffMap, name, bg.source);
}


function describeVariant(raceKey, variantId) {
  const race = raceDataMap[raceKey];
  const v = race && (race.variants || []).find(x => x.id === variantId);
  if (!v) return "";
  const entry = (v.resolved.entries || []).find(e => e && e.name && (e.name.startsWith(race.variantLabel) || e.name.includes(variantId)));
  const extra = [v.resolved.darkvision ? `Darkvision ${v.resolved.darkvision} ft` : "", Array.isArray(v.resolved.resist) && typeof v.resolved.resist[0] === "string" ? `Resistance: ${v.resolved.resist.map(titleCase).join(", ")}` : ""].filter(Boolean).join(" · ");
  return `${variantId}${extra ? `\n${extra}` : ""}${entry ? `\n\n${flattenEntriesToText(entry.entries).slice(0, 450)}` : ""}`;
}


function describeBackground(name) {
  const bg = backgroundDataMap[name];
  if (!bg) return "";
  const skills = bg.skills.map(k => (SKILLS.find(s => s.key === k) || { label: titleCase(k) }).label).join(", ") || "-";
  const feat = bg.featCategories ? `pilih 1 feat ${bg.featCategories.map(c => FEAT_CATEGORY_LABELS[c] || c).join("/")}` : (findFeatName(bg.featKey) || "-");
  const ability = (bg.abilityBonus.eligible || []).map(a => a.toUpperCase()).join("/") || "-";
  const story = getBackgroundStory(name); // "background ini apa sih?" -- dari fluff-backgrounds.json
  return `${name}${story ? `\n\n${shortenText(story, 500)}\n` : ""}\nSkill: ${skills}\nFeat: ${feat}\nBonus ability ke: ${ability}`;
}


function describeArmor(name) {
  const a = armorList.find(x => x.name === name);
  if (!a) return "";
  const dex = a.category === "light" ? " + DEX" : a.category === "medium" ? " + DEX (maks +2)" : " (DEX tidak dihitung)";
  const cls = classDataMap[characterState.class];
  const prof = isArmorProficient(a, cls);
  const profNote = cls ? (prof ? "✓ Class-mu mahir armor ini." : "⚠ Class-mu TIDAK mahir -- Disadvantage STR/DEX & tidak bisa merapal spell selagi memakainya.") : "";
  return `${a.name} (${a.label})\nAC: ${a.ac}${dex}${a.strength ? `\nButuh STR ${a.strength}, kalau kurang Speed turun 10 ft` : ""}${a.stealth ? "\nStealth: Disadvantage" : ""}\nBerat: ${a.weight} lb${profNote ? `\n${profNote}` : ""}`;
}


function skillTip(k) {
  const s = SKILLS.find(x => x.key === k);
  return s ? `${s.label} (${s.ability.toUpperCase()}): ${SKILL_INFO[k] || ""}` : titleCase(String(k));
}


// Penjelasan generik utk nilai opsi di P4 & opsi feat: spell:/skill:/exp:/ability:/lang:, nama feat, atau nama subclass.
function optionTip(v) {
  if (!v) return "";
  if (v.startsWith("spell:")) return formatSpellTooltip(v.slice(6));
  if (v.startsWith("skill:") || v.startsWith("exp:")) return skillTip(v.slice(v.indexOf(":") + 1));
  if (v.startsWith("ability:")) return ABILITY_INFO[v.slice(8)] || "";
  if (v.startsWith("lang:")) return LANGUAGE_INFO[v.slice(5)] || "";
  if (featDataMap[v]) return formatFeatTooltip(v);
  if (findOptionalFeature(v)) return featureChoiceTip(v); // Eldritch Invocation, Metamagic, Maneuver, ...
  const cls = classDataMap[characterState.class];
  const sub = cls && cls.subclassData && cls.subclassData[v];
  if (sub) {
    const feats = (sub.features || []).slice(0, 5).map(f => `Lv${f.level} ${f.name}`).join(" · ");
    return `${v}\n${feats}\n\n${flattenEntriesToText(((sub.features || [])[0] || {}).entries).slice(0, 400)}`;
  }
  return "";
}


// Jumlah hal WAJIB yang belum diisi per langkah -> badge di tab navigasi.
// Hanya MEMBACA state (tidak mengubah apa pun). Langkah tanpa angka = opsional (P5, Summary).
function getStepStatus() {
  const st = characterState;
  const race = raceDataMap[st.race];
  const cls = classDataMap[st.class];
  const bg = backgroundDataMap[st.background];
  const filled = arr => (arr || []).filter(Boolean).length;
  const status = {};

  status[1] = [!st.identity.name.trim(), !st.race, !!(race && race.variants.length && !st.choices.speciesVariant), !st.class, !st.background]
    .filter(Boolean).length;
  status[2] = Math.max(0, POINT_BUY_TOTAL - st.pointsUsed);
  if (!cls) return status;

  const slotGap = (ch, arr) => (ch.from.length && ch.count) ? Math.max(0, ch.count - filled(arr)) : 0;
  status[3] = slotGap(cls.skillChoice, st.choices.classSkills)
    + slotGap(parseSkillChoice(race && race.raw ? race.raw.skillProficiencies : null), st.choices.speciesSkills);

  let p4 = countPendingLevelChoices();
  const feats = [...new Set([st.choices.feat, st.choices.speciesFeat,
    ...Object.values(st.choices.levelChoices).filter(v => v && featDataMap[v])].filter(Boolean))];
  feats.forEach(f => getFeatChoiceSpecs(f).forEach(spec => { if (spec.options.length && !st.choices.featOptions[spec.key]) p4++; }));
  if (getSpeciesFeatSpec() && !st.choices.speciesFeat) p4++;
  if (bg && bg.featCategories && !st.choices.feat) p4++;
  status[4] = p4;

  status[6] = getCasterInfo()
    ? Math.max(0, getCantripCount() - filled(st.spells[0]))
      + Math.max(0, getPreparedSpellCount() - countChosenLeveledSpells())
      + getFeatureSpellChoices().filter(fs => !(st.featureSpells || {})[fs.key]).length
    : 0;
  return status;
}
