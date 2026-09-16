// --------------------------------------------------------------------------
// 30-state.js -- STATE KARAKTER (single source of truth)
// Bentuk characterState, nilai defaultnya, dan satu-satunya jalur keluar/masuk data
// karakter (export/import JSON). Bagian app lain hanya boleh MEMBACA/MENGUBAH characterState,
// tidak boleh mendefinisikan bentuknya sendiri di tempat lain.
// --------------------------------------------------------------------------


/* ==========================================================================
   GLOBAL STATE
   ========================================================================== */
// Dibuat lewat factory supaya IMPORT bisa mulai dari state bersih lalu ditimpa isi
// file -- file lama yang belum punya field baru tetap mendapat nilai default.
function createDefaultCharacterState() {
  return {
    identity: { name: "", languages: ["", ""], alignment: "" },
    race: "",
    background: "",
    class: "",
    subclass: "",
    level: 1,
    abilityScores: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
    pointsUsed: 0,
    choices: {
      classSkills: [], speciesSkills: [], feat: "", speciesFeat: "", speciesVariant: "", speciesSize: "", armor: "", shield: false, weapons: [],
      backgroundAbilityAssign: { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 }, // dialokasikan manual oleh pemain, lihat changeBackgroundBonus()
      // Slot pilihan PER LEVEL -- meniru model AideDD (choice[] di-index per level).
      // Bentuknya: { "4::Ability Score Improvement": "Tough", "1::Fighting Style": "Defense" }
      // Key = `${level}::${namaFitur}` supaya fitur bernama sama di level berbeda
      // (mis. ASI di L4 dan L8) punya slot terpisah.
      levelChoices: {},
      featOptions: {}          // { [namaFeat]: pilihan sub-opsi } -- mis. { "Magic Initiate": "Cleric" }
    },
    hp: { perLevel: {} }, // { [level]: nilai dice HP di level itu }
    // Spell dikelompokkan per level spell, meniru blocAll_{class}_{spellLevel} di AideDD.
    // { "0": [nama cantrip...], "1": [...], ... }  -- "0" = cantrip
    spells: { "0": [] },
    spellRowCount: {},    // { [spellLevel]: jumlah baris dropdown } -- hasil klik tombol "+"
    featureSpells: {},    // spell pilihan dari fitur class, mis. { "11::Mystic Arcanum": "Eyebite" }
    currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 },
    inventory: [], // barang bawaan bebas: { name, qty } -- diisi otomatis dari paket awal, atau ditambah manual kapan pun (loot, hadiah quest, dll.)
    notes: ""
  };
}

let characterState = createDefaultCharacterState();

let dataReadyPromise = null; // diisi init(); selesai begitu semua data 5e.tools termuat


function exportCharacterJSON() {
  const dataStr = JSON.stringify(characterState, null, 2);
  const blob = new Blob([dataStr], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const safeName = (characterState.identity.name || "karakter").trim().replace(/[^a-z0-9]+/gi, "_") || "karakter";
  a.href = url;
  a.download = `${safeName}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}


/* ---- IMPORT JSON (pasangan EXPORT) --------------------------------------- */
function openImportDialog() {
  const input = document.getElementById("import-file");
  input.value = ""; // supaya file yang sama bisa dipilih ulang
  input.click();
}


function setImportStatus(text, kind) {
  const color = { ok: "text-emerald-400", warn: "text-amber-400", error: "text-red-400", info: "text-zinc-400" }[kind] || "text-zinc-400";
  document.querySelectorAll(".import-status").forEach(el => {
    el.textContent = text;
    el.className = el.className.replace(/\btext-(emerald|amber|red|zinc)-400\b/g, "").trim() + " " + color;
  });
}


async function onImportFileSelected(input) {
  const file = input.files && input.files[0];
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (!data || typeof data !== "object" || !data.abilityScores || !data.choices) {
      throw new Error("bukan file karakter hasil EXPORT builder ini.");
    }
    setImportStatus("Menunggu data 5e.tools selesai dimuat...", "info");
    await Promise.resolve(dataReadyPromise).catch(() => {});
    const warnings = applyImportedCharacter(data);
    const who = characterState.identity.name || file.name;
    setImportStatus(warnings.length ? `✓ ${who} dimuat, tapi: ${warnings.join(" · ")}` : `✓ ${who} berhasil dimuat.`, warnings.length ? "warn" : "ok");
  } catch (err) {
    console.warn("[import] gagal", err);
    setImportStatus(`⚠ Gagal import: ${err.message}`, "error");
  }
}


// Timpa objek default dengan isi file. Objek digabung per field; array & nilai biasa diganti.
function mergeImported(base, src) {
  Object.keys(src || {}).forEach(k => {
    const b = base[k], v = src[k];
    const isObj = x => x && typeof x === "object" && !Array.isArray(x);
    if (isObj(b) && isObj(v)) mergeImported(b, v);
    else if (v !== undefined && v !== null) base[k] = v;
  });
  return base;
}


// Terapkan karakter hasil import. Pilihan yang sudah tidak ada di data (mis. source-nya
// kini diblokir DM) dikosongkan, dan dilaporkan sebagai peringatan.
function applyImportedCharacter(data) {
  const warnings = [];
  const s = mergeImported(createDefaultCharacterState(), JSON.parse(JSON.stringify(data)));
  const c = s.choices;

  s.level = Math.max(1, Math.min(20, parseInt(s.level, 10) || 1));
  ABILITIES.forEach(a => {
    const v = parseInt(s.abilityScores[a.key], 10);
    s.abilityScores[a.key] = Math.max(SCORE_MIN, Math.min(SCORE_MAX, isNaN(v) ? SCORE_MIN : v));
  });

  if (s.race && !raceDataMap[s.race]) { warnings.push(`Species "${s.race}" tidak tersedia`); s.race = ""; c.speciesSkills = []; c.speciesVariant = ""; c.speciesFeat = ""; }
  if (s.race && c.speciesVariant) {
    const variants = raceDataMap[s.race].variants || [];
    if (!variants.some(v => v.id === c.speciesVariant)) { warnings.push(`Sub-species "${c.speciesVariant}" tidak tersedia`); c.speciesVariant = ""; }
  }
  if (s.race && c.speciesSize) {
    const raceMeta = raceDataMap[s.race];
    const variant = raceMeta && raceMeta.variants.length ? raceMeta.variants.find(v => v.id === c.speciesVariant) : null;
    const resolvedForSize = raceMeta ? (variant ? variant.resolved : raceMeta.resolvedBase) : null;
    const sizeOpts = (resolvedForSize && Array.isArray(resolvedForSize.size)) ? resolvedForSize.size : [];
    if (!sizeOpts.includes(c.speciesSize)) { warnings.push(`Size "${c.speciesSize}" tidak berlaku untuk Species ini`); c.speciesSize = ""; }
  }
  if (s.background && !backgroundDataMap[s.background]) { warnings.push(`Background "${s.background}" tidak tersedia`); s.background = ""; }
  if (s.class && !classDataMap[s.class]) {
    warnings.push(`Class "${s.class}" tidak tersedia`);
    s.class = ""; s.subclass = ""; c.classSkills = []; c.levelChoices = {};
    s.spells = { "0": [] }; s.featureSpells = {}; s.spellRowCount = {}; s.hp.perLevel = {};
  }
  if (s.subclass && !((classDataMap[s.class] || {}).subclasses || []).includes(s.subclass)) {
    warnings.push(`Subclass "${s.subclass}" tidak tersedia`); s.subclass = "";
  }
  if (c.feat && !featDataMap[c.feat]) { warnings.push(`Feat "${c.feat}" tidak tersedia`); c.feat = ""; c.featOptions = {}; }
  if (c.speciesFeat) {
    // Validasi lebih ketat dari sekadar "feat-nya ada": Species (& varian) yang
    // dipilih memang harus mengizinkan slot ini (mis. Human/Versatile), meniru
    // getSpeciesFeatSpec() tapi terhadap `s` lokal (characterState belum diisi di titik ini).
    const raceMeta = s.race ? raceDataMap[s.race] : null;
    const variant = raceMeta && raceMeta.variants.length ? raceMeta.variants.find(v => v.id === c.speciesVariant) : null;
    const resolvedForSpec = raceMeta ? (variant ? variant.resolved : raceMeta.resolvedBase) : null;
    const feats = resolvedForSpec && Array.isArray(resolvedForSpec.feats) ? resolvedForSpec.feats : [];
    let allowedNames = [];
    if (feats.length) {
      const obj = feats[0];
      if (obj.anyFromCategory) {
        const cats = [].concat(obj.anyFromCategory.category || []);
        allowedNames = Object.keys(featDataMap).filter(n => cats.includes(featDataMap[n].category || ""));
      } else {
        const key = Object.keys(obj)[0] || "";
        const fixed = findFeatName(titleCase(key.split("|")[0].split(";")[0].trim()));
        if (fixed) allowedNames = [fixed];
      }
    }
    if (!allowedNames.includes(c.speciesFeat)) { warnings.push(`Species Feat "${c.speciesFeat}" tidak berlaku untuk Species ini`); c.speciesFeat = ""; }
  }
  if (c.armor && !armorList.some(a => a.name === c.armor)) { warnings.push(`Armor "${c.armor}" tidak tersedia`); c.armor = ""; }

  const weapons = (Array.isArray(c.weapons) ? c.weapons : []).filter(w => weaponList.some(x => x.name === w));
  if (Array.isArray(c.weapons) && weapons.length < c.weapons.length) warnings.push(`${c.weapons.length - weapons.length} weapon tidak tersedia`);
  c.weapons = weapons;

  // Spell: baris kosong ("") dipertahankan, nama yang tidak dikenal dikosongkan.
  let missingSpells = 0;
  const knownSpell = name => !name || !!spellsByName[String(name).toLowerCase()];
  Object.keys(s.spells).forEach(lv => {
    s.spells[lv] = (Array.isArray(s.spells[lv]) ? s.spells[lv] : []).map(n => {
      if (knownSpell(n)) return n;
      missingSpells++;
      return "";
    });
  });
  Object.keys(s.featureSpells).forEach(k => {
    if (!knownSpell(s.featureSpells[k])) { missingSpells++; s.featureSpells[k] = ""; }
  });
  if (missingSpells) warnings.push(`${missingSpells} spell tidak tersedia`);

  characterState = s;
  recalcPointsUsed();
  syncFormFromState();
  return warnings;
}


// Isi ulang semua kontrol form dari characterState (tanpa memicu handler yang me-reset pilihan).
function syncFormFromState() {
  const st = characterState;
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ""; };

  setVal("input-name", st.identity.name);
  setVal("input-language-1", st.identity.languages[0]);
  setVal("input-language-2", st.identity.languages[1]);
  setVal("input-alignment", st.identity.alignment);
  setVal("input-notes", st.notes);
  document.getElementById("input-level").value = st.level;
  document.getElementById("level-up-notice").textContent = "";

  setVal("raceSelect", st.race);
  updateRaceHint();
  renderSpeciesVariantSelect();
  renderSpeciesSizeSelect();
  setVal("input-class", st.class);
  renderClassDetails(st.class);
  setVal("input-background", st.background);
  updateBackgroundHint();
  renderBackgroundFeatSelect();
  setVal("select-feat", st.choices.feat);
  updateFeatHint();
  renderSpeciesFeatSelect();
  setVal("select-armor", st.choices.armor);

  renderWeaponsUI();
  refreshAll();
}
