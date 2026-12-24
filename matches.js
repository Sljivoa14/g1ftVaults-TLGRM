// ---------- MATCHES: guess the score of a real match ----------
// Loaded before script.js, like collectibles.js; uses their helpers when called.
//
// The server picks one real match at a time, closes it at kickoff and gives points when the result is in.
// Guessing is free and never costs Stars. Match data: OpenLigaDB, ODbL 1.0 (the credit under the page has to stay).

const matchesState = () => (state.col && state.col.matches) || { open: null, recent: [], stats: {} };
let guess = null;   // the score on the buttons, not saved yet: { id, home, away }

const kickoffText = t => new Date(t).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// the club's crest, or its initials if we don't have one
function teamCrest(t) {
  const ini = esc(initials(t.name));
  const src = COL_ID.test(t.club || "") ? `assets/crests/${t.club}.webp` : "";
  return `<div class="mt-crest">${src && !missingCrests.has(src)
    ? `<img src="${src}" alt="" data-ini="${ini}" onerror="crestFallback(this)">`
    : `<div class="crest-ph">${ini}</div>`}</div>`;
}

function currentGuess(m) {
  if (!guess || guess.id !== m.id) guess = { id: m.id, home: m.guess ? Number(m.guess.home) : 0, away: m.guess ? Number(m.guess.away) : 0 };
  return guess;
}

function guessTeam(m, side) {
  const t = m[side], n = currentGuess(m)[side];
  return `
    <div class="mt-team">
      ${teamCrest(t)}
      <b>${esc(t.name)}</b>
      <div class="mt-step">
        <button aria-label="One goal less for ${esc(t.name)}" onclick="stepGuess('${side}', -1)">−</button>
        <output id="g-${side}" aria-label="Goals for ${esc(t.name)}">${n}</output>
        <button aria-label="One goal more for ${esc(t.name)}" onclick="stepGuess('${side}', 1)">+</button>
      </div>
    </div>`;
}

function openMatchHTML(m) {
  if (!m || Date.parse(m.kickoff) <= Date.now()) return `<div class="panel"><h4>No open match right now</h4><p class="muted">The next one is picked automatically. Check back later today.</p></div>`;
  const prize = Number(m.prize) || 0, players = Number(m.players) || 0;
  return `
    <div class="panel match">
      <div class="mt-top"><b>${esc(m.league)}</b><span>${esc(m.round)}</span></div>
      <div class="mt-teams">${guessTeam(m, "home")}<span class="mt-vs">–</span>${guessTeam(m, "away")}</div>
      <button class="big-btn" id="saveGuess" onclick="saveGuess()"></button>
      <p class="muted mt-info">Kickoff ${esc(kickoffText(m.kickoff))}<br>Guesses close in ${timeLeft(Date.parse(m.kickoff) - Date.now())}${players ? ` · ${players} player${players === 1 ? "" : "s"} guessed` : ""}</p>
      ${prize ? `<p class="mt-prize">${ico("gem")}An exact score also wins ${prize} Stars</p>` : ""}
    </div>`;
}

function recentMatchHTML(m) {
  const g = m.guess, done = m.status === "final";
  const pts = g && done ? Number(g.points) || 0 : null;
  const line = m.status === "void" ? "Called off, no points"
    : !g ? (done ? "You didn't guess" : "Waiting for the result")
    : `Your guess ${Number(g.home)}–${Number(g.away)}${done ? "" : " · waiting for the result"}`;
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
    box.innerHTML = `<h2>Guess the score</h2><p class="muted">${loading ? "Loading..." : "Couldn't load the match."}</p>`;
    return;
  }
  const { open, recent, stats } = matchesState();
  const s = k => Number(stats && stats[k]) || 0;
  box.innerHTML = `
    <h2>Guess the score</h2>
    <p class="muted mt-lead">One real match at a time. Exact score 10 points, right result 3. It's free, and the points count on the leaderboard.</p>
    ${openMatchHTML(open)}
    ${s("played") ? `<div class="mt-stats">
      <div class="panel stat"><b>${s("points")}</b><span>Points</span></div>
      <div class="panel stat"><b>${s("exact")}</b><span>Exact</span></div>
      <div class="panel stat"><b>${s("right")}</b><span>Right result</span></div>
    </div>` : ""}
    ${recent && recent.length ? `<div class="panel"><h4>Last matches</h4>${recent.map(recentMatchHTML).join("")}</div>` : ""}
    <p class="muted note">The score after 90 minutes plus stoppage time counts.<br>Match data from <a href="https://www.openligadb.de" target="_blank" rel="noopener">OpenLigaDB (www.openligadb.de)</a>,<br>licensed under <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noopener">ODbL 1.0</a></p>`;
  updateGuessButton();
}

// the button says what a tap would do, and rests when there's nothing new to save
function updateGuessButton() {
  const btn = document.getElementById("saveGuess"), m = matchesState().open;
  if (!btn || !m) return;
  const g = currentGuess(m), same = !!m.guess && Number(m.guess.home) === g.home && Number(m.guess.away) === g.away;
  btn.disabled = same;
  btn.textContent = same ? `Your guess: ${g.home}–${g.away}` : `${m.guess ? "Change my guess to" : "Guess"} ${g.home}–${g.away}`;
}

function stepGuess(side, d) {
  const m = matchesState().open;
  if (!m || (side !== "home" && side !== "away")) return;
  const g = currentGuess(m);
  g[side] = Math.max(0, Math.min(15, g[side] + d));   // same limits as the database
  document.getElementById("g-" + side).textContent = g[side];
  updateGuessButton();
  haptic("select");
}

function saveGuess() {
  const m = matchesState().open;
  if (!m) return;
  const g = currentGuess(m);
  run("predict", null, { matchId: m.id, home: g.home, away: g.away })
    .then(d => { applyState(d.state); haptic("success"); })
    .catch(fail);
}
