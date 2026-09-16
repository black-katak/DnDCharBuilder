// --------------------------------------------------------------------------
// 44-view-spells.js -- VIEW P6 (Spells)
// --------------------------------------------------------------------------


function addSpellRow(spellLevel) {
  const current = getSpellRowCount(spellLevel);
  if (current >= MAX_SPELL_ROWS) return;
  characterState.spellRowCount[spellLevel] = current + 1;
  refreshAll();
}


function removeSpellRow(spellLevel, idx) {
  const list = characterState.spells[spellLevel] || [];
  list.splice(idx, 1);
  characterState.spells[spellLevel] = list;
  const current = getSpellRowCount(spellLevel);
  characterState.spellRowCount[spellLevel] = Math.max(0, current - 1);
  refreshAll();
}


function setSpellChoice(spellLevel, idx, value) {
  characterState.spells[spellLevel] = characterState.spells[spellLevel] || [];
  characterState.spells[spellLevel][idx] = value;
  refreshAll();
}


function renderGrantedSpellsBlock(list) {
  // Dikelompokkan per sumber + level perolehan, supaya tiap chip cukup berisi nama & level spell
  // (sebelumnya teks "dari ... · sejak Lv ..." diulang di setiap chip).
  const groups = {};
  list.forEach(s => { const k = `${s.from || ""}||${s.gainedAt}`; (groups[k] = groups[k] || []).push(s); });
  return `<div class="bg-emerald-950/20 border border-emerald-800/50 rounded-lg p-4">
    <p class="font-bold text-sm text-emerald-400 mb-1">✅ Selalu Siap — didapat otomatis <span class="text-xs font-normal text-zinc-500">(${list.length} spell)</span></p>
    <p class="text-xs text-zinc-500 mb-3">Tidak memakai slot pilihan di bawah dan tidak dihitung ke kuota Prepared.</p>
    <div class="space-y-3">
      ${Object.entries(groups).map(([k, arr]) => {
        const [from, lvl] = k.split("||");
        return `<div>
          <p class="text-[11px] uppercase tracking-wide text-zinc-500 mb-1">${escapeHtml(from ? `Dari ${from}` : "Otomatis")} · sejak Lv karakter ${escapeHtml(lvl)}</p>
          <div class="flex flex-wrap gap-1.5">
            ${arr.map(s => `<span class="text-xs bg-zinc-800 border border-zinc-700 rounded px-2 py-1" title="${escapeHtml(formatSpellTooltip(s.name))}">${escapeHtml(s.name)} <span class="text-amber-400">${spellLevelLabel(s.level)}</span></span>`).join("")}
          </div>
        </div>`;
      }).join("")}
    </div></div>`;
}


// Isi opsi yang sudah dipilih untuk sebuah fitur (dipakai di Buku Catatan)
function renderChosenOptionsHtml(f) {
  return (f.optionGroups || []).map((g, gi) => {
    const picks = [];
    for (let i = 0; i < g.count; i++) {
      const name = characterState.choices.levelChoices[`${f.level}::${f.name}::opt${gi}::${i}`];
      const choice = g.choices.find(c => c.name === name);
      if (choice) picks.push(choice);
    }
    if (!picks.length) {
      return `<p class="text-xs text-amber-400 mt-1">⚠ Belum memilih opsi (${g.choices.map(c => escapeHtml(c.name)).join(" / ")}) — pilih di P4.</p>`;
    }
    return picks.map(c => {
      // Isi optional feature (Eldritch Invocation/Metamagic/Maneuver) tidak ada di file
      // class -- diambil dari optionalfeatures.json.
      const of = findOptionalFeature(c.name);
      const entries = c.entries || (of && of.entries);
      const types = ((c.optFeatureType || (of && of.featureType) || [])).map(t => OPT_FEATURE_TYPE_LABELS[t] || t);
      const prereq = formatOptFeaturePrereq(c.prerequisite || (of && of.prerequisite));
      return `<div class="mt-2 ml-2 pl-2 border-l-2 border-emerald-700">
        <p class="text-xs font-semibold text-emerald-400">✔ Dipilih: ${escapeHtml(c.name)}${types.length ? ` <span class="text-zinc-500 font-normal">(${escapeHtml(types.join(", "))})</span>` : ""}</p>
        ${prereq ? `<p class="text-[11px] text-zinc-500">Syarat: ${escapeHtml(prereq)}</p>` : ""}
        ${entries ? parseEntries(entries) : '<p class="text-xs text-zinc-500 italic">Detail opsi ini tidak tersedia di data 5e.tools.</p>'}
      </div>`;
    }).join("");
  }).join("");
}


// Baris saran di atas dropdown tiap level spell (P6).
function renderSpellSuggestionLine(sugg, spellLevel, casterLabel) {
  const what = spellLevel === 0 ? "cantrip" : `spell level ${spellLevel}`;
  const roleChip = r => {
    const meta = SPELL_ROLES[r];
    const names = (sugg.byRole[r] || []).slice(0, 6).join(", ");
    const tip = `${meta.icon} ${meta.label} — ${meta.desc}\n\nContoh ${what} ${casterLabel} dengan peran ini: ${names}${(sugg.byRole[r] || []).length > 6 ? ", ..." : ""}`;
    return `<span class="inline-block text-[11px] bg-zinc-800 border border-amber-700/60 text-amber-300 rounded px-1.5 py-0.5 mr-1 mb-1 cursor-help" title="${escapeHtml(tip)}">${meta.icon} ${escapeHtml(meta.label)}</span>`;
  };
  const allRoles = SPELL_ROLE_ORDER.filter(r => sugg.byRole[r]);
  if (!allRoles.length) return "";
  if (!sugg.missing.length) {
    return `<p class="text-[11px] text-emerald-400 mb-2 cursor-help" title="${escapeHtml(`Peran yang tersedia di daftar ${what} ${casterLabel}: ${allRoles.map(r => SPELL_ROLES[r].label).join(", ")}.\nKaraktermu sudah punya semuanya, jadi sekarang bebas memilih sesuai selera.`)}">✓ Peran penting sudah terpenuhi — sisa pilihan ${escapeHtml(what)} bebas sesuai selera.</p>`;
  }
  const more = sugg.missingMore > 0
    ? ` <span class="text-zinc-500">(+${sugg.missingMore} peran lain menyusul setelah ini terisi)</span>` : "";
  return `<p class="text-[11px] text-zinc-400 mb-1">💡 Saran untuk <strong>${escapeHtml(casterLabel)}</strong>: karaktermu belum punya spell dengan peran ini (ada di daftar ${escapeHtml(what)}-mu) —${more}</p>
    <p class="mb-2">${sugg.missing.map(roleChip).join("")}</p>`;
}


function buildSpellOptions(available, { selected, takenInLevel, takenElsewhere, sugg, partition }) {
  const build = n => {
    const dupSelf = takenInLevel.has(n);
    const dupElse = !dupSelf && n.toLowerCase() !== String(selected).toLowerCase() && takenElsewhere.has(n.toLowerCase());
    const off = dupSelf || dupElse;
    const why = dupSelf ? " (sudah dipilih di baris lain)" : dupElse ? " (sudah kamu punya otomatis/dari fitur lain)" : "";
    const sp = spellsByName[n.toLowerCase()];
    const icons = sp ? spellRoleIcons(sp) : "";
    const star = sp && isSuggestedSpell(sp, sugg) ? "★ " : "";
    return `<option value="${escapeHtml(n)}" title="${escapeHtml(formatSpellTooltip(n))}" ${n === selected ? "selected" : ""} ${off ? "disabled" : ""}>${star}${icons ? icons + " " : ""}${escapeHtml(n)}${why}</option>`;
  };
  const { sug, rest } = partition || partitionSpellsBySuggestion(available, sugg);
  if (!sug.length) return available.map(build).join("");
  return `<optgroup label="★ Disarankan (melengkapi peran yang belum kamu punya)">${sug.map(build).join("")}</optgroup>`
    + (rest.length ? `<optgroup label="Lainnya">${rest.map(build).join("")}</optgroup>` : "");
}


// Kartu info spellcasting (Ability/Save DC/Attack/Prepared) + tabel Spell Slots.
// Dipasang ke SEMUA elemen ".spell-caster-info" / ".spell-slots-table" sekaligus
// (P6 dan Summary menampilkan info yang sama -- Summary = contekan buat char sheet).
function renderSpellcastingBlock() {
  const infoTargets = document.querySelectorAll(".spell-caster-info");
  const slotTargets = document.querySelectorAll(".spell-slots-table");
  if (!infoTargets.length && !slotTargets.length) return;

  const pb = getProficiencyBonus(characterState.level);
  const card = (label, value) => `<div class="bg-zinc-900 border border-zinc-700 rounded-lg p-3">
    <p class="text-[10px] uppercase text-zinc-500">${label}</p>
    <p class="font-bold text-lg text-amber-400">${value}</p></div>`;

  const cls = classDataMap[characterState.class];
  const caster = cls ? getCasterInfo() : null;
  let infoHtml = "";
  if (caster) {
    const ab = caster.spellcastingAbility || "int";
    const abMod = abilityModifier(getFinalScore(ab));
    infoHtml += card("Spellcasting Modifier" + tipIcon("spellmod"), `${formatModifier(abMod)} <span class="text-xs text-zinc-500 font-normal">(${ab.toUpperCase()})</span>`)
      + card("Spell Save DC" + tipIcon(null, `${GLOSSARY.savedc}\n\nRincian: 8 + ${pb} + ${formatModifier(abMod)} = ${8 + pb + abMod}`), 8 + pb + abMod)
      + card("Spell Attack" + tipIcon("spellatk"), formatModifier(pb + abMod))
      + card("Prepared" + tipIcon("prepared"), `${countChosenLeveledSpells()} / ${getPreparedSpellCount()}`);
  } else {
    infoHtml += `<p class="col-span-2 sm:col-span-4 text-xs text-zinc-500 italic">${!cls ? "Pilih Class dulu di P1."
      : `${escapeHtml(characterState.class)}${characterState.subclass ? " (" + escapeHtml(characterState.subclass) + ")" : ""} bukan spellcaster (dari Class).`}</p>`;
  }

  // Feat yang memberi spell (Magic Initiate dkk.) PUNYA spellcasting SENDIRI, terpisah
  // dari class -- tetap ditampilkan walau class-nya bukan caster (mis. Fighter + Magic
  // Initiate), supaya Save DC/Attack-nya kelihatan buat ditulis ke char sheet.
  getFeatSpellcastingSources().forEach(src => {
    const abMod = abilityModifier(getFinalScore(src.ability));
    const featLabel = escapeHtml(src.featName);
    infoHtml += card(`Mod. — ${featLabel}${tipIcon("spellmod")}`, `${formatModifier(abMod)} <span class="text-xs text-zinc-500 font-normal">(${src.ability.toUpperCase()})</span>`)
      + card(`Save DC — ${featLabel}${tipIcon("savedc")}`, 8 + pb + abMod)
      + card(`Attack — ${featLabel}${tipIcon("spellatk")}`, formatModifier(pb + abMod))
      + `<div class="bg-zinc-900 border border-zinc-700 rounded-lg p-3">
          <p class="text-[10px] uppercase text-zinc-500">Spell — ${escapeHtml(src.featName)}</p>
          <p class="font-semibold text-sm text-amber-400 leading-snug">${escapeHtml(src.spells.join(", "))}</p></div>`;
  });
  infoTargets.forEach(el => { el.innerHTML = infoHtml; });

  const slots = caster ? getSpellSlots() : null;
  const slotsHtml = (slots && slots.some(n => n > 0))
    ? `<div class="bg-zinc-900 border border-zinc-700 rounded-lg p-3">
        <p class="text-xs font-semibold text-zinc-400 mb-2">Spell Slots (Level ${characterState.level})${tipIcon("slots")}</p>
        <div class="flex flex-wrap gap-2">
          ${slots.map((n, i) => n > 0
            ? `<span class="text-xs bg-zinc-800 border border-zinc-600 rounded px-2 py-1">Lv ${i + 1}: <strong class="text-amber-400">${n}</strong></span>`
            : "").join("")}
        </div></div>`
    : "";
  slotTargets.forEach(el => { el.innerHTML = slotsHtml; });
}


function renderSpellsPage() {
  renderSpellcastingBlock();
  const sectionsEl = document.getElementById("spell-sections");
  if (!sectionsEl) return;

  const cls = classDataMap[characterState.class];
  if (!cls) {
    sectionsEl.innerHTML = '<p class="text-sm text-zinc-500 italic">Pilih Class dulu di P1.</p>';
    return;
  }
  const caster = getCasterInfo();
  if (!caster) {
    const casterSubs = (cls.subclasses || []).filter(n => ((cls.subclassData || {})[n] || {}).casterProgression);
    const subHint = casterSubs.length ? ` Subclass spellcaster untuk class ini: ${casterSubs.join(", ")} — pilih di P4 (Level 3).` : "";
    const grantedOnly = getGrantedSpells();
    sectionsEl.innerHTML = `<p class="text-sm text-zinc-500 italic">${escapeHtml(characterState.class)}${characterState.subclass ? " (" + escapeHtml(characterState.subclass) + ")" : ""} bukan spellcaster — tidak ada slot spell untuk dipilih.${escapeHtml(subHint)}</p>`
      + (grantedOnly.length ? renderGrantedSpellsBlock(grantedOnly) : "");
    return;
  }

  // --- Blok per level spell ---
  const spellList = caster.spellList || {};
  if (Object.keys(spellList).length === 0) {
    sectionsEl.innerHTML = '<p class="text-sm text-zinc-500 italic">Data spell belum termuat (atau class ini belum punya spell list di data 5e.tools).</p>';
    return;
  }

  const maxLevel = getMaxSpellLevel();
  let html = "";
  // Peran yang sudah dipunyai karakter -- dihitung SEKALI di sini, dipakai semua section.
  const ownedRoles = getOwnedSpellRoles();

  // --- Spell bawaan (subclass / fitur): otomatis, tidak dipilih ---
  const granted = getGrantedSpells();
  if (granted.length) html += renderGrantedSpellsBlock(granted);

  // --- Spell pilihan dari fitur class (mis. Mystic Arcanum Warlock) ---
  const featureSpells = getFeatureSpellChoices();
  if (featureSpells.length) {
    characterState.featureSpells = characterState.featureSpells || {};
    html += `<div class="bg-violet-950/20 border border-violet-800/50 rounded-lg p-4">
      <p class="font-bold text-sm text-violet-300 mb-1">🔮 Spell dari Fitur Class</p>
      <p class="text-xs text-zinc-500 mb-2">Di luar slot biasa &amp; kuota Prepared — dipakai sesuai aturan fiturnya.</p>
      <div class="space-y-2">
      ${featureSpells.map(fs => {
        const cur = characterState.featureSpells[fs.key] || "";
        const takenElsewhere = getOwnedSpellNamesLower(fs.key);
        return `<div class="flex items-center gap-2 text-xs">
          <span class="w-48 shrink-0 text-zinc-400">${escapeHtml(fs.feature)} <span class="text-zinc-600">(Lv ${fs.gainedAt} · ${spellLevelLabel(fs.spellLevel)})</span></span>
          <select data-feature-spell="${escapeHtml(fs.key)}" title="${escapeHtml(cur ? formatSpellTooltip(cur) : "Arahkan kursor ke tiap pilihan untuk melihat penjelasan spell-nya")}"
            class="feature-spell-select flex-1 bg-zinc-800 border ${cur ? "border-zinc-600" : "border-amber-600/70"} rounded px-2 py-1.5 text-sm">
            <option value="">-- Pilih ${spellLevelLabel(fs.spellLevel)} --</option>
            ${fs.options.map(n => {
              const dup = n.toLowerCase() !== cur.toLowerCase() && takenElsewhere.has(n.toLowerCase());
              const sp = spellsByName[n.toLowerCase()];
              const icons = sp ? spellRoleIcons(sp) : "";
              return `<option value="${escapeHtml(n)}" title="${escapeHtml(formatSpellTooltip(n))}" ${n === cur ? "selected" : ""} ${dup ? "disabled" : ""}>${icons ? icons + " " : ""}${escapeHtml(n)}${dup ? " (sudah kamu punya)" : ""}</option>`;
            }).join("")}
          </select></div>
          ${cur ? `<div class="ml-0 sm:ml-48">${choiceHintHtml(spellShortDesc(cur, 200))}</div>` : ""}`;
      }).join("")}
      </div></div>`;
  }

  for (let spellLevel = 0; spellLevel <= maxLevel; spellLevel++) {
    const rowCount = getSpellRowCount(spellLevel);
    const available = spellList[spellLevel] || [];
    // Section cantrip disembunyikan untuk caster tanpa cantrip (Paladin, Ranger);
    // section level 1+ SELALU tampil supaya Warlock bisa memilih spell level rendah.
    if (spellLevel === 0 && rowCount === 0 && typeof characterState.spellRowCount[0] !== "number") continue;

    const title = spellLevel === 0
      ? `${escapeHtml(caster.label)} Cantrips`
      : `Level ${spellLevel} ${escapeHtml(caster.label)} Spells`;
    const chosen = characterState.spells[spellLevel] || [];

    // SARAN per level (bukan cuma cantrip): peran apa saja yang ADA di daftar spell
    // class ini pada level ini, lalu mana yang karaktermu belum punya. Karena daftar
    // spell tiap class berbeda, sarannya otomatis menyesuaikan class (Cleric dapat
    // saran ✚ Penyembuh, Wizard tidak, dst.) tanpa daftar hardcode.
    const sugg = getSpellRoleSuggestion(available, ownedRoles);
    const partition = partitionSpellsBySuggestion(available, sugg);

    html += `<div class="bg-zinc-900 border border-zinc-700 rounded-lg p-4">
      <div class="flex items-center justify-between mb-2">
        <p class="font-bold text-sm">${title}</p>
        <span class="text-xs text-zinc-500">${available.length} spell tersedia</span>
      </div>
      ${renderSpellSuggestionLine(sugg, spellLevel, caster.label)}
      <div class="space-y-2">`;

    for (let i = 0; i < rowCount; i++) {
      const selected = chosen[i] || "";
      const slotKey = `spells::${spellLevel}::${i}`;
      // Cegah spell yang sama dipilih dua kali: di level yang sama (dobel slot), ATAU
      // sudah dimiliki lewat mekanisme lain (otomatis/Mystic Arcanum/feat) -- keduanya
      // cuma buang-buang slot, bukan memberi manfaat tambahan.
      const takenInLevel = new Set(chosen.filter((v, idx) => v && idx !== i));
      const takenElsewhere = getOwnedSpellNamesLower(slotKey);
      const spellMeta = selected ? spellsByName[selected.toLowerCase()] : null;
      html += `<div>
        <div class="flex items-center gap-2">
          <select data-spell-level="${spellLevel}" data-spell-idx="${i}"
            title="${selected ? escapeHtml(formatSpellTooltip(selected)) : "Pilih spell untuk melihat penjelasannya"}"
            class="spell-select flex-1 bg-zinc-800 border border-zinc-600 rounded px-2 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-amber-500">
            <option value="">-- Pilih spell --</option>
            ${buildSpellOptions(available, { selected, takenInLevel, takenElsewhere, sugg, partition })}
          </select>
          <button type="button" onclick="removeSpellRow(${spellLevel}, ${i})" title="Hapus baris" aria-label="Hapus baris spell"
            class="w-9 h-9 shrink-0 rounded bg-zinc-700 hover:bg-red-600 text-base font-bold leading-none">−</button>
        </div>
        ${spellMeta ? `<p class="text-[10px] text-zinc-500 mt-0.5 ml-1 pr-9" title="${escapeHtml(formatSpellTooltip(selected))}">${escapeHtml(formatSpellMeta(spellMeta))}</p>
        <p class="text-[11px] text-zinc-400 italic mt-0.5 ml-1 pr-9 cursor-help" title="${escapeHtml(formatSpellTooltip(selected))}">${escapeHtml(spellShortDesc(selected))}</p>` : ""}
      </div>`;
    }

    html += `</div>
      <button type="button" onclick="addSpellRow(${spellLevel})" ${rowCount >= MAX_SPELL_ROWS ? "disabled" : ""}
        class="mt-3 px-3 py-2 rounded bg-zinc-700 hover:bg-emerald-600 text-xs font-semibold disabled:opacity-40">+ Tambah baris</button>
    </div>`;
  }

  sectionsEl.innerHTML = html;

  sectionsEl.querySelectorAll(".feature-spell-select").forEach(select => {
    select.addEventListener("change", () => {
      characterState.featureSpells = characterState.featureSpells || {};
      characterState.featureSpells[select.getAttribute("data-feature-spell")] = select.value;
      refreshAll();
    });
  });

  sectionsEl.querySelectorAll(".spell-select").forEach(select => {
    select.addEventListener("change", () => {
      setSpellChoice(
        parseInt(select.getAttribute("data-spell-level"), 10),
        parseInt(select.getAttribute("data-spell-idx"), 10),
        select.value
      );
    });
  });
}


// Ringkasan spell di Summary: SEMUA spell karakter (pilihan, otomatis, dari fitur & feat)
// dengan mekanik utama langsung terlihat + penjelasan lengkap saat diklik.
function renderSpellList() {
  const container = document.getElementById("spell-list");
  if (!container) return;

  const items = [];
  getGrantedSpells().forEach(g => items.push({ name: g.name, tag: `otomatis · dari ${g.from}` }));
  Object.entries(characterState.spells).forEach(([lvl, list]) => (list || []).filter(Boolean)
    .forEach(n => items.push({ name: n, tag: lvl === "0" ? "cantrip pilihan" : "prepared" })));
  Object.entries(characterState.featureSpells || {}).forEach(([k, n]) => { if (n) items.push({ name: n, tag: `dari fitur ${k.split("::")[1]}` }); });
  Object.entries(characterState.choices.featOptions).forEach(([k, v]) => {
    if (typeof v === "string" && v.startsWith("spell:")) items.push({ name: v.slice(6), tag: `dari feat ${k.split("::")[0]}` });
  });

  const seen = new Set();
  const unique = items.filter(e => { const k = e.name.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  if (unique.length === 0) {
    container.innerHTML = '<p class="text-xs text-zinc-500 italic">Belum ada spell. Buka P6 · Spells untuk memilih.</p>';
    return;
  }

  const caster = getCasterInfo();
  const ab = caster ? caster.spellcastingAbility : null;
  const abMod = ab ? abilityModifier(getFinalScore(ab)) : 0;
  const pb = getProficiencyBonus(characterState.level);
  const lvlOf = n => { const s = spellsByName[n.toLowerCase()]; return s ? s.level : 99; };
  unique.sort((a, b) => lvlOf(a.name) - lvlOf(b.name) || a.name.localeCompare(b.name));

  container.innerHTML = unique.map(e => {
    const s = spellsByName[e.name.toLowerCase()];
    if (!s) return `<div class="text-sm text-zinc-400">${escapeHtml(e.name)} <span class="text-xs text-zinc-600">(detail tidak tersedia)</span></div>`;
    const chips = getSpellMechanics(s, { abMod, pb, hasAbility: !!ab });
    return `<details class="bg-zinc-800/60 border border-zinc-700 rounded-lg px-3 py-2">
      <summary class="cursor-pointer text-sm">
        <span class="font-semibold text-zinc-100">${escapeHtml(s.name)}</span>
        <span class="text-xs text-amber-400 ml-1">${spellLevelLabel(s.level)}</span>
        <span class="text-xs text-zinc-500 ml-1">· ${escapeHtml(e.tag)}</span>
        ${chips.length ? `<span class="block mt-1">${chips.map(c => `<span class="inline-block text-xs bg-zinc-900 border border-zinc-700 rounded px-1.5 py-0.5 mr-1 mb-1">${escapeHtml(c)}</span>`).join("")}</span>` : ""}
      </summary>
      <p class="text-[11px] text-zinc-500 mt-2 mb-1">${escapeHtml(formatSpellMeta(s))}</p>
      <div class="text-xs text-zinc-300 leading-relaxed">${parseEntries(s.entries)}</div>
      ${s.entriesHigherLevel ? `<p class="text-xs font-semibold text-amber-300 mt-1">Di level lebih tinggi</p><div class="text-xs text-zinc-300">${parseEntries(s.entriesHigherLevel)}</div>` : ""}
    </details>`;
  }).join("");
}
