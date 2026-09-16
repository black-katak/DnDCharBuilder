// --------------------------------------------------------------------------
// 45-view-summary.js -- VIEW Summary/P7 (Core Stats, Feats, Companion, Buku Catatan)
// --------------------------------------------------------------------------


function renderCompanions() {
  const el = document.getElementById("companion-section");
  if (!el) return;
  const refs = getCompanionRefs();
  if (!refs.length) {
    el.innerHTML = '<p class="text-xs text-zinc-500 italic">Belum ada companion/creature dari fitur class atau subclass di level ini.</p>';
    return;
  }
  el.innerHTML = refs.map(r => {
    const key = `${r.name.toLowerCase()}|${r.source}`;
    const from = r.origin === "spell"
      ? `dari Spell ${r.feature} (${spellLevelLabel(r.level)})`
      : `dari fitur ${r.feature} (Lv ${r.level}${r.origin === "subclass" ? ", " + characterState.subclass : ""})`;
    if (!(key in creatureCache)) {
      loadCreature(r.name, r.source);
      return `<div class="text-sm text-zinc-400">⏳ Memuat stat block <strong>${escapeHtml(r.name)}</strong> ${escapeHtml(from)}...</div>`;
    }
    const mon = creatureCache[key];
    if (!mon) return `<div class="text-sm text-zinc-400">${escapeHtml(r.name)} <span class="text-xs text-zinc-600">${escapeHtml(from)} — stat block tidak tersedia.</span></div>`;
    const companionLike = !!(mon.summonedByClass || mon.summonedBySpell);
    return `<details ${companionLike ? "open" : ""} class="bg-zinc-800/60 border ${companionLike ? "border-emerald-800/60" : "border-zinc-700"} rounded-lg px-3 py-2">
      <summary class="cursor-pointer text-sm"><span class="font-semibold">${companionLike ? "🐾 " : ""}${escapeHtml(mon.name)}</span>
        <span class="text-xs text-zinc-500">· ${escapeHtml(from)}${companionLike ? "" : " · contoh/referensi"}</span></summary>
      ${renderStatBlock(mon)}
    </details>`;
  }).join("");
}


function renderStatBlock(mon) {
  const sizeMap = { T: "Tiny", S: "Small", M: "Medium", L: "Large", H: "Huge", G: "Gargantuan" };
  const alignMap = { L: "Lawful", N: "Neutral", C: "Chaotic", G: "Good", E: "Evil", U: "Unaligned", A: "Any" };
  // type bisa string ("construct"), {type:"beast"}, atau {type:{choose:[...]}} (mis. Vestige
  // Companion: celestial/fiend/undead dipilih pemain) -- jangan asumsikan selalu string.
  const rawType = typeof mon.type === "string" ? mon.type : (mon.type && mon.type.type);
  const typeTxt = typeof rawType === "string" ? titleCase(rawType)
    : (rawType && Array.isArray(rawType.choose)) ? `${rawType.choose.map(titleCase).join("/")} (pilih salah satu)` : "";
  const align = (mon.alignment || []).map(a => typeof a === "string" ? (alignMap[a] || a) : "").filter(Boolean).join(" ");
  const acTxt = (mon.ac || []).map(a => typeof a === "number" ? a : (a.special || a.ac || "")).join(", ");
  const hpTxt = mon.hp ? (mon.hp.special || `${mon.hp.average} (${mon.hp.formula})`) : "-";
  const speedTxt = mon.speed ? Object.entries(mon.speed).filter(([k]) => k !== "canHover")
    .map(([k, v]) => `${k === "walk" ? "" : titleCase(k) + " "}${typeof v === "object" ? v.number : v} ft.`).join(", ") : "-";
  const abil = ["str", "dex", "con", "int", "wis", "cha"].map(k => `<div class="text-center">
      <p class="text-[10px] uppercase text-zinc-500">${k}</p>
      <p class="text-sm font-semibold">${mon[k] ?? "-"} <span class="text-zinc-500 text-xs">(${formatModifier(abilityModifier(mon[k] ?? 10))})</span></p></div>`).join("");
  const line = (label, val) => val ? `<p class="text-xs"><span class="text-zinc-400 font-semibold">${label}</span> ${escapeHtml(String(val))}</p>` : "";
  const resolved = v => { const n = resolveCompanionValue(String(v)); return n != null ? `${v} → untuk karaktermu sekarang: ${n}` : String(v); };
  const section = (title, arr) => (arr && arr.length)
    ? `<p class="text-xs font-bold text-amber-400 mt-2 border-b border-zinc-700">${title}</p>` +
      arr.map(t => `<div class="text-xs mt-1"><strong>${escapeHtml(t.name || "")}.</strong> ${parseEntries(t.entries).replace(/<\/?p[^>]*>/g, " ")}</div>`).join("")
    : "";
  return `<div class="mt-2">
    <p class="text-xs italic text-zinc-400">${sizeMap[(mon.size || [])[0]] || ""} ${escapeHtml(typeTxt)}${align ? ", " + escapeHtml(align) : ""}</p>
    ${line("Armor Class", resolved(acTxt))}
    ${line("Hit Points", resolved(hpTxt))}
    ${line("Speed", speedTxt)}
    <div class="grid grid-cols-6 gap-1 my-2 bg-zinc-900 rounded p-2">${abil}</div>
    ${line("Senses", [...(mon.senses || []), mon.passive != null ? `Passive Perception ${mon.passive}` : ""].filter(Boolean).join(", "))}
    ${line("Immunities", [...(mon.immune || []), ...(mon.conditionImmune || [])].map(x => typeof x === "string" ? titleCase(x) : "").filter(Boolean).join(", "))}
    ${line("Languages", (mon.languages || []).join(", "))}
    ${line("Proficiency Bonus", mon.pbNote ? `${mon.pbNote} (${formatModifier(getProficiencyBonus(characterState.level))})` : "")}
    ${section("Traits", mon.trait)}
    ${section("Actions", mon.action)}
    ${section("Bonus Actions", mon.bonus)}
    ${section("Reactions", mon.reaction)}
  </div>`;
}


// "12 + your Intelligence modifier" / "5 plus five times your Ranger level" -> angka untuk karakter ini
function resolveCompanionValue(text) {
  const abilityWord = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
  let m = text.match(/^(\d+)\s*(?:\+|plus)\s*your (\w+) modifier/i);
  if (m && abilityWord[m[2].toLowerCase()]) return parseInt(m[1], 10) + abilityModifier(getFinalScore(abilityWord[m[2].toLowerCase()]));
  m = text.match(/^(\d+)\s*(?:\+|plus)\s*(\w+) times your \w+ level/i);
  if (m) {
    const mult = WORD_NUM[m[2].toLowerCase()] || parseInt(m[2], 10);
    if (mult) return parseInt(m[1], 10) + mult * characterState.level;
  }
  return null;
}


// Kotak-kotak kecil di kop char sheet resmi (Proficiency Bonus, Initiative, Speed,
// Size, Passive Perception) + AC & Hit Dice -- semuanya angka yang perlu disalin
// pemain ke sheet fisik/D&D Beyond, jadi harus ready-to-copy di sini.
function renderCoreStats() {
  const el = document.getElementById("core-stats");
  if (!el) return;
  const pb = getProficiencyBonus(characterState.level);
  const ac = getACBreakdown();
  const dex = abilityModifier(getFinalScore("dex"));
  const wis = abilityModifier(getFinalScore("wis"));
  const initB = getInitiativeBonuses(), hpB = getHpBonusSources();
  const senses = getSensesInfo();
  const spd = getSpeedBonusesAll(), spdB = spd.permanent;
  const list = arr => arr.map(b => `${b.label} +${b.amount}`).join(", ");
  // Bonus Speed bersyarat TIDAK masuk angka Speed (kotak char sheet = nilai normal),
  // tapi tetap diberitahukan supaya pemain tahu kapan Speed-nya bisa naik.
  const spdCond = spd.conditional.length
    ? `\n\nBonus sementara (JANGAN ditulis di kotak Speed, cuma aktif saat fiturnya jalan): ${spd.conditional.map(b => `${b.label} +${b.amount} ft`).join(", ")}`
    : "";
  // ⓘ di tiap kartu: arti istilah (ramah pemula) + rincian perhitungan untuk karakter ini
  const card = (label, value, tipText) => `<div class="bg-zinc-800 border border-zinc-700 rounded-lg p-2.5 text-center">
    <p class="text-[9px] uppercase text-zinc-500 leading-tight">${label}${tipIcon(null, tipText)}</p>
    <p class="font-bold text-base text-amber-400">${escapeHtml(String(value))}</p></div>`;
  el.innerHTML =
    card("Armor Class", ac.total, `${GLOSSARY.ac}\n\nRincian: ${ac.text} = ${ac.total}`) +
    card("Initiative", formatModifier(getInitiativeMod()), `${GLOSSARY.initiative}\n\nRincian: DEX ${formatModifier(dex)}${initB.length ? " + " + list(initB) : ""}`) +
    card("Proficiency", formatModifier(pb), GLOSSARY.proficiency) +
    card("Speed", getSpeedText(), `${GLOSSARY.speed}${spdB.length ? `\n\nBonus tetap dari fitur: ${list(spdB)} ft` : ""}${spdCond}`) +
    card("Size", getSizeText(), GLOSSARY.size) +
    card("Passive Perception", getPassivePerception(), `${GLOSSARY.passive}\n\nRincian: 10 + WIS ${formatModifier(wis)}${new Set(getAllTakenSkills()).has("perception") ? ` + Proficiency ${formatModifier(pb)}` : ""}`) +
    // Kartu Senses hanya ditampilkan kalau karaktermu memang punya Darkvision/Blindsight --
    // kalau tidak, kartunya cuma berisi "-" dan makan tempat.
    (senses.range || senses.blindsight
      ? card("Senses", getSensesText(), `${GLOSSARY.senses}${senses.sources.length ? `\n\nRincian: ${senses.sources.join(" · ")}` : ""}`)
      : "") +
    card("Hit Dice", getHitDiceText(), GLOSSARY.hitdice) +
    card("Max HP", getHpGrandTotal(), `${GLOSSARY.hp}${hpB.length ? `\n\nBonus HP: ${list(hpB)}` : ""}`);
}


// Tabel "Weapons & Damage Cantrips" -- nama & kolomnya sengaja disamakan dengan box
// di char sheet resmi 2024 (screenshot user), jadi tinggal pindah tangan ke sheet.
function renderAttackTable() {
  const body = document.getElementById("attack-table-body");
  if (!body) return;
  const rows = getAttackRows();
  body.innerHTML = rows.length ? rows.map(r => `
    <tr class="border-b border-zinc-800">
      <td class="py-2 pr-2 font-semibold">${escapeHtml(r.name)}</td>
      <td class="py-2 pr-2 text-amber-400 font-bold">${escapeHtml(r.atkText)}</td>
      <td class="py-2 pr-2">${escapeHtml(r.dmgText)}</td>
      <td class="py-2 text-zinc-500 text-xs">${escapeHtml(r.note)}</td>
    </tr>`).join("")
    : `<tr><td colspan="4" class="py-4 text-center text-zinc-500 italic text-xs">Belum ada senjata dicentang (P5) atau cantrip serangan dipilih (P6).</td></tr>`;
}


function renderSummaryCards() {
  const container = document.getElementById("summary-cards");
  const st = characterState;
  const pb = getProficiencyBonus(st.level);

  const card = (label, value) => `
    <div class="bg-zinc-900 border border-zinc-700 rounded-lg p-4">
      <p class="text-xs uppercase text-zinc-500 mb-1">${label}</p>
      <p class="font-bold text-lg">${escapeHtml(String(value || "-"))}</p>
    </div>`;

  const languages = ["Common", ...st.identity.languages.filter(Boolean)].join(", ");

  container.innerHTML =
    card("Nama Karakter", st.identity.name || "(Belum diisi)") +
    card("Class / Level", `${st.class || "-"}${st.subclass ? " (" + st.subclass + ")" : ""} ${st.class ? "· Lv " + st.level : ""}`) +
    card("Species", st.race || "(Belum dipilih)") +
    card("Background", st.background || "(Belum dipilih)") +
    card("Language", languages) +
    card("Alignment", (ALIGNMENTS.find(a => a.code === st.identity.alignment) || {}).label || "-") +
    card("Proficiency Bonus", formatModifier(pb)) +
    card("Max HP", getHpGrandTotal()) +
    card("Currency", (() => {
      const c = st.currency || {};
      const parts = ["pp", "gp", "ep", "sp", "cp"].filter(k => c[k]).map(k => `${c[k]} ${k.toUpperCase()}`);
      if (!parts.length) return "0 GP";
      // "42 GP (≈ 42 GP)" itu redundan -- nilai setara GP hanya ditampilkan kalau ada koin lain.
      if (parts.length === 1 && c.gp) return parts[0];
      return `${parts.join(" · ")} (≈ ${(getCurrencyTotalCp() / 100).toLocaleString("id-ID", { maximumFractionDigits: 2 })} GP)`;
    })()) +
    card("Skills", getAllTakenSkills().length
      ? [...new Set(getAllTakenSkills())].map(k => (SKILLS.find(s => s.key === k) || { label: titleCase(k) }).label).join(", ")
      : "-") +
    card("Pilihan per Level", (() => {
      const entries = Object.entries(st.choices.levelChoices).filter(([, v]) => v);
      if (!entries.length) return "-";
      return entries
        .sort((a, b) => parseInt(a[0], 10) - parseInt(b[0], 10))
        .map(([key, val]) => `Lv${key.split("::")[0]}: ${val}`)
        .join(" · ");
    })());

  document.getElementById("summary-ac").textContent = computeAC();
  document.getElementById("summary-pb").textContent = formatModifier(pb);

  const body = document.getElementById("summary-ability-body");
  const saveProf = getSaveProficiencies();
  body.innerHTML = ABILITIES.map(a => {
    const base = st.abilityScores[a.key];
    const bonus = getTotalAbilityBonus(a.key);
    const final = base + bonus;
    const mod = abilityModifier(final);
    const isProf = saveProf.has(a.key);
    return `<tr class="border-b border-zinc-800" title="${escapeHtml(ABILITY_INFO[a.key] || "")}">
      <td class="py-2 pr-4 font-semibold">${a.label}</td>
      <td class="py-2 pr-4 text-center text-zinc-400">${base}</td>
      <td class="py-2 pr-4 text-center text-emerald-400">${formatModifier(bonus)}</td>
      <td class="py-2 pr-4 text-center text-amber-400 font-bold">${final}</td>
      <td class="py-2 text-center">${formatModifier(mod)}</td>
      <td class="py-2 text-center ${isProf ? "text-emerald-400 font-bold" : "text-zinc-400"}">${isProf ? "✔ " : ""}${formatModifier(mod + (isProf ? pb : 0))}</td>
    </tr>`;
  }).join("");
}


// ------------------------------------------------------------------------
// BAGIAN YANG BISA DILIPAT di Summary.
// refreshAll() membangun ulang HTML-nya dari nol tiap ada perubahan, jadi status
// buka/tutup harus disimpan di luar DOM -- kalau tidak, tiap ganti satu pilihan
// semua bagian yang sudah dibuka pemain akan menutup sendiri.
// DISIMPAN DI LUAR characterState: ini status tampilan, bukan data karakter, jadi
// tidak boleh ikut ke file export/import.
const summaryOpenSections = new Set(["auto", "feats"]); // default terbuka

function isSectionOpen(id, defaultOpen) {
  return summaryOpenSections.has(id) ? true : (defaultOpen && !summaryOpenSections.has(`!${id}`));
}

// <details> yang status bukanya diingat. `summaryHtml` = baris ringkas yang TETAP
// terlihat walau dilipat (inti dari "compact tapi detail").
function foldable(id, summaryHtml, bodyHtml, defaultOpen = false) {
  const open = isSectionOpen(id, defaultOpen);
  return `<details data-fold="${escapeHtml(id)}" ${open ? "open" : ""} class="group border border-zinc-700 rounded-lg bg-zinc-800/40 mb-2">
    <summary class="cursor-pointer select-none px-3 py-2 text-sm hover:bg-zinc-800/70 rounded-lg">${summaryHtml}</summary>
    <div class="px-3 pb-3 pt-1 border-t border-zinc-700/60">${bodyHtml}</div>
  </details>`;
}
// Satu listener global: catat tiap buka/tutup supaya bertahan melewati render ulang.
document.addEventListener("toggle", e => {
  const el = e.target;
  if (!el || el.tagName !== "DETAILS" || !el.hasAttribute("data-fold")) return;
  const id = el.getAttribute("data-fold");
  if (el.open) { summaryOpenSections.add(id); summaryOpenSections.delete(`!${id}`); }
  else { summaryOpenSections.delete(id); summaryOpenSections.add(`!${id}`); }
}, true);


// Tombol "Buka semua" / "Tutup semua" -- langsung ke DOM + catat statusnya supaya
// tetap begitu setelah render berikutnya.
function setAllFolds(open) {
  document.querySelectorAll("#traits-notebook details[data-fold], #feats-summary details[data-fold]").forEach(d => {
    d.open = open;
    const id = d.getAttribute("data-fold");
    if (open) { summaryOpenSections.add(id); summaryOpenSections.delete(`!${id}`); }
    else { summaryOpenSections.delete(id); summaryOpenSections.add(`!${id}`); }
  });
}


function renderFeatsSummary() {
  const el = document.getElementById("feats-summary");
  const countEl = document.getElementById("feats-summary-count");
  if (!el) return;
  const feats = getActiveFeatEntries();
  if (countEl) countEl.textContent = feats.length ? `(${feats.length})` : "";
  if (!feats.length) {
    el.innerHTML = `<p class="text-xs text-zinc-500 italic">Belum ada feat. Background memberi 1 Origin feat (P1), dan Ability Score Improvement memberi feat tambahan di Lv 4/8/12/16/19 (P4).</p>`;
    return;
  }
  el.innerHTML = feats.map(f => {
    const cat = FEAT_CATEGORY_LABELS[f.meta.category] || f.meta.category || "";
    const line = compactBenefitLine(f.meta.entries);
    const summary = `<span class="font-semibold text-zinc-100">${escapeHtml(f.name)}</span>
      ${cat ? `<span class="text-[10px] uppercase tracking-wide text-amber-400/80 ml-1">${escapeHtml(cat)}</span>` : ""}
      <span class="text-[10px] text-zinc-600 ml-1">dari ${escapeHtml(f.from.join(", "))}</span>
      <span class="block text-xs text-zinc-400 mt-0.5">${escapeHtml(line)}</span>`;
    return foldable(`feat:${f.name}`, summary, parseEntries(f.meta.entries), false);
  }).join("");
}


function renderTraitsNotebook() {
  const container = document.getElementById("traits-notebook");
  let html = "";

  // Judul bagian: ikon + nama + hitungan + daftar isi singkat, semuanya tetap terlihat
  // walau bagian itu sedang dilipat.
  const secTitle = (icon, title, count, preview) => `
    <span class="font-bold text-amber-400">${icon} ${escapeHtml(title)}</span>
    ${count ? `<span class="text-xs text-zinc-500 ml-1">(${escapeHtml(String(count))})</span>` : ""}
    ${preview ? `<span class="block text-xs text-zinc-500 mt-0.5">${escapeHtml(shortenText(preview, 150))}</span>` : ""}`;
  // Satu fitur/trait: nama + satu baris efek inti terlihat, teks penuh saat dibuka.
  const featureFold = (id, heading, entries, extraHtml = "") => foldable(id,
    `<span class="font-semibold text-sm text-zinc-100">${heading}</span>
     <span class="block text-xs text-zinc-400 mt-0.5">${escapeHtml(compactBenefitLine(entries, 130))}</span>`,
    `${parseEntries(entries)}${extraHtml}`, false);

  // --- Bagian PALING ATAS: semua yang didapat otomatis tanpa memilih ---
  const autoGrants = collectAutoGrants();
  if (autoGrants.length) {
    const body = autoGrants.map(grp => `<p class="text-xs font-semibold text-zinc-300 mt-2">${escapeHtml(grp.sumber)}</p>
      <ul class="list-disc list-inside text-xs text-zinc-400 space-y-0.5">
        ${grp.items.map(([k, v]) => `<li><span class="text-zinc-300">${escapeHtml(k)}:</span> ${escapeHtml(String(v))}</li>`).join("")}
      </ul>`).join("");
    html += foldable("auto",
      `<span class="font-bold text-emerald-400">✅ Didapat Otomatis</span>
       <span class="text-xs text-zinc-500 ml-1">(${autoGrants.length} sumber)</span>
       <span class="block text-xs text-zinc-500 mt-0.5">Melekat begitu Class/Species/Background dipilih — tidak ada slot yang perlu diisi.</span>`,
      body, true);
  }

  const race = raceDataMap[characterState.race];
  if (race) {
    const resolved = getResolvedRace();
    const variantSuffix = characterState.choices.speciesVariant ? ` — ${characterState.choices.speciesVariant}` : "";
    const traitNames = ((resolved && resolved.entries) || []).map(e => e && e.name).filter(Boolean);
    html += foldable("species",
      secTitle("🧬", `Trait Species: ${characterState.race}${variantSuffix}`, traitNames.length, traitNames.join(", ")),
      `${race.variants.length && !characterState.choices.speciesVariant ? `<p class="text-xs text-amber-400 mb-2">⚠ Pilih ${escapeHtml(race.variantLabel)} dulu di P1 supaya trait di bawah ini lengkap.</p>` : ""}
       ${resolved && resolved.entries ? parseEntries(resolved.entries) : ""}`);
  }

  const bg = backgroundDataMap[characterState.background];
  if (bg && bg.entries && bg.entries.length) {
    html += foldable("background",
      secTitle("📜", `Background: ${characterState.background}`, "", getBackgroundStory(characterState.background)),
      parseEntries(bg.entries));
  }

  const cls = classDataMap[characterState.class];
  if (cls && cls.features && cls.features.length) {
    const visible = cls.features.filter(f => f.level <= characterState.level);
    if (visible.length) {
      const body = visible.map(f => featureFold(`clsfeat:${f.level}:${f.name}`,
        `Lv.${f.level} — ${escapeHtml(f.name)}`, f.entries, renderChosenOptionsHtml(f))).join("");
      html += foldable("classfeatures",
        secTitle("⚔", `Class Features (Level 1-${characterState.level})`, visible.length, visible.map(f => f.name).join(", ")),
        body);
    }
  }

  // --- Fitur Subclass (difilter level, seperti Class Features) ---
  const subclassMeta = cls && cls.subclassData ? cls.subclassData[characterState.subclass] : null;
  if (subclassMeta && (subclassMeta.features || []).length) {
    const visibleSub = subclassMeta.features.filter(f => f.level <= characterState.level);
    if (visibleSub.length) {
      const body = visibleSub.map(f => featureFold(`subfeat:${f.level}:${f.name}`,
        `Lv.${f.level} — ${escapeHtml(f.name)}`, f.entries, renderChosenOptionsHtml(f))).join("");
      html += foldable("subclassfeatures",
        secTitle("🛠", `Fitur Subclass: ${characterState.subclass} (Level 1-${characterState.level})`, visibleSub.length, visibleSub.map(f => f.name).join(", ")),
        body);
    }
  }

  // --- Feat yang aktif: teks lengkap. Versi RINGKASnya ada di kartu "🏅 Feats" di
  //     atas Summary (renderFeatsSummary) -- di sini detail penuhnya, biar dua-duanya
  //     saling melengkapi: yang di atas buat dilihat cepat, yang ini buat dibaca.
  const activeFeats = getActiveFeatEntries();
  if (activeFeats.length) {
    const body = activeFeats.map(f => {
      const cat = FEAT_CATEGORY_LABELS[f.meta.category] || f.meta.category || "";
      return featureFold(`nbfeat:${f.name}`,
        `${escapeHtml(f.name)}${cat ? ` <span class="text-xs text-zinc-500 font-normal">(${escapeHtml(cat)})</span>` : ""}`,
        f.meta.entries);
    }).join("");
    html += foldable("feats",
      secTitle("🏅", "Feats", activeFeats.length, activeFeats.map(f => f.name).join(", ")),
      body, true);
  }

  // --- Spell bawaan (subclass + fitur): otomatis selalu siap ---
  const grantedForNotebook = getGrantedSpells();
  if (grantedForNotebook.length) {
    const body = grantedForNotebook.map(g => {
      const spell = spellsByName[g.name.toLowerCase()];
      return foldable(`grantspell:${g.name}`,
        `<span class="font-semibold text-sm text-zinc-100">${escapeHtml(g.name)}</span>
         <span class="text-xs text-emerald-400 ml-1">${spellLevelLabel(g.level)} · dari ${escapeHtml(g.from || "")} · sejak Lv ${g.gainedAt}</span>
         ${spell ? `<span class="block text-xs text-zinc-400 mt-0.5">${escapeHtml(spellShortDesc(g.name, 130))}</span>` : ""}`,
        spell ? `<p class="text-[11px] text-zinc-500 mb-1">${escapeHtml(formatSpellMeta(spell))}</p>${parseEntries(spell.entries)}` : "");
    }).join("");
    html += foldable("grantedspells",
      secTitle("✅", "Spell Selalu Siap (otomatis)", grantedForNotebook.length, grantedForNotebook.map(g => g.name).join(", ")),
      body);
  }

  // --- Penjelasan spell yang dipilih (cara kerjanya) ---
  const spellGroups = Object.entries(characterState.spells)
    .map(([lvl, list]) => [lvl, (list || []).filter(Boolean)])
    .filter(([, list]) => list.length > 0)
    .sort((a, b) => parseInt(a[0], 10) - parseInt(b[0], 10));

  if (spellGroups.length) {
    const allNames = spellGroups.flatMap(([, list]) => list);
    const body = spellGroups.map(([lvl, list]) => `
      <p class="text-xs uppercase text-zinc-500 mt-3 mb-1">${lvl === "0" ? "Cantrips" : "Level " + lvl}</p>
      ${list.map(name => {
        const spell = spellsByName[name.toLowerCase()];
        if (!spell) return `<p class="text-sm text-zinc-500 italic mb-2">${escapeHtml(name)} — detail tidak tersedia.</p>`;
        return foldable(`spellnb:${spell.name}`,
          `<span class="font-semibold text-sm text-zinc-100">${escapeHtml(spell.name)}</span>
           <span class="block text-[11px] text-zinc-500 mt-0.5">${escapeHtml(formatSpellMeta(spell))}</span>
           <span class="block text-xs text-zinc-400 mt-0.5">${escapeHtml(spellShortDesc(spell.name, 130))}</span>`,
          `${parseEntries(spell.entries)}
           ${spell.entriesHigherLevel ? `<p class="text-xs font-semibold text-amber-300 mt-1">Di level lebih tinggi</p>${parseEntries(spell.entriesHigherLevel)}` : ""}`);
      }).join("")}`).join("");
    html += foldable("spellhowto",
      secTitle("✨", "Cara Kerja Spell", allNames.length, allNames.join(", ")),
      body);
  }

  container.innerHTML = html || '<p class="text-sm text-zinc-500 italic">Pilih Species, Background, dan Class dulu di P1 untuk melihat penjelasan trait di sini.</p>';
}


function renderNextLevelPreview() {
  const el = document.getElementById("next-level-preview");
  const cls = classDataMap[characterState.class];

  if (!cls) { el.textContent = "Pilih Class terlebih dahulu untuk melihat pratinjau level berikutnya."; return; }
  if (characterState.level >= 20) { el.textContent = "Karaktermu sudah di Level maksimum (20)."; return; }

  const nextLevel = characterState.level + 1;
  const nextFeatures = (cls.features || []).filter(f => f.level === nextLevel);

  if (nextFeatures.length === 0) {
    el.textContent = `Di Level ${nextLevel}, tidak ada Class Feature baru dari data yang tercatat (kemungkinan Ability Score Improvement / pilihan subclass tambahan).`;
    return;
  }
  el.innerHTML = `Di <strong>Level ${nextLevel}</strong>, karaktermu akan mendapatkan: <strong class="text-amber-400">${nextFeatures.map(f => escapeHtml(f.name)).join(", ")}</strong>.`;
}
