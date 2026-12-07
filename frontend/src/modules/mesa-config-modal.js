// ==========================================================================
// PONTO & TRAMA — MODAL DE CONFIGURAÇÃO DA MESA DIGITALIZADORA
// Estabilizador (0–100%), Curva de Pressão + Scratchpad ao vivo,
// Opções de Cursor e Mapeamento de Botões da Caneta & Express Keys.
// ==========================================================================

const MesaConfigModalPT = (() => {
  let inicializado = false;
  let aberto = false;
  let abaAtiva = "traco"; // traco | cursor | botoes
  let gravandoKeyId = null;

  // Estado do Scratchpad (área de teste em tempo real)
  let padCanvas = null;
  let padCtx = null;
  let padStroke = null;
  let padQueue = [];
  let padRaf = null;
  let padRect = null;
  let padLastPressure = 0.55;

  function obterMesa() {
    return typeof window !== "undefined" ? window.MesaDigitalizadoraPT : null;
  }

  function gerarSvgCurva(curvaId) {
    const mesa = obterMesa();
    const pts = [];
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const x = i / steps;
      const y = mesa ? mesa.aplicarCurvaPressao(x, curvaId) : x;
      const sx = (8 + x * 104).toFixed(1);
      const sy = (62 - y * 54).toFixed(1);
      pts.push(`${i === 0 ? "M" : "L"}${sx} ${sy}`);
    }
    return `
      <svg class="mesa-curva-svg" viewBox="0 0 120 70" aria-hidden="true">
        <line x1="8" y1="62" x2="112" y2="62" stroke="currentColor" stroke-opacity="0.22" stroke-width="1"/>
        <line x1="8" y1="8" x2="8" y2="62" stroke="currentColor" stroke-opacity="0.22" stroke-width="1"/>
        <line x1="8" y1="62" x2="112" y2="8" stroke="currentColor" stroke-opacity="0.2" stroke-dasharray="3 3" stroke-width="1"/>
        <path d="${pts.join(" ")}" fill="none" stroke="var(--lousa-accent-borda, #5b87e8)" stroke-width="2.6" stroke-linecap="round"/>
      </svg>
    `;
  }

  function gerarOptionsAcoes(selecionada) {
    const mesa = obterMesa();
    const lista = mesa?.ACOES_DISPONIVEIS || [];
    return lista
      .map(
        (a) =>
          `<option value="${a.id}" ${a.id === selecionada ? "selected" : ""}>${a.label}</option>`
      )
      .join("");
  }

  function renderizarExpressKeys(cfg) {
    const listaEl = document.getElementById("mesa-express-lista");
    if (!listaEl) return;
    if (!cfg.expressKeys || cfg.expressKeys.length === 0) {
      listaEl.innerHTML = `<div class="mesa-vazio">Nenhuma tecla expressa configurada. Clique em "+ Adicionar Tecla" para gravar um botão da mesa.</div>`;
      return;
    }

    listaEl.innerHTML = cfg.expressKeys
      .map((item) => {
        const gravando = gravandoKeyId === item.id;
        return `
          <div class="mesa-ek-row" data-ek-id="${item.id}">
            <button type="button" class="mesa-ek-combo ${gravando ? "gravando" : ""}" data-ek-gravar="${item.id}" title="Clique e pressione o botão físico da mesa ou atalho">
              ${gravando ? "⏺ Pressione o botão..." : `<kbd>${item.combo.replace(/</g, "&lt;")}</kbd>`}
            </button>
            <select class="mesa-select" data-ek-acao="${item.id}" aria-label="Ação para ${item.combo}">
              ${gerarOptionsAcoes(item.acao)}
            </select>
            <button type="button" class="mesa-ek-del" data-ek-del="${item.id}" title="Remover tecla">&times;</button>
          </div>
        `;
      })
      .join("");

    listaEl.querySelectorAll("[data-ek-gravar]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.ekGravar;
        gravandoKeyId = gravandoKeyId === id ? null : id;
        renderizarExpressKeys(obterMesa().obterConfig());
      });
    });

    listaEl.querySelectorAll("[data-ek-acao]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const mesa = obterMesa();
        const cfgAtual = mesa.obterConfig();
        const alvo = cfgAtual.expressKeys.find((k) => k.id === sel.dataset.ekAcao);
        if (alvo) {
          alvo.acao = sel.value;
          mesa.salvarConfig({ expressKeys: cfgAtual.expressKeys });
        }
      });
    });

    listaEl.querySelectorAll("[data-ek-del]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mesa = obterMesa();
        const cfgAtual = mesa.obterConfig();
        const filtradas = cfgAtual.expressKeys.filter((k) => k.id !== btn.dataset.ekDel);
        if (gravandoKeyId === btn.dataset.ekDel) gravandoKeyId = null;
        mesa.salvarConfig({ expressKeys: filtradas });
        renderizarExpressKeys(mesa.obterConfig());
      });
    });
  }

  function sincronizarUI() {
    const mesa = obterMesa();
    if (!mesa) return;
    const cfg = mesa.obterConfig();

    const sliderEstab = document.getElementById("mesa-slider-estabilizador");
    const lblEstab = document.getElementById("mesa-lbl-estabilizador");
    if (sliderEstab) sliderEstab.value = cfg.estabilizador;
    if (lblEstab) lblEstab.textContent = `${cfg.estabilizador}%`;

    document.querySelectorAll("[data-mesa-curva]").forEach((btn) => {
      btn.classList.toggle("ativo", btn.dataset.mesaCurva === cfg.curvaPressao);
    });
    const graficoEl = document.getElementById("mesa-curva-grafico");
    if (graficoEl) graficoEl.innerHTML = gerarSvgCurva(cfg.curvaPressao);

    const chkPressao = document.getElementById("mesa-chk-pressao");
    const chkVel = document.getElementById("mesa-chk-vel-fallback");
    const chkOpac = document.getElementById("mesa-chk-opacidade");
    const chkPalm = document.getElementById("mesa-chk-palm");
    if (chkPressao) chkPressao.checked = cfg.pressaoAtiva;
    if (chkVel) chkVel.checked = cfg.pressaoPorVelocidade;
    if (chkOpac) chkOpac.checked = cfg.dinamicaOpacidade;
    if (chkPalm) chkPalm.checked = cfg.palmRejection;

    document.querySelectorAll("[data-mesa-cursor]").forEach((card) => {
      card.classList.toggle("ativo", card.dataset.mesaCursor === cfg.estiloCursor);
    });

    const selB1 = document.getElementById("mesa-sel-barrel1");
    const selB2 = document.getElementById("mesa-sel-barrel2");
    const selTip = document.getElementById("mesa-sel-eraser-tip");
    if (selB1) selB1.innerHTML = gerarOptionsAcoes(cfg.botoesCaneta.barrel1);
    if (selB2) selB2.innerHTML = gerarOptionsAcoes(cfg.botoesCaneta.barrel2);
    if (selTip) selTip.innerHTML = gerarOptionsAcoes(cfg.botoesCaneta.eraserTip);

    renderizarExpressKeys(cfg);
  }

  function alternarAba(aba) {
    abaAtiva = aba;
    gravandoKeyId = null;
    document.querySelectorAll("[data-mesa-aba]").forEach((btn) => {
      const ativa = btn.dataset.mesaAba === aba;
      btn.classList.toggle("ativo", ativa);
      btn.setAttribute("aria-selected", String(ativa));
    });
    document.querySelectorAll("[data-mesa-painel]").forEach((p) => {
      p.hidden = p.dataset.mesaPainel !== aba;
    });
    if (aba === "traco") {
      requestAnimationFrame(redimensionarScratchpad);
    }
  }

  // --------------------------------------------------------------------------
  // SCRATCHPAD INTERATIVO (TESTE AO VIVO DO ESTABILIZADOR E CURVA DE PRESSÃO)
  // --------------------------------------------------------------------------

  function redimensionarScratchpad() {
    if (!padCanvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = padCanvas.clientWidth || 320;
    const h = padCanvas.clientHeight || 150;
    const tw = Math.round(w * dpr);
    const th = Math.round(h * dpr);
    if (padCanvas.width !== tw || padCanvas.height !== th) {
      padCanvas.width = tw;
      padCanvas.height = th;
      if (padCtx) {
        padCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    }
    padRect = padCanvas.getBoundingClientRect();
  }

  function limparScratchpad() {
    if (!padCanvas || !padCtx) return;
    padCtx.save();
    padCtx.setTransform(1, 0, 0, 1, 0, 0);
    padCtx.clearRect(0, 0, padCanvas.width, padCanvas.height);
    padCtx.restore();
    atualizarTelemetriaPad(null, null);
  }

  function atualizarTelemetriaPad(pressao, origem) {
    const el = document.getElementById("mesa-pad-telemetria");
    if (!el) return;
    if (pressao === null) {
      el.textContent = "Desenhe aqui para testar suavização e pressão";
      return;
    }
    const pct = Math.round(pressao * 100);
    el.textContent = `Pressão: ${pct}% (${origem}) • Estabilizador: ${obterMesa()?.obterConfig().estabilizador ?? 0}%`;
  }

  function drenarScratchpad() {
    padRaf = null;
    if (!padStroke || !padCtx || padQueue.length === 0) return;
    const mesa = obterMesa();
    const cfg = mesa.obterConfig();
    const fila = padQueue;
    padQueue = [];
    const pts = padStroke.points;
    const idxAntes = pts.length;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    for (let i = 0; i < fila.length; i++) {
      const s = fila[i];
      const dt = Math.max(1, s.t - padStroke.lastT);
      const dist = Math.hypot(s.x - padStroke.lastX, s.y - padStroke.lastY);
      const vel = dist / dt;
      let p = s.p;
      let origem = "sensor";
      if (cfg.pressaoAtiva) {
        if (!s.real && cfg.pressaoPorVelocidade) {
          p = mesa.calcularPressaoPorVelocidade(vel, padLastPressure);
          origem = "velocidade";
        } else {
          p = mesa.aplicarCurvaPressao(p, cfg.curvaPressao);
        }
      } else {
        p = 0.55;
        origem = "fixa";
      }
      padLastPressure = p;
      padStroke.lastT = s.t;
      padStroke.lastX = s.x;
      padStroke.lastY = s.y;
      atualizarTelemetriaPad(p, origem);

      const sm = padStroke.suavizador.adicionar(s.x, s.y, p, s.t);
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(sm.x - last.x, sm.y - last.y) >= 0.8) {
        pts.push({ x: sm.x, y: sm.y, p: sm.p });
      }
    }

    if (pts.length > idxAntes) {
      padCtx.save();
      padCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const claro = document.documentElement?.dataset?.temaBase === "claro";
      padCtx.strokeStyle = claro ? "#16264d" : "#fcf1d0";
      padCtx.fillStyle = claro ? "#16264d" : "#fcf1d0";
      padCtx.lineCap = "round";
      padCtx.lineJoin = "round";
      padCtx.globalAlpha = 1;
      for (let i = Math.max(1, idxAntes); i < pts.length; i++) {
        if (i === 1) {
          padCtx.lineWidth = mesa.calcularLarguraTraco(6, ((pts[0].p + pts[1].p) * 0.5), cfg.pressaoAtiva);
          padCtx.beginPath();
          padCtx.moveTo(pts[0].x, pts[0].y);
          padCtx.lineTo((pts[0].x + pts[1].x) * 0.5, (pts[0].y + pts[1].y) * 0.5);
          padCtx.stroke();
        } else {
          mesa.desenharSegmentoBezier(padCtx, pts[i - 2], pts[i - 1], pts[i], 6, cfg.pressaoAtiva, 1, cfg.dinamicaOpacidade);
        }
      }
      padCtx.restore();
    }
  }

  function vincularScratchpad() {
    padCanvas = document.getElementById("mesa-scratchpad");
    if (!padCanvas) return;
    padCtx = padCanvas.getContext("2d", { desynchronized: true }) || padCanvas.getContext("2d");

    padCanvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      const mesa = obterMesa();
      if (!mesa) return;
      const cfg = mesa.obterConfig();
      redimensionarScratchpad();
      try { padCanvas.setPointerCapture(e.pointerId); } catch {}
      const x = e.clientX - padRect.left;
      const y = e.clientY - padRect.top;
      const real = mesa.temPressaoReal(e);
      const pIni = cfg.pressaoAtiva ? mesa.aplicarCurvaPressao(real ? e.pressure : 0.55, cfg.curvaPressao) : 0.55;
      padLastPressure = pIni;
      const suavizador = mesa.criarSuavizador(cfg.estabilizador);
      const p0 = suavizador.adicionar(x, y, pIni, e.timeStamp || performance.now());
      padStroke = {
        suavizador,
        lastT: e.timeStamp || performance.now(),
        lastX: x,
        lastY: y,
        points: [{ x: p0.x, y: p0.y, p: p0.p }]
      };
      padQueue = [];
      atualizarTelemetriaPad(pIni, real ? "sensor" : "velocidade");
    });

    padCanvas.addEventListener("pointermove", (e) => {
      if (!padStroke || !padRect) return;
      const mesa = obterMesa();
      const lista = typeof window !== "undefined" && window.InputCursorPT?.obterEventosCoalescidos
        ? window.InputCursorPT.obterEventosCoalescidos(e)
        : [e];
      for (let i = 0; i < lista.length; i++) {
        const ev = lista[i];
        padQueue.push({
          x: ev.clientX - padRect.left,
          y: ev.clientY - padRect.top,
          p: ev.pressure || 0.55,
          real: mesa.temPressaoReal(ev),
          t: ev.timeStamp || performance.now()
        });
      }
      if (!padRaf) padRaf = requestAnimationFrame(drenarScratchpad);
    });

    const encerrarPad = () => {
      if (padRaf) {
        cancelAnimationFrame(padRaf);
        padRaf = null;
      }
      if (padQueue.length > 0) drenarScratchpad();
      padStroke = null;
      padQueue = [];
    };

    padCanvas.addEventListener("pointerup", encerrarPad);
    padCanvas.addEventListener("pointercancel", encerrarPad);
  }

  // --------------------------------------------------------------------------
  // CAPTURA DE TECLAS EXPRESSAS (EXPRESS KEYS)
  // --------------------------------------------------------------------------

  function onKeyDownGravacao(e) {
    if (!aberto) return;
    if (gravandoKeyId) {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        gravandoKeyId = null;
        renderizarExpressKeys(obterMesa().obterConfig());
        return;
      }
      const mesa = obterMesa();
      const combo = mesa?.normalizarComboTecla(e);
      if (!combo) return; // ignora Shift/Ctrl/Alt sozinho
      const cfg = mesa.obterConfig();
      const alvo = cfg.expressKeys.find((k) => k.id === gravandoKeyId);
      if (alvo) {
        alvo.combo = combo;
        mesa.salvarConfig({ expressKeys: cfg.expressKeys });
      }
      gravandoKeyId = null;
      renderizarExpressKeys(mesa.obterConfig());
      return;
    }
    if (e.key === "Escape") {
      fechar();
    }
  }

  function init() {
    if (inicializado || typeof document === "undefined") return;
    const backdrop = document.getElementById("lousa-modal-mesa");
    if (!backdrop) return;
    inicializado = true;

    document.getElementById("mesa-btn-fechar")?.addEventListener("click", fechar);
    document.getElementById("mesa-btn-concluir")?.addEventListener("click", fechar);
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) fechar();
    });

    document.querySelectorAll("[data-mesa-aba]").forEach((btn) => {
      btn.addEventListener("click", () => alternarAba(btn.dataset.mesaAba));
    });

    document.getElementById("mesa-slider-estabilizador")?.addEventListener("input", (e) => {
      const v = Number(e.target.value) || 0;
      const lbl = document.getElementById("mesa-lbl-estabilizador");
      if (lbl) lbl.textContent = `${v}%`;
      obterMesa()?.salvarConfig({ estabilizador: v });
    });

    document.querySelectorAll("[data-mesa-curva]").forEach((btn) => {
      btn.addEventListener("click", () => {
        obterMesa()?.salvarConfig({ curvaPressao: btn.dataset.mesaCurva });
        sincronizarUI();
      });
    });

    document.getElementById("mesa-chk-pressao")?.addEventListener("change", (e) => {
      obterMesa()?.salvarConfig({ pressaoAtiva: Boolean(e.target.checked) });
    });
    document.getElementById("mesa-chk-vel-fallback")?.addEventListener("change", (e) => {
      obterMesa()?.salvarConfig({ pressaoPorVelocidade: Boolean(e.target.checked) });
    });
    document.getElementById("mesa-chk-opacidade")?.addEventListener("change", (e) => {
      obterMesa()?.salvarConfig({ dinamicaOpacidade: Boolean(e.target.checked) });
    });
    document.getElementById("mesa-chk-palm")?.addEventListener("change", (e) => {
      obterMesa()?.salvarConfig({ palmRejection: Boolean(e.target.checked) });
    });

    document.querySelectorAll("[data-mesa-cursor]").forEach((card) => {
      card.addEventListener("click", () => {
        obterMesa()?.salvarConfig({ estiloCursor: card.dataset.mesaCursor });
        sincronizarUI();
      });
    });

    const vincularBotaoCaneta = (elId, chave) => {
      document.getElementById(elId)?.addEventListener("change", (e) => {
        const mesa = obterMesa();
        if (!mesa) return;
        const bc = mesa.obterConfig().botoesCaneta;
        bc[chave] = e.target.value;
        mesa.salvarConfig({ botoesCaneta: bc });
      });
    };
    vincularBotaoCaneta("mesa-sel-barrel1", "barrel1");
    vincularBotaoCaneta("mesa-sel-barrel2", "barrel2");
    vincularBotaoCaneta("mesa-sel-eraser-tip", "eraserTip");

    document.getElementById("mesa-btn-add-ek")?.addEventListener("click", () => {
      const mesa = obterMesa();
      if (!mesa) return;
      const cfg = mesa.obterConfig();
      const novoId = `ek_${Date.now().toString(36)}`;
      cfg.expressKeys.push({ id: novoId, combo: "F13", acao: "undo" });
      mesa.salvarConfig({ expressKeys: cfg.expressKeys });
      gravandoKeyId = novoId;
      renderizarExpressKeys(mesa.obterConfig());
    });

    document.getElementById("mesa-btn-limpar-pad")?.addEventListener("click", limparScratchpad);

    document.getElementById("mesa-btn-restaurar")?.addEventListener("click", () => {
      gravandoKeyId = null;
      obterMesa()?.restaurarPadroes();
      sincronizarUI();
    });

    vincularScratchpad();
    window.addEventListener("keydown", onKeyDownGravacao, true);
  }

  function abrir(abaInicial = "traco") {
    init();
    const backdrop = document.getElementById("lousa-modal-mesa");
    if (!backdrop) return;
    aberto = true;
    gravandoKeyId = null;
    backdrop.hidden = false;
    sincronizarUI();
    alternarAba(abaInicial);
  }

  function fechar() {
    const backdrop = document.getElementById("lousa-modal-mesa");
    if (backdrop) backdrop.hidden = true;
    aberto = false;
    gravandoKeyId = null;
  }

  return {
    init,
    abrir,
    fechar,
    estaAberto: () => aberto
  };
})();

if (typeof window !== "undefined") {
  window.MesaConfigModalPT = MesaConfigModalPT;
}
