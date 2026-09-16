// --------------------------------------------------------------------------
// 10-repository.js -- REPOSITORY DATA 5e.tools
// Satu-satunya layer yang melakukan fetch() ke 5e.tools & menyimpan hasilnya (raceDataMap dkk).
// Semua konsumen (rules-engine, views) bergantung pada BENTUK data yang sudah dinormalisasi
// di sini, bukan pada detail fetch/parsing mentahnya (DIP) -- kalau 5e.tools mengubah skema,
// perbaikannya cukup di file ini.
// --------------------------------------------------------------------------


// Dedupe generik: dari list entri ber-"source", ambil 1 entri terbaik per nama,
// PRIORITASKAN source "XPHB" (5.5e / 2024) kalau ada.
function dedupePreferXPHB(list) {
  const bestByName = {};
  list.forEach(item => {
    const existing = bestByName[item.name];
    if (!existing || item.source === "XPHB") {
      if (!existing || existing.source !== "XPHB") bestByName[item.name] = item;
    }
  });
  return Object.values(bestByName).sort((a, b) => a.name.localeCompare(b.name));
}


// Cache data hasil fetch (key = nama entitas)
let raceDataMap = {};       // { bonus, note, source, raw }

let classDataMap = {};      // { source, hitDie, hitDieFaces, primary, savingThrows, skillChoice:{from,count}, armorProf, weaponProf, features:[{name,level,entries}], desc }

let backgroundDataMap = {}; // { source, skills:[...], featKey, abilityBonus:{bonus,note}, entries }

let featDataMap = {};       // { source, prerequisite, entries }

let armorList = [];         // [{name,category,label,ac,strength,stealth,weight,source}]

let weaponList = [];        // [{name,category,ranged,dmg,dmgType,weight,source}]

let spellsByName = {};      // { "fire bolt": { name, level, school, time, range, entries, ... } }

let classSpellsByLevel = {};// { "Wizard": { 0: [nama...], 1: [...] } }

let spellClassLookup = null;// isi mentah gendata-spell-source-lookup.json

let spellSourcebookCount = 0;

let subclassSpellsByLevel = {}; // { "Fighter|Eldritch Knight": { 0: [...], 1: [...] } }

let bestiaryIndex = null;          // isi bestiary/index.json (source -> file)

const bestiaryFilePromises = {};   // cache fetch per file bestiary

const creatureCache = {};          // { "steel defender|EFA": monster | null }

const creatureLoading = new Set();

let toolItemList = [];      // nama tool (utk feat Skilled dll.)

let instrumentItemList = [];// nama alat musik (utk feat Musician)

// Optional feature (Eldritch Invocation/Metamagic/Maneuver/dll.) -> penjelasan efeknya.
// Key ganda: "nama|source" (persis) DAN "nama" lowercase (ref di file class sering tanpa source).
let optionalFeatureMap = {};

// Deskripsi cerita Species & Background (fluff) -> { "nama|source": teks, "nama": teks }
let raceFluffMap = {};

let backgroundFluffMap = {};


/* ==========================================================================
   ORKESTRATOR FETCH 5e.tools
   ========================================================================== */
async function load5eData() {
  // TAHAP 1 (harus selesai lebih dulu):
  //  - optionalfeatures: dibaca resolveOwnedFeatures() saat loadClassData() membangun
  //    daftar fitur, supaya pilihan Eldritch Invocation/Metamagic/Maneuver langsung
  //    membawa penjelasan efeknya (bukan cuma nama).
  //  - fluff: dibaca describeSpecies()/describeBackground() yang dipakai loadRaceData()/
  //    loadBackgroundData() saat mengisi tooltip <option> (tooltip di-set sekali saja).
  // Keduanya gagal-aman: kalau fetch-nya gagal, app tetap jalan tanpa deskripsi tambahan.
  await Promise.all([loadOptionalFeatureData(), loadFluffData()]);
  await Promise.all([loadRaceData(), loadClassData(), loadBackgroundData(), loadFeatData(), loadEquipmentData(), loadSpellData()]);
}


async function loadOptionalFeatureData() {
  try {
    const res = await fetch(OPTIONALFEATURES_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const all = (Array.isArray(json.optionalfeature) ? json.optionalfeature : [])
      .filter(o => o && o.name && !isExcludedSource(o.source)); // tetap tunduk blocklist DM
    optionalFeatureMap = {};
    all.forEach(o => {
      const entry = {
        name: o.name, source: o.source, entries: o.entries || null,
        featureType: Array.isArray(o.featureType) ? o.featureType : [],
        prerequisite: o.prerequisite || null
      };
      optionalFeatureMap[`${o.name}|${o.source}`] = entry;
      // Ref di file class biasanya tanpa source ("Pact of the Chain") -> index nama polos,
      // XPHB diprioritaskan kalau ada nama kembar antarbuku.
      const k = o.name.toLowerCase();
      if (!optionalFeatureMap[k] || o.source === "XPHB") optionalFeatureMap[k] = entry;
    });
  } catch (err) {
    console.warn("[loadOptionalFeatureData] gagal; pilihan optional feature tampil tanpa penjelasan.", err);
  }
}


// Cari optional feature dari string ref 5etools ("Nama" atau "Nama|SOURCE").
function findOptionalFeature(ref) {
  const s = String(ref || "");
  if (!s) return null;
  return optionalFeatureMap[s] || optionalFeatureMap[s.split("|")[0].toLowerCase()] || null;
}


/* ---- FLUFF (deskripsi cerita Species & Background) ----------------------- */
async function loadFluffData() {
  const grab = async (url, key, target) => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      (Array.isArray(json[key]) ? json[key] : []).forEach(f => {
        if (!f || !f.name) return;
        // Blocklist DM berlaku untuk SEMUA data, teks cerita pun tidak dikecualikan --
        // supaya deskripsi dari buku yang diblokir tidak pernah ikut terindeks/terpakai.
        if (isExcludedSource(f.source)) return;
        const text = flattenEntriesToText(f.entries).trim();
        if (!text) return;
        target[`${f.name}|${f.source}`] = text;
        if (!target[f.name] || f.source === "XPHB") target[f.name] = text;
      });
    } catch (err) {
      console.warn(`[loadFluffData] gagal memuat ${url}; deskripsi cerita dilewati.`, err);
    }
  };
  await Promise.all([
    grab(FLUFF_RACES_API_URL, "raceFluff", raceFluffMap),
    grab(FLUFF_BACKGROUNDS_API_URL, "backgroundFluff", backgroundFluffMap)
  ]);
}


// Deskripsi cerita + versi pendeknya (untuk teks hint yang tampil tanpa hover).
function getFluffText(map, name, source) {
  return map[`${name}|${source}`] || map[name] || "";
}


/* ---- SPELLS -------------------------------------------------------------- */
async function loadSpellData() {
  const status = document.getElementById("spell-load-status");
  if (status) status.textContent = "Memuat data Spell dari 5e.tools...";

  try {
    // 1) Ambil daftar file spell (per sourcebook), buang source yang diblokir
    //    SEBELUM di-fetch -- mis. PHB, XGE, TCE, AI diblokir DM, jadi tidak diunduh sama sekali.
    const indexJson = await fetch(SPELLS_INDEX_URL).then(r => {
      if (!r.ok) throw new Error(`HTTP ${r.status} (spells/index)`);
      return r.json();
    });
    const allowedFiles = Object.entries(indexJson).filter(([src]) => !isExcludedSource(src));

    const [spellFiles, lookupJson] = await Promise.all([
      Promise.all(allowedFiles.map(([, file]) =>
        fetch(SPELLS_BASE_URL + file).then(r => r.ok ? r.json() : { spell: [] }).catch(() => ({ spell: [] }))
      )),
      fetch(SPELL_LOOKUP_API_URL).then(r => {
        if (!r.ok) throw new Error(`HTTP ${r.status} (lookup)`);
        return r.json();
      })
    ]);

    // 2) Index semua spell yang lolos filter (simpan juga detail utk hover & catatan)
    spellsByName = {};
    spellFiles.forEach(json => {
      (json.spell || []).forEach(s => {
        if (isExcludedSource(s.source)) return;
        const key = s.name.toLowerCase();
        const existing = spellsByName[key];
        // Kalau nama sama muncul di beberapa source, prioritaskan XPHB (2024)
        if (existing && existing.source === "XPHB") return;
        spellsByName[key] = {
          name: s.name, level: s.level, school: s.school, source: s.source,
          time: s.time, range: s.range, components: s.components, duration: s.duration,
          entries: s.entries, entriesHigherLevel: s.entriesHigherLevel,
          // detail mekanik untuk ringkasan Summary (dadu, save, serangan, scaling cantrip)
          damageInflict: s.damageInflict, savingThrow: s.savingThrow, spellAttack: s.spellAttack,
          scalingLevelDice: s.scalingLevelDice, conditionInflict: s.conditionInflict, meta: s.meta,
          // tag resmi 5etools -> dipakai menentukan PERAN spell (serangan/penyembuh/
          // kontrol/area/pertahanan/utility) untuk saran pemilihan spell di P6.
          miscTags: s.miscTags, areaTags: s.areaTags, abilityCheck: s.abilityCheck,
          damageResist: s.damageResist, damageImmune: s.damageImmune, conditionImmune: s.conditionImmune
        };
      });
    });

    spellClassLookup = lookupJson;
    rebuildClassSpellLists();

    spellSourcebookCount = allowedFiles.length;
    updateSpellLoadStatus();
    refreshAll();
  } catch (err) {
    console.warn("[loadSpellData] gagal.", err);
    if (status) status.textContent = "⚠ Gagal memuat data Spell dari 5e.tools (offline).";
  }
}


// Bangun daftar spell per class DARI SOURCE CLASS YANG BENAR.
// Penting: tabel lookup memisahkan spell list per edisi class --
//   class.PHB.Wizard  = daftar 2014      class.XPHB.Wizard = daftar 2024
//   class.TCE.Artificer                  class.EFA.Artificer
// Sebelumnya kode ini menelusuri SEMUA classSource sekaligus, sehingga daftar
// 2014 & 2024 tercampur dan Monk ikut "jadi caster" gara-gara 1 entri nyasar
// di class.PHB.Monk. Sekarang tiap class hanya memakai source yang benar-benar
// dipilih di classDataMap (mis. Wizard -> XPHB, Artificer -> EFA).
function rebuildClassSpellLists() {
  classSpellsByLevel = {};
  if (!spellClassLookup) return;

  // Map: nama class -> source class yang dipakai aplikasi
  const wantedSource = {};
  Object.entries(classDataMap).forEach(([name, meta]) => { wantedSource[name] = meta.source; });

  Object.values(spellClassLookup).forEach(spellsInSource => {
    Object.entries(spellsInSource).forEach(([spellNameLower, meta]) => {
      const spell = spellsByName[spellNameLower];
      if (!spell || !meta || !meta.class) return;

      Object.entries(meta.class).forEach(([classSource, classes]) => {
        if (isExcludedSource(classSource)) return;
        Object.entries(classes).forEach(([className, allowed]) => {
          if (allowed !== true) return;
          // Hanya terima kalau source-nya cocok dengan versi class yang dipakai.
          // Kalau class itu belum termuat, lewati (jangan asal comot).
          if (wantedSource[className] !== classSource) return;

          classSpellsByLevel[className] = classSpellsByLevel[className] || {};
          const bucket = classSpellsByLevel[className][spell.level] = classSpellsByLevel[className][spell.level] || [];
          if (!bucket.includes(spell.name)) bucket.push(spell.name);
        });
      });
    });
  });

  // Spell list SUBCLASS caster (Eldritch Knight, Arcane Trickster) ada di key "subclass"
  // tabel lookup: subclass[classSrc][Class][subSrc][shortName].
  subclassSpellsByLevel = {};
  Object.values(spellClassLookup).forEach(spellsInSource => {
    Object.entries(spellsInSource).forEach(([spellNameLower, meta]) => {
      const spell = spellsByName[spellNameLower];
      if (!spell || !meta || !meta.subclass) return;
      Object.entries(meta.subclass).forEach(([classSource, classes]) => {
        Object.entries(classes || {}).forEach(([className, bySubSrc]) => {
          if (wantedSource[className] !== classSource) return;
          Object.entries(bySubSrc || {}).forEach(([subSrc, byShort]) => {
            if (isExcludedSource(subSrc)) return;
            Object.keys(byShort || {}).forEach(shortName => {
              const k = `${className}|${shortName}`;
              subclassSpellsByLevel[k] = subclassSpellsByLevel[k] || {};
              const bucket = subclassSpellsByLevel[k][spell.level] = subclassSpellsByLevel[k][spell.level] || [];
              if (!bucket.includes(spell.name)) bucket.push(spell.name);
            });
          });
        });
      });
    });
  });

  [classSpellsByLevel, subclassSpellsByLevel].forEach(map => Object.values(map).forEach(byLevel => {
    Object.values(byLevel).forEach(list => list.sort((a, b) => a.localeCompare(b)));
  }));
  updateSpellLoadStatus();
}


function updateSpellLoadStatus() {
  const status = document.getElementById("spell-load-status");
  if (!status || !spellSourcebookCount) return;
  status.textContent = `✓ ${Object.keys(spellsByName).length} spell dari ${spellSourcebookCount} sourcebook · `
    + `${Object.keys(classSpellsByLevel).length} class punya spell list (sesuai blocklist DM, tiap class pakai spell list dari edisi class-nya sendiri).`;
}


/* ---- RACES ------------------------------------------------------------- */
async function loadRaceData() {
  const select = document.getElementById("raceSelect");
  const status = document.getElementById("race-load-status");
  if (status) status.textContent = "Memuat data Species dari 5e.tools...";

  try {
    const res = await fetch(RACES_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const allRaces = Array.isArray(json.race) ? json.race : [];

    // Index LENGKAP (tidak difilter blocklist) -- dipakai untuk resolusi "_copy"
    // (mis. Boggart|LFL menyalin dari Goblin|MPMM; MPMM sendiri diblokir DM, tapi
    // datanya tetap sah dipakai sbg TEMPLATE, bukan ditampilkan sbg opsi Species).
    rawRaceIndex = {};
    allRaces.forEach(r => { rawRaceIndex[`${r.name}|${r.source}`] = r; });

    const allowed = allRaces.filter(r => !isExcludedSource(r.source));
    // Semua species yang lolos blocklist ditampilkan, seperti 5etools. Nama kembar
    // dari buku berbeda (mis. Elf XPHB & Elf LFL) dibedakan dengan label "(SOURCE)";
    // versi XPHB tetap memakai nama polos.
    const nameCount = {};
    allowed.forEach(r => { nameCount[r.name] = (nameCount[r.name] || 0) + 1; });
    const coreRaces = allowed
      .map(r => ({ r, key: nameCount[r.name] > 1 && r.source !== "XPHB" ? `${r.name} (${r.source})` : r.name }))
      .sort((a, b) => a.key.localeCompare(b.key));
    if (coreRaces.length === 0) throw new Error("Data race kosong setelah difilter");

    raceDataMap = {};
    select.innerHTML = '<option value="">-- Pilih Species --</option>';
    coreRaces.forEach(({ r, key }) => {
      const parsed = parseAbilityBonus(r.ability, r.source);
      const resolvedBase = resolveRaceCopyBase(r);
      const variants = buildRaceVariants(r, resolvedBase);
      raceDataMap[key] = {
        bonus: parsed.bonus, note: parsed.note, source: r.source, raw: r,
        resolvedBase, variantLabel: variants.label, variants: variants.list
      };
      const opt = document.createElement("option");
      opt.value = key; opt.textContent = key;
      select.appendChild(opt);
    });

    if (status) status.textContent = `✓ ${coreRaces.length} species dimuat dari 5e.tools (sesuai blocklist DM).`;

    if (characterState.race && raceDataMap[characterState.race]) select.value = characterState.race;
    else if (characterState.race) { characterState.race = ""; select.value = ""; }
    onRaceChange(select.value);
  } catch (err) {
    console.warn("[loadRaceData] gagal, memakai data bawaan.", err);
    if (status) status.textContent = "⚠ Gagal memuat dari 5e.tools — memakai data Species bawaan (offline).";
  }
}


// ------------------------------------------------------------------------
// SUB-SPECIES (Lineage/Ancestry/Legacy) -- mekanisme "_versions" 5etools.
// Sejak PHB 2024, banyak Species punya varian bernama yang mengubah 1-2 trait
// (mis. Elf: Drow/High Elf/Wood Elf Lineage; Dragonborn: 10 warna naga; Tiefling:
// Fiendish Legacy; Goliath: Giant Ancestry). Di data mentahnya varian ini TIDAK
// diberikan sebagai objek utuh -- melainkan "_versions": patch (_mod) yang
// diterapkan ke entries dasar. Fungsi di bawah ini meniru mesin resolusi
// _copy/_versions milik 5etools sendiri (DataUtil), supaya app menampilkan
// trait yang BENAR sesuai lineage yang dipilih pemain, bukan placeholder umum.
// ------------------------------------------------------------------------
let rawRaceIndex = {}; // { "Nama|SOURCE": entri mentah } -- termasuk source yang diblokir DM (dipakai sbg TEMPLATE _copy saja, tidak pernah ditampilkan sbg opsi Species)


// Ganti "{{key}}" di dalam objek (lewat JSON) dengan nilai dari `vars` -- dipakai
// Dragonborn (_abstract + _implementations, mis. {{color}}, {{damageType}}).
function substituteTemplate(obj, vars) {
  if (!vars || !Object.keys(vars).length) return obj;
  let str = JSON.stringify(obj);
  Object.entries(vars).forEach(([k, v]) => { str = str.split(`{{${k}}}`).join(v); });
  return JSON.parse(str);
}


// Terapkan operasi _mod ke array "entries": removeArr/replaceArr/prependArr/appendArr --
// 4 mode yang benar-benar dipakai data race 5etools untuk varian Species.
function applyEntriesMod(entries, mod) {
  if (!mod) return entries;
  let list = Array.isArray(entries) ? [...entries] : [];
  const ops = Array.isArray(mod) ? mod : [mod];
  ops.forEach(op => {
    if (!op || !op.mode) return;
    const items = op.items == null ? [] : (Array.isArray(op.items) ? op.items : [op.items]);
    if (op.mode === "removeArr") {
      const names = Array.isArray(op.names) ? op.names : [op.names];
      list = list.filter(e => !(e && names.includes(e.name)));
    } else if (op.mode === "replaceArr") {
      const idx = list.findIndex(e => e && e.name === op.replace);
      if (idx >= 0) list.splice(idx, 1, ...items); else list.push(...items);
    } else if (op.mode === "prependArr") {
      list = [...items, ...list];
    } else if (op.mode === "appendArr") {
      list = [...list, ...items];
    }
  });
  return list;
}


// Resolusi "_copy": beberapa Species (mis. Boggart/Faerie/Flamekin/Kithkin di LFL,
// Elf di LFL) sebenarnya adalah salinan Species LAIN + patch _mod -- termasuk
// menyalin dari source yang DIBLOKIR DM (mis. Fairy|MPMM), karena itu cuma dipakai
// sbg TEMPLATE data, bukan ditampilkan sbg opsi sendiri. Dicari dari rawRaceIndex
// (daftar lengkap, tidak difilter blocklist).
function resolveRaceCopyBase(raw) {
  if (!raw._copy) return raw;
  const target = rawRaceIndex[`${raw._copy.name}|${raw._copy.source}`];
  if (!target) return raw;
  const merged = { ...resolveRaceCopyBase(target) };
  if (raw._copy._mod) {
    Object.entries(raw._copy._mod).forEach(([key, modVal]) => {
      merged[key] = key === "entries" ? applyEntriesMod(merged.entries, modVal) : modVal;
    });
  }
  Object.entries(raw).forEach(([k, v]) => { if (k !== "_copy" && k !== "_versions") merged[k] = v; });
  return merged;
}


// Bangun daftar varian (sub-species) dari "_versions". Mendukung 2 bentuk:
//  - Bentuk sederhana: tiap versi punya name/_mod sendiri (Elf, Tiefling, Goliath, dst.)
//  - Bentuk template (Dragonborn): 1 "_abstract" (pola name/_mod ber-{{placeholder}})
//    + "_implementations" (nilai konkret tiap warna naga) -- di-expand jadi varian terpisah.
function buildRaceVariants(raw, resolvedBase) {
  if (!Array.isArray(raw._versions) || !raw._versions.length) return { label: null, list: [] };
  const out = [];
  let groupLabel = null;

  function makeVariant(versionRaw) {
    const fullName = versionRaw.name || "";
    // Kebanyakan varian bernama "Race; Lineage Name" -> ambil bagian setelah ";".
    // Dragonborn (abstract+implementations) memakai pola lain: "Dragonborn (Black)" --
    // buang nama race + tanda kurung supaya dropdown tampil "Black", bukan "Dragonborn (Black)".
    let id = fullName;
    if (fullName.includes(";")) id = fullName.split(";")[1].trim();
    else if (raw.name && fullName.startsWith(raw.name)) {
      const rest = fullName.slice(raw.name.length).trim().replace(/^\(|\)$/g, "").trim();
      if (rest) id = rest;
    }
    const resolved = { ...resolvedBase, name: fullName || resolvedBase.name };
    if (versionRaw._mod) {
      Object.entries(versionRaw._mod).forEach(([key, modVal]) => {
        if (key === "entries") {
          const ops = Array.isArray(modVal) ? modVal : [modVal];
          const rep = ops.find(o => o && o.mode === "replaceArr" && o.replace);
          if (rep && !groupLabel) groupLabel = rep.replace;
          resolved.entries = applyEntriesMod(resolved.entries, modVal);
        } else {
          resolved[key] = modVal;
        }
      });
    }
    Object.entries(versionRaw).forEach(([k, v]) => {
      if (!["name", "source", "_mod", "_abstract", "_implementations"].includes(k)) resolved[k] = v;
    });
    if (id) out.push({ id, resolved });
  }

  raw._versions.forEach(v => {
    if (v._abstract && Array.isArray(v._implementations)) {
      v._implementations.forEach(impl => {
        const vars = impl._variables || {};
        const abstractSub = substituteTemplate(v._abstract, vars);
        const implExtra = {};
        Object.entries(impl).forEach(([k, val]) => { if (k !== "_variables") implExtra[k] = val; });
        makeVariant({ ...abstractSub, ...implExtra });
      });
    } else {
      makeVariant(v);
    }
  });

  return { label: groupLabel || "Sub-Species", list: out };
}


// Objek race "jadi" untuk karakter SAAT INI: base (post-_copy) kalau belum pilih
// varian, atau hasil merge varian terpilih. Inilah yang dipakai untuk apa pun yang
// perlu trait AKTUAL (bonus spell, notebook) -- bukan raceDataMap[...].raw mentah.
function getResolvedRace() {
  const race = raceDataMap[characterState.race];
  if (!race) return null;
  if (race.variants && race.variants.length) {
    const chosen = race.variants.find(v => v.id === characterState.choices.speciesVariant);
    return chosen ? chosen.resolved : race.resolvedBase;
  }
  return race.resolvedBase;
}


// Ubah objek "ability" 5etools menjadi bonus per-atribut.
// [{dex:2}]  atau  [{cha:2, choose:{from:[...],count:2}}]
function parseAbilityBonus(abilityArr, sourceCode) {
  const bonus = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const notes = [];

  if (!Array.isArray(abilityArr) || abilityArr.length === 0) {
    // Species tanpa field "ability" memang tidak memberi bonus -- aturan 2024 (XPHB, EFA,
    // RHW, LFL, dst.): bonus datang dari Background. Jangan diisi default apa pun.
    notes.push("Species ini tidak memberi bonus ability tetap (aturan 2024: bonus berasal dari Background).");
    return { bonus, note: notes.join(" ") };
  }

  abilityArr.forEach(entry => {
    Object.entries(entry).forEach(([key, val]) => {
      if (key === "choose" && val && Array.isArray(val.from)) {
        const count = val.count || 1;
        const amount = val.amount || 1;
        const picked = val.from.slice(0, count);
        picked.forEach(ab => { if (bonus.hasOwnProperty(ab)) bonus[ab] += amount; });
        if (picked.length) notes.push(`+${amount} otomatis dipilih untuk ${picked.join("/").toUpperCase()}.`);
      } else if (bonus.hasOwnProperty(key)) {
        bonus[key] += val;
      }
    });
  });

  return { bonus, note: notes.join(" ") };
}


/* ---- CLASSES ------------------------------------------------------------ */
async function loadClassData() {
  const select = document.getElementById("input-class");
  const status = document.getElementById("class-load-status");
  if (status) status.textContent = "Memuat daftar Class dari 5e.tools (data/class/index.json)...";

  // 1) Download daftar file kelas dari index.json (bukan hardcode) -- ini juga
  //    yang membuat Artificer (class-artificer.json) otomatis ikut ter-fetch
  //    bersama kelas lainnya, tanpa perlu daftar manual.
  let classFileKeys = CLASS_FILE_KEYS_FALLBACK;
  try {
    const idxRes = await fetch(CLASS_INDEX_URL);
    if (!idxRes.ok) throw new Error(`HTTP ${idxRes.status}`);
    const idxJson = await idxRes.json();
    const keys = Object.keys(idxJson).filter(k => !CLASS_INDEX_SKIP_KEYS.includes(k));
    if (keys.length > 0) classFileKeys = keys;
  } catch (err) {
    console.warn("[loadClassData] gagal memuat class/index.json, pakai daftar kelas fallback.", err);
  }

  if (status) status.textContent = `Memuat ${classFileKeys.length} file Class dari 5e.tools (termasuk Artificer)...`;

  const results = await Promise.allSettled(classFileKeys.map(fetchClassFile));
  const newMap = {};
  let liveCount = 0;

  results.forEach((result, idx) => {
    const key = classFileKeys[idx];
    const fallbackName = key.charAt(0).toUpperCase() + key.slice(1);

    if (result.status === "fulfilled" && result.value) {
      const { classObj: c, features, subclasses, subclassData } = result.value;
      const hitDieFaces = c.hd ? c.hd.faces : (FALLBACK_CLASSES[c.name] ? FALLBACK_CLASSES[c.name].hitDieFaces : 8);
      const primary = formatPrimaryAbility(c.primaryAbility) || (FALLBACK_CLASSES[c.name] ? FALLBACK_CLASSES[c.name].primary : "-");
      // Pakai parseSkillChoice() supaya bentuk { any: 3 } juga tertangani --
      // Bard 2024 memakai bentuk itu ("pilih 3 skill apa saja"), dan sebelumnya
      // kode hanya membaca .choose sehingga Bard tidak dapat slot skill sama sekali.
      const sp = c.startingProficiencies || {};
      const skillChoice = parseSkillChoice(sp.skills);

      newMap[c.name] = {
        source: c.source,
        hitDie: `d${hitDieFaces}`,
        hitDieFaces,
        primary,
        savingThrows: (c.proficiency || []).map(s => s.toUpperCase()),
        skillChoice: { from: skillChoice.from, count: skillChoice.count },
        skillsFixed: skillChoice.fixed,
        armorProf: sp.armor || [],
        weaponProf: sp.weapons || [],
        toolProf: (sp.tools || []).map(t => cleanTagText(String(t))),
        features,
        subclasses,
        subclassData: subclassData || {},
        // Data spellcasting (dipakai P6 · Spells)
        casterProgression: c.casterProgression || null,
        spellcastingAbility: c.spellcastingAbility || null,
        cantripProgression: c.cantripProgression || null,
        preparedSpellsProgression: c.preparedSpellsProgression || null,
        preparedSpells: c.preparedSpells || null, // bentuk formula, mis. Artificer TCE
        spellSlots: extractSpellSlotTable(c),
        startingEquipment: c.startingEquipment || null, // nilai uang dalam copper (5500 = 55 GP)
        tableGroups: c.classTableGroups || null, // kolom tabel class, mis. Monk "Unarmored Movement" (bonus Speed per level)
        desc: `Hit Die d${hitDieFaces} · Primary: ${primary} · Source: ${c.source}`
      };
      liveCount++;
    } else if (FALLBACK_CLASSES[fallbackName]) {
      const fb = FALLBACK_CLASSES[fallbackName];
      newMap[fallbackName] = {
        source: "(offline)", hitDie: `d${fb.hitDieFaces}`, hitDieFaces: fb.hitDieFaces, primary: fb.primary,
        savingThrows: [], skillChoice: { from: [], count: 0 }, armorProf: [], weaponProf: [], features: [], subclasses: [], subclassData: {},
        desc: `Hit Die d${fb.hitDieFaces} · Primary: ${fb.primary} · Source: (offline)`
      };
    }
  });

  if (Object.keys(newMap).length === 0) {
    console.warn("[loadClassData] semua fetch class gagal.");
    if (status) status.textContent = "⚠ Gagal memuat dari 5e.tools — memakai data Class bawaan (offline).";
    return;
  }

  classDataMap = newMap;
  const names = Object.keys(classDataMap).sort((a, b) => a.localeCompare(b));
  select.innerHTML = '<option value="">-- Pilih Class --</option>';
  names.forEach(name => {
    const opt = document.createElement("option");
    opt.value = name; opt.textContent = name;
    select.appendChild(opt);
  });

  const artificerNote = classDataMap["Artificer"] ? " (Artificer ✓)" : "";
  if (status) status.textContent = `✓ ${liveCount}/${classFileKeys.length} class dimuat dari 5e.tools${artificerNote} (sesuai blocklist DM, XPHB diprioritaskan).`;

  // Daftar spell per class bergantung pada source class yang dipilih di sini,
  // jadi bangun ulang setelah classDataMap siap (urutan fetch bisa bervariasi).
  rebuildClassSpellLists();

  if (characterState.class && classDataMap[characterState.class]) select.value = characterState.class;
  else if (characterState.class) { characterState.class = ""; select.value = ""; }
  onClassChange(select.value);
}


// Fetch 1 file class-<key>.json, buang source yang diblokir DM, pilih entri terbaik
// (prioritas XPHB > entri lain yang lolos), lalu kumpulkan classFeature + subclass
// milik entri tersebut.
async function fetchClassFile(key) {
  const res = await fetch(`${CLASS_API_BASE}${key}.json`);
  if (!res.ok) throw new Error(`HTTP ${res.status} (${key})`);
  const json = await res.json();

  const entries = Array.isArray(json.class) ? json.class : [];
  const allowed = entries.filter(c => !isExcludedSource(c.source));
  if (allowed.length === 0) return null;
  // Prioritas versi class: XPHB (2024) > entri lain yang lolos blocklist DM.
  // Artificer: versi TCE diblokir DM, jadi yang tersisa EFA (Eberron: Forge of the Artificer).
  const chosen = allowed.find(c => c.source === "XPHB") || allowed[0];

  const allFeatures = Array.isArray(json.classFeature) ? json.classFeature : [];
  const classPool = allFeatures.filter(f => !isExcludedSource(f.source) && f.className === chosen.name && f.classSource === chosen.source);
  // HANYA fitur yang benar-benar dimiliki: ref resmi di class.classFeatures + turunannya.
  // Fitur yang cuma muncul di dalam blok "options" (mis. Protector & Thaumaturge di
  // Divine Order) menjadi PILIHAN -- sebelumnya keduanya dianggap dimiliki sekaligus.
  const features = resolveOwnedFeatures(chosen.classFeatures, classPool, "refClassFeature");

  // Subclass: JANGAN difilter per classSource. Satu class bisa punya beberapa versi
  // (mis. Artificer ada versi TCE dan EFA), dan subclass baru menempel ke versi
  // terbaru -- "Cartographer" & "Reanimator" ber-classSource EFA, jadi kalau
  // difilter ke classSource "TCE" saja keduanya hilang. Cukup cocokkan nama class,
  // buang source terlarang, lalu dedupe per nama.
  const allSubclasses = Array.isArray(json.subclass) ? json.subclass : [];
  const allowedSubs = allSubclasses.filter(s => !isExcludedSource(s.source) && s.className === chosen.name);
  const subclasses = [...new Set(allowedSubs.map(s => s.name))].sort((a, b) => a.localeCompare(b));

  // Detail per subclass: spell bawaan (additionalSpells) + fitur per level.
  // Ini yang sebelumnya hilang -- mis. Battle Smith otomatis dapat Heroism &
  // Shield di level 3 lewat additionalSpells.prepared, dan punya fitur sendiri
  // (Steel Defender, Battle Ready, dst.) di array subclassFeature.
  const allSubFeatures = Array.isArray(json.subclassFeature) ? json.subclassFeature : [];
  const subclassData = {};
  // Urutkan supaya entri yang classSource-nya SAMA dengan versi class terpilih
  // dimenangkan (mis. subclass XPHB yang juga punya salinan ber-classSource lain).
  const subsSorted = [...allowedSubs].sort((a, b) => {
    const score = s => (s.classSource === chosen.source ? 0 : 1);
    return score(a) - score(b);
  });
  subsSorted.forEach(s => {
    if (subclassData[s.name]) return; // entri terbaik sudah diambil
    subclassData[s.name] = {
      source: s.source,
      shortName: s.shortName || s.name,
      additionalSpells: s.additionalSpells || null,
      features: resolveOwnedFeatures(
        s.subclassFeatures,
        allSubFeatures.filter(f => !isExcludedSource(f.source)
          && (f.subclassShortName === (s.shortName || s.name))
          && f.subclassSource === s.source),
        "refSubclassFeature"),
      // Subclass bisa jadi spellcaster sendiri (Eldritch Knight, Arcane Trickster: casterProgression "1/3")
      casterProgression: s.casterProgression || null,
      spellcastingAbility: s.spellcastingAbility || null,
      cantripProgression: s.cantripProgression || null,
      preparedSpellsProgression: s.preparedSpellsProgression || null,
      preparedSpells: s.preparedSpells || null,
      spellSlots: s.casterProgression ? extractSpellSlotTable(s) : null
    };
  });

  return { classObj: chosen, features, subclasses, subclassData };
}


// Bangun daftar fitur yang DIMILIKI dari daftar ref resmi class/subclass.
//   - ref top-level (classFeatures / subclassFeatures)          -> dimiliki
//   - refClassFeature / refSubclassFeature di dalam entries     -> dimiliki (turunan)
//   - isi blok {type:"options", count, entries:[ref...]}         -> PILIHAN (optionGroups)
// Format ref: class "Nama|Class|Src|Level|..." ; subclass "Nama|Class|ClassSrc|Short|SubSrc|Level".
function resolveOwnedFeatures(refs, pool, refType) {
  const levelIdx = refType === "refSubclassFeature" ? 5 : 3;
  const refField = refType === "refSubclassFeature" ? "subclassFeature" : "classFeature";
  const byKey = {};
  pool.forEach(f => { byKey[`${f.name}|${f.level}`] = f; });

  const parseRef = r => {
    const s = typeof r === "string" ? r : (r && (r.classFeature || r.subclassFeature)) || "";
    const p = s.split("|");
    return byKey[`${p[0]}|${parseInt(p[levelIdx], 10)}`] || null;
  };

  const owned = [];
  const seen = new Set();
  const visit = (raw, parentEntries = null) => {
    const key = `${raw.name}|${raw.level}`;
    if (seen.has(key)) return;
    seen.add(key);
    // parentEntries: syarat sebuah fitur kadang ditulis di fitur INDUKNYA, bukan di
    // fitur anaknya. Contoh: College of Dance "Dazzling Footwork" berbunyi "While you
    // aren't wearing armor or wielding a Shield, you gain the following benefits." lalu
    // anaknya "Unarmored Defense" cuma berisi rumus AC-nya. Tanpa menyimpan induknya,
    // syarat "tanpa Shield" itu hilang saat daftar fitur di-flatten.
    const feat = { name: raw.name, level: raw.level, entries: raw.entries, optionGroups: [], parentEntries };
    owned.push(feat);

    const walk = node => {
      if (!node || typeof node !== "object") return;
      if (Array.isArray(node)) { node.forEach(walk); return; }
      if (node.type === "options") {
        const choices = (node.entries || []).map(e => {
          if (e.type === refType) {
            const t = parseRef(e[refField]);
            return t ? { name: t.name, level: t.level, entries: t.entries } : null;
          }
          if (e.type === "refOptionalfeature") {
            // Isi/efek opsi ini ada di data/optionalfeatures.json, bukan di file class.
            const of = findOptionalFeature(e.optionalfeature);
            return {
              name: String(e.optionalfeature || "").split("|")[0], level: feat.level,
              entries: (of && of.entries) || null,
              optFeatureType: of ? of.featureType : null,
              prerequisite: of ? of.prerequisite : null
            };
          }
          return null;
        }).filter(Boolean);
        if (choices.length) feat.optionGroups.push({ count: node.count || 1, choices });
        return; // isi options = pilihan, jangan ditandai dimiliki
      }
      if (node.type === refType) {
        const t = parseRef(node[refField]);
        if (t) visit(t, raw.entries);
        return;
      }
      Object.values(node).forEach(v => { if (v && typeof v === "object") walk(v); });
    };
    walk(raw.entries);
  };

  if (Array.isArray(refs) && refs.length) refs.forEach(r => { const t = parseRef(r); if (t) visit(t); });
  else pool.forEach(f => visit(f)); // fallback kalau data tidak menyediakan daftar ref

  return owned.sort((a, b) => a.level - b.level);
}


// Ambil tabel spell slot per level dari classTableGroups (rowsSpellProgression).
// Bentuknya: [ [2,0,0,...] (level 1), [3,0,0,...] (level 2), ... ] -- 20 baris, 9 kolom.
function extractSpellSlotTable(classObj) {
  const groups = classObj.classTableGroups || classObj.subclassTableGroups || [];
  const g = groups.find(x => Array.isArray(x.rowsSpellProgression));
  if (g) return g.rowsSpellProgression;

  // Pact Magic (Warlock) tidak punya rowsSpellProgression. Slot-nya ada sebagai
  // kolom biasa: "Spell Slots" (jumlah) + "Slot Level" (levelnya). Kita susun
  // ulang jadi array 9 kolom supaya bisa dipakai seperti caster lain.
  const pact = groups.find(x => (x.colLabels || []).some(l => /Slot Level/i.test(l)));
  if (!pact || !Array.isArray(pact.rows)) return null;

  const idxCount = pact.colLabels.findIndex(l => /Spell Slots/i.test(l));
  const idxLevel = pact.colLabels.findIndex(l => /Slot Level/i.test(l));
  if (idxCount < 0 || idxLevel < 0) return null;

  return pact.rows.map(row => {
    const slots = new Array(9).fill(0);
    const count = parseInt(row[idxCount], 10);
    const lvl = parseInt(String(row[idxLevel]).replace(/\D/g, ""), 10);
    if (count > 0 && lvl >= 1 && lvl <= 9) slots[lvl - 1] = count;
    return slots;
  });
}


// Jumlah spell yang bisa dipersiapkan. Dua bentuk di data 5etools:
//   preparedSpellsProgression: [2,3,4,...]        -> array per level (paling umum)
//   preparedSpells: "<$level$> / 2 + <$int_mod$>" -> formula (mis. Artificer TCE)
function resolvePreparedSpellCount(cls, level) {
  if (cls.preparedSpellsProgression) return cls.preparedSpellsProgression[level - 1] || 0;
  if (!cls.preparedSpells) return 0;

  let expr = String(cls.preparedSpells);
  // <$level$> -> level karakter
  expr = expr.replace(/<\$level\$>/g, String(level));
  // <$xxx_mod$> -> modifier ability yang bersangkutan
  expr = expr.replace(/<\$(\w+)_mod\$>/g, (m, ab) => String(abilityModifier(getFinalScore(ab))));

  // Pembagian di aturan D&D dibulatkan KE ATAS (mis. "level / 2")
  const m = expr.match(/^\s*(\d+)\s*\/\s*(\d+)\s*\+\s*(-?\d+)\s*$/);
  if (m) return Math.max(1, Math.ceil(+m[1] / +m[2]) + +m[3]);
  try {
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict";return (${expr})`)();
    return Number.isFinite(val) ? Math.max(1, Math.ceil(val)) : 0;
  } catch { return 0; }
}


// primaryAbility 5etools: [{str:true},{dex:true}] -> "STR/DEX"
function formatPrimaryAbility(primaryAbility) {
  if (!Array.isArray(primaryAbility) || primaryAbility.length === 0) return "";
  return primaryAbility.map(e => Object.keys(e).find(k => e[k])).filter(Boolean).map(k => k.toUpperCase()).join("/");
}


/* ---- BACKGROUNDS --------------------------------------------------------- */
async function loadBackgroundData() {
  const select = document.getElementById("input-background");
  const status = document.getElementById("bg-load-status");
  if (status) status.textContent = "Memuat data Background dari 5e.tools...";

  try {
    const res = await fetch(BACKGROUNDS_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const allBg = Array.isArray(json.background) ? json.background : [];

    const allowed = allBg.filter(b => !isExcludedSource(b.source));
    const list = dedupePreferXPHB(allowed);
    if (list.length === 0) throw new Error("Data background kosong setelah difilter");

    backgroundDataMap = {};
    select.innerHTML = '<option value="">-- Pilih Background --</option>';
    list.forEach(b => {
      backgroundDataMap[b.name] = {
        source: b.source,
        skills: extractFixedSkills(b.skillProficiencies),
        ...parseBackgroundFeat(b), // featKey (feat tetap) / featCategories (feat pilihan per kategori)
        abilityBonus: parseBackgroundAbility(b.ability),
        entries: b.entries || [],
        startingEquipment: b.startingEquipment || null // uang dalam copper (5000 = 50 GP)
      };
      const opt = document.createElement("option");
      opt.value = b.name; opt.textContent = b.name;
      select.appendChild(opt);
    });

    if (status) status.textContent = `✓ ${list.length} background dimuat dari 5e.tools.`;

    if (characterState.background && backgroundDataMap[characterState.background]) select.value = characterState.background;
    else if (characterState.background) { characterState.background = ""; select.value = ""; }
    onBackgroundChange(select.value);
  } catch (err) {
    console.warn("[loadBackgroundData] gagal, memakai data bawaan.", err);
    if (status) status.textContent = "⚠ Gagal memuat dari 5e.tools — memakai data Background bawaan (offline).";
  }
}


function extractFixedSkills(skillProfArr) {
  if (!Array.isArray(skillProfArr)) return [];
  const out = [];
  skillProfArr.forEach(entry => {
    Object.entries(entry).forEach(([k, v]) => { if (v === true && k !== "choose") out.push(k); });
  });
  return out;
}


// Feat bawaan Background, mengikuti bentuk data 5etools:
//   [{"magic initiate; cleric|xphb": true}]      -> feat tetap (nama sebelum ";" / "|")
//   [{"anyFromCategory": {"category": ["DG"]}}]  -> pemain memilih 1 feat dari kategori itu
// Sebagian entri (mis. Genie Touched, FRHoF) tidak punya field "feats" -- fallback ke tag
// {@feat Nama|SRC} pertama di teks background, sama seperti yang ditampilkan 5etools.
function parseBackgroundFeat(bg) {
  const featsArr = bg.feats;
  if (Array.isArray(featsArr) && featsArr.length) {
    const obj = featsArr[0];
    if (obj.anyFromCategory) return { featKey: "", featCategories: [].concat(obj.anyFromCategory.category || []) };
    const key = Object.keys(obj)[0] || "";
    return { featKey: titleCase(key.split("|")[0].split(";")[0].trim()), featCategories: null };
  }
  const m = JSON.stringify(bg.entries || []).match(/\{@feat ([^}|]+)/);
  return { featKey: m ? titleCase(m[1].trim()) : "", featCategories: null };
}


// Background 2024: pemain BOLEH memilih sendiri distribusi bonus ability --
// total 3 poin ke maksimal 3 ability tertentu (mis. +2/+1 ke dua ability,
// ATAU +1/+1/+1 ke ketiganya). Di sini kita cuma catat DAFTAR ability yang
// boleh menerima bonus ("eligible") -- alokasi poin sesungguhnya dikendalikan
// pemain lewat tombol +/- di tabel Ability Score (P2), lihat changeBackgroundBonus().
// Beberapa background non-XPHB (fallback) memakai bonus TETAP (bukan pilihan) --
// itu ditangani lewat "fixedBonus" dan tetap otomatis ditambahkan.
function parseBackgroundAbility(abilityArr) {
  if (!Array.isArray(abilityArr) || abilityArr.length === 0) return { eligible: [], fixedBonus: null, note: "" };
  const opt = abilityArr[0];
  if (opt.choose && opt.choose.weighted) {
    const { from = [] } = opt.choose.weighted;
    return {
      eligible: from,
      fixedBonus: null,
      note: `Alokasikan total +3 poin (maks +2 per ability) ke ${from.map(a => a.toUpperCase()).join("/")} -- atur di tabel Ability Score P2.`
    };
  }
  const fixedBonus = {};
  Object.entries(opt).forEach(([k, v]) => { if (typeof v === "number") fixedBonus[k] = v; });
  return { eligible: [], fixedBonus, note: "" };
}


/* ---- FEATS ---------------------------------------------------------------- */
async function loadFeatData() {
  const select = document.getElementById("select-feat");
  const status = document.getElementById("feat-load-status");
  if (status) status.textContent = "Memuat data Feat dari 5e.tools...";

  try {
    const res = await fetch(FEATS_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const feats = Array.isArray(json.feat) ? json.feat : [];

    const allowed = feats.filter(f => !isExcludedSource(f.source));
    const list = dedupePreferXPHB(allowed);

    featDataMap = {};
    list.forEach(f => {
      // Simpan JUGA field pilihan bawaan feat -- sebelumnya hanya entries yang
      // disimpan, sehingga feat seperti "Skilled" (skillToolLanguageProficiencies)
      // tidak pernah memunculkan slot pilihan apa pun.
      featDataMap[f.name] = {
        source: f.source, category: f.category, prerequisite: f.prerequisite, entries: f.entries,
        skillToolLanguageProficiencies: f.skillToolLanguageProficiencies || null,
        skillProficiencies: f.skillProficiencies || null,
        toolProficiencies: f.toolProficiencies || null,
        languageProficiencies: f.languageProficiencies || null,
        expertise: f.expertise || null,
        ability: f.ability || null,
        additionalSpells: f.additionalSpells || null,
        savingThrowProficiencies: f.savingThrowProficiencies || null // mis. Resilient: proficiency save di ability yang dipilih
      };
    });

    // Background Feat: isinya mengikuti Background terpilih (lihat renderBackgroundFeatSelect).
    // Species Feat dibiarkan berisi semua feat (slot opsional/varian).
    renderBackgroundFeatSelect();
    populateFeatSelect("select-species-feat", list, "-- Tidak ada --");

    if (status) status.textContent = `✓ ${list.length} feat dimuat dari 5e.tools (Background: ${list.filter(f => (f.category || "") === "O").length} Origin feat).`;

    // Kalau Background sudah dipilih, isi otomatis Origin feat bawaannya.
    if (characterState.background) onBackgroundChange(characterState.background);
  } catch (err) {
    console.warn("[loadFeatData] gagal.", err);
    if (status) status.textContent = "⚠ Gagal memuat dari 5e.tools — pilihan Feat tidak tersedia (offline).";
  }
}


function populateFeatSelect(selectId, feats, placeholder) {
  const select = document.getElementById(selectId);
  if (!select) return;
  select.innerHTML = `<option value="">${placeholder}</option>`;
  feats.forEach(f => {
    const opt = document.createElement("option");
    opt.value = f.name; opt.textContent = f.name;
    opt.title = formatFeatTooltip(f.name); // hover -> penjelasan lengkap feat, sama seperti spell
    select.appendChild(opt);
  });
}


// Nama feat persis di featDataMap (featKey hasil titleCase bisa beda kapital, mis. "Mark Of Making").
function findFeatName(name) {
  if (!name) return "";
  const lower = name.toLowerCase();
  return Object.keys(featDataMap).find(k => k.toLowerCase() === lower) || "";
}


/* ---- ARMOR & WEAPONS -------------------------------------------------------- */
async function loadEquipmentData() {
  const status = document.getElementById("equip-load-status");
  if (status) status.textContent = "Memuat data Armor & Weapon dari 5e.tools...";

  try {
    const res = await fetch(ITEMS_API_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    const items = Array.isArray(json.baseitem) ? json.baseitem : [];

    const allowed = items.filter(i => !isExcludedSource(i.source));
    const list = dedupePreferXPHB(allowed);

    armorList = list.filter(i => i.armor).map(i => {
      const category = mapArmorCategory(i.type);
      return { name: i.name, category, label: mapArmorLabel(category), ac: i.ac || 10, strength: i.strength || null, stealth: !!i.stealth, weight: i.weight || 0, source: i.source };
    });

    weaponList = list.filter(i => i.weaponCategory).map(i => {
      // "property" 5etools: F=Finesse, L=Light, T=Thrown, H=Heavy, 2H=Two-Handed, A=Ammunition, R=Reach.
      // Dipakai buat hitung Attack Bonus otomatis (tabel Weapons & Damage Cantrips di Summary).
      const props = (i.property || []).map(p => String(p).split("|")[0]);
      return {
        name: i.name, category: i.weaponCategory, ranged: (i.type || "").startsWith("R"),
        dmg: i.dmg1 || "-", dmgType: mapDamageType(i.dmgType), weight: i.weight || 0, source: i.source,
        finesse: props.includes("F"), light: props.includes("L"),
        heavy: props.includes("H"), twoHanded: props.includes("2H")
      };
    });

    // Tool & alat musik -- dipakai slot pilihan feat (Skilled, Musician).
    // Kode type 5etools: AT = Artisan's Tools, T = Tools, INS = Instrument, GS = Gaming Set.
    const typeOf = i => (i.type || "").split("|")[0];
    toolItemList = list.filter(i => ["AT", "T", "INS", "GS"].includes(typeOf(i)))
      .map(i => i.name).sort((a, b) => a.localeCompare(b));
    instrumentItemList = list.filter(i => typeOf(i) === "INS")
      .map(i => i.name).sort((a, b) => a.localeCompare(b));

    populateArmorSelect();
    renderWeaponsUI();
    if (status) status.textContent = `✓ ${armorList.length} armor, ${weaponList.length} weapon, ${toolItemList.length} tool dimuat dari 5e.tools.`;
  } catch (err) {
    console.warn("[loadEquipmentData] gagal.", err);
    armorList = []; weaponList = [];
    populateArmorSelect(); renderWeaponsUI();
    if (status) status.textContent = "⚠ Gagal memuat dari 5e.tools — data Armor/Weapon tidak tersedia (offline).";
  }
}


function mapArmorCategory(typeCode) {
  const code = (typeCode || "").split("|")[0];
  if (code === "LA") return "light";
  if (code === "MA") return "medium";
  if (code === "HA") return "heavy";
  if (code === "S") return "shield";
  return "other";
}

function mapArmorLabel(cat) {
  return { light: "Light Armor", medium: "Medium Armor", heavy: "Heavy Armor", shield: "Shield", other: "Armor" }[cat] || "Armor";
}

function mapDamageType(code) {
  return { S: "Slashing", P: "Piercing", B: "Bludgeoning" }[code] || code || "";
}


// Parse field "skillProficiencies" 5etools yang bentuknya bisa 3 macam:
//   [{ choose: { from: [...], count: 2 } }]  -> pilih dari daftar terbatas
//   [{ any: 1 }]                             -> pilih dari SEMUA skill (mis. Human "Skillful")
//   [{ insight: true, religion: true }]      -> skill tetap, bukan pilihan
function parseSkillChoice(skillProfArr) {
  const result = { from: [], count: 0, fixed: [] };
  if (!Array.isArray(skillProfArr)) return result;

  skillProfArr.forEach(entry => {
    Object.entries(entry).forEach(([key, val]) => {
      if (key === "choose" && val && Array.isArray(val.from)) {
        result.from = val.from;
        result.count += val.count || 1;
      } else if (key === "any" && typeof val === "number") {
        result.from = SKILLS.map(s => s.key); // semua 18 skill
        result.count += val;
      } else if (val === true) {
        result.fixed.push(key);
      }
    });
  });
  return result;
}


async function loadCreature(name, source) {
  const key = `${name.toLowerCase()}|${source}`;
  if (key in creatureCache || creatureLoading.has(key)) return;
  creatureLoading.add(key);
  try {
    if (!bestiaryIndex) bestiaryIndex = await fetch(BESTIARY_BASE_URL + "index.json").then(r => r.json());
    const entry = Object.entries(bestiaryIndex).find(([k]) => k.toLowerCase() === source.toLowerCase());
    if (!entry) { creatureCache[key] = null; return; }
    const file = entry[1];
    bestiaryFilePromises[file] = bestiaryFilePromises[file] || fetch(BESTIARY_BASE_URL + file).then(r => r.json());
    const json = await bestiaryFilePromises[file];
    creatureCache[key] = (json.monster || []).find(m => m.name.toLowerCase() === name.toLowerCase()) || null;
  } catch (err) {
    console.warn("[loadCreature] gagal", name, source, err);
    creatureCache[key] = null;
  } finally {
    creatureLoading.delete(key);
    renderCompanions();
  }
}
