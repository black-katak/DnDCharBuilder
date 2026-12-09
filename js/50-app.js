// --------------------------------------------------------------------------
// 50-app.js -- COMPOSITION ROOT
// Menyatukan repository + rules-engine + views: init(), navigasi step, tooltip global,
// refreshAll(). Satu-satunya file yang "tahu" urutan wiring semuanya (DIP: di sinilah
// bagian konkret dirangkai, bukan di dalam layer lain).
// --------------------------------------------------------------------------


let currentStep = 1;

const TOTAL_STEPS = 7;


/* ==========================================================================
   INIT
   ========================================================================== */
function init() {
  populateSelect("input-class", Object.keys(FALLBACK_CLASSES));
  populateSelect("raceSelect", FALLBACK_RACES);
  populateSelect("input-background", FALLBACK_BACKGROUNDS);
  populateSelect("input-language-1", LANGUAGES);
  populateSelect("input-language-2", LANGUAGES);
  ALIGNMENTS.forEach(a => {
    const opt = document.createElement("option");
    opt.value = a.code; opt.textContent = `${a.label} (${a.code})`;
    document.getElementById("input-alignment").appendChild(opt);
  });

  buildAbilityTable();
  injectStepTips();   // "💡 Panduan pemula" di tiap halaman
  decorateGlossary(); // ikon ⓘ penjelasan istilah di label-label statis
  initTooltips();
  renderStep();
  refreshAll();

  watchDataStatus();
  // async: menimpa dropdown fallback begitu data 5e.tools siap. IMPORT menunggu promise
  // ini, karena loader memanggil onClassChange() dkk. yang me-reset pilihan.
  dataReadyPromise = load5eData();
}


function populateSelect(id, options) {
  const select = document.getElementById(id);
  options.forEach(opt => {
    const el = document.createElement("option");
    el.value = opt; el.textContent = opt;
    select.appendChild(el);
  });
}


/* ==========================================================================
   REFRESH TERPUSAT, dipanggil setiap ada perubahan state apa pun
   ========================================================================== */
function refreshAll() {
  renderGeneration++; // buang memo per-render (getAllTakenSkills dkk.)
  updateAbilityTable();
  renderHpTable();
  // P1 · Basics (Species)
  renderSpeciesVariantSelect();
  renderSpeciesSizeSelect();
  renderSpeciesFeatSelect();
  // P3 · Skills
  renderClassSkillsUI();
  renderSpeciesSkillsUI();
  renderBackgroundSkillsUI();
  renderSkillsTable();
  // P4 · Level & Choices
  renderLevelProgression();
  renderFeatOptionsUI();
  // P5 · Equipment
  renderEquipmentHints();
  // P6 · Spells
  renderSpellsPage();
  renderSpellList();
  // Currency & Inventory (P5)
  renderCurrency(true);
  renderInventory();
  // Summary
  renderSummaryCards();
  renderCoreStats();
  renderAttackTable();
  renderCompanions();
  renderFeatsSummary();
  renderTraitsNotebook();
  renderNextLevelPreview();
  updateStepBadges();
  syncSelectTooltips();
  // Tombol level
  const btnUp = document.getElementById("btn-level-up");
  const btnDown = document.getElementById("btn-level-down");
  if (btnUp) btnUp.disabled = characterState.level >= 20 || !characterState.class;
  if (btnDown) btnDown.disabled = characterState.level <= 1;
}


// Ikon ⓘ kecil dengan penjelasan (dari GLOSSARY atau teks khusus).
function tipIcon(key, customText) {
  const text = customText || GLOSSARY[key] || "";
  return text ? `<span class="tip-i" tabindex="0" role="button" aria-label="Penjelasan" data-tip="${escapeHtml(text)}">ⓘ</span>` : "";
}


// Satu tooltip bersama untuk semua elemen [data-tip]: hover (mouse), fokus (keyboard), tap (layar sentuh).
function initTooltips() {
  const tip = document.getElementById("tip");
  if (!tip) return;
  let current = null;
  const show = el => {
    const text = el.getAttribute("data-tip");
    if (!text) return;
    current = el;
    tip.textContent = text;
    tip.hidden = false;
    const r = el.getBoundingClientRect(), t = tip.getBoundingClientRect();
    const left = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), window.innerWidth - t.width - 8);
    let top = r.bottom + 8;
    if (top + t.height > window.innerHeight - 8) top = r.top - t.height - 8;
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(8, top)}px`;
  };
  const hide = () => { current = null; tip.hidden = true; };
  document.addEventListener("mouseover", e => {
    const el = e.target.closest("[data-tip]");
    if (el) { if (el !== current) show(el); }
    else if (current && document.activeElement !== current) hide();
  });
  document.addEventListener("focusin", e => { const el = e.target.closest("[data-tip]"); if (el) show(el); });
  document.addEventListener("focusout", hide);
  document.addEventListener("click", e => {
    const el = e.target.closest(".tip-i");
    if (el) { e.preventDefault(); show(el); }
    else if (current && !e.target.closest("[data-tip]")) hide();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && current) { hide(); current.blur(); }
  });
  window.addEventListener("scroll", hide, true);
}


// Tempel ikon ⓘ ke label/judul statis (sekali di init). Dicari lewat selector/teks supaya
// markup HTML-nya tidak perlu diubah satu per satu.
function decorateGlossary() {
  const add = (el, key) => { if (el && !el.querySelector(":scope > .tip-i")) el.insertAdjacentHTML("beforeend", tipIcon(key)); };
  [["label[for='input-class']", "class"], ["label[for='input-level']", "level"], ["label[for='raceSelect']", "species"],
   ["label[for='input-species-size']", "size"], ["label[for='input-background']", "background"], ["label[for='input-alignment']", "alignment"],
   ["label[for='select-species-feat']", "feat"], ["label[for='select-feat']", "originFeat"], ["label[for='select-armor']", "armor"],
   ["#shield-text", "shield"]].forEach(([sel, key]) => add(document.querySelector(sel), key));

  const byText = (selector, text, key) => add([...document.querySelectorAll(selector)].find(el => el.textContent.includes(text)), key);
  byText("#panel-1 label", "Language", "language");
  byText("#panel-2 span", "Poin Tersisa", "pointbuy");
  const abilityTable = document.getElementById("ability-table-body");
  if (abilityTable) abilityTable.closest("table").querySelectorAll("th").forEach(th => {
    if (th.textContent.includes("Skor")) add(th, "pointbuy");
    if (th.textContent.includes("Bonus")) add(th, "abilityBonus");
    if (th.textContent.includes("Total")) add(th, "modifier");
  });
  byText("#panel-2 p.font-bold", "Hit Points", "hp");
  byText("#panel-3 p.font-bold", "Skill Check Bonus", "skill");
  byText("#panel-4 p.font-bold", "Progresi Level", "levelup");
  byText("#panel-5 p.font-semibold", "Weapons", "weapons");
  byText("#panel-5 p.font-semibold", "Currency", "currency");
  byText("#panel-5 p.font-semibold", "Inventory", "inventory");
  byText("#panel-7 p.font-bold", "Spellcasting", "spellmod");
  byText("#panel-7 p.font-bold", "Weapons", "weapons");
  byText("#panel-7 p.font-bold", "Ability Scores", "modifier");
  byText("#panel-7 p.font-bold", "Skills", "skill");
  byText("#panel-7 p.font-bold", "Feats", "feat");
  byText("#panel-7 p.font-bold", "Currency", "currency");
  byText("#panel-7 p.font-bold", "Inventory", "inventory");
  byText("#panel-7 p.font-bold", "Companion", "companion");
  byText("#panel-7 th", "Saving Throw", "save");
  const up = document.getElementById("btn-level-up");
  if (up) up.setAttribute("data-tip", GLOSSARY.levelup);
}


// Kotak "💡 Panduan pemula" di bawah judul tiap halaman (terbuka otomatis di P1).
function injectStepTips() {
  Object.entries(STEP_TIPS).forEach(([step, tips]) => {
    const panel = document.getElementById(`panel-${step}`);
    if (!panel || panel.querySelector(".beginner-tips")) return;
    const anchor = panel.querySelector("h2 + p") || panel.querySelector("h2");
    anchor.insertAdjacentHTML("afterend", `<details class="beginner-tips mb-5 bg-amber-950/20 border border-amber-800/40 rounded-lg px-3 py-2"${step === "1" ? " open" : ""}>
      <summary class="chev cursor-pointer text-sm font-semibold text-amber-300">💡 Panduan pemula</summary>
      <ul class="list-disc list-inside text-xs text-zinc-300 mt-2 space-y-1">${tips.map(t => `<li>${escapeHtml(t)}</li>`).join("")}</ul>
    </details>`);
  });
}


// ------------------------------------------------------------------------
// PENJELASAN PILIHAN AKTIF, tampil sebagai TEKS BIASA di bawah dropdown.
// Alasannya penting: atribut `title` pada <option> TIDAK PERNAH ditampilkan browser
// HP/tablet (dan tidak konsisten di desktop -- Chrome menampilkan, Safari tidak).
// Tanpa ini, seluruh penjelasan pilihan (Eldritch Invocation, Metamagic, Maneuver,
// feat, subclass, skill, spell) tidak terbaca sama sekali di layar sentuh.
// Dipanggil saat MEMBANGUN HTML, bukan lewat event: tiap perubahan pilihan sudah
// memicu refreshAll() yang merender ulang, jadi teksnya otomatis ikut berubah.
// ------------------------------------------------------------------------
function choiceHintHtml(text, { max = 260, cls = "" } = {}) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  return `<p class="text-[11px] text-zinc-400 leading-snug mt-1 ${cls}" title="${escapeHtml(t)}">${escapeHtml(shortenText(t, max))}</p>`;
}

// Placeholder saat belum ada yang dipilih -- supaya pemain tahu penjelasan akan muncul.
function choiceHintEmpty(what) {
  return `<p class="text-[11px] text-zinc-400 italic leading-snug mt-1">Pilih ${escapeHtml(what)}, penjelasannya muncul di sini.</p>`;
}


// Isi title <option> (hover saat memilih) dan title <select> (hover pada pilihan yang sedang aktif).
function syncSelectTooltips() {
  const describers = {
    "input-class": describeClass,
    "raceSelect": describeSpecies,
    "input-species-variant": v => describeVariant(characterState.race, v),
    "input-species-size": v => v === "S" ? "Small: tubuh kecil (±0,6–1,2 m)." : v === "M" ? "Medium: tubuh seukuran manusia (±1,2–2,4 m)." : "",
    "input-background": describeBackground,
    "input-alignment": v => ALIGNMENT_INFO[v] ? `${(ALIGNMENTS.find(a => a.code === v) || {}).label}: ${ALIGNMENT_INFO[v]}` : "",
    "input-language-1": v => LANGUAGE_INFO[v] || "",
    "input-language-2": v => LANGUAGE_INFO[v] || "",
    "select-armor": describeArmor
  };
  Object.entries(describers).forEach(([id, fn]) => {
    const sel = document.getElementById(id);
    if (!sel) return;
    [...sel.options].forEach(o => { if (o.value && !o.title) o.title = fn(o.value) || ""; });
    sel.title = sel.value ? (fn(sel.value) || "") : "Arahkan kursor ke pilihan untuk melihat penjelasannya";
    fillSelectHint(id, sel.value ? fn(sel.value) : "");
  });
  ["select-feat", "select-species-feat"].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    sel.title = sel.value ? formatFeatTooltip(sel.value) : "";
    fillSelectHint(id, sel.value ? compactBenefitLine(((featDataMap[sel.value] || {}).entries) || null, 200) : "");
  });
}


// Tulis penjelasan pilihan aktif ke elemen "<id>-hint" (kalau ada di HTML).
// Ini yang membuat penjelasan dropdown statis di P1 tetap terbaca di layar sentuh.
function fillSelectHint(selectId, text) {
  const el = document.getElementById(`${selectId}-hint`);
  if (!el) return;
  const t = String(text || "").replace(/\s+/g, " ").trim();
  el.textContent = t ? shortenText(t, 220) : "";
  if (t) el.title = t; else el.removeAttribute("title");
}


function updateStepBadges() {
  const status = getStepStatus();
  document.querySelectorAll(".tab-btn").forEach(btn => {
    const step = parseInt(btn.dataset.step, 10);
    const badge = btn.querySelector(".tab-badge");
    const n = status[step];
    const tracked = typeof n === "number";
    btn.classList.toggle("done", tracked && n === 0);
    if (badge) {
      badge.hidden = !tracked || n === 0;
      badge.textContent = n > 99 ? "99+" : String(n || "");
    }
    btn.title = !tracked ? "" : n === 0 ? "Lengkap"
      : step === 2 ? `${n} poin point buy belum dipakai` : `${n} pilihan belum diisi`;
  });
}


// Ringkasan status pemuatan data di footer; otomatis terbuka kalau ada sumber yang gagal.
function watchDataStatus() {
  const box = document.getElementById("data-status");
  const summary = document.getElementById("data-status-summary");
  const ids = ["class-load-status", "race-load-status", "bg-load-status", "feat-load-status", "equip-load-status", "spell-load-status"];
  if (!box || !summary) return;
  const update = () => {
    const texts = ids.map(id => (document.getElementById(id) || {}).textContent || "");
    const failed = texts.filter(t => t.startsWith("⚠")).length;
    const done = texts.filter(t => t.startsWith("✓")).length;
    summary.textContent = failed ? `⚠ ${failed} sumber data gagal dimuat, klik untuk detail`
      : done === ids.length ? `📡 Data 5e.tools siap (${done}/${ids.length})`
      : `⏳ Memuat data 5e.tools… (${done}/${ids.length})`;
    summary.classList.toggle("text-amber-400", failed > 0);
    if (failed) box.open = true;
  };
  const observer = new MutationObserver(update);
  ids.forEach(id => { const el = document.getElementById(id); if (el) observer.observe(el, { childList: true, characterData: true, subtree: true }); });
  update();
}


function goToStep(step) { currentStep = step; renderStep(); }


function nextStep() {
  if (!validateStep(currentStep)) return;
  if (currentStep < TOTAL_STEPS) { currentStep++; renderStep(); }
}


function prevStep() {
  if (currentStep > 1) { currentStep--; renderStep(); }
}


function validateStep(step) {
  if (step === 1 && !characterState.identity.name.trim()) {
    showToast("Isi Nama Karakter terlebih dahulu sebelum melanjutkan.", "input-name");
    return false;
  }
  if (step === 1 && (!characterState.race || !characterState.class)) {
    showToast("Pilih Species dan Class terlebih dahulu sebelum melanjutkan.", !characterState.class ? "input-class" : "raceSelect");
    return false;
  }
  return true;
}


// Pesan singkat non-blocking (pengganti alert) + fokus ke field yang perlu diisi.
let toastTimer = null;

function showToast(message, focusId) {
  const el = document.getElementById("toast");
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3500);
  const field = focusId && document.getElementById(focusId);
  if (field) field.focus();
}


function renderStep() {
  document.querySelectorAll(".step-panel").forEach(panel => panel.classList.remove("active"));
  document.getElementById(`panel-${currentStep}`).classList.add("active");

  document.querySelectorAll(".tab-btn").forEach(btn => {
    const step = parseInt(btn.dataset.step, 10);
    btn.classList.toggle("active", step === currentStep);
    if (step === currentStep) btn.setAttribute("aria-current", "step"); else btn.removeAttribute("aria-current");
  });
  // Tab aktif digeser ke tengah strip (di layar sempit strip tab bisa di-scroll horizontal)
  const strip = document.getElementById("step-tabs");
  const activeBtn = document.querySelector(`.tab-btn[data-step="${currentStep}"]`);
  if (strip && activeBtn) {
    const offset = activeBtn.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    strip.scrollLeft += offset - (strip.clientWidth - activeBtn.offsetWidth) / 2;
  }

  document.getElementById("btn-prev").disabled = currentStep === 1;
  document.getElementById("btn-next").disabled = currentStep === TOTAL_STEPS;

  document.getElementById("step-indicator").textContent = `Step ${currentStep} dari ${TOTAL_STEPS}`;
  refreshAll();

  // Pindah langkah saat sedang scroll jauh ke bawah -> kembali ke awal panel yang baru
  const main = document.querySelector("main");
  const nav = document.getElementById("step-nav");
  if (main) {
    const top = main.getBoundingClientRect().top + window.scrollY - ((nav ? nav.offsetHeight : 0) + 8);
    if (window.scrollY > top) window.scrollTo({ top });
  }
}

