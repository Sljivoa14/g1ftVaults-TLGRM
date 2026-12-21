// ---------- TELEGRAM SETUP ----------
const tg = window.Telegram.WebApp;
tg.ready();
tg.expand();
try {
  tg.setHeaderColor("#07060f");
  tg.setBackgroundColor("#07060f");
} catch (e) {}

const user = tg.initDataUnsafe && tg.initDataUnsafe.user; // undefined in a normal browser

// ---------- SETTINGS (demo economy) ----------
const START_BALANCE = 1000;   // fake TON, no real money
let UPGRADE_FEE = 25;         // the server sends the real value
const SELL_FEE = 0.05;        // 5% marketplace fee

// Demo-mode copy of the server's upgrade_odds(). Online, the server's values replace
// these (see applyOdds), so the odds shown are always the odds rolled.
// Average multiplier is 1.051; times the 5% sell fee it stays under 1, so
// buy -> upgrade -> sell can never make money on average.
const RARITY = {
  Common:    { chance: 0.50, mult: 1.0,  color: "#b9bcc0" },
  Rare:      { chance: 0.30, mult: 1.02, color: "#56cfff" },
  Epic:      { chance: 0.15, mult: 1.1,  color: "#a34dfa" },
  Legendary: { chance: 0.05, mult: 1.6,  color: "#fcb91d" }
};

function applyOdds(odds) {
  if (!Array.isArray(odds)) return;
  for (const o of odds) {
    if (RARITY[o.name]) {
      RARITY[o.name].chance = Number(o.chance);
      RARITY[o.name].mult = Number(o.mult);
    }
  }
}

// ---------- SERVER ----------
const API = "https://mnzlraaesdhisrbmplbd.supabase.co/functions/v1/smart-action";
const STORAGE = "https://mnzlraaesdhisrbmplbd.supabase.co/storage/v1/object/public/gift-art/";
const ONLINE = !!tg.initData;   // true inside Telegram, false in a normal browser (then demo mode)

async function call(action, giftId, extra = {}) {
  const r = await fetch(API, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ initData: tg.initData, action, giftId, ...extra })
  });
  let d = null;
  try { d = await r.json(); } catch (e) {}   // an error page may not be JSON
  if (!r.ok || !d) throw new Error((d && d.error) || "Server error (" + r.status + "), try again");
  return d;
}

const norm = g => ({ upgraded: false, rarity: null, ...g, price: Number(g.price) });

function applyState(s) {
  state.balance = Number(s.balance);
  state.market = s.market.map(norm);
  state.inventory = s.inventory.map(norm);
  state.mine = s.mine || [];
  applyOdds(s.odds);
  if (s.upgrade_fee) UPGRADE_FEE = Number(s.upgrade_fee);
  state.col = s.col || null;   // scarves and flags (collectibles.js)
  renderAll();
}

// one server action at a time, so a double tap can't buy twice
let busy = false;
function run(action, giftId, extra) {
  if (busy) return Promise.reject(new Error("Hold on, still working on the last tap"));
  busy = true;
  return call(action, giftId, extra).finally(() => { busy = false; });
}

const fail = e => {
  haptic("error");
  ask("Oops", String(e.message || e), [{ type: "close" }]);
};

// ---------- ICONS (simple line icons, 24x24) ----------
const ICON = {
  market:    '<path d="M6 8h12l1 12H5L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  inventory: '<path d="M4 8l8-4 8 4v8l-8 4-8-4V8Z"/><path d="M4 8l8 4 8-4"/><path d="M12 12v8"/>',
  upgrade: '<path d="M13 3L5 14h6l-1 7 8-11h-6l1-7Z"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6 8-6s8 2 8 6"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"/>',
  gem:'<path d="M6 4h12l4 6-10 11L2 10l4-6Z"/><path d="M2 10h20"/><path d="M9 4l-2 6 5 11 5-11-2-6"/>',
  filter: '<path d="M4 6h16"/><path d="M7 12h10"/><path d="M10 18h4"/>',
  gift: '<rect x="4" y="10" width="16" height="10" rx="1"/><rect x="3" y="7" width="18" height="3" rx="1"/><path d="M12 7v13"/><path d="M12 7C9 7 7 6 7 4.5S9.5 2.5 11 4l1 3Z"/><path d="M12 7c3 0 5-1 5-2.5S14.5 2.5 13 4l-1 3Z"/>',
  wallet: '<path d="M3 7h15a3 3 0 0 1 3 3v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/><path d="M3 7l12-3v3"/><path d="M17 14h2"/>',
  reset:  '<path d="M4 12a8 8 0 1 0 3-6.2"/><path d="M4 4v4h4"/>',
  paw: '<circle cx="6" cy="11" r="2"/><circle cx="10" cy="6.5" r="2"/><circle cx="14" cy="6.5" r="2"/><circle cx="18" cy="11" r="2"/><path d="M12 12c-3 0-5 3-5 5.5 0 1.6 1.4 2.5 3 2.5 1 0 1.3-.4 2-.4s1 .4 2 .4c1.6 0 3-.9 3-2.5C17 15 15 12 12 12Z"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z"/>',
  flag: '<path d="M5 21V4"/><path d="M5 4h12l-2 4 2 4H5"/>',
  scarf: '<path d="M7 3h10v7l-3 3v8l-2-1.5L10 21v-8L7 10Z"/><path d="M7 7h10"/>',
  plus:  '<path d="M12 5v14"/><path d="M5 12h14"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-5.5 6.5-5.5s6.5 1.9 6.5 5.5"/><circle cx="17" cy="9" r="2.8"/><path d="M17 14.5c2.7 0 4.5 1.5 4.5 4"/>'
};
const ico = name => '<svg class="ico" viewBox="0 0 24 24">' + ICON[name] + '</svg>';

// ---------- GIFT ART ----------
// Each gift loads its picture from  gifts/<img>.webp  (transparent cutout).
// If the file is missing, a placeholder gift box is shown instead.
const OUT = 'stroke="#0b0b14" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"';

const ART_GENERIC = `
  <rect x="18" y="44" width="64" height="42" rx="6" fill="#ff5fa8" ${OUT}/>
  <rect x="12" y="32" width="76" height="16" rx="5" fill="#ff8ac4" ${OUT}/>
  <rect x="44" y="32" width="12" height="54" fill="#ffd23f" ${OUT}/>
  <path d="M50 32 Q30 6 30 22 Q30 32 50 32 Z" fill="#ffd23f" ${OUT}/>
  <path d="M50 32 Q70 6 70 22 Q70 32 50 32 Z" fill="#ffd23f" ${OUT}/>`;

function fallbackArt() {
  return '<svg class="gift-svg" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' + ART_GENERIC + '</svg>';
}

// server gifts carry img_url; demo gifts load the same file from storage by name
const art = g =>
  `<img class="gift-img" src="${esc(g.img_url || STORAGE + g.img + ".webp")}" alt="" draggable="false" onerror="this.outerHTML=fallbackArt()">`;

// ---------- FAKE DATABASE ----------
const CATALOG = [
  { id: 1,  img: "panda",    name: "Panda",    price: 120, serial: "#1042", color: "#ff8fc4", category: "animals" },
  { id: 2,  img: "fox",      name: "Fox",      price: 85,  serial: "#0077", color: "#ff8a3d", category: "animals" },
  { id: 3,  img: "frog",     name: "Frog",     price: 40,  serial: "#5521", color: "#8be04e", category: "animals" },
  { id: 4,  img: "bunny",    name: "Bunny",    price: 55,  serial: "#3310", color: "#b79cff", category: "animals" },
  { id: 5,  img: "cat",      name: "Cat",      price: 62,  serial: "#8890", color: "#6fd9a0", category: "animals" },
  { id: 6,  img: "bear",     name: "Bear",     price: 70,  serial: "#0412", color: "#ffc233", category: "animals" },
  { id: 7,  img: "monkey",   name: "Monkey",   price: 150, serial: "#2210", color: "#5be3a8", category: "animals" },
  { id: 8,  img: "tiger",    name: "Tiger",    price: 210, serial: "#6034", color: "#ff7a7a", category: "animals" },
  { id: 9,  img: "dog",      name: "Dog",      price: 48,  serial: "#7781", color: "#ff9a6b", category: "animals" },
  { id: 10, img: "wolf",     name: "Wolf",     price: 130, serial: "#0951", color: "#ffe14d", category: "animals" },
  { id: 11, img: "eagle",    name: "Eagle",    price: 260, serial: "#4406", color: "#8fa0ff", category: "animals" },
  { id: 12, img: "elephant", name: "Elephant", price: 175, serial: "#3028", color: "#d68cff", category: "animals" },
  { id: 13, img: "horse",    name: "Horse",    price: 95,  serial: "#1859", color: "#a8e04d", category: "animals" },
  { id: 14, img: "giraffe",  name: "Giraffe",  price: 88,  serial: "#9313", color: "#4dd0ee", category: "animals" },
  { id: 15, img: "lion",    name: "Lion",    price: 190, serial: "#2764", color: "#ffb347", category: "animals" },
  { id: 16, img: "pinguin", name: "Penguin", price: 65,  serial: "#5390", color: "#6be0e8", category: "animals" },
  { id: 17, img: "owl",     name: "Owl",     price: 110, serial: "#8127", color: "#7ee0b5", category: "animals" },
  { id: 18, img: "zebra",   name: "Zebra",   price: 78,  serial: "#4845", color: "#9fb4ff", category: "animals" },
  { id: 19, img: "rhino",   name: "Rhino",   price: 160, serial: "#1136", color: "#ff8fd0", category: "animals" },
  { id: 20, img: "hippo",   name: "Hippo",   price: 92,  serial: "#6679", color: "#c9a8ff", category: "animals" },
  { id: 21, img: "koala", name: "Koala", price: 105, serial: "#3471", color: "#9fd0ff", category: "animals" },
  { id: 22, img: "sloth", name: "Sloth", price: 58, serial: "#7015", color: "#c9a47a", category: "animals" },
  { id: 23, img: "racoon", name: "Raccoon", price: 72, serial: "#2589", color: "#a3adb8", category: "animals" },
  { id: 24, img: "deer", name: "Deer", price: 98, serial: "#6203", color: "#e0b07a", category: "animals" },
  { id: 25, img: "shark", name: "Shark", price: 140, serial: "#9954", color: "#6fb0e0", category: "animals" },
  { id: 26, img: "crocodile", name: "Crocodile", price: 150, serial: "#4332", color: "#6fcf6f", category: "animals" },
  { id: 27, img: "flamingo", name: "Flamingo", price: 118, serial: "#1198", color: "#ff8fb8", category: "animals" },
  { id: 28, img: "parrot", name: "Parrot", price: 135, serial: "#5607", color: "#ff6b6b", category: "animals" },
  { id: 29, img: "hedgehog", name: "Hedgehog", price: 52, serial: "#8820", color: "#b08a6a", category: "animals" },
  { id: 30, img: "otter", name: "Otter", price: 76, serial: "#3944", color: "#9a6b45", category: "animals" },
  { id: 31, img: "camel", name: "Camel", price: 85, serial: "#7261", color: "#e0b070", category: "animals" },
  { id: 32, img: "pig", name: "Pig", price: 45, serial: "#5088", color: "#ff9fbd", category: "animals" },
  { id: 33, img: "moneybag",  name: "Money Bag",    price: 300, serial: "#0001", color: "#ffd23f", category: "special" },
  { id: 34, img: "starcat",   name: "Star Cat",     price: 450, serial: "#0002", color: "#ffb02e", category: "special" },
  { id: 35, img: "gator",     name: "Gator",        price: 380, serial: "#0003", color: "#5fd86a", category: "special" },
  { id: 36, img: "pixelpup",  name: "Pixel Pup",    price: 350, serial: "#0004", color: "#7fc8ff", category: "special" },
  { id: 37, img: "rosecup",   name: "Rose Cup",     price: 280, serial: "#0005", color: "#ff6fae", category: "special" },
  { id: 38, img: "purplecup", name: "Purple Cup",   price: 290, serial: "#0006", color: "#8b3dff", category: "special" },
  { id: 39, img: "sneaker",   name: "Drip Sneaker", price: 260, serial: "#0007", color: "#ff4fa3", category: "special" }
];

const START_OWNED = [1, 7];   // panda + monkey start in your inventory

const fresh = list => list.map(g => ({ ...g, upgraded: false, rarity: null }));

// ---------- HELPERS ----------
const esc = s => String(s).replace(/[&<>"']/g, c => (
  { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]
));
const round1 = n => Math.round(n * 10) / 10;
// a rarity name we know, so an unexpected value can't break the whole grid
const rar = t => (RARITY[t] ? t : "Common");
const tierOf = g => rar(g.tier || (g.price >= 250 ? "Legendary" : g.price >= 140 ? "Epic" : g.price >= 80 ? "Rare" : "Common"));
// only plain hex colors go into style attributes
const safeColor = c => (/^#[0-9a-f]{3,8}$/i.test(c) ? c : "#8b5cff");
// Two ways to sell:
//  - List: other players buy it at your price, you get 95%. Any gift.
//  - Quick sell: GiftVault buys it at its value minus 5%. Official gifts only.
const quickSellable = g => g.category !== "community";
const isListed = g => g.listed_price != null;
const afterFee = p => round1(p * (1 - SELL_FEE));


function haptic(kind) {
  try {
    if (kind === "light" || kind === "medium" || kind === "heavy") tg.HapticFeedback.impactOccurred(kind);
    else if (kind === "select") tg.HapticFeedback.selectionChanged();
    else tg.HapticFeedback.notificationOccurred(kind); // success / error / warning
  } catch (e) {}
}

// Telegram popup, with a simple fallback when opened in a normal browser
function ask(title, message, buttons, cb) {
  try {
    tg.showPopup({ title, message, buttons }, cb);
  } catch (e) {
    if (buttons.length > 1) {
      const ok = confirm(title + "\n\n" + message);
      if (cb) cb(ok ? buttons[0].id : null);
    } else {
      alert(title + "\n\n" + message);
    }
  }
}

// ---------- STATE ----------
// Online, balance and gifts come only from the server and are never stored on the
// device, so stale or demo numbers can't show up as real ones.
// Demo mode keeps its own save. Favorites have their own key in both modes.
const SAVE_KEY = "gv_demo_v6"; // demo save; bump this to reset old demo saves
const FAV_KEY = "gv_favs";

function loadFavs() {
  try {
    const f = JSON.parse(localStorage.getItem(FAV_KEY));
    if (Array.isArray(f)) return f;
    // carry favorites over from the old save formats once
    const old = JSON.parse(localStorage.getItem("gv_state_v5") || "null");
    return (old && old.favorites) || JSON.parse(localStorage.getItem("favs") || "[]");
  } catch (e) { return []; }
}

function saveFavs() {
  try { localStorage.setItem(FAV_KEY, JSON.stringify(state.favorites)); } catch (e) {}
}

function demoState() {
  return {
    balance: START_BALANCE,
    market: fresh(CATALOG.filter(g => !START_OWNED.includes(g.id))),
    inventory: fresh(CATALOG.filter(g => START_OWNED.includes(g.id)))
  };
}

function load() {
  const favorites = loadFavs();
  try { ["gv_state", "gv_state_v5", "favs"].forEach(k => localStorage.removeItem(k)); } catch (e) {}
  if (ONLINE) return { balance: 0, market: [], inventory: [], mine: [], favorites };   // filled by the server
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s && Array.isArray(s.market) && Array.isArray(s.inventory)) return { ...s, favorites };
  } catch (e) {}
  return { ...demoState(), favorites };
}

function save() {
  saveFavs();
  if (ONLINE) return;   // the server is the only record online
  const { favorites, ...demo } = state;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(demo)); } catch (e) {}
}

let state = load();
let tab = "all";
let sort = "default";
let query = "";
let upgradeId = null;
let loading = true;
let loadError = null;   // set if the first server load fails

// ---------- ELEMENTS ----------
const grid = document.getElementById("grid");
const invGrid = document.getElementById("invGrid");
const sheet = document.getElementById("sheet");

// fill every <span data-ico="..."> with its icon
document.querySelectorAll("[data-ico]").forEach(el => { el.innerHTML = ico(el.dataset.ico); });

// ---------- CARD HTML ----------
// Every value from the server goes through esc(), Number() or safeColor() before it
// reaches the HTML, so a gift name or serial can never inject code into the page.
function cardHTML(g, actions, i = 0, animate = false) {
  const tier = g.rarity ? rar(g.rarity) : tierOf(g);
  const tag = `<div class="rarity" style="--r:${RARITY[tier].color}">${tier}</div>`;
  // --fd: each character floats out of sync with the others
  return `
      <div data-id="${Number(g.id)}" class="card${animate ? " pop" : ""}${g.rarity ? " r-" + tier.toLowerCase() : ""}${g.category === "special" ? " special" : ""}" style="--c:${safeColor(g.color)};--d:${(i * 0.06).toFixed(2)}s;--fd:${(-i * 0.7).toFixed(1)}s">
      <div class="serial">${esc(g.serial)}</div>
      ${tag}
      <div class="art"><div class="sparkles"><i></i><i></i><i></i><i></i><i></i></div><div class="shadow"></div>${art(g)}</div>
      <h3>${esc(g.name)}</h3>
      ${g.creator_id ? `<div class="by" data-creator="${Number(g.creator_id)}">by ${esc(g.creator_name)}</div>` : ""}
      ${g.listed ? `<div class="sale-tag">Resale · ${esc(g.seller_name)}</div>` : ""}
      ${isListed(g) ? `<div class="sale-tag">Listed for ${Number(g.listed_price)}</div>` : ""}
      <div class="row">${actions}</div>
    </div>`;
}

// ---------- RENDER: MARKET ----------
function renderMarket(animate = false) {
  if (loading) return;
  if (loadError) {
    grid.innerHTML = `<div class="empty">Couldn't reach the server.<br>${esc(loadError)}<br><br><button class="ghost-btn" onclick="start()">${ico("reset")}Try again</button></div>`;
    return;
  }

  // scarves and flags have their own market (collectibles.js)
  if (tab === "scarves") return renderColMarket("scarf");
  if (tab === "flags") return renderColMarket("flag");

  let list = state.market.filter(g => g.name.toLowerCase().includes(query.toLowerCase()));

  if (tab === "fav") list = list.filter(g => state.favorites.includes(g.id));
  if (sort === "low")  list.sort((a, b) => a.price - b.price);
  if (sort === "high") list.sort((a, b) => b.price - a.price);
  if (tab === "all")     list = list.filter(g => g.category === "animals");
  if (tab === "special") list = list.filter(g => g.category === "special");
  if (tab === "community") list = list.filter(g => g.category === "community");

  if (list.length === 0) {
    grid.innerHTML = `<div class="empty">Nothing here yet</div>`;
    return;
  }

  grid.innerHTML = list.map((g, i) => cardHTML(g, `
    <button class="price" onclick="buy(${Number(g.id)})">${ico("gem")}${g.price}</button>
    <button class="heart ${state.favorites.includes(g.id) ? "on" : ""}" onclick="toggleFav(${Number(g.id)})">${ico("heart")}</button>
  `, i, animate)).join("");
}

// ---------- RENDER: INVENTORY ----------
function renderInventory(animate = false) {
  if (loading || loadError) {
    document.getElementById("invStats").innerHTML = "";
    invGrid.innerHTML = `<div class="empty">${loading ? "Loading..." : "Couldn't load your inventory."}</div>`;
    return;
  }
  const total = state.inventory.reduce((sum, g) => sum + g.price, 0);
  const listedCount = state.inventory.filter(isListed).length;
  document.getElementById("invStats").innerHTML =
    `<span>${ico("inventory")}${state.inventory.length} gifts${listedCount ? " · " + listedCount + " listed" : ""}</span><span>Value ${ico("gem")}${total.toFixed(1)}</span>`;

  const collection = colInventoryHTML();   // scarves and flags you own
  if (state.inventory.length === 0 && !collection) {
    invGrid.innerHTML = `<div class="empty">Your inventory is empty.<br>Buy a gift on the Market.</div>`;
    return;
  }

  invGrid.innerHTML = state.inventory.map((g, i) => cardHTML(g, `
    <button class="price sell" onclick="openDetail(${Number(g.id)})">${isListed(g) ? "Edit listing" : "Sell"}</button>
    ${g.upgraded || isListed(g) ? "" : `<button class="heart" onclick="goUpgrade(${Number(g.id)})">${ico("upgrade")}</button>`}
  `, i, animate)).join("") + collection;
}

// ---------- RENDER: UPGRADE ----------
function renderUpgrade() {
  const box = document.getElementById("upgradeBox");
  if (loading || loadError) { box.innerHTML = `<div class="empty">${loading ? "Loading..." : "Couldn't load your gifts."}</div>`; return; }
  const eligible = state.inventory.filter(g => !g.upgraded && !isListed(g));   // listed gifts are locked

  if (eligible.length === 0) {
    box.innerHTML = `<div class="empty">Nothing to upgrade.<br>Buy a gift on the Market first.</div>`;
    return;
  }

  const sel = eligible.find(g => g.id === upgradeId) || eligible[0];
  upgradeId = sel.id;

  box.innerHTML = `
    <div class="up-hero" style="--c:${safeColor(sel.color)}">
      <div class="up-art">${art(sel)}</div>
      <h2>${esc(sel.name)}</h2>
      <p class="muted">${esc(sel.serial)} · worth ${sel.price} TON</p>
    </div>

    <div class="picker">
      ${eligible.map(g => `
        <button class="pick ${g.id === sel.id ? "on" : ""}" style="--c:${safeColor(g.color)}" onclick="pickUpgrade(${Number(g.id)})">${art(g)}</button>
      `).join("")}
    </div>

    <div class="panel">
      <h4>Possible results</h4>
      ${Object.entries(RARITY).map(([name, r]) => `
        <div class="odd">
          <span style="color:${r.color}">● ${name}</span>
          <span>${Math.round(r.chance * 100)}%</span>
          <span>x${r.mult} value</span>
        </div>`).join("")}
    </div>

    <button class="big-btn" onclick="upgrade()">${ico("upgrade")}Upgrade for ${UPGRADE_FEE} TON</button>
  `;
}

// ---------- RENDER: PROFILE ----------
function renderProfile() {
  const rawName = user ? user.first_name : "Guest";
  const handle = user && user.username ? "@" + esc(user.username) : "demo mode";
  const avatar = user && user.photo_url
    ? `<img class="avatar" src="${esc(user.photo_url)}" alt="">`
    : `<div class="avatar avatar-fallback">${esc(rawName.charAt(0).toUpperCase())}</div>`;

  const total = state.inventory.reduce((sum, g) => sum + g.price, 0);
  const ready = !loading && !loadError;
  const num = v => (ready ? v : "...");

  document.getElementById("profileBox").innerHTML = `
    <div class="profile-head">
      ${avatar}
      <h2>${esc(rawName)}</h2>
      <p class="muted">${handle}</p>
    </div>

    <div class="stats">
      <div class="panel stat"><b>${ico("gem")}${num(state.balance.toFixed(1))}</b><span>Balance</span></div>
      <div class="panel stat"><b>${num(state.inventory.length)}</b><span>Gifts owned</span></div>
      <div class="panel stat"><b>${state.favorites.length}</b><span>Favorites</span></div>
      <div class="panel stat"><b>${ico("gem")}${num(total.toFixed(1))}</b><span>Portfolio value</span></div>
    </div>

    ${ready ? colProfileHTML() : ""}

    <button class="ghost-btn" disabled>${ico("wallet")}Connect wallet (coming soon)</button>
    ${ONLINE ? "" : `<button class="ghost-btn danger" onclick="resetDemo()">${ico("reset")}Reset demo data</button>`}
    <p class="muted note">${ONLINE ? "Test mode: TON here is fake." : "Demo mode: all TON here is fake."}</p>
  `;
}

// ---------- FEATURED DROP (changes daily) ----------
function renderFeatured() {
  const el = document.getElementById("featured");
  const pool = state.market;
  if (!pool.length) { el.innerHTML = ""; return; }
  const g = pool[Math.floor(Date.now() / 86400000) % pool.length];
  el.innerHTML = `
    <div class="feat-card" style="--c:${safeColor(g.color)}" onclick="openDetail(${Number(g.id)})">
      <div class="sparkles"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="feat-text">
        <span class="feat-tag">${ico("upgrade")}Featured drop</span>
        <h3>${esc(g.name)}</h3>
        <p class="muted">${esc(g.serial)}</p>
        <span class="feat-price">${ico("gem")}${g.price}</span>
      </div>
      <div class="feat-art">${art(g)}</div>
    </div>`;
}

function updateBalance() {
  const el = document.getElementById("balanceVal");
  const next = loading || loadError ? "..." : state.balance.toFixed(1);
  if (el.textContent !== next) {
    el.textContent = next;
    const pill = document.querySelector(".balance");
    pill.classList.remove("bump");
    void pill.offsetWidth;
    pill.classList.add("bump");
  } else {
    el.textContent = next;
  }
}

function renderAll() {
  renderMarket();
  renderInventory();
  renderUpgrade();
  renderProfile();
  updateBalance();
  renderFeatured();
  renderCreate();
}

// ---------- TABS ----------
function showView(name) {
  if (name === "market") {
    renderFeatured();
  }
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("active", v.id === "view-" + name));
  document.querySelectorAll("nav .tab").forEach(t => t.classList.toggle("active", t.dataset.view === name));
  sheet.classList.remove("open");
  window.scrollTo(0, 0);
  haptic("select");

  // cards pop in each time you open a tab
  if (name === "market") renderMarket(true);
  if (name === "inventory") renderInventory(true);
  if (name === "upgrade") renderUpgrade();
  if (name === "profile") renderProfile();
  if (name === "create") renderCreate();
}

// ---------- ACTIONS ----------
function toggleFav(id) {
  const i = state.favorites.indexOf(id);
  if (i >= 0) state.favorites.splice(i, 1);
  else state.favorites.push(id);
  save();
  haptic("light");
  renderMarket();   // no animation here, so the grid doesn't replay on every heart
  renderProfile();
}

function buy(id) {
  const g = state.market.find(x => x.id === id);
  if (!g) return;

  if (state.balance < g.price) {
    haptic("error");
    ask("Not enough TON", "You need " + g.price + " TON but have " + state.balance.toFixed(1) + ".", [{ type: "close" }]);
    return;
  }

  const from = g.listed ? "\nSold by " + g.seller_name : "";
  ask("Buy " + g.name, "Price: " + g.price + " TON" + from + "\n(test money, no real payment)",
    [{ id: "buy", type: "default", text: "Buy" }, { type: "cancel" }],
    btn => {
      if (btn !== "buy") return;

      if (ONLINE) {
        // send the price we showed: if the seller changed it meanwhile, the server refuses
        run("buy", id, { price: g.price }).then(d => { applyState(d.state); haptic("success"); confetti(); }).catch(fail);
        return;
      }

      state.balance = round1(state.balance - g.price);
      state.market = state.market.filter(x => x.id !== id);
      state.inventory.push(g);
      save();
      haptic("success");
      confetti();
      renderAll();
    });
}

// quick sell: GiftVault buys it right away at its value minus 5%
function sell(id) {
  const g = state.inventory.find(x => x.id === id);
  if (!g) return;
  if (!quickSellable(g)) {
    ask("List it instead", "Community gifts can only be sold to other players. Set a price and list it on the market.", [{ type: "close" }]);
    return;
  }

  const fee = round1(g.price * SELL_FEE);
  const get = round1(g.price - fee);

  ask("Quick sell " + g.name,
    "GiftVault buys it now.\nValue: " + g.price + " TON\nFee (5%): " + fee + " TON\nYou get: " + get + " TON\n\nListing it can get you more.",
    [{ id: "sell", type: "default", text: "Sell now" }, { type: "cancel" }],
    btn => {
      if (btn !== "sell") return;

      if (ONLINE) {
        run("sell", id).then(d => { applyState(d.state); haptic("success"); confetti(); }).catch(fail);
        return;
      }

      state.balance = round1(state.balance + get);
      state.inventory = state.inventory.filter(x => x.id !== id);
      state.market.push(g);
      save();
      haptic("success");
      confetti();
      renderAll();
    });
}

// ---------- LISTINGS (sell to other players) ----------
function readListPrice() {
  const v = Number(document.getElementById("lPrice").value);
  return Number.isFinite(v) ? v : 0;
}

// live "you get X" under the price box
function updateListGet() {
  const p = readListPrice();
  document.getElementById("lGet").textContent = p >= 1
    ? "You get " + afterFee(p) + " TON when it sells (5% fee)"
    : "Enter a price from 1 to 10000 TON";
}

function listGift(id) {
  const g = state.inventory.find(x => x.id === id);
  if (!g) return;
  if (!ONLINE) {
    ask("Open in Telegram", "Selling to other players works inside the Telegram app.", [{ type: "close" }]);
    return;
  }
  const price = readListPrice();
  if (!(price >= 1 && price <= 10000)) return fail(new Error("Price must be between 1 and 10000 TON"));
  if (round1(price) !== price) return fail(new Error("Use at most one decimal"));

  run("list", id, { price })
    .then(d => {
      closeDetail();
      applyState(d.state);
      haptic("success");
      ask("Listed", g.name + " is on the market for " + price + " TON.\nYou get " + afterFee(price) + " TON when someone buys it.", [{ type: "close" }]);
    })
    .catch(fail);
}

function unlistGift(id) {
  run("unlist", id)
    .then(d => { closeDetail(); applyState(d.state); haptic("success"); })
    .catch(fail);
}

function goUpgrade(id) {
  upgradeId = id;
  renderUpgrade();
  showView("upgrade");
}

function pickUpgrade(id) {
  upgradeId = id;
  haptic("light");
  renderUpgrade();
}

function rollRarity() {
  let r = Math.random();
  for (const [name, info] of Object.entries(RARITY)) {
    if (r < info.chance) return name;
    r -= info.chance;
  }
  return "Common";
}

function upgrade() {
  const g = state.inventory.find(x => x.id === upgradeId);
  if (!g) return;

  if (state.balance < UPGRADE_FEE) {
    haptic("error");
    ask("Not enough TON", "Upgrading costs " + UPGRADE_FEE + " TON.", [{ type: "close" }]);
    return;
  }

  ask("Upgrade " + g.name, "Cost: " + UPGRADE_FEE + " TON\nYou get a random rarity.",
    [{ id: "go", type: "default", text: "Upgrade" }, { type: "cancel" }],
    btn => {
      if (btn !== "go") return;

      if (ONLINE) {
        run("upgrade", g.id).then(d => {
          applyState(d.state);
          const up = state.inventory.find(x => x.id === g.id);
          setTimeout(() => showReveal(up, d.result.rarity), 350);
        }).catch(fail);
        return;
      }

      state.balance = round1(state.balance - UPGRADE_FEE);
      const rarity = rollRarity();
      g.rarity = rarity;
      g.upgraded = true;
      g.price = round1(g.price * RARITY[rarity].mult);
      g.serial = "#" + (Math.floor(Math.random() * 9000) + 1000);
      save();
      setTimeout(() => showReveal(g, rarity), 350);
    });
}

// ---------- UPGRADE REVEAL (spin, burst, flash) ----------
function showReveal(g, rarity) {
  const rv = document.getElementById("reveal");
  const box = document.getElementById("revArt");
  const color = RARITY[rarity].color;

  rv.style.setProperty("--rc", color);
  rv.className = "reveal show";
  box.className = "reveal-art";
  box.innerHTML = art(g);
  document.getElementById("revRarity").textContent = rarity;
  document.getElementById("revName").textContent = g.name;
  document.getElementById("revValue").innerHTML = ico("gem") + g.price + " TON";

  void box.offsetWidth;          // restart the animation
  box.classList.add("spin");
  haptic("light");

  setTimeout(() => {
    box.classList.remove("spin");
    box.classList.add("pop");
    rv.classList.add("done", "glow");

    const big = rarity === "Epic" || rarity === "Legendary";
    if (big) rv.classList.add("flash");

    burst(box, rarity === "Legendary" ? 46 : rarity === "Epic" ? 32 : 20);
    haptic(rarity === "Legendary" ? "heavy" : big ? "medium" : "light");
    setTimeout(() => haptic("success"), 120);
  }, 1300);
}

function burst(box, count) {
  const wrap = document.createElement("div");
  wrap.className = "burst";
  for (let i = 0; i < count; i++) {
    const p = document.createElement("span");
    const angle = Math.random() * Math.PI * 2;
    const dist = 90 + Math.random() * 120;
    p.style.setProperty("--dx", Math.cos(angle) * dist + "px");
    p.style.setProperty("--dy", Math.sin(angle) * dist + "px");
    p.style.animationDelay = (Math.random() * 0.15) + "s";
    if (i % 3 === 0) p.style.background = "#fff";
    wrap.appendChild(p);
  }
  box.appendChild(wrap);
}

function resetDemo() {
  ask("Reset demo?", "This clears your demo inventory, balance and favorites.",
    [{ id: "reset", type: "destructive", text: "Reset" }, { type: "cancel" }],
    btn => {
      if (btn !== "reset") return;
      try {
        localStorage.removeItem(SAVE_KEY);
        localStorage.removeItem(FAV_KEY);
      } catch (e) {}
      state = load();
      upgradeId = null;
      renderAll();
    });
}

//  CARD DETAILL POPUP 
function openDetail(id) {
  const g = state.market.find(x => x.id === id) || state.inventory.find(x => x.id === id);
  if (!g) return;
  const owned = state.inventory.some(x => x.id === id);
  const up = g.rarity ? rar(g.rarity) : null;
  const tag = up
    ? `<div class="rarity-big" style="--r:${RARITY[up].color}">${up}</div>`
    : "";
  const gid = Number(g.id);
  const listed = owned && isListed(g);
  const status = owned
    ? (listed ? "Listed for " + Number(g.listed_price) + " TON" : "In your inventory")
    : (g.listed ? "Resale by " + esc(g.seller_name) : "New, first owner");

  // owned: sell panel (list / change price / cancel) and quick sell
  // not owned: buy button
  const action = owned ? `
    <div class="panel">
      <h4>${listed ? "Your listing" : "Sell to other players"}</h4>
      <input class="search list-price" id="lPrice" type="number" inputmode="decimal" min="1" max="10000" step="0.1"
        value="${listed ? Number(g.listed_price) : g.price}" oninput="updateListGet()">
      <p class="muted" id="lGet"></p>
      <button class="big-btn" onclick="listGift(${gid})">${ico("gem")}${listed ? "Update price" : "List for sale"}</button>
      ${listed ? `<button class="ghost-btn" onclick="unlistGift(${gid})">Cancel listing</button>` : ""}
    </div>
    ${!listed && quickSellable(g)
      ? `<button class="ghost-btn" onclick="detailAction(${gid}, true)">Quick sell to GiftVault for ${afterFee(g.price)}</button>`
      : ""}`
    : `<button class="big-btn" onclick="detailAction(${gid}, false)">Buy for ${g.price}</button>`;

  document.getElementById("detailBody").innerHTML = `
    <div class="dt-hero" style="--c:${safeColor(g.color)}">
      <div class="sparkles"><i></i><i></i><i></i><i></i><i></i></div>
      <div class="dt-art">${art(g)}</div>
    </div>
    <h2>${esc(g.name)}</h2>
    <p class="muted">${esc(g.serial)} · ${esc(g.category)}</p>
    ${tag}
    ${g.creator_id ? `<div class="odd"><span>Added by</span><span class="by-link" data-creator="${Number(g.creator_id)}">${esc(g.creator_name)} ›</span></div>` : ""}
    <div class="panel">
      <div class="odd"><span>${owned ? "Value" : "Price"}</span><span style="color:#fff">${ico("gem")} ${g.price} TON</span></div>
      <div class="odd"><span>Status</span><span style="color:#fff">${status}</span></div>
      <div class="odd"><span>Rarity</span><span style="color:${RARITY[tierOf(g)].color}">● ${tierOf(g)}</span></div>
    </div>
    ${action}
    <button class="ghost-btn" onclick="closeDetail()">Close</button>
  `;
  if (owned) updateListGet();
  document.getElementById("detail").classList.add("show");
  haptic("light");
}

function closeDetail() {
  document.getElementById("detail").classList.remove("show");
}

function detailAction(id, owned) {
  closeDetail();
  if (owned) sell(id); else buy(id);
}

// ---------- CREATOR PAGE ----------
function openCreator(id) {
  let ov = document.getElementById("creator");
  if (!ov) {
    ov = document.createElement("div");
    ov.id = "creator";
    ov.className = "creator";
    document.body.appendChild(ov);
  }
  ov.innerHTML = `<div class="cr-inner"><button class="ghost-btn" onclick="closeCreator()">‹ Back</button><p class="muted" style="text-align:center">Loading...</p></div>`;
  ov.classList.add("show");
  ov.scrollTop = 0;
  haptic("light");
  call("creator", null, { creatorId: id })
    .then(d => renderCreator(d.creator))
    .catch(e => { closeCreator(); fail(e); });
}

function renderCreator(c) {
  const ov = document.getElementById("creator");
  if (!ov) return;
  if (!c) {
    ov.innerHTML = `<div class="cr-inner"><button class="ghost-btn" onclick="closeCreator()">‹ Back</button><div class="empty">Creator not found</div></div>`;
    return;
  }
  const sold = c.items.filter(x => x.sold).length;
  const cards = c.items.map((g, i) => cardHTML(
    norm(g),
    `<span class="price${g.sold ? " sold" : ""}">${g.sold ? "Sold" : ico("gem") + g.price}</span>`,
    i, true
  )).join("");
  ov.innerHTML = `
    <div class="cr-inner">
      <button class="ghost-btn" onclick="closeCreator()">‹ Back</button>
      <div class="profile-head">
        <div class="avatar avatar-fallback">${esc(String(c.name).charAt(0).toUpperCase())}</div>
        <h2>${esc(c.name)}</h2>
        <p class="muted">${c.username ? "@" + esc(c.username) : ""}</p>
      </div>
      <div class="stats">
        <div class="panel stat"><b>${c.items.length}</b><span>Items</span></div>
        <div class="panel stat"><b>${sold}</b><span>Sold</span></div>
      </div>
      ${c.items.length ? `<div class="cr-grid">${cards}</div>` : `<div class="empty">Nothing here yet</div>`}
    </div>`;
}

function closeCreator() {
  const ov = document.getElementById("creator");
  if (ov) ov.classList.remove("show");
}

//CONFETTI 
function confetti() {
  const wrap = document.createElement("div");
  wrap.className = "confetti";
  const colors = ["#ff4fa3", "#3df2ff", "#8b5cff", "#ffd23f", "#5dffb8", "#ffffff"];
  for (let i = 0; i < 40; i++) {
    const p = document.createElement("i");
    const angle = Math.random() * Math.PI - Math.PI;   // upward fan
    const dist = 120 + Math.random() * 200;
    p.style.setProperty("--dx", Math.cos(angle) * dist + "px");
    p.style.setProperty("--dy", Math.sin(angle) * dist + 60 + "px");
    p.style.setProperty("--rot", (Math.random() * 720 - 360) + "deg");
    p.style.setProperty("--k", colors[i % colors.length]);
    p.style.animationDelay = (Math.random() * 0.1) + "s";
    wrap.appendChild(p);
  }
  document.body.appendChild(wrap);
  setTimeout(() => wrap.remove(), 1500);
}


// ---------- CREATE (submit your own gift) ----------
let createImage = null;   // base64 image, ready to send

function renderCreate() {
  const box = document.getElementById("createBox");

  // build the form only once, so typing isn't wiped on every redraw
  if (!box.dataset.ready) {
    box.dataset.ready = "1";
    box.innerHTML = `
      <div class="panel">
        <h4>Create a gift</h4>
        <p class="muted">Upload your own artwork (PNG or WebP with a transparent background). It goes live after review.</p>
        <label class="upload">
          <input type="file" id="cFile" accept="image/png,image/webp" hidden>
          <img id="cPreview" alt="" hidden>
          <span id="cHint">${ico("plus")}<br>Tap to choose an image</span>
        </label>
        <input class="search" id="cName" maxlength="24" placeholder="Name (2-24 characters)">
        <input class="search" id="cPrice" type="number" min="1" max="1000" placeholder="Price in TON (1-1000)">
        <label class="rules"><input type="checkbox" id="cRules"> I made this myself and have the right to sell it. No brands, real people, adult content, weapons or drugs. My Telegram name and @username will be shown on items I publish.</label>
        <button class="big-btn" id="cSubmit">${ico("upgrade")}Submit for review</button>
      </div>
      <div class="panel"><h4>My creations</h4><div id="myList"></div></div>`;
    document.getElementById("cFile").addEventListener("change", onPickFile);
    document.getElementById("cSubmit").addEventListener("click", submitCreation);
  }

  const colors = { approved: "#5dffb8", pending: "#ffc233", rejected: "#ff8aa0" };
  const mine = state.mine || [];
  document.getElementById("myList").innerHTML = mine.length
    ? mine.map(m => `
        <div class="odd">
          <span>${esc(m.name)}</span>
          <span>${Number(m.price)} TON</span>
          <span style="color:${colors[m.status] || "#fff"}">${esc(m.status)}</span>
        </div>`).join("")
    : `<p class="muted">Nothing yet.</p>`;
}

function onPickFile(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 8 * 1024 * 1024) { fail(new Error("Pick an image under 8 MB")); return; }

  const url = URL.createObjectURL(file);
  const im = new Image();
  im.onerror = () => { URL.revokeObjectURL(url); fail(new Error("That file isn't a usable image")); };
  im.onload = () => {
    URL.revokeObjectURL(url);
    let size = 512;   // shrink step by step until it's small enough
    const encode = () => {
      const s = Math.min(1, size / Math.max(im.width, im.height));
      const c = document.createElement("canvas");
      c.width = Math.max(1, Math.round(im.width * s));
      c.height = Math.max(1, Math.round(im.height * s));
      c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
      c.toBlob(blob => {
        if (!blob) { fail(new Error("Couldn't read that image")); return; }
        if (blob.size > 480 * 1024) {
          if (size <= 160) { fail(new Error("Image is too detailed, try a simpler one")); return; }
          size = Math.round(size * 0.75);
          encode();
          return;
        }
        const r = new FileReader();
        r.onload = () => {
          createImage = String(r.result).split(",")[1];
          const pv = document.getElementById("cPreview");
          pv.src = r.result;
          pv.hidden = false;
          document.getElementById("cHint").hidden = true;
        };
        r.readAsDataURL(blob);
      }, "image/webp", 0.9);   // iPhones fall back to PNG, the server accepts both
    };
    encode();
  };
  im.src = url;
}

function submitCreation() {
  if (!ONLINE) { ask("Open in Telegram", "Creating gifts works inside the Telegram app.", [{ type: "close" }]); return; }

  const name = document.getElementById("cName").value.trim();
  const price = Number(document.getElementById("cPrice").value);
  if (!createImage) return fail(new Error("Choose an image first"));
  if (name.length < 2) return fail(new Error("Give it a name (2-24 characters)"));
  if (!(price >= 1 && price <= 1000)) return fail(new Error("Price must be between 1 and 1000"));
  if (!document.getElementById("cRules").checked) return fail(new Error("Please confirm the rules"));

  const btn = document.getElementById("cSubmit");
  btn.disabled = true;
  call("submit", null, { name, price, image: createImage })
    .then(d => {
      applyState(d.state);
      createImage = null;
      document.getElementById("cName").value = "";
      document.getElementById("cPrice").value = "";
      document.getElementById("cRules").checked = false;
      document.getElementById("cPreview").hidden = true;
      document.getElementById("cHint").hidden = false;
      haptic("success");
      ask("Submitted", "Your gift is waiting for review. You can follow it in My creations.", [{ type: "close" }]);
    })
    .catch(fail)
    .finally(() => { btn.disabled = false; });
}


// ---------- EVENTS ----------
document.getElementById("search").addEventListener("input", e => {
  query = e.target.value;
  renderMarket();
});

document.querySelectorAll(".chip.locked").forEach(btn => {
  btn.addEventListener("click", () => {
    haptic("light");
    ask("Coming soon", "New collections are on the way.", [{ type: "close" }]);
  });
});

document.querySelectorAll(".chip:not(.locked)").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".chip").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    tab = btn.dataset.tab;
    haptic("select");
    renderMarket(true);
  });
});

document.getElementById("openFilter").addEventListener("click", () => {
  sheet.classList.toggle("open");
});

document.querySelectorAll(".opt").forEach(btn => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".opt").forEach(b => b.classList.remove("active"));
    btn.classList.add("active");
    sort = btn.dataset.sort;
    sheet.classList.remove("open");
    renderMarket(true);
  });
});

document.querySelectorAll("nav .tab").forEach(t => {
  t.addEventListener("click", () => showView(t.dataset.view));
});

// tap a creator name -> creator page; tap a card -> detail popup
document.addEventListener("click", e => {
  const who = e.target.closest("[data-creator]");
  if (who) {
    closeDetail();
    openCreator(Number(who.dataset.creator));
    return;
  }
  const card = e.target.closest(".card");
  if (!card || e.target.closest("button")) return;
  if (card.dataset.col) {           // a scarf or flag
    const c = card.dataset.copy || card.dataset.listing;
    openColDetail(card.dataset.col, c ? Number(c) : null);
    return;
  }
  const id = Number(card.dataset.id);
  const found = state.market.some(x => x.id === id) || state.inventory.some(x => x.id === id);
  if (!found) return;               // sold items on a creator page have no popup
  if (card.closest("#creator")) closeCreator();
  openDetail(id);
});

document.getElementById("detail").addEventListener("click", e => {
  if (e.target.id === "detail") closeDetail();
});

document.getElementById("revClose").addEventListener("click", () => {
  document.getElementById("reveal").className = "reveal";
  renderAll();
});



// ---------- START ----------
function start() {
  if (!COL.loaded) loadCatalogFiles();   // scarves, flags and sets from data/*.json
  loading = true;
  loadError = null;
  renderAll();     // other tabs show "Loading..."
  grid.innerHTML = `<div class="empty">Loading...</div>`;

  if (!ONLINE) {
    setTimeout(() => { loading = false; renderAll(); renderMarket(true); }, 800);
    return;
  }
  call("load")
    .then(d => { loading = false; applyState(d.state); renderMarket(true); })
    .catch(e => {
      loading = false;
      loadError = String(e.message || e);
      haptic("error");
      renderAll();   // every tab shows the error, never stale numbers
    });
}

start();

// open a tab straight away when the bot links to one, e.g. ?view=create
const startView = new URLSearchParams(location.search).get("view");
if (["market", "inventory", "upgrade", "create", "profile"].includes(startView)) showView(startView);