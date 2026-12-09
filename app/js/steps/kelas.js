import { ABIL_SHORT, ABIL_NAME, esc, titleCase } from "../util.js";
import { picker, sectionHead, rule, readMore, multiPick, countBadge } from "../ui.js";
import { visible } from "../data.js";

export const primaryText = (c) =>
  (c.primaryAbility || []).map((g) => g.map((a) => ABIL_SHORT[a]).join(" & ")).join(" atau ");

export function classMeta(cls) {
  const caster = cls.spellcastingAbility ? `Perapal (${ABIL_SHORT[cls.spellcastingAbility]})` : "Tanpa sihir di level 1";
  return {
    summary: `Hit Die d${cls.hitDie} · kemampuan utama ${primaryText(cls)} · saving throw ${cls.savingThrows.map((a) => ABIL_SHORT[a]).join(" & ")}`,
    chips: [`d${cls.hitDie}`, primaryText(cls), caster],
  };
}

function skillOptions(cls, data) {
  const ch = cls.proficiencies.skillChoices?.[0];
  if (!ch) return [];
  return ch.from === "any" ? data.skills.map((s) => s.name.toLowerCase()) : ch.from;
}

function detail(c, cls) {
  const { s, d, data } = c;
  const need = d.counts.classSkills;
  const bgSkills = new Set(d.bg?.proficiencies.skills || []);
  const locked = Object.fromEntries([...bgSkills].map((k) => [k, "dari Background"]));
  const prof = cls.proficiencies;
  const rows = [
    ["Saving throw", cls.savingThrows.map((a) => ABIL_NAME[a]).join(", ")],
    ["Armor", prof.armor.map(titleCase).join(", ") || "Tidak ada"],
    ["Senjata", prof.weapons.map(titleCase).join(", ") || "Tidak ada"],
    ["Alat", prof.tools.join(", ") || "Tidak ada"],
  ];
  const sub = cls.subclassIds.length;
  return `
    <dl class="facts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join("")}</dl>
    <div class="stack-sm">
      ${sectionHead("", `Skill kelas`, countBadge(s.classSkills.length, need))}
      <p class="muted small">Pilih ${need} skill. Skill yang sudah didapat dari Background tidak bisa dipilih dua kali.</p>
      ${multiPick({ act: "class-skill", key: "class", options: skillOptions(cls, data), chosen: s.classSkills, count: need, locked })}
    </div>
    <div class="stack-sm">
      <h4 class="label">Fitur level 1</h4>
      ${d.level1Features.map((f) => readMore(f.blocks, f.name)).join("")}
      <p class="muted small">${esc(cls.subclassTitle)} dipilih di level ${cls.subclassLevel} · ${sub} pilihan dari buku yang aktif.</p>
    </div>`;
}

export default {
  id: "kelas",
  short: "Kelas",
  title: "Kelas",
  intro: "Kelas menentukan Hit Die, saving throw, senjata dan armor yang dikuasai, serta fitur yang didapat setiap naik level.",

  render(c) {
    const { s, data, ui } = c;
    const items = visible(s, data.classes);
    return `<section class="stack">
      ${sectionHead("", "Pilih kelas", c.d.cls ? { state: "ok", text: c.d.cls.name } : { state: "need", text: "Perlu dipilih" })}
      ${picker({ key: "class", kind: "class", items, selectedId: s.classId, act: "pick-class", data, ui,
        meta: classMeta, detail: (e) => detail(c, e) })}
    </section>
    ${rule()}
    <p class="muted small">Belum yakin? Kelas dengan kemampuan utama STR atau CON cocok untuk garis depan;
      INT, WIS, atau CHA berarti sihir menjadi andalan.</p>`;
  },

  actions: {
    "pick-class": (el, c) => c.update((s) => {
      if (s.classId !== el.dataset.id) {
        s.classId = el.dataset.id;
        s.classSkills = [];
        s.masteries = [];
        s.cantrips = [];
        s.spells = [];
        s.fightingStyle = null;
        s.equipClass = "A";
      }
      c.ui.open.class = false;
    }),
    "class-skill": (el, c) => c.update((s) => {
      const v = el.dataset.value;
      s.classSkills = s.classSkills.includes(v) ? s.classSkills.filter((x) => x !== v) : [...s.classSkills, v];
    }),
  },
};

