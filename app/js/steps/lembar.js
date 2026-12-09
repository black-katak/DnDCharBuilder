import { ABIL, ABIL_NAME, ABIL_SHORT, SIZE_NAME, esc, fmtMod, titleCase } from "../util.js";
import { blocks } from "../ui.js";
import { art } from "../art.js";
import { proficientWith } from "./fitur.js";

function attacks(d) {
  const out = [];
  for (const it of d.items) {
    const w = it.data;
    if (w?.category !== "weapon") continue;
    const finesse = w.properties.some((p) => /finesse/i.test(p));
    const ab = w.ranged ? "dex" : finesse && d.abilities.dex.mod > d.abilities.str.mod ? "dex" : "str";
    const prof = d.cls && proficientWith(d.cls, w);
    const mod = d.abilities[ab].mod;
    out.push({
      name: w.name,
      hit: fmtMod(mod + (prof ? d.pb : 0)),
      dmg: w.damage ? `${w.damage}${mod ? ` ${fmtMod(mod)}` : ""} ${w.damageType || ""}` : "–",
      notes: [...w.properties, ...w.mastery.map((m) => `Mastery: ${m}`)].join(", "),
    });
  }
  return out;
}

const box = (label, value, sub = "") =>
  `<div class="stat-box"><span class="label">${esc(label)}</span><strong class="num">${esc(value)}</strong>${sub ? `<small>${esc(sub)}</small>` : ""}</div>`;

export default {
  id: "lembar",
  short: "Lembar",
  title: "Lembar Karakter",
  intro: "Ringkasan siap main. Cetak, simpan sebagai file, atau kembali ke langkah mana pun untuk mengubah.",
  noBanner: false,

  render(c) {
    const { s, d, data } = c;
    const name = s.identity.name || "Tanpa nama";
    const line = [d.cls ? `${d.cls.name} 1` : null, d.sp?.name, d.bg?.name, s.identity.alignment].filter(Boolean).join(" · ");
    const abil = ABIL.map((a) => {
      const x = d.abilities[a];
      return `<div class="abil"><span class="label">${ABIL_SHORT[a]}</span><strong class="num">${x.total == null ? "–" : fmtMod(x.mod)}</strong><small class="num">${x.total ?? "–"}</small></div>`;
    }).join("");
    const saves = d.saves.map((x) => `<li class="${x.prof ? "prof" : ""}"><span class="dot"></span>${ABIL_NAME[x.ability]}<b class="num">${fmtMod(x.mod)}</b></li>`).join("");
    const skills = d.skills.map((x) => `<li class="${x.prof ? "prof" : ""}"><span class="dot"></span>${esc(x.name)} <small>${ABIL_SHORT[x.ability]}</small><b class="num">${fmtMod(x.mod)}</b></li>`).join("");
    const atk = attacks(d);
    const spellIds = [...s.cantrips, ...s.spells];
    const spells = spellIds.map((id) => data.idx.spell.get(id)).filter(Boolean);
    const fs = s.fightingStyle ? data.idx.feat.get(s.fightingStyle) : null;
    const features = [
      ...d.level1Features.map((f) => ({ name: f.name, src: d.cls.name, blocks: f.blocks })),
      ...(d.feat ? [{ name: d.feat.name, src: "Origin feat", blocks: d.feat.blocks }] : []),
      ...(fs ? [{ name: fs.name, src: "Fighting Style", blocks: fs.blocks }] : []),
      ...(d.sp ? d.sp.traits.filter((b) => b.t === "section").map((b) => ({ name: b.name, src: d.sp.name, blocks: b.blocks })) : []),
    ];
    const items = d.items.map((it) => `${it.quantity > 1 ? `${it.quantity}× ` : ""}${it.name}`);

    return `
      <div class="sheet-actions row gap wrap no-print">
        <button type="button" class="btn btn-primary" data-act="print">Cetak</button>
        <button type="button" class="btn" data-act="export-character">Simpan sebagai file</button>
        <label class="btn file-btn">Buka file karakter<input type="file" accept=".json" data-change="import-character" hidden></label>
      </div>
      <article class="full-sheet">
        <header class="sheet-head">
          ${art("class", d.cls, "md", name)}
          <div><h2>${esc(name)}</h2><p class="muted">${esc(line || "Belum lengkap")}</p>
            ${s.identity.player ? `<p class="small">Pemain: ${esc(s.identity.player)}</p>` : ""}</div>
        </header>
        <div class="stat-row">
          ${box("Armor Class", d.ac.value, d.ac.note)}
          ${box("Hit Points", d.hp ?? "–", d.cls ? `Hit Die d${d.cls.hitDie}` : "")}
          ${box("Speed", d.speed ? `${d.speed} ft.` : "–", d.size ? SIZE_NAME[d.size] : "")}
          ${box("Initiative", fmtMod(d.initiative))}
          ${box("Proficiency", `+${d.pb}`)}
          ${box("Passive Perception", d.passivePerception)}
        </div>
        <div class="abil-row">${abil}</div>
        <div class="sheet-cols">
          <section><h3>Saving throw</h3><ul class="prof-list">${saves}</ul>
            <h3>Skill</h3><ul class="prof-list">${skills}</ul></section>
          <section>
            <h3>Serangan</h3>
            ${atk.length ? `<table class="attacks"><thead><tr><th>Senjata</th><th>Hit</th><th>Damage</th></tr></thead><tbody>
              ${atk.map((a) => `<tr><td>${esc(a.name)}<small>${esc(a.notes)}</small></td><td class="num">${esc(a.hit)}</td><td class="num">${esc(a.dmg)}</td></tr>`).join("")}
            </tbody></table>` : `<p class="muted small">Belum ada senjata.</p>`}
            ${d.spellAbility ? `<h3>Sihir</h3><p class="small">Kemampuan ${ABIL_NAME[d.spellAbility]} · Save DC <b>${d.spellDC}</b> · Attack <b>${fmtMod(d.spellAttack)}</b></p>
              <ul class="plain">${spells.map((sp) => `<li>${esc(sp.name)} <small>${sp.level ? "Level 1" : "Cantrip"}</small></li>`).join("") || "<li class='muted'>Belum ada mantra</li>"}</ul>` : ""}
            ${s.masteries.length ? `<h3>Weapon Mastery</h3><p class="small">${esc(s.masteries.join(", "))}</p>` : ""}
            <h3>Proficiency lain</h3>
            <p class="small"><b>Armor:</b> ${esc(d.armorProf.map(titleCase).join(", ") || "–")}</p>
            <p class="small"><b>Senjata:</b> ${esc(d.weaponProf.map(titleCase).join(", ") || "–")}</p>
            <p class="small"><b>Alat:</b> ${esc(d.tools.join(", ") || "–")}</p>
            <p class="small"><b>Bahasa:</b> ${esc(d.languages.join(", "))}</p>
            <h3>Perlengkapan</h3>
            <p class="small">${esc(items.join(", ") || "–")}${d.gp ? ` · <b>${d.gp % 1 ? d.gp.toFixed(1) : d.gp} GP</b>` : ""}</p>
          </section>
        </div>
        <section class="features">
          <h3>Fitur dan trait</h3>
          ${features.map((f) => `<details class="read-more"><summary>${esc(f.name)} <small class="muted">· ${esc(f.src)}</small></summary>
            <div class="rules-text">${blocks(f.blocks)}</div></details>`).join("") || `<p class="muted">Belum ada.</p>`}
        </section>
        ${s.identity.appearance || s.identity.personality || s.identity.notes ? `<section class="notes">
          ${s.identity.appearance ? `<h3>Penampilan</h3><p>${esc(s.identity.appearance)}</p>` : ""}
          ${s.identity.personality ? `<h3>Kepribadian</h3><p>${esc(s.identity.personality)}</p>` : ""}
          ${s.identity.notes ? `<h3>Catatan</h3><p>${esc(s.identity.notes)}</p>` : ""}
        </section>` : ""}
      </article>`;
  },

  actions: {
    print: () => window.print(),
    "export-character": (el, c) => {
      const blob = new Blob([JSON.stringify({ app: "dnd-builder", version: 2, character: c.s }, null, 1)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(c.s.identity.name || "karakter").replace(/[^\w-]+/g, "_")}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
  },
};
