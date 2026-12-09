import { ABIL, ABIL_NAME, ABIL_SHORT, esc, fmtMod, roll4d6 } from "../util.js";
import { sectionHead, rule } from "../ui.js";
import { STANDARD_ARRAY, POINT_COST, POINT_BUDGET, pointsSpent, abilityOptions } from "../rules.js";

const METHODS = [
  ["standard", "Standard Array", "15, 14, 13, 12, 10, 8 dibagi ke enam skor."],
  ["pointbuy", "Point Buy", "27 poin; setiap skor mulai dari 8, maksimal 15."],
  ["roll", "Lempar dadu", "4d6 buang satu terendah, enam kali."],
];

/** Urutan saran: kemampuan utama kelas, CON, lalu sisanya. */
function suggestionOrder(cls) {
  const primary = cls?.primaryAbility?.[0] || [];
  const tail = ["con", "dex", "wis", "cha", "int", "str"];
  return [...new Set([...primary, ...(cls?.spellcastingAbility ? [cls.spellcastingAbility] : []), ...tail])];
}

function baseControl(c, a) {
  const { s } = c;
  if (s.scoreMethod === "standard") {
    const used = new Map(ABIL.filter((x) => x !== a && s.standard[x] != null).map((x) => [s.standard[x], x]));
    return `<select data-change="std-score" data-key="${a}" aria-label="${ABIL_NAME[a]}">
      <option value="">–</option>
      ${STANDARD_ARRAY.map((v) => `<option value="${v}" ${s.standard[a] === v ? "selected" : ""}>${v}${used.has(v) ? ` (dari ${ABIL_SHORT[used.get(v)]})` : ""}</option>`).join("")}
    </select>`;
  }
  if (s.scoreMethod === "pointbuy") {
    const v = s.pointbuy[a];
    const left = POINT_BUDGET - pointsSpent(s);
    const canUp = v < 15 && POINT_COST[v + 1] - POINT_COST[v] <= left;
    return `<div class="stepper">
      <button type="button" class="btn btn-small" data-act="pb-down" data-key="${a}" ${v <= 8 ? "disabled" : ""} aria-label="Kurangi ${ABIL_NAME[a]}">−</button>
      <span class="num">${v}</span>
      <button type="button" class="btn btn-small" data-act="pb-up" data-key="${a}" ${canUp ? "" : "disabled"} aria-label="Tambah ${ABIL_NAME[a]}">+</button>
      <span class="muted small">${POINT_COST[v]} poin</span></div>`;
  }
  const vals = s.rolled.values;
  if (!vals.length) return `<span class="muted small">Lempar dadu dulu</span>`;
  const used = new Map(ABIL.filter((x) => x !== a && s.rolled.assign[x] != null).map((x) => [s.rolled.assign[x], x]));
  return `<select data-change="roll-assign" data-key="${a}" aria-label="${ABIL_NAME[a]}">
    <option value="">–</option>
    ${vals.map((r, i) => `<option value="${i}" ${s.rolled.assign[a] === i ? "selected" : ""}>${r.total} [${r.dice.join(" ")}]${used.has(i) ? ` (dari ${ABIL_SHORT[used.get(i)]})` : ""}</option>`).join("")}
  </select>`;
}

function bonusPanel(c) {
  const { s, d } = c;
  if (!d.bg) return `<p class="muted">Pilih Background di Langkah 2 untuk membuka kenaikan skor.</p>`;
  const { from, free } = abilityOptions(d.bg);
  const b = s.bgAbility;
  const opt = (sel, key, exclude = []) => `<select data-change="bg-ability" data-key="${key}">
      <option value="">–</option>
      ${from.filter((a) => !exclude.includes(a)).map((a) => `<option value="${a}" ${sel === a ? "selected" : ""}>${ABIL_NAME[a]}</option>`).join("")}
    </select>`;
  const controls = b.mode === "21"
    ? `<label class="field"><span class="label">+2</span>${opt(b.plus2, "plus2", [b.plus1])}</label>
       <label class="field"><span class="label">+1</span>${opt(b.plus1, "plus1", [b.plus2])}</label>`
    : [0, 1, 2].map((i) => `<label class="field"><span class="label">+1</span>${opt(b.three[i], `three${i}`, b.three.filter((_, j) => j !== i))}</label>`).join("");
  return `
    <p>${esc(d.bg.name)} menaikkan ${free ? "skor mana saja (background lama tanpa daftar)" : from.map((a) => ABIL_NAME[a]).join(", ")}.
      Pilih +2 ke satu dan +1 ke yang lain, atau +1 ke tiga skor. Tidak ada skor yang boleh melewati 20.</p>
    <div class="row gap">
      <button type="button" class="pill ${b.mode === "21" ? "on" : ""}" aria-pressed="${b.mode === "21"}" data-act="bg-mode" data-value="21">+2 / +1</button>
      <button type="button" class="pill ${b.mode === "111" ? "on" : ""}" aria-pressed="${b.mode === "111"}" data-act="bg-mode" data-value="111">+1 / +1 / +1</button>
    </div>
    <div class="grid3">${controls}</div>`;
}

export default {
  id: "skor",
  short: "Skor",
  title: "Skor Kemampuan",
  intro: "Tentukan enam skor dasar, lalu tambahkan kenaikan dari Background. Modifier dihitung otomatis.",

  render(c) {
    const { s, d } = c;
    const tabs = METHODS.map(([k, label, hint]) => `<button type="button" role="tab" aria-selected="${s.scoreMethod === k}"
      class="tab ${s.scoreMethod === k ? "on" : ""}" data-act="score-method" data-value="${k}">
      <strong>${label}</strong><small>${hint}</small></button>`).join("");
    const left = POINT_BUDGET - pointsSpent(s);
    const tools = s.scoreMethod === "pointbuy"
      ? `<p class="stat-line">Sisa poin: <strong class="num">${left}</strong> dari ${POINT_BUDGET}</p>`
      : s.scoreMethod === "roll"
        ? `<button type="button" class="btn btn-primary" data-act="roll-scores">${s.rolled.values.length ? "Lempar ulang" : "Lempar 6 kali"}</button>`
        : `<button type="button" class="btn" data-act="suggest-standard" ${d.cls ? "" : "disabled"}>Pakai saran untuk ${esc(d.cls?.name || "kelas")}</button>`;
    const rows = ABIL.map((a) => {
      const x = d.abilities[a];
      return `<tr>
        <th scope="row"><span class="abbr">${ABIL_SHORT[a]}</span> ${ABIL_NAME[a]}</th>
        <td>${baseControl(c, a)}</td>
        <td class="num">${x.bonus ? `+${x.bonus}` : "–"}</td>
        <td class="num strong">${x.total ?? "–"}</td>
        <td class="num strong">${x.total == null ? "–" : fmtMod(x.mod)}</td>
      </tr>`;
    }).join("");
    return `
      <section class="stack">
        ${sectionHead("A", "Skor dasar", d.scoresReady ? { state: "ok", text: "Lengkap" } : { state: "need", text: "Belum lengkap" })}
        <div class="tabs" role="tablist">${tabs}</div>
        <div class="row gap">${tools}</div>
        <div class="table-wrap"><table class="scores">
          <thead><tr><th>Kemampuan</th><th>Dasar</th><th>Background</th><th>Total</th><th>Mod</th></tr></thead>
          <tbody>${rows}</tbody></table></div>
      </section>
      ${rule()}
      <section class="stack">
        ${sectionHead("B", "Kenaikan dari Background", d.bonusComplete ? { state: "ok", text: "Lengkap" } : { state: "need", text: "Perlu dipilih" })}
        ${bonusPanel(c)}
      </section>`;
  },

  actions: {
    "score-method": (el, c) => c.update((s) => { s.scoreMethod = el.dataset.value; }),
    "pb-up": (el, c) => c.update((s) => { s.pointbuy[el.dataset.key] = Math.min(15, s.pointbuy[el.dataset.key] + 1); }),
    "pb-down": (el, c) => c.update((s) => { s.pointbuy[el.dataset.key] = Math.max(8, s.pointbuy[el.dataset.key] - 1); }),
    "roll-scores": (el, c) => c.update((s) => {
      s.rolled.values = Array.from({ length: 6 }, roll4d6);
      s.rolled.assign = Object.fromEntries(ABIL.map((a) => [a, null]));
    }),
    "suggest-standard": (el, c) => c.update((s) => {
      const order = suggestionOrder(c.d.cls);
      order.forEach((a, i) => (s.standard[a] = STANDARD_ARRAY[i]));
      const bg = c.d.bg;
      if (bg && !s.bgAbility.plus2) {
        const { from } = abilityOptions(bg);
        const ranked = order.filter((a) => from.includes(a));
        s.bgAbility = { mode: "21", plus2: ranked[0] || null, plus1: ranked[1] || null, three: [] };
      }
    }),
    "bg-mode": (el, c) => c.update((s) => { s.bgAbility = { mode: el.dataset.value, plus2: null, plus1: null, three: [] }; }),
  },

  changes: {
    "std-score": (el, c) => c.update((s) => {
      const a = el.dataset.key;
      const v = el.value ? +el.value : null;
      // Nilai yang sudah dipakai skor lain ditukar, supaya array tetap unik.
      const other = ABIL.find((x) => x !== a && s.standard[x] === v && v != null);
      if (other) s.standard[other] = s.standard[a];
      s.standard[a] = v;
    }),
    "roll-assign": (el, c) => c.update((s) => {
      const a = el.dataset.key;
      const v = el.value === "" ? null : +el.value;
      const other = ABIL.find((x) => x !== a && s.rolled.assign[x] === v && v != null);
      if (other) s.rolled.assign[other] = s.rolled.assign[a];
      s.rolled.assign[a] = v;
    }),
    "bg-ability": (el, c) => c.update((s) => {
      const k = el.dataset.key;
      const v = el.value || null;
      if (k.startsWith("three")) s.bgAbility.three[+k.slice(5)] = v;
      else s.bgAbility[k] = v;
      s.bgAbility.three = (s.bgAbility.three || []).filter((x, i, arr) => x && arr.indexOf(x) === i);
    }),
  },
};
