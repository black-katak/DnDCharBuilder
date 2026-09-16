// --------------------------------------------------------------------------
// 01-utils.js -- UTILITAS TEKS GENERIK
// Helper murni (pure function) untuk memformat angka/teks & membongkar struktur "entries"
// 5e.tools jadi teks biasa. Tidak tahu apa itu Class/Species/karakter -- dipakai oleh
// semua layer di atasnya (rules-engine & views), tapi tidak bergantung balik ke layer mana pun (DIP).
// --------------------------------------------------------------------------

function shortenText(text, max) {
  const t = String(text || "").replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max);
  const stop = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf(" "));
  return (stop > max * 0.5 ? cut.slice(0, stop) : cut).replace(/[,.;:]$/, "") + "…";
}


function titleCase(str) {
  return str.replace(/\w\S*/g, t => t.charAt(0).toUpperCase() + t.slice(1).toLowerCase());
}


function abilityModifier(score) { return Math.floor((score - 10) / 2); }

function formatModifier(mod) { return mod >= 0 ? `+${mod}` : `${mod}`; }


// Teks mentah entries (tag 5etools masih utuh) -- untuk pendeteksian pola teks
// DI-CACHE per objek entries. Ini fungsi terpanas di app: belasan detektor
// (getFeatureChoiceSpecs, getSpeedBonusesAll, getUnarmoredDefenseOptions,
// getHpBonusSources, getSaveProficiencies, getFeatureProficiencyGrants,
// getGrantedSpells, ...) masing-masing menyapu SEMUA fitur yang dimiliki dan
// memipihkan teksnya lagi dari awal -- terukur ~8.500 panggilan per satu refreshAll()
// pada Wizard level 20. Objek entries tidak pernah berubah setelah data 5e.tools
// dimuat, jadi WeakMap aman dan presisi.
const flatRawCache = new WeakMap();

function flatEntriesRaw(node) {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (typeof node !== "object") return "";
  const hit = flatRawCache.get(node);
  if (hit !== undefined) return hit;
  const value = Array.isArray(node)
    ? node.map(flatEntriesRaw).join(" ")
    : [flatEntriesRaw(node.entries), flatEntriesRaw(node.entry), flatEntriesRaw(node.items)].join(" ");
  flatRawCache.set(node, value);
  return value;
}

function collectBenefitNames(node, out = []) {
  if (Array.isArray(node)) { node.forEach(n => collectBenefitNames(n, out)); return out; }
  if (node && typeof node === "object") {
    if (node.name) out.push(cleanTagText(node.name));
    if (node.entries) collectBenefitNames(node.entries, out);
    if (node.items) collectBenefitNames(node.items, out);
  }
  return out;
}

// Di-cache per objek entries (stabil setelah data dimuat): dipanggil untuk SETIAP
// fitur & feat di Summary pada setiap refreshAll(), dan flattenEntriesToText() atas
// teks fitur yang panjang tidak murah.
const compactLineCache = new WeakMap();

function compactBenefitLine(entries, max = 120) {
  if (entries && typeof entries === "object") {
    const byMax = compactLineCache.get(entries);
    if (byMax && byMax[max] !== undefined) return byMax[max];
    const value = buildCompactBenefitLine(entries, max);
    compactLineCache.set(entries, Object.assign(byMax || {}, { [max]: value }));
    return value;
  }
  return buildCompactBenefitLine(entries, max);
}

function buildCompactBenefitLine(entries, max) {
  const names = [...new Set(collectBenefitNames(entries))].filter(n => n && !META_BENEFIT_NAMES.test(n));
  if (names.length) return names.join(" · ");
  const t = flattenEntriesToText(entries)
    .replace(/^You gain the following benefits\.\s*/i, "")
    .replace(/^You(?:'ve| have) [^.]{0,60}\.\s*(?=[A-Z])/, "");
  return shortenText(t, max);
}


// Ubah struktur entries bersarang menjadi teks biasa (untuk tooltip)
function flattenEntriesToText(node) {
  if (node == null) return "";
  if (typeof node === "string") return cleanTagText(node);
  if (Array.isArray(node)) return node.map(flattenEntriesToText).filter(Boolean).join(" ");
  if (typeof node === "object") {
    const parts = [];
    if (node.name) parts.push(node.name + ":");
    if (node.entries !== undefined) parts.push(flattenEntriesToText(node.entries));
    else if (node.entry !== undefined) parts.push(flattenEntriesToText(node.entry));
    if (node.items !== undefined) parts.push(flattenEntriesToText(node.items));
    return parts.join(" ");
  }
  return "";
}


// Fungsi rekursif utama: mengubah struktur "entries" 5etools menjadi HTML.
function parseEntries(entries) {
  if (entries == null) return "";

  if (typeof entries === "string") {
    return `<p class="mb-2">${escapeHtml(cleanTagText(entries))}</p>`;
  }

  if (Array.isArray(entries)) {
    return entries.map(e => parseEntries(e)).join("");
  }

  if (typeof entries === "object") {
    const type = entries.type;

    if (type === "list") {
      const items = (entries.items || []).map(it => {
        if (typeof it === "string") return `<li>${escapeHtml(cleanTagText(it))}</li>`;
        // 5etools kadang pakai "entries" (array/nested) kadang "entry" (string tunggal) untuk item pendek.
        const body = parseEntries(it.entries !== undefined ? it.entries : it.entry);
        if (it.name) {
          // "name" sudah sering diakhiri ":" di data sumber (mis. "Skill Proficiencies:") -> jangan tambah titik lagi.
          const label = /[:.!?]$/.test(it.name) ? it.name : `${it.name}.`;
          return `<li><strong>${escapeHtml(label)}</strong> ${body}</li>`;
        }
        return `<li>${body || parseEntries(it)}</li>`;
      }).join("");
      return `<ul class="list-disc list-inside mb-2 space-y-1">${items}</ul>`;
    }

    if (type === "item") {
      const body = parseEntries(entries.entries !== undefined ? entries.entries : entries.entry);
      const label = entries.name ? (/[:.!?]$/.test(entries.name) ? entries.name : `${entries.name}.`) : "";
      return `<p class="mb-2">${label ? `<strong>${escapeHtml(label)}</strong> ` : ""}${body}</p>`;
    }

    if (type === "table") {
      const head = (entries.colLabels || []).map(c => `<th class="px-2 py-1 text-left bg-zinc-800">${escapeHtml(cleanTagText(String(c)))}</th>`).join("");
      const rows = (entries.rows || []).map(row =>
        `<tr>${row.map(cell => `<td class="px-2 py-1">${typeof cell === "string" ? escapeHtml(cleanTagText(cell)) : parseEntries(cell)}</td>`).join("")}</tr>`
      ).join("");
      return `<div class="overflow-x-auto mb-3">
        ${entries.caption ? `<p class="text-xs font-semibold text-zinc-400 mb-1">${escapeHtml(entries.caption)}</p>` : ""}
        <table class="entry-table w-full text-xs border-collapse"><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>
      </div>`;
    }

    // "entries" / "inset" / dst: object generik dengan properti "entries" (array/nested)
    // atau "entry" (string tunggal) -- keduanya dipakai bergantian di data 5etools.
    if (entries.entries !== undefined || entries.entry !== undefined) {
      const heading = entries.name ? `<p class="font-semibold text-amber-300 mt-2 mb-1">${escapeHtml(entries.name)}</p>` : "";
      return heading + parseEntries(entries.entries !== undefined ? entries.entries : entries.entry);
    }

    return "";
  }

  return "";
}


function cleanTagText(str) {
  return String(str)
    // Tag tanpa isi yang dipakai stat block creature (companion) di 5etools
    .replace(/\{@(\w+)\}/g, (m, tag) => ({
      h: "Hit: ", m: "Miss: ", hom: "Hit or Miss: ",
      actTrigger: "Trigger: ", actResponse: "Response: ",
      actSaveSuccess: "Success: ", actSaveFail: "Failure: ", recharge: "(Recharge 6)"
    })[tag] ?? "")
    .replace(/\{@(\w+)\s+([^}]+)\}/g, (match, tag, content) => {
      const parts = content.split("|");
      switch (tag) {
        case "dc": return `DC ${parts[0]}`;
        case "hit": return `+${parts[0]}`;
        case "damage": return parts[0];
        case "chance": return `${parts[0]}%`;
        case "recharge": return `(Recharge ${parts[0]}–6)`;
        case "atkr": case "atk": {
          const kinds = parts[0].split(",").map(x => ({ m: "Melee", r: "Ranged", ms: "Melee Spell", rs: "Ranged Spell", mw: "Melee Weapon", rw: "Ranged Weapon" })[x.trim()] || x.trim());
          return `${kinds.join(" or ")} Attack Roll:`;
        }
        case "actSave": return `${titleCase(parts[0])} Saving Throw:`;
        default:
          // nama tampilan; pakai alias (argumen ke-3) hanya untuk tag entitas
          return (ALIAS_TAGS.has(tag) && parts[2]) ? parts[2] : parts[0];
      }
    });
}


function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}
