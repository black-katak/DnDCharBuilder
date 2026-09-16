// --------------------------------------------------------------------------
// 42-view-level.js -- VIEW P4 (Level & pilihan fitur)
// --------------------------------------------------------------------------


// Progresi level: tampilkan tiap level 1..level saat ini, fitur yang didapat,
// dan slot pilihan yang wajib diisi di level itu (model choice[] per level ala AideDD).
function renderLevelProgression() {
  const container = document.getElementById("level-progression");
  const maxLabel = document.getElementById("level-progress-max");
  const cls = classDataMap[characterState.class];
  if (maxLabel) maxLabel.textContent = characterState.level;

  if (!cls || !cls.features) {
    container.innerHTML = '<p class="text-sm text-zinc-500 italic">Pilih Class dulu di P1 untuk melihat progresi level.</p>';
    return;
  }

  // Dihitung SEKALI untuk seluruh panel (bukan per slot pilihan).
  const takenSkillsForLevelUI = getAllTakenSkills();

  let html = "";
  for (let lvl = 1; lvl <= characterState.level; lvl++) {
    const subFeats = (((cls.subclassData || {})[characterState.subclass] || {}).features || []);
    const featuresAtLevel = [
      ...cls.features.filter(f => f.level === lvl).map(f => ({ f, origin: "" })),
      ...subFeats.filter(f => f.level === lvl).map(f => ({ f, origin: characterState.subclass }))
    ];
    const isNewest = lvl === characterState.level && characterState.level > 1;

    html += `<div class="border ${isNewest ? "border-emerald-600/60 bg-emerald-950/20" : "border-zinc-700 bg-zinc-800/40"} rounded-lg p-3">
      <p class="text-sm font-bold mb-2 flex items-center gap-2">
        <span class="${isNewest ? "text-emerald-400" : "text-amber-400"}">Level ${lvl}</span>
        ${isNewest ? '<span class="text-[10px] bg-emerald-600 text-white px-1.5 py-0.5 rounded">BARU</span>' : ""}
        <span class="text-xs text-zinc-500 font-normal">Proficiency Bonus ${formatModifier(getProficiencyBonus(lvl))}</span>
      </p>`;

    if (featuresAtLevel.length === 0) {
      html += '<p class="text-xs text-zinc-500 italic">Tidak ada fitur class baru di level ini.</p>';
    } else {
      html += '<div class="space-y-2">';
      featuresAtLevel.forEach(({ f, origin }) => {
        const specs = getFeatureChoiceSpecs(f);
        // Nama fitur sekarang bisa di-hover: isi/efek fiturnya langsung terbaca di sini,
        // tanpa harus pindah ke Buku Catatan.
        html += `<div class="text-xs">
          <span class="font-semibold text-zinc-200 cursor-help border-b border-dotted border-zinc-600" title="${escapeHtml(featureEffectTip(f, origin))}">${escapeHtml(f.name)}</span>${origin ? ` <span class="text-[10px] text-violet-300">(${escapeHtml(origin)})</span>` : ""}`;
        specs.forEach(spec => {
          const chosen = characterState.choices.levelChoices[spec.key] || "";
          if (spec.options.length === 0) {
            html += ` <span class="text-zinc-500">— butuh pilihan ${escapeHtml(spec.kind)}, tapi datanya belum tersedia.</span>`;
            return;
          }
          // skill/expertise yang sudah dipakai slot lain tidak boleh dipilih lagi
          const usedElsewhere = new Set(Object.entries(characterState.choices.levelChoices)
            .filter(([k, v]) => v && k !== spec.key && /^(exp|skill):/.test(v)).map(([, v]) => v));
          // ...begitu juga skill yang sudah proficient dari SUMBER LAIN (Background,
          // Class, Species, feat, fitur lain) -- ambil lagi di sini cuma buang slot.
          const ownedSkills = new Set(takenSkillsForLevelUI);
          if (chosen.startsWith("skill:")) ownedSkills.delete(chosen.slice(6)); // pilihan slot ini sendiri
          const tipOf = o => o.title || optionTip(o.v) || "";
          const chosenOpt = spec.options.find(o => o.v === chosen);
          html += `
            <div class="mt-1">
              <div class="flex items-center gap-2">
                <span class="text-zinc-500 whitespace-nowrap cursor-help" title="${escapeHtml(levelChoiceKindTip(spec.kind))}">${escapeHtml(spec.kind)}:</span>
                <select data-choice-key="${escapeHtml(spec.key)}" title="${escapeHtml(chosenOpt ? (tipOf(chosenOpt) || levelChoiceKindTip(spec.kind)) : `${levelChoiceKindTip(spec.kind)}\n\nArahkan kursor ke tiap pilihan untuk melihat penjelasannya.`)}"
                  class="level-choice-select flex-1 min-w-0 bg-zinc-900 border ${chosen ? "border-zinc-600" : "border-amber-600/70"} rounded px-2 py-1 text-xs focus:outline-none focus:ring-1 focus:ring-amber-500">
                  <option value="">-- Belum dipilih --</option>
                  ${spec.options.map(o => {
                    const dupSkill = o.v.startsWith("skill:") && ownedSkills.has(o.v.slice(6));
                    const off = o.v !== chosen && (o.disabled || usedElsewhere.has(o.v) || dupSkill);
                    const why = o.disabled ? " (belum proficient)" : dupSkill ? " (sudah proficient dari sumber lain)" : " (sudah dipilih)";
                    return `<option value="${escapeHtml(o.v)}" title="${escapeHtml(tipOf(o))}" ${o.v === chosen ? "selected" : ""} ${off ? "disabled" : ""}>${escapeHtml(o.t)}${off ? why : (o.note || "")}</option>`;
                  }).join("")}
                </select>
              </div>
              ${chosenOpt ? choiceHintHtml(tipOf(chosenOpt)) : choiceHintEmpty(spec.kind.toLowerCase())}
            </div>`;
        });
        html += `</div>`;
      });
      html += "</div>";
    }
    html += "</div>";
  }

  container.innerHTML = html;

  // Wiring semua dropdown pilihan level
  container.querySelectorAll(".level-choice-select").forEach(select => {
    select.addEventListener("change", () => {
      const key = select.getAttribute("data-choice-key");
      characterState.choices.levelChoices[key] = select.value;
      // Kalau yang dipilih adalah Subclass, sinkronkan juga ke state utama + dropdown P1.
      if (/::[^:]*subclass$/i.test(key) && select.value) {
        characterState.subclass = select.value;
      }
      refreshAll();
    });
  });
}


// ------------------------------------------------------------------------
// "Options": sub-pilihan yang dipicu oleh Feat tertentu -- kerangka awal ini
// menangani kasus paling umum: Feat "Magic Initiate" (dan variannya) perlu
// memilih 1 Class untuk menentukan sumber daftar spell-nya.
// ------------------------------------------------------------------------
function renderFeatOptionsUI() {
  const wrap = document.getElementById("feat-options-wrap");
  const container = document.getElementById("feat-options");
  container.innerHTML = "";

  // Kumpulkan semua feat yang sedang dimiliki karakter (background/species/level)
  const activeFeats = [];
  if (characterState.choices.feat) activeFeats.push(characterState.choices.feat);
  if (characterState.choices.speciesFeat) activeFeats.push(characterState.choices.speciesFeat);
  Object.values(characterState.choices.levelChoices).forEach(v => { if (v && featDataMap[v]) activeFeats.push(v); });

  const allSpecs = [];
  [...new Set(activeFeats)].forEach(f => {
    getFeatChoiceSpecs(f).forEach(spec => allSpecs.push({ feat: f, ...spec }));
  });

  if (allSpecs.length === 0) { wrap.hidden = true; return; }
  wrap.hidden = false;

  // Cegah pilihan dobel: skill yang sudah dimiliki dari sumber mana pun, dan
  // opsi yang sudah dipakai slot feat lain, di-disable (setara compPris di AideDD).
  const ownedSkills = new Set(getAllTakenSkills());
  const usedByOtherSlots = new Set(
    Object.entries(characterState.choices.featOptions)
      .filter(([k, v]) => v && /::/.test(k))
      .map(([, v]) => v)
  );

  allSpecs.forEach(spec => {
    const div = document.createElement("div");
    const current = characterState.choices.featOptions[spec.key] || "";
    const ownedSpells = getOwnedSpellNamesLower(spec.key); // spell yang sudah dimiliki dari sumber lain
    const isTaken = o => {
      if (o.v === current) return false;                       // pilihan slot ini sendiri
      if (usedByOtherSlots.has(o.v)) return true;              // dipakai slot feat lain
      if (o.v.startsWith("skill:") && ownedSkills.has(o.v.slice(6))) return true; // sudah proficient
      if (o.v.startsWith("spell:") && ownedSpells.has(o.v.slice(6).toLowerCase())) return true; // spell sudah dimiliki
      return false;
    };
    const dupReason = o => o.v.startsWith("spell:") ? " (sudah kamu punya)" : " (sudah diambil)";
    div.innerHTML = `
      <label class="block text-xs font-semibold mb-1" title="${escapeHtml(formatFeatTooltip(spec.feat))}">${escapeHtml(spec.feat)} — ${escapeHtml(spec.label)}</label>
      <select data-feat-key="${escapeHtml(spec.key)}" title="${escapeHtml(current ? optionTip(current) : "Arahkan kursor ke pilihan untuk melihat penjelasannya")}"
        class="feat-option-select w-full bg-zinc-900 border ${current ? "border-zinc-600" : "border-amber-600/70"} rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500">
        <option value="">-- Belum dipilih --</option>
        ${spec.options.map(o => `<option value="${escapeHtml(o.v)}" title="${escapeHtml(optionTip(o.v))}" ${o.v === current ? "selected" : ""} ${isTaken(o) ? "disabled" : ""}>${escapeHtml(o.t)}${isTaken(o) ? dupReason(o) : ""}</option>`).join("")}
      </select>
      ${current ? choiceHintHtml(optionTip(current)) : choiceHintEmpty(spec.label.toLowerCase())}`;
    container.appendChild(div);
  });

  container.querySelectorAll(".feat-option-select").forEach(select => {
    select.addEventListener("change", () => {
      characterState.choices.featOptions[select.getAttribute("data-feat-key")] = select.value;
      refreshAll();
    });
  });
}
