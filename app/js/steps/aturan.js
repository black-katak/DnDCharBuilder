import { esc } from "../util.js";
import { sectionHead, rule, badge } from "../ui.js";

export default {
  id: "aturan",
  short: "Aturan",
  title: "Aturan Meja",
  intro: "Sepakati dengan DM buku mana yang boleh dipakai. Pilihan di sini menyaring semua daftar di langkah berikutnya.",

  render(c) {
    const { s, data } = c;
    const off = new Set(s.disabledSources);
    const groups = data.groups.map((g) => {
      const on = g.sources.filter((x) => !off.has(x.code)).length;
      const pills = g.sources.map((x) => {
        const active = !off.has(x.code);
        return `<button type="button" class="pill book ${active ? "on" : ""}" aria-pressed="${active}"
          data-act="toggle-source" data-value="${esc(x.code)}">
          <span>${esc(x.name)}</span><small>${esc(x.code)} · ${x.count}</small></button>`;
      }).join("");
      return `<div class="book-group">
        <div class="book-group-head"><h3>${esc(g.label)}</h3>
          <span class="muted small">${on} dari ${g.sources.length} aktif</span>
          <span class="spacer"></span>
          <button type="button" class="btn btn-small" data-act="group-sources" data-key="${esc(g.key)}" data-value="on">Semua</button>
          <button type="button" class="btn btn-small" data-act="group-sources" data-key="${esc(g.key)}" data-value="off">Tidak ada</button>
        </div>
        <div class="multi">${pills}</div>
      </div>`;
    }).join("");

    const meta = data.meta;
    return `
      <section class="stack">
        ${sectionHead("A", "Buku yang dipakai", { state: "ok", text: `${Object.keys(data.sources).length - off.size} buku aktif` })}
        <div class="row gap">
          <button type="button" class="btn" data-act="preset-sources" data-value="all">Semua buku</button>
          <button type="button" class="btn" data-act="preset-sources" data-value="core">Hanya inti 2024</button>
        </div>
        ${groups}
      </section>
      ${rule()}
      <section class="stack">
        ${sectionHead("B", "Konten aturan lama", null)}
        <p>Buku terbitan sebelum 2024 ditulis untuk aturan 2014. Kalau diizinkan, kontennya disesuaikan otomatis:
        bonus skor dari spesies diabaikan, subkelas diambil di level 3, dan feat tanpa kategori dianggap General level 4+.</p>
        <div class="row gap">
          <button type="button" class="pill ${s.allowLegacy ? "on" : ""}" aria-pressed="${s.allowLegacy}" data-act="legacy" data-value="1">Izinkan, dengan penyesuaian</button>
          <button type="button" class="pill ${!s.allowLegacy ? "on" : ""}" aria-pressed="${!s.allowLegacy}" data-act="legacy" data-value="0">Hanya konten 2024</button>
        </div>
      </section>
      ${rule()}
      <section class="stack">
        ${sectionHead("C", "Data", null)}
        <p>Data dimuat dari <strong>${c.origin === "server" ? "file di folder proyek" : "salinan di browser ini"}</strong>
          · dibuat ${esc(meta.generatedAt.replace("T", " "))}.</p>
        <div class="row gap wrap">
          ${badge("ok", `${data.classes.length} kelas`)} ${badge("ok", `${data.backgrounds.length} background`)}
          ${badge("ok", `${data.species.length} spesies`)} ${badge("ok", `${data.feats.length} feat`)}
          ${badge("ok", `${data.spells.length} mantra`)} ${badge("ok", `${data.allItems.length} item`)}
          ${meta.spellClassMap === "missing" ? badge("need", "Daftar mantra per kelas belum ada") : ""}
        </div>
        <div class="row gap wrap">
          <label class="btn file-btn">Muat file data lain<input type="file" accept=".json,application/json" data-change="load-bundle-file" hidden></label>
          ${c.origin === "browser" ? `<button type="button" class="btn" data-act="forget-bundle">Hapus data dari browser</button>` : ""}
          <button type="button" class="btn btn-danger" data-act="reset-character">Mulai karakter baru</button>
        </div>
      </section>`;
  },

  actions: {
    "toggle-source": (el, c) => c.update((s) => {
      const code = el.dataset.value;
      s.disabledSources = s.disabledSources.includes(code)
        ? s.disabledSources.filter((x) => x !== code) : [...s.disabledSources, code];
    }),
    "group-sources": (el, c) => c.update((s) => {
      const g = c.data.groups.find((x) => x.key === el.dataset.key);
      const codes = g.sources.map((x) => x.code);
      const rest = s.disabledSources.filter((x) => !codes.includes(x));
      s.disabledSources = el.dataset.value === "on" ? rest : [...rest, ...codes];
    }),
    "preset-sources": (el, c) => c.update((s) => {
      const all = Object.keys(c.data.sources);
      s.disabledSources = el.dataset.value === "all" ? [] : all.filter((x) => !["XPHB", "XDMG", "XMM"].includes(x));
    }),
    legacy: (el, c) => c.update((s) => { s.allowLegacy = el.dataset.value === "1"; }),
  },
};
