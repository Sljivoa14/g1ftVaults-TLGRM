// ---------- TRADE OFFERS: swap collectibles with another player ----------
// Loaded before script.js, like collectibles.js; uses their helpers when called.
//
// How a trade works:
//  1. you pick a player (by @username, or from one of their listings)
//  2. you pick what you give and what you want back (up to 6 each side)
//  3. they accept or decline. Accepting swaps everything in one database
//     transaction: either both sides get their items, or nothing changes.

const trades = () => (state.col && state.col.trades) || { open: [], history: [] };
const incomingOffers = () => trades().open.filter(o => !o.mine);
const outgoingOffers = () => trades().open.filter(o => o.mine);
const inOpenOffer = copyId => outgoingOffers().some(o => o.give.some(x => x.copy === copyId));

// a red number on the Inventory tab while offers are waiting for you
function updateTradeDot() {
  const tab = document.querySelector('nav .tab[data-view="inventory"]');
  if (!tab) {
    return;
  }
  let dot = tab.querySelector(".tab-dot");
  const n = incomingOffers().length;
  if (!n) {
    if (dot) {
      dot.remove();
    }
    return;
  }
  if (!dot) {
    dot = document.createElement("span");
    dot.className = "tab-dot";
    tab.appendChild(dot);
  }
  dot.textContent = n > 9 ? "9+" : String(n);
}

// one item inside an offer or the builder
function tradeTile(itemId, serial, extra = "") {
  const it = colItem(itemId);
  if (!it) {
    return `<div class="t-tile unknown" ${extra}><b>${esc(itemId)}</b><span>#${Number(serial)}</span></div>`;
  }
  return `
    <div class="t-tile r-${it.tier.toLowerCase()}" ${extra}>
      <div class="t-art">${colArt(it)}</div>
      <b>${esc(it.name)}</b><span>#${Number(serial)} / ${Number(it.max)}</span>
    </div>`;
}
const tileRow = list =>
  list.length
    ? `<div class="t-row">${list.map(x => tradeTile(x.item, x.serial)).join("")}</div>`
    : `<p class="muted t-none">nothing</p>`;

const STATUS = {
  accepted: "Accepted",
  declined: "Declined",
  cancelled: "Cancelled",
  expired: "Expired"
};
const when = t =>
  t ? new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "";

function offerCard(o) {
  const name = esc(o.other_name);
  // "give" is always what the sender gives; show it from my side
  const iGive = o.mine ? o.give : o.get;
  const iGet = o.mine ? o.get : o.give;
  const buttons =
    o.status !== "pending"
      ? `<div class="t-status">${STATUS[o.status] || esc(o.status)} · ${when(o.decided_at)}</div>`
      : o.mine
        ? `<button class="ghost-btn" onclick="cancelOffer(${Number(o.id)})">Cancel offer</button>`
        : `<div class="t-actions">
         <button class="big-btn" onclick="acceptOffer(${Number(o.id)})">Accept</button>
         <button class="ghost-btn" onclick="declineOffer(${Number(o.id)})">Decline</button>
       </div>`;
  return `
    <div class="t-offer${o.status === "pending" && !o.mine ? " incoming" : ""}">
      <div class="t-who">${o.mine ? "You → " + name : name + " → you"} <small>${when(o.created_at)}</small></div>
      <div class="t-side"><span>You give</span>${tileRow(iGive)}</div>
      <div class="t-side"><span>You get</span>${tileRow(iGet)}</div>
      ${buttons}
    </div>`;
}

// the Trades panel at the top of the Inventory tab
function tradesPanelHTML() {
  if (!ONLINE) {
    return `<div class="panel"><h4>Trades</h4><p class="muted">Swap collectibles with other players inside Telegram.</p></div>`;
  }
  const inc = incomingOffers();
  const out = outgoingOffers();
  const hist = trades().history.slice(0, 10);
  return `
    <div class="panel trades">
      <h4>Trade with a player</h4>
      <p class="muted t-lead">Type their @username, pick what you swap, send the offer.</p>
      <div class="t-start">
        <input class="search" id="tradeUser" placeholder="@username" aria-label="Player's @username" maxlength="40" autocomplete="off"
          autocapitalize="off" spellcheck="false" enterkeyhint="go" onkeydown="if (event.key === 'Enter') startTradeByName()">
        <button class="big-btn" onclick="startTradeByName()">Trade</button>
      </div>
      ${inc.length ? `<h5>Offers for you · ${inc.length}</h5>` + inc.map(offerCard).join("") : ""}
      ${out.length ? `<h5>Your open offers · ${out.length}</h5>` + out.map(offerCard).join("") : ""}
      ${!inc.length && !out.length ? `<p class="muted">No open offers yet. You can also open a player's listing on the Market and tap "Offer a trade".</p>` : ""}
      ${hist.length ? `<details class="t-history"><summary>Trade history · ${trades().history.length}</summary>${hist.map(offerCard).join("")}</details>` : ""}
    </div>`;
}

// ---------- BUILDER ----------
let builder = null; // { partner, give: Set, get: Set }

function startTradeByName() {
  const v = (document.getElementById("tradeUser").value || "").trim();
  if (!/^@?[A-Za-z0-9_]{3,32}$/.test(v)) {
    return fail(new Error("Type a Telegram @username"));
  }
  openTradeBuilder({ username: v });
}

function openTradeBuilder({ username = null, copyId = null }) {
  run("partner", null, { username, copyId })
    .then(d => {
      builder = {
        partner: d.partner,
        give: new Set(),
        get: new Set(copyId ? [Number(copyId)] : [])
      };
      renderBuilder();
      document.getElementById("detail").classList.add("show");
    })
    .catch(fail);
}

function toggleTradePick(side, copyId) {
  const set = builder[side];
  if (set.has(copyId)) {
    set.delete(copyId);
  } else if (set.size >= 6) {
    return fail(new Error("Up to 6 items on each side"));
  } else {
    set.add(copyId);
  }
  haptic("select");
  renderBuilder();
}

function renderBuilder() {
  const p = builder.partner;
  // copies of removed items can't be shown properly, so they stay out of trades
  // streak medals can't be traded (the server refuses too)
  const tradeable = c => {
    const it = colItem(c.item);
    return it && it.kind !== "streak";
  };
  const mine = myCopies().filter(tradeable);
  const theirs = (p.copies || []).filter(tradeable);
  const pick = (side, c) =>
    tradeTile(
      c.item,
      c.serial,
      `role="button" tabindex="0" aria-pressed="${builder[side].has(c.id)}" onclick="toggleTradePick('${side}', ${Number(c.id)})" data-on="${builder[side].has(c.id) ? 1 : 0}"`
    );
  const n = builder.give.size + builder.get.size;
  document.getElementById("detailBody").innerHTML = `
    <h2>Trade with ${esc(p.name)}</h2>
    <p class="muted">${p.username ? "@" + esc(p.username) + " · " : ""}Tap items to add them. Nothing moves until they accept.</p>
    <div class="panel">
      <h4>You give · ${builder.give.size}/6</h4>
      ${mine.length ? `<div class="t-pick">${mine.map(c => pick("give", c)).join("")}</div>` : `<p class="muted">You don't own any collectibles yet.</p>`}
    </div>
    <div class="panel">
      <h4>You get · ${builder.get.size}/6</h4>
      ${theirs.length ? `<div class="t-pick">${theirs.map(c => pick("get", c)).join("")}</div>` : `<p class="muted">${esc(p.name)} has no collectibles yet.</p>`}
    </div>
    <button class="big-btn" ${n ? "" : "disabled"} onclick="sendOffer()">${ico("trade")}Send offer</button>
    <button class="ghost-btn" onclick="closeDetail()">Close</button>`;
}

function sendOffer() {
  const give = [...builder.give];
  const get = [...builder.get];
  const p = builder.partner;
  run("offer", null, { to: p.id, give, get })
    .then(d => {
      closeDetail();
      applyState(d.state);
      haptic("success");
      // popups are plain text, so the name needs no escaping here
      ask("Offer sent", p.name + " gets a message from the bot and can accept or decline.", [
        { type: "close" }
      ]);
    })
    .catch(fail);
}

// ---------- ANSWERS ----------
function acceptOffer(id) {
  const o = incomingOffers().find(x => x.id === id);
  if (!o) {
    return;
  }
  const list = l =>
    l
      .map(x => {
        const it = colItem(x.item);
        return (it ? it.name : x.item) + " #" + x.serial;
      })
      .join(", ") || "nothing";
  ask(
    "Accept this trade?",
    "You give: " + list(o.get) + "\nYou get: " + list(o.give),
    [{ id: "go", type: "default", text: "Accept" }, { type: "cancel" }],
    btn => {
      if (btn !== "go") {
        return;
      }
      run("oaccept", null, { offerId: id })
        .then(d => {
          closeDetail();
          applyState(d.state);
          if (!d.result || !d.result.ok) {
            haptic("error");
            ask(
              "Trade not possible",
              (d.result && d.result.error) || "This offer is no longer valid.",
              [{ type: "close" }]
            );
            return;
          }
          haptic("success");
          confetti();
          ask("Trade done!", "The items have swapped." + badgeNote(d.result.badges), [
            { type: "close" }
          ]);
        })
        .catch(fail);
    }
  );
}

function declineOffer(id) {
  run("odecline", null, { offerId: id })
    .then(d => {
      applyState(d.state);
      haptic("success");
    })
    .catch(fail);
}

function cancelOffer(id) {
  run("ocancel", null, { offerId: id })
    .then(d => {
      applyState(d.state);
      haptic("success");
    })
    .catch(fail);
}
