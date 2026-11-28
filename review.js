const announcedGames = new WeakSet();
function updateGameResult(game, playerColor) {
  const open = document.getElementById("review-open");
  const finished = game.game_over();
  open.hidden = !finished;
  open.disabled = !finished;
  if (!finished || announcedGames.has(game)) return;
  announcedGames.add(game);
  const dialog = document.getElementById("game-result");
  const mate = game.in_checkmate();
  const title = mate ? (game.turn() === playerColor ? "You lost" : "You won!") : "Draw";
  const reason = mate ? (game.turn() === "w" ? "Black" : "White") + " wins by checkmate." :
    game.in_stalemate() ? "Stalemate." : game.insufficient_material() ? "Insufficient material." :
    game.in_threefold_repetition() ? "Threefold repetition." : "Fifty-move rule.";
  document.getElementById("finish-title").textContent = title;
  document.getElementById("finish-reason").textContent = reason;
  document.getElementById("finish-review").onclick = () => { dialog.close(); open.click(); };
  document.getElementById("finish-close").onclick = () => dialog.close();
  dialog.showModal();
}
/* global Chess */
function openChessReview(history) {
  if (!history.length) return;
  const get = id => document.getElementById("review-" + id);
  const dialog = document.getElementById("review");
  const replay = new Chess();
  const positions = [replay.fen()];
  const moves = history.map(san => {
    const move = replay.move(san);
    positions.push(replay.fen());
    return move;
  });
  if (!replay.game_over()) return;
  const selector = get("select");
  selector.replaceChildren(new Option("Starting position", "0"));
  moves.forEach((move,i) => selector.add(new Option(Math.floor(i / 2 + 1) + (i % 2 ? "… " : ". ") + move.san, String(i + 1))));
  selector.onchange = () => { index = Number(selector.value); show(); };
  let index = 1;
  let worker;
  let timer;
  const notes = new Map();
  function stop() {
    clearTimeout(timer);
    if (worker) worker.terminate();
    worker = null;
  }
  function analyze() {
    const before = new Chess(positions[index - 1]);
    const played = moves[index - 1].san;
    let score;
    let bestScore;
    let preferred;
    const playedMove = moves[index - 1];
    const coordinate = playedMove.from + playedMove.to + (playedMove.promotion || "");
    function finish(message) {
      notes.set(index, message);
      get("result").textContent = message;
      stop();
    }
    const unavailable = () => finish("Played " + played + ". Engine analysis unavailable for this move.");
    try {
      const active = new Worker(new URL("stockfish.js", document.baseURI));
      worker = active;
      timer = setTimeout(unavailable, 20000);
      active.onerror = () => { if (worker === active) unavailable(); };
      active.onmessage = event => {
        if (worker !== active) return;
        for (const line of String(event.data).trim().split(/\r?\n/)) {
          if (line === "uciok") active.postMessage("isready");
          if (line === "readyok") {
            active.postMessage("position fen " + before.fen());
            active.postMessage("go depth 10");
          }
          const evaluation = /\bscore (cp|mate) (-?\d+)\b/.exec(line);
          if (evaluation && !/upperbound|lowerbound/.test(line)) {
            const value = Number(evaluation[2]);
            score = evaluation[1] === "cp" ? value : Math.sign(value) * (100000 - Math.abs(value));
          }
          const best = /^bestmove ([a-h][1-8])([a-h][1-8])([qrbn]?)/.exec(line);
          if (!best) continue;
          if (preferred) {
            const loss = bestScore - score;
            const label = !Number.isFinite(loss) ? "Alternative move" : loss >= 250 ? "Blunder" : loss >= 120 ? "Mistake" : loss >= 55 ? "Inaccuracy" : "Good move";
            finish(label + " · You’re reviewing " + played + ". Stockfish preferred " + preferred + ".");
            return;
          }
          const move = before.move({from:best[1],to:best[2],promotion:best[3] || undefined});
          if (!move) return unavailable();
          if (move.san === played) {
            finish("Best move · " + played + " was Stockfish’s first choice.");
          } else {
            preferred = move.san;
            bestScore = score;
            score = undefined;
            active.postMessage("position fen " + positions[index - 1]);
            active.postMessage("go depth 10 searchmoves " + coordinate);
          }
          return;
        }
      };
      active.postMessage("uci");
    } catch { unavailable(); }
  }
  function show() {
    stop();
    const position = new Chess(positions[index]);
    const last = moves[index - 1];
    const board = get("board");
    board.replaceChildren();
    for (const square of position.SQUARES) {
      const cell = document.createElement("span");
      cell.classList.toggle("dark", position.square_color(square) === "dark");
      cell.classList.toggle("last", square === last?.from || square === last?.to);
      const piece = position.get(square);
      if (piece) {
        const img = document.createElement("img");
        img.alt = square + " " + (piece.color === "w" ? "white " : "black ") + ({p:"pawn",k:"king",q:"queen",r:"rook",b:"bishop",n:"knight"})[piece.type];
        img.src = "img/chesspeices/wikipedia/" + piece.color + piece.type.toUpperCase() + ".png";
        cell.append(img);
      }
      board.append(cell);
    }
    get("count").textContent = index ? Math.ceil(index / 2) + (index % 2 ? ". " : "… ") + last.san : "Start";
    selector.value = String(index);
    get("prev").disabled = index === 0;
    get("next").disabled = index === moves.length;
    get("result").textContent = index ? notes.get(index) || "Analyzing " + last.san + "…" : "Starting position";
    if (index && !notes.has(index)) analyze();
  }
  get("prev").onclick = () => { index--; show(); };
  get("next").onclick = () => { index++; show(); };
  get("close").onclick = () => dialog.close();
  dialog.onclose = stop;
  dialog.showModal();
  show();
}
