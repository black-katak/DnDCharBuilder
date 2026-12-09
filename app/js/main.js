import { fetchBundle, prepare, saveBundle, forgetBundle, validateBundle } from "./data.js";
import { store } from "./state.js";
import { compute, stepStatus } from "./rules.js";
import { pickerList } from "./ui.js";
import { bannerArt } from "./art.js";
import { sheetPanel } from "./sheet-panel.js";
import { esc, fmtMod } from "./util.js";
import aturan from "./steps/aturan.js";
import kelas from "./steps/kelas.js";
import asalUsul from "./steps/asal-usul.js";
import skor from "./steps/skor.js";
import fitur, { renderSpellList } from "./steps/fitur.js";
import identitas from "./steps/identitas.js";
import lembar from "./steps/lembar.js";

const STEPS = [aturan, kelas, asalUsul, skor, fitur, identitas, lembar];
const root = document.getElementById("app");
const ui = { open: {}, search: {}, src: {}, limit: {}, sheetOpen: false };
let data = null;
let origin = "server";

const FINIAL_L = `<svg class="finial" width="32" height="56" viewBox="0 0 32 56" aria-hidden="true"><rect x="2" y="18" width="6" height="20" rx="2"/><rect x="8" y="12" width="10" height="32" rx="2"/><rect x="18" y="16" width="14" height="24"/></svg>`;
const FINIAL_R = `<svg class="finial" width="32" height="56" viewBox="0 0 32 56" aria-hidden="true"><rect x="0" y="16" width="14" height="24"/><rect x="14" y="12" width="10" height="32" rx="2"/><rect x="24" y="18" width="6" height="20" rx="2"/></svg>`;
const DECKLE = (flip) => `<svg class="deckle ${flip ? "flip" : ""}" viewBox="0 0 720 10" preserveAspectRatio="none" aria-hidden="true"><path class="fill" d="M0 0H720V6L705 9L690 5L672 8L650 4L630 9L608 5L586 8L560 4L538 9L512 5L488 8L460 4L435 9L410 5L385 8L360 4L335 9L310 5L285 8L260 4L235 9L210 5L185 8L160 4L135 9L110 5L85 8L60 4L35 9L15 5L0 8V0Z"/><path class="edge" d="M0 8L15 5L35 9L60 4L85 8L110 5L135 9L160 4L185 8L210 5L235 9L260 4L285 8L310 5L335 9L360 4L385 8L410 5L435 9L460 4L488 8L512 5L538 9L560 4L586 8L608 5L630 9L650 4L672 8L690 5L705 9L720 6"/></svg>`;

function ctx() {
  const s = store.get();
  return { s, data, ui, origin, d: compute(s, data), update: store.update, rerender: render };
}

// ---------------------------------------------------------------- render

function seals(c) {
  return STEPS.map((st, i) => {
    const current = c.s.step === i;
    const status = i < 6 ? stepStatus(st.id, c.s, c.d) : "todo";
    const mark = current ? `<span class="seal current">${i < 6 ? i : "✦"}</span>`
      : status === "done" ? `<span class="seal done"><span class="tick"></span></span>`
        : `<span class="seal">${i < 6 ? i : "✦"}</span>`;
    return `<button type="button" class="seal-btn" data-act="go-step" data-value="${i}" ${current ? 'aria-current="step"' : ""}>
      ${mark}<span class="seal-label">${i < 6 ? `${i} · ` : ""}${esc(st.short)}</span></button>`;
  }).join("");
}

function footer(c) {
  const { s, d } = c;
  const i = s.step;
  const nextLabel = i === 5 ? "Lihat lembar" : i === 6 ? "" : "Lanjut";
  return `
    <div class="stamps">
      <div class="stamp-box"><span class="label">Armor Class</span><strong class="num">${d.ac.value}</strong></div>
      <div class="stamp-box"><span class="label">HP</span><strong class="num">${d.hp ?? "–"}</strong></div>
      <div class="stamp-box"><span class="label">Speed</span><strong class="num">${d.speed ? `${d.speed} ft.` : "–"}</strong></div>
      <div class="stamp-box hide-sm"><span class="label">Init</span><strong class="num">${fmtMod(d.initiative)}</strong></div>
    </div>
    <div class="nav-btns">
      <button type="button" class="btn show-sm" data-act="toggle-sheet" aria-expanded="${ui.sheetOpen}">Lembar</button>
      <button type="button" class="btn" data-act="prev" ${i === 0 ? "disabled" : ""}>Kembali</button>
      ${nextLabel ? `<button type="button" class="btn btn-primary" data-act="next">${nextLabel}</button>` : ""}
    </div>`;
}

function stepHeader(st, i) {
  const label = i === 0 ? "Persiapan" : i === 6 ? "Hasil" : `Langkah ${i} dari 5`;
  return `<header class="step-head">
    <span class="label">${label} · Aturan D&amp;D 2024</span>
    <h1>${esc(st.title)}</h1>
    <p class="muted">${esc(st.intro)}</p>
  </header>`;
}

function notice() {
  if (origin !== "srd") return "";
  return `<div class="notice no-print">Kamu memakai data <strong>SRD 5.2</strong> bawaan (aturan dasar resmi yang boleh disebarkan).
    Untuk buku lain, muat file data milikmu di <button type="button" class="link" data-act="go-step" data-value="0">Langkah 0</button>.</div>`;
}

function render() {
  const c = ctx();
  const st = STEPS[c.s.step];
  const focus = rememberFocus();
  root.innerHTML = `
    <div class="page ${ui.sheetOpen ? "sheet-open" : ""}">
      <div class="scroll-col">
        <header class="roller top no-print">
          <div class="roller-line">${FINIAL_L}<nav class="roller-bar" aria-label="Langkah"><div class="seals">${seals(c)}</div></nav>${FINIAL_R}</div>
          ${DECKLE(false)}
        </header>
        <main class="paper" id="paper">
          ${notice()}
          ${st.id !== "lembar" ? bannerArt(st.id) : ""}
          ${stepHeader(st, c.s.step)}
          ${st.render(c)}
          <p class="credit">Memuat materi dari System Reference Document 5.2 oleh Wizards of the Coast LLC, berlisensi CC-BY-4.0.</p>
        </main>
        <footer class="roller bottom no-print">
          ${DECKLE(true)}
          <div class="roller-line">${FINIAL_L}<div class="roller-bar" id="footer-bar">${footer(c)}</div>${FINIAL_R}</div>
        </footer>
      </div>
      <aside class="sheet-panel no-print" id="sheet-panel" aria-label="Lembar karakter">${sheetPanel(c)}</aside>
    </div>`;
  restoreFocus(focus);
}

/** Render ringan saat mengetik: hanya panel, footer, dan segel. */
function renderLight() {
  const c = ctx();
  const panel = document.getElementById("sheet-panel");
  const bar = document.getElementById("footer-bar");
  const sealBox = document.querySelector(".seals");
  if (panel) panel.innerHTML = sheetPanel(c);
  if (bar) bar.innerHTML = footer(c);
  if (sealBox) sealBox.innerHTML = seals(c);
}

const FOCUS_KEYS = ["act", "change", "input", "key", "value", "id"];
function rememberFocus() {
  const el = document.activeElement;
  if (!el || el === document.body) return null;
  const sel = FOCUS_KEYS.filter((k) => el.dataset?.[k] != null).map((k) => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join("");
  return sel ? { sel, start: el.selectionStart } : null;
}
function restoreFocus(f) {
  if (!f) return;
  const el = document.querySelector(f.sel);
  if (!el) return;
  el.focus({ preventScroll: true });
  if (f.start != null && el.setSelectionRange) el.setSelectionRange(f.start, f.start);
}

// ---------------------------------------------------------------- aksi

function goStep(i) {
  store.update((s) => { s.step = Math.max(0, Math.min(STEPS.length - 1, i)); });
  ui.sheetOpen = false;
  window.scrollTo({ top: 0 });
}

const ACTIONS = {
  "go-step": (el) => goStep(+el.dataset.value),
  next: () => goStep(store.get().step + 1),
  prev: () => goStep(store.get().step - 1),
  "toggle-sheet": () => { ui.sheetOpen = !ui.sheetOpen; render(); },
  "picker-toggle": (el) => { ui.open[el.dataset.key] = !ui.open[el.dataset.key]; render(); },
  "picker-more": (el) => {
    const k = el.dataset.key;
    ui.limit[k] = (ui.limit[k] || 24) + 24;
    const box = document.getElementById(`pl-${k}`);
    if (box) box.innerHTML = pickerList(k);
  },
  "reset-character": () => {
    if (confirm("Hapus karakter ini dan mulai dari awal? Pengaturan buku ikut kembali ke bawaan.")) {
      store.reset();
      window.scrollTo({ top: 0 });
    }
  },
  "forget-bundle": async () => {
    if (!confirm("Hapus salinan data dari browser ini? Kamu perlu memuat file datanya lagi nanti.")) return;
    await forgetBundle();
    location.reload();
  },
};
const CHANGES = {
  "picker-source": (el) => {
    ui.src[el.dataset.key] = el.value;
    const box = document.getElementById(`pl-${el.dataset.key}`);
    if (box) box.innerHTML = pickerList(el.dataset.key);
  },
  "load-bundle-file": (el) => loadFile(el.files?.[0]),
  "import-character": async (el) => {
    const f = el.files?.[0];
    if (!f) return;
    try {
      const json = JSON.parse(await f.text());
      if (json.app !== "dnd-builder" || !json.character) throw new Error("bukan file karakter");
      store.replace(json.character);
    } catch (e) {
      alert(`File tidak bisa dibuka: ${e.message}`);
    }
  },
};
const INPUTS = {
  "picker-search": (el) => {
    ui.search[el.dataset.key] = el.value;
    ui.limit[el.dataset.key] = 0;
    const box = document.getElementById(`pl-${el.dataset.key}`);
    if (box) box.innerHTML = pickerList(el.dataset.key);
  },
  "spell-search": (el) => {
    ui.search[el.dataset.key] = el.value;
    const box = document.getElementById(`sl-${el.dataset.key}`);
    if (box) box.innerHTML = renderSpellList(ctx(), el.dataset.key);
  },
  identity: (el) => store.update((s) => { s.identity[el.dataset.key] = el.value; }, { light: true }),
};
for (const st of STEPS) {
  Object.assign(ACTIONS, st.actions || {});
  Object.assign(CHANGES, st.changes || {});
}

function bindEvents() {
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (!el || el.disabled) return;
    const fn = ACTIONS[el.dataset.act];
    if (!fn) return;
    e.preventDefault();
    fn(el, ctx(), e);
  });
  document.addEventListener("keydown", (e) => {
    const el = e.target.closest?.('[role="button"][data-act]');
    if (el && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      el.click();
    }
  });
  document.addEventListener("change", (e) => {
    const el = e.target.closest("[data-change]");
    const fn = el && CHANGES[el.dataset.change];
    if (fn) fn(el, ctx(), e);
  });
  document.addEventListener("input", (e) => {
    const el = e.target.closest("[data-input]");
    const fn = el && INPUTS[el.dataset.input];
    if (fn) fn(el, ctx(), e);
  });
  store.subscribe((opts) => (opts.light ? renderLight() : render()));
}

// ---------------------------------------------------------------- mulai

async function loadFile(file) {
  if (!file) return;
  try {
    const json = JSON.parse(await file.text());
    if (!validateBundle(json)) throw new Error("ini bukan dnd2024.json hasil tools/build-data.py");
    await saveBundle(json);
    location.reload();
  } catch (e) {
    alert(`Data tidak bisa dimuat: ${e.message}`);
  }
}

function loaderScreen(message) {
  root.innerHTML = `<div class="loader paper">
    <h1>Muat data karakter</h1>
    <p>${esc(message)}</p>
    <p>Pilih file <code>dnd2024.json</code> hasil <code>tools/build-data.py</code>. File hanya disimpan di browser ini dan tidak dikirim ke mana pun.</p>
    <label class="btn btn-primary file-btn">Pilih file data<input type="file" accept=".json,application/json" hidden></label>
  </div>`;
  root.querySelector("input").addEventListener("change", (e) => loadFile(e.target.files?.[0]));
}

async function boot() {
  root.innerHTML = `<p class="booting">Membuka gulungan…</p>`;
  const res = await fetchBundle();
  if (!res) {
    loaderScreen("Belum ada data di browser ini.");
    return;
  }
  data = prepare(res.bundle);
  origin = res.origin;
  bindEvents();
  render();
}

boot().catch((e) => loaderScreen(`Terjadi kesalahan saat memuat: ${e.message}`));
