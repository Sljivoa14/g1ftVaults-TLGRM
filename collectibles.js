// ---------- COLLECTIBLES: scarves, flags, trophies and World Cup balls ----------
// Loaded before script.js; it uses script.js's helpers (state, esc, ico, run, ask, ...)
// only when called, after both files have loaded.
//
// Two sources are joined by item id:
//  - data/*.json   how an item looks: colours, crest, country, emblem  (you edit these)
//  - the server    tier, price, supply left, drop dates, who owns which copy  (the truth)
// Only items the server knows are shown.

const COL_ID = /^[a-z0-9-]{2,40}$/;   // ids are only ever put into the page after this check

const COL = { files: {}, loaded: false, error: null };

async function loadCatalogFiles() {
  try {
    const get = f => fetch(f).then(r => { if (!r.ok) throw new Error(f + " " + r.status); return r.json(); });
    const [clubs, nations, trophies, balls, patches, jerseys] = await Promise.all(
      ["clubs", "nations", "trophies", "balls", "patches", "jerseys"].map(n => get(`data/${n}.json`)));
    COL.files = {};
    const add = (list, kind) => { for (const x of list) if (COL_ID.test(x.id)) COL.files[x.id] = { ...x, kind }; };
    add(clubs.clubs, "scarf"); add(nations.nations, "flag"); add(trophies.trophies, "trophy"); add(balls.balls, "ball"); add(patches.patches, "patch");
    add(jerseys.jerseys, "jersey");
    COL.loaded = true;
    COL.error = null;   // a retry that works clears the old error
  } catch (e) {
    COL.error = String(e.message || e);
  }
  renderAll();
}

// the server catalog by id, rebuilt only when a new state arrives (a .find per card made redraws slow)
let catIndex = { src: null, map: new Map() };
function serverItem(id) {
  const cat = state.col && state.col.catalog;
  if (!cat) return null;
  if (catIndex.src !== cat) catIndex = { src: cat, map: new Map(cat.map(c => [c.id, c])) };
  return catIndex.map.get(id);
}

// one item: the look from the files plus the live numbers from the server
function colItem(id) {
  const f = COL.files[id];
  if (!f) return null;
  const server = serverItem(id);
  if (!server) return null;   // still loading, not in the database (yet), or removed
  return {
    ...f, tier: rar(server.tier), max: server.max, minted: server.minted, price: Number(server.price),
    from: server.from, until: server.until
  };
}

const colAll = kind => Object.keys(COL.files).map(colItem).filter(it => it && (!kind || it.kind === kind));
const myCopies = () => (state.col && state.col.copies) || [];
const myCopyOf = id => myCopies().find(c => c.item === id);
const colListings = () => (state.col && state.col.listings) || [];
const colSets = () => (state.col ? state.col.sets : []);
const colBadges = () => (state.col ? state.col.badges : []);
const showcase = () => (state.col && state.col.showcase) || [];
// pins you can see: a sold, traded or removed item's copy no longer takes up one of the 6 slots
const visiblePins = () => showcase().map(id => myCopies().find(c => c.id === id))
  .filter(c => c && colItem(c.item)).map(c => ({ c, it: colItem(c.item) }));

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
  const body = "M10 44 Q65 30 120 44 T230 44 L230 86 Q175 100 120 86 T10 86 Z";
  // 8 block stripes alternating the two main colours, thin accent lines between
  let stripes = "";
  for (let i = 0; i < 8; i++) {
    stripes += `<rect x="${10 + i * 27.5}" y="20" width="27.5" height="80" fill="${i % 2 ? b : a}"/>`;
    if (i) stripes += `<rect x="${9 + i * 27.5}" y="20" width="2" height="80" fill="${x}" opacity=".8"/>`;
  }
  // tassels: a knot at the edge and two loose strands, alternating the two colours
  let fringe = "";
  for (let k = 0, y = 46; y <= 84; y += 5.4, k++) {
    const c = k % 2 ? b : a;
    fringe += `<g stroke="${c}" fill="${c}">
      <path d="M10 ${y} q-5 .6 -8.5 2.4M10 ${y + 1.2} q-5 1.2 -8 3.6M230 ${y} q5 .6 8.5 2.4M230 ${y + 1.2} q5 1.2 8 3.6" fill="none"/>
      <circle cx="10.6" cy="${y + .6}" r="1.4" stroke="none"/><circle cx="229.4" cy="${y + .6}" r="1.4" stroke="none"/></g>`;
  }
  const crest = /^assets\/crests\/[a-z0-9-]+\.(png|webp|svg)$/.test(it.crest || "") ? it.crest : `assets/crests/${it.id}.webp`;
  return `
    <div class="scarf" style="--a:${a};--b:${b}">
      <svg class="scarf-svg" viewBox="0 0 240 120" aria-hidden="true">
        <defs>
          <clipPath id="${uid}"><path d="${body}"/></clipPath>
          <pattern id="${uid}k" width="4" height="3.4" patternUnits="userSpaceOnUse">
            <path d="M0 0 L2 2.6 L4 0" fill="none" stroke="#000" stroke-opacity=".32" stroke-width=".8"/>
            <path d="M0 .9 L2 3.4 L4 .9" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width=".55"/>
          </pattern>
          <linearGradient id="${uid}f" gradientUnits="userSpaceOnUse" x1="10" y1="0" x2="230" y2="0">
            <stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset=".14" stop-color="#000" stop-opacity="0"/>
            <stop offset=".26" stop-color="#fff" stop-opacity=".18"/><stop offset=".4" stop-color="#fff" stop-opacity="0"/>
            <stop offset=".55" stop-color="#000" stop-opacity=".06"/><stop offset=".72" stop-color="#000" stop-opacity=".26"/>
            <stop offset=".86" stop-color="#000" stop-opacity=".04"/><stop offset="1" stop-color="#000" stop-opacity=".3"/>
          </linearGradient>
        </defs>
        <g clip-path="url(#${uid})">
          ${stripes}
          <path d="M10 49.5 Q65 35.5 120 49.5 T230 49.5M10 80.5 Q65 66.5 120 80.5 T230 80.5" fill="none" stroke="${x}" stroke-width="2.2" opacity=".85"/>
          <rect x="0" y="20" width="240" height="85" fill="url(#${uid}k)"/>
          <rect x="0" y="20" width="240" height="85" fill="url(#${uid}f)"/>
          <path d="M10 45 Q65 31 120 45 T230 45" fill="none" stroke="#fff" stroke-opacity=".22" stroke-width="1"/>
          <path d="M10 85 Q65 71 120 85 T230 85" fill="none" stroke="#000" stroke-opacity=".3" stroke-width="1.6"/>
        </g>
        <path d="${body}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="1.2"/>
        <g stroke-width="1.6" stroke-linecap="round">${fringe}</g>
      </svg>
      <div class="crest">${missingCrests.has(crest)
        ? `<div class="crest-ph">${esc(initials(it.name))}</div>`
        : `<img src="${esc(crest)}" alt="" loading="lazy" data-ini="${esc(initials(it.name))}" onerror="crestFallback(this)">`}</div>
    </div>`;
}

// a country is shown by its football emblem; its flag is only the stand-in for a missing picture
function flagArt(it) {
  const flag = /^assets\/flags\/[a-z-]+\.svg$/.test(it.flag || "") ? it.flag : "";
  const emblem = /^assets\/emblems\/[a-z-]+\.webp$/.test(it.emblem || "") ? it.emblem : flag;
  return `<div class="emblem-wrap"><img src="${esc(emblem)}" alt="" draggable="false" loading="lazy" data-flag="${esc(flag)}" onerror="this.onerror=null;this.src=this.dataset.flag"></div>`;
}

// Trophies and balls: the picture always comes from assets/ (never drawn here).
// A missing file shows a neutral stand-in instead, so the app keeps working.
const IMG_PATH = /^assets\/(trophies|balls|patches|jerseys)\/[a-z0-9-]+\.(png|webp|svg)$/;
function imageFallback(img) {
  missingCrests.add(img.getAttribute("src"));
  const t = document.createElement("template");
  t.innerHTML = placeholder(img.dataset.kind, img.dataset.year);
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

const placeholder = (kind, year) =>
  kind === "ball" ? ballPlaceholder(year) : kind === "patch" ? `<div class="ph-patch"></div>` : trophyPlaceholder();

function pictureArt(it, cls) {
  const src = IMG_PATH.test(it.image || "") ? it.image : "";
  const legendary = it.tier === "Legendary";
  const inner = !src || missingCrests.has(src)
    ? placeholder(it.kind, it.year)
    : `<img src="${esc(src)}" alt="" draggable="false" data-kind="${it.kind}" data-year="${Number(it.year) || ""}" onerror="imageFallback(this)">`;
  return `<div class="${cls}${legendary ? " legendary" : ""}">${inner}</div>`;
}

// Jerseys: a plain shirt in the team's two colours with the name and number on the back (no real kit design).
// A photo in assets/jerseys/<id>.png replaces it once the file exists.
// The back of a shirt on a hanger: light from the top left, mesh fabric, folds, stitched hems.
function shirtSVG(it) {
  const a = safeColor(it.colors[0]), b = safeColor(it.colors[1] || "#ffffff");
  const u = "j" + Math.random().toString(36).slice(2, 8);
  const name = String(it.name).toUpperCase();
  const num = Number(it.number) || "";
  // print colour: the second team colour, unless it's too close to the shirt (maroon on blue), then white or black
  const lum = c => { const h = c.slice(1).length === 3 ? [...c.slice(1)].map(x => x + x).join("") : c.slice(1, 7);
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0); };
  const ink = Math.abs(lum(a) - lum(b)) < .25 ? (lum(a) > .5 ? "#111111" : "#ffffff") : b;
  const fit = name.length > 9 ? ` textLength="40" lengthAdjust="spacingAndGlyphs"` : "";
  const body = "M38 13 Q50 16.5 62 13 L76 16.5 Q86 21 93 31 L85 41.5 Q80 38.5 75.5 36.5 Q73.5 50 74.5 62 Q75.5 76 74 90.5 Q50 95 26 90.5 Q24.5 76 25.5 62 Q26.5 50 24.5 36.5 Q20 38.5 15 41.5 L7 31 Q14 21 24 16.5 Z";
  const sleeves = "M76 16.5 Q86 21 93 31 L85 41.5 Q80 38.5 75.5 36.5 Q75 26 76 16.5Z M24 16.5 Q14 21 7 31 L15 41.5 Q20 38.5 24.5 36.5 Q25 26 24 16.5Z";
  const stitch = `fill="none" stroke="#000" stroke-opacity=".38" stroke-width=".45" stroke-dasharray="1.1 .9"`;
  return `
    <svg class="ph-shirt" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id="${u}c"><path d="${body}"/></clipPath>
        <pattern id="${u}m" width="2.6" height="2.6" patternUnits="userSpaceOnUse">
          <circle cx="1.3" cy="1.3" r=".55" fill="#000" fill-opacity=".16"/>
        </pattern>
        <linearGradient id="${u}x" gradientUnits="userSpaceOnUse" x1="7" y1="0" x2="93" y2="0">
          <stop offset="0" stop-color="#000" stop-opacity=".4"/><stop offset=".2" stop-color="#000" stop-opacity="0"/>
          <stop offset=".4" stop-color="#fff" stop-opacity=".18"/><stop offset=".56" stop-color="#fff" stop-opacity="0"/>
          <stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/>
        </linearGradient>
        <linearGradient id="${u}y" gradientUnits="userSpaceOnUse" x1="0" y1="13" x2="0" y2="94">
          <stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/>
          <stop offset=".82" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/>
        </linearGradient>
        <path id="${u}p" d="M31 35 Q50 30.5 69 35" fill="none"/>
      </defs>
      <path d="M50 9.6 V6.8 Q50 3 53.2 3 Q56.3 3 56.3 5.9" fill="none" stroke="#c9cdd5" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M33 14.6 L50 9.2 L67 14.6" fill="none" stroke="#7a4a2a" stroke-width="2.8" stroke-linejoin="round"/>
      <g class="cloth">
      <path d="${body}" fill="${a}"/>
      <g clip-path="url(#${u}c)">
        <path d="M75.2 40 Q73.8 52 74.6 62 Q75.4 76 74 89 M24.8 40 Q26.2 52 25.4 62 Q24.6 76 26 89" fill="none" stroke="${b}" stroke-width="1.6" opacity=".9"/>
        <path d="M90.6 28.6 L82.8 39.3 M9.4 28.6 L17.2 39.3" stroke="${b}" stroke-width="3.2"/>
        <text x="50.7" y="74.8" text-anchor="middle" font-size="31" class="num" fill="#000" fill-opacity=".2">${num}</text>
        <text x="50" y="74" text-anchor="middle" font-size="31" class="num" fill="${ink}" stroke="#000" stroke-opacity=".25" stroke-width=".6" paint-order="stroke">${num}</text>
        <text font-size="7.4" fill="${ink}"><textPath href="#${u}p" startOffset="50%" text-anchor="middle"${fit}>${esc(name)}</textPath></text>
        <path d="${sleeves}" fill="#000" fill-opacity=".1"/>
        <rect width="100" height="100" fill="url(#${u}m)"/>
        <rect width="100" height="100" fill="url(#${u}x)"/>
        <rect width="100" height="100" fill="url(#${u}y)"/>
        <path d="M30 42 Q37 51 35 65 M70 42 Q63 51 65 65 M42 85 Q44 79 41 72 M59 86 Q57 80 60 74" fill="none" stroke="#000" stroke-opacity=".14" stroke-width="1.8" stroke-linecap="round"/>
        <path d="M31.3 42 Q38.3 51 36.3 65 M71.3 42 Q64.3 51 66.3 65 M43.2 85 Q45.2 79 42.2 72" fill="none" stroke="#fff" stroke-opacity=".1" stroke-width="1.1" stroke-linecap="round"/>
        <path d="M26.3 87.6 Q50 92 73.7 87.6 M88.4 27 L80.7 37.6 M11.6 27 L19.3 37.6 M24 16.5 Q25 26 24.5 36.5 M76 16.5 Q75 26 75.5 36.5" ${stitch}/>
      </g>
      <path d="M38 13 Q50 16.5 62 13" fill="none" stroke="${b}" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M38.4 14.8 Q50 18.2 61.6 14.8" ${stitch}/>
      <path d="${body}" fill="none" stroke="#000" stroke-opacity=".38" stroke-width=".8" stroke-linejoin="round"/>
      </g>
    </svg>`;
}
function jerseyArt(it) {
  const src = IMG_PATH.test(it.image || "") ? it.image : "";
  // the photo sits over the shirt: loaded -> the shirt goes; missing -> the photo goes (and isn't asked for again)
  const img = src && !missingCrests.has(src)
    ? `<img src="${esc(src)}" alt="" draggable="false" loading="lazy" onload="const s=this.previousElementSibling;if(s)s.remove()" onerror="missingCrests.add(this.getAttribute('src'));this.remove()">`
    : "";
  // a random start point in the swing, so a grid of shirts doesn't move in lockstep
  return `<div class="jersey-wrap${it.tier === "Legendary" ? " legendary" : ""}" style="--ph:-${(Math.random() * 3.6).toFixed(2)}s">${shirtSVG(it)}${img}</div>`;
}

const colArt = it =>
  it.kind === "scarf" ? scarfArt(it)
  : it.kind === "jersey" ? jerseyArt(it)
  : it.kind === "flag" ? flagArt(it)
  : it.kind === "trophy" ? pictureArt(it, "trophy-wrap")
  : it.kind === "patch" ? pictureArt(it, "patch-wrap")
  : pictureArt(it, "ball-wrap" + (it.tier === "Legendary" ? " spin" : ""));

// the small grey line under the name
const colSubtitle = it =>
  it.kind === "scarf" ? it.country
  : it.kind === "jersey" ? `${it.team} · ${it.season}`
  : it.kind === "flag" ? it.confederation
  : it.kind === "trophy" ? it.scope
  : it.kind === "patch" ? it.country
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
    btn = `<button class="price sell" onclick="openColDetail('${it.id}', ${Number(copy.id)})">${!it.price ? "View" : copy.listed_price != null ? "Edit listing" : "Sell"}</button>`;
  } else if (listing) {
    line = `#${Number(listing.serial)} · ${esc(listing.seller_name)}`;
    btn = `<button class="price" onclick="colBuy(${Number(listing.id)})">${ico("gem")}${Number(listing.price)}</button>`;
  } else {
    line = left == null ? `${Number(it.max)} copies` : left > 0 ? `${left} of ${Number(it.max)} left` : `All ${Number(it.max)} claimed`;
    btn = owned ? `<span class="price sold">Owned #${Number(owned.serial)}</span>`
      : left === 0 ? `<span class="price sold">Sold out</span>`
      : !ds.open ? `<span class="price sold">${it.from && Date.now() < Date.parse(it.from) ? "Soon" : "Ended"}</span>`
      : `<button class="price" onclick="colClaim('${it.id}')">${ico("gem")}${it.price || "Free"}</button>`;
  }

  return `
    <div class="card col-card r-${tier.toLowerCase()}" data-col="${it.id}" ${copy ? `data-copy="${Number(copy.id)}"` : ""} ${listing ? `data-listing="${Number(listing.id)}"` : ""}
         style="--c:${safeColor(it.colors ? it.colors[0] : "#1f9d55")};--d:${(i * 0.04).toFixed(2)}s">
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
  const hit = it => !q || [it.name, it.country, it.league, it.confederation, it.scope, it.group, it.host, it.year && String(it.year),
    it.team, it.season, it.era]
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
  // scarves are all free, so a price sort would only flatten 600+ cards into one list
  if ((sort === "low" || sort === "high") && kind !== "scarf") {
    items.sort((a, b) => (sort === "low" ? a.price - b.price : b.price - a.price));
    html += items.map((it, i) => colCardHTML(it, { i })).join("");
  } else {
    // grouped by country (scarves), confederation (flags), group (trophies), decade (jerseys); balls by year
    if (kind === "ball") items.sort((a, b) => a.year - b.year);
    if (kind === "jersey") items.sort((a, b) => String(a.season).localeCompare(String(b.season)));
    const groups = new Map();
    for (const it of items) {
      const g = kind === "scarf" ? it.country
        : kind === "jersey" ? `👕 ${it.era}`
        : kind === "flag" ? it.confederation
        : kind === "trophy" ? it.group
        : kind === "patch" ? "🧥 Badges"
        : `⚽ ${it.group} balls`;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(it);
    }
    // 40+ scarf countries: each is a header you tap to open, so the tab stays short and fast (a search shows every match)
    const fold = kind === "scarf" && !q;
    shownGroups = [];
    for (const [g, list] of groups) {
      const cards = list.map((it, i) => colCardHTML(it, { i })).join("");
      if (!fold) { html += colHead(g) + cards; continue; }
      const open = openGroups.has(g);
      html += `<button class="col-head fold${open ? " open" : ""}" onclick="toggleGroup(${shownGroups.push(g) - 1})">`
        + `${esc(g)}<span>${list.length}</span></button>` + (open ? cards : "");
    }
  }
  return html;
}

const openGroups = new Set(["England"]);
let shownGroups = [];   // the headers on screen, so a button only passes a number
function toggleGroup(i) {
  const g = shownGroups[i];
  if (g === undefined) return;
  openGroups.has(g) ? openGroups.delete(g) : openGroups.add(g);
  renderMarket();   // only the market changed
}

// ---------- INVENTORY ----------
function colInventoryHTML() {
  const copies = myCopies().map(c => ({ c, it: colItem(c.item) })).filter(x => x.it);
  if (!copies.length) return "";
  return colHead(`⚽ Collection · ${copies.length}`) +
    copies.map((x, i) => colCardHTML(x.it, { copy: x.c, i })).join("");
}

// ---------- PROFILE: showcase, badges, sets ----------
let showAllSets = false;
function colProfileHTML() {
  if (!COL.loaded) return "";
  const owned = new Set(myCopies().map(c => c.item));
  const earned = new Set(colBadges());

  const pins = visiblePins();
  const slots = pins.map(x => `
      <div class="pin r-${x.it.tier.toLowerCase()}" onclick="openColDetail('${x.it.id}', ${Number(x.c.id)})">
        <div class="pin-art">${colArt(x.it)}</div><span>#${Number(x.c.serial)}</span>
      </div>`).join("") +
    Array.from({ length: 6 - pins.length }, () => `<div class="pin empty-pin">+</div>`).join("");

  // earned and started sets first; the rest only after "Show all" (there are 50+)
  const progress = colSets().map(s => {
    const have = s.items.filter(id => owned.has(id)).length;
    return { s, have, done: earned.has(s.id), pct: s.items.length ? Math.round((have / s.items.length) * 100) : 0 };
  }).sort((a, b) => b.done - a.done || b.pct - a.pct);
  const sets = (showAllSets ? progress : progress.slice(0, 8)).map(({ s, have, done, pct }) => {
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
    <div class="panel"><h4>Sets</h4>${sets}${progress.length > 8
      ? `<button class="ghost-btn" onclick="showAllSets = !showAllSets; renderProfile()">${showAllSets ? "Show fewer" : `Show all ${progress.length} sets`}</button>` : ""}</div>`;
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
    actions = (!it.price ? `<p class="muted">Free items can't be sold. You can swap them: send a trade offer from your Profile.</p>` : `
      <div class="panel">
        <h4>${listed ? "Your listing" : "Sell to other players"}</h4>
        <input class="search list-price" id="lPrice" type="number" inputmode="numeric" min="2" max="10000" step="1"
          value="${listed ? Number(copy.listed_price) : it.price}" oninput="updateListGet()">
        <p class="muted" id="lGet"></p>
        <button class="big-btn" onclick="colList(${Number(copy.id)})">${ico("gem")}${listed ? "Update price" : "List for sale"}</button>
        ${listed ? `<button class="ghost-btn" onclick="colUnlist(${Number(copy.id)})">Cancel listing</button>` : ""}
      </div>`) + `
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
    actions = `<button class="big-btn" onclick="colClaim('${it.id}')">${ico("gem")}${it.price ? "Claim for " + it.price : "Claim for free"}</button>`;
  }

  const where = it.kind === "scarf" ? esc(it.country)
    : it.kind === "jersey" ? `${esc(it.team)} · ${esc(it.season)} · #${Number(it.number)}`
    : it.kind === "ball" ? `${esc(it.group)} ${Number(it.year)} · ${esc(it.host)}`
    : it.kind === "trophy" ? `${esc(it.group)} · ${esc(it.scope)}`
    : it.kind === "patch" ? `Clothing badge · ${esc(it.country)}`
    : esc(it.confederation);
  document.getElementById("detailBody").innerHTML = `
    <div class="dt-hero col-hero r-${it.tier.toLowerCase()}" style="--c:${safeColor(it.colors ? it.colors[0] : "#1f9d55")}">${colArt(it)}</div>
    <h2>${esc(it.name)}</h2>
    <p class="muted">${where}</p>
    <div class="rarity-big" style="--r:${RARITY[it.tier].color}">${it.tier}</div>
    <div class="panel">
      ${copy ? `<div class="odd"><span>Your copy</span><span style="color:#fff">#${Number(copy.serial)} / ${Number(it.max)}</span></div>` : ""}
      ${listing ? `<div class="odd"><span>Copy</span><span style="color:#fff">#${Number(listing.serial)} / ${Number(it.max)} · by ${esc(listing.seller_name)}</span></div>` : ""}
      <div class="odd"><span>Claim price</span><span style="color:#fff">${it.price ? ico("gem") + " " + it.price + " Stars" : "Free"}</span></div>
      <div class="odd"><span>Supply</span><span style="color:#fff">${left == null ? it.max + " copies" : (it.minted + " claimed · " + left + " left")}</span></div>
      ${it.until ? `<div class="odd"><span>Limited drop</span><span style="color:#ffd23f">${esc(ds.text)}</span></div>` : ""}
    </div>
    ${actions}
    <button class="ghost-btn" onclick="closeDetail()">Close</button>`;
  if (copy && it.price) updateListGet();
  document.getElementById("detail").classList.add("show");
  haptic("light");
}

// ---------- ACTIONS ----------
function badgeNote(badges) {
  return badges && badges.length ? "\n\n🏅 New badge: " + badges.map(b => b.badge + " " + b.name).join(", ") : "";
}

function colClaim(id) {
  const it = colItem(id);
  if (!it) return;
  if (state.balance < it.price) {
    return needStars(it.price);
  }
  ask("Claim " + it.name, (it.price ? "Price: " + it.price + " Stars" : "Free") + "\nYou get copy #" + (it.minted + 1) + " of " + it.max + " (if nobody beats you to it)",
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
  const price = readListPrice();
  if (!(price >= 2 && price <= 10000)) return fail(new Error("Price must be a whole number from 2 to 10000"));
  run("clist", null, { copyId, price })
    .then(d => {
      closeDetail(); applyState(d.state); haptic("success");
      ask("Listed", "It's on the market for " + price + " Stars.\nYou get " + afterFee(price) + " Stars when someone buys it.", [{ type: "close" }]);
    })
    .catch(fail);
}

function colUnlist(copyId) {
  run("cunlist", null, { copyId })
    .then(d => { closeDetail(); applyState(d.state); haptic("success"); })
    .catch(fail);
}

function colBuy(copyId) {
  const l = colListings().find(x => x.id === copyId);
  const it = l && colItem(l.item);
  if (!it) return;
  if (myCopyOf(it.id)) { ask("Already yours", "You already own a copy of " + it.name + ".", [{ type: "close" }]); return; }
  ask("Buy " + it.name + " #" + l.serial, "Price: " + l.price + " Stars\nSold by " + l.seller_name,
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
  const cur = visiblePins().map(x => x.c.id);   // saving this also drops hidden pins for good
  let next;
  if (cur.includes(copyId)) next = cur.filter(x => x !== copyId);
  else if (cur.length >= 6) return fail(new Error("You can pin up to 6. Unpin one first."));
  else next = [...cur, copyId];
  run("showcase", null, { ids: next })
    .then(d => { closeDetail(); applyState(d.state); haptic("success"); })
    .catch(fail);
}
