(function () {
  const CONFIG = window.AMERICANO_CONFIG;
  const STORAGE_KEY = "americano-navidad-v2";
  const app = document.getElementById("app");
  const syncStatus = document.getElementById("sync-status");

  const state = {
    view: "home",
    voterName: "",
    draft: {},
    adminUnlocked: false,
    adminPin: "",
    message: "",
    error: "",
    saving: false,
    sync: "local",
    block: 1,
  };

  function uid(block, court) {
    return "b" + block + "-m" + court;
  }

  function defaultMatches() {
    const matches = [];
    (CONFIG.schedule || []).forEach((round, index) => {
      const block = index + 1;
      round.matches.forEach((match) => {
        matches.push({
          id: uid(block, match.court),
          block,
          court: match.court,
          time: round.time,
          teamA: match.teamA,
          teamB: match.teamB,
          winner: null,
          votingOpen: true,
        });
      });
    });
    return matches;
  }

  function blockTitle(blockNumber) {
    const round = (CONFIG.schedule || [])[blockNumber - 1];
    return round && round.time ? "Bloque " + blockNumber + " · " + round.time : "Bloque " + blockNumber;
  }

  function blockTime(blockNumber) {
    const round = (CONFIG.schedule || [])[blockNumber - 1];
    return round && round.time ? round.time : "Bloque " + blockNumber;
  }

  function matchesInBlock(blockNumber) {
    return data.matches.filter((match) => match.block === blockNumber);
  }

  function renderBlockToggle() {
    return `
      <div class="block-toggle" role="tablist" aria-label="Horarios">
        ${(CONFIG.schedule || [])
          .map((round, index) => {
            const block = index + 1;
            return `<button type="button" data-block="${block}" class="${state.block === block ? "is-active" : ""}">${escapeHtml(round.time)}</button>`;
          })
          .join("")}
      </div>
    `;
  }

  function bindBlockToggle() {
    app.querySelectorAll("[data-block]").forEach((button) => {
      button.addEventListener("click", () => {
        state.block = Number(button.getAttribute("data-block"));
        state.error = "";
        render();
      });
    });
  }

  function emptyData() {
    return {
      matches: defaultMatches(),
      votes: [],
    };
  }

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyData();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.matches) || !Array.isArray(parsed.votes)) {
        return emptyData();
      }
      return parsed;
    } catch (err) {
      return emptyData();
    }
  }

  function saveData(next) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }

  function sheetUrl() {
    const host = location.hostname;
    if (host === "localhost" || host === "127.0.0.1") {
      const api = new URLSearchParams(location.search).get("api");
      if (api) return api;
    }
    return (CONFIG.sheetApiUrl || "").trim();
  }

  function usingSheet() {
    return Boolean(sheetUrl());
  }

  let data = loadData();

  function nameKey(name) {
    return name.trim().replace(/\s+/g, " ").toLocaleLowerCase("es");
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function findVote(name) {
    const key = nameKey(name);
    return data.votes.find((vote) => vote.nameKey === key) || null;
  }

  function openMatches() {
    return data.matches.filter((match) => match.votingOpen && !match.winner);
  }

  function finishedMatches() {
    return data.matches.filter((match) => match.winner);
  }

  function scoreVote(vote) {
    return finishedMatches().reduce((total, match) => {
      return total + (vote.predictions[match.id] === match.winner ? 1 : 0);
    }, 0);
  }

  function ranking() {
    return data.votes
      .map((vote) => ({
        name: vote.name,
        points: scoreVote(vote),
        played: finishedMatches().length,
      }))
      .sort((a, b) => b.points - a.points || a.name.localeCompare(b.name, "es"));
  }

  function setView(view) {
    state.view = view;
    state.message = "";
    state.error = "";
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function flash(message, isError) {
    state.message = isError ? "" : message;
    state.error = isError ? message : "";
  }

  function teamLabel(match, side) {
    return side === "A" ? match.teamA : match.teamB;
  }

  function applyRemoteState(remote) {
    if (!remote || !Array.isArray(remote.matches) || !Array.isArray(remote.votes)) {
      throw new Error("respuesta");
    }
    data = remote;
    saveData(data);
  }

  async function readSheetResponse(response) {
    if (!response.ok) throw new Error("red");
    const parsed = JSON.parse(await response.text());
    if (!parsed.ok) {
      const error = new Error(parsed.error || "sheet");
      error.code = parsed.error;
      throw error;
    }
    return parsed.state;
  }

  async function callSheet(payload) {
    const url = sheetUrl();
    if (!payload) {
      return readSheetResponse(await fetch(url));
    }

    try {
      return readSheetResponse(
        await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
        })
      );
    } catch (err) {
      const fallback = url + (url.includes("?") ? "&" : "?") + "payload=" + encodeURIComponent(JSON.stringify(payload));
      return readSheetResponse(await fetch(fallback));
    }
  }

  async function refreshFromSheet(options) {
    if (!usingSheet()) {
      state.sync = "local";
      updateSyncStatus();
      return;
    }
    try {
      const remote = await callSheet(null);
      applyRemoteState(remote);
      state.sync = "sheet";
      if (!options || options.render !== false) {
        if (state.view !== "vote-matches" && state.view !== "vote-name" && state.view !== "admin") render();
        else updateSyncStatus();
      } else {
        updateSyncStatus();
      }
    } catch (err) {
      state.sync = "error";
      updateSyncStatus();
    }
  }

  async function persist(payload) {
    if (!usingSheet()) {
      saveData(data);
      state.sync = "local";
      return;
    }
    state.saving = true;
    updateSyncStatus();
    try {
      const remote = await callSheet(payload);
      applyRemoteState(remote);
      state.sync = "sheet";
    } finally {
      state.saving = false;
      updateSyncStatus();
    }
  }

  function updateSyncStatus() {
    if (!syncStatus) return;
    const footer = syncStatus.closest(".footer");
    if (state.sync === "error") {
      syncStatus.textContent = "No se pudieron cargar los votos. Recarga la página.";
      if (footer) footer.hidden = false;
      return;
    }
    syncStatus.textContent = "";
    if (footer) footer.hidden = true;
  }

  function renderNav() {
    document.querySelectorAll("[data-go]").forEach((button) => {
      const go = button.getAttribute("data-go");
      button.classList.toggle(
        "is-active",
        go === state.view ||
          (state.view === "vote-name" && go === "vote") ||
          (state.view === "vote-matches" && go === "vote") ||
          (state.view === "vote-done" && go === "vote")
      );
    });
  }

  function renderHome() {
    const finished = finishedMatches().length;
    const leaders = ranking();
    const leaderText = leaders.length && finished
      ? leaders[0].name + " va primera con " + leaders[0].points + " aciertos"
      : "Todavía no hay resultados cargados";

    app.innerHTML = `
      <section class="card hero">
        <p class="muted">26 de diciembre · Conectadas a la cancha</p>
        <div class="hero-copy">
          <h1>${escapeHtml(CONFIG.welcomeTitle)}</h1>
          <p class="hero-note">${escapeHtml(CONFIG.welcomeNote)}</p>
        </div>
        <p class="prize">${escapeHtml(CONFIG.welcomePrize)}</p>
        <div class="stats">
          <div class="stat"><strong>${data.votes.length}</strong><span>votos guardados</span></div>
          <div class="stat"><strong>${finished}/12</strong><span>partidos jugados</span></div>
          <div class="stat"><strong>${openMatches().length}</strong><span>partidos por votar</span></div>
        </div>
        <p class="notice">${escapeHtml(leaderText)}</p>
        <div class="actions">
          <button class="primary" type="button" data-go="vote">Quiero votar</button>
          <button class="ghost" type="button" data-go="schedule">Ver partidos</button>
          <button class="ghost" type="button" data-go="ranking">Ver ranking</button>
        </div>
      </section>
      ${renderScheduleCard("schedule-card")}
    `;
    bindBlockToggle();
  }

  function renderScheduleCard(extraClass) {
    const matches = matchesInBlock(state.block);
    return `
      <section class="card${extraClass ? " " + extraClass : ""}">
        <h2>Cuadro de partidos</h2>
        <p class="lead">Elige el horario para ver quién juega en cada cancha.</p>
        ${renderBlockToggle()}
        <section class="block">
          <div class="block-head">
            <h3>${blockTitle(state.block)}</h3>
            <span class="muted">3 partidos</span>
          </div>
          ${matches.map(renderPublicMatch).join("")}
        </section>
      </section>
    `;
  }

  function renderSchedule() {
    app.innerHTML = renderScheduleCard();
    bindBlockToggle();
  }

  function renderPublicMatch(match) {
    const winner = match.winner ? teamLabel(match, match.winner) : "";
    return `
      <article class="match">
        <div class="match-meta">
          <span>Cancha ${match.court}</span>
          <span>${match.winner ? "Terminado" : "Por jugar"}</span>
        </div>
        <div class="teams">
          <div class="team ${match.winner === "A" ? "is-winner" : ""}">
            <strong>${escapeHtml(match.teamA)}</strong>
            <span>Pareja A</span>
          </div>
          <div class="vs">vs</div>
          <div class="team ${match.winner === "B" ? "is-winner" : ""}">
            <strong>${escapeHtml(match.teamB)}</strong>
            <span>Pareja B</span>
          </div>
        </div>
        ${winner ? `<p class="hint">Ganadora: ${escapeHtml(winner)}</p>` : ""}
      </article>
    `;
  }

  function playerNames() {
    const names = [];
    (CONFIG.schedule || []).forEach((round) => {
      round.matches.forEach((match) => {
        [match.teamA, match.teamB].forEach((team) => {
          String(team)
            .split("/")
            .map((part) => part.trim())
            .forEach((name) => {
              if (name && !names.includes(name)) names.push(name);
            });
        });
      });
    });
    return names.sort((a, b) => a.localeCompare(b, "es"));
  }

  function renderVoteName() {
    const names = playerNames();
    app.innerHTML = `
      <section class="card">
        <h2>¿Quién está votando?</h2>
        <p class="lead">Elige tu nombre y después marca todos los partidos.</p>
        <label class="field">
          <span>Tu nombre</span>
          <select id="voter-name">
            <option value="">Elige tu nombre</option>
            ${names
              .map((name) => `<option value="${escapeHtml(name)}" ${state.voterName === name ? "selected" : ""}>${escapeHtml(name)}</option>`)
              .join("")}
          </select>
        </label>
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
        <div class="actions">
          <button class="primary" type="button" id="start-vote">Seguir</button>
          <button class="ghost" type="button" data-go="home">Volver</button>
        </div>
      </section>
    `;

    const input = document.getElementById("voter-name");
    input.focus();
    input.addEventListener("change", () => {
      state.voterName = input.value;
    });
    document.getElementById("start-vote").addEventListener("click", startVote);
  }

  function startVote() {
    const input = document.getElementById("voter-name");
    const name = (input.value || "").trim();
    if (!playerNames().includes(name)) {
      flash("Elige tu nombre de la lista.", true);
      render();
      return;
    }
    if (!openMatches().length) {
      flash("Ahora no hay partidos abiertos para votar.", true);
      render();
      return;
    }
    state.voterName = name;
    const existing = findVote(name);
    state.draft = existing ? { ...existing.predictions } : {};
    state.block = 1;
    setView("vote-matches");
  }

  function renderVoteMatches() {
    const matches = matchesInBlock(state.block);
    const pending = openMatches().filter((match) => !state.draft[match.id]).length;
    app.innerHTML = `
      <section class="card">
        <h2>Hola, ${escapeHtml(state.voterName)}</h2>
        <p class="lead">Elige el horario y toca la pareja que crees que va a ganar. Cuando termines los 4 bloques, guarda tu voto.</p>
        ${renderBlockToggle()}
        <section class="block">
          <div class="block-head">
            <h3>${blockTitle(state.block)}</h3>
            <span class="muted">${pending ? pending + " por votar" : "Listo para guardar"}</span>
          </div>
          ${matches.map(renderVoteMatch).join("")}
        </section>
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
        <div class="actions">
          <button class="primary" type="button" id="save-vote" ${state.saving ? "disabled" : ""}>
            ${state.saving ? "Guardando…" : "Guardar mi voto"}
          </button>
          <button class="ghost" type="button" data-go="vote">Cambiar nombre</button>
        </div>
      </section>
    `;
    bindBlockToggle();

    app.querySelectorAll("[data-pick]").forEach((button) => {
      button.addEventListener("click", () => {
        const matchId = button.getAttribute("data-match");
        const side = button.getAttribute("data-pick");
        state.draft[matchId] = side;
        render();
      });
    });
    document.getElementById("save-vote").addEventListener("click", saveVote);
  }

  function renderVoteBlock(block) {
    return `
      <section class="block">
        <div class="block-head">
          <h3>${blockTitle(block.block)}</h3>
          <span class="muted">${block.matches.length} partidos</span>
        </div>
        ${block.matches.map(renderVoteMatch).join("")}
      </section>
    `;
  }

  function renderVoteMatch(match) {
    const picked = state.draft[match.id];
    const closed = Boolean(match.winner) || !match.votingOpen;
    if (closed) return renderPublicMatch(match);
    return `
      <article class="match">
        <div class="match-meta">
          <span>Cancha ${match.court}</span>
          <span>${picked ? "Ya elegiste" : "Falta tu voto"}</span>
        </div>
        <div class="teams">
          <button class="team ${picked === "A" ? "is-picked" : ""}" type="button" data-match="${match.id}" data-pick="A">
            <strong>${escapeHtml(match.teamA)}</strong>
            <span>${picked === "A" ? "Tu voto" : "Elegir esta pareja"}</span>
          </button>
          <div class="vs">vs</div>
          <button class="team ${picked === "B" ? "is-picked" : ""}" type="button" data-match="${match.id}" data-pick="B">
            <strong>${escapeHtml(match.teamB)}</strong>
            <span>${picked === "B" ? "Tu voto" : "Elegir esta pareja"}</span>
          </button>
        </div>
      </article>
    `;
  }

  async function saveVote() {
    const matches = openMatches();
    const missing = matches.filter((match) => !state.draft[match.id]);
    if (missing.length) {
      const blocks = [];
      missing.forEach((match) => {
        const time = blockTime(match.block);
        if (!blocks.includes(time)) blocks.push(time);
      });
      state.block = missing[0].block;
      const label = blocks.length === 1
        ? "bloque de las " + blocks[0]
        : "bloques de las " + blocks.slice(0, -1).join(", ") + " y " + blocks[blocks.length - 1];
      flash("Oye, te faltan los " + (blocks.length === 1 ? "del " : "de los ") + label + ".", true);
      render();
      return;
    }

    const predictions = {};
    matches.forEach((match) => {
      predictions[match.id] = state.draft[match.id];
    });

    const existing = findVote(state.voterName);
    if (existing) {
      existing.name = state.voterName.trim();
      existing.predictions = { ...existing.predictions, ...predictions };
      existing.updatedAt = new Date().toISOString();
    } else {
      data.votes.push({
        name: state.voterName.trim(),
        nameKey: nameKey(state.voterName),
        predictions,
        updatedAt: new Date().toISOString(),
      });
    }

    try {
      await persist({
        action: "vote",
        name: state.voterName.trim(),
        predictions,
      });
      setView("vote-done");
    } catch (err) {
      flash("No se pudo guardar el voto. Intenta de nuevo.", true);
      render();
    }
  }

  function renderVoteDone() {
    const nextHint = usingSheet()
      ? "Tu voto quedó guardado. Ya puede votar la siguiente desde su celular."
      : "Tu voto quedó guardado. Pásale el celular a la siguiente.";
    app.innerHTML = `
      <section class="card">
        <h2>Listo, ${escapeHtml(state.voterName)}</h2>
        <p class="ok">${nextHint}</p>
        <div class="actions">
          <button class="primary" type="button" id="next-voter">Siguiente persona</button>
          <button class="ghost" type="button" data-go="ranking">Ver ranking</button>
        </div>
      </section>
    `;
    document.getElementById("next-voter").addEventListener("click", () => {
      state.voterName = "";
      state.draft = {};
      setView("vote");
    });
  }

  function renderRanking() {
    const rows = ranking();
    const finished = finishedMatches();
    app.innerHTML = `
      <section class="card">
        <h2>Ranking de predicciones</h2>
        <p class="lead">Gana quien más le achunte a las parejas ganadoras. Cada partido acertado suma 1 punto.</p>
        ${
          rows.length
            ? `<ol class="ranking-list">
                ${rows
                  .map(
                    (row, index) => `
                      <li class="${index === 0 && finished.length ? "rank-1" : ""}">
                        <span><strong>${index + 1}. ${escapeHtml(row.name)}</strong></span>
                        <span>${row.points} ${row.points === 1 ? "acierto" : "aciertos"}</span>
                      </li>
                    `
                  )
                  .join("")}
              </ol>`
            : `<p class="notice">Todavía nadie ha votado.</p>`
        }
        <section class="block">
          <h3>Resultados</h3>
          ${renderBlockToggle()}
          ${renderResultBlock({ block: state.block, matches: matchesInBlock(state.block) })}
        </section>
      </section>
    `;
    bindBlockToggle();
  }

  function renderResultBlock(block) {
    return `
      <div class="block">
        <div class="block-head">
          <h3>${blockTitle(block.block)}</h3>
        </div>
        ${block.matches
          .map((match) => {
            const winner = match.winner ? teamLabel(match, match.winner) : "Aún no se juega";
            return `
              <article class="match">
                <div class="match-meta">
                  <span>Cancha ${match.court}</span>
                  <span>${match.winner ? "Terminado" : "Pendiente"}</span>
                </div>
                <div class="teams">
                  <div class="team ${match.winner === "A" ? "is-winner" : ""}">
                    <strong>${escapeHtml(match.teamA)}</strong>
                  </div>
                  <div class="vs">vs</div>
                  <div class="team ${match.winner === "B" ? "is-winner" : ""}">
                    <strong>${escapeHtml(match.teamB)}</strong>
                  </div>
                </div>
                <p class="hint">Ganadora: ${escapeHtml(winner)}</p>
              </article>
            `;
          })
          .join("")}
      </div>
    `;
  }

  function setupHelp() {
    if (usingSheet()) return "";
    return `
      <div class="setup">
        <strong>Para votar cada una desde su celular</strong>
        <ol>
          <li>Crea un Google Sheet nuevo.</li>
          <li>En Extensiones → Apps Script, pega el archivo <code>google-apps-script/Code.gs</code>.</li>
          <li>Implementa una aplicación web: ejecutar como tú, acceso para cualquier persona.</li>
          <li>Pega la URL que termina en <code>/exec</code> en <code>config.js</code>.</li>
        </ol>
      </div>
    `;
  }

  function renderAdmin() {
    if (!state.adminUnlocked) {
      app.innerHTML = `
        <section class="card">
          <h2>Cargar resultados</h2>
          <p class="lead">Entra con la clave para marcar quién ganó cada partido.</p>
          ${setupHelp()}
          <label class="field">
            <span>Clave</span>
            <input class="pin-input" id="admin-pin" type="password" autocomplete="off" placeholder="Clave de organización" />
          </label>
          ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
          <div class="actions">
            <button class="primary" type="button" id="unlock-admin">Entrar</button>
          </div>
        </section>
      `;
      document.getElementById("unlock-admin").addEventListener("click", unlockAdmin);
      document.getElementById("admin-pin").addEventListener("keydown", (event) => {
        if (event.key === "Enter") unlockAdmin();
      });
      return;
    }

    app.innerHTML = `
      <section class="card">
        <h2>Cargar resultados</h2>
        <p class="lead">Elige el horario y marca la pareja que ganó cada partido.</p>
        ${renderBlockToggle()}
        ${state.message ? `<p class="ok">${escapeHtml(state.message)}</p>` : ""}
        ${state.error ? `<p class="error">${escapeHtml(state.error)}</p>` : ""}
        ${renderAdminBlock({ block: state.block, matches: matchesInBlock(state.block) })}
        <section class="block">
          <h3>Votos guardados</h3>
          ${
            data.votes.length
              ? `<ul class="vote-list">
                  ${data.votes
                    .map((vote) => `<li><span>${escapeHtml(vote.name)}</span><span>${scoreVote(vote)} aciertos</span></li>`)
                    .join("")}
                </ul>`
              : `<p class="notice">Nadie ha votado todavía.</p>`
          }
        </section>
        <div class="actions">
          <button class="ghost" type="button" id="export-data">Descargar respaldo</button>
          <button class="ghost" type="button" id="reset-data">Borrar todo y empezar de nuevo</button>
        </div>
      </section>
    `;

    app.querySelectorAll("[data-save-match]").forEach((button) => {
      button.addEventListener("click", () => saveMatch(button.getAttribute("data-save-match")));
    });
    app.querySelectorAll("[data-winner]").forEach((button) => {
      button.addEventListener("click", () => {
        setWinner(button.getAttribute("data-match"), button.getAttribute("data-winner"));
      });
    });
    app.querySelectorAll("[data-toggle-vote]").forEach((button) => {
      button.addEventListener("click", () => toggleVoting(button.getAttribute("data-toggle-vote")));
    });
    document.getElementById("export-data").addEventListener("click", exportData);
    document.getElementById("reset-data").addEventListener("click", resetData);
    bindBlockToggle();
  }

  function renderAdminBlock(block) {
    return `
      <section class="block">
        <div class="block-head">
          <h3>${blockTitle(block.block)}</h3>
        </div>
        ${block.matches.map(renderAdminMatch).join("")}
      </section>
    `;
  }

  function renderAdminMatch(match) {
    return `
      <article class="admin-match">
        <div class="match-meta">
          <span>Cancha ${match.court}</span>
          <span>${match.votingOpen && !match.winner ? "Votación abierta" : "Votación cerrada"}</span>
        </div>
        <div class="pair-grid">
          <label>
            <span>Pareja A</span>
            <input data-team-a="${match.id}" value="${escapeHtml(match.teamA)}" maxlength="60" />
          </label>
          <label>
            <span>Pareja B</span>
            <input data-team-b="${match.id}" value="${escapeHtml(match.teamB)}" maxlength="60" />
          </label>
        </div>
        <div class="result-row">
          <button class="choice ${match.winner === "A" ? "is-picked" : ""}" type="button" data-match="${match.id}" data-winner="A">Ganó ${escapeHtml(match.teamA)}</button>
          <button class="choice ${match.winner === "B" ? "is-picked" : ""}" type="button" data-match="${match.id}" data-winner="B">Ganó ${escapeHtml(match.teamB)}</button>
        </div>
        <div class="actions">
          <button class="ghost" type="button" data-save-match="${match.id}">Guardar parejas</button>
          <button class="ghost" type="button" data-toggle-vote="${match.id}">
            ${match.votingOpen ? "Cerrar votación" : "Abrir votación"}
          </button>
        </div>
      </article>
    `;
  }

  function unlockAdmin() {
    const pin = document.getElementById("admin-pin").value;
    if (pin !== CONFIG.adminPin) {
      flash("Esa clave no es.", true);
      render();
      return;
    }
    state.adminPin = pin;
    state.adminUnlocked = true;
    render();
  }

  async function saveMatch(matchId) {
    const match = data.matches.find((item) => item.id === matchId);
    const teamA = document.querySelector(`[data-team-a="${matchId}"]`).value.trim();
    const teamB = document.querySelector(`[data-team-b="${matchId}"]`).value.trim();
    if (!teamA || !teamB) {
      flash("Las dos parejas necesitan nombre.", true);
      render();
      return;
    }
    match.teamA = teamA;
    match.teamB = teamB;
    try {
      await persist({
        action: "admin",
        pin: state.adminPin || CONFIG.adminPin,
        matchId,
        teamA,
        teamB,
      });
      flash("Parejas del partido guardadas.");
    } catch (err) {
      flash("No se pudieron guardar las parejas.", true);
    }
    render();
  }

  async function setWinner(matchId, winner) {
    const match = data.matches.find((item) => item.id === matchId);
    const nextWinner = match.winner === winner ? "" : winner;
    match.winner = nextWinner || null;
    if (match.winner) match.votingOpen = false;
    try {
      await persist({
        action: "admin",
        pin: state.adminPin || CONFIG.adminPin,
        matchId,
        winner: nextWinner,
      });
      flash(match.winner ? "Resultado guardado." : "Resultado borrado.");
    } catch (err) {
      flash("No se pudo guardar el resultado.", true);
    }
    render();
  }

  async function toggleVoting(matchId) {
    const match = data.matches.find((item) => item.id === matchId);
    if (match.winner) {
      flash("Ese partido ya tiene resultado. Borra el resultado si hay que reabrir.", true);
      render();
      return;
    }
    match.votingOpen = !match.votingOpen;
    try {
      await persist({
        action: "admin",
        pin: state.adminPin || CONFIG.adminPin,
        matchId,
        votingOpen: match.votingOpen,
      });
      flash(match.votingOpen ? "Votación abierta." : "Votación cerrada.");
    } catch (err) {
      flash("No se pudo cambiar la votación.", true);
    }
    render();
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "americano-navidad.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function resetData() {
    const ok = window.confirm("¿Seguro que quieres borrar votos, parejas y resultados?");
    if (!ok) return;
    data = emptyData();
    try {
      await persist({
        action: "admin",
        pin: state.adminPin || CONFIG.adminPin,
        reset: true,
      });
      flash("El americano quedó en blanco.");
    } catch (err) {
      flash("No se pudo borrar en el Google Sheet.", true);
    }
    render();
  }

  function groupByBlock(matches) {
    const blocks = [];
    matches.forEach((match) => {
      let block = blocks.find((item) => item.block === match.block);
      if (!block) {
        block = { block: match.block, matches: [] };
        blocks.push(block);
      }
      block.matches.push(match);
    });
    return blocks;
  }

  function render() {
    renderNav();
    if (state.view === "home") renderHome();
    else if (state.view === "schedule") renderSchedule();
    else if (state.view === "vote" || state.view === "vote-name") renderVoteName();
    else if (state.view === "vote-matches") renderVoteMatches();
    else if (state.view === "vote-done") renderVoteDone();
    else if (state.view === "ranking") renderRanking();
    else if (state.view === "admin") renderAdmin();
    else renderHome();
    bindAppGoButtons();
    updateSyncStatus();
  }

  function goTo(view) {
    if (view === "vote") setView("vote-name");
    else setView(view);
  }

  function bindAppGoButtons() {
    app.querySelectorAll("[data-go]").forEach((button) => {
      button.addEventListener("click", () => goTo(button.getAttribute("data-go")));
    });
  }

  document.querySelectorAll(".topbar [data-go]").forEach((button) => {
    button.addEventListener("click", () => goTo(button.getAttribute("data-go")));
  });

  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY && !usingSheet()) {
      data = loadData();
      render();
    }
  });

  render();
  refreshFromSheet();
  setInterval(() => {
    if (document.hidden) return;
    refreshFromSheet({ render: state.view === "home" || state.view === "schedule" || state.view === "ranking" || state.view === "vote-done" });
  }, 8000);
})();
