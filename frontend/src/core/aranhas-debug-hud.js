// ==========================================================================
// PONTO & TRAMA — HUD DISCRETA E RECOLHÍVEL DO ECOSSISTEMA DE ARANHAS
// Permite spawnar as 7 espécies, 5 presas, forçar cenas (64/22/10/4%),
// limpar teias e ativar o Modo Debug (IK, FSM, CUR/CAU/ENE e UIScanner).
// Atalho: Ctrl+Shift+A | Inicia sempre recolhida para UX 100% não intrusiva.
// ==========================================================================

const AranhasDebugHud = (() => {
  let rootEl = null;
  let aberto = false;
  let debugAtivo = false;
  let fpsEl = null;
  let countEl = null;
  let rafFps = null;
  let frames = 0;
  let lastFpsTs = 0;
  let onKeyDownRef = null;

  const ESPECIES_HUD = [
    { id: "nandu", nome: "Ñanduobyeté", rar: "Comum" },
    { id: "papa_moscas", nome: "Papa-Moscas", rar: "Comum" },
    { id: "tecela_canto", nome: "Argiope", rar: "Comum" },
    { id: "aranha_joro", nome: "Aranha-Joro", rar: "Incomum" },
    { id: "aranha_pavao", nome: "Aranha-Pavão", rar: "Incomum" },
    { id: "filhote", nome: "Filhote", rar: "Incomum" },
    { id: "tarantula_golias", nome: "Golias", rar: "Lendária" }
  ];

  const PRESAS_HUD = [
    { id: "mosca", nome: "Mosca" },
    { id: "mosquito", nome: "Mosquito" },
    { id: "barata", nome: "Barata" },
    { id: "lagartinho", nome: "Lagartinho" },
    { id: "lagarta", nome: "Lagarta" }
  ];

  function atualizarContagens() {
    if (!rootEl || typeof AranhasAtelie === "undefined" || typeof AranhasAtelie.obterResumoEcossistema !== "function") return;
    const res = AranhasAtelie.obterResumoEcossistema();
    if (countEl) {
      countEl.textContent = `${res.totalAranhas} aranhas · ${res.totalPresas} presas`;
    }
    const badges = rootEl.querySelectorAll("[data-sp-count]");
    badges.forEach((b) => {
      const id = b.getAttribute("data-sp-count");
      b.textContent = String(res.porEspecie[id] || 0);
    });
  }

  function loopFps(ts) {
    if (!aberto) {
      rafFps = null;
      return;
    }
    frames++;
    if (!lastFpsTs) lastFpsTs = ts;
    if (ts - lastFpsTs >= 500) {
      const fps = Math.round((frames * 1000) / (ts - lastFpsTs));
      if (fpsEl) fpsEl.textContent = `${fps} FPS`;
      atualizarContagens();
      frames = 0;
      lastFpsTs = ts;
    }
    rafFps = requestAnimationFrame(loopFps);
  }

  function alternarPainel(forcar = null) {
    if (!rootEl) return;
    aberto = forcar !== null ? Boolean(forcar) : !aberto;
    rootEl.classList.toggle("aberto", aberto);
    const btnToggle = rootEl.querySelector(".aranhas-hud-toggle");
    if (btnToggle) btnToggle.setAttribute("aria-expanded", String(aberto));
    if (aberto) {
      atualizarContagens();
      frames = 0;
      lastFpsTs = 0;
      if (!rafFps) rafFps = requestAnimationFrame(loopFps);
    }
  }

  function init() {
    if (rootEl || typeof document === "undefined") return;

    rootEl = document.createElement("aside");
    rootEl.id = "aranhas-debug-hud";
    rootEl.className = "aranhas-debug-hud";
    rootEl.setAttribute("aria-label", "Painel do Ecossistema de Aranhas");

    const btnsEspecies = ESPECIES_HUD.map(
      (sp) =>
        `<button type="button" class="hud-chip hud-sp" data-spawn-sp="${sp.id}" title="Invocar ${sp.nome} (${sp.rar})">` +
        `<span>${sp.nome}</span><em class="hud-rar rar-${sp.rar.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")}">${sp.rar[0]}</em>` +
        `<b class="hud-cnt" data-sp-count="${sp.id}">0</b></button>`
    ).join("");

    const btnsPresas = PRESAS_HUD.map(
      (pr) => `<button type="button" class="hud-chip" data-spawn-pr="${pr.id}">${pr.nome}</button>`
    ).join("");

    rootEl.innerHTML = `
      <button type="button" class="aranhas-hud-toggle" aria-expanded="false" title="Ecossistema de Aranhas (Ctrl+Shift+A)">
        <span aria-hidden="true">🕷</span>
      </button>
      <div class="aranhas-hud-painel">
        <div class="hud-topo">
          <strong>Ecossistema IK</strong>
          <span class="hud-fps" id="hud-aranhas-fps">60 FPS</span>
        </div>
        <div class="hud-sub" id="hud-aranhas-count">0 aranhas · 0 presas</div>

        <div class="hud-sec-titulo">7 Espécies</div>
        <div class="hud-grid">${btnsEspecies}</div>
        <div class="hud-row">
          <button type="button" class="hud-btn primario" data-hud-acao="todas7">Invocar todas as 7</button>
        </div>

        <div class="hud-sec-titulo">5 Presas</div>
        <div class="hud-grid hud-grid-presas">${btnsPresas}</div>

        <div class="hud-sec-titulo">Forçar Cena (SceneDirector)</div>
        <div class="hud-grid hud-grid-cenas">
          <button type="button" class="hud-chip" data-hud-cena="comum">Comum 64%</button>
          <button type="button" class="hud-chip" data-hud-cena="incomum">Incomum 22%</button>
          <button type="button" class="hud-chip" data-hud-cena="raro">Raro 10%</button>
          <button type="button" class="hud-chip" data-hud-cena="lendario">Lendário 4%</button>
        </div>

        <div class="hud-row hud-acoes-finais">
          <button type="button" class="hud-btn" data-hud-acao="debug">Modo Debug: OFF</button>
          <button type="button" class="hud-btn" data-hud-acao="limpar-teias">Limpar Teias</button>
          <button type="button" class="hud-btn perigo" data-hud-acao="limpar-tudo">Limpar</button>
        </div>
      </div>
    `;

    document.body.appendChild(rootEl);
    fpsEl = rootEl.querySelector("#hud-aranhas-fps");
    countEl = rootEl.querySelector("#hud-aranhas-count");

    rootEl.addEventListener("click", (e) => {
      const toggle = e.target.closest(".aranhas-hud-toggle");
      if (toggle) {
        alternarPainel();
        return;
      }
      const spBtn = e.target.closest("[data-spawn-sp]");
      if (spBtn && typeof AranhasAtelie !== "undefined") {
        AranhasAtelie.invocarAgora(spBtn.getAttribute("data-spawn-sp"));
        setTimeout(atualizarContagens, 50);
        return;
      }
      const prBtn = e.target.closest("[data-spawn-pr]");
      if (prBtn && typeof AranhasAtelie !== "undefined" && typeof AranhasAtelie.invocarPresa === "function") {
        AranhasAtelie.invocarPresa(prBtn.getAttribute("data-spawn-pr"));
        setTimeout(atualizarContagens, 50);
        return;
      }
      const cenaBtn = e.target.closest("[data-hud-cena]");
      if (cenaBtn && typeof AranhasAtelie !== "undefined" && typeof AranhasAtelie.forcarCenaRaridade === "function") {
        AranhasAtelie.forcarCenaRaridade(cenaBtn.getAttribute("data-hud-cena"));
        setTimeout(atualizarContagens, 50);
        return;
      }
      const acaoBtn = e.target.closest("[data-hud-acao]");
      if (!acaoBtn) return;
      const acao = acaoBtn.getAttribute("data-hud-acao");
      if (acao === "todas7" && typeof AranhasAtelie !== "undefined") {
        ESPECIES_HUD.forEach((sp) => AranhasAtelie.invocarAgora(sp.id));
        setTimeout(atualizarContagens, 60);
      } else if (acao === "debug" && typeof AranhasCinematicaIK !== "undefined") {
        debugAtivo = !debugAtivo;
        AranhasCinematicaIK.definirMostrarDebug(debugAtivo);
        acaoBtn.textContent = debugAtivo ? "Modo Debug: ON" : "Modo Debug: OFF";
        acaoBtn.classList.toggle("ativo", debugAtivo);
      } else if (acao === "limpar-teias" && typeof AranhasAtelie !== "undefined" && typeof AranhasAtelie.limparTeias === "function") {
        AranhasAtelie.limparTeias();
      } else if (acao === "limpar-tudo" && typeof AranhasAtelie !== "undefined") {
        AranhasAtelie.limparTodas();
        setTimeout(atualizarContagens, 50);
      }
    });

    onKeyDownRef = (e) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "A" || e.key === "a")) {
        e.preventDefault();
        alternarPainel();
      }
    };
    window.addEventListener("keydown", onKeyDownRef);
  }

  function destruir() {
    aberto = false;
    if (rafFps) {
      cancelAnimationFrame(rafFps);
      rafFps = null;
    }
    if (onKeyDownRef) {
      window.removeEventListener("keydown", onKeyDownRef);
      onKeyDownRef = null;
    }
    if (rootEl) {
      rootEl.remove();
      rootEl = null;
    }
    fpsEl = null;
    countEl = null;
  }

  function estaAtivo() {
    return Boolean(rootEl);
  }

  return { init, destruir, estaAtivo, alternarPainel };
})();

if (typeof window !== "undefined") {
  window.AranhasDebugHud = AranhasDebugHud;
}
