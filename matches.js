// ---------- MATCHES: guess who wins a real match, and the exact score for a bonus ----------
// Loaded before script.js, like collectibles.js; uses their helpers when called.
//
// The server picks one real match at a time, closes it at kickoff and gives points when the result is in.
// Guessing is free and never costs Stars. Match data: OpenLigaDB, ODbL 1.0 (the credit under the page has to stay).

const matchesState = () =>
  (state.col && state.col.matches) || { open: null, recent: [], stats: {} };
// right and wrong guesses as "10-1"; "" before the first result. Called-off matches don't count
const recordText = (won, lost) => (Number(won) + Number(lost) > 0 ? `${Number(won)}-${Number(lost)}` : "");
function myRecord() {
  const s = matchesState().stats || {};
  const right = Number(s.right) || 0;
  return recordText(right, (Number(s.played) || 0) - right);
}
// what's on the buttons, not saved yet: { id, pick: "home" | "draw" | "away" | null, score: true if a score is added, home, away }
let guess = null;

const kickoffText = t =>
  new Date(t).toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit"
  });

// the club's crest, or its initials if we don't have one
function teamCrest(t) {
  const ini = esc(initials(t.name));
  const src = COL_ID.test(t.club || "") ? `assets/crests/${t.club}.webp` : "";
  return `<div class="mt-crest">${
    src && !missingCrests.has(src)
      ? `<img src="${src}" alt="" data-ini="${ini}" onerror="crestFallback(this)">`
      : `<div class="crest-ph">${ini}</div>`
  }</div>`;
}

// a guess from the server; the score is null when only the winner was guessed
const hasScore = g => !!g && g.home !== null && g.away !== null;
const sideOf = (home, away) => (home > away ? "home" : home < away ? "away" : "draw");
const guessText = (m, g, score) =>
  (g.pick === "draw" ? "Draw" : `${m[g.pick].name} to win`) +
  (score ? `, ${Number(g.home)}–${Number(g.away)}` : "");

function currentGuess(m) {
  if (!guess || guess.id !== m.id) {
    const g = m.guess;
    const score = hasScore(g);
    guess = {
      id: m.id,
      pick: g ? g.pick : null,
      score,
      home: score ? Number(g.home) : 0,
      away: score ? Number(g.away) : 0
    };
  }
  return guess;
}

const pickTeam = (m, side) => `
  <button class="mt-pick" data-pick="${side}" onclick="pickWinner('${side}')">${teamCrest(m[side])}<b>${esc(m[side].name).replace("Mönchengladbach", "Mönchen&shy;gladbach")}</b></button>`;

const goalStepper = (m, side) => `
  <div class="mt-step">
    <button aria-label="One goal less for ${esc(m[side].name)}" onclick="stepGuess('${side}', -1)">−</button>
    <output id="g-${side}" aria-label="Goals for ${esc(m[side].name)}"></output>
    <button aria-label="One goal more for ${esc(m[side].name)}" onclick="stepGuess('${side}', 1)">+</button>
  </div>`;

function openMatchHTML(m) {
  if (!m || Date.parse(m.kickoff) <= Date.now()) {
    return `<div class="panel"><h4>No open match right now</h4><p class="muted">The next one is picked automatically. Check back later today.</p></div>`;
  }
  const prize = Number(m.prize) || 0;
  const players = Number(m.players) || 0;
  return `
    <div class="panel match">
      <div class="mt-top"><b>${esc(m.league)}</b><span>${esc(m.round)}</span></div>
      <div class="mt-picks" role="group" aria-label="Who wins?">
        ${pickTeam(m, "home")}
        <button class="mt-pick" data-pick="draw" onclick="pickWinner('draw')"><b>Draw</b></button>
        ${pickTeam(m, "away")}
      </div>
      <button class="ghost-btn mt-bonus" id="bonusBtn" aria-controls="bonusScore" onclick="toggleScore()"></button>
      <div class="mt-score" id="bonusScore">${goalStepper(m, "home")}<span class="mt-vs">–</span>${goalStepper(m, "away")}</div>
      <button class="big-btn" id="saveGuess" onclick="saveGuess()"></button>
      <p class="muted mt-info">Kickoff ${esc(kickoffText(m.kickoff))}<br>Guesses close in ${timeLeft(Date.parse(m.kickoff) - Date.now())}${players ? ` · ${players} player${players === 1 ? "" : "s"} guessed` : ""}</p>
      ${prize ? `<p class="mt-prize">${ico("gem")}The exact score also wins ${prize} Stars</p>` : ""}
    </div>`;
}

function recentMatchHTML(m) {
  const g = m.guess;
  const done = m.status === "final";
  const pts = g && done ? Number(g.points) || 0 : null;
  const line =
    m.status === "void"
      ? "Called off, no points"
      : !g
        ? done
          ? "You didn't guess"
          : "Waiting for the result"
        : `Your guess: ${esc(guessText(m, g, hasScore(g)))}${done ? "" : " · waiting for the result"}`;
  return `
    <div class="mr-row">
      <div class="mr-text">
        <b>${esc(m.home.name)} ${done ? `${Number(m.home.goals)}–${Number(m.away.goals)}` : "–"} ${esc(m.away.name)}</b>
        <span>${line}</span>
      </div>
      ${pts === null ? "" : `<span class="mr-pts${pts ? " won" : ""}">+${pts}</span>`}
    </div>`;
}

function renderMatches() {
  const box = document.getElementById("matchBox");
  if (loading || loadError) {
    box.innerHTML = `<h2>Guess the winner</h2><p class="muted">${loading ? "Loading..." : "Couldn't load the match."}</p>`;
    return;
  }
  const { open, recent, stats } = matchesState();
  const s = k => Number(stats && stats[k]) || 0;
  box.innerHTML = `
    <h2>Guess the winner</h2>
    <p class="muted mt-lead">One real match at a time. The right pick is worth 3 points, and the exact score adds 7 more. It's free, and the points count on the leaderboard.</p>
    ${openMatchHTML(open)}
    ${
      s("played")
        ? `<div class="mt-stats">
      <div class="panel stat"><b>${myRecord()}</b><span>Right-wrong</span></div>
      <div class="panel stat"><b>${s("points")}</b><span>Points</span></div>
      <div class="panel stat"><b>${s("right")}</b><span>Right picks</span></div>
      <div class="panel stat"><b>${s("exact")}</b><span>Exact scores</span></div>
    </div>`
        : ""
    }
    ${recent && recent.length ? `<div class="panel"><h4>Last matches</h4>${recent.map(recentMatchHTML).join("")}</div>` : ""}
    <p class="muted note">The score after 90 minutes plus stoppage time counts.<br>Match data from <a href="https://www.openligadb.de" target="_blank" rel="noopener">OpenLigaDB (www.openligadb.de)</a>,<br>licensed under <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL 1.0</a></p>`;
  updateGuess();
}

// shows the guess on the buttons without redrawing the page, so the focus stays where it is.
// The save button says what a tap would do, and rests when there's nothing new to save
function updateGuess() {
  const btn = document.getElementById("saveGuess");
  const m = matchesState().open;
  if (!btn || !m) {
    return;
  }
  const g = currentGuess(m);
  const old = m.guess;
  document
    .querySelectorAll(".mt-pick")
    .forEach(b => b.setAttribute("aria-pressed", b.dataset.pick === g.pick));
  for (const side of ["home", "away"]) {
    document.getElementById("g-" + side).textContent = g[side];
  }
  document.getElementById("bonusScore").hidden = !g.score;
  const bonus = document.getElementById("bonusBtn");
  bonus.disabled = !g.pick;
  bonus.setAttribute("aria-expanded", g.score);
  bonus.textContent = g.score ? "Remove the score" : "Add the exact score (+7 bonus)";
  const same =
    !!old &&
    old.pick === g.pick &&
    hasScore(old) === g.score &&
    (!g.score || (Number(old.home) === g.home && Number(old.away) === g.away));
  btn.disabled = same || !g.pick;
  btn.textContent = !g.pick
    ? "Tap who wins, or a draw"
    : `${same ? "Your guess" : old ? "Change to" : "Guess"}: ${guessText(m, g, g.score)}`;
}

// a small score that fits the pick
const START_SCORE = { home: [1, 0], draw: [1, 1], away: [0, 1] };

function pickWinner(side) {
  const m = matchesState().open;
  if (!m || !START_SCORE[side]) {
    return;
  }
  const g = currentGuess(m);
  g.pick = side;
  if (g.score && sideOf(g.home, g.away) !== side) {
    [g.home, g.away] = START_SCORE[side];
  }
  updateGuess();
  haptic("select");
}

function toggleScore() {
  const m = matchesState().open;
  const g = m && currentGuess(m);
  if (!g || !g.pick) {
    return;
  }
  g.score = !g.score;
  if (g.score && sideOf(g.home, g.away) !== g.pick) {
    [g.home, g.away] = START_SCORE[g.pick];
  }
  updateGuess();
  haptic("select");
}

function stepGuess(side, d) {
  const m = matchesState().open;
  if (!m || (side !== "home" && side !== "away")) {
    return;
  }
  const g = currentGuess(m);
  g[side] = Math.max(0, Math.min(15, g[side] + d)); // same limits as the database
  g.pick = sideOf(g.home, g.away); // the winner always follows the score
  updateGuess();
  haptic("select");
}

function saveGuess() {
  const m = matchesState().open;
  const g = m && currentGuess(m);
  if (!g || !g.pick) {
    return;
  }
  run("predict", null, {
    matchId: m.id,
    pick: g.pick,
    home: g.score ? g.home : null,
    away: g.score ? g.away : null
  })
    .then(d => {
      applyState(d.state);
      haptic("success");
    })
    .catch(fail);
}
