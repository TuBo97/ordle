const ROWS = 15;
const COLS = 5;
const BOARDS = 5;

let ANSWERS = [];          // solo soluzioni possibili (~2315)
let ALLOWED = [];          // guess validi extra (~10657)
let ANSWER_SET = new Set();
let ALLOWED_SET = new Set();

async function loadWordLists() {
  const [answersText, allowedText] = await Promise.all([
    fetch("data/answers.txt").then(r => r.text()),
    fetch("data/allowed.txt").then(r => r.text()),
  ]);

  const splitWords = (t) =>
    t.split(/\s+/).map(w => w.trim().toUpperCase()).filter(w => w.length === 5);

  ANSWERS = splitWords(answersText);
  ALLOWED = splitWords(allowedText);

  ANSWER_SET = new Set(ANSWERS);
  ALLOWED_SET = new Set(ALLOWED);

  console.log("Answers:", ANSWERS.length, "Allowed:", ALLOWED.length);
}



// DOM
const boardsEl = document.getElementById("boards");
const formEl = document.getElementById("guessForm");
const messageEl = document.getElementById("message");
const newGameBtn = document.getElementById("newGameBtn");
const keyboardEl = document.getElementById("keyboard");

// Stato
let currentRow = 0;
let draftGuess = "";
let gameOver = false;

// Ogni board: { secret, solved }
let boards = [];

// Stato tastiera: lettera -> "ok" | "present" | "no"
const keyState = {};

function setMessage(text) {
  messageEl.textContent = text || "";
}

function normalizeGuess(raw) {
  return (raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, "")
    .slice(0, COLS);
}

function isValidWord(word) {
  return ANSWER_SET.has(word) || ALLOWED_SET.has(word);
}


function pickRandomWordsDistinct(n) {
  const pool = [...ANSWERS];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, n);
}


/* ====== BOARD UI ====== */

function buildBoardsUI() {
  boardsEl.innerHTML = "";

  for (let b = 0; b < BOARDS; b++) {
    // contenitore board
    const wrap = document.createElement("div");
    wrap.className = "board";
    wrap.setAttribute("data-board-id", String(b));

    // controlli (frecce)
    const controls = document.createElement("div");
    controls.className = "board-controls";

    const leftBtn = document.createElement("button");
    leftBtn.type = "button";
    leftBtn.className = "board-move";
    leftBtn.textContent = "←";
    leftBtn.addEventListener("click", () => moveBoardById(b, -1));

    const rightBtn = document.createElement("button");
    rightBtn.type = "button";
    rightBtn.className = "board-move";
    rightBtn.textContent = "→";
    rightBtn.addEventListener("click", () => moveBoardById(b, +1));

    controls.appendChild(leftBtn);
    controls.appendChild(rightBtn);
    wrap.appendChild(controls);

    // titolo (A–E)
    const title = document.createElement("p");
    title.className = "board-title";
    const letter = String.fromCharCode(65 + b); // 65='A'
    title.textContent = `_ordle ${letter}`;
    wrap.appendChild(title);

    // griglia interna
    const grid = document.createElement("section");
    grid.className = "grid";
    grid.setAttribute("data-board-id", String(b));

    for (let r = 0; r < ROWS; r++) {
      const row = document.createElement("div");
      row.className = "row";
      row.setAttribute("data-row", String(r));

      for (let c = 0; c < COLS; c++) {
        const tile = document.createElement("div");
        tile.className = "tile";
        row.appendChild(tile);
      }

      grid.appendChild(row);
    }

    wrap.appendChild(grid);
    boardsEl.appendChild(wrap);
  }

  // aggiorna stato bottoni (disabilita frecce agli estremi)
  updateMoveButtons();
}


function getRowTiles(boardId, rowIndex) {
  const grid = boardsEl.querySelector(`.grid[data-board-id="${boardId}"]`);
  const row = grid.querySelector(`.row[data-row="${rowIndex}"]`);
  return row.querySelectorAll(".tile");
}


function renderRow(boardIndex, rowIndex, guess, evaluation) {
  const tiles = getRowTiles(boardIndex, rowIndex);

  for (let i = 0; i < COLS; i++) {
    tiles[i].textContent = guess[i] || "";
    tiles[i].classList.remove("ok", "present", "no");
    tiles[i].classList.add(evaluation[i]);
  }
}

function renderDraftRowAll(rowIndex, guess) {
  for (let b = 0; b < BOARDS; b++) {
    if (boards[b].solved) continue;
    const tiles = getRowTiles(b, rowIndex);
    for (let i = 0; i < COLS; i++) {
      tiles[i].textContent = guess[i] || "";
      tiles[i].classList.remove("ok", "present", "no");
    }
  }
}

/* ====== WORDLE LOGIC (per singola board) ====== */

function evaluateGuess(guess, answer) {
  const result = Array(COLS).fill("no");

  const answerArr = answer.split("");
  const guessArr = guess.split("");

  // verdi
  for (let i = 0; i < COLS; i++) {
    if (guessArr[i] === answerArr[i]) {
      result[i] = "ok";
      answerArr[i] = null;
      guessArr[i] = null;
    }
  }

  // gialli
  for (let i = 0; i < COLS; i++) {
    if (guessArr[i] == null) continue;
    const idx = answerArr.indexOf(guessArr[i]);
    if (idx !== -1) {
      result[i] = "present";
      answerArr[idx] = null;
    }
  }

  return result;
}

/* ====== KEYBOARD ====== */

function mergeKeyState(letter, newState) {
  const order = { no: 1, present: 2, ok: 3 };
  const current = keyState[letter];
  if (!current || order[newState] > order[current]) {
    keyState[letter] = newState;
  }
}

function refreshKeyboardColors() {
  // non facciamo nulla: tastiera sempre neutra
}


function updateKeyboardFromGuess() {
  // Tastiera neutra: nessun colore aggiornato
}


function buildKeyboard() {
  keyboardEl.innerHTML = "";

  const rows = [
    ["Q","W","E","R","T","Y","U","I","O","P"],
    ["A","S","D","F","G","H","J","K","L"],
    ["ENTER","Z","X","C","V","B","N","M","BACK"]
  ];

  for (const r of rows) {
    const rowEl = document.createElement("div");
    rowEl.className = "krow";

    for (const key of r) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "key" + (key === "ENTER" || key === "BACK" ? " wide" : "");
      btn.dataset.key = key;
      btn.textContent = key === "BACK" ? "⌫" : key;

      btn.addEventListener("click", () => handleKeyPress(key));
      rowEl.appendChild(btn);
    }

    keyboardEl.appendChild(rowEl);
  }

}

function handleKeyPress(key) {
  if (gameOver) return;

  if (key === "ENTER") {
  submitGuess();
  return;
}


  if (key === "BACK") {
    draftGuess = draftGuess.slice(0, -1);
    renderDraftRowAll(currentRow, draftGuess);
    return;
  }

  // lettera
  if (/^[A-Z]$/.test(key) && draftGuess.length < COLS) {
    draftGuess += key;
    renderDraftRowAll(currentRow, draftGuess);
  }
}


/* ====== GAME FLOW ====== */

function moveBoardById(boardId, dir) {
  const el = boardsEl.querySelector(`.board[data-board-id="${boardId}"]`);
  if (!el) return;

  if (dir === -1) {
    const prev = el.previousElementSibling;
    if (!prev) return;
    boardsEl.insertBefore(el, prev); // sposta a sinistra
  } else if (dir === 1) {
    const next = el.nextElementSibling;
    if (!next) return;
    boardsEl.insertBefore(next, el); // swap con quello a destra
  }

  updateMoveButtons();
}

function updateMoveButtons() {
  const all = Array.from(boardsEl.querySelectorAll(".board"));
  all.forEach((boardEl, idx) => {
    const btns = boardEl.querySelectorAll(".board-move");
    const left = btns[0];
    const right = btns[1];

    left.disabled = (idx === 0);
    right.disabled = (idx === all.length - 1);
  });
}


function endGame(win) {
  gameOver = true;
  newGameBtn.hidden = false;

  if (win) {
    setMessage("🎉 Le hai indovinate tutte!");
  } else {
    const secrets = boards.map((b, i) => `${i + 1}:${b.secret}`).join("  ");
    setMessage(`😵 Tentativi finiti. Soluzioni: ${secrets}`);
  }
}


function computeAlphabetRanks(secretsByBoardId) {
  // secretsByBoardId: array length 5, indice = boardId (0..4)
  // ritorna array ranksByBoardId: rank 1..5
  const items = secretsByBoardId.map((word, boardId) => ({ word, boardId }));
  items.sort((a, b) => a.word.localeCompare(b.word)); // ordine alfabetico

  const ranks = Array(secretsByBoardId.length).fill(0);
  items.forEach((it, idx) => {
    ranks[it.boardId] = idx + 1; // 1..5
  });
  return ranks;
}

function rotateHint(state) {
  // circolarità: verde->grigio, grigio->giallo, giallo->verde
  if (state === "ok") return "no";
  if (state === "no") return "present";
  if (state === "present") return "ok";
  return state;
}

function applyCorruption(evaluation, corruptIndex) {
  // corruptIndex: 0..4
  const out = evaluation.slice();
  out[corruptIndex] = rotateHint(out[corruptIndex]);
  return out;
}


function resetGame() {
  currentRow = 0;
  gameOver = false;

  // reset tastiera
  for (const k in keyState) delete keyState[k];

  // scegli 5 parole diverse (SOLO dalla lista soluzioni)
  const picked = pickRandomWordsDistinct(BOARDS);

  // crea boards base: A–E = 0..4
  boards = picked.map((w) => ({
    secret: w,
    solved: false,
    corruptIndex: 0, // lo impostiamo subito sotto
  }));

  // calcola ranking alfabetico sulle 5 parole (basato su A–E, non su posizione a schermo)
  const secretsById = boards.map((b) => b.secret); // indice = boardId
  const ranksById = computeAlphabetRanks(secretsById); // valori 1..5

  // assegna colonna corrotta: rank 1 -> index 0, rank 5 -> index 4
  for (let i = 0; i < BOARDS; i++) {
    boards[i].corruptIndex = ranksById[i] - 1;
  }

  // debug: mostra segreti e colonna corrotta (1..5) per A–E
  console.log(
    "Segreti (A–E):",
    boards
      .map(
        (b, i) =>
          `${String.fromCharCode(65 + i)}=${b.secret} (col ${b.corruptIndex + 1})`
      )
      .join(" | ")
  );

  // UI
  buildBoardsUI();
  buildKeyboard();

  // reset input
draftGuess = "";
newGameBtn.hidden = true;


  // mostra riga “draft” vuota
  renderDraftRowAll(currentRow, "");
}


function submitGuess() {
  if (gameOver) return;

  const guess = normalizeGuess(draftGuess);

  if (guess.length !== COLS) {
    setMessage(`La parola deve essere di ${COLS} lettere.`);
    return;
  }
  if (!isValidWord(guess)) {
    setMessage("Parola non valida (non è nella lista).");
    return;
  }

  let solvedThisTurn = 0;

  for (let b = 0; b < BOARDS; b++) {
    if (boards[b].solved) continue;

    let evaluation = evaluateGuess(guess, boards[b].secret);

    if (guess === boards[b].secret) {
      evaluation = Array(COLS).fill("ok");
    } else {
      evaluation = applyCorruption(evaluation, boards[b].corruptIndex);
    }

    renderRow(b, currentRow, guess, evaluation);
    updateKeyboardFromGuess(guess, evaluation);

    if (guess === boards[b].secret) {
      boards[b].solved = true;
      solvedThisTurn++;
    }
  }

  if (boards.every(b => b.solved)) {
    endGame(true);
    return;
  }

  currentRow++;
  draftGuess = "";

  if (currentRow >= ROWS) {
    endGame(false);
  } else {
    setMessage(`Tentativo ${currentRow + 1} di ${ROWS}. ${solvedThisTurn ? `✅ Risolte ora: ${solvedThisTurn}` : ""}`);
    renderDraftRowAll(currentRow, "");
  }
}




// tastiera fisica
document.addEventListener("keydown", (e) => {
  if (gameOver) return;

  if (e.key === "Enter") {
    e.preventDefault();
    handleKeyPress("ENTER");
    return;
  }
  if (e.key === "Backspace") {
    e.preventDefault();
    handleKeyPress("BACK");
    return;
  }
  if (/^[a-zA-Z]$/.test(e.key)) {
    e.preventDefault();
    handleKeyPress(e.key.toUpperCase());
  }
});

newGameBtn.addEventListener("click", resetGame);


(async () => {
  await loadWordLists();
  resetGame();
})();
