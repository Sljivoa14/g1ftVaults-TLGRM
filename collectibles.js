// ---------- COLLECTIBLES: scarves, flags, trophies and World Cup balls ----------
// Loaded before script.js; it uses script.js's helpers (state, esc, ico, run, ask, ...)
// only when called, after both files have loaded.
//
// Two sources are joined by item id:
//  - data/*.json   how an item looks: colours, crest, league, flag file  (you edit these)
//  - the server    tier, price, supply left, drop dates, who owns which copy  (the truth)
// Online only items the server knows are shown. In demo mode the JSON alone is shown.

const COL_SUPPLY = { Common: 1000, Rare: 500, Epic: 200, Legendary: 50 };
const COL_PRICE = { Common: 20, Rare: 50, Epic: 120, Legendary: 300 };
const COL_ID = /^[a-z0-9-]{2,40}$/;   // ids are only ever put into the page after this check

const COL = { files: {}, sets: [], loaded: false, error: null };

async function loadCatalogFiles() {
  try {
    const get = f => fetch(f).then(r => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); });
    const [clubs, nations, trophies, balls, sets] = await Promise.all(
      ["clubs", "nations", "trophies", "balls", "sets"].map(n => get(`data/${n}.json`)));
    COL.files = {};
    const add = (list, kind) => { for (const x of list) if (COL_ID.test(x.id)) COL.files[x.id] = { ...x, kind }; };
    add(clubs.clubs, "scarf"); add(nations.nations, "flag"); add(trophies.trophies, "trophy"); add(balls.balls, "ball");
    // demo-mode sets: resolve each rule against the files (online the server sends them)
    const all = Object.values(COL.files);
    // (limited-drop items only join a set when listed by id, same as tools/sync_collectibles.py)
    COL.sets = sets.sets.map(s => ({
      ...s, items: all.filter(it => (!it.drop || (s.match.ids || []).includes(it.id)) &&
        Object.entries(s.match || {}).every(([k, v]) => k === "ids" ? v.includes(it.id) : it[k] === v)).map(it => it.id)
    }));
    COL.loaded = true;
  } catch (e) {
    COL.error = String(e.message || e);
  }
  renderAll();
}

// one item: the look from the files plus the live numbers from the server
function colItem(id) {
  const f = COL.files[id];
  if (!f) return null;
  const server = state.col && state.col.catalog.find(c => c.id === id);
  if (ONLINE && !server) return null;   // not in the database (yet), or removed
  const tier = rar(server ? server.tier : f.tier);
  return {
    ...f, tier,
    max: server ? server.max : (f.max_supply || COL_SUPPLY[tier]),
    minted: server ? server.minted : null,
    price: Number(server ? server.price : (f.price || COL_PRICE[tier])),
    from: server ? server.from : f.drop && f.drop.from,
    until: server ? server.until : f.drop && f.drop.until
  };
}

const colAll = kind => Object.keys(COL.files).map(colItem).filter(it => it && (!kind || it.kind === kind));
const myCopies = () => (state.col && state.col.copies) || [];
const myCopyOf = id => myCopies().find(c => c.item === id);
const colListings = () => (state.col && state.col.listings) || [];
const colSets = () => (state.col ? state.col.sets : COL.sets);
const colBadges = () => (state.col ? state.col.badges : []);
const showcase = () => (state.col && state.col.showcase) || [];

// where an item's drop window stands right now
function dropStatus(it) {
  const now = Date.now();
  if (it.from && now < Date.parse(it.from)) return { open: false, text: "Starts " + timeLeft(Date.parse(it.from) - now) };
  if (it.until && now >= Date.parse(it.until)) return { open: false, text: "Drop ended" };
  if (it.until) return { open: true, text: "Ends in " + timeLeft(Date.parse(it.until) - now) };
  return { open: true, text: "" };
}
function timeLeft(ms) {
  const h = Math.floor(ms / 3600000);
  return h >= 48 ? Math.floor(h / 24) + "d" : h >= 1 ? h + "h" : Math.max(1, Math.floor(ms / 60000)) + "m";
}

// ---------- ART ----------
const initials = name => name.replace(/^(FC|FK|AS|AC|HŠK|RB|SL)\s+/i, "").split(/[\s-]+/).map(w => w[0]).join("").slice(0, 3).toUpperCase();

// a missing crest becomes a badge in the club's colours (text only, never HTML)
const missingCrests = new Set();   // image files asked for once; after that the placeholder is drawn straight away
function crestFallback(img) {
  missingCrests.add(img.getAttribute("src"));
  const b = document.createElement("div");
  b.className = "crest-ph";
  b.textContent = img.dataset.ini || "?";
  img.replaceWith(b);
}

function scarfArt(it) {
  const [a, b, x] = [safeColor(it.colors[0]), safeColor(it.colors[1] || "#ffffff"), safeColor(it.colors[2] || it.colors[1] || "#ffffff")];
  const uid = "s" + Math.random().toString(36).slice(2, 8);
  // 8 block stripes alternating the two main colours, thin accent lines between
  let stripes = "";
  for (let i = 0; i < 8; i++) {
    stripes += `<rect x="${10 + i * 27.5}" y="20" width="27.5" height="80" fill="${i % 2 ? b : a}"/>`;
    if (i) stripes += `<rect x="${9 + i * 27.5}" y="20" width="2" height="80" fill="${x}" opacity=".8"/>`;
  }
  let fringe = "";
  for (let y = 44; y <= 86; y += 6) {
    fringe += `<line x1="4" y1="${y}" x2="10" y2="${y + 1}"/><line x1="230" y1="${y + 1}" x2="236" y2="${y}"/>`;
  }
  const crest = /^assets\/crests\/[a-z0-9-]+\.(png|webp|svg)$/.test(it.crest || "") ? it.crest : `assets/crests/${it.id}.png`;
  return `
    <div class="scarf" style="--a:${a};--b:${b}">
      <svg class="scarf-svg" viewBox="0 0 240 120" aria-hidden="true">
        <defs><clipPath id="${uid}"><path d="M10 44 Q65 30 120 44 T230 44 L230 86 Q175 100 120 86 T10 86 Z"/></clipPath></defs>
        <g clip-path="url(#${uid})">${stripes}</g>
        <path d="M10 44 Q65 30 120 44 T230 44 L230 86 Q175 100 120 86 T10 86 Z" fill="none" stroke="rgba(0,0,0,.35)" stroke-width="2"/>
        <g stroke="${a}" stroke-width="2.5" stroke-linecap="round">${fringe}</g>
      </svg>
      <div class="crest">${missingCrests.has(crest)
        ? `<div class="crest-ph">${esc(initials(it.name))}</div>`
        : `<img src="${esc(crest)}" alt="" data-ini="${esc(initials(it.name))}" onerror="crestFallback(this)">`}</div>
    </div>`;
}

function flagArt(it) {
  const file = /^assets\/flags\/[a-z-]+\.svg$/.test(it.flag || "") ? it.flag : "";
  return `<div class="flag-wrap${it.tier === "Legendary" ? " wave" : ""}"><img src="${esc(file)}" alt="" draggable="false"></div>`;
}

// Trophies and balls: the picture always comes from assets/ (never drawn here).
// A missing file shows a neutral stand-in instead, so the app keeps working.
const IMG_PATH = /^assets\/(trophies|balls)\/[a-z0-9-]+\.(png|webp|svg)$/;
function imageFallback(img) {
  missingCrests.add(img.getAttribute("src"));
  const t = document.createElement("template");
  t.innerHTML = img.dataset.kind === "ball" ? ballPlaceholder(img.dataset.year) : trophyPlaceholder();
  img.replaceWith(t.content.firstElementChild);
}
// a plain cup outline, the same for every trophy: no real trophy design
const trophyPlaceholder = () => `
  <svg class="ph-trophy" viewBox="0 0 100 100" aria-hidden="true">
    <path d="M30 18h40v18a20 20 0 0 1-40 0Z" fill="rgba(255,255,255,.16)" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
    <path d="M30 24H18v6a12 12 0 0 0 12 12M70 24h12v6a12 12 0 0 1-12 12" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
    <path d="M50 56v14M38 84h24l-3-14H41Z" fill="rgba(255,255,255,.16)" stroke="currentColor" stroke-width="4" stroke-linejoin="round"/>
  </svg>`;
// a plain shaded ball with the year on it: no real match-ball design
const ballPlaceholder = year => `<div class="ph-ball"><span>${Number(year) || ""}</span></div>`;

function pictureArt(it, cls) {
  const src = IMG_PATH.test(it.image || "") ? it.image : "";
  const legendary = it.tier === "Legendary";
  const inner = !src || missingCrests.has(src)
    ? (it.kind === "ball" ? ballPlaceholder(it.year) : trophyPlaceholder())
    : `<img src="${esc(src)}" alt="" draggable="false" data-kind="${it.kind}" data-year="${Number(it.year) || ""}" onerror="imageFallback(this)">`;
  return `<div class="${cls}${legendary ? " legendary" : ""}">${inner}</div>`;
}

const colArt = it =>
  it.kind === "scarf" ? scarfArt(it)
  : it.kind === "flag" ? flagArt(it)
  : it.kind === "trophy" ? pictureArt(it, "trophy-wrap")
  : pictureArt(it, "ball-wrap" + (it.tier === "Legendary" ? " spin" : ""));

// the small grey line under the name
const colSubtitle = it =>
  it.kind === "scarf" ? it.league
  : it.kind === "flag" ? it.confederation
  : it.kind === "trophy" ? it.scope
  : `${Number(it.year)} · ${it.host}`;

// ---------- CARDS ----------
function colCardHTML(it, { copy = null, listing = null, i = 0 } = {}) {
  const tier = it.tier;
  const owned = myCopyOf(it.id);
  const ds = dropStatus(it);
  const left = it.minted == null ? null : it.max - it.minted;
  const sub = colSubtitle(it);

  let line, btn;
  if (copy) {
    line = `#${Number(copy.serial)} / ${Number(it.max)}`;
    btn = `<button class="price sell" onclick="openColDetail('${it.id}', ${Number(copy.id)})">${copy.listed_price != null ? "Edit listing" : "Sell"}</button>`;
  } else if (listing) {
    line = `#${Number(listing.serial)} · ${esc(listing.seller_name)}`;
    btn = `<button class="price" onclick="colBuy(${Number(listing.id)})">${ico("gem")}${Number(listing.price)}</button>`;
  } else {
    line = left == null ? `${Number(it.max)} copies` : left > 0 ? `${left} of ${Number(it.max)} left` : `All ${Number(it.max)} claimed`;
    btn = owned ? `<span class="price sold">Owned #${Number(owned.serial)}</span>`
      : left === 0 ? `<span class="price sold">Sold out</span>`
      : !ds.open ? `<span class="price sold">${it.from && Date.now() < Date.parse(it.from) ? "Soon" : "Ended"}</span>`
      : `<button class="price" onclick="colClaim('${it.id}')">${ico("gem")}${it.price}</button>`;
  }

  return `
    <div class="card col-card r-${tier.toLowerCase()}" data-col="${it.id}" ${copy ? `data-copy="${Number(copy.id)}"` : ""} ${listing ? `data-listing="${Number(listing.id)}"` : ""}
         style="--c:${safeColor(it.kind === "scarf" ? it.colors[0] : "#1f9d55")};--d:${(i * 0.04).toFixed(2)}s">
      <div class="rarity" style="--r:${RARITY[tier].color}">${tier}</div>
      ${it.until ? `<div class="drop-tag">${esc(ds.text || "Limited")}</div>` : ""}
      <div class="col-art">${colArt(it)}</div>
      <h3>${esc(it.name)}</h3>
      <div class="col-sub">${esc(sub || "")}</div>
      <div class="col-line">${line}</div>
      ${copy && copy.listed_price != null ? `<div class="sale-tag">Listed for ${Number(copy.listed_price)}</div>` : ""}
      ${copy && inOpenOffer(copy.id) ? `<div class="sale-tag">In a trade offer</div>` : ""}
      <div class="row">${btn}</div>
    </div>`;
}

const colHead = text => `<div class="col-head">${esc(text)}</div>`;

// ---------- MARKET TAB ----------
function renderColMarket(kind) {
  grid.innerHTML = colMarketHTML(kind) || `<div class="empty">Nothing here yet</div>`;
}

// the cards for one kind, with section headers; "" when nothing matches
function colMarketHTML(kind) {
  if (COL.error) return `<div class="empty">Couldn't load the collection.<br>${esc(COL.error)}</div>`;
  if (!COL.loaded) return `<div class="empty">Loading...</div>`;

  const q = query.trim().toLowerCase();
  const hit = it => !q || [it.name, it.country, it.league, it.confederation, it.scope, it.group, it.host, it.year && String(it.year)]
    .some(v => v && v.toLowerCase().includes(q));
  let items = colAll(kind).filter(hit);
  if (!items.length) return "";

  let html = "";
  // limited-time drops first
  const drops = items.filter(it => it.until);
  if (drops.length) html += colHead("⏳ Limited drops") + drops.map((it, i) => colCardHTML(it, { i })).join("");

  // other players' copies for sale
  const sales = colListings().map(l => ({ l, it: colItem(l.item) })).filter(x => x.it && x.it.kind === kind && hit(x.it));
  if (sales.length) html += colHead("💱 From players") + sales.map((x, i) => colCardHTML(x.it, { listing: x.l, i })).join("");

  items = items.filter(it => !it.until);
  if (sort === "low" || sort === "high") {
    items.sort((a, b) => (sort === "low" ? a.price - b.price : b.price - a.price));
    html += items.map((it, i) => colCardHTML(it, { i })).join("");
  } else {
    // grouped by league (scarves), confederation (flags), group (trophies); balls by year
    if (kind === "ball") items.sort((a, b) => a.year - b.year);
    const groups = new Map();
    for (const it of items) {
      const g = kind === "scarf" ? (it.region || it.league)
        : kind === "flag" ? it.confederation
        : kind === "trophy" ? it.group
        : "⚽ World Cup balls";
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(it);
    }
    for (const [g, list] of groups) html += colHead(g) + list.map((it, i) => colCardHTML(it, { i })).join("");
  }
  return html;
}

// ---------- INVENTORY ----------
function colInventoryHTML() {
  const copies = myCopies().map(c => ({ c, it: colItem(c.item) })).filter(x => x.it);
  if (!copies.length) return "";
  return colHead(`⚽ Collection · ${copies.length}`) +
    copies.map((x, i) => colCardHTML(x.it, { copy: x.c, i })).join("");
}

// ---------- PROFILE: showcase, badges, sets ----------
function colProfileHTML() {
  if (!COL.loaded) return "";
  const owned = new Set(myCopies().map(c => c.item));
  const earned = new Set(colBadges());

  const pins = showcase().map(id => myCopies().find(c => c.id === id)).filter(Boolean)
    .map(c => ({ c, it: colItem(c.item) })).filter(x => x.it);
  const slots = pins.map(x => `
      <div class="pin r-${x.it.tier.toLowerCase()}" onclick="openColDetail('${x.it.id}', ${Number(x.c.id)})">
        <div class="pin-art">${colArt(x.it)}</div><span>#${Number(x.c.serial)}</span>
      </div>`).join("") +
    Array.from({ length: 6 - pins.length }, () => `<div class="pin empty-pin">+</div>`).join("");

  const sets = colSets().map(s => {
    const have = s.items.filter(id => owned.has(id)).length;
    const done = earned.has(s.id);
    const pct = s.items.length ? Math.round((have / s.items.length) * 100) : 0;
    return `
      <div class="set-row${done ? " done" : ""}">
        <span class="set-badge">${esc(s.badge)}</span>
        <div class="set-info">
          <div class="set-name"><span>${esc(s.name)}</span><span>${done ? "Badge earned" : have + " / " + s.items.length}</span></div>
          <div class="set-bar"><i style="width:${done ? 100 : pct}%"></i></div>
        </div>
      </div>`;
  }).join("");

  const badges = colSets().filter(s => earned.has(s.id));
  return `
    <div class="panel">
      <h4>Showcase</h4>
      <p class="muted">Pin up to 6 collectibles: open one in your Inventory and tap Pin.</p>
      <div class="showcase">${slots}</div>
    </div>
    ${badges.length ? `<div class="panel"><h4>Badges</h4><div class="badges">${badges.map(s =>
      `<span class="badge" title="${esc(s.name)}">${esc(s.badge)}<small>${esc(s.name)}</small></span>`).join("")}</div></div>` : ""}
    <div class="panel"><h4>Sets</h4>${sets}</div>`;
}

// ---------- DETAIL POPUP ----------
function openColDetail(id, copyId = null) {
  if (!COL_ID.test(id)) return;
  const it = colItem(id);
  if (!it) return;
  const copy = copyId != null ? myCopies().find(c => c.id === Number(copyId)) : null;
  const listing = !copy && copyId != null ? colListings().find(l => l.id === Number(copyId)) : null;
  const ds = dropStatus(it);
  const left = it.minted == null ? null : it.max - it.minted;
  const listed = copy && copy.listed_price != null;
  const pinned = copy && showcase().includes(copy.id);

  let actions;
  if (copy) {
    actions = `
      <div class="panel">
        <h4>${listed ? "Your listing" : "Sell to other players"}</h4>
        <input class="search list-price" id="lPrice" type="number" inputmode="decimal" min="1" max="10000" step="0.1"
          value="${listed ? Number(copy.listed_price) : it.price}" oninput="updateListGet()">
        <p class="muted" id="lGet"></p>
        <button class="big-btn" onclick="colList(${Number(copy.id)})">${ico("gem")}${listed ? "Update price" : "List for sale"}</button>
        ${listed ? `<button class="ghost-btn" onclick="colUnlist(${Number(copy.id)})">Cancel listing</button>` : ""}
      </div>
      <button class="ghost-btn" onclick="togglePin(${Number(copy.id)})">${pinned ? "Unpin from profile" : "📌 Pin to profile"}</button>`;
  } else if (listing) {
    actions = `<button class="big-btn" onclick="colBuy(${Number(listing.id)})">Buy #${Number(listing.serial)} for ${Number(listing.price)}</button>
      <button class="ghost-btn" onclick="closeDetail(); openTradeBuilder({ copyId: ${Number(listing.id)} })">🤝 Offer ${esc(listing.seller_name)} a trade instead</button>`;
  } else if (myCopyOf(id)) {
    actions = `<button class="big-btn" disabled>You own #${Number(myCopyOf(id).serial)}</button>`;
  } else if (left === 0) {
    actions = `<button class="big-btn" disabled>Sold out</button>`;
  } else if (!ds.open) {
    actions = `<button class="big-btn" disabled>${esc(ds.text)}</button>`;
  } else {
    actions = `<button class="big-btn" onclick="colClaim('${it.id}')">${ico("gem")}Claim for ${it.price}</button>`;
  }

  const where = it.kind === "scarf" ? `${esc(it.league)} · ${esc(it.country)}`
    : it.kind === "ball" ? `World Cup ${Number(it.year)} · ${esc(it.host)}`
    : it.kind === "trophy" ? `${esc(it.group)} · ${esc(it.scope)}`
    : esc(it.confederation);
  document.getElementById("detailBody").innerHTML = `
    <div class="dt-hero col-hero r-${it.tier.toLowerCase()}" style="--c:${safeColor(it.kind === "scarf" ? it.colors[0] : "#1f9d55")}">${colArt(it)}</div>
    <h2>${esc(it.name)}</h2>
    <p class="muted">${where}</p>
    <div class="rarity-big" style="--r:${RARITY[it.tier].color}">${it.tier}</div>
    <div class="panel">
      ${copy ? `<div class="odd"><span>Your copy</span><span style="color:#fff">#${Number(copy.serial)} / ${Number(it.max)}</span></div>` : ""}
      ${listing ? `<div class="odd"><span>Copy</span><span style="color:#fff">#${Number(listing.serial)} / ${Number(it.max)} · by ${esc(listing.seller_name)}</span></div>` : ""}
      <div class="odd"><span>Claim price</span><span style="color:#fff">${ico("gem")} ${it.price} TON</span></div>
      <div class="odd"><span>Supply</span><span style="color:#fff">${left == null ? it.max + " copies" : (it.minted + " claimed · " + left + " left")}</span></div>
      ${it.until ? `<div class="odd"><span>Limited drop</span><span style="color:#ffd23f">${esc(ds.text)}</span></div>` : ""}
    </div>
    ${actions}
    <button class="ghost-btn" onclick="closeDetail()">Close</button>`;
  if (copy) updateListGet();
  document.getElementById("detail").classList.add("show");
  haptic("light");
}

// ---------- ACTIONS ----------
function needTelegram() {
  if (ONLINE) return false;
  ask("Open in Telegram", "Claiming and trading collectibles works inside the Telegram app.", [{ type: "close" }]);
  return true;
}

function badgeNote(badges) {
  return badges && badges.length ? "\n\n🏅 New badge: " + badges.map(b => b.badge + " " + b.name).join(", ") : "";
}

function colClaim(id) {
  if (needTelegram()) return;
  const it = colItem(id);
  if (!it) return;
  if (state.balance < it.price) {
    haptic("error");
    ask("Not enough TON", "You need " + it.price + " TON but have " + state.balance.toFixed(1) + ".", [{ type: "close" }]);
    return;
  }
  ask("Claim " + it.name, "Price: " + it.price + " TON\nYou get copy #" + (it.minted + 1) + " of " + it.max + " (if nobody beats you to it)",
    [{ id: "go", type: "default", text: "Claim" }, { type: "cancel" }],
    btn => {
      if (btn !== "go") return;
      run("claim", null, { itemId: id, price: it.price })
        .then(d => {
          closeDetail();
          applyState(d.state);
          haptic("success");
          confetti();
          ask("It's yours!", it.name + " #" + d.result.serial + " / " + d.result.max + badgeNote(d.result.badges), [{ type: "close" }]);
        })
        .catch(fail);
    });
}

function colList(copyId) {
  if (needTelegram()) return;
  const price = readListPrice();
  if (!(price >= 1 && price <= 10000)) return fail(new Error("Price must be between 1 and 10000 TON"));
  if (round1(price) !== price) return fail(new Error("Use at most one decimal"));
  run("clist", null, { copyId, price })
    .then(d => {
      closeDetail(); applyState(d.state); haptic("success");
      ask("Listed", "It's on the market for " + price + " TON.\nYou get " + afterFee(price) + " TON when someone buys it.", [{ type: "close" }]);
    })
    .catch(fail);
}

function colUnlist(copyId) {
  run("cunlist", null, { copyId })
    .then(d => { closeDetail(); applyState(d.state); haptic("success"); })
    .catch(fail);
}

function colBuy(copyId) {
  if (needTelegram()) return;
  const l = colListings().find(x => x.id === copyId);
  const it = l && colItem(l.item);
  if (!it) return;
  if (myCopyOf(it.id)) { ask("Already yours", "You already own a copy of " + it.name + ".", [{ type: "close" }]); return; }
  ask("Buy " + it.name + " #" + l.serial, "Price: " + l.price + " TON\nSold by " + l.seller_name,
    [{ id: "go", type: "default", text: "Buy" }, { type: "cancel" }],
    btn => {
      if (btn !== "go") return;
      run("cbuy", null, { copyId, price: l.price })
        .then(d => {
          closeDetail(); applyState(d.state); haptic("success"); confetti();
          const note = badgeNote(d.result && d.result.badges);
          if (note) ask("Bought!", it.name + " #" + l.serial + note, [{ type: "close" }]);
        })
        .catch(fail);
    });
}

function togglePin(copyId) {
  const cur = showcase();
  let next;
  if (cur.includes(copyId)) next = cur.filter(x => x !== copyId);
  else if (cur.length >= 6) return fail(new Error("You can pin up to 6. Unpin one first."));
  else next = [...cur, copyId];
  run("showcase", null, { ids: next })
    .then(d => { closeDetail(); applyState(d.state); haptic("success"); })
    .catch(fail);
}
