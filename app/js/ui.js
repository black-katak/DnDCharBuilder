import { esc, titleCase, truncate } from "./util.js";
import { art } from "./art.js";

// ---------- teks dari data ----------

export function blocks(list, depth = 0) {
  return (list || []).map((b) => {
    if (b.t === "p") return `<p>${esc(b.text)}</p>`;
    if (b.t === "list") return `<ul>${b.items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
    if (b.t === "table") {
      const head = b.head.length ? `<thead><tr>${b.head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead>` : "";
      const rows = b.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("");
      return `<div class="table-wrap"><table>${b.caption ? `<caption>${esc(b.caption)}</caption>` : ""}${head}<tbody>${rows}</tbody></table></div>`;
    }
    if (b.t === "section") {
      const tag = depth === 0 ? "h4" : "h5";
      return `<section class="rule-sec"><${tag}>${esc(b.name)}</${tag}>${blocks(b.blocks, depth + 1)}</section>`;
    }
    return "";
  }).join("");
}

/** Teks panjang dilipat: tampil ringkas, klik untuk membuka. */
export function readMore(list, label = "Baca aturan lengkap") {
  if (!list?.length) return "";
  return `<details class="read-more"><summary>${esc(label)}</summary><div class="rules-text">${blocks(list)}</div></details>`;
}

// ---------- komponen kecil ----------

const TILT = ["tilt-a", "tilt-b", "tilt-c", "tilt-d"];
export const chips = (list) =>
  `<div class="chips">${list.filter(Boolean).map((c, i) => `<span class="chip ${TILT[i % 4]}">${esc(c)}</span>`).join("")}</div>`;

export function badge(state, text) {
  const icon = state === "ok" ? '<span class="tick" aria-hidden="true"></span>' : "";
  return `<span class="badge badge-${state}" role="status">${icon}${esc(text)}</span>`;
}

export function sectionHead(letter, title, status) {
  const need = status?.state === "need";
  return `<div class="sec-head">
    <div class="sec-title">${letter ? `<span class="sec-letter">${esc(letter)}</span>` : ""}
      <h2 class="${need ? "wash" : ""}">${esc(title)}</h2></div>
    ${status ? badge(status.state, status.text) : ""}
  </div>`;
}

export const rule = () => `<div class="printer-rule" aria-hidden="true"><span></span><b>✦</b><span></span></div>`;

export function sourceTag(e, data) {
  const name = data.sources[e.source]?.name || e.source;
  return `<span class="src" title="${esc(name)}">${esc(e.source)}${e.legacy ? " · lama" : ""}</span>`;
}

// ---------- picker: daftar opsi besar dengan pencarian ----------

const registry = {};
const PAGE = 24;
const CORE = new Set(["XPHB", "XDMG"]);
/** Buku inti 2024 dulu, lalu buku lain, konten lama paling akhir; di dalamnya urut abjad. */
const rank = (e) => (CORE.has(e.source) ? 0 : e.legacy ? 2 : 1);
const byRelevance = (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name);

/**
 * cfg: { key, kind, items, selectedId, act, meta(e) -> {summary, chips[]}, detail(e) -> html, data, ui }
 * Kartu terpilih tampil besar di atas; daftar disembunyikan sampai pengguna menekan "Ubah".
 */
export function picker(cfg) {
  registry[cfg.key] = cfg;
  const { key, items, selectedId, ui } = cfg;
  const sel = items.find((x) => x.id === selectedId) || null;
  const open = !sel || ui.open[key];
  let out = sel ? chosenCard(cfg, sel) : "";
  if (open) {
    out += `<div class="picker">
      ${items.length > 9 ? pickerTools(cfg) : ""}
      <div class="picker-list" id="pl-${esc(key)}">${pickerList(key)}</div>
    </div>`;
  }
  return out;
}

function pickerTools(cfg) {
  const { key, items, ui, data } = cfg;
  const sources = [...new Set(items.map((x) => x.source))];
  const opts = sources.map((s) => `<option value="${esc(s)}" ${ui.src[key] === s ? "selected" : ""}>${esc(data.sources[s]?.name || s)}</option>`).join("");
  return `<div class="picker-tools">
    <label class="search"><span class="sr-only">Cari</span>
      <input type="search" placeholder="Cari dari ${items.length} pilihan…" value="${esc(ui.search[key] || "")}"
        data-input="picker-search" data-key="${esc(key)}"></label>
    ${sources.length > 1 ? `<label><span class="sr-only">Sumber buku</span>
      <select data-change="picker-source" data-key="${esc(key)}"><option value="">Semua buku</option>${opts}</select></label>` : ""}
  </div>`;
}

export function pickerList(key) {
  const cfg = registry[key];
  if (!cfg) return "";
  const { items, ui, selectedId } = cfg;
  const q = (ui.search[key] || "").trim().toLowerCase();
  const src = ui.src[key] || "";
  const filtered = items.filter((x) => x.id !== selectedId &&
    (!q || x.name.toLowerCase().includes(q)) && (!src || x.source === src))
    .sort(byRelevance);
  const limit = ui.limit[key] || PAGE;
  if (!filtered.length) return `<p class="empty">Tidak ada yang cocok. Coba kata lain atau buka buku lain di Langkah 0.</p>`;
  const cards = filtered.slice(0, limit).map((e) => optionCard(cfg, e)).join("");
  const more = filtered.length > limit
    ? `<button type="button" class="btn btn-ghost more" data-act="picker-more" data-key="${esc(key)}">Tampilkan ${Math.min(PAGE, filtered.length - limit)} lagi (sisa ${filtered.length - limit})</button>`
    : "";
  return `<div class="grid3">${cards}</div>${more}`;
}

function optionCard(cfg, e) {
  const m = cfg.meta(e);
  return `<div class="card option" role="button" tabindex="0" data-act="${esc(cfg.act)}" data-id="${esc(e.id)}">
    <div class="card-in">
      ${art(cfg.kind, e, "sm")}
      <div class="card-title"><h3>${esc(e.name)}</h3>${sourceTag(e, cfg.data)}</div>
      ${m.summary ? `<p class="muted small">${esc(truncate(m.summary, 110))}</p>` : ""}
      ${chips(m.chips || [])}
    </div>
  </div>`;
}

function chosenCard(cfg, e) {
  const m = cfg.meta(e);
  return `<article class="card chosen">
    <span class="stamp">Dipilih</span>
    <div class="chosen-grid">
      ${art(cfg.kind, e, "lg")}
      <div class="chosen-body">
        <div class="chosen-top">
          <div><h3>${esc(e.name)} ${sourceTag(e, cfg.data)}</h3>
            ${m.summary ? `<p class="muted">${esc(truncate(m.summary, 220))}</p>` : ""}</div>
          <button type="button" class="btn" data-act="picker-toggle" data-key="${esc(cfg.key)}">${cfg.ui.open[cfg.key] ? "Tutup daftar" : "Ubah"}</button>
        </div>
        ${chips(m.chips || [])}
      </div>
    </div>
    ${cfg.detail ? cfg.detail(e) : ""}
  </article>`;
}

/** Kotak pilihan "pilih N dari daftar" (skill, alat, dsb.). */
export function multiPick({ act, key, options, chosen, count, locked = {} }) {
  const full = chosen.length >= count;
  return `<div class="multi" role="group">${options.map((o) => {
    const val = typeof o === "string" ? o : o.value;
    const label = typeof o === "string" ? titleCase(o) : o.label;
    const on = chosen.includes(val);
    const lock = locked[val];
    const disabled = lock || (!on && full);
    return `<button type="button" class="pill ${on ? "on" : ""}" aria-pressed="${on}" ${disabled ? "disabled" : ""}
      data-act="${esc(act)}" data-key="${esc(key)}" data-value="${esc(val)}" ${lock ? `title="${esc(lock)}"` : ""}>
      ${esc(label)}${lock ? ` <small>· ${esc(lock)}</small>` : ""}</button>`;
  }).join("")}</div>`;
}

export function countBadge(have, need, doneText = "Lengkap") {
  if (!need) return null;
  return have >= need ? { state: "ok", text: doneText } : { state: "need", text: `Pilih ${need - have} lagi` };
}
