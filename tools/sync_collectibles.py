"""
Sync the collectibles in data/*.json (clubs, nations, trophies, balls, patches, sets) into the database.

    python tools/sync_collectibles.py

It checks the data files, then writes supabase/seed_collectibles.sql. Paste that file
into Supabase > SQL Editor and run it (or ask Claude to run it).

What the SQL does:
- adds new items, and updates name, tier, supply, price and drop dates of existing ones
- items you removed from the files are hidden (active = false), never deleted, because
  players may already own copies of them
- sets are rebuilt from their rules in data/sets.json

Lowering max_supply below what's already been claimed fails on purpose: the database
refuses to have more copies than the maximum.
"""
import json, os, re, sys
from datetime import datetime

sys.stdout.reconfigure(encoding="utf-8")   # so Windows terminals can print the badge emoji
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SUPPLY = {"Common": 1000, "Rare": 500, "Epic": 200, "Legendary": 50}
ID = re.compile(r"^[a-z0-9-]{2,40}$")
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")

errors = []

def load(name):
    with open(os.path.join(ROOT, "data", name), encoding="utf-8") as f:
        return json.load(f)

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
IMG = re.compile(r"^assets/(trophies|balls|patches)/[a-z0-9-]+\.(png|webp|svg)$")
for t in load("trophies.json")["trophies"]:
    items.append(dict(t, kind="trophy"))
for b in load("balls.json")["balls"]:
    if not isinstance(b.get("year"), int) or not b.get("host"):
        errors.append(f"{b.get('id')}: a ball needs a year (number) and a host country")
    if b.get("group") not in ("World Cup", "Euro", "Champions League"):
        errors.append(f"{b.get('id')}: group must be World Cup, Euro or Champions League")
    items.append(dict(b, kind="ball"))
for p in load("patches.json")["patches"]:
    items.append(dict(p, kind="patch"))
FOLDER = {"trophy": "trophies", "ball": "balls", "patch": "patches"}
for it in items:
    if it["kind"] in FOLDER and not IMG.match(it.get("image", "")):
        errors.append(f"{it.get('id')}: image must look like assets/{FOLDER[it['kind']]}/<name>.png")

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
    it["max_supply"] = int(it.get("max_supply") or SUPPLY[it["tier"]])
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
 where active and id not in ({ids});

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
print(f"OK: {count('scarf')} scarves, {count('flag')} flags, {count('trophy')} trophies, {count('ball')} balls, {count('patch')} patches, {len(sets)} sets")
for s in sets:
    print(f"  {s['badge']} {s['name']}: {len(s['items'])} items")
print(f"Wrote {os.path.relpath(out, ROOT)}")
