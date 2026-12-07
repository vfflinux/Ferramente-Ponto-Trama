// ==========================================================================
// PONTO & TRAMA — A LOUSA
// Espaço visual infinito: Moodboard, Diagramas de Crochê (CYC) & Matriz Jacquard
// Renderização HTML5 Canvas 2D a 60 FPS + Pointer Events + Exportação Multi-formato
// ==========================================================================

const Lousa = (() => {
  const STORAGE_AVULSA = "ponto_trama_lousa_avulsa_v1";
  const MAX_HISTORY = 80; // >= 50 ações (RF04)
  const MIN_ZOOM = 0.1;   // 10% (RF01)
  const MAX_ZOOM = 8.0;   // 800% (RF01)
  const MAX_IMG_W = 3840; // 4K limite (RN04)
  const MAX_IMG_H = 2160;

  // Catálogo padronizado de símbolos internacionais de crochê e tricô (RF10)
  const SIMBOLOS_CROCHE = LousaCanvas.SIMBOLOS_CROCHE;
  const SIMBOLOS_TRICO = LousaCanvas.SIMBOLOS_TRICO || [];
  const TODOS_SIMBOLOS_LOUSA = [...SIMBOLOS_CROCHE, ...SIMBOLOS_TRICO];

  const STICKY_COLORS = ["#fff3a1", "#ffd1dc", "#c7e9ff", "#c8f7c5", "#e2d4ff"];

  // Estado principal da Lousa (RNF06: JSON modular)
  let state = criarEstadoPadrao();
  let initialized = false;
  let canvas = null;
  let ctx = null;
  let activeCanvas = null;
  let activeCtx = null;
  let cachedCanvasRect = null;
  let minimapCanvas = null;
  let minimapCtx = null;
  let dpr = 1;
  let needsRender = true;
  let rafId = null;
  let strokeRafId = null;
  let strokeInputQueue = [];
  let activeStroke = null;
  let expressHoldState = null; // { combo, acao, prevTool }
  let penQuickPaletteIndex = 0;
  const PEN_QUICK_PALETTE = ["#f7f4eb", "#ff7eb6", "#7aa2f7", "#3dd68c", "#f6c945", "#ff6b6b", "#c084fc", "#16264d"];

  // Ferramenta e seleção
  let activeTool = "select";
  let selectedIds = new Set();
  let editingTextId = null;
  let cropTargetId = null;

  // Opções ativas de ferramentas
  const toolOpts = {
    penType: "fineliner", // fineliner | pencil | highlighter | calligraphy | watercolor | chalk
    penTexture: "smooth", // smooth | graphite | rough_paper | charcoal
    penColor: "#f7f4eb",
    penWidth: 4,
    penOpacity: 1,
    penHighlighter: false,
    penPressure: true,
    penRightAction: "pan", // pan | eraser | eyedropper
    eraserSize: 20, // diâmetro em px de tela
    eraserMode: "partial", // partial | stroke | object
    shapeType: "rect",
    shapeFill: "rgba(122, 162, 247, 0.22)",
    shapeStroke: "#7aa2f7",
    shapeStrokeWidth: 2.5,
    crochetSymbol: "pa",
    crochetColor: "#f7f4eb",
    matrixSubTool: "pencil", // pencil | eraser | bucket | eyedropper
    matrixColor: "#f6c945",
    matrixSymH: false,
    matrixSymV: false,
    stickyColor: "#fff3a1",
    textColor: "#f7f4eb",
    swatchColor: "#ff7eb6"
  };

  // Histórico (Undo/Redo)
  let toastTimer = null;

  // Interação de ponteiro / gestos
  const activePointers = new Map();
  let stylusActiveUntil = 0;
  let lastPenEventAt = 0;
  let lastPenPressure = 0.5;
  let lastPenTiltX = 0;
  let lastPenTiltY = 0;
  let pointerInsideCanvas = false;
  let hoverPenScreen = null;
  let hoverEraserScreen = null;
  let tabletDetected = false;
  let interaction = null; // { mode, startWorld, startScreen, ... }
  let smartGuides = [];   // [{ type: 'v'|'h', pos: number }]
  let spacePressed = false;
  let shiftPressed = false;
  let clipboardNodes = [];

  function obterConfigMesa() {
    if (typeof window !== "undefined" && window.MesaDigitalizadoraPT?.obterConfig) {
      return window.MesaDigitalizadoraPT.obterConfig();
    }
    return {
      estabilizador: 35,
      curvaPressao: "linear",
      pressaoAtiva: true,
      pressaoPorVelocidade: true,
      dinamicaOpacidade: false,
      palmRejection: true,
      estiloCursor: "circulo",
      botoesCaneta: { barrel1: "pan_hold", barrel2: "eraser_hold", eraserTip: "eraser_hold" },
      expressKeys: []
    };
  }

  function obterCursorPadraoFerramenta() {
    if (spacePressed || activeTool === "pan" || expressHoldState?.acao === "pan_hold") return "grab";
    if (["pen", "shape", "matrix", "text", "sticky", "swatch", "crochet"].includes(activeTool)) {
      return "crosshair";
    }
    return "default";
  }

  function sincronizarCursorCanvas(forcarCursor = null) {
    if (!canvas) return;
    const cfgMesa = obterConfigMesa();
    const emBorrachaAtiva =
      pointerInsideCanvas &&
      (activeTool === "eraser" || interaction?.mode === "erase" || expressHoldState?.acao === "eraser_hold");
    const usaOverlayPrecisao =
      pointerInsideCanvas &&
      cfgMesa.estiloCursor !== "nativo" &&
      (emBorrachaAtiva || activeTool === "pen" || activeTool === "matrix");

    canvas.classList.toggle("modo-borracha", emBorrachaAtiva || usaOverlayPrecisao);
    canvas.style.cursor = forcarCursor || (emBorrachaAtiva || usaOverlayPrecisao ? "none" : obterCursorPadraoFerramenta());

    // Sincroniza cursor de software contextual (GPU translate3d) — baixa latência no Linux/Web/Desktop
    if (typeof window !== "undefined" && window.InputCursorPT?.definirContextoCanvas) {
      const m = obterMetricasCanvas(false);
      const fatorCss = m && m.scaleX > 0 ? 1 / m.scaleX : 1;
      let ctxCursor;
      if (emBorrachaAtiva || activeTool === "eraser") {
        ctxCursor = {
          mode: "eraser",
          sizePx: Math.max(8, toolOpts.eraserSize * fatorCss),
          dashed: toolOpts.eraserMode === "object",
          active: interaction?.mode === "erase"
        };
      } else if (forcarCursor === "grabbing" || interaction?.mode === "pan") {
        ctxCursor = { mode: "grabbing" };
      } else if (spacePressed || activeTool === "pan" || expressHoldState?.acao === "pan_hold") {
        ctxCursor = { mode: "pan" };
      } else if (activeTool === "pen" || activeTool === "matrix") {
        const penTypeAtivo = toolOpts.penType || (toolOpts.penHighlighter ? "highlighter" : "fineliner");
        const baseDiam = typeof window !== "undefined" && window.LousaPinceis?.calcularDiametroVisualCursor
          ? window.LousaPinceis.calcularDiametroVisualCursor(penTypeAtivo, toolOpts.penWidth)
          : (toolOpts.penHighlighter ? Math.max(14, toolOpts.penWidth * 3) : toolOpts.penWidth);
        ctxCursor = {
          mode: cfgMesa.estiloCursor === "mira" ? "crosshair" : "brush",
          sizePx: Math.max(6, baseDiam * state.camera.zoom * fatorCss),
          color: toolOpts.penColor
        };
      } else if (["shape", "text", "sticky", "swatch", "crochet"].includes(activeTool)) {
        ctxCursor = { mode: "crosshair" };
      } else {
        ctxCursor = { mode: "arrow" };
      }
      window.InputCursorPT.definirContextoCanvas("lousa-canvas", ctxCursor);
    }
  }

  function resolverTipoPonteiro(e) {
    if (typeof window !== "undefined" && window.InputCursorPT?.resolverTipoPonteiro) {
      return window.InputCursorPT.resolverTipoPonteiro(e);
    }
    return e?.pointerType || "mouse";
  }

  function normalizarPressaoCaneta(e, anterior = null) {
    if (typeof window !== "undefined" && window.InputCursorPT?.normalizarPressao) {
      return window.InputCursorPT.normalizarPressao(e, anterior);
    }
    if (!e || e.pointerType !== "pen") return 0.5;
    const raw = (typeof e.pressure === "number" && Number.isFinite(e.pressure) && e.pressure > 0)
      ? clamp(e.pressure, 0.05, 1)
      : 0.5;
    if (typeof anterior === "number" && Number.isFinite(anterior)) {
      return clamp(anterior * 0.65 + raw * 0.35, 0.05, 1);
    }
    return raw;
  }

  function ehEventoMouseSinteticoDuplicado(e) {
    if (typeof window !== "undefined" && window.InputCursorPT?.ehMouseSinteticoDuplicado) {
      return window.InputCursorPT.ehMouseSinteticoDuplicado(e);
    }
    if (!e || e.pointerType !== "mouse") return false;
    return Date.now() - lastPenEventAt < 80 || Boolean(e.sourceCapabilities?.firesTouchEvents);
  }

  function resetarEstadoPonteiro(e = null) {
    if (e && e.pointerId !== undefined) {
      activePointers.delete(e.pointerId);
      try { canvas?.releasePointerCapture?.(e.pointerId); } catch {}
      if (interaction?.mode === "drawPen" && activeStroke?.pointerId !== undefined && e.pointerId !== activeStroke.pointerId) {
        return;
      }
    } else {
      activePointers.clear();
    }
    if (strokeRafId) {
      cancelAnimationFrame(strokeRafId);
      strokeRafId = null;
    }
    strokeInputQueue = [];
    if (activeStroke) {
      limparCanvasAtivo();
      activeStroke = null;
    }
    smartGuides = [];
    interaction = null;
    if (!pointerInsideCanvas) {
      hoverPenScreen = null;
      hoverEraserScreen = null;
    } else if (activeTool !== "eraser") {
      hoverEraserScreen = null;
    }
    sincronizarCursorCanvas();
    solicitarRender();
  }

  // --------------------------------------------------------------------------
  // ESTADO PADRÃO E UTILITÁRIOS
  // --------------------------------------------------------------------------
  function criarEstadoPadrao() {
    return {
      version: 1,
      camera: { x: 0, y: 0, zoom: 1 },
      backgroundTexture: "liso", // liso | algodao | kraft | linho
      grid: {
        mode: "dots", // dots | square | gauge | none
        size: 32,
        snap: true,
        gauge: { pontos: 18, carreiras: 22, larguraCm: 10, alturaCm: 10 }
      },
      guides: {
        h: { enabled: false, y: 0, locked: false },
        v: { enabled: false, x: 0, locked: false }
      },
      nodes: []
    };
  }

  function gerarId(prefix = "n") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function mostrarToast(msg, opts = {}) {
    const el = document.getElementById("lousa-toast");
    if (!el) return;
    el.innerHTML = "";
    el.classList.remove("com-acao");
    const span = document.createElement("span");
    span.textContent = msg;
    el.appendChild(span);
    if (opts && opts.acaoLabel && typeof opts.onAcao === "function") {
      el.classList.add("com-acao");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "lousa-toast-btn";
      btn.textContent = opts.acaoLabel;
      btn.addEventListener("click", () => {
        clearTimeout(toastTimer);
        el.classList.remove("visivel", "com-acao");
        opts.onAcao();
      });
      el.appendChild(btn);
    }
    el.classList.add("visivel");
    clearTimeout(toastTimer);
    const duracao = Number(opts?.duracao) > 0 ? Number(opts.duracao) : 2400;
    toastTimer = setTimeout(() => el.classList.remove("visivel", "com-acao"), duracao);
  }

  function obterProjetoAtivoSafe() {
    if (typeof ProjetoContexto !== "undefined" && typeof ProjetoContexto.obterProjetoAtivo === "function") {
      return ProjetoContexto.obterProjetoAtivo();
    }
    return null;
  }

  function atualizarBadgeProjeto() {
    const badge = document.getElementById("lousa-badge-projeto");
    if (!badge) return;
    const proj = obterProjetoAtivoSafe();
    badge.textContent = proj && proj.nome ? proj.nome : "Lousa Avulsa";
  }

  function irParaFerramentaSistema(chave) {
    if (typeof BarraLateral !== "undefined" && typeof BarraLateral.irPara === "function") {
      BarraLateral.irPara(chave);
      return;
    }
    document.querySelector(`.botaoFerramenta[data-ferramenta="${chave}"]`)?.click();
  }

  async function atualizarListaRapidaProjetos() {
    const listaEl = document.getElementById("lousa-lista-projetos-rapida");
    if (!listaEl || typeof BancoDadosPT === "undefined" || typeof BancoDadosPT.listar !== "function") return;
    try {
      const projetos = await BancoDadosPT.listar("projetos");
      const ativo = obterProjetoAtivoSafe();
      const ativoId = ativo?.id ? String(ativo.id) : "";
      let html = `<button type="button" class="lousa-proj-item ${!ativoId ? "ativo" : ""}" data-proj-id="">Lousa Avulsa (sem projeto)</button>`;
      for (const p of (projetos || []).filter((x) => !x.arquivado).slice(0, 12)) {
        const ehAtivo = ativoId && String(p.id) === ativoId;
        html += `<button type="button" class="lousa-proj-item ${ehAtivo ? "ativo" : ""}" data-proj-id="${p.id}">${String(p.nome || "Sem nome").replace(/</g, "&lt;")}</button>`;
      }
      listaEl.innerHTML = html;
      listaEl.querySelectorAll("[data-proj-id]").forEach((btn) => {
        btn.addEventListener("click", async () => {
          const pid = btn.dataset.projId;
          document.getElementById("lousa-menu-projeto").hidden = true;
          if (!pid) {
            if (typeof ProjetoContexto !== "undefined" && typeof ProjetoContexto.guardarProjeto === "function") {
              await ProjetoContexto.guardarProjeto({ origem: "lousa-seletor" });
            }
            carregarDoProjetoOuLocal();
            return;
          }
          const alvo = (projetos || []).find((x) => String(x.id) === String(pid));
          if (alvo && typeof ProjetoContexto !== "undefined" && typeof ProjetoContexto.retirarProjeto === "function") {
            await ProjetoContexto.retirarProjeto(alvo, { origem: "lousa-seletor" });
            carregarDoProjetoOuLocal();
            mostrarToast(`Projeto "${alvo.nome}" carregado na Lousa`);
          }
        });
      });
    } catch {
      // ignora
    }
  }

  async function popularSelectBancoAmostras() {
    const sel = document.getElementById("lousa-gauge-banco-select");
    if (!sel || typeof BancoDadosPT === "undefined" || typeof BancoDadosPT.listar !== "function") return;
    try {
      const amostras = await BancoDadosPT.listar("banco_amostras");
      sel.innerHTML = `<option value="">— Selecionar amostra salva —</option>` +
        (amostras || []).map((a) => `<option value="${a.id}" data-pts="${a.pontos}" data-carr="${a.carreiras}" data-larg="${a.largura_cm}" data-alt="${a.altura_cm}">${String(a.nome || "Amostra").replace(/</g, "&lt;")} (${a.pontos}×${a.carreiras})</option>`).join("");
    } catch {
      // ignora
    }
  }


  const historicoMgr = LousaHistorico.criarGerenciador({
    getState: () => state,
    setState: (novo) => { state = novo; },
    getCanvasCtx: () => ({ canvas, ctx }),
    selectedIds,
    criarEstadoPadrao,
    cloneJson,
    obterProjetoAtivoSafe,
    atualizarBadgeProjeto,
    sincronizarControlesTopo: (...a) => sincronizarControlesTopo(...a),
    atualizarInspetor: (...a) => atualizarInspetor(...a),
    solicitarRender: (...a) => solicitarRender(...a),
    mostrarToast
  });

  const {
    atualizarBotoesHistorico,
    registrarHistorico,
    desfazer,
    refazer,
    agendarSalvamento,
    salvarAgora,
    carregarEstado,
    flushParaProjeto,
    executarLimpezaTotalLousa,
    limparDoProjeto,
    carregarDoProjetoOuLocal
  } = historicoMgr;

  function abrirModalLimparLousa() {
    const dlg = document.getElementById("lousa-modal-limpar");
    if (dlg && typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
      return;
    }
    if (confirm("Limpar todos os elementos desta lousa?")) {
      executarLimpezaTotalLousa();
    }
  }
  // --------------------------------------------------------------------------
  // COORDENADAS, GRADE & SNAP (RF01, RF02, RF03, RN02)
  // Pipeline único 1:1: clientX/Y -> getBoundingClientRect + DPR/Escala CSS -> Câmera
  // --------------------------------------------------------------------------
  function invalidarCanvasRectCache() {
    cachedCanvasRect = null;
  }

  function atualizarCanvasRectCache() {
    if (!canvas) return null;
    cachedCanvasRect = canvas.getBoundingClientRect();
    return cachedCanvasRect;
  }

  function obterMetricasCanvas(forcarRect = false, rectForcado = null) {
    if (!canvas) return null;
    const rect = rectForcado || (forcarRect ? atualizarCanvasRectCache() : (cachedCanvasRect || atualizarCanvasRectCache()));
    if (!rect || rect.width <= 0 || rect.height <= 0) return null;
    const dprAtual = Math.max(0.5, dpr || 1);
    const viewW = canvas.width > 0 ? canvas.width / dprAtual : (canvas.clientWidth || rect.width);
    const viewH = canvas.height > 0 ? canvas.height / dprAtual : (canvas.clientHeight || rect.height);
    const scaleX = viewW / rect.width;
    const scaleY = viewH / rect.height;
    return { rect, viewW, viewH, scaleX, scaleY, dpr: dprAtual };
  }

  function clientToCanvas(clientX, clientY, rectForcado = null) {
    const m = obterMetricasCanvas(false, rectForcado);
    if (!m) return { x: 0, y: 0 };
    return {
      x: (clientX - m.rect.left) * m.scaleX,
      y: (clientY - m.rect.top) * m.scaleY
    };
  }

  function canvasToWorld(sx, sy) {
    return {
      x: (sx - state.camera.x) / state.camera.zoom,
      y: (sy - state.camera.y) / state.camera.zoom
    };
  }

  /**
   * Função única e centralizada: converte coordenadas de viewport (clientX, clientY)
   * para coordenadas do mundo da Lousa, considerando bounding rect, DPR, escala CSS
   * (ex.: zoom de acessibilidade em `main`) e transformações de câmera (Pan & Zoom).
   */
  function screenToWorld(clientX, clientY, rectForcado = null) {
    const local = clientToCanvas(clientX, clientY, rectForcado);
    return canvasToWorld(local.x, local.y);
  }

  function worldToScreen(wx, wy) {
    return {
      x: wx * state.camera.zoom + state.camera.x,
      y: wy * state.camera.zoom + state.camera.y
    };
  }

  function obterDimensoesCelulaGrade() {
    const base = state.grid.size || 32;
    if (state.grid.mode === "gauge") {
      const g = state.grid.gauge || { pontos: 18, carreiras: 22, larguraCm: 10, alturaCm: 10 };
      const pPorCm = Math.max(0.1, Number(g.pontos) / Math.max(0.1, Number(g.larguraCm)));
      const cPorCm = Math.max(0.1, Number(g.carreiras) / Math.max(0.1, Number(g.alturaCm)));
      // Largura do ponto = 1 / pPorCm, Altura da carreira = 1 / cPorCm
      const ratio = pPorCm / cPorCm; // altura/largura relativa
      return {
        cw: base,
        ch: clamp(base * ratio, 10, 120)
      };
    }
    return { cw: base, ch: base };
  }

  function snapValor(val, step) {
    if (!state.grid.snap || state.grid.mode === "none") return val;
    return Math.round(val / step) * step;
  }

  function atualizarZoomHUD() {
    const el = document.getElementById("lousa-zoom-reset");
    if (el) el.textContent = `${Math.round(state.camera.zoom * 100)}%`;
  }

  function aplicarZoom(novoZoom, cx, cy) {
    const z = clamp(novoZoom, MIN_ZOOM, MAX_ZOOM);
    if (cx === undefined || cy === undefined) {
      cx = canvas ? canvas.clientWidth / 2 : 400;
      cy = canvas ? canvas.clientHeight / 2 : 300;
    }
    const worldAntes = canvasToWorld(cx, cy);
    state.camera.zoom = z;
    state.camera.x = cx - worldAntes.x * z;
    state.camera.y = cy - worldAntes.y * z;
    atualizarZoomHUD();
    sincronizarCursorCanvas();
    agendarSalvamento();
    solicitarRender();
  }

  function ajustarATela() {
    if (!canvas) return;
    if (state.nodes.length === 0) {
      state.camera = { x: canvas.clientWidth / 2, y: canvas.clientHeight / 2, zoom: 1 };
      atualizarZoomHUD();
      solicitarRender();
      return;
    }
    const b = calcularBoundsTodos();
    const pad = 60;
    const bw = Math.max(100, b.maxX - b.minX);
    const bh = Math.max(100, b.maxY - b.minY);
    const zx = (canvas.clientWidth - pad * 2) / bw;
    const zy = (canvas.clientHeight - pad * 2) / bh;
    const z = clamp(Math.min(zx, zy), MIN_ZOOM, 2.0);
    state.camera.zoom = z;
    state.camera.x = canvas.clientWidth / 2 - ((b.minX + b.maxX) / 2) * z;
    state.camera.y = canvas.clientHeight / 2 - ((b.minY + b.maxY) / 2) * z;
    atualizarZoomHUD();
    solicitarRender();
  }

  // --------------------------------------------------------------------------
  // GEOMETRIA DOS NÓS, HIT-TEST E ANCORAGEM (RF07, RF08, RF09)
  // --------------------------------------------------------------------------
  function obterBoundsNode(n) {
    if (n.type === "line" || n.type === "arrow") {
      const minX = Math.min(n.x, n.x2);
      const minY = Math.min(n.y, n.y2);
      const maxX = Math.max(n.x, n.x2);
      const maxY = Math.max(n.y, n.y2);
      return { x: minX, y: minY, w: Math.max(8, maxX - minX), h: Math.max(8, maxY - minY) };
    }
    const w = n.width || 40;
    const h = n.height || 40;
    const rot = n.rotation || 0;
    if (!rot) {
      return { x: n.x, y: n.y, w, h };
    }
    const cx = n.x + w / 2;
    const cy = n.y + h / 2;
    const cos = Math.abs(Math.cos(rot));
    const sin = Math.abs(Math.sin(rot));
    const bw = w * cos + h * sin;
    const bh = w * sin + h * cos;
    return { x: cx - bw / 2, y: cy - bh / 2, w: bw, h: bh };
  }

  function calcularBoundsLista(lista) {
    if (!lista || lista.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of lista) {
      const b = obterBoundsNode(n);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    if (!isFinite(minX)) return null;
    return { x: minX, y: minY, w: Math.max(12, maxX - minX), h: Math.max(12, maxY - minY), minX, minY, maxX, maxY };
  }

  function calcularBoundsTodos() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of state.nodes) {
      const b = obterBoundsNode(n);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.w);
      maxY = Math.max(maxY, b.y + b.h);
    }
    if (!isFinite(minX)) return { minX: -300, minY: -200, maxX: 300, maxY: 200 };
    return { minX, minY, maxX, maxY };
  }

  function pontoNoNode(wx, wy, n) {
    if (n.type === "line" || n.type === "arrow") {
      const dist = distPontoSegmento(wx, wy, n.x, n.y, n.x2, n.y2);
      return dist <= 10 / state.camera.zoom;
    }
    const cx = n.x + (n.width || 40) / 2;
    const cy = n.y + (n.height || 40) / 2;
    const ang = -(n.rotation || 0);
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const dx = wx - cx;
    const dy = wy - cy;
    const lx = dx * cos - dy * sin + (n.width || 40) / 2;
    const ly = dx * sin + dy * cos + (n.height || 40) / 2;
    const tol = 6 / state.camera.zoom;
    return lx >= -tol && lx <= (n.width || 40) + tol && ly >= -tol && ly <= (n.height || 40) + tol;
  }

  function distPontoSegmento(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  function encontrarNodeEm(wx, wy) {
    const ordenados = [...state.nodes].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    for (let i = ordenados.length - 1; i >= 0; i--) {
      if (pontoNoNode(wx, wy, ordenados[i])) return ordenados[i];
    }
    return null;
  }

  function selecionarNode(node, additive = false) {
    if (!additive) selectedIds.clear();
    if (!node) return;
    if (node.groupId) {
      const idsGrupo = state.nodes.filter((n) => n.groupId === node.groupId).map((n) => n.id);
      if (additive && idsGrupo.every((id) => selectedIds.has(id))) {
        idsGrupo.forEach((id) => selectedIds.delete(id));
      } else {
        idsGrupo.forEach((id) => selectedIds.add(id));
      }
    } else if (additive && selectedIds.has(node.id)) {
      selectedIds.delete(node.id);
    } else {
      selectedIds.add(node.id);
    }
  }

  function selecionarTodos() {
    if (state.nodes.length === 0) return;
    selectedIds.clear();
    for (const n of state.nodes) {
      selectedIds.add(n.id);
    }
    atualizarInspetor();
    solicitarRender();
    mostrarToast(`${selectedIds.size} ${selectedIds.size === 1 ? "item selecionado" : "itens selecionados"}`);
  }

  function alinharSelecionados(modo) {
    const sel = obterSelecionados().filter((n) => !n.locked);
    if (sel.length < 2) return;
    const gb = calcularBoundsLista(sel);
    if (!gb) return;
    registrarHistorico();

    if (modo === "dist-h" || modo === "dist-v") {
      if (sel.length < 3) {
        mostrarToast("Selecione pelo menos 3 itens para distribuir");
        return;
      }
      const itens = sel.map((n) => ({ n, b: obterBoundsNode(n) }));
      if (modo === "dist-h") {
        itens.sort((a, b) => (a.b.x + a.b.w / 2) - (b.b.x + b.b.w / 2));
        const somaLarg = itens.reduce((acc, it) => acc + it.b.w, 0);
        const vaoTotal = (gb.maxX - gb.minX) - somaLarg;
        const gap = vaoTotal / (itens.length - 1);
        let cursor = gb.minX;
        for (const it of itens) {
          const dx = cursor - it.b.x;
          it.n.x += dx;
          if (it.n.x2 !== undefined) it.n.x2 += dx;
          atualizarAncorasConectadas(it.n.id);
          cursor += it.b.w + gap;
        }
      } else {
        itens.sort((a, b) => (a.b.y + a.b.h / 2) - (b.b.y + b.b.h / 2));
        const somaAlt = itens.reduce((acc, it) => acc + it.b.h, 0);
        const vaoTotal = (gb.maxY - gb.minY) - somaAlt;
        const gap = vaoTotal / (itens.length - 1);
        let cursor = gb.minY;
        for (const it of itens) {
          const dy = cursor - it.b.y;
          it.n.y += dy;
          if (it.n.y2 !== undefined) it.n.y2 += dy;
          atualizarAncorasConectadas(it.n.id);
          cursor += it.b.h + gap;
        }
      }
    } else {
      for (const n of sel) {
        const b = obterBoundsNode(n);
        let dx = 0;
        let dy = 0;
        if (modo === "left") dx = gb.minX - b.x;
        else if (modo === "center-h") dx = (gb.minX + gb.w / 2) - (b.x + b.w / 2);
        else if (modo === "right") dx = gb.maxX - (b.x + b.w);
        else if (modo === "top") dy = gb.minY - b.y;
        else if (modo === "center-v") dy = (gb.minY + gb.h / 2) - (b.y + b.h / 2);
        else if (modo === "bottom") dy = gb.maxY - (b.y + b.h);

        if (dx !== 0 || dy !== 0) {
          n.x += dx;
          n.y += dy;
          if (n.x2 !== undefined) {
            n.x2 += dx;
            n.y2 += dy;
          }
          atualizarAncorasConectadas(n.id);
        }
      }
    }

    agendarSalvamento();
    solicitarRender();
  }

  function moverSelecionadosPorDelta(dx, dy) {
    const moviveis = obterSelecionados().filter((n) => !n.locked);
    if (moviveis.length === 0) return;
    registrarHistorico();
    for (const n of moviveis) {
      n.x += dx;
      n.y += dy;
      if (n.x2 !== undefined) {
        n.x2 += dx;
        n.y2 += dy;
      }
      atualizarAncorasConectadas(n.id);
    }
    agendarSalvamento();
    solicitarRender();
  }

  function obterSelecionados() {
    return state.nodes.filter((n) => selectedIds.has(n.id));
  }

  function normalizarZIndex() {
    state.nodes.sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
    state.nodes.forEach((n, idx) => { n.zIndex = idx + 1; });
  }

  function alterarZIndex(acao) {
    if (selectedIds.size === 0) return;
    registrarHistorico();
    normalizarZIndex();
    const sel = state.nodes.filter((n) => selectedIds.has(n.id));
    const rest = state.nodes.filter((n) => !selectedIds.has(n.id));
    if (acao === "front") {
      state.nodes = [...rest, ...sel];
    } else if (acao === "back") {
      state.nodes = [...sel, ...rest];
    } else if (acao === "forward") {
      for (let i = state.nodes.length - 2; i >= 0; i--) {
        if (selectedIds.has(state.nodes[i].id) && !selectedIds.has(state.nodes[i + 1].id)) {
          [state.nodes[i], state.nodes[i + 1]] = [state.nodes[i + 1], state.nodes[i]];
        }
      }
    } else if (acao === "backward") {
      for (let i = 1; i < state.nodes.length; i++) {
        if (selectedIds.has(state.nodes[i].id) && !selectedIds.has(state.nodes[i - 1].id)) {
          [state.nodes[i], state.nodes[i - 1]] = [state.nodes[i - 1], state.nodes[i]];
        }
      }
    }
    normalizarZIndex();
    solicitarRender();
  }

  function agruparSelecionados() {
    const sel = obterSelecionados();
    if (sel.length < 2) return;
    registrarHistorico();
    const gid = gerarId("grp");
    sel.forEach((n) => { n.groupId = gid; });
    mostrarToast(`${sel.length} itens agrupados`);
    atualizarInspetor();
    solicitarRender();
  }

  function desagruparSelecionados() {
    const sel = obterSelecionados();
    if (!sel.some((n) => n.groupId)) return;
    registrarHistorico();
    sel.forEach((n) => { delete n.groupId; });
    mostrarToast("Grupo desfeito");
    atualizarInspetor();
    solicitarRender();
  }

  function alternarTravaSelecionados() {
    const sel = obterSelecionados();
    if (sel.length === 0) return;
    registrarHistorico();
    const travar = !sel.every((n) => n.locked);
    sel.forEach((n) => { n.locked = travar; });
    mostrarToast(travar ? "Itens travados" : "Itens destravados");
    atualizarInspetor();
    solicitarRender();
  }

  function duplicarSelecionados() {
    const sel = obterSelecionados();
    if (sel.length === 0) return;
    registrarHistorico();
    const novos = [];
    const mapGrupos = new Map();
    selectedIds.clear();
    for (const n of sel) {
      const c = cloneJson(n);
      c.id = gerarId(c.type);
      c.x += 24;
      c.y += 24;
      if (c.x2 !== undefined) { c.x2 += 24; c.y2 += 24; }
      c.locked = false;
      if (c.groupId) {
        if (!mapGrupos.has(c.groupId)) mapGrupos.set(c.groupId, gerarId("grp"));
        c.groupId = mapGrupos.get(c.groupId);
      }
      c.zIndex = state.nodes.length + novos.length + 1;
      novos.push(c);
      selectedIds.add(c.id);
    }
    state.nodes.push(...novos);
    atualizarInspetor();
    solicitarRender();
  }

  function excluirSelecionados() {
    const sel = obterSelecionados().filter((n) => !n.locked);
    if (sel.length === 0) return;
    registrarHistorico();
    const delIds = new Set(sel.map((n) => n.id));
    state.nodes = state.nodes.filter((n) => !delIds.has(n.id));
    for (const id of delIds) selectedIds.delete(id);
    atualizarInspetor();
    solicitarRender();
  }

  // Atualiza setas/linhas ancoradas quando um objeto se move (RF07)
  function atualizarAncorasConectadas(movedId) {
    const target = state.nodes.find((n) => n.id === movedId);
    if (!target) return;
    const b = obterBoundsNode(target);
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    for (const n of state.nodes) {
      if (n.type === "line" || n.type === "arrow") {
        if (n.anchorStartId === movedId) {
          n.x = cx + (n.anchorStartOffX || 0);
          n.y = cy + (n.anchorStartOffY || 0);
        }
        if (n.anchorEndId === movedId) {
          n.x2 = cx + (n.anchorEndOffX || 0);
          n.y2 = cy + (n.anchorEndOffY || 0);
        }
      }
    }
  }

  function tentarAncorarPonto(wx, wy, excludeId) {
    for (let i = state.nodes.length - 1; i >= 0; i--) {
      const n = state.nodes[i];
      if (n.id === excludeId || n.type === "line" || n.type === "arrow" || n.type === "pen") continue;
      const b = obterBoundsNode(n);
      const pad = 16;
      if (wx >= b.x - pad && wx <= b.x + b.w + pad && wy >= b.y - pad && wy <= b.y + b.h + pad) {
        const cx = b.x + b.w / 2;
        const cy = b.y + b.h / 2;
        // Pontos de ancoragem: topo, direita, base, esquerda, centro
        const anchors = [
          { x: cx, y: b.y },
          { x: b.x + b.w, y: cy },
          { x: cx, y: b.y + b.h },
          { x: b.x, y: cy }
        ];
        let best = anchors[0];
        let bestD = Infinity;
        for (const a of anchors) {
          const d = Math.hypot(wx - a.x, wy - a.y);
          if (d < bestD) { bestD = d; best = a; }
        }
        return { nodeId: n.id, x: best.x, y: best.y, offX: best.x - cx, offY: best.y - cy };
      }
    }
    return null;
  }

  // --------------------------------------------------------------------------
  // ALÇAS DE SELEÇÃO (RESIZE & ROTAÇÃO, RN01)
  // --------------------------------------------------------------------------
  function obterAlcaEm(sx, sy, node) {
    if (!node || node.locked) return null;
    if (node.type === "line" || node.type === "arrow") {
      const p1 = worldToScreen(node.x, node.y);
      const p2 = worldToScreen(node.x2, node.y2);
      if (Math.hypot(sx - p1.x, sy - p1.y) <= 10) return "p1";
      if (Math.hypot(sx - p2.x, sy - p2.y) <= 10) return "p2";
      return null;
    }
    const w = node.width || 40;
    const h = node.height || 40;
    const cx = node.x + w / 2;
    const cy = node.y + h / 2;
    const sc = worldToScreen(cx, cy);
    const sw = w * state.camera.zoom;
    const sh = h * state.camera.zoom;
    const ang = -(node.rotation || 0);
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const dx = sx - sc.x;
    const dy = sy - sc.y;
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    // Alça de rotação acima do topo
    if (Math.hypot(lx, ly - (-sh / 2 - 22)) <= 10) return "rotate";
    const corners = [
      { id: "nw", x: -sw / 2, y: -sh / 2 },
      { id: "ne", x: sw / 2, y: -sh / 2 },
      { id: "se", x: sw / 2, y: sh / 2 },
      { id: "sw", x: -sw / 2, y: sh / 2 }
    ];
    for (const c of corners) {
      if (Math.hypot(lx - c.x, ly - c.y) <= 10) return c.id;
    }
    return null;
  }

  function obterAlcaGrupoEm(sx, sy, selNodes) {
    if (!selNodes || selNodes.length < 2) return null;
    if (selNodes.every((n) => n.locked)) return null;
    const gb = calcularBoundsLista(selNodes);
    if (!gb) return null;
    const p1 = worldToScreen(gb.minX, gb.minY);
    const p2 = worldToScreen(gb.maxX, gb.maxY);
    const pad = 6;
    const left = p1.x - pad;
    const top = p1.y - pad;
    const right = p2.x + pad;
    const bottom = p2.y + pad;
    const midX = (left + right) / 2;

    if (Math.hypot(sx - midX, sy - (top - 22)) <= 11) return "rotate";
    const corners = [
      { id: "nw", x: left, y: top },
      { id: "ne", x: right, y: top },
      { id: "se", x: right, y: bottom },
      { id: "sw", x: left, y: bottom }
    ];
    for (const c of corners) {
      if (Math.hypot(sx - c.x, sy - c.y) <= 10) return c.id;
    }
    return null;
  }

  function pontoNaCaixaGrupo(wx, wy, selNodes) {
    if (!selNodes || selNodes.length < 2) return false;
    const gb = calcularBoundsLista(selNodes);
    if (!gb) return false;
    const pad = 6 / Math.max(0.15, state.camera.zoom);
    return wx >= gb.minX - pad && wx <= gb.maxX + pad && wy >= gb.minY - pad && wy <= gb.maxY + pad;
  }

  // --------------------------------------------------------------------------
  // CRIAÇÃO DE ELEMENTOS (CROCHÊ, MANDALA, MATRIZ JACQUARD, NOTAS, IMAGENS, PALETA)
  // --------------------------------------------------------------------------
  function adicionarNode(nodeData, selecionar = true) {
    registrarHistorico();
    const n = {
      id: gerarId(nodeData.type),
      rotation: 0,
      locked: false,
      zIndex: state.nodes.length + 1,
      ...nodeData
    };
    state.nodes.push(n);
    if (selecionar) {
      selectedIds.clear();
      selectedIds.add(n.id);
    }
    atualizarInspetor();
    solicitarRender();
    return n;
  }

  function inserirSimboloCroche(simboloId, wx, wy) {
    const def = TODOS_SIMBOLOS_LOUSA.find((s) => s.id === simboloId) || SIMBOLOS_CROCHE[0];
    const escala = 1.6;
    const w = def.w * escala;
    const h = def.h * escala;
    const center = wx !== undefined ? { x: wx, y: wy } : canvasToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
    return adicionarNode({
      type: "crochet",
      symbolId: def.id,
      x: snapValor(center.x - w / 2, state.grid.size),
      y: snapValor(center.y - h / 2, state.grid.size),
      width: w,
      height: h,
      styles: { color: toolOpts.crochetColor, strokeWidth: 2.2 },
      meta: { sigla: def.sigla, nome: def.nome, aspectRatio: w / h }
    });
  }

  // RF12 - Disposição Circular (Mandalas / Gráficos Redondos)
  function gerarDisposicaoCircular({ symbolId, count, radius, startDeg, endDeg, autoRotate }) {
    const def = TODOS_SIMBOLOS_LOUSA.find((s) => s.id === symbolId) || SIMBOLOS_CROCHE[4];
    const center = canvasToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
    const escala = 1.4;
    const w = def.w * escala;
    const h = def.h * escala;
    const nCount = clamp(parseInt(count, 10) || 12, 3, 120);
    const rad = clamp(Number(radius) || 120, 20, 1200);
    const a0 = (Number(startDeg) || 0) * (Math.PI / 180);
    const a1 = (Number(endDeg) || 360) * (Math.PI / 180);
    const span = a1 - a0;
    const fullCircle = Math.abs(Math.abs(span) - Math.PI * 2) < 0.01;
    const step = fullCircle ? span / nCount : span / Math.max(1, nCount - 1);

    registrarHistorico();
    const gid = gerarId("mandala");
    selectedIds.clear();
    for (let i = 0; i < nCount; i++) {
      const ang = a0 + step * i;
      const cx = center.x + Math.cos(ang) * rad;
      const cy = center.y + Math.sin(ang) * rad;
      const node = {
        id: gerarId("crochet"),
        type: "crochet",
        symbolId: def.id,
        x: cx - w / 2,
        y: cy - h / 2,
        width: w,
        height: h,
        rotation: autoRotate ? ang + Math.PI / 2 : 0,
        locked: false,
        groupId: gid,
        zIndex: state.nodes.length + 1,
        styles: { color: toolOpts.crochetColor, strokeWidth: 2.2 },
        meta: { sigla: def.sigla, nome: def.nome, aspectRatio: w / h }
      };
      state.nodes.push(node);
      selectedIds.add(node.id);
    }
    mostrarToast(`Disposição circular: ${nCount}× ${def.sigla}`);
    atualizarInspetor();
    solicitarRender();
  }

  // RF14 - Matriz Jacquard / Tapeçaria
  function inserirMatrizJacquard(cols = 20, rows = 20, wx, wy, customW, customH) {
    const c = clamp(parseInt(cols, 10) || 20, 2, 100);
    const r = clamp(parseInt(rows, 10) || 20, 2, 100);
    const cellW = customW ? Math.max(6, customW / c) : 16;
    const cellH = customH ? Math.max(6, customH / r) : 16;
    const w = c * cellW;
    const h = r * cellH;
    const center = wx !== undefined ? { x: wx, y: wy } : canvasToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
    return adicionarNode({
      type: "matrix",
      x: snapValor(center.x - w / 2, state.grid.size),
      y: snapValor(center.y - h / 2, state.grid.size),
      width: w,
      height: h,
      cols: c,
      rows: r,
      cells: {}, // sparse map "col,row" -> "#hex"
      styles: { bgColor: "rgba(15, 25, 68, 0.75)", gridColor: "rgba(247, 244, 235, 0.22)" }
    });
  }

  function pintarCelulaMatriz(node, wx, wy) {
    const cw = node.width / node.cols;
    const ch = node.height / node.rows;
    const col = Math.floor((wx - node.x) / cw);
    const row = Math.floor((wy - node.y) / ch);
    if (col < 0 || col >= node.cols || row < 0 || row >= node.rows) return false;

    if (toolOpts.matrixSubTool === "eyedropper") {
      const picked = node.cells[`${col},${row}`];
      if (picked) {
        toolOpts.matrixColor = picked;
        toolOpts.matrixSubTool = "pencil";
        atualizarInspetor();
        mostrarToast(`Cor capturada: ${picked}`);
      }
      return false;
    }

    if (toolOpts.matrixSubTool === "bucket") {
      const targetColor = node.cells[`${col},${row}`] || null;
      const newColor = toolOpts.matrixColor;
      if (targetColor === newColor) return false;
      const queue = [[col, row]];
      const visited = new Set();
      while (queue.length > 0) {
        const [cc, rr] = queue.shift();
        const k = `${cc},${rr}`;
        if (visited.has(k) || cc < 0 || cc >= node.cols || rr < 0 || rr >= node.rows) continue;
        if ((node.cells[k] || null) !== targetColor) continue;
        visited.add(k);
        node.cells[k] = newColor;
        queue.push([cc + 1, rr], [cc - 1, rr], [cc, rr + 1], [cc, rr - 1]);
      }
      solicitarRender();
      return true;
    }

    // Pencil ou Eraser + Simetria H/V (RF16)
    const pontos = [[col, row]];
    if (toolOpts.matrixSymH) pontos.push([node.cols - 1 - col, row]);
    if (toolOpts.matrixSymV) pontos.push([col, node.rows - 1 - row]);
    if (toolOpts.matrixSymH && toolOpts.matrixSymV) pontos.push([node.cols - 1 - col, node.rows - 1 - row]);

    let changed = false;
    for (const [pc, pr] of pontos) {
      const key = `${pc},${pr}`;
      if (toolOpts.matrixSubTool === "eraser") {
        if (node.cells[key]) { delete node.cells[key]; changed = true; }
      } else {
        if (node.cells[key] !== toolOpts.matrixColor) { node.cells[key] = toolOpts.matrixColor; changed = true; }
      }
    }
    if (changed) solicitarRender();
    return changed;
  }

  // RF17 - Sticky Notes & Caixas de Texto
  function inserirNotaOuTexto(isSticky, wx, wy) {
    const center = wx !== undefined ? { x: wx, y: wy } : canvasToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
    const w = isSticky ? 190 : 240;
    const h = isSticky ? 160 : 90;
    const node = adicionarNode({
      type: isSticky ? "sticky" : "text",
      x: center.x - w / 2,
      y: center.y - h / 2,
      width: w,
      height: h,
      text: isSticky ? "Carreira 12:\nAumento duplo nas pontas" : "Texto da Lousa",
      styles: {
        bgColor: isSticky ? toolOpts.stickyColor : "transparent",
        color: isSticky ? "#1b1f3b" : toolOpts.textColor,
        fontSize: isSticky ? 15 : 18,
        bold: false,
        italic: false,
        align: "left"
      }
    });
    abrirEditorTexto(node);
    return node;
  }

  function abrirEditorTexto(node) {
    if (!node || (node.type !== "text" && node.type !== "sticky")) return;
    editingTextId = node.id;
    const wrap = document.getElementById("lousa-text-editor-wrap");
    const ta = document.getElementById("lousa-text-editor");
    if (!wrap || !ta) return;
    const sc = worldToScreen(node.x, node.y);
    wrap.style.left = `${clamp(sc.x, 8, Math.max(8, canvas.clientWidth - 260))}px`;
    wrap.style.top = `${clamp(sc.y, 8, Math.max(8, canvas.clientHeight - 160))}px`;
    wrap.style.width = `${Math.max(220, node.width * state.camera.zoom)}px`;
    ta.value = node.text || "";
    ta.style.fontWeight = node.styles?.bold ? "bold" : "normal";
    ta.style.fontStyle = node.styles?.italic ? "italic" : "normal";
    wrap.hidden = false;
    setTimeout(() => { ta.focus(); ta.select(); }, 20);
  }

  function fecharEditorTexto(salvar = true) {
    const wrap = document.getElementById("lousa-text-editor-wrap");
    const ta = document.getElementById("lousa-text-editor");
    if (!wrap || wrap.hidden) return;
    if (salvar && editingTextId) {
      const node = state.nodes.find((n) => n.id === editingTextId);
      if (node && ta && node.text !== ta.value) {
        registrarHistorico();
        node.text = ta.value;
      }
    }
    editingTextId = null;
    wrap.hidden = true;
    solicitarRender();
  }

  // RF18 & RN04 - Importação de Mídia com compressão > 4K
  function processarArquivoImagem(file, wx, wy) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        let iw = img.naturalWidth || img.width;
        let ih = img.naturalHeight || img.height;
        let dataUrl = reader.result;

        // RN04: Redimensionar se > 4K
        if (iw > MAX_IMG_W || ih > MAX_IMG_H) {
          const ratio = Math.min(MAX_IMG_W / iw, MAX_IMG_H / ih);
          const nw = Math.round(iw * ratio);
          const nh = Math.round(ih * ratio);
          const off = document.createElement("canvas");
          off.width = nw;
          off.height = nh;
          off.getContext("2d").drawImage(img, 0, 0, nw, nh);
          dataUrl = off.toDataURL("image/jpeg", 0.88);
          iw = nw;
          ih = nh;
          mostrarToast("Imagem > 4K redimensionada automaticamente (RN04)");
        }

        const displayScale = Math.min(1, 360 / Math.max(iw, ih));
        const dw = Math.round(iw * displayScale);
        const dh = Math.round(ih * displayScale);
        const center = wx !== undefined ? { x: wx, y: wy } : canvasToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
        adicionarNode({
          type: "image",
          x: center.x - dw / 2,
          y: center.y - dh / 2,
          width: dw,
          height: dh,
          src: dataUrl,
          naturalWidth: iw,
          naturalHeight: ih,
          crop: { sx: 0, sy: 0, sw: iw, sh: ih }
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  // RF19 - Amostra de Cor / Fio (suporta card completo do inventário)
  function inserirAmostraCor({ hex, nome, marca, lote, tex, agulha, formato = "circle" }) {
    const center = canvasToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
    const ehCard = formato === "card" || Boolean(tex || agulha);
    const w = ehCard ? 196 : 90;
    const h = ehCard ? 104 : 110;
    return adicionarNode({
      type: "swatch",
      x: center.x - w / 2,
      y: center.y - h / 2,
      width: w,
      height: h,
      styles: { color: hex || "#ff7eb6", shape: ehCard ? "card" : formato },
      meta: {
        hex: hex || "#ff7eb6",
        nome: nome || "Fio Personalizado",
        marca: marca || "",
        lote: lote || "",
        tex: tex || "",
        agulha: agulha || ""
      }
    });
  }

  // --------------------------------------------------------------------------
  // RENDERIZAÇÃO CANVAS 2D (RNF01 / RNF02)
  // --------------------------------------------------------------------------

  const motorCanvas = LousaCanvas.criarMotorCanvas({
    getState: () => state,
    getView: () => ({
      canvas,
      ctx,
      activeCanvas,
      dpr,
      minimapCanvas,
      minimapCtx,
      selectedIds,
      smartGuides,
      interaction,
      hoverPenScreen,
      hoverEraserScreen,
      activeTool,
      toolOpts
    }),
    obterDimensoesCelulaGrade,
    canvasToWorld,
    screenToWorld,
    worldToScreen,
    invalidarRectCache: invalidarCanvasRectCache,
    obterBoundsNode,
    calcularBoundsLista,
    calcularBoundsTodos,
    obterSelecionados,
    solicitarRender: (...a) => solicitarRender(...a),
    gerarId,
    obterProjetoAtivoSafe,
    calcularResumoCores: (...a) => calcularResumoCores(...a)
  });

  const {
    renderizarCanvas,
    renderizarMinimap,
    tracoTocaCirculo,
    dividirTracoPelaBorracha,
    apagarCelulasMatriz,
    executarExportacao
  } = motorCanvas;

  function solicitarRender() {
    needsRender = true;
    if (!rafId) {
      rafId = requestAnimationFrame(renderLoop);
    }
  }

  function atualizarChipVoltarConteudo() {
    const btn = document.getElementById("lousa-btn-voltar-conteudo");
    if (!btn || !canvas) return;
    if (!Array.isArray(state.nodes) || state.nodes.length === 0 || canvas.clientWidth === 0 || canvas.clientHeight === 0) {
      btn.hidden = true;
      return;
    }
    const b = calcularBoundsTodos();
    const tl = canvasToWorld(0, 0);
    const br = canvasToWorld(canvas.clientWidth, canvas.clientHeight);
    const foraViewport = b.maxX < tl.x || b.minX > br.x || b.maxY < tl.y || b.minY > br.y;
    btn.hidden = !foraViewport;
  }

  function renderLoop() {
    rafId = null;
    if (needsRender) {
      needsRender = false;
      renderizarCanvas();
      renderizarMinimap();
      atualizarChipVoltarConteudo();
    }
  }
  // --------------------------------------------------------------------------
  // POINTER EVENTS (MOUSE, TOUCH 2 DEDOS, STYLUS PALM REJECTION) (RNF05)
  // --------------------------------------------------------------------------
  function getCanvasPos(e, rectForcado = null) {
    return clientToCanvas(e.clientX, e.clientY, rectForcado);
  }

  function sincronizarTamanhoCanvasAtivo() {
    if (!canvas || !activeCanvas) return;
    if (activeCanvas.width !== canvas.width || activeCanvas.height !== canvas.height) {
      activeCanvas.width = canvas.width;
      activeCanvas.height = canvas.height;
    }
  }

  function limparCanvasAtivo() {
    if (!activeCanvas || !activeCtx) return;
    activeCtx.save();
    activeCtx.setTransform(1, 0, 0, 1, 0, 0);
    activeCtx.clearRect(0, 0, activeCanvas.width, activeCanvas.height);
    activeCtx.restore();
  }

  function prepararTransformacaoCanvasAtivo() {
    if (!activeCanvas || !activeCtx) return false;
    activeCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    activeCtx.translate(state.camera.x, state.camera.y);
    activeCtx.scale(state.camera.zoom, state.camera.zoom);
    return true;
  }

  function desenharIncrementoTracoAtivo(st, idxInicio) {
    if (!activeCtx || !st || st.points.length === 0) return;
    const pts = st.points;
    const opts = st.styles;
    const mesa = typeof window !== "undefined" ? window.MesaDigitalizadoraPT : null;
    const pinceis = typeof window !== "undefined" ? window.LousaPinceis : null;
    const temaClaro = typeof document !== "undefined" && document.documentElement?.dataset?.temaBase === "claro";

    if (pinceis?.desenharIncrementoAtivo) {
      activeCtx.save();
      prepararTransformacaoCanvasAtivo();
      const incrementalOk = pinceis.desenharIncrementoAtivo(activeCtx, pts, opts, idxInicio, { temaClaro });
      activeCtx.restore();
      if (!incrementalOk) {
        limparCanvasAtivo();
        activeCtx.save();
        prepararTransformacaoCanvasAtivo();
        pinceis.desenharTraco(activeCtx, pts, opts, { temaClaro });
        activeCtx.restore();
      }
      return;
    }

    activeCtx.save();
    prepararTransformacaoCanvasAtivo();
    activeCtx.strokeStyle = opts.color;
    activeCtx.fillStyle = opts.color;
    activeCtx.globalAlpha = opts.opacity;
    activeCtx.lineCap = "round";
    activeCtx.lineJoin = "round";

    if (pts.length === 1 && idxInicio === 0) {
      const w = mesa
        ? mesa.calcularLarguraTraco(opts.strokeWidth, pts[0].p, opts.pressureSensitive)
        : opts.strokeWidth;
      if (opts.dinamicaOpacidade && mesa) {
        activeCtx.globalAlpha = mesa.calcularOpacidadeTraco(opts.opacity, pts[0].p, true);
      }
      activeCtx.beginPath();
      activeCtx.arc(pts[0].x, pts[0].y, w * 0.5, 0, Math.PI * 2);
      activeCtx.fill();
      activeCtx.restore();
      return;
    }

    if (opts.opacity < 0.99 || opts.dinamicaOpacidade) {
      activeCtx.restore();
      limparCanvasAtivo();
      activeCtx.save();
      prepararTransformacaoCanvasAtivo();
      if (mesa?.desenharTracoCompleto) {
        mesa.desenharTracoCompleto(activeCtx, pts, opts);
      }
      activeCtx.restore();
      return;
    }

    const de = Math.max(1, idxInicio);
    for (let i = de; i < pts.length; i++) {
      if (i === 1) {
        const pAvg = ((pts[0].p ?? 0.5) + (pts[1].p ?? 0.5)) * 0.5;
        activeCtx.lineWidth = mesa
          ? mesa.calcularLarguraTraco(opts.strokeWidth, pAvg, opts.pressureSensitive)
          : opts.strokeWidth;
        activeCtx.beginPath();
        activeCtx.moveTo(pts[0].x, pts[0].y);
        activeCtx.lineTo((pts[0].x + pts[1].x) * 0.5, (pts[0].y + pts[1].y) * 0.5);
        activeCtx.stroke();
      } else if (i >= 2 && mesa?.desenharSegmentoBezier) {
        mesa.desenharSegmentoBezier(
          activeCtx,
          pts[i - 2],
          pts[i - 1],
          pts[i],
          opts.strokeWidth,
          opts.pressureSensitive,
          opts.opacity,
          false
        );
      }
    }
    activeCtx.restore();
  }

  function processarFilaTracoAtivo() {
    strokeRafId = null;
    if (!activeStroke || strokeInputQueue.length === 0) return;

    const st = activeStroke;
    const mesa = typeof window !== "undefined" ? window.MesaDigitalizadoraPT : null;
    const cfg = obterConfigMesa();
    const minDist = st.isPen
      ? 0.9 / Math.max(0.25, state.camera.zoom)
      : 1.4 / Math.max(0.25, state.camera.zoom);

    const fila = strokeInputQueue;
    strokeInputQueue = [];
    const idxAntes = st.points.length;

    for (let i = 0; i < fila.length; i++) {
      const sample = fila[i];
      const last = st.points[st.points.length - 1];
      const dt = Math.max(1, sample.t - st.lastSampleTime);
      const distScreen = Math.hypot(sample.sx - st.lastSampleSx, sample.sy - st.lastSampleSy);
      const vel = distScreen / dt;

      let pressao = sample.p;
      if (st.styles.pressureSensitive) {
        if (!sample.hasRealPressure && cfg.pressaoPorVelocidade && mesa) {
          pressao = mesa.calcularPressaoPorVelocidade(vel, lastPenPressure);
        } else if (mesa) {
          pressao = mesa.aplicarCurvaPressao(pressao, cfg.curvaPressao);
        }
      }
      lastPenPressure = pressao;
      st.lastSampleTime = sample.t;
      st.lastSampleSx = sample.sx;
      st.lastSampleSy = sample.sy;

      const smooth = st.suavizador
        ? st.suavizador.adicionar(sample.wx, sample.wy, pressao, sample.t)
        : { x: sample.wx, y: sample.wy, p: pressao };

      if (!last || Math.hypot(smooth.x - last.x, smooth.y - last.y) >= minDist) {
        st.points.push({ x: smooth.x, y: smooth.y, p: smooth.p });
        st.minX = Math.min(st.minX, smooth.x);
        st.minY = Math.min(st.minY, smooth.y);
        st.maxX = Math.max(st.maxX, smooth.x);
        st.maxY = Math.max(st.maxY, smooth.y);
      }
    }

    if (st.points.length > idxAntes) {
      desenharIncrementoTracoAtivo(st, idxAntes);
    }
  }

  function agendarProcessamentoTracoAtivo() {
    if (!strokeRafId) {
      strokeRafId = requestAnimationFrame(processarFilaTracoAtivo);
    }
  }

  function consolidarTracoAtivo(posFinalScreen = null) {
    if (!activeStroke) return;
    if (strokeRafId) {
      cancelAnimationFrame(strokeRafId);
      strokeRafId = null;
    }
    if (strokeInputQueue.length > 0) {
      processarFilaTracoAtivo();
    }
    const st = activeStroke;
    if (posFinalScreen && st.suavizador) {
      const wEnd = canvasToWorld(posFinalScreen.x, posFinalScreen.y);
      const cauda = st.suavizador.finalizar(wEnd.x, wEnd.y, lastPenPressure);
      if (cauda) {
        st.points.push({ x: cauda.x, y: cauda.y, p: cauda.p });
        st.minX = Math.min(st.minX, cauda.x);
        st.minY = Math.min(st.minY, cauda.y);
        st.maxX = Math.max(st.maxX, cauda.x);
        st.maxY = Math.max(st.maxY, cauda.y);
      }
    }

    const minX = isFinite(st.minX) ? st.minX : st.startWorld.x;
    const minY = isFinite(st.minY) ? st.minY : st.startWorld.y;
    const maxX = isFinite(st.maxX) ? st.maxX : minX;
    const maxY = isFinite(st.maxY) ? st.maxY : minY;

    const node = {
      id: gerarId("pen"),
      type: "pen",
      x: minX,
      y: minY,
      width: Math.max(8, maxX - minX),
      height: Math.max(8, maxY - minY),
      points: st.points.map((p) => ({
        x: p.x - minX,
        y: p.y - minY,
        p: p.p
      })),
      rotation: 0,
      zIndex: state.nodes.length + 1,
      styles: { ...st.styles }
    };

    state.nodes.push(node);
    activeStroke = null;
    strokeInputQueue = [];
    limparCanvasAtivo();
    agendarSalvamento();
    solicitarRender();
  }

  function executarAcaoMesa(acao, contexto = {}) {
    switch (acao) {
      case "undo":
        desfazer();
        return true;
      case "redo":
        refazer();
        return true;
      case "toggle_pen_eraser":
        definirFerramenta(activeTool === "eraser" ? "pen" : "eraser");
        mostrarToast(activeTool === "eraser" ? "Borracha ativa" : "Caneta ativa");
        return true;
      case "zoom_in":
        aplicarZoom(state.camera.zoom * 1.22);
        return true;
      case "zoom_out":
        aplicarZoom(state.camera.zoom / 1.22);
        return true;
      case "clear_canvas":
        abrirModalLimparLousa();
        return true;
      case "brush_inc":
        if (activeTool === "eraser") {
          toolOpts.eraserSize = clamp(toolOpts.eraserSize + 4, 4, 120);
          mostrarToast(`Tamanho da borracha: ${toolOpts.eraserSize}px`);
        } else {
          toolOpts.penWidth = clamp(toolOpts.penWidth + 1, 1, 40);
          mostrarToast(`Espessura do pincel: ${toolOpts.penWidth}px`);
        }
        atualizarInspetor();
        sincronizarCursorCanvas();
        return true;
      case "brush_dec":
        if (activeTool === "eraser") {
          toolOpts.eraserSize = clamp(toolOpts.eraserSize - 4, 4, 120);
          mostrarToast(`Tamanho da borracha: ${toolOpts.eraserSize}px`);
        } else {
          toolOpts.penWidth = clamp(toolOpts.penWidth - 1, 1, 40);
          mostrarToast(`Espessura do pincel: ${toolOpts.penWidth}px`);
        }
        atualizarInspetor();
        sincronizarCursorCanvas();
        return true;
      case "cycle_color": {
        penQuickPaletteIndex = (penQuickPaletteIndex + 1) % PEN_QUICK_PALETTE.length;
        const novaCor = PEN_QUICK_PALETTE[penQuickPaletteIndex];
        toolOpts.penColor = novaCor;
        toolOpts.matrixColor = novaCor;
        atualizarInspetor();
        sincronizarCursorCanvas();
        mostrarToast(`Cor do pincel: ${novaCor}`);
        return true;
      }
      case "eyedropper":
        if (contexto.world) {
          capturarCorNaPosicaoLousa(contexto.world.x, contexto.world.y);
          sincronizarCursorCanvas();
        }
        return true;
      default:
        return false;
    }
  }

  function calcularGuiasMagneticasBounds(bounds, newX, newY) {
    smartGuides = [];
    if (!state.grid.snap || !bounds) return { x: newX, y: newY };
    const w = bounds.w || 40;
    const h = bounds.h || 40;
    const cx = newX + w / 2;
    const cy = newY + h / 2;
    const right = newX + w;
    const bottom = newY + h;
    const thresh = 7 / state.camera.zoom;
    let outX = newX;
    let outY = newY;
    let snappedX = false;
    let snappedY = false;

    for (const other of state.nodes) {
      if (selectedIds.has(other.id)) continue;
      const ob = obterBoundsNode(other);
      const ocx = ob.x + ob.w / 2;
      const ocy = ob.y + ob.h / 2;
      const oright = ob.x + ob.w;
      const obottom = ob.y + ob.h;

      if (!snappedX) {
        if (Math.abs(cx - ocx) < thresh) { outX = ocx - w / 2; smartGuides.push({ type: "v", pos: ocx }); snappedX = true; }
        else if (Math.abs(newX - ob.x) < thresh) { outX = ob.x; smartGuides.push({ type: "v", pos: ob.x }); snappedX = true; }
        else if (Math.abs(right - oright) < thresh) { outX = oright - w; smartGuides.push({ type: "v", pos: oright }); snappedX = true; }
        else if (Math.abs(newX - oright) < thresh) { outX = oright; smartGuides.push({ type: "v", pos: oright }); snappedX = true; }
        else if (Math.abs(right - ob.x) < thresh) { outX = ob.x - w; smartGuides.push({ type: "v", pos: ob.x }); snappedX = true; }
      }

      if (!snappedY) {
        if (Math.abs(cy - ocy) < thresh) { outY = ocy - h / 2; smartGuides.push({ type: "h", pos: ocy }); snappedY = true; }
        else if (Math.abs(newY - ob.y) < thresh) { outY = ob.y; smartGuides.push({ type: "h", pos: ob.y }); snappedY = true; }
        else if (Math.abs(bottom - obottom) < thresh) { outY = obottom - h; smartGuides.push({ type: "h", pos: obottom }); snappedY = true; }
        else if (Math.abs(newY - obottom) < thresh) { outY = obottom; smartGuides.push({ type: "h", pos: obottom }); snappedY = true; }
        else if (Math.abs(bottom - ob.y) < thresh) { outY = ob.y - h; smartGuides.push({ type: "h", pos: ob.y }); snappedY = true; }
      }
    }
    return { x: outX, y: outY };
  }

  function calcularGuiasMagneticas(dragNode, newX, newY) {
    return calcularGuiasMagneticasBounds(
      { w: dragNode.width || 40, h: dragNode.height || 40 },
      newX,
      newY
    );
  }

  // --------------------------------------------------------------------------
  // BORRACHA (ferramenta dedicada — tecla E)
  // modos: "partial" (apaga só o trecho tocado, dividindo o traço),
  //        "stroke"  (apaga o traço inteiro tocado),
  //        "object"  (apaga qualquer elemento destravado tocado)
  // --------------------------------------------------------------------------
  function obterRaioBorrachaMundo() {
    return (toolOpts.eraserSize / 2) / Math.max(0.1, state.camera.zoom);
  }


  function apagarComBorracha(wx, wy, raio, modo = toolOpts.eraserMode) {
    let alterou = false;
    const resultado = [];
    for (const n of state.nodes) {
      if (n.locked) { resultado.push(n); continue; }

      if (n.type === "pen" && Array.isArray(n.points)) {
        if (!tracoTocaCirculo(n, wx, wy, raio)) { resultado.push(n); continue; }
        if (modo === "partial") {
          const pedacos = dividirTracoPelaBorracha(n, wx, wy, raio);
          if (!pedacos) { resultado.push(n); continue; }
          if (!pedacos.some((p) => p.id === n.id)) selectedIds.delete(n.id);
          resultado.push(...pedacos);
        } else {
          selectedIds.delete(n.id);
        }
        alterou = true;
        continue;
      }

      if (n.type === "matrix" && modo !== "object") {
        if (apagarCelulasMatriz(n, wx, wy, raio)) alterou = true;
        resultado.push(n);
        continue;
      }

      if (modo === "object") {
        const toca = (n.type === "line" || n.type === "arrow")
          ? distPontoSegmento(wx, wy, n.x, n.y, n.x2, n.y2) <= raio + (n.styles?.strokeWidth || 2.5) / 2
          : pontoNoNode(wx, wy, n);
        if (toca) {
          selectedIds.delete(n.id);
          alterou = true;
          continue;
        }
      }
      resultado.push(n);
    }
    if (alterou) {
      state.nodes = resultado;
      solicitarRender();
    }
    return alterou;
  }

  // Registra no histórico o estado ANTERIOR à primeira alteração da borracha
  function registrarHistoricoBorracha() {
    if (!interaction || interaction.recordedUndo || !interaction.snapshot) return;
    historicoMgr.registrarSnapshotBruto(interaction.snapshot);
    interaction.recordedUndo = true;
  }

  function capturarCorNaPosicaoLousa(wx, wy) {
    const hit = encontrarNodeEm(wx, wy);
    if (!hit) return false;
    let cor = null;
    if (hit.type === "matrix") {
      const col = Math.floor(((wx - hit.x) / Math.max(1, hit.width)) * hit.cols);
      const row = Math.floor(((wy - hit.y) / Math.max(1, hit.height)) * hit.rows);
      cor = hit.cells?.[`${col},${row}`] || null;
    } else if (hit.type === "swatch") {
      cor = hit.meta?.hex || hit.styles?.color || null;
    } else if (hit.type === "pen") {
      cor = hit.styles?.color || null;
    } else if (hit.type === "rect" || hit.type === "ellipse" || hit.type === "polygon" || hit.type === "line" || hit.type === "arrow") {
      cor = hit.styles?.stroke || null;
    }
    if (!cor) return false;
    toolOpts.penColor = cor;
    toolOpts.matrixColor = cor;
    atualizarInspetor();
    mostrarToast(`💧 Cor capturada: ${cor}`);
    return true;
  }

  function onPointerDown(e) {
    if (!canvas) return;
    if (ehEventoMouseSinteticoDuplicado(e)) return;
    const cfgMesa = obterConfigMesa();
    const tipoPonteiro = resolverTipoPonteiro(e);
    // RNF05: Rejeição de palma — ignora touch ou mouse acidental enquanto stylus está ativo
    if (tipoPonteiro === "pen") {
      lastPenEventAt = Date.now();
      stylusActiveUntil = lastPenEventAt + 1000;
      tabletDetected = true;
    }
    if (cfgMesa.palmRejection && tipoPonteiro === "touch" && (Date.now() < stylusActiveUntil || (e.width > 36 && e.height > 36))) {
      return;
    }
    if (tipoPonteiro === "pen" || tipoPonteiro === "touch" || e.button === 2 || e.button === 1 || e.buttons === 2 || e.buttons === 4 || (e.buttons & 32)) {
      e.preventDefault();
    }

    pointerInsideCanvas = true;
    fecharEditorTexto(true);
    const rectAtual = atualizarCanvasRectCache();
    const pos = getCanvasPos(e, rectAtual);
    activePointers.set(e.pointerId, pos);
    try { canvas.setPointerCapture(e.pointerId); } catch {}

    // 2 dedos => Pan + Pinch Zoom
    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      interaction = {
        mode: "pinch",
        startDist: Math.max(10, dist),
        startZoom: state.camera.zoom,
        lastMid: mid
      };
      return;
    }

    const ehPontaBorracha = e.button === 5 || (e.buttons & 32) !== 0;
    const ehBotaoLateral1 = e.button === 2 || (tipoPonteiro === "pen" && (e.buttons & 2) !== 0);
    const ehBotaoLateral2 = e.button === 1 || (e.buttons & 4) !== 0;
    const world = screenToWorld(e.clientX, e.clientY, rectAtual);

    // Resolve ação configurada para botões da caneta / mesa
    let acaoBotao = null;
    if (ehPontaBorracha) {
      acaoBotao = cfgMesa.botoesCaneta?.eraserTip || "eraser_hold";
    } else if (ehBotaoLateral1) {
      acaoBotao = cfgMesa.botoesCaneta?.barrel1 || toolOpts.penRightAction || "pan_hold";
    } else if (ehBotaoLateral2) {
      acaoBotao = cfgMesa.botoesCaneta?.barrel2 || "pan_hold";
    }

    if (acaoBotao && acaoBotao !== "none") {
      if (acaoBotao === "pan_hold" || acaoBotao === "pan") {
        interaction = { mode: "pan", lastScreen: pos, transient: true };
        sincronizarCursorCanvas("grabbing");
        return;
      }
      if (acaoBotao === "eraser_hold" || acaoBotao === "eraser") {
        const snapshot = JSON.stringify({ nodes: state.nodes, grid: state.grid, guides: state.guides });
        interaction = { mode: "erase", recordedUndo: false, snapshot, lastWorld: world };
        hoverEraserScreen = { x: pos.x, y: pos.y };
        sincronizarCursorCanvas();
        if (apagarComBorracha(world.x, world.y, obterRaioBorrachaMundo())) {
          registrarHistoricoBorracha();
        }
        solicitarRender();
        return;
      }
      if (executarAcaoMesa(acaoBotao, { world })) {
        return;
      }
    }

    // Pan via Barra de Espaço, Express Key (pan_hold) ou Ferramenta Mão
    if (spacePressed || expressHoldState?.acao === "pan_hold" || activeTool === "pan") {
      interaction = { mode: "pan", lastScreen: pos, transient: activeTool !== "pan" && !spacePressed };
      sincronizarCursorCanvas("grabbing");
      return;
    }

    // Borracha ativa (ferramenta ou Express Key eraser_hold)
    if ((activeTool === "eraser" || expressHoldState?.acao === "eraser_hold") && e.button === 0 && !spacePressed) {
      const snapshot = JSON.stringify({ nodes: state.nodes, grid: state.grid, guides: state.guides });
      interaction = { mode: "erase", recordedUndo: false, snapshot, lastWorld: world };
      hoverEraserScreen = { x: pos.x, y: pos.y };
      sincronizarCursorCanvas();
      if (apagarComBorracha(world.x, world.y, obterRaioBorrachaMundo())) {
        registrarHistoricoBorracha();
      }
      solicitarRender();
      return;
    }

    // Verificar arraste de Réguas H/V (RF13)
    if (state.guides.h.enabled && !state.guides.h.locked) {
      const sy = state.guides.h.y * state.camera.zoom + state.camera.y;
      if (Math.abs(pos.y - sy) <= 10) {
        interaction = { mode: "guideH" };
        return;
      }
    }
    if (state.guides.v.enabled && !state.guides.v.locked) {
      const sx = state.guides.v.x * state.camera.zoom + state.camera.x;
      if (Math.abs(pos.x - sx) <= 10) {
        interaction = { mode: "guideV" };
        return;
      }
    }

    // Ferramenta Pincel / Canetas & Texturas (RF06) — Camada dedicada de baixa latência (active stroke)
    if (activeTool === "pen") {
      sincronizarTamanhoCanvasAtivo();
      registrarHistorico();
      const mesa = typeof window !== "undefined" ? window.MesaDigitalizadoraPT : null;
      const pinceis = typeof window !== "undefined" ? window.LousaPinceis : null;
      const penTypeAtivo = toolOpts.penType || (toolOpts.penHighlighter ? "highlighter" : "fineliner");
      const preset = pinceis?.obterPreset ? pinceis.obterPreset(penTypeAtivo) : null;
      const ehMarcaTexto = penTypeAtivo === "highlighter" || toolOpts.penHighlighter;
      const pressaoReal = mesa ? mesa.temPressaoReal(e) : (tipoPonteiro === "pen" && e.pressure > 0);
      const pressaoBruta = pressaoReal ? e.pressure : 0.55;
      const pressaoIni = mesa ? mesa.aplicarCurvaPressao(pressaoBruta, cfgMesa.curvaPressao) : normalizarPressaoCaneta(e);
      lastPenPressure = pressaoIni;
      lastPenTiltX = e.tiltX || 0;
      lastPenTiltY = e.tiltY || 0;
      const usarPressao = Boolean(
        (cfgMesa.pressaoAtiva ?? toolOpts.penPressure) &&
        !ehMarcaTexto &&
        (preset ? preset.usePressure : true) &&
        (tipoPonteiro === "pen" || cfgMesa.pressaoPorVelocidade)
      );
      const suavizador = mesa ? mesa.criarSuavizador(cfgMesa.estabilizador) : null;
      const pIni = suavizador ? suavizador.adicionar(world.x, world.y, pressaoIni, e.timeStamp || performance.now()) : { x: world.x, y: world.y, p: pressaoIni };
      const larguraEfetiva = pinceis?.calcularDiametroVisualCursor
        ? pinceis.calcularDiametroVisualCursor(penTypeAtivo, toolOpts.penWidth)
        : (ehMarcaTexto ? Math.max(14, toolOpts.penWidth * 3) : toolOpts.penWidth);
      const opacidadeEfetiva = ehMarcaTexto
        ? clamp(toolOpts.penOpacity, 0.15, 0.55)
        : toolOpts.penOpacity;

      activeStroke = {
        pointerId: e.pointerId,
        isPen: tipoPonteiro === "pen",
        startWorld: { x: pIni.x, y: pIni.y },
        minX: pIni.x,
        minY: pIni.y,
        maxX: pIni.x,
        maxY: pIni.y,
        lastSampleTime: e.timeStamp || performance.now(),
        lastSampleSx: pos.x,
        lastSampleSy: pos.y,
        suavizador,
        points: [{ x: pIni.x, y: pIni.y, p: pIni.p }],
        styles: {
          penType: penTypeAtivo,
          penTexture: toolOpts.penTexture || (preset ? preset.defaultTexture : "smooth"),
          color: toolOpts.penColor,
          strokeWidth: larguraEfetiva,
          opacity: opacidadeEfetiva,
          pressureSensitive: usarPressao,
          dinamicaOpacidade: Boolean(cfgMesa.dinamicaOpacidade && usarPressao && !ehMarcaTexto)
        }
      };
      strokeInputQueue = [];
      limparCanvasAtivo();
      desenharIncrementoTracoAtivo(activeStroke, 0);
      interaction = { mode: "drawPen" };
      return;
    }

    // Ferramenta Formas / Setas (RF07)
    if (activeTool === "shape") {
      registrarHistorico();
      const st = toolOpts.shapeType;
      const anchor = (st === "line" || st === "arrow") ? tentarAncorarPonto(world.x, world.y) : null;
      const sx = anchor ? anchor.x : world.x;
      const sy = anchor ? anchor.y : world.y;
      const node = {
        id: gerarId(st),
        type: st,
        x: sx,
        y: sy,
        x2: sx + 2,
        y2: sy + 2,
        width: 4,
        height: 4,
        sides: st === "polygon" ? 6 : undefined,
        anchorStartId: anchor ? anchor.nodeId : undefined,
        anchorStartOffX: anchor ? anchor.offX : 0,
        anchorStartOffY: anchor ? anchor.offY : 0,
        rotation: 0,
        zIndex: state.nodes.length + 1,
        styles: {
          fill: toolOpts.shapeFill,
          stroke: toolOpts.shapeStroke,
          strokeWidth: toolOpts.shapeStrokeWidth
        }
      };
      state.nodes.push(node);
      selectedIds.clear();
      selectedIds.add(node.id);
      interaction = { mode: "drawShape", node, startWorld: { x: sx, y: sy } };
      solicitarRender();
      return;
    }

    // Ferramenta Matriz Jacquard (RF14, RF15)
    if (activeTool === "matrix") {
      const hit = encontrarNodeEm(world.x, world.y);
      if (hit && hit.type === "matrix" && !hit.locked) {
        selectedIds.clear();
        selectedIds.add(hit.id);
        registrarHistorico();
        pintarCelulaMatriz(hit, world.x, world.y);
        interaction = { mode: "paintMatrix", node: hit };
        atualizarInspetor();
        return;
      }
      // Arrastar para criar nova matriz em área delimitada
      interaction = { mode: "marqueeMatrix", startScreen: pos, currScreen: pos, startWorld: world };
      return;
    }

    // Ferramenta Seleção (V)
    let sel = obterSelecionados();
    if (sel.length === 1) {
      const alca = obterAlcaEm(pos.x, pos.y, sel[0]);
      if (alca) {
        registrarHistorico();
        interaction = {
          mode: alca === "rotate" ? "rotate" : "resize",
          handle: alca,
          node: sel[0],
          orig: cloneJson(sel[0]),
          startWorld: world
        };
        return;
      }
    } else if (sel.length > 1) {
      const alcaGrp = obterAlcaGrupoEm(pos.x, pos.y, sel);
      if (alcaGrp) {
        const moviveisGrp = sel.filter((n) => !n.locked);
        const gb = calcularBoundsLista(moviveisGrp);
        if (gb && moviveisGrp.length > 0) {
          registrarHistorico();
          interaction = {
            mode: alcaGrp === "rotate" ? "rotateGroup" : "resizeGroup",
            handle: alcaGrp,
            origBounds: gb,
            center: { x: gb.minX + gb.w / 2, y: gb.minY + gb.h / 2 },
            startAngle: Math.atan2(world.y - (gb.minY + gb.h / 2), world.x - (gb.minX + gb.w / 2)),
            startWorld: world,
            origNodes: moviveisGrp.map((n) => cloneJson(n))
          };
          return;
        }
      }
    }

    const hit = encontrarNodeEm(world.x, world.y);
    const clicouDentroCaixaGrupo = !hit && sel.length > 1 && !e.shiftKey && pontoNaCaixaGrupo(world.x, world.y, sel);

    if (hit || clicouDentroCaixaGrupo) {
      let toggleNoUp = false;
      if (hit) {
        if (e.shiftKey) {
          if (selectedIds.has(hit.id)) {
            // Permite ou arrastar a seleção com Shift ou remover no clique curto
            toggleNoUp = true;
          } else {
            selecionarNode(hit, true);
            atualizarInspetor();
          }
        } else if (!selectedIds.has(hit.id)) {
          selecionarNode(hit, false);
          atualizarInspetor();
        }
      }

      sel = obterSelecionados();
      let moviveis = sel.filter((n) => !n.locked);

      // Alt + Arrastar duplica os itens selecionados na hora (padrão Figma / Illustrator / Miro)
      let altDuplicou = false;
      if (e.altKey && moviveis.length > 0) {
        registrarHistorico();
        const novos = [];
        const mapGrupos = new Map();
        selectedIds.clear();
        for (const n of moviveis) {
          const c = cloneJson(n);
          c.id = gerarId(c.type);
          c.locked = false;
          if (c.groupId) {
            if (!mapGrupos.has(c.groupId)) mapGrupos.set(c.groupId, gerarId("grp"));
            c.groupId = mapGrupos.get(c.groupId);
          }
          c.zIndex = state.nodes.length + novos.length + 1;
          novos.push(c);
          selectedIds.add(c.id);
        }
        state.nodes.push(...novos);
        moviveis = novos;
        altDuplicou = true;
        toggleNoUp = false;
        atualizarInspetor();
      }

      if (moviveis.length > 0) {
        if (!altDuplicou) registrarHistorico();
        const gbDrag = calcularBoundsLista(moviveis);
        interaction = {
          mode: "drag",
          startWorld: world,
          startScreen: pos,
          moved: false,
          altDuplicou,
          toggleHitOnClick: toggleNoUp ? hit : null,
          origBounds: gbDrag,
          origPositions: moviveis.map((n) => ({ id: n.id, x: n.x, y: n.y, x2: n.x2, y2: n.y2 }))
        };
        if (canvas) canvas.style.cursor = "grabbing";
      }
      solicitarRender();
      return;
    }

    // Clique no vazio -> seleção por área (Marquee) em tempo real
    const baseSelection = e.shiftKey ? new Set(selectedIds) : new Set();
    if (!e.shiftKey) selectedIds.clear();
    atualizarInspetor();
    interaction = {
      mode: "marquee",
      startScreen: pos,
      currScreen: pos,
      startWorld: world,
      baseSelection
    };
    solicitarRender();
  }

  function onPointerMove(e) {
    if (!canvas) return;
    if (ehEventoMouseSinteticoDuplicado(e)) return;
    const rect = cachedCanvasRect || atualizarCanvasRectCache();
    if (!rect) return;
    pointerInsideCanvas = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
    const pos = getCanvasPos(e, rect);
    const tipoPonteiro = resolverTipoPonteiro(e);

    // Caminho quente (zero layout thrashing, zero redraw do canvas principal) durante traço ativo
    if (interaction?.mode === "drawPen" && activeStroke) {
      if (activeStroke.pointerId !== undefined && e.pointerId !== activeStroke.pointerId) return;
      if (tipoPonteiro === "touch" && obterConfigMesa().palmRejection && (activeStroke.isPen || Date.now() < stylusActiveUntil)) return;
      if (tipoPonteiro === "touch" && e.cancelable) {
        e.preventDefault();
      }
      if (tipoPonteiro === "pen") {
        lastPenEventAt = Date.now();
        stylusActiveUntil = lastPenEventAt + 1000;
      }
      const mesa = typeof window !== "undefined" ? window.MesaDigitalizadoraPT : null;
      const listaEv =
        typeof window !== "undefined" && window.InputCursorPT?.obterEventosCoalescidos
          ? window.InputCursorPT.obterEventosCoalescidos(e)
          : (typeof e.getCoalescedEvents === "function" && e.getCoalescedEvents()?.length
              ? e.getCoalescedEvents()
              : [e]);

      for (let i = 0; i < listaEv.length; i++) {
        const ev = listaEv[i];
        const ptCanvas = clientToCanvas(ev.clientX, ev.clientY, rect);
        const ptWorld = screenToWorld(ev.clientX, ev.clientY, rect);
        const hasRealPressure = mesa ? mesa.temPressaoReal(ev) : (tipoPonteiro === "pen" && ev.pressure > 0);
        strokeInputQueue.push({
          sx: ptCanvas.x,
          sy: ptCanvas.y,
          wx: ptWorld.x,
          wy: ptWorld.y,
          p: hasRealPressure ? ev.pressure : 0.55,
          hasRealPressure,
          t: ev.timeStamp || performance.now()
        });
      }
      agendarProcessamentoTracoAtivo();
      return;
    }

    const overlayGpuAtivo =
      typeof window !== "undefined" && window.InputCursorPT?.overlayAtivoNoCanvas?.("lousa-canvas");

    if (tipoPonteiro === "pen") {
      lastPenEventAt = Date.now();
      stylusActiveUntil = lastPenEventAt + 1000;
      tabletDetected = true;
      hoverPenScreen = pointerInsideCanvas ? { x: pos.x, y: pos.y, pressure: normalizarPressaoCaneta(e) } : null;
      if (!interaction && pointerInsideCanvas && !overlayGpuAtivo) {
        solicitarRender();
      }
      if (interaction?.mode === "erase" && activeTool !== "eraser" && expressHoldState?.acao !== "eraser_hold" && (e.buttons & 2) === 0 && (e.buttons & 32) === 0 && (e.buttons & 4) === 0) {
        onPointerUp(e);
        return;
      }
      if (interaction?.mode === "pan" && interaction.transient && expressHoldState?.acao !== "pan_hold" && (e.buttons & 4) === 0 && (e.buttons & 2) === 0) {
        onPointerUp(e);
        return;
      }
    } else if (hoverPenScreen && tipoPonteiro === "mouse") {
      hoverPenScreen = null;
    }
    if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, pos);
    if (pointerInsideCanvas && (activeTool === "eraser" || interaction?.mode === "erase")) {
      hoverEraserScreen = { x: pos.x, y: pos.y };
      sincronizarCursorCanvas();
      if (!overlayGpuAtivo) solicitarRender();
    } else if (hoverEraserScreen || (canvas.classList.contains("modo-borracha") && activeTool !== "pen" && activeTool !== "matrix")) {
      hoverEraserScreen = null;
      sincronizarCursorCanvas();
    }
    if (!interaction) {
      if (!spacePressed && activeTool === "select" && pointerInsideCanvas) {
        atualizarCursorSelecaoHover(pos.x, pos.y);
      }
      return;
    }

    if (interaction.mode === "pinch" && activePointers.size === 2) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      state.camera.x += mid.x - interaction.lastMid.x;
      state.camera.y += mid.y - interaction.lastMid.y;
      aplicarZoom(interaction.startZoom * (dist / interaction.startDist), mid.x, mid.y);
      interaction.lastMid = mid;
      return;
    }

    if (interaction.mode === "pan") {
      state.camera.x += pos.x - interaction.lastScreen.x;
      state.camera.y += pos.y - interaction.lastScreen.y;
      interaction.lastScreen = pos;
      solicitarRender();
      return;
    }

    const world = screenToWorld(e.clientX, e.clientY, rect);

    if (interaction.mode === "guideH") {
      state.guides.h.y = world.y;
      solicitarRender();
      return;
    }
    if (interaction.mode === "guideV") {
      state.guides.v.x = world.x;
      solicitarRender();
      return;
    }

    if (interaction.mode === "erase") {
      const raio = obterRaioBorrachaMundo();
      // Interpola entre a última posição e a atual para não deixar "buracos" em movimentos rápidos
      const ultimo = interaction.lastWorld || world;
      const dist = Math.hypot(world.x - ultimo.x, world.y - ultimo.y);
      const passos = Math.max(1, Math.ceil(dist / Math.max(1, raio * 0.6)));
      let apagou = false;
      for (let i = 1; i <= passos; i++) {
        const t = i / passos;
        if (apagarComBorracha(ultimo.x + (world.x - ultimo.x) * t, ultimo.y + (world.y - ultimo.y) * t, raio)) apagou = true;
      }
      interaction.lastWorld = world;
      if (apagou) registrarHistoricoBorracha();
      return;
    }

    if (interaction.mode === "drawPen") {
      return;
    }

    if (interaction.mode === "drawShape") {
      const n = interaction.node;
      if (n.type === "line" || n.type === "arrow") {
        const anchor = tentarAncorarPonto(world.x, world.y, n.id);
        n.x2 = anchor ? anchor.x : world.x;
        n.y2 = anchor ? anchor.y : world.y;
        n.anchorEndId = anchor ? anchor.nodeId : undefined;
        n.anchorEndOffX = anchor ? anchor.offX : 0;
        n.anchorEndOffY = anchor ? anchor.offY : 0;
      } else {
        n.x = Math.min(interaction.startWorld.x, world.x);
        n.y = Math.min(interaction.startWorld.y, world.y);
        n.width = Math.max(12, Math.abs(world.x - interaction.startWorld.x));
        n.height = Math.max(12, Math.abs(world.y - interaction.startWorld.y));
      }
      solicitarRender();
      return;
    }

    if (interaction.mode === "paintMatrix") {
      pintarCelulaMatriz(interaction.node, world.x, world.y);
      return;
    }

    if (interaction.mode === "drag") {
      let dx = world.x - interaction.startWorld.x;
      let dy = world.y - interaction.startWorld.y;
      if (!interaction.moved && Math.hypot(pos.x - (interaction.startScreen?.x ?? pos.x), pos.y - (interaction.startScreen?.y ?? pos.y)) > 3) {
        interaction.moved = true;
      }

      // Shift durante o arraste restringe ao eixo dominante (horizontal ou vertical — padrão Figma/Photoshop)
      if (e.shiftKey && interaction.moved) {
        if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
        else dx = 0;
      }

      const { cw, ch } = obterDimensoesCelulaGrade();
      smartGuides = [];

      if (interaction.origPositions.length > 1 && interaction.origBounds) {
        // Move todos os itens selecionados como um bloco rígido preservando o espaçamento relativo exato!
        const lockX = Boolean(e.shiftKey && interaction.moved && Math.abs(world.x - interaction.startWorld.x) < Math.abs(world.y - interaction.startWorld.y));
        const lockY = Boolean(e.shiftKey && interaction.moved && !lockX);
        let boxX = interaction.origBounds.minX + (lockX ? 0 : dx);
        let boxY = interaction.origBounds.minY + (lockY ? 0 : dy);
        const snappedBox = calcularGuiasMagneticasBounds(interaction.origBounds, boxX, boxY);
        if (!lockX) boxX = snappedBox.x;
        if (!lockY) boxY = snappedBox.y;
        if (lockX) smartGuides = smartGuides.filter((g) => g.type !== "v");
        if (lockY) smartGuides = smartGuides.filter((g) => g.type !== "h");
        if (state.grid.snap && smartGuides.length === 0) {
          if (!lockX) boxX = snapValor(boxX, cw);
          if (!lockY) boxY = snapValor(boxY, ch);
        }
        const finalDx = lockX ? 0 : boxX - interaction.origBounds.minX;
        const finalDy = lockY ? 0 : boxY - interaction.origBounds.minY;

        for (const orig of interaction.origPositions) {
          const n = state.nodes.find((item) => item.id === orig.id);
          if (!n) continue;
          const nx = orig.x + finalDx;
          const ny = orig.y + finalDy;
          const changed = nx !== n.x || ny !== n.y;
          n.x = nx;
          n.y = ny;
          if (orig.x2 !== undefined) {
            n.x2 = orig.x2 + finalDx;
            n.y2 = orig.y2 + finalDy;
          }
          if (changed) atualizarAncorasConectadas(n.id);
        }
      } else {
        for (const orig of interaction.origPositions) {
          const n = state.nodes.find((item) => item.id === orig.id);
          if (!n) continue;
          let nx = orig.x + dx;
          let ny = orig.y + dy;
          if (n.type !== "line" && n.type !== "arrow") {
            const snapped = calcularGuiasMagneticas(n, nx, ny);
            if (!e.shiftKey || dy === 0) nx = snapped.x;
            if (!e.shiftKey || dx === 0) ny = snapped.y;
          }
          if (state.grid.snap && smartGuides.length === 0) {
            if (!e.shiftKey || dy === 0) nx = snapValor(nx, cw);
            if (!e.shiftKey || dx === 0) ny = snapValor(ny, ch);
          }
          const deltaX = nx - n.x;
          const deltaY = ny - n.y;
          n.x = nx;
          n.y = ny;
          if (orig.x2 !== undefined) {
            n.x2 = orig.x2 + (nx - orig.x);
            n.y2 = orig.y2 + (ny - orig.y);
          }
          if (deltaX !== 0 || deltaY !== 0) atualizarAncorasConectadas(n.id);
        }
      }
      solicitarRender();
      return;
    }

    if (interaction.mode === "rotateGroup") {
      const cx = interaction.center.x;
      const cy = interaction.center.y;
      let deltaAng = Math.atan2(world.y - cy, world.x - cx) - interaction.startAngle;
      if (e.shiftKey) {
        const snapRad = Math.PI / 12; // 15° com Shift
        deltaAng = Math.round(deltaAng / snapRad) * snapRad;
      }
      const cos = Math.cos(deltaAng);
      const sin = Math.sin(deltaAng);
      for (const orig of interaction.origNodes) {
        const n = state.nodes.find((item) => item.id === orig.id);
        if (!n) continue;
        if (n.type === "line" || n.type === "arrow") {
          const dx1 = orig.x - cx, dy1 = orig.y - cy;
          const dx2 = orig.x2 - cx, dy2 = orig.y2 - cy;
          n.x = cx + dx1 * cos - dy1 * sin;
          n.y = cy + dx1 * sin + dy1 * cos;
          n.x2 = cx + dx2 * cos - dy2 * sin;
          n.y2 = cy + dx2 * sin + dy2 * cos;
        } else {
          const ow = orig.width || 40;
          const oh = orig.height || 40;
          const ocx = orig.x + ow / 2;
          const ocy = orig.y + oh / 2;
          const rx = ocx - cx;
          const ry = ocy - cy;
          const ncx = cx + rx * cos - ry * sin;
          const ncy = cy + rx * sin + ry * cos;
          n.x = ncx - ow / 2;
          n.y = ncy - oh / 2;
          n.rotation = (orig.rotation || 0) + deltaAng;
          atualizarAncorasConectadas(n.id);
        }
      }
      solicitarRender();
      return;
    }

    if (interaction.mode === "resizeGroup") {
      const gb = interaction.origBounds;
      const handle = interaction.handle;
      const anchorX = handle.includes("w") ? gb.maxX : gb.minX;
      const anchorY = handle.includes("n") ? gb.maxY : gb.minY;
      const rawW = handle.includes("w") ? anchorX - world.x : world.x - anchorX;
      const rawH = handle.includes("n") ? anchorY - world.y : world.y - anchorY;
      let sx = Math.max(24, rawW) / Math.max(1, gb.w);
      let sy = Math.max(24, rawH) / Math.max(1, gb.h);
      // Proporcional por padrão (estilo Miro / FigJam); Shift permite escala livre X/Y
      if (!e.shiftKey) {
        const uni = Math.max(sx, sy);
        sx = uni;
        sy = uni;
      }
      for (const orig of interaction.origNodes) {
        const n = state.nodes.find((item) => item.id === orig.id);
        if (!n) continue;
        if (n.type === "line" || n.type === "arrow") {
          n.x = anchorX + (orig.x - anchorX) * sx;
          n.y = anchorY + (orig.y - anchorY) * sy;
          n.x2 = anchorX + (orig.x2 - anchorX) * sx;
          n.y2 = anchorY + (orig.y2 - anchorY) * sy;
        } else {
          const ow = orig.width || 40;
          const oh = orig.height || 40;
          const nx = anchorX + (orig.x - anchorX) * sx;
          const ny = anchorY + (orig.y - anchorY) * sy;
          const nw = Math.max(10, ow * sx);
          const nh = Math.max(10, oh * sy);
          n.x = handle.includes("w") ? anchorX + (orig.x + ow - anchorX) * sx - nw : nx;
          n.y = handle.includes("n") ? anchorY + (orig.y + oh - anchorY) * sy - nh : ny;
          n.width = nw;
          n.height = nh;
          if (n.type === "pen" && Array.isArray(orig.points)) {
            const pScaleX = nw / Math.max(1, ow);
            const pScaleY = nh / Math.max(1, oh);
            n.points = orig.points.map((pt) => ({ x: pt.x * pScaleX, y: pt.y * pScaleY, p: pt.p }));
          }
          atualizarAncorasConectadas(n.id);
        }
      }
      solicitarRender();
      return;
    }

    if (interaction.mode === "rotate") {
      const n = interaction.node;
      const cx = n.x + (n.width || 40) / 2;
      const cy = n.y + (n.height || 40) / 2;
      n.rotation = Math.atan2(world.y - cy, world.x - cx) + Math.PI / 2;
      solicitarRender();
      return;
    }

    if (interaction.mode === "resize") {
      const n = interaction.node;
      const o = interaction.orig;
      if (n.type === "line" || n.type === "arrow") {
        const anchor = tentarAncorarPonto(world.x, world.y, n.id);
        const px = anchor ? anchor.x : world.x;
        const py = anchor ? anchor.y : world.y;
        if (interaction.handle === "p1") {
          n.x = px; n.y = py;
          n.anchorStartId = anchor ? anchor.nodeId : undefined;
          n.anchorStartOffX = anchor ? anchor.offX : 0;
          n.anchorStartOffY = anchor ? anchor.offY : 0;
        } else {
          n.x2 = px; n.y2 = py;
          n.anchorEndId = anchor ? anchor.nodeId : undefined;
          n.anchorEndOffX = anchor ? anchor.offX : 0;
          n.anchorEndOffY = anchor ? anchor.offY : 0;
        }
        solicitarRender();
        return;
      }

      const dx = world.x - interaction.startWorld.x;
      const dy = world.y - interaction.startWorld.y;
      let nw = o.width;
      let nh = o.height;
      let nx = o.x;
      let ny = o.y;
      if (interaction.handle.includes("e")) nw = Math.max(16, o.width + dx);
      if (interaction.handle.includes("s")) nh = Math.max(16, o.height + dy);
      if (interaction.handle.includes("w")) { nw = Math.max(16, o.width - dx); nx = o.x + (o.width - nw); }
      if (interaction.handle.includes("n")) { nh = Math.max(16, o.height - dy); ny = o.y + (o.height - nh); }

      // RN01: Símbolos oficiais de crochê mantêm proporção por padrão (distorção apenas com Shift)
      if (n.type === "crochet" && !shiftPressed) {
        const ratio = (n.meta && n.meta.aspectRatio) || (o.width / Math.max(1, o.height));
        nh = Math.max(16, nw / ratio);
      }
      n.x = nx; n.y = ny; n.width = nw; n.height = nh;
      atualizarAncorasConectadas(n.id);
      solicitarRender();
      return;
    }

    if (interaction.mode === "marquee") {
      interaction.currScreen = pos;
      const p1 = canvasToWorld(interaction.startScreen.x, interaction.startScreen.y);
      const p2 = canvasToWorld(interaction.currScreen.x, interaction.currScreen.y);
      const minX = Math.min(p1.x, p2.x), maxX = Math.max(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y), maxY = Math.max(p1.y, p2.y);
      selectedIds = new Set(interaction.baseSelection || []);
      if (maxX - minX > 3 || maxY - minY > 3) {
        const gruposAdicionados = new Set();
        for (const n of state.nodes) {
          const b = obterBoundsNode(n);
          if (b.x <= maxX && b.x + b.w >= minX && b.y <= maxY && b.y + b.h >= minY) {
            selectedIds.add(n.id);
            if (n.groupId) gruposAdicionados.add(n.groupId);
          }
        }
        if (gruposAdicionados.size > 0) {
          for (const n of state.nodes) {
            if (n.groupId && gruposAdicionados.has(n.groupId)) selectedIds.add(n.id);
          }
        }
      }
      solicitarRender();
      return;
    }

    if (interaction.mode === "marqueeMatrix") {
      interaction.currScreen = pos;
      solicitarRender();
    }
  }

  function atualizarCursorSelecaoHover(sx, sy) {
    if (!canvas) return;
    const sel = obterSelecionados();
    let alca = null;
    if (sel.length === 1) alca = obterAlcaEm(sx, sy, sel[0]);
    else if (sel.length > 1) alca = obterAlcaGrupoEm(sx, sy, sel);

    if (alca === "rotate") {
      canvas.style.cursor = "crosshair";
      return;
    }
    if (alca === "nw" || alca === "se") {
      canvas.style.cursor = "nwse-resize";
      return;
    }
    if (alca === "ne" || alca === "sw") {
      canvas.style.cursor = "nesw-resize";
      return;
    }
    if (alca === "p1" || alca === "p2") {
      canvas.style.cursor = "pointer";
      return;
    }
    const world = canvasToWorld(sx, sy);
    const hit = encontrarNodeEm(world.x, world.y);
    if (hit || (sel.length > 1 && pontoNaCaixaGrupo(world.x, world.y, sel))) {
      canvas.style.cursor = "move";
    } else {
      canvas.style.cursor = "default";
    }
  }

  function onPointerUp(e) {
    activePointers.delete(e.pointerId);
    try { canvas?.releasePointerCapture?.(e.pointerId); } catch {}
    const pos = getCanvasPos(e);
    if (!interaction) {
      sincronizarCursorCanvas();
      if (!spacePressed && activeTool === "select" && pointerInsideCanvas) {
        atualizarCursorSelecaoHover(pos.x, pos.y);
      }
      return;
    }

    if (interaction.mode === "erase") {
      if (interaction.recordedUndo) agendarSalvamento();
      if (activeTool !== "eraser") hoverEraserScreen = null;
      solicitarRender();
    } else if (interaction.mode === "drawPen") {
      if (activeStroke?.pointerId !== undefined && e.pointerId !== activeStroke.pointerId) return;
      consolidarTracoAtivo(pos);
    } else if (interaction.mode === "marquee") {
      const p1 = canvasToWorld(interaction.startScreen.x, interaction.startScreen.y);
      const p2 = canvasToWorld(interaction.currScreen.x, interaction.currScreen.y);
      const minX = Math.min(p1.x, p2.x), maxX = Math.max(p1.x, p2.x);
      const minY = Math.min(p1.y, p2.y), maxY = Math.max(p1.y, p2.y);
      selectedIds = new Set(interaction.baseSelection || []);
      if (maxX - minX > 4 || maxY - minY > 4) {
        const gruposAdicionados = new Set();
        for (const n of state.nodes) {
          const b = obterBoundsNode(n);
          if (b.x <= maxX && b.x + b.w >= minX && b.y <= maxY && b.y + b.h >= minY) {
            selectedIds.add(n.id);
            if (n.groupId) gruposAdicionados.add(n.groupId);
          }
        }
        if (gruposAdicionados.size > 0) {
          for (const n of state.nodes) {
            if (n.groupId && gruposAdicionados.has(n.groupId)) selectedIds.add(n.id);
          }
        }
      }
      atualizarInspetor();
    } else if (interaction.mode === "marqueeMatrix") {
      const p1 = canvasToWorld(interaction.startScreen.x, interaction.startScreen.y);
      const p2 = canvasToWorld(interaction.currScreen.x, interaction.currScreen.y);
      const w = Math.abs(p2.x - p1.x);
      const h = Math.abs(p2.y - p1.y);
      if (w > 30 && h > 30) {
        const cols = clamp(Math.round(w / 16), 4, 60);
        const rows = clamp(Math.round(h / 16), 4, 60);
        inserirMatrizJacquard(cols, rows, (p1.x + p2.x) / 2, (p1.y + p2.y) / 2, w, h);
      } else {
        inserirMatrizJacquard(20, 20, p1.x, p1.y);
      }
    } else if (interaction.mode === "drag") {
      if (!interaction.moved) {
        // Se foi apenas um clique sem arrastar, remove o snapshot vazio do undo
        if (!interaction.altDuplicou) {
          historicoMgr.removerUltimoUndoSeExistir();
        }
        if (interaction.toggleHitOnClick) {
          selecionarNode(interaction.toggleHitOnClick, true);
          atualizarInspetor();
        }
      } else {
        agendarSalvamento();
      }
      if (canvas && !spacePressed) canvas.style.cursor = "default";
    } else if (
      interaction.mode === "resize" ||
      interaction.mode === "rotate" ||
      interaction.mode === "resizeGroup" ||
      interaction.mode === "rotateGroup" ||
      interaction.mode === "paintMatrix"
    ) {
      agendarSalvamento();
    }

    smartGuides = [];
    interaction = null;
    sincronizarCursorCanvas();
    if (!spacePressed && activeTool === "select" && pointerInsideCanvas) {
      atualizarCursorSelecaoHover(pos.x, pos.y);
    }
    solicitarRender();
  }

  function onDoubleClick(e) {
    const rect = atualizarCanvasRectCache();
    const world = screenToWorld(e.clientX, e.clientY, rect);
    const hit = encontrarNodeEm(world.x, world.y);
    if (hit && (hit.type === "text" || hit.type === "sticky") && !hit.locked) {
      abrirEditorTexto(hit);
    }
  }

  // --------------------------------------------------------------------------
  // PAINEL INSPETOR CONTEXTUAL (RF08, RF09, RF10, RF12, RF14-19)
  // --------------------------------------------------------------------------
  // Ícones SVG próprios (estilo Figma/Miro/Excalidraw)
  const SVG_ICONS = {
    front: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5"/><path d="m5 12 7-7 7 7"/><path d="M5 4h14"/></svg>`,
    forward: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m18 15-6-6-6 6"/></svg>`,
    backward: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`,
    back: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14"/><path d="m19 12-7 7-7-7"/><path d="M5 20h14"/></svg>`,
    group: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><path d="M10 6h8v4M6 10v8h4"/></svg>`,
    lock: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
    dup: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    trash: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/></svg>`,
    rot90: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>`,
    crop: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>`,
    pen: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
    highlighter: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/></svg>`,
    rect: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="5" width="16" height="14" rx="2"/></svg>`,
    ellipse: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="8"/></svg>`,
    polygon: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><polygon points="12 3 20 8 20 16 12 21 4 16 4 8"/></svg>`,
    line: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="5" y1="19" x2="19" y2="5"/></svg>`,
    arrow: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="19" x2="19" y2="5"/><polyline points="9 5 19 5 19 15"/></svg>`,
    eraser: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/></svg>`,
    bucket: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z"/><path d="m5 2 5 5"/><path d="M2 13h15"/><path d="M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z"/></svg>`,
    eyedropper: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg>`,
    symH: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21" stroke-dasharray="2 2"/><polyline points="7 8 3 12 7 16"/><polyline points="17 8 21 12 17 16"/></svg>`,
    symV: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="12" x2="21" y2="12" stroke-dasharray="2 2"/><polyline points="8 7 12 3 16 7"/><polyline points="8 17 12 21 16 17"/></svg>`,
    sticky: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15.5 3H5a2 2 0 0 0-2 2v14c0 1.1.9 2 2 2h14a2 2 0 0 0 2-2V8.5L15.5 3Z"/><path d="M15 3v6h6"/></svg>`,
    ext: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`,
    alignL: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="3" x2="4" y2="21"/><rect x="8" y="6" width="12" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/></svg>`,
    alignCH: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="12" y1="3" x2="12" y2="21"/><rect x="5" y="6" width="14" height="4" rx="1"/><rect x="7" y="14" width="10" height="4" rx="1"/></svg>`,
    alignR: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="20" y1="3" x2="20" y2="21"/><rect x="4" y="6" width="12" height="4" rx="1"/><rect x="8" y="14" width="8" height="4" rx="1"/></svg>`,
    alignT: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="4" x2="21" y2="4"/><rect x="6" y="8" width="4" height="12" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/></svg>`,
    alignCV: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="12" x2="21" y2="12"/><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="7" width="4" height="10" rx="1"/></svg>`,
    alignB: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="20" x2="21" y2="20"/><rect x="6" y="4" width="4" height="12" rx="1"/><rect x="14" y="8" width="4" height="8" rx="1"/></svg>`,
    distH: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="4" y1="3" x2="4" y2="21"/><line x1="20" y1="3" x2="20" y2="21"/><rect x="9" y="7" width="6" height="10" rx="1"/></svg>`,
    distV: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><line x1="3" y1="4" x2="21" y2="4"/><line x1="3" y1="20" x2="21" y2="20"/><rect x="7" y="9" width="10" height="6" rx="1"/></svg>`
  };

  function atualizarInspetor() {
    const corpo = document.getElementById("lousa-inspetor-corpo");
    const titulo = document.getElementById("lousa-inspetor-titulo");
    if (!corpo || !titulo) return;

    const sel = obterSelecionados();
    const projAtivo = obterProjetoAtivoSafe();
    let html = "";

    // Bloco de Seleção (Z-index, Grupo, Trava, Espaçamento, Crop)
    if (sel.length > 0) {
      titulo.textContent = sel.length === 1 ? `Selecionado (${sel[0].type})` : `${sel.length} itens selecionados`;
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Ações &amp; Camadas</span>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn" data-act="front" title="Trazer para frente">${SVG_ICONS.front} Frente</button>
            <button type="button" class="lousa-pill-btn" data-act="forward" title="Avançar">${SVG_ICONS.forward}</button>
            <button type="button" class="lousa-pill-btn" data-act="backward" title="Recuar">${SVG_ICONS.backward}</button>
            <button type="button" class="lousa-pill-btn" data-act="back" title="Enviar para trás">${SVG_ICONS.back} Trás</button>
          </div>
          <div class="lousa-prop-linha">
            ${sel.length > 1 ? `<button type="button" class="lousa-pill-btn" data-act="group">${SVG_ICONS.group} Agrupar</button>` : ""}
            ${sel.some((n) => n.groupId) ? `<button type="button" class="lousa-pill-btn" data-act="ungroup">Desagrupar</button>` : ""}
            <button type="button" class="lousa-pill-btn ${sel.every((n) => n.locked) ? "ativo" : ""}" data-act="lock">${SVG_ICONS.lock} ${sel.every((n) => n.locked) ? "Destravar" : "Travar"}</button>
            <button type="button" class="lousa-pill-btn" data-act="dup" title="Duplicar (Ctrl+D ou Alt+Arrastar)">${SVG_ICONS.dup} Duplicar</button>
            <button type="button" class="lousa-pill-btn perigo" data-act="del" title="Excluir (Del)">${SVG_ICONS.trash}</button>
          </div>
        </div>
        ${
          sel.length > 1
            ? `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Alinhar &amp; Distribuir (${sel.length})</span>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn" data-align="left" title="Alinhar à esquerda">${SVG_ICONS.alignL}</button>
            <button type="button" class="lousa-pill-btn" data-align="center-h" title="Centralizar na horizontal">${SVG_ICONS.alignCH}</button>
            <button type="button" class="lousa-pill-btn" data-align="right" title="Alinhar à direita">${SVG_ICONS.alignR}</button>
            <button type="button" class="lousa-pill-btn" data-align="top" title="Alinhar ao topo">${SVG_ICONS.alignT}</button>
            <button type="button" class="lousa-pill-btn" data-align="center-v" title="Centralizar na vertical">${SVG_ICONS.alignCV}</button>
            <button type="button" class="lousa-pill-btn" data-align="bottom" title="Alinhar à base">${SVG_ICONS.alignB}</button>
          </div>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn" data-align="dist-h" title="Distribuir espaçamento horizontalmente (mín. 3 itens)">${SVG_ICONS.distH} Dist. H</button>
            <button type="button" class="lousa-pill-btn" data-align="dist-v" title="Distribuir espaçamento verticalmente (mín. 3 itens)">${SVG_ICONS.distV} Dist. V</button>
          </div>
          <div class="lousa-prop-linha" style="font-size:11px;opacity:.75;">
            Dica: <b>Alt+Arrastar</b> duplica • <b>Shift+Arrastar</b> trava eixo • Alças do grupo redimensionam/giram juntos.
          </div>
        </div>`
            : ""
        }
      `;

      if (sel.length === 1 && sel[0].type === "image") {
        const opPct = Math.round(clamp(sel[0].styles?.opacity ?? 1, 0.15, 1) * 100);
        html += `
          <div class="lousa-prop-grupo">
            <span class="lousa-prop-titulo">Imagem &amp; Papel Vegetal (Tracing)</span>
            <div class="lousa-prop-linha">
              <label style="width:100%;">Opacidade: <b id="lousa-img-opacity-lbl">${opPct}%</b>
                <input type="range" id="lousa-img-opacity" min="15" max="100" step="1" value="${opPct}" style="width:100%;margin-top:3px;">
              </label>
            </div>
            <div class="lousa-prop-linha">
              <button type="button" class="lousa-pill-btn ${sel[0].locked && opPct <= 50 ? "ativo" : ""}" data-act="traceLock" title="Define 45% de opacidade e trava a imagem para desenhar por cima">${SVG_ICONS.lock} Travar como Referência</button>
            </div>
            <div class="lousa-prop-linha">
              <button type="button" class="lousa-pill-btn" data-act="rot90">${SVG_ICONS.rot90} 90°</button>
              <button type="button" class="lousa-pill-btn" data-act="cropCenter">${SVG_ICONS.crop} Corte 4:3</button>
              <button type="button" class="lousa-pill-btn" data-act="cropReset">Resetar</button>
            </div>
          </div>
        `;
      }
    }

    // Painel específico da Ferramenta Ativa
    if (activeTool === "pen") {
      const cfgMesa = obterConfigMesa();
      const pinceis = typeof window !== "undefined" ? window.LousaPinceis : null;
      const penPresets = pinceis?.PEN_PRESETS || [
        { id: "fineliner", curto: "Técnica", desc: "Caneta Técnica" },
        { id: "pencil", curto: "Lápis", desc: "Lápis Grafite" },
        { id: "highlighter", curto: "Marca-texto", desc: "Marca-texto" },
        { id: "calligraphy", curto: "Caligráfica", desc: "Caneta Caligráfica" },
        { id: "watercolor", curto: "Aquarela", desc: "Pincel Aquarela" },
        { id: "chalk", curto: "Giz/Carvão", desc: "Giz e Carvão" }
      ];
      const strokeTextures = pinceis?.STROKE_TEXTURES || [
        { id: "smooth", nome: "Liso" },
        { id: "graphite", nome: "Grafite" },
        { id: "rough_paper", nome: "Papel Rugoso" },
        { id: "charcoal", nome: "Carvão" }
      ];
      const penIcons = {
        fineliner: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/></svg>`,
        pencil: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 3a2.83 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>`,
        highlighter: SVG_ICONS.highlighter,
        calligraphy: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/></svg>`,
        watercolor: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/></svg>`,
        chalk: `<svg class="lousa-ico-xs" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="16" height="16" rx="2" stroke-dasharray="3 2"/><path d="M8 12h8M8 8h5M8 16h6"/></svg>`
      };
      const penTypeAtivo = toolOpts.penType || (toolOpts.penHighlighter ? "highlighter" : "fineliner");
      const opPct = Math.round(clamp(toolOpts.penOpacity ?? 1, 0.1, 1) * 100);
      if (sel.length === 0) titulo.textContent = "Canetas & Texturas";
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Tipo de Caneta</span>
          <div class="lousa-pinceis-grid">
            ${penPresets.map(
              (p) => `
              <button type="button" class="lousa-pincel-btn ${penTypeAtivo === p.id ? "ativo" : ""}" data-pen-type="${p.id}" title="${p.desc || p.nome}">
                ${penIcons[p.id] || SVG_ICONS.pen}
                <span>${p.curto || p.nome}</span>
              </button>`
            ).join("")}
          </div>
        </div>
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Textura do Traço</span>
          <div class="lousa-prop-linha lousa-textura-pills">
            ${strokeTextures.map(
              (t) => `<button type="button" class="lousa-pill-btn ${toolOpts.penTexture === t.id ? "ativo" : ""}" data-pen-texture="${t.id}">${t.nome}</button>`
            ).join("")}
          </div>
        </div>
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Cor, Ponta &amp; Opacidade</span>
          <div class="lousa-prop-linha">
            <label>Cor <input type="color" id="lousa-opt-pen-cor" value="${toolOpts.penColor}"></label>
            <label>Ponta <input type="number" id="lousa-opt-pen-w" min="1" max="40" value="${toolOpts.penWidth}"></label>
          </div>
          <div class="lousa-prop-linha lousa-swatches-rapidos">
            ${PEN_QUICK_PALETTE.map(
              (c) => `<button type="button" class="lousa-cor-bolinha ${toolOpts.penColor.toLowerCase() === c.toLowerCase() ? "ativo" : ""}" data-pen-swatch="${c}" style="background:${c};" title="${c}"></button>`
            ).join("")}
          </div>
          <div class="lousa-prop-linha">
            <label style="width:100%;">Opacidade: <b id="lousa-opt-pen-op-lbl">${opPct}%</b>
              <input type="range" id="lousa-opt-pen-op" min="15" max="100" step="1" value="${opPct}" style="width:100%;margin-top:3px;">
            </label>
          </div>
          <span class="lousa-prop-titulo" style="margin-top:4px;">Mesa Digitalizadora</span>
          <div class="lousa-prop-linha">
            <label style="width:100%;">Estabilizador: <b id="lousa-opt-estab-lbl">${cfgMesa.estabilizador}%</b>
              <input type="range" id="lousa-opt-estab" min="0" max="100" step="1" value="${cfgMesa.estabilizador}" style="width:100%;margin-top:3px;">
            </label>
          </div>
          <label class="lousa-prop-linha" style="gap:6px;cursor:pointer;">
            <input type="checkbox" id="lousa-opt-pen-pressure" ${cfgMesa.pressaoAtiva ? "checked" : ""}>
            <span>Sensibilidade à pressão (${cfgMesa.curvaPressao})</span>
          </label>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn ativo" id="lousa-btn-abrir-config-mesa-insp" style="width:100%;justify-content:center;">⚙ Configurar Mesa Digitalizadora</button>
          </div>
          <div class="lousa-prop-linha" style="font-size:11px;opacity:0.78;">
            ${tabletDetected ? "✓ Caneta / Mesa detectada" : "Dica: atalhos B/P, [ e ] espessura"}
          </div>
        </div>
      `;
    } else if (activeTool === "shape") {
      if (sel.length === 0) titulo.textContent = "Formas & Setas";
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Forma (RF07)</span>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn ${toolOpts.shapeType === "rect" ? "ativo" : ""}" data-shape="rect">${SVG_ICONS.rect} Ret</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.shapeType === "ellipse" ? "ativo" : ""}" data-shape="ellipse">${SVG_ICONS.ellipse} Elipse</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.shapeType === "polygon" ? "ativo" : ""}" data-shape="polygon">${SVG_ICONS.polygon} Polí</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.shapeType === "line" ? "ativo" : ""}" data-shape="line">${SVG_ICONS.line} Linha</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.shapeType === "arrow" ? "ativo" : ""}" data-shape="arrow">${SVG_ICONS.arrow} Seta</button>
          </div>
          <div class="lousa-prop-linha">
            <label>Borda <input type="color" id="lousa-opt-shape-stroke" value="${toolOpts.shapeStroke}"></label>
            <label>Esp. <input type="number" id="lousa-opt-shape-sw" min="1" max="20" value="${toolOpts.shapeStrokeWidth}"></label>
          </div>
        </div>
      `;
    } else if (activeTool === "crochet") {
      const tecSimb = toolOpts.symbolTecnica === "trico" ? "trico" : "croche";
      const listaSimb = tecSimb === "trico" ? SIMBOLOS_TRICO : SIMBOLOS_CROCHE;
      if (sel.length === 0) titulo.textContent = tecSimb === "trico" ? "Símbolos de Tricô" : "Símbolos de Crochê";
      html += `
        <div class="lousa-prop-grupo">
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn ${tecSimb === "croche" ? "ativo" : ""}" data-lousa-simb-tec="croche">Crochê</button>
            <button type="button" class="lousa-pill-btn ${tecSimb === "trico" ? "ativo" : ""}" data-lousa-simb-tec="trico">Tricô</button>
          </div>
          <span class="lousa-prop-titulo">Biblioteca CYC — ${tecSimb === "trico" ? "Tricô" : "Crochê"} (Clique ou Arraste)</span>
          <div class="lousa-prop-linha">
            <label>Cor <input type="color" id="lousa-opt-croche-cor" value="${toolOpts.crochetColor}"></label>
          </div>
          <div class="lousa-simbolos-grid">
            ${listaSimb.map(
              (s) => `
              <button type="button" class="lousa-simbolo-card" draggable="true" data-simbolo="${s.id}" title="${s.nome} (${s.sigla})">
                <svg viewBox="-12 -14 24 28">${s.svg}</svg>
                <span>${s.sigla}</span>
              </button>`
            ).join("")}
          </div>
        </div>
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Disposição Circular / Mandala (RF12)</span>
          <div class="lousa-prop-linha">
            <label>Qtd <input type="number" id="lousa-mandala-qtd" min="3" max="120" value="12"></label>
            <label>Raio <input type="number" id="lousa-mandala-raio" min="20" max="800" value="110"></label>
          </div>
          <div class="lousa-prop-linha">
            <label>Âng. Ini <input type="number" id="lousa-mandala-a0" value="0"></label>
            <label>Fim <input type="number" id="lousa-mandala-a1" value="360"></label>
          </div>
          <button type="button" class="lousa-pill-btn ativo" id="lousa-btn-gerar-mandala">Gerar Arco / Círculo</button>
        </div>
      `;
    } else if (activeTool === "matrix") {
      if (sel.length === 0) titulo.textContent = "Grade Jacquard / Pixel";
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Ferramentas de Matriz (RF15)</span>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn ${toolOpts.matrixSubTool === "pencil" ? "ativo" : ""}" data-mtool="pencil">${SVG_ICONS.pen} Lápis</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.matrixSubTool === "eraser" ? "ativo" : ""}" data-mtool="eraser">${SVG_ICONS.eraser} Borracha</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.matrixSubTool === "bucket" ? "ativo" : ""}" data-mtool="bucket">${SVG_ICONS.bucket} Balde</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.matrixSubTool === "eyedropper" ? "ativo" : ""}" data-mtool="eyedropper">${SVG_ICONS.eyedropper} Gotas</button>
          </div>
          <div class="lousa-prop-linha">
            <label>Cor <input type="color" id="lousa-opt-mat-cor" value="${toolOpts.matrixColor}"></label>
            <button type="button" class="lousa-pill-btn ${toolOpts.matrixSymH ? "ativo" : ""}" id="lousa-opt-sym-h" title="Simetria Horizontal">${SVG_ICONS.symH} Sim. H</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.matrixSymV ? "ativo" : ""}" id="lousa-opt-sym-v" title="Simetria Vertical">${SVG_ICONS.symV} Sim. V</button>
          </div>
        </div>
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Nova Matriz (RF14)</span>
          <div class="lousa-prop-linha">
            <label>Cols <input type="number" id="lousa-mat-cols" min="2" max="100" value="24"></label>
            <label>Lins <input type="number" id="lousa-mat-rows" min="2" max="100" value="24"></label>
          </div>
          <button type="button" class="lousa-pill-btn ativo" id="lousa-btn-nova-matriz">Inserir Matriz</button>
          ${projAtivo?.grafico?.pixels ? `<button type="button" class="lousa-pill-btn" id="lousa-btn-import-graf-proj">Importar Gráfico do Projeto</button>` : ""}
          <button type="button" class="lousa-pill-btn" data-lousa-goto="editor-graficos">${SVG_ICONS.ext} Abrir Editor de Gráficos</button>
        </div>
      `;
    } else if (activeTool === "text") {
      if (sel.length === 0) titulo.textContent = "Notas & Texto";
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Sticky Notes &amp; Texto (RF17)</span>
          <div class="lousa-prop-linha">
            ${STICKY_COLORS.map(
              (c) => `<button type="button" class="lousa-cor-bolinha" data-sticky-cor="${c}" style="background:${c};width:20px;height:20px;cursor:pointer;" title="Cor da nota"></button>`
            ).join("")}
          </div>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn ativo" id="lousa-btn-add-sticky">${SVG_ICONS.sticky} Novo Post-it</button>
            <button type="button" class="lousa-pill-btn" id="lousa-btn-add-texto">T Caixa de Texto</button>
          </div>
          ${projAtivo?.receita?.texto ? `<button type="button" class="lousa-pill-btn" id="lousa-btn-import-receita">Colar Receita do Projeto</button>` : ""}
          <button type="button" class="lousa-pill-btn" data-lousa-goto="receitas">${SVG_ICONS.ext} Abrir Receitas</button>
        </div>
      `;
    } else if (activeTool === "eraser") {
      if (sel.length === 0) titulo.textContent = "Borracha";
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Modo da Borracha</span>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn ${toolOpts.eraserMode === "partial" ? "ativo" : ""}" data-eraser-mode="partial" title="Apaga apenas o trecho tocado do traço">${SVG_ICONS.eraser} Parcial</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.eraserMode === "stroke" ? "ativo" : ""}" data-eraser-mode="stroke" title="Apaga o traço inteiro ao tocá-lo">${SVG_ICONS.pen} Traço</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.eraserMode === "object" ? "ativo" : ""}" data-eraser-mode="object" title="Apaga qualquer elemento destravado (formas, notas, imagens, símbolos...)">${SVG_ICONS.trash} Objeto</button>
          </div>
          <div class="lousa-prop-linha">
            <label style="width:100%;">Tamanho: <b id="lousa-opt-eraser-size-lbl">${toolOpts.eraserSize}px</b>
              <input type="range" id="lousa-opt-eraser-size" min="4" max="120" step="2" value="${toolOpts.eraserSize}" style="width:100%;margin-top:3px;">
            </label>
          </div>
          <div class="lousa-prop-linha" style="font-size:11px;opacity:0.78;line-height:1.45;">
            ${toolOpts.eraserMode === "partial" ? "Apaga só a parte do pincel que você passar por cima e limpa células do Jacquard." : toolOpts.eraserMode === "stroke" ? "Remove o traço de pincel inteiro ao tocá-lo e limpa células do Jacquard." : "Remove qualquer elemento tocado. Itens travados ficam protegidos."}
            <br>Atalhos: <b>E</b> borracha, <b>[</b> e <b>]</b> tamanho, <b>Ctrl+Z</b> desfaz.
          </div>
        </div>
      `;
    } else if (activeTool === "palette") {
      if (sel.length === 0) titulo.textContent = "Paleta & Fios";
      const resumo = calcularResumoCores();
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Nova Amostra de Fio (RF19)</span>
          <div class="lousa-prop-linha">
            <input type="color" id="lousa-swatch-hex" value="${toolOpts.swatchColor}">
            <input type="text" id="lousa-swatch-nome" placeholder="Nome / Cor" style="width:140px">
          </div>
          <div class="lousa-prop-linha">
            <input type="text" id="lousa-swatch-marca" placeholder="Marca" style="width:92px">
            <input type="text" id="lousa-swatch-lote" placeholder="Lote" style="width:74px">
          </div>
          <button type="button" class="lousa-pill-btn ativo" id="lousa-btn-add-swatch">+ Adicionar Amostra</button>
        </div>
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Fios do Inventário</span>
          <div id="lousa-fios-inventario" class="lousa-paleta-resumo"><span style="opacity:.65">Carregando fios...</span></div>
          <button type="button" class="lousa-pill-btn" data-lousa-goto="fios">${SVG_ICONS.ext} Abrir Inventário de Fios</button>
        </div>
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Cores na Lousa (${resumo.length})</span>
          <div class="lousa-paleta-resumo">
            ${resumo.map((r) => `<span class="lousa-cor-chip" data-pick-cor="${r.hex}" title="Usar cor"><i class="lousa-cor-bolinha" style="background:${r.hex}"></i>${r.hex} (${r.count})</span>`).join("") || "<span style='opacity:.65'>Nenhuma cor ainda</span>"}
          </div>
        </div>
      `;
    } else if (sel.length === 0) {
      titulo.textContent = "A Lousa";
      html += `
        <div style="opacity:.8;line-height:1.5">Selecione uma ferramenta na barra inferior ou dê <b>duplo clique</b> em uma nota para editar. Use <b>Ctrl+V</b> para colar imagens.</div>
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Atalhos de Integração</span>
          <button type="button" class="lousa-pill-btn" data-lousa-goto="projetos">${SVG_ICONS.ext} Gerenciador de Projetos</button>
          <button type="button" class="lousa-pill-btn" data-lousa-goto="fios">${SVG_ICONS.ext} Inventário de Fios</button>
          <button type="button" class="lousa-pill-btn" data-lousa-goto="editor-graficos">${SVG_ICONS.ext} Editor de Gráficos</button>
        </div>
      `;
    }

    corpo.innerHTML = html;
    vincularEventosInspetor(corpo);
    sincronizarRecolhimentoInspetor();
    if (activeTool === "palette") carregarFiosInventario();
  }

  function atualizarEstadoBotaoInspetor() {
    const painel = document.getElementById("lousa-inspetor");
    const btn = document.getElementById("lousa-btn-toggle-inspetor");
    if (!painel || !btn) return;
    const recolhido = painel.classList.contains("recolhido");
    btn.textContent = recolhido ? "▴" : "▾";
    btn.setAttribute("aria-expanded", String(!recolhido));
  }

  function sincronizarRecolhimentoInspetor() {
    const painel = document.getElementById("lousa-inspetor");
    if (!painel) return;
    const ehMobile = typeof window !== "undefined" && window.innerWidth <= 768;
    if (ehMobile) {
      // No mobile (<= 768px), o bottom sheet permanece recolhido por padrão até o usuário expandir
      atualizarEstadoBotaoInspetor();
      return;
    }
    const sel = obterSelecionados();
    const ferramentasCriacao = ["pen", "eraser", "shape", "crochet", "matrix", "text", "palette"];
    const deveRecolher = (activeTool === "select" || activeTool === "pan") && sel.length === 0;
    const deveExpandir = sel.length > 0 || ferramentasCriacao.includes(activeTool);
    if (deveRecolher) {
      painel.classList.add("recolhido");
    } else if (deveExpandir) {
      painel.classList.remove("recolhido");
    }
    atualizarEstadoBotaoInspetor();
  }

  function atualizarAlturaHudTopo() {
    const shell = document.getElementById("lousa-shell");
    const hud = document.querySelector("#secao-lousa .lousa-hud-topo");
    if (!shell || !hud) return;
    const altura = Math.ceil(hud.getBoundingClientRect().height || hud.offsetHeight || 56);
    if (altura > 0) {
      shell.style.setProperty("--lousa-hud-altura", `${altura}px`);
    }
  }

  function atualizarIndicadorScrollDock() {
    const dock = document.getElementById("lousa-dock");
    if (!dock) return;
    const temOverflow = dock.scrollWidth - dock.clientWidth > 4;
    if (!temOverflow) {
      dock.classList.remove("tem-scroll-esq", "tem-scroll-dir");
      return;
    }
    dock.classList.toggle("tem-scroll-esq", dock.scrollLeft > 4);
    dock.classList.toggle("tem-scroll-dir", dock.scrollLeft + dock.clientWidth < dock.scrollWidth - 4);
  }

  async function carregarFiosInventario() {
    const el = document.getElementById("lousa-fios-inventario");
    if (!el || typeof BancoDadosPT === "undefined" || typeof BancoDadosPT.listar !== "function") return;
    try {
      const fios = await BancoDadosPT.listar("fios");
      if (!fios || fios.length === 0) {
        el.innerHTML = `<span style="opacity:.65">Nenhum fio cadastrado</span>`;
        return;
      }
      el.classList.remove("lousa-paleta-resumo");
      el.classList.add("lousa-fios-inv-lista");
      el.innerHTML = fios.slice(0, 16).map((f) => {
        const hex = f.cor_hex || "#c9a0dc";
        const nome = String(f.nome || f.cor_nome || "Fio").replace(/</g, "&lt;");
        return `
          <div class="lousa-fio-inv-item">
            <button type="button" class="lousa-fio-inv-cor" data-inv-fio-cor="${hex}" data-inv-fio-nome="${nome}" title="Aplicar cor ${hex} ao pincel">
              <i class="lousa-cor-bolinha" style="background:${hex}"></i>
              <span>${nome}</span>
            </button>
            <button type="button" class="lousa-fio-card-btn" data-inv-fio-card="${f.id}" title="Inserir cartão completo de ${nome} na Lousa">+ Card</button>
          </div>
        `;
      }).join("");
      el.querySelectorAll("[data-inv-fio-cor]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const hex = btn.dataset.invFioCor;
          if (!hex) return;
          toolOpts.penColor = hex;
          toolOpts.matrixColor = hex;
          toolOpts.swatchColor = hex;
          toolOpts.crochetColor = hex;
          sincronizarCursorCanvas();
          mostrarToast(`Cor de "${btn.dataset.invFioNome}" (${hex}) aplicada ao pincel`);
        });
      });
      el.querySelectorAll("[data-inv-fio-card]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const fio = fios.find((x) => String(x.id) === String(btn.dataset.invFioCard));
          if (fio) {
            inserirAmostraCor({
              hex: fio.cor_hex || "#c9a0dc",
              nome: fio.nome || fio.cor_nome || "Fio",
              marca: fio.marca || "",
              lote: fio.lote || "",
              tex: fio.tex || "",
              agulha: fio.agulha || "",
              formato: "card"
            });
            mostrarToast(`Card do fio "${fio.nome || fio.cor_nome || "Fio"}" inserido na Lousa`);
          }
        });
      });
    } catch {
      el.innerHTML = `<span style="opacity:.65">Erro ao carregar fios</span>`;
    }
  }

  function calcularResumoCores() {
    const counts = new Map();
    const add = (hex) => {
      if (!hex || typeof hex !== "string" || !hex.startsWith("#")) return;
      const h = hex.toLowerCase();
      counts.set(h, (counts.get(h) || 0) + 1);
    };
    for (const n of state.nodes) {
      if (n.styles?.color) add(n.styles.color);
      if (n.styles?.stroke) add(n.styles.stroke);
      if (n.meta?.hex) add(n.meta.hex);
      if (n.type === "matrix" && n.cells) {
        for (const k in n.cells) add(n.cells[k]);
      }
    }
    return [...counts.entries()].map(([hex, count]) => ({ hex, count })).sort((a, b) => b.count - a.count);
  }

  function vincularEventosInspetor(corpo) {
    corpo.querySelectorAll("[data-act]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const act = btn.dataset.act;
        if (act === "front" || act === "back" || act === "forward" || act === "backward") alterarZIndex(act);
        else if (act === "group") agruparSelecionados();
        else if (act === "ungroup") desagruparSelecionados();
        else if (act === "lock") alternarTravaSelecionados();
        else if (act === "dup") duplicarSelecionados();
        else if (act === "del") excluirSelecionados();
        else if (act === "rot90") {
          const s = obterSelecionados()[0];
          if (s) { registrarHistorico(); s.rotation = (s.rotation || 0) + Math.PI / 2; solicitarRender(); }
        } else if (act === "cropCenter") {
          const s = obterSelecionados()[0];
          if (s && s.type === "image") {
            registrarHistorico();
            const nw = s.naturalWidth || s.width;
            const nh = s.naturalHeight || s.height;
            s.crop = { sx: nw * 0.125, sy: nh * 0.125, sw: nw * 0.75, sh: nh * 0.75 };
            solicitarRender();
          }
        } else if (act === "cropReset") {
          const s = obterSelecionados()[0];
          if (s && s.type === "image") {
            registrarHistorico();
            s.crop = { sx: 0, sy: 0, sw: s.naturalWidth || s.width, sh: s.naturalHeight || s.height };
            solicitarRender();
          }
        } else if (act === "traceLock") {
          const s = obterSelecionados()[0];
          if (s && s.type === "image") {
            registrarHistorico();
            s.styles = { ...(s.styles || {}), opacity: 0.45 };
            s.locked = true;
            atualizarInspetor();
            agendarSalvamento();
            solicitarRender();
            mostrarToast("Imagem travada como referência (45% opacidade)");
          }
        }
      });
    });

    const sliderOp = corpo.querySelector("#lousa-img-opacity");
    if (sliderOp) {
      let historicoOpRegistrado = false;
      sliderOp.addEventListener("pointerdown", () => { historicoOpRegistrado = false; });
      sliderOp.addEventListener("input", (e) => {
        const s = obterSelecionados()[0];
        if (!s || s.type !== "image") return;
        if (!historicoOpRegistrado) {
          registrarHistorico();
          historicoOpRegistrado = true;
        }
        const pct = clamp(Number(e.target.value) || 100, 15, 100);
        s.styles = { ...(s.styles || {}), opacity: pct / 100 };
        const lbl = corpo.querySelector("#lousa-img-opacity-lbl");
        if (lbl) lbl.textContent = `${pct}%`;
        solicitarRender();
      });
      sliderOp.addEventListener("change", () => {
        historicoOpRegistrado = false;
        agendarSalvamento();
      });
    }

    corpo.querySelectorAll("[data-align]").forEach((btn) => {
      btn.addEventListener("click", () => alinharSelecionados(btn.dataset.align));
    });

    corpo.querySelector("#lousa-opt-pen-cor")?.addEventListener("input", (e) => { toolOpts.penColor = e.target.value; sincronizarCursorCanvas(); });
    corpo.querySelector("#lousa-opt-pen-w")?.addEventListener("change", (e) => { toolOpts.penWidth = clamp(Number(e.target.value), 1, 40); sincronizarCursorCanvas(); });
    corpo.querySelectorAll("[data-pen-type]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tipo = btn.dataset.penType;
        toolOpts.penType = tipo;
        toolOpts.penHighlighter = tipo === "highlighter";
        const preset = typeof window !== "undefined" ? window.LousaPinceis?.obterPreset?.(tipo) : null;
        if (preset) {
          toolOpts.penTexture = preset.defaultTexture;
          toolOpts.penOpacity = preset.defaultOpacity;
        }
        atualizarInspetor();
        sincronizarCursorCanvas();
        solicitarRender();
      });
    });
    corpo.querySelectorAll("[data-pen-texture]").forEach((btn) => {
      btn.addEventListener("click", () => {
        toolOpts.penTexture = btn.dataset.penTexture;
        atualizarInspetor();
      });
    });
    corpo.querySelectorAll("[data-pen-swatch]").forEach((btn) => {
      btn.addEventListener("click", () => {
        toolOpts.penColor = btn.dataset.penSwatch;
        atualizarInspetor();
        sincronizarCursorCanvas();
      });
    });
    corpo.querySelector("#lousa-opt-pen-op")?.addEventListener("input", (e) => {
      const pct = clamp(Number(e.target.value) || 100, 15, 100);
      toolOpts.penOpacity = pct / 100;
      const lbl = corpo.querySelector("#lousa-opt-pen-op-lbl");
      if (lbl) lbl.textContent = `${pct}%`;
    });
    corpo.querySelector("#lousa-opt-estab")?.addEventListener("input", (e) => {
      const val = clamp(Number(e.target.value) || 0, 0, 100);
      const lbl = corpo.querySelector("#lousa-opt-estab-lbl");
      if (lbl) lbl.textContent = `${val}%`;
      if (typeof window !== "undefined" && window.MesaDigitalizadoraPT?.salvarConfig) {
        window.MesaDigitalizadoraPT.salvarConfig({ estabilizador: val });
      }
    });
    corpo.querySelector("#lousa-opt-pen-pressure")?.addEventListener("change", (e) => {
      toolOpts.penPressure = Boolean(e.target.checked);
      if (typeof window !== "undefined" && window.MesaDigitalizadoraPT?.salvarConfig) {
        window.MesaDigitalizadoraPT.salvarConfig({ pressaoAtiva: toolOpts.penPressure });
      }
    });
    corpo.querySelector("#lousa-btn-abrir-config-mesa-insp")?.addEventListener("click", () => {
      if (typeof window !== "undefined" && window.MesaConfigModalPT?.abrir) {
        window.MesaConfigModalPT.abrir();
      }
    });
    corpo.querySelectorAll("[data-eraser-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        toolOpts.eraserMode = btn.dataset.eraserMode;
        atualizarInspetor();
        sincronizarCursorCanvas();
        solicitarRender();
      });
    });
    corpo.querySelector("#lousa-opt-eraser-size")?.addEventListener("input", (e) => {
      toolOpts.eraserSize = clamp(Number(e.target.value) || 20, 4, 120);
      const lbl = corpo.querySelector("#lousa-opt-eraser-size-lbl");
      if (lbl) lbl.textContent = `${toolOpts.eraserSize}px`;
      sincronizarCursorCanvas();
      solicitarRender();
    });

    corpo.querySelectorAll("[data-shape]").forEach((b) => {
      b.addEventListener("click", () => { toolOpts.shapeType = b.dataset.shape; atualizarInspetor(); });
    });
    corpo.querySelector("#lousa-opt-shape-stroke")?.addEventListener("input", (e) => { toolOpts.shapeStroke = e.target.value; });
    corpo.querySelector("#lousa-opt-shape-sw")?.addEventListener("change", (e) => { toolOpts.shapeStrokeWidth = clamp(Number(e.target.value), 1, 20); });

    corpo.querySelectorAll("[data-lousa-simb-tec]").forEach((b) => {
      b.addEventListener("click", () => {
        toolOpts.symbolTecnica = b.dataset.lousaSimbTec === "trico" ? "trico" : "croche";
        toolOpts.crochetSymbol = toolOpts.symbolTecnica === "trico" ? "trico_meia" : "pa";
        atualizarInspetor();
      });
    });

    corpo.querySelector("#lousa-opt-croche-cor")?.addEventListener("input", (e) => { toolOpts.crochetColor = e.target.value; });
    corpo.querySelectorAll("[data-simbolo]").forEach((card) => {
      card.addEventListener("click", () => {
        toolOpts.crochetSymbol = card.dataset.simbolo;
        inserirSimboloCroche(card.dataset.simbolo);
      });
      card.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/lousa-simbolo", card.dataset.simbolo);
      });
    });

    corpo.querySelector("#lousa-btn-gerar-mandala")?.addEventListener("click", () => {
      gerarDisposicaoCircular({
        symbolId: toolOpts.crochetSymbol,
        count: corpo.querySelector("#lousa-mandala-qtd")?.value,
        radius: corpo.querySelector("#lousa-mandala-raio")?.value,
        startDeg: corpo.querySelector("#lousa-mandala-a0")?.value,
        endDeg: corpo.querySelector("#lousa-mandala-a1")?.value,
        autoRotate: true
      });
    });

    corpo.querySelectorAll("[data-mtool]").forEach((b) => {
      b.addEventListener("click", () => { toolOpts.matrixSubTool = b.dataset.mtool; atualizarInspetor(); });
    });
    corpo.querySelector("#lousa-opt-mat-cor")?.addEventListener("input", (e) => { toolOpts.matrixColor = e.target.value; });
    corpo.querySelector("#lousa-opt-sym-h")?.addEventListener("click", () => { toolOpts.matrixSymH = !toolOpts.matrixSymH; atualizarInspetor(); });
    corpo.querySelector("#lousa-opt-sym-v")?.addEventListener("click", () => { toolOpts.matrixSymV = !toolOpts.matrixSymV; atualizarInspetor(); });
    corpo.querySelectorAll("[data-lousa-goto]").forEach((btn) => {
      btn.addEventListener("click", () => irParaFerramentaSistema(btn.dataset.lousaGoto));
    });

    corpo.querySelector("#lousa-btn-import-graf-proj")?.addEventListener("click", () => {
      const proj = obterProjetoAtivoSafe();
      const g = proj?.grafico;
      if (!g || !g.pixels) return;
      const cols = g.largura || 20;
      const rows = g.altura || 20;
      const node = inserirMatrizJacquard(cols, rows);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const val = Array.isArray(g.pixels[r]) ? g.pixels[r][c] : g.pixels[`${c},${r}`];
          if (val) node.cells[`${c},${r}`] = val;
        }
      }
      solicitarRender();
      mostrarToast("Gráfico do projeto importado como Matriz!");
    });

    corpo.querySelector("#lousa-btn-import-receita")?.addEventListener("click", () => {
      const proj = obterProjetoAtivoSafe();
      const txt = proj?.receita?.texto;
      if (!txt) return;
      const center = canvasToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
      adicionarNode({
        type: "sticky",
        x: center.x - 110,
        y: center.y - 90,
        width: 220,
        height: 180,
        text: txt.slice(0, 320),
        styles: { bgColor: toolOpts.stickyColor, color: "#1b1f3b", fontSize: 13.5, bold: false, italic: false, align: "left" }
      });
      mostrarToast("Trecho da receita colado na Lousa!");
    });

    corpo.querySelector("#lousa-btn-nova-matriz")?.addEventListener("click", () => {
      inserirMatrizJacquard(
        corpo.querySelector("#lousa-mat-cols")?.value,
        corpo.querySelector("#lousa-mat-rows")?.value
      );
    });

    corpo.querySelectorAll("[data-sticky-cor]").forEach((b) => {
      b.addEventListener("click", () => { toolOpts.stickyColor = b.dataset.stickyCor; });
    });
    corpo.querySelector("#lousa-btn-add-sticky")?.addEventListener("click", () => inserirNotaOuTexto(true));
    corpo.querySelector("#lousa-btn-add-texto")?.addEventListener("click", () => inserirNotaOuTexto(false));

    corpo.querySelector("#lousa-btn-add-swatch")?.addEventListener("click", () => {
      inserirAmostraCor({
        hex: corpo.querySelector("#lousa-swatch-hex")?.value,
        nome: corpo.querySelector("#lousa-swatch-nome")?.value,
        marca: corpo.querySelector("#lousa-swatch-marca")?.value,
        lote: corpo.querySelector("#lousa-swatch-lote")?.value
      });
    });
    corpo.querySelectorAll("[data-pick-cor]").forEach((chip) => {
      chip.addEventListener("click", () => {
        toolOpts.penColor = chip.dataset.pickCor;
        toolOpts.matrixColor = chip.dataset.pickCor;
        toolOpts.swatchColor = chip.dataset.pickCor;
        mostrarToast(`Cor selecionada: ${chip.dataset.pickCor}`);
      });
    });
  }


  // --------------------------------------------------------------------------
  // CONTROLES DE UI, ATALHOS E INICIALIZAÇÃO
  // --------------------------------------------------------------------------
  function definirFerramenta(tool) {
    activeTool = tool;
    document.querySelectorAll(".lousa-dock-btn").forEach((b) => {
      b.classList.toggle("ativo", b.dataset.lousaTool === tool);
    });
    if (tool !== "eraser" && hoverEraserScreen) {
      hoverEraserScreen = null;
    }
    sincronizarCursorCanvas();
    solicitarRender();
    if (tool === "image") {
      document.getElementById("lousa-input-imagem")?.click();
    }
    atualizarInspetor();
  }

  function sincronizarControlesTopo() {
    const sel = document.getElementById("lousa-select-grade");
    if (sel) sel.value = state.grid.mode;
    const selPapel = document.getElementById("lousa-select-papel");
    if (selPapel) selPapel.value = state.backgroundTexture || "liso";
    document.getElementById("lousa-btn-snap")?.classList.toggle("ativo", state.grid.snap);
    document.getElementById("lousa-btn-regua-h")?.classList.toggle("ativo", state.guides.h.enabled);
    document.getElementById("lousa-btn-regua-v")?.classList.toggle("ativo", state.guides.v.enabled);
    atualizarZoomHUD();
  }

  function redimensionarCanvas() {
    if (!canvas) return;
    const cont = document.getElementById("lousa-canvas-container");
    if (!cont) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cont.clientWidth;
    const h = cont.clientHeight;
    if (w > 0 && h > 0) {
      const tw = Math.round(w * dpr);
      const th = Math.round(h * dpr);
      canvas.width = tw;
      canvas.height = th;
      if (activeCanvas) {
        activeCanvas.width = tw;
        activeCanvas.height = th;
      }
      cachedCanvasRect = canvas.getBoundingClientRect();
      if (state.camera.x === 0 && state.camera.y === 0 && state.nodes.length === 0) {
        state.camera.x = w / 2;
        state.camera.y = h / 2;
      }
      solicitarRender();
    }
  }

  function vincularEventos() {
    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", resetarEstadoPonteiro);
    canvas.addEventListener("lostpointercapture", resetarEstadoPonteiro);
    canvas.addEventListener("pointerenter", () => {
      pointerInsideCanvas = true;
      atualizarCanvasRectCache();
      sincronizarCursorCanvas();
    });
    canvas.addEventListener("pointerleave", () => {
      pointerInsideCanvas = false;
      hoverPenScreen = null;
      hoverEraserScreen = null;
      sincronizarCursorCanvas();
      solicitarRender();
    });
    window.addEventListener("blur", () => {
      spacePressed = false;
      shiftPressed = false;
      expressHoldState = null;
      pointerInsideCanvas = false;
      resetarEstadoPonteiro();
    });
    canvas.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    canvas.addEventListener("dblclick", onDoubleClick);

    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = atualizarCanvasRectCache();
        const pos = getCanvasPos(e, rect);
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        aplicarZoom(state.camera.zoom * factor, pos.x, pos.y);
      },
      { passive: false }
    );

    // Drag & Drop de símbolos ou imagens no canvas
    canvas.addEventListener("dragover", (e) => e.preventDefault());
    canvas.addEventListener("drop", (e) => {
      e.preventDefault();
      const rect = atualizarCanvasRectCache();
      const world = screenToWorld(e.clientX, e.clientY, rect);
      const sym = e.dataTransfer.getData("text/lousa-simbolo");
      if (sym) {
        inserirSimboloCroche(sym, world.x, world.y);
        return;
      }
      if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        for (const f of e.dataTransfer.files) processarArquivoImagem(f, world.x, world.y);
      }
    });

    // Dock tools
    document.querySelectorAll(".lousa-dock-btn").forEach((b) => {
      b.addEventListener("click", () => definirFerramenta(b.dataset.lousaTool));
    });

    // Topo
    document.getElementById("lousa-btn-undo")?.addEventListener("click", desfazer);
    document.getElementById("lousa-btn-redo")?.addEventListener("click", refazer);
    document.getElementById("lousa-select-grade")?.addEventListener("change", (e) => {
      const modo = e.target.value;
      if (modo === "gauge") {
        popularSelectBancoAmostras();
        document.getElementById("lousa-modal-gauge").hidden = false;
      }
      state.grid.mode = modo;
      agendarSalvamento();
      solicitarRender();
    });
    document.getElementById("lousa-select-papel")?.addEventListener("change", (e) => {
      state.backgroundTexture = e.target.value || "liso";
      agendarSalvamento();
      solicitarRender();
    });

    // Seletor de Projeto no Topo da Lousa
    const btnProj = document.getElementById("lousa-btn-projeto");
    const menuProj = document.getElementById("lousa-menu-projeto");
    btnProj?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (menuProj) {
        menuProj.hidden = !menuProj.hidden;
        if (!menuProj.hidden) atualizarListaRapidaProjetos();
      }
    });
    document.addEventListener("click", () => {
      if (menuProj && !menuProj.hidden) menuProj.hidden = true;
    });
    document.getElementById("lousa-proj-abrir-gerenciador")?.addEventListener("click", () => {
      if (menuProj) menuProj.hidden = true;
      irParaFerramentaSistema("projetos");
    });

    // Seleção de amostra do Banco de Amostras no Modal Gauge
    document.getElementById("lousa-gauge-banco-select")?.addEventListener("change", (e) => {
      const opt = e.target.selectedOptions?.[0];
      if (!opt || !opt.value) return;
      document.getElementById("lousa-gauge-pts").value = opt.dataset.pts || 18;
      document.getElementById("lousa-gauge-carr").value = opt.dataset.carr || 22;
      document.getElementById("lousa-gauge-larg").value = opt.dataset.larg || 10;
      document.getElementById("lousa-gauge-alt").value = opt.dataset.alt || 10;
    });
    document.getElementById("lousa-btn-snap")?.addEventListener("click", (e) => {
      state.grid.snap = !state.grid.snap;
      e.currentTarget.classList.toggle("ativo", state.grid.snap);
      agendarSalvamento();
    });
    document.getElementById("lousa-btn-regua-h")?.addEventListener("click", (e) => {
      state.guides.h.enabled = !state.guides.h.enabled;
      if (state.guides.h.enabled) state.guides.h.y = canvasToWorld(0, canvas.clientHeight / 2).y;
      e.currentTarget.classList.toggle("ativo", state.guides.h.enabled);
      solicitarRender();
    });
    document.getElementById("lousa-btn-regua-v")?.addEventListener("click", (e) => {
      state.guides.v.enabled = !state.guides.v.enabled;
      if (state.guides.v.enabled) state.guides.v.x = canvasToWorld(canvas.clientWidth / 2, 0).x;
      e.currentTarget.classList.toggle("ativo", state.guides.v.enabled);
      solicitarRender();
    });

    // Zoom HUD & Chip Voltar ao Desenho
    document.getElementById("lousa-zoom-in")?.addEventListener("click", () => aplicarZoom(state.camera.zoom * 1.25));
    document.getElementById("lousa-zoom-out")?.addEventListener("click", () => aplicarZoom(state.camera.zoom / 1.25));
    document.getElementById("lousa-zoom-reset")?.addEventListener("click", () => aplicarZoom(1));
    document.getElementById("lousa-zoom-fit")?.addEventListener("click", ajustarATela);
    document.getElementById("lousa-btn-voltar-conteudo")?.addEventListener("click", ajustarATela);

    // Minimap clique/arraste
    document.getElementById("lousa-minimap-toggle")?.addEventListener("click", () => {
      document.getElementById("lousa-minimap-wrap")?.classList.toggle("oculto");
    });
    minimapCanvas?.addEventListener("pointerdown", (e) => {
      const rect = minimapCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const b = calcularBoundsTodos();
      const pad = 120;
      const spanW = Math.max(400, b.maxX - b.minX + pad * 2);
      const spanH = Math.max(300, b.maxY - b.minY + pad * 2);
      const scale = Math.min(minimapCanvas.width / spanW, minimapCanvas.height / spanH);
      const wx = (mx - (minimapCanvas.width - spanW * scale) / 2) / scale + (b.minX - pad);
      const wy = (my - (minimapCanvas.height - spanH * scale) / 2) / scale + (b.minY - pad);
      state.camera.x = canvas.clientWidth / 2 - wx * state.camera.zoom;
      state.camera.y = canvas.clientHeight / 2 - wy * state.camera.zoom;
      solicitarRender();
    });

    // Inspetor toggle (botão e cabeçalho clicável no mobile)
    const alternarInspetor = () => {
      document.getElementById("lousa-inspetor")?.classList.toggle("recolhido");
      atualizarEstadoBotaoInspetor();
    };
    document.getElementById("lousa-btn-toggle-inspetor")?.addEventListener("click", (e) => {
      e.stopPropagation();
      alternarInspetor();
    });
    document.querySelector("#lousa-inspetor .lousa-inspetor-header")?.addEventListener("click", () => {
      if (window.innerWidth <= 768) alternarInspetor();
    });

    // Gaveta mobile da barra topo: atualiza variável --lousa-hud-altura
    document.getElementById("lousa-btn-gaveta-mob")?.addEventListener("click", () => {
      requestAnimationFrame(atualizarAlturaHudTopo);
    });

    // Indicador visual de scroll horizontal no Dock
    document.getElementById("lousa-dock")?.addEventListener("scroll", atualizarIndicadorScrollDock, { passive: true });

    // Menu Exportar
    const btnMenu = document.getElementById("lousa-btn-menu-export");
    const menu = document.getElementById("lousa-menu-export");
    btnMenu?.addEventListener("click", (e) => {
      e.stopPropagation();
      menu.hidden = !menu.hidden;
    });
    document.addEventListener("click", () => { if (menu && !menu.hidden) menu.hidden = true; });
    menu?.querySelectorAll("[data-lousa-export]").forEach((b) => {
      b.addEventListener("click", () => executarExportacao(b.dataset.lousaExport));
    });
    document.getElementById("lousa-btn-import-json")?.addEventListener("click", () => {
      document.getElementById("lousa-input-json")?.click();
    });
    document.getElementById("lousa-btn-limpar")?.addEventListener("click", () => {
      document.getElementById("lousa-menu-export")?.setAttribute("hidden", "");
      abrirModalLimparLousa();
    });
    document.getElementById("lousa-modal-limpar-cancelar")?.addEventListener("click", () => {
      const dlg = document.getElementById("lousa-modal-limpar");
      if (dlg?.open) dlg.close();
    });
    document.getElementById("lousa-modal-limpar-confirmar")?.addEventListener("click", () => {
      const dlg = document.getElementById("lousa-modal-limpar");
      if (dlg?.open) dlg.close();
      executarLimpezaTotalLousa();
    });

    // Uploads
    document.getElementById("lousa-input-imagem")?.addEventListener("change", (e) => {
      for (const f of e.target.files || []) processarArquivoImagem(f);
      e.target.value = "";
    });
    document.getElementById("lousa-input-json")?.addEventListener("change", (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const r = new FileReader();
      r.onload = () => {
        try {
          carregarEstado(JSON.parse(r.result));
          mostrarToast("Lousa importada com sucesso");
        } catch {
          mostrarToast("Arquivo JSON inválido");
        }
      };
      r.readAsText(f);
      e.target.value = "";
    });

    // Editor de texto inline
    document.getElementById("lousa-text-done")?.addEventListener("click", () => fecharEditorTexto(true));
    document.querySelectorAll("#lousa-text-toolbar [data-fmt]").forEach((b) => {
      b.addEventListener("click", () => {
        const node = state.nodes.find((n) => n.id === editingTextId);
        const ta = document.getElementById("lousa-text-editor");
        if (!node || !ta) return;
        const fmt = b.dataset.fmt;
        if (fmt === "bold") { node.styles.bold = !node.styles.bold; ta.style.fontWeight = node.styles.bold ? "bold" : "normal"; }
        else if (fmt === "italic") { node.styles.italic = !node.styles.italic; ta.style.fontStyle = node.styles.italic ? "italic" : "normal"; }
        else if (fmt === "title") { node.styles.fontSize = node.styles.fontSize === 24 ? 16 : 24; }
        else if (fmt === "list") {
          const lines = ta.value.split("\n").map((l, i) => (/^\d+\./.test(l) ? l : `${i + 1}. ${l}`));
          ta.value = lines.join("\n");
        }
        solicitarRender();
      });
    });

    // Modal Gauge (RN02)
    document.getElementById("lousa-gauge-cancelar")?.addEventListener("click", () => {
      document.getElementById("lousa-modal-gauge").hidden = true;
    });
    document.getElementById("lousa-gauge-do-projeto")?.addEventListener("click", () => {
      const proj = obterProjetoAtivoSafe();
      if (proj && proj.amostra && proj.amostra.pontos) {
        document.getElementById("lousa-gauge-pts").value = proj.amostra.pontos;
        document.getElementById("lousa-gauge-carr").value = proj.amostra.carreiras || 20;
        document.getElementById("lousa-gauge-larg").value = proj.amostra.largura_cm || 10;
        document.getElementById("lousa-gauge-alt").value = proj.amostra.altura_cm || 10;
        mostrarToast("Amostra do projeto carregada!");
      } else {
        mostrarToast("Projeto ativo não possui amostra salva");
      }
    });
    document.getElementById("lousa-gauge-aplicar")?.addEventListener("click", () => {
      state.grid.gauge = {
        pontos: Number(document.getElementById("lousa-gauge-pts").value) || 18,
        carreiras: Number(document.getElementById("lousa-gauge-carr").value) || 22,
        larguraCm: Number(document.getElementById("lousa-gauge-larg").value) || 10,
        alturaCm: Number(document.getElementById("lousa-gauge-alt").value) || 10
      };
      state.grid.mode = "gauge";
      document.getElementById("lousa-modal-gauge").hidden = true;
      sincronizarControlesTopo();
      agendarSalvamento();
      solicitarRender();
    });

    // Modal Atalhos e Modal Mesa Digitalizadora
    document.getElementById("lousa-btn-atalhos")?.addEventListener("click", () => {
      document.getElementById("lousa-modal-atalhos").hidden = false;
    });
    document.getElementById("lousa-atalhos-fechar")?.addEventListener("click", () => {
      document.getElementById("lousa-modal-atalhos").hidden = true;
    });
    document.getElementById("lousa-btn-mesa-config")?.addEventListener("click", () => {
      if (typeof window !== "undefined" && window.MesaConfigModalPT?.abrir) {
        window.MesaConfigModalPT.abrir();
      }
    });
    window.addEventListener("ponto-trama:mesa-config-alterada", () => {
      sincronizarCursorCanvas();
      if (activeTool === "pen") atualizarInspetor();
    });

    // Ctrl+V imagens da área de transferência (RF18)
    window.addEventListener("paste", (e) => {
      const sec = document.getElementById("secao-lousa");
      if (!sec || sec.style.display === "none") return;
      const items = e.clipboardData?.items || [];
      for (const item of items) {
        if (item.type.startsWith("image/")) {
          const f = item.getAsFile();
          if (f) processarArquivoImagem(f);
        }
      }
    });

    // Atalhos de Teclado e Express Keys da Mesa (RNF04)
    window.addEventListener("keydown", (e) => {
      const sec = document.getElementById("secao-lousa");
      if (!sec || sec.style.display === "none") return;
      if (typeof window !== "undefined" && window.MesaConfigModalPT?.estaAberto?.()) return;
      if (e.key === "Shift") shiftPressed = true;
      const emInput = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
      if (emInput) {
        if (e.key === "Escape") fecharEditorTexto(true);
        return;
      }

      // Express Keys personalizadas da Mesa Digitalizadora têm prioridade
      if (typeof window !== "undefined" && window.MesaDigitalizadoraPT?.resolverAcaoExpressKey) {
        const match = window.MesaDigitalizadoraPT.resolverAcaoExpressKey(e);
        if (match) {
          e.preventDefault();
          if (match.acao === "pan_hold" || match.acao === "eraser_hold") {
            if (!e.repeat && !expressHoldState) {
              expressHoldState = { combo: match.combo, acao: match.acao };
              sincronizarCursorCanvas();
            }
            return;
          }
          if (!e.repeat || match.acao === "brush_inc" || match.acao === "brush_dec" || match.acao === "zoom_in" || match.acao === "zoom_out") {
            executarAcaoMesa(match.acao);
          }
          return;
        }
      }

      if (e.code === "Space") {
        e.preventDefault();
        spacePressed = true;
        if (canvas) canvas.style.cursor = "grab";
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") {
        if (selectedIds.size > 0) {
          selectedIds.clear();
          atualizarInspetor();
          solicitarRender();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === "a") {
        e.preventDefault();
        selecionarTodos();
      } else if (mod && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) refazer();
        else desfazer();
      } else if (mod && e.key.toLowerCase() === "y") {
        e.preventDefault();
        refazer();
      } else if (mod && e.key.toLowerCase() === "g") {
        e.preventDefault();
        if (e.shiftKey) desagruparSelecionados();
        else agruparSelecionados();
      } else if (mod && e.key.toLowerCase() === "l") {
        e.preventDefault();
        alternarTravaSelecionados();
      } else if (mod && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicarSelecionados();
      } else if (mod && e.key.toLowerCase() === "c") {
        clipboardNodes = cloneJson(obterSelecionados());
      } else if (mod && e.key.toLowerCase() === "v" && clipboardNodes.length > 0) {
        registrarHistorico();
        const mapGrupos = new Map();
        selectedIds.clear();
        for (const orig of clipboardNodes) {
          const c = cloneJson(orig);
          c.id = gerarId(c.type);
          c.x += 28; c.y += 28;
          if (c.x2 !== undefined) { c.x2 += 28; c.y2 += 28; }
          if (c.groupId) {
            if (!mapGrupos.has(c.groupId)) mapGrupos.set(c.groupId, gerarId("grp"));
            c.groupId = mapGrupos.get(c.groupId);
          }
          state.nodes.push(c);
          selectedIds.add(c.id);
        }
        atualizarInspetor();
        solicitarRender();
      } else if (e.key === "Delete" || e.key === "Backspace") {
        excluirSelecionados();
      } else if (!mod && selectedIds.size > 0 && ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        moverSelecionadosPorDelta(dx, dy);
      } else if (!mod) {
        const k = e.key.toLowerCase();
        if (k === "v") definirFerramenta("select");
        else if (k === "h") definirFerramenta("pan");
        else if (k === "p" || k === "b") definirFerramenta("pen");
        else if (k === "e") definirFerramenta("eraser");
        else if (k === "s") definirFerramenta("shape");
        else if (k === "c") definirFerramenta("crochet");
        else if (k === "g") definirFerramenta("matrix");
        else if (k === "t") definirFerramenta("text");
        else if (k === "i") definirFerramenta("image");
        else if (e.key === "[" && activeTool === "eraser") {
          toolOpts.eraserSize = clamp(toolOpts.eraserSize - 4, 4, 120);
          atualizarInspetor();
          sincronizarCursorCanvas();
          solicitarRender();
          mostrarToast(`Tamanho da borracha: ${toolOpts.eraserSize}px`);
        } else if (e.key === "]" && activeTool === "eraser") {
          toolOpts.eraserSize = clamp(toolOpts.eraserSize + 4, 4, 120);
          atualizarInspetor();
          sincronizarCursorCanvas();
          solicitarRender();
          mostrarToast(`Tamanho da borracha: ${toolOpts.eraserSize}px`);
        } else if (e.key === "[") {
          toolOpts.penWidth = clamp(toolOpts.penWidth - 1, 1, 40);
          atualizarInspetor();
          sincronizarCursorCanvas();
          solicitarRender();
          mostrarToast(`Espessura do pincel: ${toolOpts.penWidth}px`);
        } else if (e.key === "]") {
          toolOpts.penWidth = clamp(toolOpts.penWidth + 1, 1, 40);
          atualizarInspetor();
          sincronizarCursorCanvas();
          solicitarRender();
          mostrarToast(`Espessura do pincel: ${toolOpts.penWidth}px`);
        } else if (e.key === "+" || e.key === "=") {
          aplicarZoom(state.camera.zoom * 1.18);
        } else if (e.key === "-") {
          aplicarZoom(state.camera.zoom / 1.18);
        }
      }
    });

    window.addEventListener("keyup", (e) => {
      if (e.key === "Shift") shiftPressed = false;
      if (expressHoldState) {
        const combo = typeof window !== "undefined" && window.MesaDigitalizadoraPT?.normalizarComboTecla
          ? window.MesaDigitalizadoraPT.normalizarComboTecla(e)
          : "";
        if (!combo || combo.toLowerCase() === expressHoldState.combo.toLowerCase() || e.code === "Space") {
          expressHoldState = null;
          sincronizarCursorCanvas();
        }
      }
      if (e.code === "Space") {
        spacePressed = false;
        sincronizarCursorCanvas();
      }
    });

    window.addEventListener("resize", () => {
      redimensionarCanvas();
      atualizarAlturaHudTopo();
      atualizarIndicadorScrollDock();
      sincronizarCursorCanvas();
    });
    window.addEventListener("scroll", invalidarCanvasRectCache, { capture: true, passive: true });
    document.querySelector(".barraLateral")?.addEventListener("transitionend", () => {
      redimensionarCanvas();
      sincronizarCursorCanvas();
    });
    const agendarRedimensionamentoFS = () => {
      redimensionarCanvas();
      atualizarAlturaHudTopo();
      atualizarIndicadorScrollDock();
      sincronizarCursorCanvas();
      if (typeof requestAnimationFrame === "function") requestAnimationFrame(redimensionarCanvas);
      setTimeout(() => {
        redimensionarCanvas();
        sincronizarCursorCanvas();
      }, 90);
    };
    document.addEventListener("fullscreenchange", agendarRedimensionamentoFS);
    document.addEventListener("webkitfullscreenchange", agendarRedimensionamentoFS);
    window.addEventListener("ponto-trama:fullscreen-alterado", agendarRedimensionamentoFS);

    // Observador de troca de monitor / DPR (devicePixelRatio)
    const observarMudancaDpr = () => {
      if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
      const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      const onDprChange = () => {
        redimensionarCanvas();
        sincronizarCursorCanvas();
        observarMudancaDpr();
      };
      if (typeof mq.addEventListener === "function") {
        mq.addEventListener("change", onDprChange, { once: true });
      }
    };
    observarMudancaDpr();
    if (typeof ResizeObserver === "function") {
      const contObs = document.getElementById("lousa-canvas-container");
      if (contObs) {
        const ro = new ResizeObserver(() => redimensionarCanvas());
        ro.observe(contObs);
      }
      const hudObs = document.querySelector("#secao-lousa .lousa-hud-topo");
      if (hudObs) {
        const roHud = new ResizeObserver(() => atualizarAlturaHudTopo());
        roHud.observe(hudObs);
      }
      const dockObs = document.getElementById("lousa-dock");
      if (dockObs) {
        const roDock = new ResizeObserver(() => atualizarIndicadorScrollDock());
        roDock.observe(dockObs);
      }
    }
    if (typeof MutationObserver === "function") {
      const moTema = new MutationObserver(() => solicitarRender());
      moTema.observe(document.documentElement, { attributes: true, attributeFilter: ["data-tema", "data-tema-base"] });
    }
    window.addEventListener("ponto-trama:ferramenta-alterada", (e) => {
      if (e.detail?.ferramenta === "lousa") {
        setTimeout(() => {
          redimensionarCanvas();
          atualizarAlturaHudTopo();
          atualizarIndicadorScrollDock();
        }, 30);
      }
    });
    window.addEventListener("ponto-trama:projeto-ativo-mudou", () => {
      carregarDoProjetoOuLocal();
    });
  }

  function init() {
    if (initialized) {
      redimensionarCanvas();
      atualizarAlturaHudTopo();
      atualizarIndicadorScrollDock();
      return;
    }
    initialized = true;
    canvas = document.getElementById("lousa-canvas");
    if (!canvas) return;
    ctx = canvas.getContext("2d", { desynchronized: true }) || canvas.getContext("2d");
    activeCanvas = document.getElementById("lousa-canvas-ativo");
    activeCtx = activeCanvas
      ? (activeCanvas.getContext("2d", { desynchronized: true }) || activeCanvas.getContext("2d"))
      : null;
    minimapCanvas = document.getElementById("lousa-minimap");
    minimapCtx = minimapCanvas ? minimapCanvas.getContext("2d") : null;

    if (window.innerWidth <= 768) {
      document.getElementById("lousa-inspetor")?.classList.add("recolhido");
    }
    vincularEventos();
    if (typeof window !== "undefined" && window.LousaPinceis?.preaquecerTexturas) {
      window.LousaPinceis.preaquecerTexturas();
    }
    carregarDoProjetoOuLocal();
    redimensionarCanvas();
    atualizarAlturaHudTopo();
    atualizarIndicadorScrollDock();
    atualizarEstadoBotaoInspetor();
  }

  return {
    init,
    screenToWorld,
    carregarDoProjeto: carregarDoProjetoOuLocal,
    flushParaProjeto,
    limparDoProjeto,
    obterEstado: () => cloneJson(state)
  };
})();
