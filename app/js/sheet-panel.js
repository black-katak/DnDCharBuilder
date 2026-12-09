import { ABIL, ABIL_SHORT, SIZE_NAME, esc, fmtMod, titleCase } from "./util.js";
import { art } from "./art.js";

const row = (label, value) => `<div class="sp-row"><span class="label">${esc(label)}</span><span>${esc(value || "–")}</span></div>`;

export function sheetPanel(c) {
  const { s, d } = c;
  const name = s.identity.name || "Karakter baru";
  const abil = ABIL.map((a) => {
    const x = d.abilities[a];
    return `<div class="mini-abil"><span class="label">${ABIL_SHORT[a]}</span><strong class="num">${x.total == null ? "–" : fmtMod(x.mod)}</strong><small class="num">${x.total ?? ""}</small></div>`;
  }).join("");
  const skills = d.skills.filter((x) => x.prof).map((x) => x.name).join(", ");
  return `
    <div class="sp-head">
      ${art("class", d.cls, "md", name)}
      <div><span class="label">Lembar karakter</span><h2>${esc(name)}</h2>
        <p class="muted small">${esc([d.cls && `${d.cls.name} 1`, d.sp?.name, d.bg?.name].filter(Boolean).join(" · ") || "Belum ada pilihan")}</p></div>
    </div>
    <div class="sp-stats">
      <div><span class="label">AC</span><strong class="num">${d.ac.value}</strong></div>
      <div><span class="label">HP</span><strong class="num">${d.hp ?? "–"}</strong></div>
      <div><span class="label">Speed</span><strong class="num">${d.speed ? `${d.speed}` : "–"}</strong></div>
      <div><span class="label">Init</span><strong class="num">${fmtMod(d.initiative)}</strong></div>
    </div>
    <div class="sp-abil">${abil}</div>
    ${row("Species", d.sp ? `${d.sp.name}${d.variant ? ` (${d.variant.name.replace(/^.*\(|\)$/g, "")})` : ""}` : "")}
    ${row("Size", d.size ? SIZE_NAME[d.size] : "")}
    ${row("Saving throw", d.cls?.savingThrows.map((a) => ABIL_SHORT[a]).join(", "))}
    ${row("Skill", skills)}
    ${row("Origin feat", d.feat?.name)}
    ${row("Bahasa", d.languages.join(", "))}
    ${row("Alat", d.tools.map(titleCase).join(", "))}
    ${d.spellAbility ? row("Sihir", `DC ${d.spellDC} · Attack ${fmtMod(d.spellAttack)} · ${s.cantrips.length + s.spells.length} mantra`) : ""}
    <button type="button" class="btn btn-block" data-act="go-step" data-value="6">Buka lembar lengkap</button>`;
}
