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
          const best = /^bestmove ([a-h][1-8])([a-h][1-8])([qrbn]?)/.exec(line);
          if (!best) continue;
          const move = before.move({from:best[1],to:best[2],promotion:best[3] || undefined});
          if (!move) return unavailable();
          finish(move.san === played ? played + " was Stockfish’s first choice at depth 10." : "Played " + played + ". Stockfish preferred " + move.san + " at depth 10.");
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
