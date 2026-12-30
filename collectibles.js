// ---------- COLLECTIBLES: scarves, flags, trophies and World Cup balls ----------
// Loaded before script.js; it uses script.js's helpers (state, esc, ico, run, ask, ...)
// only when called, after both files have loaded.
//
// Two sources are joined by item id:
//  - data/*.json   how an item looks: colours, crest, country, emblem  (you edit these)
//  - the server    tier, price, supply left, drop dates, who owns which copy  (the truth)
// Only items the server knows are shown.

const COL_ID = /^[a-z0-9-]{2,40}$/; // ids are only ever put into the page after this check

const COL = { files: {}, loaded: false, error: null };

async function loadCatalogFiles() {
  try {
    const get = f =>
      fetch(f).then(r => {
        if (!r.ok) {
          throw new Error(f + " " + r.status);
        }
        return r.json();
      });
    const [clubs, nations, trophies, balls, patches, jerseys, streaks] = await Promise.all(
      ["clubs", "nations", "trophies", "balls", "patches", "jerseys", "streaks"].map(n =>
        get(`data/${n}.json`)
      )
    );
    COL.files = {};
    const add = (list, kind) => {
      for (const x of list) {
        if (COL_ID.test(x.id)) {
          COL.files[x.id] = { ...x, kind };
        }
      }
    };
    add(clubs.clubs, "scarf");
    add(nations.nations, "flag");
    add(trophies.trophies, "trophy");
    add(balls.balls, "ball");
    add(patches.patches, "patch");
    add(jerseys.jerseys, "jersey");
    add(streaks.streaks, "streak");
    COL.loaded = true;
    COL.error = null; // a retry that works clears the old error
  } catch (e) {
    COL.error = String(e.message || e);
  }
  renderAll();
}

// the server catalog by id, rebuilt only when a new state arrives (a .find per card made redraws slow)
let catIndex = { src: null, map: new Map() };
function serverItem(id) {
  const cat = state.col && state.col.catalog;
  if (!cat) {
    return null;
  }
  if (catIndex.src !== cat) {
    catIndex = { src: cat, map: new Map(cat.map(c => [c.id, c])) };
  }
  return catIndex.map.get(id);
}

// one item: the look from the files plus the live numbers from the server
function colItem(id) {
  const f = COL.files[id];
  if (!f) {
    return null;
  }
  const server = serverItem(id);
  if (!server) {
    return null; // still loading, not in the database (yet), or removed
  }
  return {
    ...f,
    tier: rar(server.tier),
    max: server.max,
    minted: server.minted,
    price: Number(server.price),
    from: server.from,
    until: server.until
  };
}

const colAll = kind =>
  Object.keys(COL.files)
    .map(colItem)
    .filter(it => it && (!kind || it.kind === kind));
const myCopies = () => (state.col && state.col.copies) || [];
const myCopyOf = id => myCopies().find(c => c.item === id);
const colListings = () => (state.col && state.col.listings) || [];
const colSets = () => (state.col ? state.col.sets : []);
const colBadges = () => (state.col ? state.col.badges : []);
const showcase = () => (state.col && state.col.showcase) || [];
// pins you can see: a sold, traded or removed item's copy no longer takes up one of the 6 slots
const visiblePins = () =>
  showcase()
    .map(id => myCopies().find(c => c.id === id))
    .filter(c => c && colItem(c.item))
    .map(c => ({ c, it: colItem(c.item) }));

// where an item's drop window stands right now
function dropStatus(it) {
  const now = Date.now();
  if (it.from && now < Date.parse(it.from)) {
    return { open: false, text: "Starts " + timeLeft(Date.parse(it.from) - now) };
  }
  if (it.until && now >= Date.parse(it.until)) {
    return { open: false, text: "Drop ended" };
  }
  if (it.until) {
    return { open: true, text: "Ends in " + timeLeft(Date.parse(it.until) - now) };
  }
  return { open: true, text: "" };
}
function timeLeft(ms) {
  const h = Math.floor(ms / 3600000);
  return h >= 48
    ? Math.floor(h / 24) + "d"
    : h >= 1
      ? h + "h"
      : Math.max(1, Math.floor(ms / 60000)) + "m";
}

// ---------- ART ----------
const initials = name =>
  name
    .replace(/^(FC|FK|AS|AC|HŠK|RB|SL)\s+/i, "")
    .split(/[\s-]+/)
    .map(w => w[0])
    .join("")
    .slice(0, 3)
    .toUpperCase();

// a missing crest becomes a badge in the club's colours (text only, never HTML)
const missingCrests = new Set(); // image files asked for once; after that the placeholder is drawn straight away
function crestFallback(img) {
  missingCrests.add(img.getAttribute("src"));
  const b = document.createElement("div");
  b.className = "crest-ph";
  b.textContent = img.dataset.ini || "?";
  img.replaceWith(b);
}

function scarfArt(it) {
  const [a, b, x] = [
    safeColor(it.colors[0]),
    safeColor(it.colors[1] || "#ffffff"),
    safeColor(it.colors[2] || it.colors[1] || "#ffffff")
  ];
  const uid = "s" + Math.random().toString(36).slice(2, 8);
  const body = "M10 44 Q65 30 120 44 T230 44 L230 86 Q175 100 120 86 T10 86 Z";
  // 8 block stripes alternating the two main colours, thin accent lines between
  let stripes = "";
  for (let i = 0; i < 8; i++) {
    stripes += `<rect x="${10 + i * 27.5}" y="20" width="27.5" height="80" fill="${i % 2 ? b : a}"/>`;
    if (i) {
      stripes += `<rect x="${9 + i * 27.5}" y="20" width="2" height="80" fill="${x}" opacity=".8"/>`;
    }
  }
  // tassels: a knot at the edge and two loose strands, alternating the two colours
  let fringe = "";
  for (let k = 0, y = 46; y <= 84; y += 5.4, k++) {
    const c = k % 2 ? b : a;
    fringe += `<g stroke="${c}" fill="${c}">
      <path d="M10 ${y} q-5 .6 -8.5 2.4M10 ${y + 1.2} q-5 1.2 -8 3.6M230 ${y} q5 .6 8.5 2.4M230 ${y + 1.2} q5 1.2 8 3.6" fill="none"/>
      <circle cx="10.6" cy="${y + 0.6}" r="1.4" stroke="none"/><circle cx="229.4" cy="${y + 0.6}" r="1.4" stroke="none"/></g>`;
  }
  const crest = /^assets\/crests\/[a-z0-9-]+\.(png|webp|svg)$/.test(it.crest || "")
    ? it.crest
    : `assets/crests/${it.id}.webp`;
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
      <div class="crest">${
        missingCrests.has(crest)
          ? `<div class="crest-ph">${esc(initials(it.name))}</div>`
          : `<img src="${esc(crest)}" alt="" loading="lazy" data-ini="${esc(initials(it.name))}" onerror="crestFallback(this)">`
      }</div>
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
  kind === "ball"
    ? ballPlaceholder(year)
    : kind === "patch"
      ? `<div class="ph-patch"></div>`
      : trophyPlaceholder();

function pictureArt(it, cls) {
  const src = IMG_PATH.test(it.image || "") ? it.image : "";
  const legendary = it.tier === "Legendary";
  const inner =
    !src || missingCrests.has(src)
      ? placeholder(it.kind, it.year)
      : `<img src="${esc(src)}" alt="" draggable="false" data-kind="${it.kind}" data-year="${Number(it.year) || ""}" onerror="imageFallback(this)">`;
  return `<div class="${cls}${legendary ? " legendary" : ""}">${inner}</div>`;
}

// Jerseys: a plain shirt in the team's two colours with the name and number on the back (no real kit design).
// A photo in assets/jerseys/<id>.png replaces it once the file exists.
// The back of a shirt on a hanger: light from the top left, mesh fabric, folds, stitched hems.
// Traditional club patterns only: no crest, maker's mark or sponsor. Drawn on a 100x100 canvas, then cut to the shirt.
const SHIRT_PATTERNS = {
  stripes: b =>
    [14, 28, 42, 56, 70, 84]
      .map(x => `<rect x="${x - 1}" width="7" height="100" fill="${b}"/>`)
      .join(""),
  hoops: b =>
    [22, 38, 54, 70, 86]
      .map(
        y => `<path d="M0 ${y} Q50 ${y + 4} 100 ${y}" fill="none" stroke="${b}" stroke-width="8"/>`
      )
      .join(""),
  halves: b => `<rect x="50" width="50" height="100" fill="${b}"/>`,
  sash: b => `<path d="M72 8 L84 20 L30 98 L14 90 Z" fill="${b}"/>`,
  band: b => `<path d="M0 43 Q50 47 100 43 V61 Q50 65 0 61 Z" fill="${b}"/>`,
  checks: b => {
    let d = "";
    for (let r = 0; r < 10; r++) {
      for (let c = r % 2; c < 10; c += 2) {
        d += `M${c * 10} ${r * 10}h10v10h-10z`;
      }
    }
    return `<path d="${d}" fill="${b}"/>`;
  },
  zigzag: b =>
    [12, 32, 52, 72, 92]
      .map(
        y =>
          `<path d="M0 ${y} L12.5 ${y + 10} L25 ${y} L37.5 ${y + 10} L50 ${y} L62.5 ${y + 10} L75 ${y} L87.5 ${y + 10} L100 ${y}" fill="none" stroke="${b}" stroke-width="7"/>`
      )
      .join("")
};
function shirtSVG(it) {
  const a = safeColor(it.colors[0]);
  const b = safeColor(it.colors[1] || "#ffffff");
  const u = "j" + Math.random().toString(36).slice(2, 8);
  const name = String(it.print || it.name).toUpperCase();
  const num = Number(it.number) || "";
  // print colour: the second team colour, unless it's too close to the shirt (maroon on blue), then white or black
  const lum = c => {
    const h = c.slice(1).length === 3 ? [...c.slice(1)].map(x => x + x).join("") : c.slice(1, 7);
    return [0, 2, 4]
      .map(i => parseInt(h.slice(i, i + 2), 16) / 255)
      .reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
  };
  const ink = it.ink
    ? safeColor(it.ink)
    : Math.abs(lum(a) - lum(b)) < 0.25
      ? lum(a) > 0.5
        ? "#111111"
        : "#ffffff"
      : b;
  const size = Math.min(8.6, 82 / name.length).toFixed(1); // long names get smaller letters, so none are cut off
  const year = parseInt(it.era, 10) || 2000;
  const pat = Object.hasOwn(SHIRT_PATTERNS, it.pattern) ? SHIRT_PATTERNS[it.pattern](b) : "";
  const armA = it.pattern === "sleeves" ? b : a;
  const armB = it.pattern === "sleeves" ? a : b;
  // on a patterned shirt the print gets a dark or light edge, like a real one, so it stays readable
  const rim = pat
    ? `stroke="${lum(ink) > 0.45 ? "#101318" : "#ffffff"}" stroke-width="2.2" stroke-linejoin="round"`
    : `stroke="#000" stroke-opacity=".25" stroke-width=".6"`;
  // the cloth of its time: heavy cotton weave, then shiny shadow stripes, then breathable mesh
  const weave =
    year < 1980
      ? `<pattern id="${u}m" width="1.4" height="1.4" patternUnits="userSpaceOnUse"><path d="M0 .35H1.4M.35 0V1.4" stroke="#000" stroke-opacity=".1" stroke-width=".3"/></pattern>`
      : year < 2000
        ? `<pattern id="${u}m" width="5" height="1.6" patternUnits="userSpaceOnUse"><rect width="2.5" height="1.6" fill="#fff" fill-opacity=".09"/><path d="M0 .8H5" stroke="#000" stroke-opacity=".09" stroke-width=".35"/></pattern>`
        : `<pattern id="${u}m" width="1.7" height="1.7" patternUnits="userSpaceOnUse"><circle cx=".5" cy=".5" r=".32" fill="#000" fill-opacity=".2"/><circle cx="1.35" cy="1.35" r=".32" fill="#000" fill-opacity=".2"/></pattern>`;
  // one of three crease pictures (assets/jerseys/cloth-N.webp), always the same one for the same shirt
  const cloth = `<image href="assets/jerseys/cloth-${([...String(it.id)].reduce((n, c) => n + c.charCodeAt(0), 0) % 3) + 1}.webp" width="100" height="100"/>`;
  const thick = year < 1970 ? 4.4 : year < 2000 ? 3.6 : 2.6; // collars got thinner
  const polo = year === 1970 || year === 1990; // big 70s wings and the 90s polo, seen from behind
  // three pieces, so the sleeves can trail the swing on their own (styles.css .slv). Each sleeve reaches a few
  // units in under the torso, where it's hidden, so no gap opens at the armhole while it moves.
  const torso =
    "M38 13 Q50 16.5 62 13 L76 16.5 Q75 26 75.5 36.5 Q73.5 50 74.5 62 Q75.5 76 74 90.5 Q50 95 26 90.5 Q24.5 76 25.5 62 Q26.5 50 24.5 36.5 Q25 26 24 16.5 Z";
  const slvR = "M76 16.5 Q86 21 93 31 L85 41.5 Q80 38.5 75.5 36.5 L72.5 35.6 L73 17.2 Z";
  const slvL = "M24 16.5 Q14 21 7 31 L15 41.5 Q20 38.5 24.5 36.5 L27.5 35.6 L27 17.2 Z";
  const stitch = `fill="none" stroke="#000" stroke-opacity=".38" stroke-width=".45" stroke-dasharray="1.1 .9"`;
  const edge = `fill="none" stroke="#000" stroke-opacity=".38" stroke-width=".8" stroke-linejoin="round" stroke-linecap="round"`;
  // one sleeve: fill, cuff band, shade, fabric, cuff stitch, outline (open on the armhole side, tucked under the torso)
  const sleeve = (s, d, band, hem, line) => `
      <g class="slv slv-${s}">
        <path d="${d}" fill="${armA}"/>
        <g clip-path="url(#${u}${s})">
          ${pat && it.pattern !== "sash" && it.pattern !== "band" ? `<g transform="rotate(${s === "r" ? -38 : 38} ${s === "r" ? 76 : 24} 16.5)">${pat}</g>` : ""}
          <path d="${band}" stroke="${armB}" stroke-width="3.2"/>
          <path d="${d}" fill="#000" fill-opacity=".1"/>
          <use href="#${u}f"/>
          <path d="${hem}" ${stitch}/>
        </g>
        <path d="${line}" ${edge}/>
      </g>`;
  return `
    <svg class="ph-shirt" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <clipPath id="${u}c"><path d="${torso}"/></clipPath>
        <clipPath id="${u}r"><path d="${slvR}"/></clipPath>
        <clipPath id="${u}l"><path d="${slvL}"/></clipPath>
        ${weave}
        <linearGradient id="${u}x" gradientUnits="userSpaceOnUse" x1="7" y1="0" x2="93" y2="0">
          <stop offset="0" stop-color="#000" stop-opacity=".4"/><stop offset=".2" stop-color="#000" stop-opacity="0"/>
          <stop offset=".4" stop-color="#fff" stop-opacity=".18"/><stop offset=".56" stop-color="#fff" stop-opacity="0"/>
          <stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".42"/>
        </linearGradient>
        <linearGradient id="${u}y" gradientUnits="userSpaceOnUse" x1="0" y1="13" x2="0" y2="94">
          <stop offset="0" stop-color="#fff" stop-opacity=".14"/><stop offset=".3" stop-color="#fff" stop-opacity="0"/>
          <stop offset=".82" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".28"/>
        </linearGradient>
        <path id="${u}p" d="M25 36 Q50 30 75 36" fill="none"/>
        <g id="${u}f"><rect width="100" height="100" fill="url(#${u}m)"/><rect width="100" height="100" fill="url(#${u}x)"/><rect width="100" height="100" fill="url(#${u}y)"/>${cloth}</g>
      </defs>
      <path d="M50 9.6 V6.8 Q50 3 53.2 3 Q56.3 3 56.3 5.9" fill="none" stroke="#c9cdd5" stroke-width="1.3" stroke-linecap="round"/>
      <path d="M33 14.6 L50 9.2 L67 14.6" fill="none" stroke="#7a4a2a" stroke-width="2.8" stroke-linejoin="round"/>
      <g class="cloth"><g class="ripple"><g class="billow">
      ${sleeve("r", slvR, "M90.6 28.6 L82.8 39.3", "M88.4 27 L80.7 37.6", "M76 16.5 Q86 21 93 31 L85 41.5 Q80 38.5 75.5 36.5 L73.5 35.9")}
      ${sleeve("l", slvL, "M9.4 28.6 L17.2 39.3", "M11.6 27 L19.3 37.6", "M24 16.5 Q14 21 7 31 L15 41.5 Q20 38.5 24.5 36.5 L26.5 35.9")}
      <path d="${torso}" fill="${a}"/>
      <g clip-path="url(#${u}c)">
        ${pat}
        ${year < 2000 || pat ? "" : `<path d="M75.2 40 Q73.8 52 74.6 62 Q75.4 76 74 89 M24.8 40 Q26.2 52 25.4 62 Q24.6 76 26 89" fill="none" stroke="${b}" stroke-width="1.6" opacity=".9"/>`}
        <text x="50.7" y="74.8" text-anchor="middle" font-size="31" class="num" fill="#000" fill-opacity=".2">${num}</text>
        <text x="50" y="74" text-anchor="middle" font-size="31" class="num" fill="${ink}" ${rim} paint-order="stroke">${num}</text>
        <text font-size="${size}" fill="${ink}" ${pat ? rim.replace("2.2", "1.5") : ""} paint-order="stroke"><textPath href="#${u}p" startOffset="50%" text-anchor="middle">${esc(name)}</textPath></text>
        <g class="folds"><use href="#${u}f"/></g>
        <path d="M26.3 87.6 Q50 92 73.7 87.6" ${stitch}/>
      </g>
      <path d="M24 16.5 Q25 26 24.5 36.5 M76 16.5 Q75 26 75.5 36.5" ${stitch}/>
      ${
        polo
          ? `<path d="M37 13.4 Q50 7.6 63 13.4 L65.4 17.6 Q57 21 50 20.6 Q43 21 34.6 17.6 Z" fill="${b}" stroke="#000" stroke-opacity=".35" stroke-width=".7" stroke-linejoin="round"/>
      <path d="M36.4 16.8 Q43.5 19.6 50 19.3 Q56.5 19.6 63.6 16.8" ${stitch}/><path d="M38.5 13.6 Q50 9.4 61.5 13.6" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width=".8"/>`
          : `<path d="M38 13 Q50 16.5 62 13" fill="none" stroke="${b}" stroke-width="${thick}" stroke-linecap="round"/>
      <path d="M38.4 ${12.6 + thick * 0.7} Q50 ${16 + thick * 0.7} 61.6 ${12.6 + thick * 0.7}" ${stitch}/>`
      }
      <path d="M24 16.5 L38 13 Q50 16.5 62 13 L76 16.5 M75.5 36.5 Q73.5 50 74.5 62 Q75.5 76 74 90.5 Q50 95 26 90.5 Q24.5 76 25.5 62 Q26.5 50 24.5 36.5" ${edge}/>
      </g></g></g>
    </svg>`;
}
function jerseyArt(it) {
  const src = IMG_PATH.test(it.image || "") ? it.image : "";
  // the photo sits over the shirt: loaded -> the shirt goes; missing -> the photo goes (and isn't asked for again)
  const img =
    src && !missingCrests.has(src)
      ? `<img src="${esc(src)}" alt="" draggable="false" loading="lazy" onload="const s=this.previousElementSibling;if(s)s.remove()" onerror="missingCrests.add(this.getAttribute('src'));this.remove()">`
      : "";
  // a random start point in the swing, so a grid of shirts doesn't move in lockstep
  return `<div class="jersey-wrap${it.tier === "Legendary" ? " legendary" : ""}" style="--ph:-${(Math.random() * 3.6).toFixed(2)}s">${shirtSVG(it)}${img}</div>`;
}

// ---------- STREAK MEDALS (original FV designs, earned at 7 / 30 / 100 days) ----------
const METAL = {
  // light, mid, dark
  bronze: ["#f6c79a", "#b9743f", "#5e3216"],
  silver: ["#ffffff", "#b4bfcc", "#56616f"],
  gold: ["#fff2b0", "#e2b448", "#7a4c0c"]
};
// a medal on a striped ribbon: milled rim, enamel centre, a flame and the number of days
function medalArt(it) {
  const u = "m" + Math.random().toString(36).slice(2, 8);
  const [hi, mid, lo] = METAL[it.metal] || METAL.bronze;
  const r1 = safeColor((it.ribbon || [])[0]);
  const r2 = safeColor((it.ribbon || [])[1]);
  const days = Number(it.days) || "";
  return `<div class="medal-wrap${it.tier === "Legendary" ? " legendary" : ""}" style="--ph:-${(Math.random() * 3.6).toFixed(2)}s">
    <svg class="medal" viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id="${u}m" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${hi}"/><stop offset=".5" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
        <linearGradient id="${u}i" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="${hi}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${lo}"/></linearGradient>
        <linearGradient id="${u}r" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#000" stop-opacity=".35"/><stop offset=".3" stop-color="#000" stop-opacity="0"/>
          <stop offset=".42" stop-color="#fff" stop-opacity=".18"/><stop offset=".6" stop-color="#fff" stop-opacity="0"/>
          <stop offset="1" stop-color="#000" stop-opacity=".38"/>
        </linearGradient>
        <radialGradient id="${u}e" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></radialGradient>
        <clipPath id="${u}c"><path d="M36 2 H64 L58.5 47 H41.5 Z"/></clipPath>
      </defs>
      <g clip-path="url(#${u}c)">
        <rect x="30" y="0" width="40" height="50" fill="${r1}"/>
        <rect x="45.5" y="0" width="9" height="50" fill="${r2}"/>
        <rect x="40" y="0" width="2" height="50" fill="#fff" opacity=".8"/><rect x="58" y="0" width="2" height="50" fill="#fff" opacity=".8"/>
        <rect x="30" y="0" width="40" height="50" fill="url(#${u}r)"/>
        <path d="M30 0 H70" stroke="#000" stroke-opacity=".3" stroke-width="2"/>
        <rect x="30" y="39" width="40" height="9" fill="#000" opacity=".22"/>
      </g>
      <circle cx="50" cy="51.6" r="2.7" fill="none" stroke="url(#${u}m)" stroke-width="1.7"/>
      <rect x="40" y="44" width="20" height="5" rx="1.6" fill="url(#${u}m)" stroke="${lo}" stroke-width=".6"/>
      <circle cx="50" cy="75" r="23" fill="url(#${u}m)" stroke="${lo}" stroke-width=".8"/>
      <circle cx="50" cy="75" r="21.3" fill="none" stroke="${lo}" stroke-opacity=".55" stroke-width="1.5" stroke-dasharray=".7 .9"/>
      <circle cx="50" cy="75" r="18.2" fill="url(#${u}i)"/>
      <circle cx="50" cy="75" r="16.4" fill="${r2}" stroke="#000" stroke-opacity=".35" stroke-width=".6"/>
      <path d="M50 59.6 C53.8 62.8 55.6 65.6 54 68.6 C53.1 70.3 51.7 71.1 50 71.1 C47.3 71.1 45.5 69.3 45.7 67 C45.9 65.3 47.1 64.2 47.6 62.8 C48.5 64.3 48.7 65.4 48.5 66.5 C49.9 65 50.7 62.6 50 59.6 Z" fill="url(#${u}m)"/>
      <text x="50" y="84" text-anchor="middle" font-size="${days >= 100 ? 12.5 : 15}" class="num" fill="url(#${u}m)">${days}</text>
      <text x="50" y="89" text-anchor="middle" font-size="3.5" class="lbl" fill="${hi}" fill-opacity=".85">DAYS</text>
      <circle cx="50" cy="75" r="16.4" fill="url(#${u}e)"/>
      <path d="M31.5 67 A20 20 0 0 1 57 54.4" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.3" stroke-linecap="round"/>
    </svg></div>`;
}

// ---------- DAILY STREAK & LEADERBOARD ----------
// One real thing a day (claim, buy, list, trade, create) keeps the streak; the server counts the days.
const STREAK_STEPS = [
  { days: 3, icon: "🔥", name: "Warming Up" },
  { days: 7, icon: "📅", name: "Matchday Regular", medal: "streak-7" },
  { days: 30, icon: "🎟️", name: "Season Ticket", medal: "streak-30" },
  { days: 100, icon: "👑", name: "Ever Present", medal: "streak-100" }
];
const TIER_POINTS = { Common: 1, Rare: 3, Epic: 10, Legendary: 40 }; // same as leaderboard() in the database
const colStreak = () =>
  (state.col && state.col.streak) || {
    current: 0,
    best: 0,
    done_today: false,
    freezes: 1,
    freezes_needed: 0,
    remind: true,
    freeze_price: 25
  };
const MAX_FREEZES = 2; // same cap as the database
const myScore = () =>
  myCopies().reduce((sum, c) => {
    const it = colItem(c.item);
    return sum + (it ? TIER_POINTS[it.tier] || 0 : 0);
  }, 0) +
  10 * colBadges().length +
  (Number((matchesState().stats || {}).points) || 0);

// days end at midnight UTC for everyone, so nobody gains a day by changing their phone's clock
function untilUtcMidnight() {
  const now = new Date();
  const m = Math.max(
    0,
    Math.floor(
      (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1) - now) / 60000
    )
  );
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`;
}

function streakCardHTML() {
  const s = colStreak();
  const cur = Number(s.current) || 0;
  const best = Number(s.best) || 0;
  const fr = Number(s.freezes) || 0;
  const need = Number(s.freezes_needed) || 0;
  const bonus = Number(s.bonus) || 0; // from invites, waiting for room
  const status = s.done_today
    ? "Done for today. Come back tomorrow to keep it going."
    : cur
      ? `Claim, trade, list or buy something today to keep it. ${untilUtcMidnight()} left.` +
        (need
          ? ` ${need} freeze${need > 1 ? "s" : ""} will cover the day${need > 1 ? "s" : ""} you missed.`
          : "")
      : best
        ? "Your streak ended. Do one thing today to start a new one."
        : "Claim, trade, list or buy something every day to build a streak.";
  const next = STREAK_STEPS.find(st => st.days > cur);
  const from = ([...STREAK_STEPS].reverse().find(st => st.days <= cur) || { days: 0 }).days;
  const pct = next ? Math.round(((cur - from) / (next.days - from)) * 100) : 100;
  const steps = STREAK_STEPS.map(st => {
    const it = st.medal ? colItem(st.medal) : null;
    const own = st.medal ? myCopyOf(st.medal) : null;
    return `
      <div class="st-step${best >= st.days ? " got" : ""}"${it ? ` role="button" tabindex="0" onclick="openColDetail('${st.medal}', ${own ? Number(own.id) : "null"})"` : ""}>
        <div class="st-art${best >= st.days ? "" : " locked"}">${it ? medalArt(it) : `<span class="st-icon">${st.icon}</span>`}</div>
        <b>${st.days}</b><small>${esc(st.name)}</small>
      </div>`;
  }).join("");
  return `
    <div class="panel streak-card${s.done_today ? " done" : cur ? " risk" : ""}">
      <div class="st-top">
        <div class="st-flame"><span>🔥</span><b>${cur}</b></div>
        <div class="st-text"><h4>${cur ? cur + "-day streak" : "Daily streak"}</h4><p>${status}</p></div>
        <div class="st-best"><b>${best}</b><span>Best</span></div>
      </div>
      ${
        next
          ? `<div class="st-bar"><i style="width:${pct}%"></i></div>
      <p class="st-next">${next.days - cur} more day${next.days - cur > 1 ? "s" : ""} to ${esc(next.name)}</p>`
          : ""
      }
      <div class="st-steps">${steps}</div>
      <p class="st-freeze">${fr} freeze${fr === 1 ? "" : "s"} saved. A missed day uses one by itself. You get 1 free every Monday (max ${MAX_FREEZES}).${bonus ? ` ${bonus} more from invites will move in when you have room.` : ""}</p>
      <div class="st-actions">
        ${fr < MAX_FREEZES ? `<button class="st-btn buy" onclick="buyFreeze()"><span>${ico("snow")} Buy a freeze · ${Number(s.freeze_price) || 25} ${ico("gem")}</span></button>` : ""}
        <button class="st-btn${s.remind === false ? "" : " on"}" onclick="toggleRemind(${s.remind === false})" aria-pressed="${s.remind !== false}">
          <span>${s.remind === false ? ico("bellOff") + " Reminder off" : ico("bell") + " Reminder on"}</span><small>20:00 UTC</small>
        </button>
      </div>
    </div>`;
}

// an extra freeze from the FV Gifts balance; the server checks the price, the balance and the cap again
function buyFreeze() {
  const s = colStreak();
  const price = Number(s.freeze_price) || 25;
  if ((Number(s.freezes) || 0) >= MAX_FREEZES) {
    return;
  }
  if (state.balance < price) {
    return needStars(price);
  }
  ask(
    "Buy a streak freeze",
    `Price: ${price} Stars\nIf you miss a day, a freeze keeps your streak alive by itself. You can hold ${MAX_FREEZES}.`,
    [{ id: "buy", type: "default", text: "Buy" }, { type: "cancel" }],
    btn => {
      if (btn !== "buy") {
        return;
      }
      run("buyfreeze")
        .then(d => {
          applyState(d.state);
          haptic("success");
        })
        .catch(fail);
    }
  );
}

// the bot's daily message when the streak is still open at 20:00 UTC
function toggleRemind(on) {
  run("remind", null, { on: on === true })
    .then(d => {
      applyState(d.state);
      haptic("select");
    })
    .catch(fail);
}

function boardPanelHTML() {
  return `
    <div class="panel board-panel">
      <div class="bp-row">
        <div><h4>Leaderboard</h4><p class="muted">Rarer items score more: Common 1, Rare 3, Epic 10, Legendary 40. A finished set adds 10. A right match guess adds 3, or 10 with the exact score. The weekly race restarts every Monday.</p></div>
        <div class="bp-score"><b>${myScore()}</b><span>Points</span>${myRecord() ? `<b>${myRecord()}</b><span>Guesses</span>` : ""}</div>
      </div>
      <button class="ghost-btn" onclick="showView('ranks')">${ico("trophy")}See the leaderboard</button>
    </div>`;
}

let boardLoading = false;
let boardData = null;
let boardTab = "week";
let boardAt = 0;
// the Ranks tab: data under 30 s old is reused, so hopping between tabs stays under the server's refresh limit
async function openBoard(force = false) {
  const body = document.getElementById("rankBox");
  if (!force && boardData && Date.now() - boardAt < 30000) {
    body.innerHTML = boardHTML(boardData);
    return;
  }
  if (boardLoading) {
    return;
  }
  boardLoading = true;
  if (!boardData) {
    body.innerHTML = `<h2>Leaderboard</h2><p class="muted">Loading...</p>`; // otherwise the old board stays until the new one arrives
  }
  try {
    const d = await call("rank");
    boardData = d.board || {};
    boardAt = Date.now();
    body.innerHTML = boardHTML(boardData);
  } catch (e) {
    body.innerHTML = `<h2>Leaderboard</h2><p class="muted">${esc(e.message || e)}</p><button class="ghost-btn" onclick="openBoard(true)">Try again</button>`;
  } finally {
    boardLoading = false;
  }
}

// switching tabs redraws from the data already loaded, no extra server call
function setBoardTab(t) {
  boardTab = t === "all" ? "all" : "week";
  haptic("select");
  if (boardData) {
    document.getElementById("rankBox").innerHTML = boardHTML(boardData);
  }
}

// "2d 5h" until the weekly board resets (Monday 00:00 UTC)
function untilWeekEnds(ends) {
  let t = Date.parse(ends);
  if (!Number.isFinite(t)) {
    const n = new Date();
    t = Date.UTC(
      n.getUTCFullYear(),
      n.getUTCMonth(),
      n.getUTCDate() + ((8 - n.getUTCDay()) % 7 || 7)
    );
  }
  const h = Math.max(0, Math.floor((t - Date.now()) / 3600000));
  return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h`;
}

// names come from other players: always escaped, and never their Telegram id
function boardHTML(b) {
  const week = boardTab === "week";
  const v = week ? b.week || {} : b;
  const top = Array.isArray(v.top) ? v.top : [];
  const me = v.me || null;
  const players = Number(v.players) || 0;
  const record = x => {
    const t = recordText(x.won, x.lost);
    return t ? `<span class="b-record">${t} in guesses</span>` : "";
  };
  const row = x => `
    <div class="b-row${x.me ? " me" : ""}${Number(x.rank) <= 3 ? " p" + Number(x.rank) : ""}">
      <span class="b-rank">${Number(x.rank)}</span>
      <span class="b-name">${esc(x.name)}${x.me ? " <em>you</em>" : ""}${record(x)}</span>
      ${Number(x.streak) > 0 ? `<span class="b-streak">🔥${Number(x.streak)}</span>` : ""}
      <span class="b-score">${Number(x.score) || 0}</span>
    </div>`;
  const hidden = !!(state.col && state.col.rank_hidden);
  const meRow =
    me && Number(me.score) > 0 && !top.some(x => x.me)
      ? `<div class="b-gap">···</div>` +
        row({
          rank: me.rank,
          name: (user && user.first_name) || "You",
          score: me.score,
          won: me.won,
          lost: me.lost,
          streak: colStreak().current,
          me: true
        })
      : "";
  const empty = week
    ? "Nobody has scored this week yet. Claim something to take the lead."
    : "Nobody has scored yet. Claim something to be first.";
  return `
    <h2>Leaderboard</h2>
    <div class="b-tabs" role="tablist">
      <button role="tab" aria-selected="${week}" class="${week ? "on" : ""}" onclick="setBoardTab('week')">This week</button>
      <button role="tab" aria-selected="${!week}" class="${week ? "" : "on"}" onclick="setBoardTab('all')">All time</button>
    </div>
    <p class="muted">${
      week
        ? `Items claimed since Monday, +10 per set finished, plus match guesses · resets in ${untilWeekEnds(v.ends)} · ${players} player${players === 1 ? "" : "s"}`
        : `Collection score · ${players} player${players === 1 ? "" : "s"}`
    }</p>
    <div class="board">${top.length ? top.map(row).join("") + meRow : `<p class="muted">${empty}</p>`}</div>
    ${me && Number(me.score) > 0 ? `<button class="big-btn" onclick="share('rank', '${week ? "week" : "all"}')">${ico("share")}Share my rank</button>` : ""}
    <p class="muted b-note">${hidden ? "You're hidden: other players don't see you here." : "A record of 10-1 means 10 match guesses right and 1 wrong, all time. Other players see your first name, score, streak and record. Nothing else."}</p>
    <button class="ghost-btn" onclick="toggleRankHide(${hidden ? "false" : "true"})">${hidden ? "Show me on the leaderboard" : "Hide me from the leaderboard"}</button>`;
}

function toggleRankHide(hide) {
  run("rankhide", null, { hide: hide === true })
    .then(d => {
      applyState(d.state);
      haptic("success");
      openBoard(true);
    })
    .catch(fail);
}

// a banner after an action that counted for today: "Day 5", or a milestone with its medal
let streakTimer = null;
function streakNews(s) {
  if (!s || !s.extended) {
    return;
  }
  const day = Number(s.day) || 0;
  const r = Array.isArray(s.rewards) && s.rewards[0];
  const it = r && COL_ID.test(String(r.id)) ? colItem(r.id) : null;
  const step = STREAK_STEPS.find(st => st.days === Number(s.badge));
  const big = !!(step || it);
  let title = day === 1 ? "Streak started" : "Streak extended";
  let sub = `Day ${day}`;
  if (big) {
    title = `${day}-day streak!`;
    sub = it ? `${esc(it.name)} #${Number(r.serial)} is yours` : `New badge: ${esc(step.name)}`;
  }
  const used = Number(s.used_freezes) || 0;
  if (used) {
    sub += ` · ${used} freeze${used > 1 ? "s" : ""} used`;
  }

  let el = document.getElementById("streakToast");
  if (!el) {
    el = document.createElement("div");
    el.id = "streakToast";
    document.body.appendChild(el);
  }
  const hide = () => el.classList.remove("show");
  el.className = "streak-toast" + (big ? " big" : "");
  el.innerHTML = `${it ? `<div class="stt-art">${medalArt(it)}</div>` : `<span class="stt-flame">🔥</span>`}
    <div class="stt-text"><b>${title}</b><small>${sub}</small></div>`;
  el.onclick = () => {
    hide();
    if (it) {
      const c = myCopyOf(it.id);
      openColDetail(it.id, c ? c.id : null);
    }
  };
  requestAnimationFrame(() => el.classList.add("show"));
  if (big) {
    haptic("success");
  }
  clearTimeout(streakTimer);
  streakTimer = setTimeout(hide, big ? 6500 : 3200);
}

const colArt = it =>
  it.kind === "streak"
    ? medalArt(it)
    : it.kind === "scarf"
      ? scarfArt(it)
      : it.kind === "jersey"
        ? jerseyArt(it)
        : it.kind === "flag"
          ? flagArt(it)
          : it.kind === "trophy"
            ? pictureArt(it, "trophy-wrap")
            : it.kind === "patch"
              ? pictureArt(it, "patch-wrap")
              : pictureArt(it, "ball-wrap" + (it.tier === "Legendary" ? " spin" : ""));

// the small grey line under the name
const colSubtitle = it =>
  it.kind === "streak"
    ? `${Number(it.days)}-day streak medal`
    : it.kind === "scarf"
      ? it.country
      : it.kind === "jersey"
        ? `${it.team} · ${it.season}`
        : it.kind === "flag"
          ? it.confederation
          : it.kind === "trophy"
            ? it.scope
            : it.kind === "patch"
              ? it.country
              : `${Number(it.year)} · ${it.host}`;

// ---------- CARDS ----------
function colCardHTML(it, { copy = null, listing = null, i = 0 } = {}) {
  const tier = it.tier;
  const owned = myCopyOf(it.id);
  const ds = dropStatus(it);
  const left = it.minted == null ? null : it.max - it.minted;
  const sub = colSubtitle(it);

  let line;
  let btn;
  if (copy) {
    line =
      it.kind === "streak"
        ? `Earned #${Number(copy.serial)}`
        : `#${Number(copy.serial)} / ${Number(it.max)}`;
    btn = `<button class="price sell" onclick="openColDetail('${it.id}', ${Number(copy.id)})">${!it.price ? "View" : copy.listed_price != null ? "Edit listing" : "Sell"}</button>`;
  } else if (listing) {
    line = `#${Number(listing.serial)} · ${esc(listing.seller_name)}`;
    btn = `<button class="price" onclick="colBuy(${Number(listing.id)})">${ico("gem")}${Number(listing.price)}</button>`;
  } else {
    line =
      left == null
        ? `${Number(it.max)} copies`
        : left > 0
          ? `${left} of ${Number(it.max)} left`
          : `All ${Number(it.max)} claimed`;
    btn = owned
      ? `<span class="price sold">Owned #${Number(owned.serial)}</span>`
      : left === 0
        ? `<span class="price sold">Sold out</span>`
        : !ds.open
          ? `<span class="price sold">${it.from && Date.now() < Date.parse(it.from) ? "Soon" : "Ended"}</span>`
          : `<button class="price" onclick="colClaim('${it.id}')">${it.price ? ico("gem") + it.price : "Free"}</button>`;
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
  grid.innerHTML = colMarketHTML(kind) || emptyHTML();
}

// the cards for one kind, with section headers; "" when nothing matches
function colMarketHTML(kind) {
  if (COL.error) {
    return `<div class="empty">Couldn't load the collection.<br>${esc(COL.error)}</div>`;
  }
  if (!COL.loaded) {
    return `<div class="empty">Loading...</div>`;
  }

  const q = query.trim().toLowerCase();
  const hit = it =>
    !q ||
    [
      it.name,
      it.country,
      it.league,
      it.confederation,
      it.scope,
      it.group,
      it.host,
      it.year && String(it.year),
      it.team,
      it.season,
      it.era
    ].some(v => v && v.toLowerCase().includes(q));
  let items = colAll(kind).filter(hit);
  if (!items.length) {
    return "";
  }

  let html = "";
  // limited-time drops first
  const drops = items.filter(it => it.until);
  if (drops.length) {
    html += colHead("Limited drops") + drops.map((it, i) => colCardHTML(it, { i })).join("");
  }

  // other players' copies for sale
  const sales = colListings()
    .map(l => ({ l, it: colItem(l.item) }))
    .filter(x => x.it && x.it.kind === kind && hit(x.it));
  if (sales.length) {
    html +=
      colHead("From players") +
      sales.map((x, i) => colCardHTML(x.it, { listing: x.l, i })).join("");
  }

  items = items.filter(it => !it.until);
  // free items have no price to sort by: keep their headings
  if ((sort === "low" || sort === "high") && items.some(it => it.price)) {
    items.sort((a, b) => (sort === "low" ? a.price - b.price : b.price - a.price));
    html += items.map((it, i) => colCardHTML(it, { i })).join("");
  } else {
    // grouped by country (scarves), confederation (flags), group (trophies), decade (jerseys); balls by year
    if (kind === "ball") {
      items.sort((a, b) => a.year - b.year);
    }
    if (kind === "jersey") {
      items.sort((a, b) => String(a.season).localeCompare(String(b.season)));
    }
    const groups = new Map();
    for (const it of items) {
      const g =
        kind === "scarf"
          ? it.country
          : kind === "jersey"
            ? it.era
            : kind === "flag"
              ? it.confederation
              : kind === "trophy"
                ? it.group
                : kind === "patch"
                  ? "Badges"
                  : `${it.group} balls`;
      if (!groups.has(g)) {
        groups.set(g, []);
      }
      groups.get(g).push(it);
    }
    // 40+ scarf countries: each is a header you tap to open, so the tab stays short and fast (a search shows every match)
    const fold = kind === "scarf" && !q;
    shownGroups = [];
    for (const [g, list] of groups) {
      const cards = list.map((it, i) => colCardHTML(it, { i })).join("");
      if (!fold) {
        html += colHead(g) + cards;
        continue;
      }
      const open = openGroups.has(g);
      html +=
        `<button class="col-head fold${open ? " open" : ""}" onclick="toggleGroup(${shownGroups.push(g) - 1})">` +
        `${esc(g)}<span>${list.length}</span></button>` +
        (open ? cards : "");
    }
  }
  return html;
}

const openGroups = new Set(["England"]);
let shownGroups = []; // the headers on screen, so a button only passes a number
function toggleGroup(i) {
  const g = shownGroups[i];
  if (g === undefined) {
    return;
  }
  openGroups.has(g) ? openGroups.delete(g) : openGroups.add(g);
  renderMarket(); // only the market changed
}

// ---------- INVENTORY ----------
function colInventoryHTML() {
  const copies = myCopies()
    .map(c => ({ c, it: colItem(c.item) }))
    .filter(x => x.it);
  if (!copies.length) {
    return "";
  }
  return (
    colHead(`Collection · ${copies.length}`) +
    copies.map((x, i) => colCardHTML(x.it, { copy: x.c, i })).join("")
  );
}

// ---------- PROFILE: showcase, badges, sets ----------
let showAllSets = false;
function colProfileHTML() {
  if (!COL.loaded) {
    return "";
  }
  const owned = new Set(myCopies().map(c => c.item));
  const earned = new Set(colBadges());

  const pins = visiblePins();
  const slots =
    pins
      .map(
        x => `
      <div class="pin r-${x.it.tier.toLowerCase()}" role="button" tabindex="0" onclick="openColDetail('${x.it.id}', ${Number(x.c.id)})">
        <div class="pin-art">${colArt(x.it)}</div><span>#${Number(x.c.serial)}</span>
      </div>`
      )
      .join("") +
    Array.from({ length: 6 - pins.length }, () => `<button class="pin empty-pin" onclick="showView('inventory')" aria-label="Pin an item from your Inventory">+</button>`).join("");

  // earned and started sets first; the rest only after "Show all" (there are 50+)
  const progress = colSets()
    .map(s => {
      const have = s.items.filter(id => owned.has(id)).length;
      return {
        s,
        have,
        done: earned.has(s.id),
        pct: s.items.length ? Math.round((have / s.items.length) * 100) : 0
      };
    })
    .sort((a, b) => b.done - a.done || b.pct - a.pct);
  const sets = (showAllSets ? progress : progress.slice(0, 8))
    .map(({ s, have, done, pct }) => {
      return `
      <div class="set-row${done ? " done" : ""}">
        <span class="set-badge">${esc(s.badge)}</span>
        <div class="set-info">
          <div class="set-name"><span>${esc(s.name)}</span><span>${done ? "Badge earned" : have + " / " + s.items.length}</span></div>
          <div class="set-bar"><i style="width:${done ? 100 : pct}%"></i></div>
        </div>
        ${done && COL_ID.test(s.id) ? `<button class="set-share" onclick="share('set', '${s.id}')" aria-label="Share ${esc(s.name)}">${ico("share")}</button>` : ""}
      </div>`;
    })
    .join("");

  const badges = colSets().filter(s => earned.has(s.id));
  const streakBadges = STREAK_STEPS.filter(st => (Number(colStreak().best) || 0) >= st.days);
  return `
    ${streakCardHTML()}
    ${invitePanelHTML()}
    ${boardPanelHTML()}
    <div class="panel">
      <h4>Showcase</h4>
      <p class="muted">Pin up to 6 collectibles: open one in your Inventory and tap Pin.</p>
      <div class="showcase">${slots}</div>
    </div>
    ${
      badges.length || streakBadges.length
        ? `<div class="panel"><h4>Badges</h4><div class="badges">${streakBadges
            .map(
              st =>
                `<span class="badge" title="${st.days}-day streak">${st.icon}<small>${esc(st.name)}</small></span>`
            )
            .join("")}${badges
            .map(
              s =>
                `<span class="badge" title="${esc(s.name)}">${esc(s.badge)}<small>${esc(s.name)}</small></span>`
            )
            .join("")}</div></div>`
        : ""
    }
    <div class="panel"><h4>Sets</h4>${sets}${
      progress.length > 8
        ? `<button class="ghost-btn" onclick="showAllSets = !showAllSets; renderProfile()">${showAllSets ? "Show fewer" : `Show all ${progress.length} sets`}</button>`
        : ""
    }</div>`;
}

// ---------- DETAIL POPUP ----------
function openColDetail(id, copyId = null) {
  if (!COL_ID.test(id)) {
    return;
  }
  const it = colItem(id);
  if (!it) {
    return;
  }
  const copy = copyId != null ? myCopies().find(c => c.id === Number(copyId)) : null;
  const listing = !copy && copyId != null ? colListings().find(l => l.id === Number(copyId)) : null;
  const ds = dropStatus(it);
  const left = it.minted == null ? null : it.max - it.minted;
  const listed = copy && copy.listed_price != null;
  const pinned = copy && showcase().includes(copy.id);

  let actions;
  if (copy) {
    actions =
      (it.kind === "streak"
        ? `<p class="muted">Streak medals can't be sold or traded. They show you kept it going.</p>`
        : !it.price
          ? `<p class="muted">Free items can't be sold. You can swap them: send a trade offer from the top of your Inventory.</p>`
          : `
      <div class="panel">
        <h4>${listed ? "Your listing" : "Sell to other players"}</h4>
        <input class="search list-price" id="lPrice" aria-label="Price in Stars" type="number" inputmode="numeric" min="2" max="10000" step="1"
          value="${listed ? Number(copy.listed_price) : it.price}" oninput="updateListGet()">
        <p class="muted" id="lGet"></p>
        <button class="big-btn" onclick="colList(${Number(copy.id)})">${ico("gem")}${listed ? "Update price" : "List for sale"}</button>
        ${listed ? `<button class="ghost-btn" onclick="colUnlist(${Number(copy.id)})">Cancel listing</button>` : ""}
      </div>`) +
      `
      <button class="big-btn" onclick="share('item', ${Number(copy.id)})">${ico("share")}Share</button>
      <button class="ghost-btn" onclick="togglePin(${Number(copy.id)})">${pinned ? "Unpin from profile" : ico("pin") + "Pin to profile"}</button>`;
  } else if (listing) {
    actions = `<button class="big-btn" onclick="colBuy(${Number(listing.id)})">Buy #${Number(listing.serial)} for ${Number(listing.price)}</button>
      <button class="ghost-btn" onclick="closeDetail(); openTradeBuilder({ copyId: ${Number(listing.id)} })">${ico("trade")}Offer ${esc(listing.seller_name)} a trade instead</button>`;
  } else if (myCopyOf(id)) {
    actions = `<button class="big-btn" disabled>You own #${Number(myCopyOf(id).serial)}</button>`;
  } else if (it.kind === "streak") {
    actions = `<button class="big-btn" disabled>Keep a ${Number(it.days)}-day streak to earn it</button>`;
  } else if (left === 0) {
    actions = `<button class="big-btn" disabled>Sold out</button>`;
  } else if (!ds.open) {
    actions = `<button class="big-btn" disabled>${esc(ds.text)}</button>`;
  } else {
    actions = `<button class="big-btn" onclick="colClaim('${it.id}')">${it.price ? ico("gem") + "Claim for " + it.price : "Claim for free"}</button>`;
  }

  const where =
    it.kind === "streak"
      ? `Earned by doing one thing a day for ${Number(it.days)} days`
      : it.kind === "scarf"
        ? esc(it.country)
        : it.kind === "jersey"
          ? `${esc(it.team)} · ${esc(it.season)} · #${Number(it.number)}`
          : it.kind === "ball"
            ? `${esc(it.group)} ${Number(it.year)} · ${esc(it.host)}`
            : it.kind === "trophy"
              ? `${esc(it.group)} · ${esc(it.scope)}`
              : it.kind === "patch"
                ? `Clothing badge · ${esc(it.country)}`
                : esc(it.confederation);
  document.getElementById("detailBody").innerHTML = `
    <div class="dt-hero col-hero r-${it.tier.toLowerCase()}" style="--c:${safeColor(it.colors ? it.colors[0] : "#1f9d55")}">${colArt(it)}</div>
    <h2>${esc(it.name)}</h2>
    <p class="muted">${where}</p>
    <div class="rarity-big" style="--r:${RARITY[it.tier].color}">${it.tier}</div>
    <div class="panel">
      ${copy ? `<div class="odd"><span>Your copy</span><span style="color:var(--text)">#${Number(copy.serial)}${it.kind === "streak" ? "" : " / " + Number(it.max)}</span></div>` : ""}
      ${listing ? `<div class="odd"><span>Copy</span><span style="color:var(--text)">#${Number(listing.serial)} / ${Number(it.max)} · by ${esc(listing.seller_name)}</span></div>` : ""}
      ${
        it.kind === "streak"
          ? `
      <div class="odd"><span>How to get it</span><span style="color:var(--text)">${Number(it.days)}-day streak</span></div>
      <div class="odd"><span>Earned by</span><span style="color:var(--text)">${Number(it.minted)} player${Number(it.minted) === 1 ? "" : "s"}</span></div>`
          : `
      <div class="odd"><span>Claim price</span><span style="color:var(--text)">${it.price ? ico("gem") + " " + it.price + " Stars" : "Free"}</span></div>
      <div class="odd"><span>Supply</span><span style="color:var(--text)">${left == null ? it.max + " copies" : it.minted + " claimed · " + left + " left"}</span></div>`
      }
      ${it.until ? `<div class="odd"><span>Limited drop</span><span style="color:var(--gold)">${esc(ds.text)}</span></div>` : ""}
    </div>
    ${actions}
    <button class="ghost-btn" onclick="closeDetail()">Close</button>`;
  if (copy && it.price) {
    updateListGet();
  }
  document.getElementById("detail").classList.add("show");
  haptic("light");
}

// ---------- ACTIONS ----------
function badgeNote(badges) {
  return badges && badges.length
    ? "\n\n🏅 New badge: " + badges.map(b => b.badge + " " + b.name).join(", ")
    : "";
}

function colClaim(id) {
  const it = colItem(id);
  if (!it) {
    return;
  }
  if (state.balance < it.price) {
    return needStars(it.price);
  }
  ask(
    "Claim " + it.name,
    (it.price ? "Price: " + it.price + " Stars" : "Free") +
      "\nYou get copy #" +
      (it.minted + 1) +
      " of " +
      it.max +
      " (if nobody beats you to it)",
    [{ id: "go", type: "default", text: "Claim" }, { type: "cancel" }],
    btn => {
      if (btn !== "go") {
        return;
      }
      run("claim", null, { itemId: id, price: it.price })
        .then(d => {
          closeDetail();
          applyState(d.state);
          haptic("success");
          confetti();
          const mine = myCopyOf(id);
          ask(
            "It's yours!",
            it.name +
              " #" +
              d.result.serial +
              " / " +
              d.result.max +
              badgeNote(d.result.badges) +
              (d.result.invited
                ? "\n\n❄️ You and the friend who invited you both got a streak freeze."
                : ""),
            mine
              ? [{ id: "share", type: "default", text: "Share" }, { type: "close" }]
              : [{ type: "close" }],
            btn => {
              if (btn === "share") {
                share("item", mine.id);
              }
            }
          );
        })
        .catch(fail);
    }
  );
}

function colList(copyId) {
  const price = readListPrice();
  if (!(price >= 2 && price <= 10000)) {
    return fail(new Error("Price must be a whole number from 2 to 10000"));
  }
  run("clist", null, { copyId, price })
    .then(d => {
      closeDetail();
      applyState(d.state);
      haptic("success");
      ask(
        "Listed",
        "It's on the market for " +
          price +
          " Stars.\nYou get " +
          afterFee(price) +
          " Stars when someone buys it.",
        [{ type: "close" }]
      );
    })
    .catch(fail);
}

function colUnlist(copyId) {
  run("cunlist", null, { copyId })
    .then(d => {
      closeDetail();
      applyState(d.state);
      haptic("success");
    })
    .catch(fail);
}

function colBuy(copyId) {
  const l = colListings().find(x => x.id === copyId);
  const it = l && colItem(l.item);
  if (!it) {
    return;
  }
  if (myCopyOf(it.id)) {
    ask("Already yours", "You already own a copy of " + it.name + ".", [{ type: "close" }]);
    return;
  }
  ask(
    "Buy " + it.name + " #" + l.serial,
    "Price: " + l.price + " Stars\nSold by " + l.seller_name,
    [{ id: "go", type: "default", text: "Buy" }, { type: "cancel" }],
    btn => {
      if (btn !== "go") {
        return;
      }
      run("cbuy", null, { copyId, price: l.price })
        .then(d => {
          closeDetail();
          applyState(d.state);
          haptic("success");
          confetti();
          const note = badgeNote(d.result && d.result.badges);
          if (note) {
            ask("Bought!", it.name + " #" + l.serial + note, [{ type: "close" }]);
          }
        })
        .catch(fail);
    }
  );
}

function togglePin(copyId) {
  const cur = visiblePins().map(x => x.c.id); // saving this also drops hidden pins for good
  let next;
  if (cur.includes(copyId)) {
    next = cur.filter(x => x !== copyId);
  } else if (cur.length >= 6) {
    return fail(new Error("You can pin up to 6. Unpin one first."));
  } else {
    next = [...cur, copyId];
  }
  run("showcase", null, { ids: next })
    .then(d => {
      closeDetail();
      applyState(d.state);
      haptic("success");
    })
    .catch(fail);
}
