// --------------------------------------------------------------------------
// 43-view-equipment.js -- VIEW P5 (Armor/Weapon/Currency/Inventory)
// --------------------------------------------------------------------------


// Dipanggil ulang tiap refreshAll() (bukan cuma sekali saat load) karena pengelompokan
// "Direkomendasikan/Lainnya" tergantung Class yang sedang dipilih. Aturan resmi TIDAK
// melarang armor tanpa proficiency (cuma Disadvantage + tak bisa merapal spell), jadi
// semua armor tetap tersedia -- yang tidak mahir cuma dipisah & ditandai peringatan.
function populateArmorSelect() {
  const select = document.getElementById("select-armor");
  const cls = classDataMap[characterState.class];
  const current = characterState.choices.armor;
  select.innerHTML = '<option value="">-- Tanpa Armor --</option>';
  const groups = cls
    ? [["✓ Direkomendasikan (mahir)", armorList.filter(a => isArmorProficient(a, cls))],
       ["⚠ Lainnya (tidak mahir -- Disadvantage & tak bisa merapal spell)", armorList.filter(a => !isArmorProficient(a, cls))]]
    : [["Semua Armor (pilih Class dulu di P1 utk rekomendasi)", armorList]];
  groups.forEach(([label, list]) => {
    if (!list.length) return;
    const og = document.createElement("optgroup");
    og.label = label;
    list.forEach(a => {
      const opt = document.createElement("option");
      opt.value = a.name;
      opt.textContent = `${a.name} (${a.label}, AC ${a.ac})`;
      opt.title = describeArmor(a.name);
      og.appendChild(opt);
    });
    select.appendChild(og);
  });
  select.value = armorList.some(a => a.name === current) ? current : "";
}


// Sama seperti Armor: aturan resmi TIDAK melarang senjata tanpa proficiency (cuma
// Attack Bonus-nya tak dapat Proficiency Bonus), jadi SEMUA senjata tetap tersedia --
// dikelompokkan "Direkomendasikan" (mahir) dulu, baru "Lainnya" supaya pemula tidak
// asal centang, tapi tetap bebas pilih kalau memang mau.
function renderWeaponsUI() {
  const container = document.getElementById("weapons-group");
  if (weaponList.length === 0) {
    container.innerHTML = '<p class="text-xs text-zinc-500 italic">Data weapon tidak tersedia.</p>';
    updateWeaponsCount();
    return;
  }
  const cls = classDataMap[characterState.class];
  container.innerHTML = "";
  const order = { simple: 0, martial: 1 };
  const renderGroup = (groupTitle, groupClass, list, proficient) => {
    if (!list.length) return;
    const wrap = document.createElement("div");
    wrap.innerHTML = `<p class="text-[11px] uppercase tracking-wide ${groupClass} font-semibold mb-1.5 px-1">${escapeHtml(groupTitle)}</p>`;
    const categories = [...new Set(list.map(w => w.category || "other"))].sort((a, b) => (order[a] ?? 9) - (order[b] ?? 9));
    categories.forEach(cat => {
      const section = document.createElement("div");
      section.className = "mb-2";
      section.innerHTML = `<p class="text-[10px] text-zinc-500 mb-1 px-1">${escapeHtml(titleCase(String(cat)))}</p>
        <div class="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-1.5"></div>`;
      const grid = section.querySelector("div");
      list.filter(w => (w.category || "other") === cat).forEach(w => {
        const label = document.createElement("label");
        label.className = `flex items-center gap-2 text-xs bg-zinc-800 border rounded px-2 py-1.5 cursor-pointer hover:border-zinc-500 has-[:checked]:bg-amber-950/30 ${proficient ? "border-zinc-700 has-[:checked]:border-amber-500" : "border-zinc-800 has-[:checked]:border-amber-600/70"}`;
        const abilityNote = w.ranged ? "Ranged (pakai DEX)" : w.finesse ? "Finesse (STR atau DEX, pilih yang tertinggi)" : "Melee (pakai STR)";
        label.title = `${w.name}: ${w.dmg} ${w.dmgType} · ${titleCase(String(w.category))} · ${abilityNote}${w.light ? " · Light" : ""} · ${w.weight} lb${cls ? (proficient ? "\n✓ Class-mu mahir senjata ini." : `\n⚠ ${GLOSSARY.weaponProfPenalty}`) : ""}`;
        label.innerHTML = `<input type="checkbox" class="accent-amber-500 w-4 h-4 shrink-0" value="${escapeHtml(w.name)}"> <span class="min-w-0 ${proficient ? "" : "text-zinc-400"}">${escapeHtml(w.name)} <span class="text-zinc-500">(${w.dmg} ${w.dmgType})</span></span>`;
        const checkbox = label.querySelector("input");
        checkbox.checked = characterState.choices.weapons.includes(w.name);
        checkbox.addEventListener("change", () => {
          if (checkbox.checked) characterState.choices.weapons.push(w.name);
          else characterState.choices.weapons = characterState.choices.weapons.filter(n => n !== w.name);
          updateWeaponsCount();
          refreshAll();
        });
        grid.appendChild(label);
      });
      wrap.appendChild(section);
    });
    container.appendChild(wrap);
  };
  if (cls) {
    renderGroup("✓ Direkomendasikan (mahir)", "text-emerald-500", weaponList.filter(w => isWeaponProficient(w, cls)), true);
    renderGroup("⚠ Lainnya (tidak mahir -- Attack Bonus tanpa Proficiency Bonus)", "text-amber-500", weaponList.filter(w => !isWeaponProficient(w, cls)), false);
  } else {
    renderGroup("Semua Weapon (pilih Class dulu di P1 utk rekomendasi)", "text-zinc-500", weaponList, true);
  }
  updateWeaponsCount();
}


function updateWeaponsCount() {
  const el = document.getElementById("weapons-count");
  if (el) el.textContent = characterState.choices.weapons.length ? `(${characterState.choices.weapons.length} dipilih)` : "";
}


function onArmorChange(value) {
  characterState.choices.armor = value;
  refreshAll();
}


function onShieldChange(checked) {
  characterState.choices.shield = !!checked;
  refreshAll();
}


/* ---- Currency ------------------------------------------------------------ */
function onCoinChange(input) {
  const coin = input.getAttribute("data-coin");
  characterState.currency[coin] = Math.max(0, parseInt(input.value, 10) || 0);
  renderCurrency(false);
  renderSummaryCards();
}


/* ---- Inventory (barang bawaan bebas) --------------------------------------
   Terpisah dari Armor/Weapon (P5) yang memang sudah punya data 5e.tools sendiri --
   Inventory ini utk barang lain: isi paket awal (Book, Scholar's Pack, dll. yang
   datanya tidak dimuat app ini) dan apa pun yang didapat pemain nanti saat main. */
function addInventoryItem(name, qty) {
  name = String(name || "").trim();
  qty = Math.max(1, parseInt(qty, 10) || 1);
  if (!name) return;
  const existing = characterState.inventory.find(it => it.name.toLowerCase() === name.toLowerCase());
  if (existing) existing.qty += qty;
  else characterState.inventory.push({ name, qty });
}


// Dipanggil tombol "+ Tambah" di kartu paket P5: uang DAN barangnya sekaligus masuk.
function addStartingPackage(idx) {
  const opt = getStartingGoldOptions()[idx];
  if (!opt) return;
  addStartingGold(opt.cp);
  opt.items.forEach(it => addInventoryItem(it.name, it.qty));
  refreshAll();
}


// suffix = "p5" | "summary" -- form tambah manual ada di dua halaman, lihat renderInventory().
function addInventoryItemFromForm(suffix) {
  const nameEl = document.getElementById(`inv-name-${suffix}`);
  const qtyEl = document.getElementById(`inv-qty-${suffix}`);
  if (!nameEl) return;
  addInventoryItem(nameEl.value, qtyEl.value);
  nameEl.value = ""; qtyEl.value = "1";
  refreshAll();
  const fresh = document.getElementById(`inv-name-${suffix}`);
  if (fresh) fresh.focus();
}


function changeInventoryQty(idx, delta) {
  const it = characterState.inventory[idx];
  if (!it) return;
  it.qty = Math.max(1, it.qty + delta);
  refreshAll();
}


function removeInventoryItem(idx) {
  characterState.inventory.splice(idx, 1);
  refreshAll();
}


// Render ke SEMUA kontainer ".inventory-list" & ".inventory-count" sekaligus (P5 + Summary
// menampilkan Inventory yang sama, keduanya bisa dipakai utk tambah/kurang/hapus).
function renderInventory() {
  const inv = characterState.inventory || [];
  const countText = inv.length ? `(${inv.reduce((s, it) => s + it.qty, 0)} barang)` : "";
  document.querySelectorAll(".inventory-count").forEach(el => { el.textContent = countText; });

  const html = inv.length ? inv.map((it, i) => `
    <div class="flex items-center gap-2 bg-zinc-800 border border-zinc-700 rounded-lg px-2.5 py-1.5 text-sm">
      <div class="flex items-center gap-1 shrink-0">
        <button type="button" onclick="changeInventoryQty(${i},-1)" aria-label="Kurangi jumlah" class="w-6 h-6 rounded-full bg-zinc-700 hover:bg-red-600 text-xs font-bold leading-none">-</button>
        <span class="w-7 text-center text-amber-400 font-semibold">${it.qty}</span>
        <button type="button" onclick="changeInventoryQty(${i},1)" aria-label="Tambah jumlah" class="w-6 h-6 rounded-full bg-zinc-700 hover:bg-green-600 text-xs font-bold leading-none">+</button>
      </div>
      <span class="flex-1 min-w-0 break-words">${escapeHtml(it.name)}</span>
      <button type="button" onclick="removeInventoryItem(${i})" title="Hapus item" aria-label="Hapus item" class="shrink-0 w-7 h-7 rounded bg-zinc-700 hover:bg-red-600 text-sm font-bold leading-none">×</button>
    </div>`).join("")
    : '<p class="text-xs text-zinc-500 italic">Belum ada barang. Klik paket awal di P5, atau tambahkan manual di bawah.</p>';
  document.querySelectorAll(".inventory-list").forEach(el => { el.innerHTML = html; });
}


function setCurrencyFromCopper(cp) {
  characterState.currency = { pp: 0, gp: Math.floor(cp / 100), ep: 0, sp: Math.floor((cp % 100) / 10), cp: cp % 10 };
  renderCurrency(true);
  renderSummaryCards();
}


function addStartingGold(cp) {
  setCurrencyFromCopper(getCurrencyTotalCp() + cp);
}


function renderCurrency(syncInputs = true) {
  const c = characterState.currency;
  if (syncInputs) document.querySelectorAll(".coin-input").forEach(inp => { inp.value = c[inp.getAttribute("data-coin")] || 0; });
  document.querySelectorAll(".currency-total").forEach(el => { el.textContent = `${(getCurrencyTotalCp() / 100).toLocaleString("id-ID", { maximumFractionDigits: 2 })} GP`; });
  const sg = document.getElementById("starting-gold");
  if (!sg) return;
  const opts = getStartingGoldOptions();
  sg.innerHTML = opts.length
    ? `<p class="text-xs text-zinc-500 mb-2">Paket awal (aturan 2024: Class &amp; Background masing-masing pilih opsi A atau B). Tombol menambah uang DAN barangnya ke Inventory di bawah sekaligus.</p>
       <div class="space-y-2">
        ${opts.map((o, i) => `<div class="flex flex-col sm:flex-row sm:items-center gap-2 bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2">
          <div class="flex-1 min-w-0 text-xs">
            <p class="font-semibold text-amber-400">${escapeHtml(o.label)}</p>
            <p class="text-zinc-400">${o.itemsText ? `${escapeHtml(o.itemsText)}, dan ` : ""}${escapeHtml(copperToText(o.cp))}</p>
          </div>
          <button type="button" onclick="addStartingPackage(${i})"
            class="shrink-0 text-xs px-3 py-2 rounded bg-zinc-700 hover:bg-amber-600 font-semibold">+ Tambah${o.itemsText ? " paket" : ` ${escapeHtml(copperToText(o.cp))}`}</button>
        </div>`).join("")}
        <button type="button" onclick="setCurrencyFromCopper(0)" class="text-xs px-3 py-2 rounded bg-zinc-800 hover:bg-red-700">Reset uang ke 0</button>
       </div>`
    : '<span class="text-xs text-zinc-500">Pilih Class &amp; Background untuk melihat opsi uang awal.</span>';
}


// Info proficiency armor/weapon dari class + rincian AC armor terpilih (P5).
function renderEquipmentHints() {
  const profHint = document.getElementById("prof-hint");
  const acHint = document.getElementById("armor-ac-hint");
  const cls = classDataMap[characterState.class];
  populateArmorSelect(); // grup Direkomendasikan/Lainnya tergantung Class -> bangun ulang tiap refresh
  renderWeaponsUI();      // sama: grup senjata tergantung Class

  if (profHint) {
    if (!cls) {
      profHint.textContent = "Pilih Class dulu di P1.";
    } else {
      const armor = (cls.armorProf || []).map(a => titleCase(String(a))).join(", ") || "-";
      const weapons = (cls.weaponProf || []).map(w => titleCase(String(w))).join(", ") || "-";
      const saves = (cls.savingThrows || []).join(", ") || "-";
      profHint.innerHTML = `<strong>Armor Training:</strong> ${escapeHtml(armor)}<br>
        <strong>Weapons:</strong> ${escapeHtml(weapons)}<br>
        <strong>Saving Throws:</strong> ${escapeHtml(saves)}`;
    }
  }

  const armorSelected = armorList.find(a => a.name === characterState.choices.armor);
  if (acHint) {
    const b = getACBreakdown();
    let warn = "";
    if (armorSelected && !isArmorProficient(armorSelected, cls)) {
      warn = `\n⚠ Class-mu tidak mahir ${armorSelected.label}: Disadvantage di semua STR/DEX check, save, dan attack roll, dan TIDAK bisa merapal spell selagi memakainya.`;
    }
    acHint.textContent = `${b.text} = AC ${b.total}${warn}`;
    acHint.className = "text-xs mt-1 whitespace-pre-line " + (warn ? "text-amber-400" : "text-zinc-500");
  }

  const shieldBox = document.getElementById("input-shield");
  if (shieldBox) shieldBox.checked = !!characterState.choices.shield;
  const shieldNote = document.getElementById("shield-prof-note");
  if (shieldNote) {
    const shieldOk = isShieldProficient(cls);
    shieldNote.textContent = !cls ? "" : shieldOk ? "(class-mu mahir Shield)" : "(class-mu TIDAK mahir Shield -- +2 AC-nya tidak berlaku kalau dipakai)";
    shieldNote.className = "text-xs " + (cls && !shieldOk ? "text-amber-400" : "text-zinc-500");
  }
}
