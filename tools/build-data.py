"""Bangun bundle data D&D 2024 dari folder JSON berformat 5etools.

Pakai:
    python -I tools/build-data.py --input "C:/Users/USER/Downloads/dnd_clean_data" --out src/data/dnd2024.json

Alur (detail di docs/data-pipeline.md):
    1. load      baca semua *.json, kelompokkan per jenis
    2. resolve   terapkan _copy/_mod (konten turunan, kelas reskin)
    3. dedupe    buang versi lama yang punya reprint di data
    4. normalize ubah ke skema types/dnd.ts, bersihkan tag {@...}
    5. link      sambungkan fitur ke kelas/subkelas, mantra ke kelas
    6. write     tulis bundle + laporan
Hanya pustaka standar Python.
"""
import argparse
import copy
import datetime
import json
import os
import re
import sys

# ---------------------------------------------------------------- konstanta

ABIL = {"str": "Strength", "dex": "Dexterity", "con": "Constitution",
        "int": "Intelligence", "wis": "Wisdom", "cha": "Charisma"}
SCHOOL = {"A": "Abjuration", "C": "Conjuration", "D": "Divination", "E": "Enchantment",
          "V": "Evocation", "I": "Illusion", "N": "Necromancy", "T": "Transmutation", "P": "Psionic"}
DMG = {"A": "acid", "B": "bludgeoning", "C": "cold", "F": "fire", "O": "force", "L": "lightning",
       "N": "necrotic", "P": "piercing", "I": "poison", "Y": "psychic", "R": "radiant",
       "S": "slashing", "T": "thunder"}
PROP_FALLBACK = {"A": "Ammunition", "AF": "Ammunition (Futuristic)", "BF": "Burst Fire", "F": "Finesse",
                 "H": "Heavy", "L": "Light", "LD": "Loading", "R": "Reach", "RLD": "Reload",
                 "S": "Special", "T": "Thrown", "2H": "Two-Handed", "V": "Versatile", "Vst": "Vestige"}
FEAT_CAT = {"O": "Origin", "G": "General", "FS": "Fighting Style", "FS:P": "Fighting Style",
            "FS:R": "Fighting Style", "EB": "Epic Boon", "D": "Dragonmark", "DG": "Dark Gift"}
ARMOR_TYPES = {"LA": "light", "MA": "medium", "HA": "heavy", "S": "shield"}
WEAPON_TYPES = {"M": False, "R": True}  # kode -> ranged?
NON_MAGIC_RARITY = {None, "none", "unknown"}
# Properti yang tidak ikut diwarisi lewat _copy (mengikuti perilaku 5etools).
COPY_SKIP = {"name", "source", "page", "srd", "srd52", "basicRules", "basicRules2024", "reprintedAs",
             "otherSources", "additionalSources", "hasFluff", "hasFluffImages", "_versions", "_copy"}
# Kunci yang dipakai untuk mencocokkan target _copy.
COPY_KEYS = ("name", "source", "className", "classSource", "level", "shortName",
             "subclassShortName", "subclassSource", "raceName", "raceSource")

ANY_KIND = {"anyGamingSet": "gaming set", "anyArtisansTool": "artisan's tools",
            "anyMusicalInstrument": "musical instrument", "anyStandard": "standard language",
            "anyExotic": "rare language", "anyTool": "tool", "anySkill": "skill",
            "anyWeapon": "weapon", "anyArmor": "armor"}
WARN = []
DROPPED_BASE = {}


def warn(msg):
    if len(WARN) < 500:
        WARN.append(msg)


def uid(name, source):
    return f"{name}|{source}".lower()


def lst(x):
    if x is None:
        return []
    return x if isinstance(x, list) else [x]


# ---------------------------------------------------------------- 1. load

ENTITY_KEYS = ["class", "subclass", "classFeature", "subclassFeature", "race", "subrace",
               "background", "feat", "spell", "item", "baseitem", "itemGroup", "magicvariant",
               "itemProperty", "itemType", "itemMastery", "optionalfeature", "language",
               "skill", "book", "condition"]


def load_all(root):
    raw = {k: [] for k in ENTITY_KEYS}
    lookup = None
    for d, _, files in os.walk(root):
        for f in sorted(files):
            if not f.endswith(".json"):
                continue
            path = os.path.join(d, f)
            with open(path, encoding="utf-8") as fh:
                data = json.load(fh)
            rel = os.path.relpath(path, root).replace("\\", "/")
            # Peta mantra -> kelas (format 5etools spells/sources.json atau gendata lookup).
            if rel in ("spells/sources.json", "generated/gendata-spell-source-lookup.json",
                       "gendata-spell-source-lookup.json"):
                lookup = data
                continue
            if not isinstance(data, dict):
                continue
            for k in ENTITY_KEYS:
                for e in lst(data.get(k)):
                    if isinstance(e, dict):
                        raw[k].append(e)
    return raw, lookup


# ---------------------------------------------------------------- 2. resolve _copy

def _eq(a, b):
    if a is None or b is None:
        return a == b
    return str(a).lower() == str(b).lower()


def find_target(items, ref):
    keys = [k for k in COPY_KEYS if k in ref]
    for e in items:
        if all(_eq(e.get(k), ref[k]) for k in keys):
            return e
    return None


def replace_txt(o, rule):
    flags = re.I if "i" in rule.get("flags", "") else 0
    try:
        pat = re.compile(rule["replace"], flags)
    except re.error:
        return o
    if isinstance(o, str):
        return pat.sub(rule.get("with", ""), o)
    if isinstance(o, list):
        return [replace_txt(x, rule) for x in o]
    if isinstance(o, dict):
        return {k: (replace_txt(v, rule) if k in ("entries", "items", "entry", "headerEntries") or isinstance(v, str) and k == "entry" else v)
                for k, v in o.items()}
    return o


def _match_name(entry, name):
    if isinstance(name, dict) and "regex" in name:
        text = entry if isinstance(entry, str) else (entry.get("name", "") if isinstance(entry, dict) else "")
        try:
            return bool(re.search(name["regex"], text, re.I if "i" in name.get("flags", "") else 0))
        except re.error:
            return False
    if isinstance(entry, str):
        return entry == name
    return isinstance(entry, dict) and entry.get("name") == name


def apply_mod(obj, mod):
    for prop, rules in mod.items():
        for m in lst(rules):
            if m == "remove":
                obj.pop(prop, None)
                continue
            if not isinstance(m, dict):
                continue
            mode = m.get("mode")
            if mode == "setProp":
                path = m.get("prop", "").split(".")
                cur = obj
                for p in path[:-1]:
                    cur = cur.setdefault(p, {})
                if path and path[-1]:
                    cur[path[-1]] = copy.deepcopy(m.get("value"))
                continue
            if mode == "replaceTxt":
                targets = ["entries", "headerEntries", "footerEntries"] if prop == "*" else [prop]
                for t in targets:
                    if t in obj:
                        obj[t] = replace_txt(obj[t], m)
                continue
            if prop == "*":
                warn(f"_mod '*' mode {mode} tidak didukung")
                continue
            arr = obj.get(prop)
            arr = list(arr) if isinstance(arr, list) else ([] if arr is None else [arr])
            items = copy.deepcopy(lst(m.get("items")))
            if mode == "appendArr":
                arr.extend(items)
            elif mode == "prependArr":
                arr[:0] = items
            elif mode == "appendIfNotExistsArr":
                for it in items:
                    if it not in arr:
                        arr.append(it)
            elif mode == "insertArr":
                idx = m.get("index", len(arr))
                arr[idx:idx] = items
            elif mode == "replaceArr":
                rep = m.get("replace")
                if isinstance(rep, dict) and "index" in rep:
                    i = rep["index"]
                    if 0 <= i < len(arr):
                        arr[i:i + 1] = items
                else:
                    for i, e in enumerate(arr):
                        if _match_name(e, rep):
                            arr[i:i + 1] = items
                            break
                    else:
                        warn(f"replaceArr: '{rep}' tidak ditemukan di {prop}")
            elif mode == "removeArr":
                names = lst(m.get("names")) or lst(m.get("items"))
                arr = [e for e in arr if not any(_match_name(e, n) or e == n for n in names)]
            else:
                warn(f"_mod mode '{mode}' tidak didukung")
                continue
            obj[prop] = arr


def resolve_copies(raw):
    for kind, items in raw.items():
        done = {}

        def resolve(e, depth=0):
            if "_copy" not in e:
                return e
            key = id(e)
            if key in done:
                return done[key]
            ref = e["_copy"]
            base = find_target(items, ref)
            if base is not None and "_copy" in base:
                base = resolve(base, depth + 1)
            if base is None or depth > 8:
                warn(f"_copy {kind}: target {ref.get('name')}|{ref.get('source')} tidak ada, {e.get('name')}|{e.get('source')} dibuang")
                out = None
            else:
                preserve = ref.get("_preserve") or {}
                out = {k: copy.deepcopy(v) for k, v in base.items() if k not in COPY_SKIP or k in preserve}
                for k, v in e.items():
                    if k != "_copy":
                        out[k] = copy.deepcopy(v)
                if ref.get("_mod"):
                    apply_mod(out, ref["_mod"])
                out["_copiedFrom"] = uid(base.get("name", ""), base.get("source", ""))
            done[key] = out
            return out

        resolved = [resolve(e) for e in items]
        raw[kind] = [e for e in resolved if e is not None]
        if len(resolved) != len(raw[kind]):
            DROPPED_BASE[kind] = len(resolved) - len(raw[kind])


# ---------------------------------------------------------------- 3. dedupe

def reprint_ids(e):
    out = []
    for r in lst(e.get("reprintedAs")):
        u = r.get("uid") if isinstance(r, dict) else r
        if isinstance(u, str):
            name, _, src = u.partition("|")
            out.append(uid(name, src or "phb"))
    return out


def dedupe(raw, kind, report):
    items = raw[kind]
    have = {uid(e.get("name", ""), e.get("source", "")) for e in items}
    kept = []
    for e in items:
        if any(r in have for r in reprint_ids(e)):
            report.setdefault("droppedReprints", 0)
            report["droppedReprints"] += 1
            continue
        kept.append(e)
    raw[kind] = kept


# ---------------------------------------------------------------- 4a. teks

TAG_RE = re.compile(r"\{@(\w+)(?:\s([^{}]*))?\}")
FIRST_PART = {"b", "bold", "i", "italic", "u", "underline", "s", "strike", "note", "code", "sup", "sub",
              "kbd", "highlight", "color", "style", "font", "filter", "5etools", "book", "adventure",
              "quickref", "link", "footnote", "help", "area", "homebrew", "loader"}
ACT = {"actSaveFail": "Failure:", "actSaveSuccess": "Success:", "actSaveSuccessOrFail": "Failure or Success:",
       "actTrigger": "Trigger:", "actResponse": "Response:", "h": "Hit:", "m": "Miss:", "hom": "Hit or Miss:"}
ATK = {"m": "Melee Attack Roll:", "r": "Ranged Attack Roll:", "mw": "Melee Weapon Attack:",
       "rw": "Ranged Weapon Attack:", "ms": "Melee Spell Attack:", "rs": "Ranged Spell Attack:",
       "mw,rw": "Melee or Ranged Weapon Attack:", "m,r": "Melee or Ranged Attack Roll:"}


def _tag(match):
    tag, body = match.group(1), match.group(2) or ""
    parts = body.split("|")
    p0 = parts[0].strip()
    if tag in ACT:
        return ACT[tag]
    if tag in FIRST_PART:
        return p0
    if tag == "dc":
        return f"DC {p0}"
    if tag in ("hit", "d20"):
        return p0 if p0[:1] in "+-" else f"+{p0}"
    if tag == "chance":
        return parts[1] if len(parts) > 1 and parts[1] else f"{p0}%"
    if tag == "recharge":
        return f"(Recharge {p0}-6)" if p0 and p0 != "6" else "(Recharge 6)"
    if tag in ("scaledamage", "scaledice"):
        if len(parts) > 3 and parts[3]:
            return parts[3]
        return parts[2] if len(parts) > 2 else p0
    if tag in ("damage", "dice", "autodice"):
        return parts[1] if len(parts) > 1 and parts[1] else p0
    if tag == "atk" or tag == "atkr":
        return ATK.get(p0, "Attack:")
    if tag == "actSave":
        return f"{ABIL.get(p0, p0.title())} Saving Throw:"
    # Tag referensi: {@tag Nama|Sumber|Teks tampilan|...}
    shown = parts[2] if len(parts) > 2 and parts[2] else p0
    return re.sub(r"\s*\[[^\]]*\]$", "", shown)


def clean(s):
    if not isinstance(s, str):
        return ""
    prev = None
    while prev != s:
        prev = s
        s = TAG_RE.sub(_tag, s)
    return s.strip()


class Renderer:
    """Ubah 'entries' 5etools jadi Block[] (lihat types/dnd.ts)."""

    def __init__(self, ctx):
        self.ctx = ctx  # akses ke indeks fitur untuk refClassFeature dst.

    def flat(self, e, depth=0):
        if isinstance(e, str):
            return clean(e)
        if isinstance(e, (int, float)):
            return str(e)
        if not isinstance(e, dict) or depth > 8:
            return ""
        t = e.get("type")
        if t == "cell":
            r = e.get("roll") or {}
            if "exact" in r:
                return str(r["exact"])
            if "min" in r:
                return f"{r['min']}-{r['max']}"
            return self.flat(e.get("entry"), depth + 1)
        name = clean(e.get("name", ""))
        body = []
        if "entry" in e:
            body.append(self.flat(e["entry"], depth + 1))
        for x in lst(e.get("entries")) + lst(e.get("items")):
            body.append(self.flat(x, depth + 1))
        text = " ".join(b for b in body if b)
        if name and text:
            return f"{name}. {text}"
        return name or text

    def blocks(self, entries, depth=0):
        out = []
        for e in lst(entries):
            out.extend(self.block(e, depth))
        return out

    def block(self, e, depth=0):
        if depth > 10:
            return []
        if isinstance(e, str):
            txt = clean(e)
            return [{"t": "p", "text": txt}] if txt else []
        if not isinstance(e, dict):
            return []
        t = e.get("type", "entries")
        if t == "list":
            return [{"t": "list", "items": [self.flat(x) for x in lst(e.get("items"))]}]
        if t == "table":
            head = [self.flat(c) for c in lst(e.get("colLabels"))]
            rows = [[self.flat(c) for c in lst(r.get("row") if isinstance(r, dict) else r)] for r in lst(e.get("rows"))]
            b = {"t": "table", "head": head, "rows": rows}
            if e.get("caption"):
                b["caption"] = clean(e["caption"])
            return [b]
        if t in ("refClassFeature", "refSubclassFeature", "refOptionalfeature"):
            feat = self.ctx.ref_feature(t, e)
            if feat is None:
                return []
            return [{"t": "section", "name": clean(feat.get("name", "")),
                     "blocks": self.blocks(feat.get("entries"), depth + 1)}]
        if t in ("abilityDc", "abilityAttackMod"):
            ab = " / ".join(ABIL.get(a, a) for a in lst(e.get("attributes")))
            label = "save DC = 8 +" if t == "abilityDc" else "attack modifier ="
            return [{"t": "p", "text": f"{clean(e.get('name', 'Spell'))} {label} your Proficiency Bonus + your {ab} modifier"}]
        if t in ("image", "hr", "gallery", "statblock", "statblockInline", "flowchart", "spellcasting"):
            if t.startswith("statblock") and e.get("name"):
                return [{"t": "p", "text": f"(Stat block: {clean(e['name'])})"}]
            return []
        if t in ("item", "itemSub", "itemSpell"):
            return [{"t": "p", "text": self.flat(e)}]
        if t in ("inline", "inlineBlock"):
            return [{"t": "p", "text": " ".join(self.flat(x) for x in lst(e.get("entries")))}]
        if t == "quote":
            body = self.blocks(e.get("entries"), depth + 1)
            if e.get("by"):
                body.append({"t": "p", "text": f"- {clean(e['by'])}"})
            return body
        # entries, section, inset, insetReadaloud, variant, variantInner, variantSub, options, ...
        inner = self.blocks(e.get("entries") or e.get("items") or lst(e.get("entry")), depth + 1)
        if e.get("name"):
            return [{"t": "section", "name": clean(e["name"]), "blocks": inner}]
        return inner


# ---------------------------------------------------------------- 4b. normalisasi

def common(e, books):
    src = e.get("source", "")
    out = {"id": uid(e.get("name", ""), src), "name": e.get("name", ""), "source": src}
    if e.get("page"):
        out["page"] = e["page"]
    if e.get("srd52"):
        out["srd52"] = True
    if is_legacy(e, books):
        out["legacy"] = True
    return out


def is_legacy(e, books):
    ed = e.get("edition")
    if ed == "classic":
        return True
    if ed == "one":
        return False
    pub = (books.get(e.get("source", "")) or {}).get("published")
    return bool(pub and pub < "2024-09-01")


def choices_from(entries, key_map=None):
    """5etools proficiency list -> (fixed, choices)."""
    fixed, choices = [], []
    for block in lst(entries):
        if isinstance(block, str):
            fixed.append(clean(block))
            continue
        if not isinstance(block, dict):
            continue
        for k, v in block.items():
            if k == "choose":
                choices.append({"count": v.get("count", 1), "from": [clean(x) for x in v.get("from", [])]})
            elif k == "any" or k.startswith("any"):
                ch = {"count": v if isinstance(v, int) else 1, "from": "any"}
                kind = ANY_KIND.get(k)
                if kind:
                    ch["kind"] = kind
                choices.append(ch)
            elif v is True:
                fixed.append(k.split("|")[0])
    return fixed, choices


def proficiencies(e):
    sk, skc = choices_from(e.get("skillProficiencies"))
    tl, tlc = choices_from(e.get("toolProficiencies"))
    lg, lgc = choices_from(e.get("languageProficiencies"))
    ar, _ = choices_from(e.get("armorProficiencies"))
    wp, _ = choices_from(e.get("weaponProficiencies"))
    return {"skills": sk, "skillChoices": skc, "tools": tl, "toolChoices": tlc,
            "languages": lg, "languageChoices": lgc, "armor": ar, "weapons": wp}


def class_proficiencies(sp):
    sp = sp or {}
    sk, skc = choices_from(sp.get("skills"))
    tl, tlc = choices_from(sp.get("tools"))
    return {"skills": sk, "skillChoices": skc, "tools": [x for x in tl if x], "toolChoices": tlc,
            "languages": [], "languageChoices": [],
            "armor": [clean(a) if isinstance(a, str) else a.get("proficiency", "") for a in lst(sp.get("armor"))],
            "weapons": [clean(w) if isinstance(w, str) else w.get("proficiency", "") for w in lst(sp.get("weapons"))]}


class Ctx:
    def __init__(self, raw, books):
        self.raw, self.books = raw, books
        self.cf = {}
        for f in raw["classFeature"]:
            self.cf[(f["name"].lower(), f.get("className", "").lower(), (f.get("classSource") or "phb").lower(),
                     int(f.get("level", 0)), f.get("source", "").lower())] = f
        self.scf = {}
        for f in raw["subclassFeature"]:
            self.scf[(f["name"].lower(), f.get("className", "").lower(), (f.get("classSource") or "phb").lower(),
                      f.get("subclassShortName", "").lower(), (f.get("subclassSource") or "phb").lower(),
                      int(f.get("level", 0)), f.get("source", "").lower())] = f
        self.of = {uid(o["name"], o["source"]): o for o in raw["optionalfeature"]}
        names = {}
        for k in ("item", "baseitem", "itemGroup"):
            for it in raw[k]:
                names[uid(it["name"], it["source"])] = it["name"]
        self.item_names = names
        self.r = Renderer(self)

    def class_feature(self, ref):
        p = ref.split("|")
        while len(p) < 5:
            p.append("")
        name, cls, csrc, lvl, fsrc = p[:5]
        csrc = csrc or "phb"
        fsrc = fsrc or csrc
        return self.cf.get((name.lower(), cls.lower(), csrc.lower(), int(lvl or 0), fsrc.lower()))

    def subclass_feature(self, ref):
        p = ref.split("|")
        while len(p) < 7:
            p.append("")
        name, cls, csrc, sc, scsrc, lvl, fsrc = p[:7]
        csrc = csrc or "phb"
        scsrc = scsrc or "phb"
        fsrc = fsrc or scsrc
        return self.scf.get((name.lower(), cls.lower(), csrc.lower(), sc.lower(), scsrc.lower(), int(lvl or 0), fsrc.lower()))

    def ref_feature(self, t, e):
        if t == "refClassFeature":
            f = self.class_feature(e.get("classFeature", ""))
        elif t == "refSubclassFeature":
            f = self.subclass_feature(e.get("subclassFeature", ""))
        else:
            n, _, s = (e.get("optionalfeature") or "").partition("|")
            f = self.of.get(uid(n, s or "xphb"))
        if f is None:
            warn(f"{t} tidak ditemukan: {e.get('classFeature') or e.get('subclassFeature') or e.get('optionalfeature')}")
        return f

    def item_name(self, ref):
        n, _, s = ref.partition("|")
        return self.item_names.get(uid(n, s or "xphb"), n.title())


def equipment(data, ctx):
    out = []
    for slot in lst(data):
        if not isinstance(slot, dict):
            continue
        options = []
        for key, entries in slot.items():
            opt = {"key": key, "items": [], "gp": 0, "special": []}
            for it in lst(entries):
                if isinstance(it, str):
                    ref = it.split("#")[0]
                    opt["items"].append({"ref": ref.lower(), "name": ctx.item_name(ref), "quantity": 1})
                elif isinstance(it, dict):
                    if "item" in it:
                        ref = it["item"].split("#")[0]
                        opt["items"].append({"ref": ref.lower(), "name": clean(it.get("displayName") or ctx.item_name(ref)),
                                             "quantity": it.get("quantity", 1)})
                    elif "value" in it:
                        opt["gp"] += it["value"] / 100
                    elif "special" in it:
                        opt["special"].append(clean(it["special"]))
                    elif "equipmentType" in it:
                        opt["special"].append(f"pilih: {it['equipmentType']}")
            options.append(opt)
        if options:
            out.append(options)
    return out


def progression(arr):
    return list(arr) if isinstance(arr, list) else None


def norm_class(c, ctx, subclass_ids):
    out = common(c, ctx.books)
    features = []
    subclass_level = None
    for ref in lst(c.get("classFeatures")):
        gain = False
        if isinstance(ref, dict):
            gain = bool(ref.get("gainSubclassFeature"))
            ref = ref.get("classFeature", "")
        f = ctx.class_feature(ref)
        if f is None:
            warn(f"fitur kelas tidak ditemukan: {ref}")
            continue
        feat = {"name": f["name"], "level": int(f.get("level", 0)), "source": f.get("source", ""),
                "blocks": ctx.r.blocks(f.get("entries"))}
        if gain:
            feat["gainSubclassFeature"] = True
            if subclass_level is None:
                subclass_level = feat["level"]
        features.append(feat)
    tables = []
    for g in lst(c.get("classTableGroups")):
        head = [ctx.r.flat(x) for x in lst(g.get("colLabels"))]
        rows = [[ctx.r.flat(x) for x in lst(r)] for r in lst(g.get("rows") or g.get("rowsSpellProgression"))]
        tables.append({"title": clean(g.get("title", "")), "head": head, "rows": rows})
    out.update({
        "hitDie": (c.get("hd") or {}).get("faces", 0),
        "primaryAbility": [[k for k, v in p.items() if v] for p in lst(c.get("primaryAbility"))],
        "savingThrows": lst(c.get("proficiency")),
        "proficiencies": class_proficiencies(c.get("startingProficiencies")),
        "startingEquipment": equipment((c.get("startingEquipment") or {}).get("defaultData"), ctx),
        "tables": tables,
        "features": features,
        "subclassTitle": c.get("subclassTitle", "Subclass"),
        "subclassLevel": 3,  # aturan 2024: semua subkelas di level 3
        "subclassIds": subclass_ids,
    })
    if subclass_level and subclass_level != 3:
        warn(f"{c['name']}|{c['source']}: subkelas di level {subclass_level}, dipaksa ke 3 (aturan 2024)")
    if c.get("itemMasteriesProgression"):
        out["weaponMasteryProgression"] = {int(k): v for k, v in c["itemMasteriesProgression"].items()}
    for k_src, k_dst in (("spellcastingAbility", "spellcastingAbility"), ("casterProgression", "casterProgression")):
        if c.get(k_src):
            out[k_dst] = c[k_src]
    if progression(c.get("cantripProgression")):
        out["cantripsByLevel"] = c["cantripProgression"]
    if progression(c.get("preparedSpellsProgression")):
        out["preparedSpellsByLevel"] = c["preparedSpellsProgression"]
    mc = c.get("multiclassing")
    if mc:
        m = {}
        if mc.get("requirements"):
            m["requirements"] = mc["requirements"]
        if mc.get("proficienciesGained"):
            m["proficienciesGained"] = class_proficiencies(mc["proficienciesGained"])
        out["multiclassing"] = m
    if c.get("reskinOf"):
        out["reskinOf"] = [x.lower() for x in c["reskinOf"]]
    return out


def spell_refs_by_level(additional, key):
    """additionalSpells[*][key] -> {level: [spell ids]}"""
    out = {}
    for block in lst(additional):
        if not isinstance(block, dict):
            continue
        for lvl, spells in (block.get(key) or {}).items():
            m = re.match(r"\d+", str(lvl))
            if not m:
                continue
            for s in lst(spells):
                if isinstance(s, str):
                    n, _, src = s.split("#")[0].partition("|")
                    out.setdefault(int(m.group()), []).append(uid(n, src or "xphb"))
    return out


def norm_subclass(s, ctx, class_id):
    out = common(s, ctx.books)
    out["id"] = uid(f"{s['name']} ({s.get('className', '')})", s.get("source", ""))
    features = []
    for ref in lst(s.get("subclassFeatures")):
        if isinstance(ref, dict):
            ref = ref.get("subclassFeature", "")
        f = ctx.subclass_feature(ref)
        if f is None:
            warn(f"fitur subkelas tidak ditemukan: {ref}")
            continue
        features.append({"name": f["name"], "level": int(f.get("level", 0)), "source": f.get("source", ""),
                         "blocks": ctx.r.blocks(f.get("entries"))})
    out.update({"shortName": s.get("shortName", s["name"]), "classId": class_id,
                "className": s.get("className", ""), "features": features})
    prepared = spell_refs_by_level(s.get("additionalSpells"), "prepared")
    expanded = spell_refs_by_level(s.get("additionalSpells"), "expanded")
    if prepared:
        out["alwaysPrepared"] = prepared
    if expanded:
        out["expandedSpells"] = expanded
    for k in ("spellcastingAbility", "casterProgression"):
        if s.get(k):
            out[k] = s[k]
    return out


def remap_legacy_subclass_levels(cls, sub_index):
    """Subkelas lama ikut jadwal fitur subkelas kelas 2024 (urutan ke-n -> level ke-n)."""
    gain = sorted({f["level"] for f in cls["features"] if f.get("gainSubclassFeature")})
    if not gain:
        return
    for sid in cls["subclassIds"]:
        sc = sub_index.get(sid)
        if not sc or not sc.get("legacy") or sc.get("_remapped"):
            continue
        levels = sorted({f["level"] for f in sc["features"]})
        if levels == gain[:len(levels)] or len(levels) > len(gain):
            continue
        mapping = dict(zip(levels, gain))
        for f in sc["features"]:
            if mapping.get(f["level"], f["level"]) != f["level"]:
                f["originalLevel"] = f["level"]
                f["level"] = mapping[f["level"]]
        sc["_remapped"] = True


def ability_options(e):
    out = []
    for a in lst(e.get("ability")):
        ch = a.get("choose") if isinstance(a, dict) else None
        if ch and "weighted" in ch:
            out.append({"weights": ch["weighted"].get("weights", []), "from": ch["weighted"].get("from", [])})
    return out


def norm_background(b, ctx):
    out = common(b, ctx.books)
    feat = None
    for f in lst(b.get("feats")):
        if isinstance(f, dict):
            for k, v in f.items():
                if v:
                    name, _, src = k.partition("|")
                    feat = uid(name, src or "xphb")
                    break
    out.update({"abilityOptions": ability_options(b), "proficiencies": proficiencies(b),
                "startingEquipment": equipment(b.get("startingEquipment"), ctx),
                "blocks": ctx.r.blocks(b.get("entries"))})
    if feat:
        out["originFeat"] = feat
    return out


def speed_obj(sp):
    if isinstance(sp, (int, float)):
        return {"walk": sp}
    if isinstance(sp, dict):
        out = {}
        for k, v in sp.items():
            if isinstance(v, (int, float)):
                out[k] = v
            elif v is True:
                out[k] = sp.get("walk", 30)
            elif isinstance(v, dict) and "number" in v:
                out[k] = v["number"]
        return out
    return {"walk": 30}


def norm_species(r, ctx, subraces):
    out = common(r, ctx.books)
    out.update({
        "size": lst(r.get("size")) or ["M"],
        "speed": speed_obj(r.get("speed", 30)),
        "creatureTypes": lst(r.get("creatureTypes")) or ["humanoid"],
        "resist": [x if isinstance(x, str) else {"count": 1, "from": x.get("choose", {}).get("from", [])} for x in lst(r.get("resist"))],
        "proficiencies": proficiencies(r),
        "traits": ctx.r.blocks(r.get("entries")),
        "variants": [],
    })
    if r.get("darkvision"):
        out["darkvision"] = r["darkvision"]
    if r.get("ability"):
        out["legacyAbility"] = r["ability"]
    for v in lst(r.get("_versions")):
        if "_implementations" in v:
            tpl = (v.get("_abstract") or {}).get("name", r["name"] + " ({{name}})")
            for impl in v["_implementations"]:
                name = tpl
                for k, val in (impl.get("_variables") or {}).items():
                    name = name.replace("{{" + k + "}}", str(val))
                ov = {k: impl[k] for k in ("resist", "darkvision", "speed") if k in impl}
                out["variants"].append({"id": uid(name, r["source"]), "name": name, "source": r["source"],
                                        "overrides": ov, "blocks": []})
        elif v.get("name"):
            ov = {k: v[k] for k in ("resist", "darkvision", "speed") if k in v}
            out["variants"].append({"id": uid(v["name"], v.get("source", r["source"])), "name": v["name"],
                                    "source": v.get("source", r["source"]), "overrides": ov,
                                    "blocks": ctx.r.blocks((v.get("_mod") or {}).get("entries", {}).get("items") if isinstance((v.get("_mod") or {}).get("entries"), dict) else None)})
    for s in subraces:
        name = f"{r['name']} ({s['name']})" if s.get("name") else r["name"]
        ov = {k: s[k] for k in ("resist", "darkvision", "speed") if k in s}
        out["variants"].append({"id": uid(name, s.get("source", "")), "name": name, "source": s.get("source", ""),
                                "overrides": ov, "blocks": ctx.r.blocks(s.get("entries"))})
    return out


def prereq_text(pr):
    out, min_level = [], None
    for p in lst(pr):
        if not isinstance(p, dict):
            continue
        for k, v in p.items():
            if k == "level":
                lvl = v.get("level") if isinstance(v, dict) else v
                min_level = lvl
                cls = v.get("class", {}).get("name") if isinstance(v, dict) else None
                out.append(f"Level {lvl}+" + (f" {cls}" if cls else ""))
            elif k == "ability":
                out.append(" or ".join(f"{ABIL.get(a, a)} {n}+" for x in lst(v) for a, n in x.items()))
            elif k == "feat":
                out.append("Feat: " + ", ".join(clean("{@feat " + f + "}") for f in lst(v)))
            elif k == "spellcasting" or k == "spellcasting2020" or k == "spellcastingFeature":
                out.append("Spellcasting or Pact Magic feature")
            elif k == "campaign":
                out.append("Campaign: " + ", ".join(lst(v)))
            elif k == "race":
                out.append("Species: " + ", ".join(x.get("name", "") for x in lst(v) if isinstance(x, dict)))
            elif k == "background":
                out.append("Background: " + ", ".join(x.get("name", "") for x in lst(v) if isinstance(x, dict)))
            elif k == "proficiency":
                out.append("Proficiency: " + ", ".join(f"{kk} {vv}" for x in lst(v) for kk, vv in x.items()))
            elif k == "other":
                out.append(clean(v))
            elif k == "otherSummary":
                out.append(clean(v.get("entrySummary", "")) if isinstance(v, dict) else "")
            elif k == "optionalfeature":
                out.append("Feature: " + ", ".join(clean("{@optfeature " + f + "}") for f in lst(v)))
            elif k == "feature":
                out.append("Feature: " + ", ".join(lst(v)))
    return [x for x in out if x], min_level


def norm_feat(f, ctx):
    out = common(f, ctx.books)
    cat = FEAT_CAT.get(f.get("category"))
    prereq, min_level = prereq_text(f.get("prerequisite"))
    if cat is None:
        # Feat lama tanpa kategori: perlakukan sebagai General level 4+ (aturan 2024).
        cat = "General"
        if min_level is None:
            min_level = 4
            prereq.insert(0, "Level 4+")
    inc = []
    for a in lst(f.get("ability")):
        if isinstance(a, dict):
            ch = a.get("choose")
            if ch:
                inc.append({"count": ch.get("count", 1), "amount": ch.get("amount", 1), "from": ch.get("from", list(ABIL))})
            else:
                for k, v in a.items():
                    if k in ABIL:
                        inc.append({"count": 1, "amount": v, "from": [k]})
    out.update({"category": cat, "prerequisite": prereq, "repeatable": bool(f.get("repeatable")),
                "blocks": ctx.r.blocks(f.get("entries"))})
    if min_level:
        out["minLevel"] = min_level
    if inc:
        out["abilityIncrease"] = inc
    return out


def fmt_time(time):
    parts = []
    for t in lst(time):
        unit = t.get("unit", "")
        n = t.get("number", 1)
        label = {"bonus": "Bonus Action", "action": "Action", "reaction": "Reaction"}.get(unit, unit)
        s = f"{label}" if unit in ("bonus", "action", "reaction") and n == 1 else f"{n} {label}{'s' if n != 1 else ''}"
        if t.get("condition"):
            s += f", {clean(t['condition'])}"
        parts.append(s)
    return " or ".join(parts)


def fmt_range(r):
    if not isinstance(r, dict):
        return ""
    t = r.get("type")
    d = r.get("distance") or {}
    dt, amt = d.get("type"), d.get("amount")
    if t == "special":
        return "Special"
    if t == "point":
        if dt in ("self", "touch", "sight", "unlimited"):
            return dt.title()
        return f"{amt} {dt}"
    # area dari diri sendiri: cone, line, emanation, radius, sphere, cube...
    unit = "foot" if dt == "feet" else ("mile" if dt == "miles" else dt)
    return f"Self ({amt}-{unit} {t})"


def fmt_components(c):
    parts, mat = [], None
    if c.get("v"):
        parts.append("V")
    if c.get("s"):
        parts.append("S")
    m = c.get("m")
    if m:
        parts.append("M")
        mat = clean(m if isinstance(m, str) else m.get("text", ""))
    if c.get("r"):
        parts.append("R")
    s = ", ".join(parts)
    return (f"{s} ({mat})" if mat else s), mat


def fmt_duration(dur):
    out, conc = [], False
    for d in lst(dur):
        t = d.get("type")
        if t == "instant":
            out.append("Instantaneous")
        elif t == "timed":
            x = d.get("duration") or {}
            n, u = x.get("amount", 1), x.get("type", "")
            s = f"{n} {u}{'s' if n != 1 else ''}"
            if d.get("concentration"):
                conc = True
                s = f"Concentration, up to {s}"
            elif x.get("upTo"):
                s = f"Up to {s}"
            out.append(s)
        elif t == "permanent":
            ends = lst(d.get("ends"))
            out.append("Until dispelled" + (" or triggered" if "trigger" in ends else "") if ends else "Permanent")
        else:
            out.append("Special")
    return " or ".join(out), conc


def norm_spell(s, ctx, classes_for):
    out = common(s, ctx.books)
    comp, mat = fmt_components(s.get("components") or {})
    dur, conc = fmt_duration(s.get("duration"))
    out.update({
        "level": s.get("level", 0),
        "school": SCHOOL.get(s.get("school"), s.get("school", "")),
        "castingTime": fmt_time(s.get("time")),
        "range": fmt_range(s.get("range")),
        "components": comp,
        "duration": dur,
        "concentration": conc,
        "ritual": bool((s.get("meta") or {}).get("ritual")),
        "classes": classes_for(s),
        "damageTypes": lst(s.get("damageInflict")),
        "savingThrows": lst(s.get("savingThrow")),
        "blocks": ctx.r.blocks(s.get("entries")),
        "higherLevels": ctx.r.blocks(s.get("entriesHigherLevel")),
    })
    if mat:
        out["material"] = mat
    return out


def code_of(x):
    """'2H|XPHB' atau {'uid': '2H|XPHB', ...} -> '2H'."""
    if isinstance(x, dict):
        x = x.get("uid") or x.get("name") or ""
    return str(x).split("|")[0]


def type_code(it):
    return (it.get("type") or "").split("|")[0]


def is_magic(it):
    return (it.get("rarity") not in NON_MAGIC_RARITY) or bool(it.get("reqAttune")) or bool(it.get("wondrous"))


def norm_item(it, ctx, lookups):
    out = common(it, ctx.books)
    code = type_code(it)
    prop_name, type_name, masteries = lookups
    out.update({"type": type_name.get(code) or ("Wondrous Item" if it.get("wondrous") else (code or "Other")),
                "blocks": ctx.r.blocks(it.get("entries"))})
    if it.get("rarity") and it["rarity"] != "none":
        out["rarity"] = it["rarity"]
    if it.get("reqAttune"):
        out["attunement"] = clean(it["reqAttune"]) if isinstance(it["reqAttune"], str) else True
    if it.get("weight") is not None:
        out["weight"] = it["weight"]
    if it.get("value") is not None:
        out["valueGp"] = it["value"] / 100
    if is_magic(it):
        out["category"] = "magic"
        if it.get("baseItem"):
            out["baseItem"] = it["baseItem"].lower()
        if it.get("items"):
            out["groupItems"] = [x.lower() if isinstance(x, str) else str(x) for x in it["items"]]
        return out
    if code in ARMOR_TYPES:
        out.update({"category": "armor", "armorType": ARMOR_TYPES[code], "ac": it.get("ac", 0),
                    "stealthDisadvantage": bool(it.get("stealth"))})
        if it.get("strength"):
            out["strength"] = int(it["strength"])
        return out
    if code in WEAPON_TYPES or it.get("weapon"):
        out.update({"category": "weapon", "weaponCategory": it.get("weaponCategory", "simple"),
                    "ranged": WEAPON_TYPES.get(code, False),
                    "properties": [prop_name.get(code_of(p), code_of(p)) for p in lst(it.get("property"))],
                    "mastery": [code_of(m) for m in lst(it.get("mastery"))]})
        if it.get("dmg1"):
            out["damage"] = it["dmg1"]
        if it.get("dmg2"):
            out["versatileDamage"] = it["dmg2"]
        if it.get("dmgType"):
            out["damageType"] = DMG.get(it["dmgType"], it["dmgType"])
        if it.get("range"):
            out["range"] = it["range"]
        return out
    out["category"] = "gear"
    return out


# ---------------------------------------------------------------- 5. peta mantra -> kelas

def build_class_lookup(lookup):
    """Kembalikan fungsi spell -> [nama kelas]. Mendukung beberapa format 5etools."""
    if not lookup:
        return lambda s: []
    table = {}
    for src, spells in lookup.items():
        if not isinstance(spells, dict):
            continue
        for name, info in spells.items():
            classes = set()
            for key in ("class", "classVariant"):
                c = (info or {}).get(key)
                if isinstance(c, list):
                    classes.update(x.get("name") for x in c if isinstance(x, dict))
                elif isinstance(c, dict):
                    for _csrc, names in c.items():
                        if isinstance(names, dict):
                            classes.update(n for n, v in names.items() if v)
            table[uid(name, src)] = sorted(x for x in classes if x)
    return lambda s: table.get(uid(s["name"], s["source"]), [])


def srd_filter(bundle):
    """Sisakan entri bertanda srd52 saja; rujukan ke entri yang dibuang ikut dibersihkan."""
    keep = lambda lst_: [e for e in lst_ if e.get("srd52")]
    for k in ("classes", "subclasses", "backgrounds", "species", "feats", "spells", "optionalFeatures", "languages"):
        bundle[k] = keep(bundle[k])
    bundle["items"] = {k: keep(v) for k, v in bundle["items"].items()}
    sub_ids = {s["id"] for s in bundle["subclasses"]}
    for c in bundle["classes"]:
        c["subclassIds"] = [i for i in c["subclassIds"] if i in sub_ids]
    spell_ids = {s["id"] for s in bundle["spells"]}
    bundle["spellsByClass"] = {k: [i for i in v if i in spell_ids] for k, v in bundle["spellsByClass"].items()}
    used = {e["source"] for k in ("classes", "backgrounds", "species", "feats", "spells") for e in bundle[k]}
    used |= {e["source"] for v in bundle["items"].values() for e in v}
    bundle["sources"] = {k: v for k, v in bundle["sources"].items() if k in used}
    bundle["meta"]["srdOnly"] = True


# ---------------------------------------------------------------- main

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True)
    ap.add_argument("--out", default="src/data/dnd2024.json")
    ap.add_argument("--exclude-sources", default="PHB", help="kode buku dipisah koma (default: PHB 2014)")
    ap.add_argument("--pretty", action="store_true")
    ap.add_argument("--srd-only", action="store_true",
                    help="hanya konten SRD 5.2 (CC-BY-4.0), aman untuk di-deploy publik")
    args = ap.parse_args()

    report = {}
    raw, lookup = load_all(args.input)
    report["loaded"] = {k: len(v) for k, v in raw.items() if v}
    report["droppedMissingBase"] = DROPPED_BASE

    excluded = {s.strip().upper() for s in args.exclude_sources.split(",") if s.strip()}
    resolve_copies(raw)
    for k in raw:
        if k in ("itemProperty", "itemType"):
            continue  # tabel lookup, boleh dari buku lama
        before = len(raw[k])
        raw[k] = [e for e in raw[k] if (e.get("source") or "").upper() not in excluded]
        if before != len(raw[k]):
            report.setdefault("excludedBySource", {})[k] = before - len(raw[k])
    for k in ("class", "subclass", "race", "subrace", "background", "feat", "spell", "item", "baseitem", "optionalfeature"):
        dedupe(raw, k, report)

    books = {b["id"] if "id" in b else b["source"]: {"code": b.get("id") or b["source"], "name": b["name"],
             "group": b.get("group"), "published": b.get("published")} for b in raw["book"]}
    ctx = Ctx(raw, books)

    # Kelas + subkelas
    classes, subclasses = [], []
    class_by_name, class_by_uid = {}, {}
    for c in raw["class"]:
        class_by_uid[uid(c["name"], c["source"])] = c
        if not c.get("reskinOf"):
            class_by_name.setdefault(c["name"].lower(), c)
    sub_by_class, seen_sub = {}, {}
    for s in raw["subclass"]:
        target = (class_by_uid.get(uid(s.get("className", ""), s.get("classSource") or "phb"))
                  or class_by_name.get(s.get("className", "").lower()))
        if not target:
            warn(f"subkelas {s['name']}: kelas {s.get('className')} tidak ada")
            continue
        cid = uid(target["name"], target["source"])
        ns = norm_subclass(s, ctx, cid)
        exact = (s.get("classSource") or "phb").lower() == target["source"].lower()
        prev = seen_sub.get(ns["id"])
        if prev is not None:
            # Subkelas lama muncul dua kali: versi kelas 2014 dan versi kelas 2024. Pakai yang 2024.
            if prev[1] or not exact:
                report["droppedDuplicateSubclass"] = report.get("droppedDuplicateSubclass", 0) + 1
                continue
            subclasses.remove(prev[0])
            sub_by_class[cid].remove(prev[0]["id"])
            report["droppedDuplicateSubclass"] = report.get("droppedDuplicateSubclass", 0) + 1
        seen_sub[ns["id"]] = (ns, exact)
        subclasses.append(ns)
        sub_by_class.setdefault(cid, []).append(ns["id"])
    sub_index = {x["id"]: x for x in subclasses}
    for c in raw["class"]:
        cid = uid(c["name"], c["source"])
        ids = list(sub_by_class.get(cid, []))
        for inc in lst(c.get("includeSubclassesFrom")):
            ids.extend(sub_by_class.get(inc.lower(), []))
        if c.get("reskinOf"):
            ids = [i for i in ids if i not in sub_by_class.get(cid, [])] + sub_by_class.get(cid, [])
        nc = norm_class(c, ctx, sorted(set(ids), key=ids.index))
        classes.append(nc)
        remap_legacy_subclass_levels(nc, sub_index)

    # Asal-usul
    backgrounds = [norm_background(b, ctx) for b in raw["background"]]
    subraces = {}
    for s in raw["subrace"]:
        subraces.setdefault(uid(s.get("raceName", ""), s.get("raceSource", "")), []).append(s)
    species = [norm_species(r, ctx, subraces.get(uid(r["name"], r["source"]), [])) for r in raw["race"]]
    feats = [norm_feat(f, ctx) for f in raw["feat"]]

    # Mantra
    classes_for = build_class_lookup(lookup)
    spells = [norm_spell(s, ctx, classes_for) for s in raw["spell"]]
    spells_by_class = {}
    for s in spells:
        for c in s["classes"]:
            spells_by_class.setdefault(c, []).append(s["id"])
    # Kelas reskin ikut daftar mantra kelas aslinya.
    for c in classes:
        for base in c.get("reskinOf", []):
            base_name = base.split("|")[0].title()
            if base_name in spells_by_class:
                spells_by_class.setdefault(c["name"], spells_by_class[base_name])
    if not lookup:
        warn("peta mantra->kelas tidak ditemukan (spells/sources.json); Spell.classes kosong")

    # Item
    prop_name = dict(PROP_FALLBACK)
    for p in raw["itemProperty"]:
        nm = p.get("name") or (lst(p.get("entries"))[0].get("name") if p.get("entries") and isinstance(lst(p.get("entries"))[0], dict) else None)
        if nm and (p.get("source") == "XPHB" or p["abbreviation"] not in prop_name):
            prop_name[p["abbreviation"]] = nm
    type_name = {}
    for t in raw["itemType"]:
        if t.get("name") and (t.get("source") == "XPHB" or t["abbreviation"] not in type_name):
            type_name[t["abbreviation"]] = t["name"]
    lookups = (prop_name, type_name, None)
    items = {"armor": [], "weapons": [], "gear": [], "magic": []}
    bucket = {"armor": "armor", "weapon": "weapons", "gear": "gear", "magic": "magic"}
    seen = set()
    for k in ("baseitem", "item", "itemGroup"):
        for it in raw[k]:
            ni = norm_item(it, ctx, lookups)
            if ni["id"] in seen:
                continue
            seen.add(ni["id"])
            items[bucket[ni["category"]]].append(ni)

    masteries = [{"name": m["name"], "source": m["source"], "blocks": ctx.r.blocks(m.get("entries"))} for m in raw["itemMastery"]]
    optional = []
    for o in raw["optionalfeature"]:
        no = common(o, books)
        pr, _ = prereq_text(o.get("prerequisite"))
        no.update({"featureType": lst(o.get("featureType")), "prerequisite": pr, "blocks": ctx.r.blocks(o.get("entries"))})
        optional.append(no)
    languages = []
    for l in raw["language"]:
        nl = common(l, books)
        for k in ("type", "script"):
            if l.get(k):
                nl[k] = l[k]
        languages.append(nl)
    skills, seen_sk = [], set()
    for s in raw["skill"]:
        if s["name"] not in seen_sk:
            seen_sk.add(s["name"])
            skills.append({"name": s["name"], "ability": s.get("ability", "")})

    for sc in subclasses:
        sc.pop("_remapped", None)
    used = {e["source"] for group in (classes, subclasses, backgrounds, species, feats, spells, *items.values()) for e in group}
    sources = {code: books.get(code, {"code": code, "name": code}) for code in sorted(used)}

    bundle = {
        "meta": {"generatedAt": datetime.datetime.now().isoformat(timespec="seconds"), "rules": "2024",
                 "counts": {}, "warnings": [], "spellClassMap": "lookup" if lookup else "missing"},
        "sources": sources, "classes": classes, "subclasses": subclasses, "backgrounds": backgrounds,
        "species": species, "feats": feats, "spells": spells, "items": items,
        "weaponMasteries": masteries, "optionalFeatures": optional, "languages": languages,
        "skills": skills, "spellsByClass": spells_by_class,
    }
    if args.srd_only:
        srd_filter(bundle)
    counts = {k: len(v) for k, v in bundle.items() if isinstance(v, list)}
    counts.update({f"items.{k}": len(v) for k, v in bundle["items"].items()})
    bundle["meta"]["counts"] = counts
    bundle["meta"]["warnings"] = WARN

    # Cek sisa tag yang belum bersih.
    text = json.dumps(bundle, ensure_ascii=False)
    leftover = re.findall(r"\{@\w+", text)
    if leftover:
        warn(f"{len(leftover)} tag {{@...}} masih tersisa")

    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(bundle, fh, ensure_ascii=False, indent=1 if args.pretty else None,
                  separators=None if args.pretty else (",", ":"))
    report_path = os.path.splitext(args.out)[0] + ".report.json"
    report.update({"counts": counts, "spellClassMap": bundle["meta"]["spellClassMap"],
                   "warnings": WARN, "leftoverTags": len(leftover)})
    with open(report_path, "w", encoding="utf-8") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=1)

    print(f"bundle : {args.out} ({os.path.getsize(args.out) / 1e6:.1f} MB)")
    print(f"laporan: {report_path}")
    for k, v in counts.items():
        print(f"  {k:<18}{v}")
    print(f"  peringatan        {len(WARN)}")
    print(f"  tag tersisa       {len(leftover)}")
    print(f"  peta mantra       {bundle['meta']['spellClassMap']}")


if __name__ == "__main__":
    sys.exit(main())
