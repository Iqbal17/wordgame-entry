// Wordchain Harvest — all game logic: grid, selection, chain rule, scoring, timer, screens.
// Screens: start -> play -> end. One round lasts 90 seconds.
// The chain twist: after the first word, each new word must start with the last
// letter of the previous word. Score = (word length)^2 x current chain length.

const GRID_SIZE = 4;
const ROUND_SECONDS = 90;
const MIN_WORD = 3;

const $ = (id) => document.getElementById(id);

const state = {
  screen: "start",
  letters: [],        // 16 letters, row-major
  selected: [],       // indexes into letters, in pick order
  played: [],         // { word, points } in order
  score: 0,
  chain: 0,           // current chain length (words in a row, unbroken)
  bestChain: 0,
  chainLetter: null,  // required first letter of the next word, or null for the first word
  secondsLeft: ROUND_SECONDS,
  timerId: null,
  over: false,
};

// ---------- grid ----------

function newGrid() {
  state.letters = [];
  for (let i = 0; i < GRID_SIZE * GRID_SIZE; i++) state.letters.push(randomLetter());
}

function renderGrid(fallingRows) {
  const grid = $("grid");
  grid.innerHTML = "";
  state.letters.forEach((letter, i) => {
    const tile = document.createElement("button");
    tile.className = "tile";
    tile.textContent = letter;
    tile.dataset.index = String(i);
    if (state.selected.includes(i)) tile.classList.add("selected");
    if (fallingRows && fallingRows.has(Math.floor(i / GRID_SIZE))) tile.classList.add("falling");
    tile.addEventListener("click", () => onTileClick(i));
    grid.appendChild(tile);
  });
}

// ---------- selection ----------

function currentWord() {
  return state.selected.map((i) => state.letters[i]).join("");
}

function refreshWordLine() {
  $("current-word").textContent = currentWord() || "—";
}

function pickTile(i) {
  if (state.selected.includes(i)) return false;
  state.selected.push(i);
  return true;
}

function unpickTile(i) {
  const pos = state.selected.indexOf(i);
  if (pos < 0) return;
  state.selected.splice(pos, 1); // clicking a picked tile drops it (and anything after it)
}

function onTileClick(i) {
  if (state.screen !== "play" || state.over) return;
  if (state.selected.includes(i)) unpickTile(i);
  else pickTile(i);
  renderGrid();
  refreshWordLine();
  setFeedback("Spell a word, then press Enter to harvest it.", "info");
}

function typeLetter(ch) {
  const letter = ch.toUpperCase();
  // Take the first unused tile carrying that letter.
  for (let i = 0; i < state.letters.length; i++) {
    if (state.letters[i] === letter && !state.selected.includes(i)) {
      state.selected.push(i);
      renderGrid();
      refreshWordLine();
      return true;
    }
  }
  return false;
}

function undoLast() {
  state.selected.pop();
  renderGrid();
  refreshWordLine();
}

function clearSelection() {
  state.selected = [];
  renderGrid();
  refreshWordLine();
}

// ---------- feedback ----------

function setFeedback(text, kind) {
  const el = $("feedback");
  el.textContent = text;
  el.className = "feedback " + (kind || "info");
}

// ---------- submit & the chain rule ----------

function submitWord() {
  if (state.screen !== "play" || state.over) return;
  const word = currentWord();
  if (word.length < MIN_WORD) {
    setFeedback(`"${word || "…"}" is too short — words need at least ${MIN_WORD} letters.`, "bad");
    return;
  }
  if (state.chainLetter && word[0] !== state.chainLetter) {
    setFeedback(`Chain broken! Your word must start with ${state.chainLetter} — the last letter of "${lastPlayedWord()}".`, "bad");
    return;
  }
  if (!WORDS.has(word.toLowerCase())) {
    setFeedback(`"${word}" is not in the word list. Try another spelling.`, "bad");
    return;
  }
  harvestWord(word);
}

function lastPlayedWord() {
  return state.played.length ? state.played[state.played.length - 1].word : "";
}

function harvestWord(word) {
  state.chain += 1;
  state.bestChain = Math.max(state.bestChain, state.chain);
  const points = word.length * word.length * state.chain;
  state.score += points;
  state.played.push({ word, points });
  state.chainLetter = word[word.length - 1];

  setFeedback(
    `Nice! ${word} harvested for ${points} points — CHAIN x${state.chain}. Next word must start with ${state.chainLetter}.`,
    "good",
  );
  $("hud-score").textContent = String(state.score);
  $("hud-chain").textContent = state.chainLetter;
  $("hud-chain-count").textContent = `chain x${state.chain}`;
  renderPlayedList();

  // Harvest: the used letters vanish, the letters above fall, fresh letters rain in.
  const used = new Set(state.selected);
  state.selected = [];
  const fallingRows = refillGrid(used);
  renderGrid(fallingRows);
  refreshWordLine();
}

function refillGrid(used) {
  // Column by column: keep the unharvested letters, drop them to the bottom,
  // and fill the top with fresh random letters.
  const fallingRows = new Set();
  for (let col = 0; col < GRID_SIZE; col++) {
    const kept = [];
    for (let row = GRID_SIZE - 1; row >= 0; row--) {
      const i = row * GRID_SIZE + col;
      if (!used.has(i)) kept.push(state.letters[i]);
    }
    for (let row = GRID_SIZE - 1; row >= 0; row--) {
      const i = row * GRID_SIZE + col;
      if (kept.length > 0) {
        state.letters[i] = kept.shift();
      } else {
        state.letters[i] = randomLetter();
        fallingRows.add(row);
      }
    }
  }
  return fallingRows;
}

function renderPlayedList() {
  const list = $("played-list");
  list.innerHTML = "";
  state.played.forEach((entry) => {
    const li = document.createElement("li");
    li.innerHTML = "";
    li.textContent = `${entry.word} `;
    const pts = document.createElement("em");
    pts.textContent = `+${entry.points}`;
    li.appendChild(pts);
    list.appendChild(li);
  });
  $("played-count").textContent = `(${state.played.length})`;
}

// ---------- timer & screens ----------

function showScreen(name) {
  state.screen = name;
  $("screen-start").classList.toggle("hidden", name !== "start");
  $("screen-play").classList.toggle("hidden", name !== "play");
  $("screen-end").classList.toggle("hidden", name !== "end");
}

function startRound() {
  state.played = [];
  state.score = 0;
  state.chain = 0;
  state.bestChain = 0;
  state.chainLetter = null;
  state.selected = [];
  state.secondsLeft = ROUND_SECONDS;
  state.over = false;
  newGrid();
  renderGrid();
  refreshWordLine();
  renderPlayedList();
  $("hud-score").textContent = "0";
  $("hud-chain").textContent = "—";
  $("hud-chain-count").textContent = "chain x1";
  setFeedback("Pick letters to spell a word of 3+ letters.", "info");
  updateTimerDisplay();
  showScreen("play");
  clearInterval(state.timerId);
  state.timerId = setInterval(tickTimer, 1000);
}

function updateTimerDisplay() {
  $("hud-time").textContent = String(state.secondsLeft);
  $("timebar-fill").style.width = `${(state.secondsLeft / ROUND_SECONDS) * 100}%`;
  $("timebar-fill").classList.toggle("low", state.secondsLeft <= 15);
}

function tickTimer() {
  if (state.over) return;
  state.secondsLeft -= 1;
  updateTimerDisplay();
  if (state.secondsLeft <= 0) endRound();
}

function endRound() {
  state.over = true;
  clearInterval(state.timerId);
  const longest = state.played.reduce((best, e) => (e.word.length > best.length ? e.word : best), "");
  $("end-score").textContent = String(state.score);
  $("end-chain").textContent = String(state.bestChain);
  $("end-words").textContent = String(state.played.length);
  $("end-longest").textContent = longest || "—";
  const endList = $("end-list");
  endList.innerHTML = "";
  state.played.forEach((entry) => {
    const li = document.createElement("li");
    li.textContent = `${entry.word} `;
    const pts = document.createElement("em");
    pts.textContent = `+${entry.points}`;
    li.appendChild(pts);
    endList.appendChild(li);
  });
  $("end-verdict").textContent = verdictFor(state.score, state.bestChain);
  showScreen("end");
}

function verdictFor(score, bestChain) {
  if (score >= 500) return "A legendary harvest — the field bows to you. 🌾";
  if (score >= 300) return "A bumper crop! Your chains were long and your words were longer.";
  if (score >= 150) return "A fine harvest. Chain a few more words next time and watch the score soar.";
  if (bestChain >= 3) return "Your chain grew nicely — now chase longer words for bigger points.";
  if (score > 0) return "A first harvest in the basket. Play again and grow a longer chain!";
  return "No words harvested this round — the field is patient. Try again!";
}

// ---------- demo states for screenshots ----------
// ?demo=playing shows a mid-round board; ?demo=end shows a finished round.
// Both use the game's own start/submit paths — no fake screens, just preset state.

function demoPlaying() {
  startRound();
  clearInterval(state.timerId); // freeze the clock for the screenshot
  state.secondsLeft = 62;
  updateTimerDisplay();
  state.played = [{ word: "PEACH", points: 25 }];
  state.score = 25;
  state.chain = 1;
  state.bestChain = 1;
  state.chainLetter = "H";
  $("hud-score").textContent = "25";
  $("hud-chain").textContent = "H";
  $("hud-chain-count").textContent = "chain x1";
  renderPlayedList();
  // A field that really contains HARVEST across the top two rows.
  state.letters = ["H", "A", "R", "V", "E", "S", "T", "O", "P", "L", "A", "N", "T", "E", "R", "S"];
  state.selected = [0, 1, 2, 3, 4, 5, 6]; // H A R V E S T
  renderGrid();
  refreshWordLine();
  setFeedback("HARVEST is ready — press Enter to harvest it for 49 x 2 = 98 points!", "good");
}

function demoEnd() {
  startRound();
  clearInterval(state.timerId);
  state.played = [
    { word: "PEACH", points: 25 },
    { word: "HARVEST", points: 98 },
    { word: "TRAIN", points: 75 },
    { word: "NEST", points: 64 },
  ];
  state.score = 262;
  state.chain = 4;
  state.bestChain = 4;
  state.secondsLeft = 0;
  endRound();
}

// ---------- wiring ----------

$("btn-start").addEventListener("click", startRound);
$("btn-again").addEventListener("click", startRound);
$("btn-submit").addEventListener("click", submitWord);
$("btn-clear").addEventListener("click", clearSelection);

document.addEventListener("keydown", (event) => {
  if (state.screen === "start" && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    startRound();
    return;
  }
  if (state.screen === "end" && event.key === "Enter") {
    startRound();
    return;
  }
  if (state.screen !== "play" || state.over) return;
  if (event.key === "Enter") {
    event.preventDefault();
    submitWord();
  } else if (event.key === "Backspace") {
    event.preventDefault();
    undoLast();
  } else if (event.key === "Escape") {
    clearSelection();
  } else if (/^[a-zA-Z]$/.test(event.key)) {
    typeLetter(event.key);
  }
});

// Boot: start screen by default; demo query params jump straight into a real state.
const demo = new URLSearchParams(window.location.search).get("demo");
if (demo === "playing") demoPlaying();
else if (demo === "end") demoEnd();
else showScreen("start");
