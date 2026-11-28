const el = (id)=>document.getElementById(id);
const status = el("status");
const room = location.hash.slice(1);
const color = room ? "b" : "w";
let selected = "";
let connected = false;
let channel;
let game;
function render() {
    el("board").replaceChildren();
    const squares = [
        ...game.SQUARES
    ];
    if (color === "b") squares.reverse();
    for (const square of squares){
        const piece = game.get(square);
        const button = document.createElement("button");
        button.classList.toggle("dark", game.square_color(square) === "dark");
        button.classList.toggle("selected", square === selected);
        if (piece) {
            const image = document.createElement("img");
            image.src = "img/chesspeices/wikipedia/" + piece.color + piece.type.toUpperCase() + ".png";
            image.alt = "";
            image.draggable = false;
            button.append(image);
        }
        button.setAttribute("aria-label", square + (piece ? " " + (piece.color === "w" ? "white " : "black ") + ({
            p: "pawn",
            n: "knight",
            b: "bishop",
            r: "rook",
            q: "queen",
            k: "king"
        })[piece.type] : " empty"));
        if (square[0] === (color === "w" ? "a" : "h")) button.dataset.rank = square[1];
        if (square[1] === (color === "w" ? "1" : "8")) button.dataset.file = square[0];
        button.onclick = ()=>choose(square);
        el("board").append(button);
    }
    el("review-open").disabled = !game.history().length || connected && !game.game_over();
    el("moves").textContent = game.pgn();
    if (connected) status.textContent = game.in_checkmate() ? "Checkmate. " + (game.turn() === "w" ? "Black" : "White") + " wins." : game.in_draw() ? "Draw." : (game.turn() === color ? "Your move" : "Friend’s move") + (game.in_check() ? " · Check" : "") + " · You play " + (color === "w" ? "White" : "Black");
}
function choose(square) {
    if (!connected || game.turn() !== color || game.game_over()) return;
    if (game.get(square)?.color === color) selected = selected === square ? "" : square;
    else if (selected) {
        const move = {
            from: selected,
            to: square,
            promotion: el("promotion").value
        };
        const ply = game.history().length;
        if (!game.move(move)) return;
        selected = "";
        channel.send({
            ply,
            move
        });
    }
    render();
}
function attach(conn) {
    if (channel) {
        conn.on("open", ()=>conn.close());
        return;
    }
    channel = conn;
    conn.on("open", ()=>{
        connected = true;
        el("invite").hidden = true;
        render();
    });
    conn.on("data", (packet)=>{
        if (!connected || game.game_over() || game.turn() === color || packet?.ply !== game.history().length) return;
        const m = packet.move;
        if (!m || !/^[a-h][1-8]$/.test(m.from) || !/^[a-h][1-8]$/.test(m.to) || ![
            "q",
            "r",
            "b",
            "n"
        ].includes(m.promotion)) return;
        if (game.move({
            from: m.from,
            to: m.to,
            promotion: m.promotion
        })) render();
    });
    const closed = ()=>{
        connected = false;
        render();
        status.textContent = "Connection ended. Create a new room to play again.";
    };
    conn.on("close", closed);
    conn.on("error", closed);
}
try {
    el("review-open").onclick = ()=>openChessReview(game.history());
    game = new Chess();
    render();
    const codeInput = el("code");
    el("lobby").onsubmit = (event)=>{
        event.preventDefault();
        const code = codeInput.value.trim().toUpperCase();
        if (!/^\d{4}$/.test(code)) {
            status.textContent = "Enter the four digits from your friend.";
            return;
        }
        location.assign("friends.html#maxchess-" + code);
    };
    codeInput.addEventListener("input", ()=>{
        codeInput.value = codeInput.value.replace(/\D/g, "").slice(0, 4);
        if (codeInput.value.length === 4) el("lobby").requestSubmit();
    });
    window.addEventListener("hashchange", ()=>location.reload());
    function startRoom(attempt = 0) {
        el("lobby").hidden = true;
        status.textContent = "Connecting…";
        const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, "0");
        const peer = room ? new Peer() : new Peer("maxchess-" + code);
        peer.on("error", (err)=>{
            if (!room && err.type === "unavailable-id" && attempt < 12) {
                peer.destroy();
                startRoom(attempt + 1);
                return;
            }
            if (!connected) status.textContent = err.type === "peer-unavailable" ? "Room unavailable. Ask your friend for a fresh code." : "Connection failed. Create a new room or try another network.";
        });
        peer.on("connection", (conn)=>{
            if (room) conn.on("open", ()=>conn.close());
            else attach(conn);
        });
        peer.on("open", (id)=>{
            if (room) {
                status.textContent = "Joining your friend…";
                attach(peer.connect(room, {
                    reliable: true
                }));
                return;
            }
            status.textContent = "Share this code and keep the room open. You play White.";
            const link = el("link");
            link.value = id.slice("maxchess-".length);
            el("invite").hidden = false;
            el("copy").onclick = async ()=>{
                try {
                    await navigator.clipboard.writeText(link.value);
                    el("copy").textContent = "Copied";
                } catch  {
                    link.focus();
                    link.select();
                }
            };
        });
    }
    el("create").onclick = ()=>startRoom();
    if (room) startRoom();
} catch  {
    status.textContent = "Unable to open this room. Check your connection or create a new room.";
}
