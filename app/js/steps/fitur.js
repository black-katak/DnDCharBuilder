import { esc, titleCase } from "../util.js";
import { sectionHead, rule, readMore, multiPick, countBadge, picker, badge, blocks } from "../ui.js";
import { visible } from "../data.js";

/** Apakah kelas menguasai senjata ini (aturan proficiency teks bebas dari data). */
export function proficientWith(cls, w) {
  return (cls.proficiencies.weapons || []).some((raw) => {
    const p = raw.toLowerCase();
    if (p === w.weaponCategory) return true;
    if (p.includes(w.weaponCategory) && /finesse|light/.test(p)) {
      return w.properties.some((x) => /finesse|light/i.test(x));
    }
    return p.includes(w.name.toLowerCase());
  });
}

function spellPool(c, level) {
  const { s, d, data } = c;
  const all = visible(s, data.spells).filter((x) => x.level === level);
  if (data.meta.spellClassMap !== "lookup") return { list: all, filtered: false };
  const names = [d.cls.name, ...(d.cls.reskinOf || []).map((r) => titleCase(r.split("|")[0]))];
  const ids = new Set(names.flatMap((n) => data.spellsByClass[n] || []));
  return { list: all.filter((x) => ids.has(x.id)), filtered: true };
}

function spellRows(c, key, list, chosen, need) {
  const q = (c.ui.search[key] || "").toLowerCase();
  const rows = list
    .filter((x) => chosen.includes(x.id) || !q || x.name.toLowerCase().includes(q))
    .sort((a, b) => (chosen.includes(b.id) - chosen.includes(a.id)) || a.name.localeCompare(b.name))
    .slice(0, c.ui.limit[key] || 40);
  const full = chosen.length >= need;
  return rows.map((sp) => {
    const on = chosen.includes(sp.id);
    const tags = [sp.school, sp.castingTime, sp.concentration ? "Konsentrasi" : "", sp.ritual ? "Ritual" : ""].filter(Boolean);
    return `<details class="spell ${on ? "on" : ""}">
      <summary>
        <button type="button" class="check" aria-pressed="${on}" ${!on && full ? "disabled" : ""}
          data-act="toggle-spell" data-key="${esc(key)}" data-id="${esc(sp.id)}" aria-label="Pilih ${esc(sp.name)}"></button>
        <span class="spell-name">${esc(sp.name)}</span>
        <span class="muted small">${esc(tags.join(" · "))}</span>
        <span class="src">${esc(sp.source)}</span>
      </summary>
      <div class="rules-text">
        <p class="small"><strong>Jarak</strong> ${esc(sp.range)} · <strong>Komponen</strong> ${esc(sp.components)} · <strong>Durasi</strong> ${esc(sp.duration)}</p>
        ${blocks(sp.blocks)}${blocks(sp.higherLevels)}
      </div>
    </details>`;
  }).join("") || `<p class="empty">Tidak ada mantra yang cocok.</p>`;
}

function spellSection(c, letter, title, key, level, chosen, need) {
  if (!need) return "";
  const { list, filtered } = spellPool(c, level);
  return `<section class="stack">
    ${sectionHead(letter, title, countBadge(chosen.length, need))}
    ${filtered ? "" : `<p class="warn">Daftar mantra per kelas belum ada di data, jadi semua mantra ${level ? "level 1" : "cantrip"} ditampilkan. Cocokkan dengan daftar kelas di buku.</p>`}
    <label class="search"><span class="sr-only">Cari mantra</span>
      <input type="search" placeholder="Cari dari ${list.length} mantra…" value="${esc(c.ui.search[key] || "")}" data-input="spell-search" data-key="${esc(key)}"></label>
    <div class="spell-list" id="sl-${esc(key)}">${spellRows(c, key, list, chosen, need)}</div>
    <button type="button" class="btn btn-ghost" data-act="spell-more" data-key="${esc(key)}">Tampilkan lebih banyak</button>
  </section>`;
}

export function renderSpellList(c, key) {
  const level = key === "cantrips" ? 0 : 1;
  const chosen = key === "cantrips" ? c.s.cantrips : c.s.spells;
  const need = key === "cantrips" ? c.d.counts.cantrips : c.d.counts.spells;
  return spellRows(c, key, spellPool(c, level).list, chosen, need);
}

export default {
  id: "fitur",
  short: "Fitur",
  title: "Fitur Level 1",
  intro: "Baca fitur kelas level 1, lalu lengkapi pilihannya: gaya bertarung, penguasaan senjata, dan mantra.",

  render(c) {
    const { s, d, data, ui } = c;
    if (!d.cls) return `<p class="empty">Pilih kelas dulu di Langkah 1.</p>`;
    const parts = [];
    parts.push(`<section class="stack">
      ${sectionHead("A", `Fitur ${d.cls.name}`, { state: "ok", text: "Otomatis" })}
      ${d.level1Features.map((f) => readMore(f.blocks, f.name)).join("")}
      ${d.feat ? `<h4 class="label">Origin feat dari ${esc(d.bg.name)}</h4>${readMore(d.feat.blocks, d.feat.name)}` : ""}
      ${d.sp ? `<h4 class="label">Trait ${esc(d.sp.name)}</h4>${readMore(d.sp.traits, "Baca trait spesies")}` : ""}
    </section>`);

    let letter = 66; // "B"
    const next = () => String.fromCharCode(letter++);

    if (d.needsFightingStyle) {
      const styles = visible(s, data.feats).filter((f) => f.category === "Fighting Style");
      parts.push(rule(), `<section class="stack">
        ${sectionHead(next(), "Fighting Style", s.fightingStyle ? { state: "ok", text: "Dipilih" } : { state: "need", text: "Perlu dipilih" })}
        ${picker({ key: "fs", kind: "feat", items: styles, selectedId: s.fightingStyle, act: "pick-fs", data, ui,
          meta: (f) => ({ summary: f.blocks.find((b) => b.t === "p")?.text || "", chips: f.prerequisite }),
          detail: (f) => readMore(f.blocks) })}
      </section>`);
    }

    if (d.counts.masteries) {
      const weapons = visible(s, data.items.weapons).filter((w) => w.mastery.length && proficientWith(d.cls, w));
      const uniq = [...new Map(weapons.map((w) => [w.name, w])).values()];
      parts.push(rule(), `<section class="stack">
        ${sectionHead(next(), "Weapon Mastery", countBadge(s.masteries.length, d.counts.masteries))}
        <p class="muted small">Pilih ${d.counts.masteries} jenis senjata yang dikuasai. Kamu bisa menggantinya setiap Long Rest.</p>
        ${multiPick({ act: "toggle-mastery", key: "wm", count: d.counts.masteries, chosen: s.masteries,
          options: uniq.map((w) => ({ value: w.name, label: `${w.name} (${w.mastery.join(", ")})` })) })}
        <details class="read-more"><summary>Arti tiap mastery</summary><div class="rules-text">
          ${data.weaponMasteries.map((m) => `<h5>${esc(m.name)}</h5>${blocks(m.blocks)}`).join("")}</div></details>
      </section>`);
    }

    if (d.counts.cantrips || d.counts.spells) {
      parts.push(rule(), `<div class="row gap wrap">
        ${badge("ok", `Spell save DC ${d.spellDC}`)} ${badge("ok", `Spell attack +${d.spellAttack}`)}
        ${badge("ok", `Kemampuan: ${d.spellAbility?.toUpperCase()}`)}</div>`);
      parts.push(spellSection(c, next(), "Cantrip", "cantrips", 0, s.cantrips, d.counts.cantrips));
      parts.push(spellSection(c, next(), "Mantra level 1 yang disiapkan", "spells", 1, s.spells, d.counts.spells));
    }
    return parts.join("");
  },

  actions: {
    "pick-fs": (el, c) => c.update((s) => { s.fightingStyle = el.dataset.id; c.ui.open.fs = false; }),
    "toggle-mastery": (el, c) => c.update((s) => {
      const v = el.dataset.value;
      s.masteries = s.masteries.includes(v) ? s.masteries.filter((x) => x !== v) : [...s.masteries, v];
    }),
    "toggle-spell": (el, c) => c.update((s) => {
      const list = el.dataset.key === "cantrips" ? "cantrips" : "spells";
      const id = el.dataset.id;
      s[list] = s[list].includes(id) ? s[list].filter((x) => x !== id) : [...s[list], id];
    }),
    "spell-more": (el, c) => {
      const k = el.dataset.key;
      c.ui.limit[k] = (c.ui.limit[k] || 40) + 40;
      c.rerender();
    },
  },
};
