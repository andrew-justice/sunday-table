"""Build data/catalog.json and data/recipes.json from the recipe text files,
catalog_src.py, the USDA SR28 database and (if present) harvested Whole Foods prices."""
import json, os, sqlite3, sys, math, re
from parse_recipes import load_all
import catalog_src

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DB = os.environ.get("USDA_DB", "usda.sql3")  # SR28 SQLite from github.com/alyssaq/usda-sqlite
IDS = os.path.join(HERE, "item_numbers.json")
HARVEST = os.path.join(HERE, "wfm_harvest.json")
LABELS = os.path.join(HERE, "wfm_labels.json")  # Nutrition Facts of the products the list buys

WEIGHT = {"g": 1.0, "kg": 1000.0, "oz": 28.3495, "lb": 453.592}
NUTRIENTS = {  # our key: (SR28 nutrient id, unit)
    "kcal": 208, "protein": 203, "fat": 204, "satfat": 606, "carbs": 205, "fiber": 291,
    "sugar": 269, "sodium": 307, "chol": 601, "potassium": 306, "calcium": 301, "iron": 303,
    "vitc": 401, "vitd": 328, "vita": 320,
}


def unit_grams(item, unit):
    """Grams in one `unit` of `item`, or None."""
    if unit in WEIGHT:
        return WEIGHT[unit]
    u = dict(item["units"])
    if "cup" not in u and "tbsp" in u:
        u["cup"] = u["tbsp"] * 16
    if "tbsp" not in u and "cup" in u:
        u["tbsp"] = u["cup"] / 16
    if "tsp" not in u and "tbsp" in u:
        u["tsp"] = u["tbsp"] / 3
    if "tbsp" not in u and "tsp" in u:
        u["tbsp"] = u["tsp"] * 3
        u.setdefault("cup", u["tbsp"] * 16)
    if unit == "fl_oz":
        return u["cup"] / 8 if "cup" in u else 29.57
    if unit == "ml":
        return (u["cup"] / 236.6) if "cup" in u else 1.0
    if unit == "pinch":
        return u.get("tsp", 2) / 16
    return u.get(unit)


def pack_grams(item, pack):
    amt, unit = pack[0], pack[1]
    g = unit_grams(item, unit)
    return None if g is None else amt * g


def load_usda(ids):
    con = sqlite3.connect(DB)
    out = {}
    for fid in ids:
        row = {}
        for k, nid in NUTRIENTS.items():
            r = con.execute("select amount from nutrition where food_id=? and nutrient_id=?", (fid, nid)).fetchone()
            row[k] = r[0] if r else 0.0
        desc = con.execute("select long_desc from food where id=?", (fid,)).fetchone()
        if not desc:
            raise SystemExit(f"USDA id {fid} not found")
        row["_desc"] = desc[0]
        out[fid] = row
    return out


def per100(item, usda):
    spec = item["usda"]
    if spec is None:
        return {k: 0.0 for k in NUTRIENTS}, "none"
    if isinstance(spec, int):
        d = usda[spec]
        return {k: d[k] for k in NUTRIENTS}, d["_desc"]
    tot = {k: 0.0 for k in NUTRIENTS}
    descs = []
    for fid, frac in spec:
        for k in NUTRIENTS:
            tot[k] += usda[fid][k] * frac
        descs.append(f"{frac:.0%} {usda[fid]['_desc']}")
    return tot, "blend: " + "; ".join(descs)


def apply_label(n100, src, label):
    """Prefer the store product's own label: sodium always, everything it states when "all" is set."""
    fields = [f for f in NUTRIENTS if f in label] if label.get("all") else ["sodium"]
    n = dict(n100)
    for f in fields:
        n[f] = label[f] / label["g"] * 100
    return n, f"{src}; {'calories and macros' if label.get('all') else 'sodium'} from the store label"


def pretty_fractions(text):
    """'1 1/4 cups' → '1 ¼ cups', matching how the app writes amounts."""
    glyph = {"1/4": "¼", "1/2": "½", "3/4": "¾"}
    return re.sub(r"(?:(\d) )?\b([123]/[234])\b",
                  lambda m: (f"{m.group(1)}\u00a0" if m.group(1) else "") + glyph.get(m.group(2), m.group(2)), text)


def assign_numbers(items):
    nums = json.load(open(IDS)) if os.path.exists(IDS) else {}
    used = set(nums.values())
    for cat, (base, _) in catalog_src.CATS.items():
        for it in sorted([i for i in items if i["cat"] == cat], key=lambda i: i["name"].lower()):
            if it["key"] in nums:
                continue
            n = base + 1
            while n in used:
                n += 1
            if n >= base + 100:
                raise SystemExit(f"category {cat} out of numbers")
            nums[it["key"]] = n
            used.add(n)
    json.dump(nums, open(IDS, "w"), indent=1, sort_keys=True)
    return nums


def main():
    recipes = load_all()
    items = {c["key"]: c for c in catalog_src.C}
    errors = []
    for r in recipes:
        for ing in r["ing"]:
            it = items.get(ing["k"])
            if not it:
                errors.append(f"{r['id']}: unknown key {ing['k']}")
                continue
            if unit_grams(it, ing["u"]) is None:
                errors.append(f"{r['id']}: no grams for {ing['u']} of {ing['k']}")
    for it in items.values():
        if it["free"]:
            continue
        if pack_grams(it, it["pack"]) is None:
            errors.append(f"catalog {it['key']}: pack unit {it['pack'][1]} unresolved")
        if it["costco"] and pack_grams(it, it["costco"]) is None:
            errors.append(f"catalog {it['key']}: costco unit unresolved")
    if errors:
        print("\n".join(errors))
        raise SystemExit(1)

    usda_ids = set()
    for it in items.values():
        if isinstance(it["usda"], int):
            usda_ids.add(it["usda"])
        elif isinstance(it["usda"], list):
            usda_ids.update(f for f, _ in it["usda"])
    usda = load_usda(sorted(usda_ids))
    nums = assign_numbers([i for i in items.values() if not i["free"]])
    harvest = json.load(open(HARVEST)) if os.path.exists(HARVEST) else {}
    harvest.pop("_meta", None)
    labels = json.load(open(LABELS)) if os.path.exists(LABELS) else {}
    labels.pop("_meta", None)
    for key, lb in labels.items():
        if lb["asin"] != harvest.get(key, {}).get("asin"):
            raise SystemExit(f"label for {key} is for {lb['asin']}, but the list buys {harvest.get(key, {}).get('asin')}")
    for key, h in harvest.items():
        it = items.get(key)
        if not it:
            raise SystemExit(f"harvest key {key} not in catalog")
        if "pack" in h:
            it["pack"] = tuple(h["pack"])
        if "sold" in h:
            it["sold"] = h["sold"]
        if "units" in h:
            it["units"] = {**it["units"], **h["units"]}
        if pack_grams(it, it["pack"]) is None:
            raise SystemExit(f"harvest pack for {key} unresolved")

    n100s = {}
    for key, it in items.items():
        n100s[key] = per100(it, usda)
        if key in labels:
            n100s[key] = apply_label(*n100s[key], labels[key])

    cat_out = []
    for key, it in sorted(items.items(), key=lambda kv: nums.get(kv[0], 9999)):
        n100, src = n100s[key]
        units = {}
        for u in ("each", "cup", "tbsp", "tsp", "clove", "head", "bunch", "slice", "can", "pkg", "jar",
                  "stalk", "leaf", "heart", "fl_oz"):
            g = unit_grams(it, u)
            if g is not None and (u in it["units"] or u in ("cup", "tbsp", "tsp", "fl_oz") and "cup" in it["units"] or u in ("tbsp", "tsp") and ("tbsp" in it["units"] or "tsp" in it["units"])):
                units[u] = round(g, 2)
        h = harvest.get(key, {})
        rec = {
            "key": key, "no": nums.get(key), "name": it["name"], "cat": it["cat"],
            "units": units,
            "pack": {"amt": it["pack"][0], "unit": it["pack"][1], "label": it["pack"][2],
                     "g": round(pack_grams(it, it["pack"]) or 0, 1)} if not it["free"] else None,
            "sold": it["sold"], "staple": it["staple"], "store": it["store"], "shelf": it["shelf"],
            "free": it["free"], "kw": it["kw"], "kwx": it["kwx"],
            "n100": {k: round(v, 3) for k, v in n100.items()}, "nsrc": src,
            "wfm": {"price": h.get("price", it["est"]), "est": bool(h.get("est")) or not bool(h.get("price")),
                    "asin": h.get("asin"), "title": h.get("title"), "unitPrice": h.get("unitPrice")} if not it["free"] else None,
            "costco": {"amt": it["costco"][0], "unit": it["costco"][1], "label": it["costco"][2],
                        "g": round(pack_grams(it, it["costco"]), 1), "price": it["costco"][3], "est": True} if it["costco"] else None,
            "q": it["q"],
        }
        cat_out.append(rec)

    rec_out = []
    for r in recipes:
        tot = {k: 0.0 for k in NUTRIENTS}
        ings = []
        for ing in r["ing"]:
            it = items[ing["k"]]
            grams = ing["q"] * unit_grams(it, ing["u"])
            ings.append({"k": ing["k"], "q": ing["q"], "u": ing["u"], "g": round(grams, 1),
                         "note": ing["note"], "opt": ing["opt"]})
            if ing["opt"] or it["free"]:
                continue
            n100, _ = n100s[ing["k"]]
            for k in NUTRIENTS:
                tot[k] += n100[k] * grams / 100.0
        per = {k: round(v / r["serves"], 1) for k, v in tot.items()}
        out = {k: r[k] for k in ("id", "name", "meal", "time", "serves", "equip", "method", "season",
                                 "protein", "toddler", "desc") if k in r}
        out.update({"active": r.get("active", r["time"]), "cuisine": r.get("cuisine", ""),
                    "spice": r.get("spice", 0), "kid": r.get("kid", 2), "leftovers": r.get("leftovers", False),
                    "ing": ings, "steps": r["steps"], "tip": r.get("tip", ""), "nut": per, "src": "Sunday Table"})
        if r.get("ahead"):
            out["ahead"] = r["ahead"]
        if r.get("set"):
            out["set"] = r["set"]
        if r.get("serving"):
            out["sv"] = pretty_fractions(r["serving"])
        rec_out.append(out)

    os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
    json.dump({"v": 1, "cats": {k: v[1] for k, v in catalog_src.CATS.items()}, "items": cat_out},
              open(os.path.join(ROOT, "data", "catalog.json"), "w"), separators=(",", ":"))
    json.dump({"v": 1, "recipes": rec_out}, open(os.path.join(ROOT, "data", "recipes.json"), "w"),
              separators=(",", ":"))
    print(f"catalog: {len(cat_out)} items, recipes: {len(rec_out)}")
    # quick sanity print
    for r in rec_out[:3] + rec_out[-3:]:
        n = r["nut"]
        print(f"  {r['name'][:40]:40s} {n['kcal']:6.0f} kcal  P{n['protein']:5.1f} F{n['fat']:5.1f} C{n['carbs']:5.1f} Na{n['sodium']:6.0f}")


if __name__ == "__main__":
    main()
