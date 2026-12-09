/**
 * Memuat bundle data (src/data/dnd2024.json hasil tools/build-data.py).
 * Urutan: file di server lokal -> salinan di IndexedDB browser -> minta pengguna memilih file.
 * Di hosting publik (Netlify) bundle sengaja tidak ikut di-deploy, jadi pengguna memuat
 * file miliknya sendiri sekali; salinannya disimpan hanya di browser itu.
 */
const BUNDLE_URL = "../src/data/dnd2024.json";
const SRD_URL = "./data/srd52.json";
const DB = "dnd-builder";
const STORE = "bundle";

function idb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet() {
  try {
    const db = await idb();
    return await new Promise((resolve) => {
      const r = db.transaction(STORE).objectStore(STORE).get("current");
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export async function saveBundle(json) {
  const db = await idb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(json, "current");
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}

export async function forgetBundle() {
  const db = await idb();
  await new Promise((resolve) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete("current");
    tx.oncomplete = resolve;
    tx.onerror = resolve;
  });
}

export function validateBundle(b) {
  return b && b.meta && b.meta.rules === "2024" && Array.isArray(b.classes) && b.items;
}

/** Kembalikan {bundle, origin} atau null kalau belum ada data sama sekali. */
export async function fetchBundle() {
  try {
    const res = await fetch(BUNDLE_URL, { cache: "no-cache" });
    if (res.ok) {
      const b = await res.json();
      if (validateBundle(b)) return { bundle: b, origin: "server" };
    }
  } catch {
    /* tidak ada file di server: lanjut ke salinan browser */
  }
  const stored = await idbGet();
  if (validateBundle(stored)) return { bundle: stored, origin: "browser" };
  // Cadangan yang ikut di-deploy: hanya konten SRD 5.2 (CC-BY-4.0).
  try {
    const res = await fetch(SRD_URL, { cache: "no-cache" });
    if (res.ok) {
      const b = await res.json();
      if (validateBundle(b)) return { bundle: b, origin: "srd" };
    }
  } catch {
    /* tidak ada data sama sekali */
  }
  return null;
}

const GROUPS = [
  { key: "core", label: "Inti 2024", match: (g) => g === "core" },
  { key: "supplement", label: "Suplemen", match: (g) => g === "supplement" || g === "supplement-alt" },
  { key: "setting", label: "Setting", match: (g) => g === "setting" || g === "setting-alt" },
  { key: "other", label: "Petualangan dan lainnya", match: () => true },
];

/** Bundle + indeks pencarian. */
export function prepare(b) {
  const map = (list) => new Map(list.map((x) => [x.id, x]));
  const allItems = [...b.items.armor, ...b.items.weapons, ...b.items.gear, ...b.items.magic];
  const counts = {};
  const bump = (list) => list.forEach((e) => (counts[e.source] = (counts[e.source] || 0) + 1));
  [b.classes, b.subclasses, b.backgrounds, b.species, b.feats, b.spells, allItems].forEach(bump);
  const groups = GROUPS.map((g) => ({ ...g, sources: [] }));
  for (const [code, src] of Object.entries(b.sources)) {
    const g = groups.find((x) => x.match(src.group));
    g.sources.push({ ...src, code, count: counts[code] || 0 });
  }
  groups.forEach((g) => g.sources.sort((a, c) => (c.count - a.count) || a.name.localeCompare(c.name)));
  return {
    ...b,
    allItems,
    groups: groups.filter((g) => g.sources.length),
    idx: {
      class: map(b.classes),
      subclass: map(b.subclasses),
      background: map(b.backgrounds),
      species: map(b.species),
      feat: map(b.feats),
      spell: map(b.spells),
      item: map(allItems),
    },
    skillAbility: Object.fromEntries(b.skills.map((s) => [s.name.toLowerCase(), s.ability])),
  };
}

/** Filter daftar sesuai buku yang diizinkan di Langkah 0. */
export function visible(s, list) {
  const off = new Set(s.disabledSources);
  return list.filter((e) => !off.has(e.source) && (s.allowLegacy || !e.legacy));
}
