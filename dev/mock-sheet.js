const http = require("http");
const fs = require("fs");

const PORT = 8766;
const FILE = "/tmp/americano-sheet-state.json";
const MATCH_IDS = [
  "b1-m1", "b1-m2", "b1-m3",
  "b2-m1", "b2-m2", "b2-m3",
  "b3-m1", "b3-m2", "b3-m3",
  "b4-m1", "b4-m2", "b4-m3",
];

const DEFAULT_PAIRS = [
  ["Vale / Javi", "Cata / Nata"],
  ["Dani N / Fichi", "Fi / Pasqui"],
  ["Brenda / Maca", "Eli / Chofa"],
  ["Vale / Fichi", "Brenda / Pasqui"],
  ["Dani N / Maca", "Cata / Chofa"],
  ["Fi / Javi", "Eli / Nata"],
  ["Vale / Nata", "Dani N / Pasqui"],
  ["Cata / Maca", "Fi / Fichi"],
  ["Brenda / Chofa", "Eli / Javi"],
  ["Vale / Maca", "Brenda / Javi"],
  ["Dani N / Chofa", "Fi / Nata"],
  ["Cata / Fichi", "Eli / Pasqui"],
];

function defaultState() {
  return {
    pin: "navidad",
    matches: MATCH_IDS.map((id, index) => {
      return {
        id,
        block: Math.floor(index / 3) + 1,
        court: (index % 3) + 1,
        teamA: DEFAULT_PAIRS[index][0],
        teamB: DEFAULT_PAIRS[index][1],
        winner: null,
        votingOpen: true,
      };
    }),
    votes: [],
  };
}

function load() {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8"));
  } catch (err) {
    const state = defaultState();
    save(state);
    return state;
  }
}

function save(state) {
  fs.writeFileSync(FILE, JSON.stringify(state, null, 2));
}

function nameKey(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
}

function handle(body) {
  const state = load();
  const action = body && body.action ? body.action : "state";
  if (action === "state") return { ok: true, state: publicState(state) };

  if (action === "vote") {
    const name = String(body.name || "").trim();
    if (name.length < 2) return { ok: false, error: "nombre" };
    const key = nameKey(name);
    let vote = state.votes.find((item) => item.nameKey === key);
    if (!vote) {
      vote = { name, nameKey: key, predictions: {}, updatedAt: "" };
      state.votes.push(vote);
    }
    vote.name = name;
    vote.predictions = { ...vote.predictions, ...(body.predictions || {}) };
    vote.updatedAt = new Date().toISOString();
    save(state);
    return { ok: true, state: publicState(state) };
  }

  if (action === "admin") {
    if (String(body.pin || "") !== state.pin) return { ok: false, error: "clave" };
    if (body.reset) {
      const fresh = defaultState();
      save(fresh);
      return { ok: true, state: publicState(fresh) };
    }
    const match = state.matches.find((item) => item.id === body.matchId);
    if (!match) return { ok: false, error: "partido" };
    if (body.teamA) match.teamA = String(body.teamA).trim();
    if (body.teamB) match.teamB = String(body.teamB).trim();
    if (body.winner === "A" || body.winner === "B" || body.winner === "") {
      match.winner = body.winner || null;
      if (match.winner) match.votingOpen = false;
    }
    if (body.votingOpen === true || body.votingOpen === false) match.votingOpen = body.votingOpen;
    save(state);
    return { ok: true, state: publicState(state) };
  }

  return { ok: false, error: "accion" };
}

function publicState(state) {
  return { matches: state.matches, votes: state.votes };
}

function send(res, payload) {
  res.writeHead(200, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  });
  res.end(JSON.stringify(payload));
}

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    send(res, { ok: true });
    return;
  }

  const url = new URL(req.url, "http://127.0.0.1");
  if (req.method === "GET") {
    const payload = url.searchParams.get("payload");
    send(res, handle(payload ? JSON.parse(payload) : { action: "state" }));
    return;
  }

  let raw = "";
  req.on("data", (chunk) => {
    raw += chunk;
  });
  req.on("end", () => {
    send(res, handle(raw ? JSON.parse(raw) : { action: "state" }));
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log("mock sheet on http://127.0.0.1:" + PORT);
});
