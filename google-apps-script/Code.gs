/**
 * Pega este archivo en el Apps Script de un Google Sheet.
 * Luego: Implementar > Nueva implementación > Aplicación web
 * Ejecutar como: Yo
 * Quién tiene acceso: Cualquier persona
 */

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

function doGet(e) {
  try {
    inicializarSiHaceFalta();
    if (e && e.parameter && e.parameter.payload) {
      return responder(manejarPedido(JSON.parse(e.parameter.payload)));
    }
    return responder({ ok: true, state: leerEstado() });
  } catch (err) {
    return responder({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  try {
    inicializarSiHaceFalta();
    const body = e && e.postData && e.postData.contents ? JSON.parse(e.postData.contents) : {};
    return responder(manejarPedido(body));
  } catch (err) {
    return responder({ ok: false, error: String(err) });
  }
}

function manejarPedido(body) {
  const action = body && body.action ? body.action : "state";
  if (action === "state") {
    return { ok: true, state: leerEstado() };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (action === "vote") {
      guardarVoto(body);
    } else if (action === "admin") {
      if (String(body.pin || "") !== leerClave()) {
        return { ok: false, error: "clave" };
      }
      aplicarAdmin(body);
    } else {
      return { ok: false, error: "accion" };
    }
    actualizarRanking();
    return { ok: true, state: leerEstado() };
  } finally {
    lock.releaseLock();
  }
}

function inicializarSiHaceFalta() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss.getSheetByName("Partidos")) inicializar();
}

function inicializar() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = hoja(ss, "Config");
  const partidos = hoja(ss, "Partidos");
  const votos = hoja(ss, "Votos");
  const ranking = hoja(ss, "Ranking");

  config.clear();
  config.getRange(1, 1, 2, 2).setValues([
    ["clave", "navidad"],
    ["evento", "Americano de Navidad"],
  ]);

  partidos.clear();
  const partidosRows = [["id", "bloque", "cancha", "pareja_a", "pareja_b", "ganadora", "votacion"]];
  MATCH_IDS.forEach(function (id, index) {
    const bloque = Math.floor(index / 3) + 1;
    const cancha = (index % 3) + 1;
    partidosRows.push([id, bloque, cancha, DEFAULT_PAIRS[index][0], DEFAULT_PAIRS[index][1], "", "abierta"]);
  });
  partidos.getRange(1, 1, partidosRows.length, 7).setValues(partidosRows);

  votos.clear();
  votos.getRange(1, 1, 1, 2 + MATCH_IDS.length).setValues([["nombre", "actualizado"].concat(MATCH_IDS)]);

  ranking.clear();
  ranking.getRange(1, 1, 1, 2).setValues([["nombre", "aciertos"]]);

  ["Config", "Partidos", "Votos", "Ranking"].forEach(function (name) {
    ss.getSheetByName(name).setFrozenRows(1);
  });
}

function guardarVoto(body) {
  const name = String(body.name || "").trim();
  if (name.length < 2) throw new Error("nombre");

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Votos");
  const values = sheet.getDataRange().getValues();
  const key = normalizar(name);
  let row = -1;
  for (let i = 1; i < values.length; i += 1) {
    if (normalizar(values[i][0]) === key) {
      row = i + 1;
      break;
    }
  }
  if (row === -1) row = Math.max(sheet.getLastRow() + 1, 2);

  const current = row <= values.length ? values[row - 1] : [];
  const next = [name, new Date()];
  MATCH_IDS.forEach(function (id, index) {
    const incoming = body.predictions && body.predictions[id];
    const previous = current[index + 2];
    next.push(incoming === "A" || incoming === "B" ? incoming : previous || "");
  });
  sheet.getRange(row, 1, 1, next.length).setValues([next]);
}

function aplicarAdmin(body) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Partidos");
  if (body.reset) {
    inicializar();
    return;
  }

  const values = sheet.getDataRange().getValues();
  for (let i = 1; i < values.length; i += 1) {
    if (String(values[i][0]) !== String(body.matchId)) continue;
    if (body.teamA) sheet.getRange(i + 1, 4).setValue(String(body.teamA).trim());
    if (body.teamB) sheet.getRange(i + 1, 5).setValue(String(body.teamB).trim());
    if (body.winner === "A" || body.winner === "B" || body.winner === "") {
      sheet.getRange(i + 1, 6).setValue(body.winner || "");
      if (body.winner === "A" || body.winner === "B") {
        sheet.getRange(i + 1, 7).setValue("cerrada");
      }
    }
    if (body.votingOpen === true || body.votingOpen === false) {
      sheet.getRange(i + 1, 7).setValue(body.votingOpen ? "abierta" : "cerrada");
    }
    return;
  }
  throw new Error("partido");
}

function leerEstado() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const partidos = ss.getSheetByName("Partidos").getDataRange().getValues();
  const matches = [];
  for (let i = 1; i < partidos.length; i += 1) {
    const winner = String(partidos[i][5] || "").trim().toUpperCase();
    matches.push({
      id: String(partidos[i][0]),
      block: Number(partidos[i][1]),
      court: Number(partidos[i][2]),
      teamA: String(partidos[i][3] || ""),
      teamB: String(partidos[i][4] || ""),
      winner: winner === "A" || winner === "B" ? winner : null,
      votingOpen: String(partidos[i][6] || "").toLowerCase() !== "cerrada",
    });
  }

  const votos = ss.getSheetByName("Votos").getDataRange().getValues();
  const votes = [];
  for (let i = 1; i < votos.length; i += 1) {
    const name = String(votos[i][0] || "").trim();
    if (!name) continue;
    const predictions = {};
    MATCH_IDS.forEach(function (id, index) {
      const value = String(votos[i][index + 2] || "").trim().toUpperCase();
      if (value === "A" || value === "B") predictions[id] = value;
    });
    votes.push({
      name: name,
      nameKey: normalizar(name),
      predictions: predictions,
      updatedAt: votos[i][1] ? String(votos[i][1]) : "",
    });
  }

  return { matches: matches, votes: votes };
}

function actualizarRanking() {
  const state = leerEstado();
  const finished = state.matches.filter(function (match) { return match.winner; });
  const rows = [["nombre", "aciertos"]];
  state.votes
    .map(function (vote) {
      const points = finished.reduce(function (total, match) {
        return total + (vote.predictions[match.id] === match.winner ? 1 : 0);
      }, 0);
      return [vote.name, points];
    })
    .sort(function (a, b) { return b[1] - a[1] || String(a[0]).localeCompare(String(b[0])); })
    .forEach(function (row) { rows.push(row); });

  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Ranking");
  sheet.clear();
  sheet.getRange(1, 1, rows.length, 2).setValues(rows);
}

function leerClave() {
  const value = SpreadsheetApp.getActiveSpreadsheet().getSheetByName("Config").getRange("B1").getValue();
  return String(value || "navidad");
}

function hoja(ss, name) {
  return ss.getSheetByName(name) || ss.insertSheet(name);
}

function normalizar(name) {
  return String(name || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function responder(payload) {
  return ContentService.createTextOutput(JSON.stringify(payload)).setMimeType(ContentService.MimeType.JSON);
}
