const KEY = "dnd-builder-v2";

export function defaultState() {
  return {
    step: 0,
    // Langkah 0
    disabledSources: [],
    allowLegacy: true,
    hpMethod: "fixed",
    // Langkah 1
    classId: null,
    classSkills: [],
    // Langkah 2
    backgroundId: null,
    bgToolChoices: [],
    speciesId: null,
    speciesVariant: null,
    speciesSize: null,
    speciesSkills: [],
    languages: [null, null],
    equipClass: "A",
    equipBackground: "A",
    // Langkah 3
    scoreMethod: "standard",
    standard: { str: null, dex: null, con: null, int: null, wis: null, cha: null },
    pointbuy: { str: 8, dex: 8, con: 8, int: 8, wis: 8, cha: 8 },
    rolled: { values: [], assign: { str: null, dex: null, con: null, int: null, wis: null, cha: null } },
    bgAbility: { mode: "21", plus2: null, plus1: null, three: [] },
    // Langkah 4
    masteries: [],
    fightingStyle: null,
    cantrips: [],
    spells: [],
    // Langkah 5
    identity: { name: "", player: "", alignment: null, appearance: "", personality: "", notes: "" },
  };
}

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw && typeof raw === "object") return { ...defaultState(), ...raw };
  } catch {
    /* data rusak: mulai baru */
  }
  return defaultState();
}

let state = load();
const listeners = new Set();

export const store = {
  get: () => state,
  /** update(fn): fn menerima salinan state dan boleh mengubahnya langsung. */
  update(fn, opts = {}) {
    const next = structuredClone(state);
    fn(next);
    state = next;
    localStorage.setItem(KEY, JSON.stringify(state));
    listeners.forEach((l) => l(opts));
  },
  replace(next) {
    state = { ...defaultState(), ...next };
    localStorage.setItem(KEY, JSON.stringify(state));
    listeners.forEach((l) => l({}));
  },
  reset() {
    this.replace(defaultState());
  },
  subscribe: (l) => listeners.add(l),
};
