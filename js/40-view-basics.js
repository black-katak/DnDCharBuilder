// --------------------------------------------------------------------------
// 40-view-basics.js -- VIEW P1 (Basics: Class/Species/Background/Language/Alignment)
// --------------------------------------------------------------------------


// Isi/kunci dropdown Background Feat sesuai Background terpilih.
// - Background dengan feat TETAP (mis. Acolyte -> Magic Initiate; Aberrant Heir ->
//   Aberrant Dragonmark): pemain TIDAK memilih -- select dikunci (disabled) dan
//   cuma menampilkan 1 opsi, feat-nya sendiri.
// - Background dengan PILIHAN kategori (mis. Mist Wanderer -> 1 feat Dark Gift):
//   ini memang pilihan sah menurut aturan, jadi tetap dropdown aktif.
function renderBackgroundFeatSelect() {
  const bg = backgroundDataMap[characterState.background];
  const select = document.getElementById("select-feat");
  const note = document.getElementById("bg-feat-lock-note");

  if (bg && bg.featCategories) {
    const names = Object.keys(featDataMap)
      .filter(n => bg.featCategories.includes(featDataMap[n].category || ""))
      .sort((a, b) => a.localeCompare(b));
    select.disabled = false;
    populateFeatSelect("select-feat", names.map(name => ({ name })), "-- Belum dipilih --");
    select.value = characterState.choices.feat || "";
    if (note) note.textContent = `Pilih 1 feat ${bg.featCategories.map(c => FEAT_CATEGORY_LABELS[c] || c).join("/")} — pilihan dari Background ${characterState.background}.`;
    return;
  }

  const fixed = bg ? findFeatName(bg.featKey) : "";
  select.innerHTML = fixed
    ? `<option value="${escapeHtml(fixed)}" title="${escapeHtml(formatFeatTooltip(fixed))}">${escapeHtml(fixed)}</option>`
    : '<option value="">-- Tidak ada Feat --</option>';
  select.value = fixed || "";
  select.disabled = true; // dikunci: feat sudah ditentukan Background, bukan pilihan pemain
  if (note) note.textContent = !bg ? "Pilih Background di P1 dulu."
    : fixed ? `🔒 Terkunci — ditentukan oleh Background ${characterState.background}.`
    : `Background ${characterState.background} tidak memberi feat.`;
}


/* ==========================================================================
   HANDLER P1: BASICS
   ========================================================================== */
function onRaceChange(value) {
  characterState.race = value;
  characterState.choices.speciesVariant = ""; // sub-species lama tidak relevan lagi utk Species baru
  characterState.choices.speciesFeat = "";    // feat Species (mis. Versatile) juga direset
  characterState.choices.speciesSize = "";    // Size lama (mis. Small dari Species sebelumnya) juga direset
  updateRaceHint();
  characterState.choices.speciesSkills = [];
  renderSpeciesSkillsUI();
  refreshAll();
}


function updateRaceHint() {
  const hint = document.getElementById("race-bonus-hint");
  const race = raceDataMap[characterState.race];
  if (!race) { hint.innerHTML = ""; return; }
  const { bonus, note } = race;
  const parts = Object.entries(bonus).filter(([, v]) => v !== 0).map(([k, v]) => `${formatModifier(v)} ${k.toUpperCase()}`);
  const bonusLine = parts.length ? parts.join(", ") + "." + (note ? ` ${note}` : "") : (note || "Tidak ada bonus ability tetap.");
  // Deskripsi cerita singkat + ringkasan trait: terlihat TANPA hover (ramah pemula &
  // layar sentuh); teks lengkapnya tetap ada di tooltip <select>-nya.
  const story = getSpeciesStory(characterState.race);
  const mech = `${describeSpeciesMechanics(characterState.race)}\n${bonusLine}`;
  hint.innerHTML = (story ? `<span class="block text-zinc-400 italic mb-1" title="${escapeHtml(story)}">${escapeHtml(shortenText(story, 220))}</span>` : "")
    + `<span class="block">${escapeHtml(mech)}</span>`;
}


// Bagian mekanik dari describeSpecies() saja (tanpa nama & tanpa teks cerita).
function describeSpeciesMechanics(key) {
  const race = raceDataMap[key];
  if (!race) return "";
  const r = race.resolvedBase || race.raw;
  const traits = (r.entries || []).map(e => e && e.name).filter(Boolean);
  const size = Array.isArray(r.size) ? r.size.map(s => SIZE_LABELS[s] || s).join("/") : "-";
  const speed = typeof r.speed === "number" ? `${r.speed} ft` : (r.speed && typeof r.speed.walk === "number" ? `${r.speed.walk} ft` : "-");
  return `Size: ${size} · Speed: ${speed}${r.darkvision ? ` · Darkvision ${r.darkvision} ft` : ""}\nTrait: ${traits.join(", ") || "-"}${race.variants && race.variants.length ? `\nPunya pilihan ${race.variantLabel}: ${race.variants.map(v => v.id).join(", ")}` : ""}`;
}


// Dropdown sub-species (Lineage/Ancestry/Legacy, mis. Elf: Drow/High Elf/Wood Elf;
// Dragonborn: 10 warna naga). Hanya tampil untuk Species yang benar-benar punya
// varian di data 5etools (lihat buildRaceVariants()) -- Species lain tidak
// menampilkan dropdown ini sama sekali.
function renderSpeciesVariantSelect() {
  const wrap = document.getElementById("species-variant-wrap");
  const race = raceDataMap[characterState.race];
  const variants = race ? race.variants : [];
  if (!race || !variants || !variants.length) { wrap.hidden = true; return; }

  wrap.hidden = false;
  document.getElementById("species-variant-label").innerHTML = `${escapeHtml(race.variantLabel)} (wajib dipilih)${tipIcon("lineage")}`;
  const select = document.getElementById("input-species-variant");
  select.innerHTML = '<option value="">-- Pilih --</option>' +
    variants.map(v => `<option value="${escapeHtml(v.id)}">${escapeHtml(v.id)}</option>`).join("");
  select.value = characterState.choices.speciesVariant || "";

  const warn = document.getElementById("species-variant-warning");
  warn.textContent = characterState.choices.speciesVariant ? "" : `⚠ Belum dipilih -- trait ${race.variantLabel} karaktermu belum lengkap.`;
}


function onSpeciesVariantChange(value) {
  characterState.choices.speciesVariant = value;
  refreshAll();
}


function getSpeciesSizeOptions() {
  const r = getResolvedRace();
  return (r && Array.isArray(r.size)) ? r.size : [];
}


function renderSpeciesSizeSelect() {
  const wrap = document.getElementById("species-size-wrap");
  const opts = getSpeciesSizeOptions();
  if (opts.length < 2) { wrap.hidden = true; return; }

  wrap.hidden = false;
  const select = document.getElementById("input-species-size");
  select.innerHTML = '<option value="">-- Pilih --</option>' +
    opts.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(SIZE_LABELS[s] || s)}</option>`).join("");
  select.value = characterState.choices.speciesSize || "";

  const warn = document.getElementById("species-size-warning");
  warn.textContent = characterState.choices.speciesSize ? "" : "⚠ Belum dipilih -- pilih Small atau Medium.";
}


function onSpeciesSizeChange(value) {
  characterState.choices.speciesSize = value;
  refreshAll();
}


// ------------------------------------------------------------------------
// Species Feat: HANYA Species yang memang memberi feat tambahan (field "feats"
// di data race, mis. trait "Versatile" milik Human -- feat Origin ekstra) yang
// boleh mengisi slot ini. Species lain: dropdown dikunci kosong, bukan daftar
// bebas semua feat.
// ------------------------------------------------------------------------
function getSpeciesFeatSpec() {
  const resolved = getResolvedRace();
  if (!resolved || !Array.isArray(resolved.feats) || !resolved.feats.length) return null;
  const obj = resolved.feats[0];
  if (obj.anyFromCategory) return { categories: [].concat(obj.anyFromCategory.category || []) };
  const key = Object.keys(obj)[0] || "";
  return key ? { fixedFeat: titleCase(key.split("|")[0].split(";")[0].trim()) } : null;
}


function renderSpeciesFeatSelect() {
  const select = document.getElementById("select-species-feat");
  const note = document.getElementById("species-feat-note");
  const spec = getSpeciesFeatSpec();

  if (!spec) {
    select.innerHTML = '<option value="">-- Tidak ada --</option>';
    select.value = ""; select.disabled = true;
    if (characterState.choices.speciesFeat) characterState.choices.speciesFeat = "";
    if (note) note.textContent = characterState.race
      ? `${characterState.race} tidak memberi feat tambahan.`
      : "Sebagian besar Species 2024 tidak memberi feat tambahan (kecuali mis. trait Versatile milik Human).";
    return;
  }

  select.disabled = false;
  const names = spec.categories
    ? Object.keys(featDataMap).filter(n => spec.categories.includes(featDataMap[n].category || ""))
    : Object.keys(featDataMap).filter(n => n.toLowerCase() === (spec.fixedFeat || "").toLowerCase());
  names.sort((a, b) => a.localeCompare(b));
  populateFeatSelect("select-species-feat", names.map(name => ({ name })), "-- Belum dipilih --");
  select.value = characterState.choices.speciesFeat || "";
  if (note) note.textContent = `${characterState.race} memberi 1 feat tambahan${spec.categories ? ` (kategori ${spec.categories.map(c => FEAT_CATEGORY_LABELS[c] || c).join("/")})` : ""}.`;
}


// Hint class untuk class yang sedang dipilih (tanpa me-reset state).
// Subclass TIDAK dipilih di sini -- lihat renderLevelProgression() / getFeatureChoiceSpecs()
// (P4), yang memunculkan slot pilihan Subclass otomatis begitu levelnya cukup.
function renderClassDetails(value) {
  // Ringkasan class (Hit Die, ability utama, save, armor, senjata, spellcaster atau bukan)
  document.getElementById("class-hint").textContent = (value && classDataMap[value])
    ? describeClass(value).split("\n").slice(1).join("\n") : "";
}


function onClassChange(value) {
  characterState.class = value;
  characterState.subclass = "";
  renderClassDetails(value);

  characterState.choices.classSkills = [];
  characterState.choices.levelChoices = {}; // pilihan per-level milik class lama tidak relevan lagi
  characterState.hp.perLevel = {}; // Hit Die berubah -> hitung ulang default HP per-level
  characterState.spells = { "0": [] };      // spell list class lama tidak relevan lagi
  characterState.featureSpells = {};
  characterState.spellRowCount = {};
  renderClassSkillsUI();
  refreshAll();
}


function onLevelChange(value) {
  let lvl = parseInt(value, 10);
  if (isNaN(lvl)) lvl = 1;
  lvl = Math.max(1, Math.min(20, lvl));
  setLevel(lvl);
}


function setLevel(lvl, opts = {}) {
  const prev = characterState.level;
  characterState.level = lvl;
  document.getElementById("input-level").value = lvl;

  // Buang pilihan level yang levelnya sudah di atas level sekarang (kalau level diturunkan)
  Object.keys(characterState.choices.levelChoices).forEach(key => {
    const keyLevel = parseInt(key.split("::")[0], 10);
    if (keyLevel > lvl) delete characterState.choices.levelChoices[key];
  });

  refreshAll();

  const notice = document.getElementById("level-up-notice");
  if (!notice) return;

  if (opts.announce && lvl > prev) {
    const cls = classDataMap[characterState.class];
    const gained = cls && cls.features ? cls.features.filter(f => f.level === lvl) : [];
    const pending = countPendingLevelChoices();
    notice.textContent = gained.length
      ? `⬆ Level ${lvl}! Dapat: ${gained.map(f => f.name).join(", ")}.${pending ? ` ${pending} pilihan menunggu di P4.` : ""}`
      : `⬆ Level ${lvl}! Tidak ada fitur class baru di level ini.`;
  } else if (opts.announce) {
    notice.textContent = `Level diturunkan ke ${lvl}.`;
  } else {
    notice.textContent = "";
  }
}


// Naik 1 level lalu langsung bawa user ke halaman pilihan level (P4)
// kalau level baru itu memunculkan slot pilihan yang harus diisi.
function levelUp() {
  if (characterState.level >= 20) {
    document.getElementById("level-up-notice").textContent = "Sudah level maksimum (20).";
    return;
  }
  if (!characterState.class) {
    showToast("Pilih Class dulu sebelum naik level.", "input-class");
    return;
  }
  setLevel(characterState.level + 1, { announce: true });
  if (countPendingLevelChoices() > 0) goToStep(4);
}


function levelDown() {
  if (characterState.level <= 1) return;
  setLevel(characterState.level - 1, { announce: true });
}


function updateBackgroundHint() {
  const hint = document.getElementById("bg-hint");
  const bg = backgroundDataMap[characterState.background];
  if (!bg) { hint.innerHTML = ""; return; }
  const skillLabels = bg.skills.map(k => (SKILLS.find(s => s.key === k) || { label: titleCase(k) }).label).join(", ");
  const featText = bg.featCategories
    ? `Feat: pilih 1 feat ${bg.featCategories.map(c => FEAT_CATEGORY_LABELS[c] || c).join("/")} (di P4)`
    : `Feat bawaan: ${findFeatName(bg.featKey) || bg.featKey || "-"}`;
  const mech = `Skill: ${skillLabels || "-"} · ${featText} · ${bg.abilityBonus.note}`;
  // Cerita singkat "dulunya kamu ngapain" -- terlihat tanpa hover; lengkapnya di tooltip.
  const story = getBackgroundStory(characterState.background);
  hint.innerHTML = (story ? `<span class="block text-zinc-400 italic mb-1" title="${escapeHtml(story)}">${escapeHtml(shortenText(story, 220))}</span>` : "")
    + `<span class="block">${escapeHtml(mech)}</span>`;
}


function onBackgroundChange(value) {
  characterState.background = value;
  updateBackgroundHint();

  // Reset alokasi bonus ability Background setiap ganti Background --
  // default awal: +2 ke ability pertama & +1 ke ability kedua dari daftar "eligible"
  // (pemain bebas menggeser ulang lewat +/- di tabel Ability Score P2).
  const assign = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
  const bg = backgroundDataMap[value];
  if (bg && bg.abilityBonus.eligible && bg.abilityBonus.eligible.length >= 2) {
    assign[bg.abilityBonus.eligible[0]] = 2;
    assign[bg.abilityBonus.eligible[1]] = 1;
  }
  characterState.choices.backgroundAbilityAssign = assign;

  renderBackgroundFeatSelect();
  if (value && bg) {
    const featSelect = document.getElementById("select-feat");
    // Aturan 2024: Background sudah menentukan feat-nya -> isi otomatis.
    const fixed = findFeatName(bg.featKey);
    if (fixed) {
      featSelect.value = fixed;
      onFeatChange(fixed);
      return; // onFeatChange sudah memanggil refreshAll()
    }
    // Background dengan feat pilihan per kategori: buang feat lama yang bukan kategori itu.
    const current = featDataMap[characterState.choices.feat];
    if (bg.featCategories && characterState.choices.feat && !(current && bg.featCategories.includes(current.category))) {
      featSelect.value = "";
      onFeatChange("");
      return;
    }
  }
  refreshAll();
}
