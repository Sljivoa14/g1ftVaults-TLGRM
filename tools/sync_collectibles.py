"""
Sync the collectibles in data/*.json (clubs, nations, trophies, balls, patches, jerseys, sets) into the database.

    python tools/sync_collectibles.py

It checks the data files, works out every item's tier and supply from data/rarity.json,
then writes supabase/seed_collectibles.sql. Paste that file into Supabase > SQL Editor
and run it (or ask Claude to run it).

What the SQL does:
- adds new items, and updates name, tier, supply, price and drop dates of existing ones
- items you removed from the files are hidden (active = false), never deleted, because
  players may already own copies of them
- sets are rebuilt from their rules in data/sets.json

Lowering a supply below what's already been claimed fails on purpose: the database
refuses to have more copies than the maximum.
"""
import json, os, re, sys
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")   # so Windows terminals can print the badge emoji
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ID = re.compile(r"^[a-z0-9-]{2,40}$")
TIERS = ["Legendary", "Epic", "Rare", "Common"]
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

errors = []

def load(name):
    with open(os.path.join(ROOT, "data", name), encoding="utf-8") as f:
        return json.load(f)

RARITY = load("rarity.json")
SUPPLY = RARITY["supply"]
if sorted(SUPPLY) != sorted(TIERS) or not all(isinstance(v, int) and v > 0 for v in SUPPLY.values()):
    sys.exit("data/rarity.json: supply needs a positive whole number for Legendary, Epic, Rare and Common")

def tier_from(kind, parts):
    """parts: {score name: value 0-10}. Weighted per data/rarity.json, then the first cut-off reached wins."""
    cfg = RARITY[kind]
    w = cfg["weights"]
    score = sum(w[k] * parts[k] for k in w)
    if kind == "ball":   # the only one that's an average (0-10); the others add up
        score /= sum(w.values())
    return next((t for t in TIERS[:3] if score >= cfg["cutoffs"][t]), "Common"), round(score, 2)

def score_field(it, key, lo=0, hi=10):
    v = it.get(key)
    if not isinstance(v, (int, float)) or isinstance(v, bool) or not lo <= v <= hi:
        errors.append(f"{it.get('id')}: {key} must be a number from {lo} to {hi}")
        return 0
    return v

def check_date(item, key):
    v = (item.get("drop") or {}).get(key)
    if v is None:
        return None
    try:
        datetime.fromisoformat(v.replace("Z", "+00:00"))
    except ValueError:
        errors.append(f"{item['id']}: drop.{key} is not a date: {v}")
    return v

items = []
for c in load("clubs.json")["clubs"]:
    c = dict(c, kind="scarf")
    if not isinstance(c.get("colors"), list) or not 2 <= len(c["colors"]) <= 3 or not all(HEX.match(x) for x in c["colors"]):
        errors.append(f"{c.get('id')}: colors must be 2-3 colours like #DA291C")
    items.append(c)
for n in load("nations.json")["nations"]:
    if not re.match(r"^assets/emblems/[a-z-]+\.webp$", n.get("emblem", "")):
        errors.append(f"{n.get('id')}: emblem must look like assets/emblems/<code>.webp")
    items.append(dict(n, kind="flag"))
for t in load("trophies.json")["trophies"]:
    items.append(dict(t, kind="trophy"))
for b in load("balls.json")["balls"]:
    if not isinstance(b.get("year"), int) or not b.get("host"):
        errors.append(f"{b.get('id')}: a ball needs a year (number) and a host country")
    if b.get("group") not in ("World Cup", "Euro", "Champions League", "Women's Champions League"):
        errors.append(f"{b.get('id')}: group must be World Cup, Euro, Champions League or Women's Champions League")
    items.append(dict(b, kind="ball"))
for p in load("patches.json")["patches"]:
    items.append(dict(p, kind="patch"))
PATTERNS = ("solid", "stripes", "hoops", "halves", "sash", "band", "sleeves", "checks", "zigzag")   # drawn by shirtSVG() in collectibles.js
for j in load("jerseys.json")["jerseys"]:
    if not all(isinstance(j.get(k), str) and j[k] for k in ("player", "team", "season", "country", "era")):
        errors.append(f"{j.get('id')}: a jersey needs player, team, season, country and era")
    if j.get("team_type") not in ("club", "national"):
        errors.append(f"{j.get('id')}: team_type must be club or national")
    if not isinstance(j.get("number"), int) or not 1 <= j["number"] <= 99:
        errors.append(f"{j.get('id')}: number must be a whole number from 1 to 99")
    if not isinstance(j.get("ballon_dor"), bool):
        errors.append(f"{j.get('id')}: ballon_dor must be true or false")
    if not isinstance(j.get("colors"), list) or len(j["colors"]) != 2 or not all(HEX.match(x) for x in j["colors"]):
        errors.append(f"{j.get('id')}: colors must be 2 colours like #A50044")
    if not isinstance(j.get("print"), str) or not 1 <= len(j["print"]) <= 12:
        errors.append(f"{j.get('id')}: print (the name on the back) must be 1-12 characters")
    if j.get("pattern") not in PATTERNS:
        errors.append(f"{j.get('id')}: pattern must be one of {', '.join(PATTERNS)}")
    if "ink" in j and not HEX.match(str(j["ink"])):
        errors.append(f"{j.get('id')}: ink must be a colour like #FFFFFF")
    items.append(dict(j, kind="jersey"))
FOLDER = {"trophy": "trophies", "ball": "balls", "patch": "patches", "jersey": "jerseys"}
IMG = re.compile(r"^assets/(trophies|balls|patches|jerseys)/[a-z0-9-]+\.(png|webp|svg)$")
for it in items:
    if it["kind"] in FOLDER and not IMG.match(it.get("image", "")):
        errors.append(f"{it.get('id')}: image must look like assets/{FOLDER[it['kind']]}/<name>.png")

# ---------- tiers from scores (data/rarity.json) ----------
# balls: goals compared within the same competition, age across all balls
balls = [it for it in items if it["kind"] == "ball"]
for b in balls:
    if not isinstance(b.get("goals"), int) or b["goals"] < 1:
        errors.append(f"{b.get('id')}: a ball needs goals (total goals of that tournament, a whole number)")
if balls and not errors:
    top = dict(RARITY["ball"].get("top_goals", {}))   # keeps the scale steady when a ball is removed
    for b in balls:
        top[b["group"]] = max(top.get(b["group"], 0), b["goals"])
    new, old = max(b["year"] for b in balls), min(b["year"] for b in balls)
    for b in balls:
        b["_parts"] = {"goals": 10 * b["goals"] / top[b["group"]], "age": 10 * (new - b["year"]) / max(1, new - old)}
SCORES = {"scarf": ("success", "cult"), "trophy": ("prestige",), "jersey": ("greatness", "iconic")}
for it in items:
    k = it["kind"]
    if k in SCORES or k == "ball":
        # one source of truth: a hand-written tier or supply would silently disagree with rarity.json
        for bad in ("tier", "max_supply"):
            if bad in it:
                errors.append(f"{it['id']}: remove \"{bad}\"; it is calculated from the scores in data/rarity.json")
        parts = {f: score_field(it, f) for f in SCORES[k]} if k in SCORES else it.get("_parts")
        if parts:
            it["tier"], it["_score"] = tier_from(k, parts)
    elif "max_supply" in it:
        errors.append(f"{it['id']}: remove \"max_supply\"; supply comes from data/rarity.json")

seen = set()
for it in items:
    i = it.get("id", "")
    if not ID.match(i):
        errors.append(f"bad id {i!r}: use 2-40 characters a-z, 0-9 and -")
    if i in seen:
        errors.append(f"duplicate id {i!r}")
    seen.add(i)
    if it.get("tier") not in SUPPLY:
        errors.append(f"{i}: tier must be one of {', '.join(SUPPLY)}")
        continue
    it["max_supply"] = SUPPLY[it["tier"]]
    # everything here shows other people's brands (clubs, federations, makers): free to claim, swap only
    it["price"] = 0
    if it["max_supply"] < 1:
        errors.append(f"{i}: max_supply must be positive")
    it["from"], it["until"] = check_date(it, "from"), check_date(it, "until")
    if it["from"] and it["until"] and it["from"] >= it["until"]:
        errors.append(f"{i}: drop.from must be before drop.until")

def matches(it, rule):
    # limited-drop items only join a set when listed by id, so sets stay completable
    if it.get("from") or it.get("until"):
        if it["id"] not in rule.get("ids", []):
            return False
    for k, v in rule.items():
        if k == "ids":
            if it["id"] not in v:
                return False
        elif it.get(k) != v:
            return False
    return True

sets = []
for n, s in enumerate(load("sets.json")["sets"]):
    if not ID.match(s.get("id", "")):
        errors.append(f"bad set id {s.get('id')!r}")
    members = [it["id"] for it in items if matches(it, s.get("match", {}))]
    if not members:
        errors.append(f"set {s.get('id')}: its rule matches no items")
    sets.append(dict(s, items=members, sort=n))

if errors:
    print("Fix these first:\n  " + "\n  ".join(errors))
    sys.exit(1)

q = lambda v: "null" if v is None else "'" + str(v).replace("'", "''") + "'"
rows = ",\n  ".join(
    f"({q(it['id'])}, {q(it['kind'])}, {q(it['name'])}, {q(it['tier'])}, {it['max_supply']}, {it['price']:g}, "
    f"{q(it['from'])}, {q(it['until'])})" for it in items)
ids = ", ".join(q(it["id"]) for it in items)
set_rows = ",\n  ".join(
    f"({q(s['id'])}, {q(s['name'])}, {q(s['badge'])}, array[{', '.join(q(m) for m in s['items'])}]::text[], {s['sort']})"
    for s in sets)
set_ids = ", ".join(q(s["id"]) for s in sets)

sql = f"""-- generated by tools/sync_collectibles.py on {datetime.now():%Y-%m-%d %H:%M}; do not edit by hand
begin;

insert into public.collectibles (id, kind, name, tier, max_supply, price, available_from, available_until)
values
  {rows}
on conflict (id) do update set
  kind = excluded.kind, name = excluded.name, tier = excluded.tier, max_supply = excluded.max_supply,
  price = excluded.price, available_from = excluded.available_from,
  available_until = excluded.available_until, active = true, updated_at = now();

update public.collectibles set active = false, updated_at = now()
 where active and kind <> 'streak' and id not in ({ids});   -- streak medals live in the database only

insert into public.collectible_sets (id, name, badge, items, sort)
values
  {set_rows}
on conflict (id) do update set
  name = excluded.name, badge = excluded.badge, items = excluded.items, sort = excluded.sort;

delete from public.collectible_sets where id not in ({set_ids});

commit;
"""

out = os.path.join(ROOT, "supabase", "seed_collectibles.sql")
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, "w", encoding="utf-8") as f:
    f.write(sql)

count = lambda k: sum(1 for it in items if it["kind"] == k)
print(f"OK: {count('scarf')} scarves, {count('flag')} flags, {count('trophy')} trophies, {count('ball')} balls, "
      f"{count('patch')} patches, {count('jersey')} jerseys, {len(sets)} sets")
for k in ("scarf", "flag", "trophy", "ball", "patch", "jersey"):
    per = {t: sum(1 for it in items if it["kind"] == k and it["tier"] == t) for t in TIERS}
    print(f"  {k}: " + ", ".join(f"{t} {n}" for t, n in per.items()))
for s in sets:
    print(f"  {s['badge']} {s['name']}: {len(s['items'])} items")
print(f"Wrote {os.path.relpath(out, ROOT)}")
