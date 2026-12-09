import { ABIL_SHORT, SIZE_NAME, esc, titleCase, firstSentence } from "../util.js";
import { picker, sectionHead, rule, readMore, chips, multiPick, countBadge, badge } from "../ui.js";
import { art } from "../art.js";
import { visible } from "../data.js";

const TOOL_KIND_TYPE = {
  "gaming set": /gaming/i,
  "artisan's tools": /artisan/i,
  "musical instrument": /instrument/i,
  tool: /tool|artisan|instrument|gaming/i,
};

function abilityChip(bg) {
  if (!bg.abilityOptions?.length) return "Skor bebas (konten lama)";
  return `+2/+1 ${bg.abilityOptions[0].from.map((a) => ABIL_SHORT[a]).join(" ")}`;
}

function bgMeta(bg, data) {
  const feat = bg.originFeat ? data.idx.feat.get(bg.originFeat)?.name || titleCase(bg.originFeat.split("|")[0]) : null;
  return {
    summary: firstSentence(bg.blocks),
    chips: [...bg.proficiencies.skills.map(titleCase), feat, abilityChip(bg)],
  };
}

function speciesMeta(sp) {
  const speed = sp.speed.walk ?? 30;
  return {
    summary: firstSentence(sp.traits),
    chips: [`${speed} ft.`, sp.size.map((x) => SIZE_NAME[x]).join(" / "),
      sp.darkvision ? `Darkvision ${sp.darkvision} ft.` : null],
  };
}

function toolOptions(kind, data) {
  const re = TOOL_KIND_TYPE[kind] || TOOL_KIND_TYPE.tool;
  const names = data.allItems.filter((i) => i.category === "gear" && re.test(i.type) && !i.legacy).map((i) => i.name);
  return [...new Set(names)].sort();
}

function bgDetail(c, bg) {
  const { s, data } = c;
  const toolSel = bg.proficiencies.toolChoices.map((ch, i) => {
    const opts = toolOptions(ch.kind, data);
    const cur = s.bgToolChoices[i] || "";
    return `<label class="field"><span class="label">Pilih ${esc(ch.kind || "alat")}</span>
      <select data-change="bg-tool" data-key="${i}"><option value="">Pilih…</option>
      ${opts.map((o) => `<option ${o === cur ? "selected" : ""}>${esc(o)}</option>`).join("")}</select></label>`;
  }).join("");
  const tools = bg.proficiencies.tools.map(titleCase);
  return `<div class="stack-sm">
    ${tools.length ? `<p class="small"><strong>Alat:</strong> ${esc(tools.join(", "))}</p>` : ""}
    ${toolSel ? `<div class="grid2">${toolSel}</div>` : ""}
    ${readMore(bg.blocks)}
  </div>`;
}

function speciesDetail(c, sp) {
  const { s } = c;
  const parts = [];
  if (sp.size.length > 1) {
    parts.push(`<div class="stack-sm"><span class="label">Ukuran</span>${multiPick({
      act: "species-size", key: "size", options: sp.size.map((x) => ({ value: x, label: SIZE_NAME[x] })),
      chosen: s.speciesSize ? [s.speciesSize] : [], count: 1 })}</div>`);
  }
  if (sp.variants.length) {
    parts.push(`<label class="field"><span class="label">Varian</span>
      <select data-change="species-variant"><option value="">Tanpa varian</option>
      ${sp.variants.map((v) => `<option value="${esc(v.id)}" ${v.id === s.speciesVariant ? "selected" : ""}>${esc(v.name)}</option>`).join("")}
      </select></label>`);
  }
  const ch = sp.proficiencies.skillChoices?.[0];
  if (ch) {
    const opts = ch.from === "any" ? c.data.skills.map((x) => x.name.toLowerCase()) : ch.from;
    parts.push(`<div class="stack-sm">${sectionHead("", "Skill dari spesies", countBadge(s.speciesSkills.length, ch.count))}
      ${multiPick({ act: "species-skill", key: "sp", options: opts, chosen: s.speciesSkills, count: ch.count })}</div>`);
  }
  if (sp.legacyAbility) parts.push(`<p class="muted small">Bonus skor kemampuan dari buku lama diabaikan; skor naik lewat Background (aturan 2024).</p>`);
  parts.push(readMore(sp.traits, "Baca semua trait"));
  return `<div class="stack-sm">${parts.join("")}</div>`;
}

function languages(c) {
  const { s, data } = c;
  const names = [...new Set(visible(s, data.languages).filter((l) => l.type === "standard" && l.name !== "Common").map((l) => l.name))].sort();
  const sel = (i) => {
    const other = s.languages[1 - i];
    return `<label class="field"><span class="sr-only">Pilih bahasa ${i + 1}</span>
      <select data-change="language" data-key="${i}"><option value="">Pilih bahasa ${i + 1}</option>
      ${names.filter((n) => n !== other).map((n) => `<option ${n === s.languages[i] ? "selected" : ""}>${esc(n)}</option>`).join("")}
      </select></label>`;
  };
  const filled = s.languages.filter(Boolean).length;
  return `<section class="stack">
    ${sectionHead("C", "Bahasa", filled === 2 ? { state: "ok", text: "Lengkap" } : { state: "need", text: `1 otomatis · ${2 - filled} lagi` })}
    <div class="grid3">
      <div class="lang-fixed"><span>Common</span>${badge("ok", "Otomatis")}</div>
      ${sel(0)}${sel(1)}
    </div>
  </section>`;
}

function equipOption(o, chosen, act, who) {
  const list = o.items.map((it, i) => `${i + 1}. ${it.quantity > 1 ? `${it.quantity}× ` : ""}${it.name}`);
  const gp = o.gp ? `${o.gp % 1 ? o.gp.toFixed(1) : o.gp} GP` : "";
  const onlyGold = !o.items.length;
  const chain = onlyGold ? ["equipment-emas-awal"] : ["equipment-paket"];
  const inner = `${art(chain, null, "md", onlyGold ? "GP" : "Pk")}
    <h3>${onlyGold ? "Ambil emas" : `Paket ${esc(who)} ${esc(o.key)}`}</h3>
    ${onlyGold ? `<p class="stat">${esc(gp)}</p>` : `<p class="small">${esc(list.join(" · "))}${gp ? ` · ${esc(gp)}` : ""}</p>`}
    ${o.special.length ? `<p class="muted small">${esc(o.special.join(", "))}</p>` : ""}`;
  return chosen
    ? `<div class="card chosen equip" role="button" tabindex="0" data-act="${act}" data-value="${esc(o.key)}"><span class="stamp">Dipilih</span>${inner}</div>`
    : `<div class="card option equip" role="button" tabindex="0" data-act="${act}" data-value="${esc(o.key)}"><div class="card-in">${inner}</div></div>`;
}

function equipment(c) {
  const { s, d } = c;
  const block = (src, key, act, who) => {
    const slot = src?.startingEquipment?.[0];
    if (!slot) return "";
    return `<h3 class="label">Dari ${esc(who)}: ${esc(src.name)}</h3>
      <div class="grid2">${slot.map((o) => equipOption(o, o.key === key, act, who)).join("")}</div>`;
  };
  const body = block(d.cls, s.equipClass, "equip-class", "kelas") + block(d.bg, s.equipBackground, "equip-bg", "background");
  return `<section class="stack">
    ${sectionHead("D", "Perlengkapan awal", body ? { state: "ok", text: "Pilih paket atau emas" } : null)}
    ${body || `<p class="muted">Pilih kelas dan background dulu; paket perlengkapannya muncul di sini.</p>`}
  </section>`;
}

export default {
  id: "asal-usul",
  short: "Asal-usul",
  title: "Asal-usul Karakter",
  intro: "Background memberi skill, alat, Origin feat, dan kenaikan skor kemampuan. Spesies menentukan ukuran, kecepatan, dan trait bawaan.",

  render(c) {
    const { s, d, data, ui } = c;
    const bgs = visible(s, data.backgrounds);
    const sps = visible(s, data.species);
    return `
      <section class="stack">
        ${sectionHead("A", "Background", d.bg ? { state: "ok", text: d.bg.name } : { state: "need", text: "Perlu dipilih" })}
        ${picker({ key: "bg", kind: "background", items: bgs, selectedId: s.backgroundId, act: "pick-bg", data, ui,
          meta: (e) => bgMeta(e, data), detail: (e) => bgDetail(c, e) })}
      </section>
      ${rule()}
      <section class="stack">
        ${sectionHead("B", "Spesies", d.sp ? { state: "ok", text: d.sp.name } : { state: "need", text: "Perlu dipilih" })}
        <p>Spesies mengisi kotak <strong>Species</strong>, <strong>Speed</strong>, dan <strong>Size</strong> di lembar karakter.</p>
        ${picker({ key: "sp", kind: "species", items: sps, selectedId: s.speciesId, act: "pick-species", data, ui,
          meta: speciesMeta, detail: (e) => speciesDetail(c, e) })}
      </section>
      ${rule()}
      ${languages(c)}
      ${rule()}
      ${equipment(c)}`;
  },

  actions: {
    "pick-bg": (el, c) => c.update((s) => {
      if (s.backgroundId !== el.dataset.id) {
        s.backgroundId = el.dataset.id;
        s.bgToolChoices = [];
        s.bgAbility = { mode: "21", plus2: null, plus1: null, three: [] };
        s.equipBackground = "A";
        const bg = c.data.idx.background.get(el.dataset.id);
        s.classSkills = s.classSkills.filter((k) => !bg.proficiencies.skills.includes(k));
      }
      c.ui.open.bg = false;
    }),
    "pick-species": (el, c) => c.update((s) => {
      if (s.speciesId !== el.dataset.id) {
        const sp = c.data.idx.species.get(el.dataset.id);
        s.speciesId = el.dataset.id;
        s.speciesVariant = null;
        s.speciesSkills = [];
        s.speciesSize = sp.size.length === 1 ? sp.size[0] : null;
      }
      c.ui.open.sp = false;
    }),
    "species-size": (el, c) => c.update((s) => { s.speciesSize = el.dataset.value; }),
    "species-skill": (el, c) => c.update((s) => {
      const v = el.dataset.value;
      s.speciesSkills = s.speciesSkills.includes(v) ? s.speciesSkills.filter((x) => x !== v) : [...s.speciesSkills, v];
    }),
    "equip-class": (el, c) => c.update((s) => { s.equipClass = el.dataset.value; }),
    "equip-bg": (el, c) => c.update((s) => { s.equipBackground = el.dataset.value; }),
  },

  changes: {
    "bg-tool": (el, c) => c.update((s) => { s.bgToolChoices[+el.dataset.key] = el.value || null; }),
    "species-variant": (el, c) => c.update((s) => { s.speciesVariant = el.value || null; }),
    language: (el, c) => c.update((s) => { s.languages[+el.dataset.key] = el.value || null; }),
  },
};

export { chips };
