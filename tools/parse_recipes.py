"""Parse the plain-text recipe files in tools/recipes into structured dicts."""
import re, sys, json, glob, os
from fractions import Fraction

HERE = os.path.dirname(os.path.abspath(__file__))
UNITS = {"lb", "oz", "g", "kg", "cup", "tbsp", "tsp", "ml", "can", "clove", "bunch", "head",
         "slice", "pinch", "pkg", "stalk", "jar", "ear", "leaf", "heart", "piece", "sprig"}
LIST_FIELDS = {"equip", "method", "season"}
INT_FIELDS = {"time", "active", "serves", "spice", "kid"}


def parse_qty(tok):
    """'1', '1/2', '1 1/2' → float."""
    tok = tok.strip()
    total = Fraction(0)
    for part in tok.split():
        total += Fraction(part)
    return float(total)


QTY_RE = re.compile(r"^(\d+(?:\s+\d+/\d+)?|\d+/\d+|\d*\.\d+)\s+(.*)$")


def parse_ing(line):
    optional = False
    s = line.strip()
    if s.startswith("?"):
        optional = True
        s = s[1:].strip()
    note = ""
    if "|" in s:
        s, note = [x.strip() for x in s.split("|", 1)]
    m = QTY_RE.match(s)
    if not m:
        raise ValueError(f"bad ingredient line: {line!r}")
    qty = parse_qty(m.group(1))
    rest = m.group(2).split()
    if rest[0] in UNITS and len(rest) >= 2:
        unit, key = rest[0], rest[1]
        extra = rest[2:]
    else:
        unit, key = "each", rest[0]
        extra = rest[1:]
    if extra:
        raise ValueError(f"unexpected words after key in {line!r}: {extra}")
    return {"k": key, "q": round(qty, 4), "u": unit, "note": note, "opt": optional}


def parse_file(path):
    text = open(path, encoding="utf-8").read()
    blocks = [b for b in re.split(r"^=== ", text, flags=re.M) if b.strip()]
    out = []
    for b in blocks:
        lines = b.rstrip().split("\n")
        r = {"name": lines[0].strip(), "ing": [], "steps": [], "tip": ""}
        mode = None
        for ln in lines[1:]:
            if not ln.strip():
                continue
            if ln.startswith("ing:"):
                mode = "ing"; continue
            if ln.startswith("steps:"):
                mode = "steps"; continue
            if ln.startswith("tip:"):
                r["tip"] = ln[4:].strip(); mode = None; continue
            if ln.startswith("ahead:"):
                d, t = [x.strip() for x in ln[6:].split("|", 1)]
                r.setdefault("ahead", []).append({"d": int(d), "t": t})
                mode = None; continue
            if mode == "ing" and ln.lstrip().startswith(("-", "?")) :
                body = ln.lstrip()
                if body.startswith("- "):
                    body = body[2:]
                r["ing"].append(parse_ing(body))
                continue
            if mode == "steps":
                m = re.match(r"^\s*\d+\.\s+(.*)$", ln)
                if m:
                    r["steps"].append(m.group(1).strip())
                else:
                    r["steps"][-1] += " " + ln.strip()
                continue
            m = re.match(r"^([a-z]+):\s*(.*)$", ln)
            if m:
                k, v = m.group(1), m.group(2).strip()
                if k in LIST_FIELDS:
                    vals = [x.strip() for x in v.split(",") if x.strip()]
                    if k == "season" and "all" in vals:
                        vals = ["all"]
                    if k == "equip" and vals == ["none"]:
                        vals = []
                    r[k] = vals
                elif k in INT_FIELDS:
                    r[k] = int(v)
                elif k == "leftovers":
                    r[k] = v.lower().startswith("y")
                else:
                    r[k] = v
                continue
            raise ValueError(f"{path}: unparsed line in {r['name']!r}: {ln!r}")
        out.append(r)
    return out


def load_all():
    recipes = []
    for p in sorted(glob.glob(os.path.join(HERE, "recipes", "*.txt"))):
        recipes.extend(parse_file(p))
    ids = [r["id"] for r in recipes]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        raise SystemExit(f"duplicate ids: {dup}")
    for r in recipes:
        for f in ("id", "meal", "time", "serves", "equip", "method", "season", "protein", "toddler", "desc"):
            if f not in r:
                raise SystemExit(f"{r['name']}: missing {f}")
        if r["time"] > 30:
            raise SystemExit(f"{r['name']}: over 30 minutes")
        if len(r["steps"]) < 3:
            raise SystemExit(f"{r['name']}: too few steps")
    return recipes


if __name__ == "__main__":
    rs = load_all()
    keys = {}
    for r in rs:
        for i in r["ing"]:
            keys.setdefault(i["k"], set()).add(i["u"])
    print(f"{len(rs)} recipes; dinners={sum(r['meal'] in ('dinner','both') for r in rs)} lunches={sum(r['meal'] in ('lunch','both') for r in rs)}")
    print(f"{len(keys)} ingredient keys")
    for k in sorted(keys):
        print(k, sorted(keys[k]))
