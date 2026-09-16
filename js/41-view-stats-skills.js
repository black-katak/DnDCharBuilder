// --------------------------------------------------------------------------
// 41-view-stats-skills.js -- VIEW P2 (Ability Score & HP) + P3 (Skills)
// --------------------------------------------------------------------------


/* ==========================================================================
   HANDLER P3: CHOICES & EQUIPMENT
   ========================================================================== */
function renderClassSkillsUI() {
  const countLabel = document.getElementById("class-skills-count");
  const cls = classDataMap[characterState.class];
  const choice = cls ? cls.skillChoice : { from: [], count: 0 };
  countLabel.textContent = choice.count ? `(pilih ${choice.count})` : "";
  renderSkillSlots("class-skills-slots", choice.from, choice.count,
    () => characterState.choices.classSkills,
    (arr) => { characterState.choices.classSkills = arr; });
}


function renderSpeciesSkillsUI() {
  const countLabel = document.getElementById("species-skills-count");
  const race = raceDataMap[characterState.race];
  const choice = parseSkillChoice(race && race.raw ? race.raw.skillProficiencies : null);
  countLabel.textContent = choice.count ? `(pilih ${choice.count})` : "";
  renderSkillSlots("species-skills-slots", choice.from, choice.count,
    () => characterState.choices.speciesSkills,
    (arr) => { characterState.choices.speciesSkills = arr; });
}


// Background 2024 memberi 2 skill TETAP (bukan pilihan) -> tampilkan sebagai info.
function renderBackgroundSkillsUI() {
  const container = document.getElementById("background-skills-slots");
  const bg = backgroundDataMap[characterState.background];
  if (!bg || !bg.skills.length) {
    container.innerHTML = '<p class="text-xs text-zinc-500 italic">Pilih Background dulu di P1.</p>';
    return;
  }
  container.innerHTML = bg.skills.map(k => {
    const meta = SKILLS.find(s => s.key === k) || { label: titleCase(k) };
    return `<div class="text-sm bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 flex items-center gap-2">
      <span class="text-emerald-400">✔</span> ${escapeHtml(meta.label)}
    </div>`;
  }).join("");
}


// Render N dropdown terpisah (1 slot = 1 skill), meniru UI AideDD.
// Skill yang sudah dipakai slot/sumber lain otomatis di-disable supaya TIDAK BISA dipilih
// dua kali (dicek lintas Class/Species/Background/Feat lewat getAllTakenSkills()).
function renderSkillSlots(containerId, fromList, count, getArr, setArr) {
  const container = document.getElementById(containerId);
  if (!fromList || fromList.length === 0 || !count) {
    container.innerHTML = '<p class="text-xs text-zinc-500 italic">Tidak ada pilihan skill untuk kombinasi ini.</p>';
    return;
  }

  const current = getArr();
  // Semua skill yang sudah terpakai dari SEMUA sumber (untuk cegah duplikat).
  const takenElsewhere = new Set(getAllTakenSkills());
  const suggested = getSuggestedSkillKeys();
  container.innerHTML = "";

  for (let slot = 0; slot < count; slot++) {
    const selected = current[slot] || "";
    const wrap = document.createElement("div");
    const buildOption = k => {
      const meta = SKILLS.find(s => s.key === k) || { label: titleCase(k) };
      // disable kalau skill ini sudah dipakai di tempat lain (kecuali slot ini sendiri) -- ini
      // yang mencegah skill terpilih dua kali; slot ini sendiri selalu tetap bisa pilih ulang.
      const isTaken = takenElsewhere.has(k) && k !== selected;
      const star = suggested.has(k) ? "★ " : "";
      const tip = suggested.has(k) ? `${skillTip(k)}\n\n★ Disarankan: memakai ${meta.ability.toUpperCase()}, Ability Utama class-mu.` : skillTip(k);
      return `<option value="${escapeHtml(k)}" title="${escapeHtml(tip)}" ${k === selected ? "selected" : ""} ${isTaken ? "disabled" : ""}>${star}${escapeHtml(meta.label)}${isTaken ? " (sudah diambil)" : ""}</option>`;
    };
    const suggestedList = fromList.filter(k => suggested.has(k));
    const restList = fromList.filter(k => !suggested.has(k));
    const options = suggestedList.length
      ? `<optgroup label="★ Disarankan (Ability Utama)">${suggestedList.map(buildOption).join("")}</optgroup>${restList.length ? `<optgroup label="Lainnya">${restList.map(buildOption).join("")}</optgroup>` : ""}`
      : fromList.map(buildOption).join("");

    wrap.innerHTML = `<select class="w-full bg-zinc-900 border ${selected ? "border-zinc-600" : "border-amber-600/70"} rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
      <option value="">-- Pilih skill ${slot + 1} --</option>${options}
    </select>
    ${selected ? choiceHintHtml(skillTip(selected), { max: 180 }) : choiceHintEmpty(`skill ${slot + 1}`)}`;

    const select = wrap.querySelector("select");
    select.title = selected ? skillTip(selected) : "Pilih skill — arahkan kursor ke pilihan untuk melihat penjelasannya. Skill yang sudah diambil di sumber lain otomatis tidak bisa dipilih lagi (tidak bisa dobel).";
    select.addEventListener("change", () => {
      const arr = [...getArr()];
      arr[slot] = select.value;
      setArr(arr.filter((v, i) => v || i < count));
      refreshAll();
    });
    container.appendChild(wrap);
  }
}


// Tabel bonus skill -- dirender ke P3 DAN Summary (Summary = contekan char sheet).
function renderSkillsTable() {
  const pb = getProficiencyBonus(characterState.level);
  document.getElementById("skills-pb").textContent = formatModifier(pb);

  const proficient = new Set(getAllTakenSkills());
  const expertise = new Set(getFeatExpertiseSkills());

  const html = SKILLS.map(s => {
    const abilityMod = abilityModifier(getFinalScore(s.ability));
    const isProf = proficient.has(s.key);
    const isExp = expertise.has(s.key) && isProf; // expertise hanya berlaku kalau sudah proficient
    const total = abilityMod + (isExp ? pb * 2 : isProf ? pb : 0);
    const why = `${skillTip(s.key)}\n\nBonus: ${s.ability.toUpperCase()} ${formatModifier(abilityMod)}${isExp ? ` + Expertise ${formatModifier(pb * 2)}` : isProf ? ` + Proficiency ${formatModifier(pb)}` : " (tidak proficient)"} = ${formatModifier(total)}`;
    return `<div class="flex items-center justify-between border-b border-zinc-800 py-1 text-sm cursor-help" title="${escapeHtml(why)}">
      <span class="flex items-center gap-2">
        <span class="${isExp ? "text-amber-400" : isProf ? "text-emerald-400" : "text-zinc-700"}">${isExp ? "★" : isProf ? "✔" : "○"}</span>
        <span class="${isProf ? "font-semibold" : "text-zinc-400"}">${s.label}</span>
        <span class="text-[10px] text-zinc-600 uppercase">${s.ability}</span>
        ${isExp ? '<span class="text-[9px] bg-amber-600 text-white px-1 rounded">EXP</span>' : ""}
      </span>
      <span class="font-bold ${isProf ? "text-amber-400" : "text-zinc-500"}">${formatModifier(total)}</span>
    </div>`;
  }).join("");
  ["skills-table", "summary-skills"].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = html; });
}


function onFeatChange(value) {
  characterState.choices.feat = value;
  characterState.choices.featOptions = {};
  updateFeatHint();
  renderFeatOptionsUI();
  refreshAll();
}


function updateFeatHint() {
  const value = characterState.choices.feat;
  document.getElementById("feat-hint").innerHTML = (value && featDataMap[value]) ? parseEntries(featDataMap[value].entries) : "";
}


function onSpeciesFeatChange(value) {
  characterState.choices.speciesFeat = value;
  refreshAll();
}


/* ==========================================================================
   P2: POINT BUY LOGIC
   ========================================================================== */
function buildAbilityTable() {
  const body = document.getElementById("ability-table-body");
  body.innerHTML = "";
  ABILITIES.forEach(a => {
    const row = document.createElement("tr");
    row.className = "border-b border-zinc-800";
    row.id = `ability-row-${a.key}`;
    row.innerHTML = `
      <td class="py-2 pr-2">
        <p class="font-semibold">${a.label} ${tipIcon(null, ABILITY_INFO[a.key])}<span id="ability-primary-${a.key}" class="hidden text-[10px] text-amber-400 font-bold ml-1">★ Ability Utama</span></p>
        <p class="text-[10px] text-zinc-500 uppercase">${a.key}</p>
      </td>
      <td class="py-2 px-2">
        <div class="flex items-center gap-2 justify-center">
          <button type="button" id="minus-${a.key}" onclick="changeScore('${a.key}',-1)"
            class="w-7 h-7 rounded-full bg-zinc-700 hover:bg-red-600 font-bold leading-none transition">-</button>
          <span id="score-${a.key}" class="w-6 text-center font-bold text-amber-400">8</span>
          <button type="button" id="plus-${a.key}" onclick="changeScore('${a.key}',1)"
            class="w-7 h-7 rounded-full bg-zinc-700 hover:bg-green-600 font-bold leading-none transition">+</button>
        </div>
      </td>
      <td class="py-2 px-2">
        <div class="flex items-center justify-center gap-1">
          <button type="button" id="bgminus-${a.key}" onclick="changeBackgroundBonus('${a.key}',-1)"
            class="w-7 h-7 rounded-full bg-zinc-700 hover:bg-red-600 text-sm font-bold leading-none hidden" aria-label="Kurangi bonus Background">-</button>
          <span id="bonus-${a.key}" class="text-emerald-400 font-semibold">+0</span>
          <button type="button" id="bgplus-${a.key}" onclick="changeBackgroundBonus('${a.key}',1)"
            class="w-7 h-7 rounded-full bg-zinc-700 hover:bg-green-600 text-sm font-bold leading-none hidden" aria-label="Tambah bonus Background">+</button>
        </div>
      </td>
      <td class="py-2 px-2 text-center">
        <span id="final-${a.key}" class="font-bold text-amber-300">8</span>
        <span id="mod-${a.key}" class="text-zinc-400 text-xs">(-1)</span>
      </td>
    `;
    body.appendChild(row);
  });
}


function changeScore(key, delta) {
  const current = characterState.abilityScores[key];
  const next = current + delta;
  if (next < SCORE_MIN || next > SCORE_MAX) return;

  if (delta > 0) {
    const costDelta = POINT_BUY_COST[next] - POINT_BUY_COST[current];
    const remaining = POINT_BUY_TOTAL - characterState.pointsUsed;
    if (costDelta > remaining) return;
  }

  characterState.abilityScores[key] = next;
  recalcPointsUsed();
  refreshAll();
}


function recalcPointsUsed() {
  let used = 0;
  ABILITIES.forEach(a => { used += POINT_BUY_COST[characterState.abilityScores[a.key]]; });
  characterState.pointsUsed = used;
}


// Geser alokasi bonus ability Background: tiap ability boleh 0-2, total gabungan
// (semua ability "eligible") dikunci maksimal 3 -- ini otomatis mereproduksi
// dua opsi resmi (+2/+1 ke dua ability, atau +1/+1/+1 ke tiga ability).
function changeBackgroundBonus(key, delta) {
  const assign = characterState.choices.backgroundAbilityAssign;
  const current = assign[key] || 0;
  const next = current + delta;
  if (next < 0 || next > 2) return;
  const totalOthers = Object.values(assign).reduce((a, b) => a + b, 0) - current;
  if (delta > 0 && totalOthers + next > 3) return;
  assign[key] = next;
  refreshAll();
}


function updateAbilityTable() {
  const remaining = POINT_BUY_TOTAL - characterState.pointsUsed;
  document.getElementById("points-remaining").textContent = remaining;
  const bar = document.getElementById("points-bar");
  if (bar) bar.style.width = `${Math.min(100, (characterState.pointsUsed / POINT_BUY_TOTAL) * 100)}%`;

  const bg = backgroundDataMap[characterState.background];
  const eligible = (bg && bg.abilityBonus.eligible) || [];
  const assign = characterState.choices.backgroundAbilityAssign;
  const poolUsed = Object.values(assign).reduce((a, b) => a + b, 0);

  // Tandai ability utama Class-mu (★) supaya pemula tahu ke mana poin Point Buy sebaiknya diarahkan.
  const cls = classDataMap[characterState.class];
  const primaryKeys = cls && cls.primary ? cls.primary.toLowerCase().split("/").map(s => s.trim()) : [];
  ABILITIES.forEach(a => {
    const badge = document.getElementById(`ability-primary-${a.key}`);
    if (badge) badge.classList.toggle("hidden", !primaryKeys.includes(a.key));
  });

  ABILITIES.forEach(a => {
    const base = characterState.abilityScores[a.key];
    const bonus = getTotalAbilityBonus(a.key);
    const final = base + bonus;

    document.getElementById(`score-${a.key}`).textContent = base;
    document.getElementById(`bonus-${a.key}`).textContent = formatModifier(bonus);
    document.getElementById(`final-${a.key}`).textContent = final;
    document.getElementById(`mod-${a.key}`).textContent = `(${formatModifier(abilityModifier(final))})`;

    const costToIncrease = POINT_BUY_COST[Math.min(base + 1, SCORE_MAX)] - POINT_BUY_COST[base];
    const minusBtn = document.getElementById(`minus-${a.key}`);
    const plusBtn = document.getElementById(`plus-${a.key}`);
    minusBtn.disabled = base <= SCORE_MIN;
    plusBtn.disabled = base >= SCORE_MAX || costToIncrease > remaining;
    minusBtn.classList.toggle("opacity-30", minusBtn.disabled);
    plusBtn.classList.toggle("opacity-30", plusBtn.disabled);

    // Tombol alokasi bonus Background: hanya tampil untuk ability yang "eligible".
    const bgMinusBtn = document.getElementById(`bgminus-${a.key}`);
    const bgPlusBtn = document.getElementById(`bgplus-${a.key}`);
    const isEligible = eligible.includes(a.key);
    bgMinusBtn.classList.toggle("hidden", !isEligible);
    bgPlusBtn.classList.toggle("hidden", !isEligible);
    if (isEligible) {
      const own = assign[a.key] || 0;
      bgMinusBtn.disabled = own <= 0;
      bgPlusBtn.disabled = own >= 2 || poolUsed >= 3;
      bgMinusBtn.classList.toggle("opacity-30", bgMinusBtn.disabled);
      bgPlusBtn.classList.toggle("opacity-30", bgPlusBtn.disabled);
    }
  });
}


/* ==========================================================================
   KALKULASI: HP, PROFICIENCY BONUS, AC
   ========================================================================== */
// Pastikan characterState.hp.perLevel punya entri utk tiap level 1..level saat ini.
// Default: Level 1 = max Hit Die (aturan standar), Level >1 = rata-rata dibulatkan ke atas.
// Nilai per-level tetap bisa diubah manual lewat changeHpDice() (mis. kalau mau roll dadu asli).
function ensureHpPerLevelDefaults() {
  const cls = classDataMap[characterState.class];
  const faces = cls ? cls.hitDieFaces : 8;
  const avg = Math.floor(faces / 2) + 1;
  for (let lvl = 1; lvl <= characterState.level; lvl++) {
    if (characterState.hp.perLevel[lvl] === undefined) {
      characterState.hp.perLevel[lvl] = lvl === 1 ? faces : avg;
    }
  }
  Object.keys(characterState.hp.perLevel).forEach(k => {
    if (+k > characterState.level) delete characterState.hp.perLevel[k];
  });
}


function changeHpDice(level, delta) {
  const cls = classDataMap[characterState.class];
  const faces = cls ? cls.hitDieFaces : 8;
  const current = characterState.hp.perLevel[level] || 0;
  const next = current + delta;
  if (next < 1 || next > faces) return;
  characterState.hp.perLevel[level] = next;
  refreshAll();
}


function renderHpTable() {
  const body = document.getElementById("hp-table-body");
  const cls = classDataMap[characterState.class];
  if (!cls) {
    body.innerHTML = `<tr><td colspan="4" class="py-4 text-center text-zinc-500 italic text-xs">Pilih Class dulu di P1.</td></tr>`;
    document.getElementById("hp-grand-total").textContent = "-";
    const emptyNote = document.getElementById("hp-bonus-note");
    if (emptyNote) emptyNote.textContent = "";
    return;
  }

  ensureHpPerLevelDefaults();
  const faces = cls.hitDieFaces;
  const conMod = abilityModifier(getFinalScore("con"));

  let rows = "";
  for (let lvl = 1; lvl <= characterState.level; lvl++) {
    const dice = characterState.hp.perLevel[lvl] || 0;
    rows += `<tr class="border-b border-zinc-800">
      <td class="py-1.5 pr-2">Level ${lvl} <span class="text-zinc-600">(d${faces})</span></td>
      <td class="py-1.5 px-2">
        <div class="flex items-center justify-center gap-1">
          <button type="button" onclick="changeHpDice(${lvl},-1)" aria-label="Kurangi dadu HP level ${lvl}" class="w-7 h-7 rounded-full bg-zinc-700 hover:bg-red-600 text-sm font-bold leading-none">-</button>
          <span class="w-6 text-center font-semibold text-amber-300">${dice}</span>
          <button type="button" onclick="changeHpDice(${lvl},1)" aria-label="Tambah dadu HP level ${lvl}" class="w-7 h-7 rounded-full bg-zinc-700 hover:bg-green-600 text-sm font-bold leading-none">+</button>
        </div>
      </td>
      <td class="py-1.5 px-2 text-center text-emerald-400">${formatModifier(conMod)}</td>
      <td class="py-1.5 px-2 text-center font-bold text-amber-300">${dice + conMod}</td>
    </tr>`;
  }
  body.innerHTML = rows;
  document.getElementById("hp-grand-total").textContent = getHpGrandTotal();
  const note = document.getElementById("hp-bonus-note");
  if (note) {
    const bonus = getHpBonusSources();
    note.textContent = bonus.length ? `Bonus HP maksimum: ${bonus.map(b => `${b.label} +${b.amount}`).join(", ")} (sudah termasuk di Total HP).` : "";
  }
}
