export const ABIL = ["str", "dex", "con", "int", "wis", "cha"];
export const ABIL_NAME = {
  str: "Strength", dex: "Dexterity", con: "Constitution",
  int: "Intelligence", wis: "Wisdom", cha: "Charisma",
};
export const ABIL_SHORT = { str: "STR", dex: "DEX", con: "CON", int: "INT", wis: "WIS", cha: "CHA" };
export const SIZE_NAME = { T: "Tiny", S: "Small", M: "Medium", L: "Large", H: "Huge", G: "Gargantuan" };

const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

export const modOf = (score) => Math.floor((score - 10) / 2);
export const fmtMod = (n) => (n >= 0 ? "+" : "") + n;
export const titleCase = (s) => String(s ?? "").replace(/\b[a-z]/g, (c) => c.toUpperCase());
export const slug = (s) =>
  String(s ?? "").toLowerCase().normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export const plural = (n, word) => `${n} ${word}`;

export function truncate(s, n) {
  s = String(s ?? "");
  return s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s;
}

/** Teks paragraf pertama yang bukan daftar "Label: isi" untuk ringkasan kartu. */
export function firstSentence(blocks) {
  for (const b of blocks || []) {
    if (b.t === "p" && b.text && !/^[A-Z][\w' ]+:/.test(b.text)) return b.text;
    if (b.t === "section") {
      const inner = firstSentence(b.blocks);
      if (inner) return inner;
    }
  }
  return "";
}

export function roll4d6() {
  const dice = Array.from({ length: 4 }, () => 1 + Math.floor(Math.random() * 6));
  dice.sort((a, b) => b - a);
  return { dice, total: dice[0] + dice[1] + dice[2] };
}
