import { esc } from "../util.js";
import { sectionHead, rule } from "../ui.js";
import { ALIGNMENTS } from "../rules.js";

const field = (s, key, label, placeholder, area = false) => {
  const v = esc(s.identity[key] || "");
  const attrs = `data-input="identity" data-key="${key}" placeholder="${esc(placeholder)}"`;
  return `<label class="field"><span class="label">${esc(label)}</span>
    ${area ? `<textarea rows="3" ${attrs}>${v}</textarea>` : `<input type="text" value="${v}" ${attrs}>`}</label>`;
};

export default {
  id: "identitas",
  short: "Identitas",
  title: "Identitas",
  intro: "Beri nama, tentukan alignment, dan catat sedikit tentang siapa karakter ini. Semua bisa diubah kapan saja.",

  render(c) {
    const { s } = c;
    const grid = ALIGNMENTS.map((a) => `<button type="button" class="pill align ${s.identity.alignment === a ? "on" : ""}"
      aria-pressed="${s.identity.alignment === a}" data-act="alignment" data-value="${esc(a)}">${esc(a)}</button>`).join("");
    return `
      <section class="stack">
        ${sectionHead("A", "Nama", s.identity.name.trim() ? { state: "ok", text: "Lengkap" } : { state: "need", text: "Perlu diisi" })}
        <div class="grid2">
          ${field(s, "name", "Nama karakter", "Misalnya: Maren Ashgrove")}
          ${field(s, "player", "Nama pemain", "Opsional")}
        </div>
      </section>
      ${rule()}
      <section class="stack">
        ${sectionHead("B", "Alignment", s.identity.alignment ? { state: "ok", text: s.identity.alignment } : null)}
        <div class="align-grid">${grid}</div>
        <button type="button" class="btn btn-ghost" data-act="alignment" data-value="">Belum ditentukan</button>
      </section>
      ${rule()}
      <section class="stack">
        ${sectionHead("C", "Catatan karakter", null)}
        ${field(s, "appearance", "Penampilan", "Tinggi, rambut, bekas luka, pakaian…", true)}
        ${field(s, "personality", "Kepribadian dan tujuan", "Apa yang ia cari? Apa yang ia takuti?", true)}
        ${field(s, "notes", "Catatan lain", "Sekutu, musuh, utang, janji…", true)}
      </section>`;
  },

  actions: {
    alignment: (el, c) => c.update((s) => { s.identity.alignment = el.dataset.value || null; }),
  },
};
