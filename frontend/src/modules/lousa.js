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

  // Catálogo padronizado de 15 símbolos internacionais de crochê (RF10)
  const SIMBOLOS_CROCHE = [
    { id: "corr", sigla: "corr", nome: "Correntinha", w: 28, h: 18, svg: `<ellipse cx="0" cy="0" rx="8" ry="4.5" fill="none" stroke="currentColor" stroke-width="2.2"/>` },
    { id: "pbx", sigla: "pbx", nome: "Ponto Baixíssimo", w: 20, h: 20, svg: `<circle cx="0" cy="0" r="4.5" fill="currentColor"/>` },
    { id: "pb", sigla: "pb", nome: "Ponto Baixo", w: 24, h: 24, svg: `<path d="M-6 -6 L6 6 M6 -6 L-6 6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>` },
    { id: "mpa", sigla: "mpa", nome: "Meio Ponto Alto", w: 24, h: 30, svg: `<path d="M-7 -9 L7 -9 M0 -9 L0 10" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>` },
    { id: "pa", sigla: "pa", nome: "Ponto Alto", w: 24, h: 36, svg: `<path d="M-7 -11 L7 -11 M0 -11 L0 11 M-4.5 1.5 L4.5 -2.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>` },
    { id: "pad", sigla: "pad", nome: "Ponto Alto Duplo", w: 24, h: 42, svg: `<path d="M-7 -12 L7 -12 M0 -12 L0 12 M-4.5 -2 L4.5 -5.5 M-4.5 3.5 L4.5 0" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"/>` },
    { id: "pat", sigla: "pat", nome: "Ponto Alto Triplo", w: 24, h: 48, svg: `<path d="M-7 -13 L7 -13 M0 -13 L0 13 M-4.5 -4.5 L4.5 -7.5 M-4.5 0.5 L4.5 -2.5 M-4.5 5.5 L4.5 2.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` },
    { id: "aum", sigla: "aum", nome: "Aumento (2 pa)", w: 28, h: 36, svg: `<path d="M-8 -11 L-1.5 -11 M1.5 -11 L8 -11 M-4.5 -11 L0 11 L4.5 -11 M-6 -1 L-0.5 -3.5 M0.5 -1 L6 -3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` },
    { id: "dim", sigla: "dim", nome: "Diminuição (2 pa j.)", w: 28, h: 36, svg: `<path d="M-7 -11 L7 -11 M0 -11 L-5.5 11 M0 -11 L5.5 11 M-5.5 1 L-0.5 -1.5 M0.5 1 L5.5 -1.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` },
    { id: "leque", sigla: "3pa", nome: "Leque (3 pa)", w: 34, h: 36, svg: `<path d="M-9 -11 L-4 -11 M-2.5 -11 L2.5 -11 M4 -11 L9 -11 M-6.5 -11 L0 11 L6.5 -11 M0 -11 L0 11 M-6.5 -1 L6.5 -4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>` },
    { id: "pipoca", sigla: "pipoca", nome: "Ponto Pipoca", w: 26, h: 34, svg: `<ellipse cx="0" cy="0" rx="6.5" ry="9.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M0 -9.5 L0 9.5 M-5 1.5 L5 -2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>` },
    { id: "pico", sigla: "picô", nome: "Picô (3 corr)", w: 22, h: 28, svg: `<circle cx="0" cy="-4.5" r="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="0" cy="5" r="2.6" fill="currentColor"/>` },
    { id: "rpa_f", sigla: "rpa-f", nome: "Relevo Frente", w: 26, h: 36, svg: `<path d="M-6 -11 L6 -11 M0 -11 L0 6 Q0 11 5 10 M-4.5 0 L4.5 -3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` },
    { id: "rpa_t", sigla: "rpa-t", nome: "Relevo Trás", w: 26, h: 36, svg: `<path d="M-6 -11 L6 -11 M0 -11 L0 6 Q0 11 -5 10 M-4.5 0 L4.5 -3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>` },
    { id: "am", sigla: "am", nome: "Anel Mágico", w: 26, h: 26, svg: `<circle cx="0" cy="0" r="8" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="3.5 2"/><circle cx="0" cy="0" r="2.2" fill="currentColor"/>` }
  ];

  const STICKY_COLORS = ["#fff3a1", "#ffd1dc", "#c7e9ff", "#c8f7c5", "#e2d4ff"];

  // Estado principal da Lousa (RNF06: JSON modular)
  let state = criarEstadoPadrao();
  let initialized = false;
  let canvas = null;
  let ctx = null;
  let minimapCanvas = null;
  let minimapCtx = null;
  let dpr = 1;
  let needsRender = true;
  let rafId = null;

  // Ferramenta e seleção
  let activeTool = "select";
  let selectedIds = new Set();
  let editingTextId = null;
  let cropTargetId = null;

  // Opções ativas de ferramentas
  const toolOpts = {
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
  let undoStack = [];
  let redoStack = [];
  let saveTimer = null;
  let toastTimer = null;

  // Cache de imagens HTMLImageElement por dataUrl/src
  const imageCache = new Map();

  // Interação de ponteiro / gestos
  const activePointers = new Map();
  let stylusActiveUntil = 0;
  let hoverPenScreen = null;
  let hoverEraserScreen = null;
  let tabletDetected = false;
  let interaction = null; // { mode, startWorld, startScreen, ... }
  let smartGuides = [];   // [{ type: 'v'|'h', pos: number }]
  let spacePressed = false;
  let shiftPressed = false;
  let clipboardNodes = [];

  // --------------------------------------------------------------------------
  // ESTADO PADRÃO E UTILITÁRIOS
  // --------------------------------------------------------------------------
  function criarEstadoPadrao() {
    return {
      version: 1,
      camera: { x: 0, y: 0, zoom: 1 },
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

  function mostrarToast(msg) {
    const el = document.getElementById("lousa-toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("visivel");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("visivel"), 2400);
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

  // --------------------------------------------------------------------------
  // HISTÓRICO UNDO / REDO (RF04) E PERSISTÊNCIA (RF20 / RN03)
  // --------------------------------------------------------------------------
  function atualizarBotoesHistorico() {
    const btnU = document.getElementById("lousa-btn-undo");
    const btnR = document.getElementById("lousa-btn-redo");
    if (btnU) btnU.disabled = undoStack.length === 0;
    if (btnR) btnR.disabled = redoStack.length === 0;
  }

  function registrarHistorico() {
    undoStack.push(
      JSON.stringify({
        nodes: state.nodes,
        grid: state.grid,
        guides: state.guides
      })
    );
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    atualizarBotoesHistorico();
    agendarSalvamento();
  }

  function desfazer() {
    if (undoStack.length === 0) return;
    redoStack.push(JSON.stringify({ nodes: state.nodes, grid: state.grid, guides: state.guides }));
    const prev = JSON.parse(undoStack.pop());
    state.nodes = prev.nodes || [];
    if (prev.grid) state.grid = prev.grid;
    if (prev.guides) state.guides = prev.guides;
    selectedIds.clear();
    atualizarBotoesHistorico();
    atualizarInspetor();
    agendarSalvamento();
    solicitarRender();
  }

  function refazer() {
    if (redoStack.length === 0) return;
    undoStack.push(JSON.stringify({ nodes: state.nodes, grid: state.grid, guides: state.guides }));
    const next = JSON.parse(redoStack.pop());
    state.nodes = next.nodes || [];
    if (next.grid) state.grid = next.grid;
    if (next.guides) state.guides = next.guides;
    selectedIds.clear();
    atualizarBotoesHistorico();
    atualizarInspetor();
    agendarSalvamento();
    solicitarRender();
  }

  function agendarSalvamento() {
    const stEl = document.getElementById("lousa-status-salvo");
    if (stEl) stEl.textContent = "Salvando...";
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => salvarAgora(), 450);
  }

  function salvarAgora() {
    const snap = cloneJson(state);
    const proj = obterProjetoAtivoSafe();
    if (proj && typeof ProjetoContexto !== "undefined" && typeof ProjetoContexto.atualizarSecaoAtiva === "function") {
      ProjetoContexto.atualizarSecaoAtiva("lousa", snap, { origem: "lousa" });
    } else {
      try {
        localStorage.setItem(STORAGE_AVULSA, JSON.stringify(snap));
      } catch {
        // armazenamento cheio
      }
    }
    const stEl = document.getElementById("lousa-status-salvo");
    if (stEl) stEl.textContent = "Salvo";
  }

  function carregarEstado(dados) {
    const padrao = criarEstadoPadrao();
    if (dados && typeof dados === "object" && Array.isArray(dados.nodes)) {
      state = {
        ...padrao,
        ...dados,
        camera: { ...padrao.camera, ...(dados.camera || {}) },
        grid: {
          ...padrao.grid,
          ...(dados.grid || {}),
          gauge: { ...padrao.grid.gauge, ...((dados.grid && dados.grid.gauge) || {}) }
        },
        guides: {
          h: { ...padrao.guides.h, ...((dados.guides && dados.guides.h) || {}) },
          v: { ...padrao.guides.v, ...((dados.guides && dados.guides.v) || {}) }
        },
        nodes: dados.nodes
      };
    } else {
      state = padrao;
    }
    undoStack = [];
    redoStack = [];
    selectedIds.clear();
    sincronizarControlesTopo();
    atualizarBotoesHistorico();
    atualizarBadgeProjeto();
    atualizarInspetor();
    solicitarRender();
  }

  function flushParaProjeto() {
    const tinhaSavePendente = Boolean(saveTimer);
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    const proj = obterProjetoAtivoSafe();
    const temConteudoLousa =
      (Array.isArray(state.nodes) && state.nodes.length > 0) ||
      Boolean(proj && proj.lousa && Object.keys(proj.lousa).length > 0);
    if (
      proj &&
      (tinhaSavePendente || temConteudoLousa) &&
      typeof ProjetoContexto !== "undefined" &&
      typeof ProjetoContexto.atualizarSecaoAtiva === "function"
    ) {
      ProjetoContexto.atualizarSecaoAtiva("lousa", cloneJson(state), { origem: "lousa", imediato: true });
    }
  }

  function executarLimpezaTotalLousa() {
    // Limpa canvas diretamente sem desmontar o nó pai/DOM
    if (ctx && canvas) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore();
    }
    // Esvazia buffers vetoriais e reseta histórico undo/redo
    if (Array.isArray(state.nodes)) state.nodes.length = 0;
    else state.nodes = [];
    selectedIds.clear();
    undoStack.length = 0;
    redoStack.length = 0;
    atualizarBotoesHistorico();
    atualizarInspetor();
    agendarSalvar();
    solicitarRender();
    mostrarToast("Lousa limpa completamente");
  }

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
  function limparDoProjeto() {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    try {
      localStorage.removeItem(STORAGE_AVULSA);
    } catch {
      // ignora
    }
    carregarEstado(criarEstadoPadrao());
  }

  function carregarDoProjetoOuLocal() {
    const proj = obterProjetoAtivoSafe();
    if (proj && proj.lousa && Array.isArray(proj.lousa.nodes)) {
      carregarEstado(proj.lousa);
      return;
    }
    if (proj && (!proj.lousa || !Array.isArray(proj.lousa.nodes))) {
      // RN03: Novo projeto começa com lousa limpa isolada
      carregarEstado(criarEstadoPadrao());
      return;
    }
    try {
      const raw = localStorage.getItem(STORAGE_AVULSA);
      carregarEstado(raw ? JSON.parse(raw) : criarEstadoPadrao());
    } catch {
      carregarEstado(criarEstadoPadrao());
    }
  }

  // --------------------------------------------------------------------------
  // COORDENADAS, GRADE & SNAP (RF01, RF02, RF03, RN02)
  // --------------------------------------------------------------------------
  function screenToWorld(sx, sy) {
    return {
      x: (sx - state.camera.x) / state.camera.zoom,
      y: (sy - state.camera.y) / state.camera.zoom
    };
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
    const worldAntes = screenToWorld(cx, cy);
    state.camera.zoom = z;
    state.camera.x = cx - worldAntes.x * z;
    state.camera.y = cy - worldAntes.y * z;
    atualizarZoomHUD();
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
    const def = SIMBOLOS_CROCHE.find((s) => s.id === simboloId) || SIMBOLOS_CROCHE[0];
    const escala = 1.6;
    const w = def.w * escala;
    const h = def.h * escala;
    const center = wx !== undefined ? { x: wx, y: wy } : screenToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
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
    const def = SIMBOLOS_CROCHE.find((s) => s.id === symbolId) || SIMBOLOS_CROCHE[4];
    const center = screenToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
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
    const center = wx !== undefined ? { x: wx, y: wy } : screenToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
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
    const center = wx !== undefined ? { x: wx, y: wy } : screenToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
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
        const center = wx !== undefined ? { x: wx, y: wy } : screenToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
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

  // RF19 - Amostra de Cor / Fio
  function inserirAmostraCor({ hex, nome, marca, lote, formato = "circle" }) {
    const center = screenToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
    return adicionarNode({
      type: "swatch",
      x: center.x - 45,
      y: center.y - 45,
      width: 90,
      height: 110,
      styles: { color: hex || "#ff7eb6", shape: formato },
      meta: {
        hex: hex || "#ff7eb6",
        nome: nome || "Fio Personalizado",
        marca: marca || "",
        lote: lote || ""
      }
    });
  }

  // --------------------------------------------------------------------------
  // RENDERIZAÇÃO CANVAS 2D (RNF01 / RNF02)
  // --------------------------------------------------------------------------
  function solicitarRender() {
    needsRender = true;
    if (!rafId) {
      rafId = requestAnimationFrame(renderLoop);
    }
  }

  function renderLoop() {
    rafId = null;
    if (needsRender) {
      needsRender = false;
      renderizarCanvas();
      renderizarMinimap();
    }
  }

  function desenharGrade(c, viewW, viewH) {
    const mode = state.grid.mode;
    if (mode === "none") return;
    const { cw, ch } = obterDimensoesCelulaGrade();
    const z = state.camera.zoom;
    const stepX = cw * z;
    const stepY = ch * z;
    if (stepX < 8 || stepY < 8) return; // evita sobrecarga em zoom muito distante

    const startWorld = screenToWorld(0, 0);
    const firstX = Math.floor(startWorld.x / cw) * cw;
    const firstY = Math.floor(startWorld.y / ch) * ch;
    const endWorld = screenToWorld(viewW, viewH);

    c.save();
    if (mode === "dots") {
      c.fillStyle = "rgba(247, 244, 235, 0.22)";
      const r = clamp(1.3 * Math.min(z, 1.4), 0.8, 2.2);
      for (let wx = firstX; wx <= endWorld.x; wx += cw) {
        const sx = wx * z + state.camera.x;
        for (let wy = firstY; wy <= endWorld.y; wy += ch) {
          const sy = wy * z + state.camera.y;
          c.fillRect(sx - r * 0.5, sy - r * 0.5, r, r);
        }
      }
    } else {
      c.strokeStyle = mode === "gauge" ? "rgba(122, 162, 247, 0.22)" : "rgba(247, 244, 235, 0.12)";
      c.lineWidth = 1;
      c.beginPath();
      for (let wx = firstX; wx <= endWorld.x; wx += cw) {
        const sx = Math.round(wx * z + state.camera.x) + 0.5;
        c.moveTo(sx, 0);
        c.lineTo(sx, viewH);
      }
      for (let wy = firstY; wy <= endWorld.y; wy += ch) {
        const sy = Math.round(wy * z + state.camera.y) + 0.5;
        c.moveTo(0, sy);
        c.lineTo(viewW, sy);
      }
      c.stroke();
    }
    c.restore();
  }

  function desenharSimboloCrocheCanvas(c, symbolId, w, h, color, strokeW) {
    c.save();
    c.strokeStyle = color || "#f7f4eb";
    c.fillStyle = color || "#f7f4eb";
    c.lineWidth = strokeW || 2.1;
    c.lineCap = "round";
    c.lineJoin = "round";

    const sx = w / 28;
    const sy = h / 36;
    c.scale(sx, sy);

    switch (symbolId) {
      case "corr":
        c.beginPath();
        c.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2);
        c.stroke();
        break;
      case "pbx":
        c.beginPath();
        c.arc(0, 0, 5, 0, Math.PI * 2);
        c.fill();
        break;
      case "pb":
        c.beginPath();
        c.moveTo(-7, -7); c.lineTo(7, 7);
        c.moveTo(7, -7); c.lineTo(-7, 7);
        c.stroke();
        break;
      case "mpa":
        c.beginPath();
        c.moveTo(-8, -11); c.lineTo(8, -11);
        c.moveTo(0, -11); c.lineTo(0, 12);
        c.stroke();
        break;
      case "pa":
        c.beginPath();
        c.moveTo(-8, -13); c.lineTo(8, -13);
        c.moveTo(0, -13); c.lineTo(0, 13);
        c.moveTo(-5, 1.5); c.lineTo(5, -3);
        c.stroke();
        break;
      case "pad":
        c.beginPath();
        c.moveTo(-8, -14); c.lineTo(8, -14);
        c.moveTo(0, -14); c.lineTo(0, 14);
        c.moveTo(-5, -2); c.lineTo(5, -6);
        c.moveTo(-5, 4); c.lineTo(5, 0);
        c.stroke();
        break;
      case "pat":
        c.beginPath();
        c.moveTo(-8, -15); c.lineTo(8, -15);
        c.moveTo(0, -15); c.lineTo(0, 15);
        c.moveTo(-5, -5); c.lineTo(5, -8.5);
        c.moveTo(-5, 1); c.lineTo(5, -2.5);
        c.moveTo(-5, 7); c.lineTo(5, 3.5);
        c.stroke();
        break;
      case "aum":
        c.beginPath();
        c.moveTo(-9, -13); c.lineTo(-2, -13);
        c.moveTo(2, -13); c.lineTo(9, -13);
        c.moveTo(-5.5, -13); c.lineTo(0, 13); c.lineTo(5.5, -13);
        c.moveTo(-7, -1); c.lineTo(-0.5, -4);
        c.moveTo(0.5, -1); c.lineTo(7, -4);
        c.stroke();
        break;
      case "dim":
        c.beginPath();
        c.moveTo(-8, -13); c.lineTo(8, -13);
        c.moveTo(0, -13); c.lineTo(-6, 13);
        c.moveTo(0, -13); c.lineTo(6, 13);
        c.moveTo(-6, 1); c.lineTo(-0.5, -1.5);
        c.moveTo(0.5, 1); c.lineTo(6, -1.5);
        c.stroke();
        break;
      case "leque":
        c.beginPath();
        c.moveTo(-10, -13); c.lineTo(-4.5, -13);
        c.moveTo(-2.5, -13); c.lineTo(2.5, -13);
        c.moveTo(4.5, -13); c.lineTo(10, -13);
        c.moveTo(-7.5, -13); c.lineTo(0, 13); c.lineTo(7.5, -13);
        c.moveTo(0, -13); c.lineTo(0, 13);
        c.moveTo(-7.5, -1); c.lineTo(7.5, -4.5);
        c.stroke();
        break;
      case "pipoca":
        c.beginPath();
        c.ellipse(0, 0, 7.5, 11, 0, 0, Math.PI * 2);
        c.moveTo(0, -11); c.lineTo(0, 11);
        c.moveTo(-5.5, 2); c.lineTo(5.5, -2.5);
        c.stroke();
        break;
      case "pico":
        c.beginPath();
        c.arc(0, -5, 5.5, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.arc(0, 6, 3, 0, Math.PI * 2);
        c.fill();
        break;
      case "rpa_f":
        c.beginPath();
        c.moveTo(-7, -13); c.lineTo(7, -13);
        c.moveTo(0, -13); c.lineTo(0, 7);
        c.quadraticCurveTo(0, 13, 6, 11.5);
        c.moveTo(-5, 0); c.lineTo(5, -4);
        c.stroke();
        break;
      case "rpa_t":
        c.beginPath();
        c.moveTo(-7, -13); c.lineTo(7, -13);
        c.moveTo(0, -13); c.lineTo(0, 7);
        c.quadraticCurveTo(0, 13, -6, 11.5);
        c.moveTo(-5, 0); c.lineTo(5, -4);
        c.stroke();
        break;
      case "am":
        c.setLineDash([4, 2.5]);
        c.beginPath();
        c.arc(0, 0, 9.5, 0, Math.PI * 2);
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.arc(0, 0, 2.6, 0, Math.PI * 2);
        c.fill();
        break;
      default:
        c.beginPath();
        c.arc(0, 0, 6, 0, Math.PI * 2);
        c.stroke();
    }
    c.restore();
  }

  function desenharNode(c, n) {
    c.save();
    if (n.type === "line" || n.type === "arrow") {
      c.strokeStyle = n.styles?.stroke || "#7aa2f7";
      c.lineWidth = n.styles?.strokeWidth || 2.5;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(n.x, n.y);
      c.lineTo(n.x2, n.y2);
      c.stroke();
      if (n.type === "arrow") {
        const ang = Math.atan2(n.y2 - n.y, n.x2 - n.x);
        const head = 12;
        c.fillStyle = c.strokeStyle;
        c.beginPath();
        c.moveTo(n.x2, n.y2);
        c.lineTo(n.x2 - head * Math.cos(ang - 0.45), n.y2 - head * Math.sin(ang - 0.45));
        c.lineTo(n.x2 - head * Math.cos(ang + 0.45), n.y2 - head * Math.sin(ang + 0.45));
        c.closePath();
        c.fill();
      }
      c.restore();
      return;
    }

    const w = n.width || 40;
    const h = n.height || 40;
    const cx = n.x + w / 2;
    const cy = n.y + h / 2;
    c.translate(cx, cy);
    if (n.rotation) c.rotate(n.rotation);
    c.translate(-w / 2, -h / 2);

    if (n.type === "pen") {
      const pts = n.points || [];
      if (pts.length > 0) {
        const baseW = n.styles?.strokeWidth || 4;
        c.globalAlpha = n.styles?.opacity ?? 1;
        c.strokeStyle = n.styles?.color || "#f7f4eb";
        c.fillStyle = n.styles?.color || "#f7f4eb";
        c.lineCap = "round";
        c.lineJoin = "round";

        if (pts.length === 1) {
          const p0 = pts[0];
          const r = Math.max(0.8, (n.styles?.pressureSensitive && typeof p0.p === "number" ? baseW * (0.25 + 1.15 * p0.p) : baseW) / 2);
          c.beginPath();
          c.arc(p0.x, p0.y, r, 0, Math.PI * 2);
          c.fill();
        } else if (n.styles?.pressureSensitive && pts.some((p) => typeof p.p === "number")) {
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i];
            const b = pts[i + 1];
            const pAvg = ((a.p ?? 0.5) + (b.p ?? 0.5)) * 0.5;
            c.lineWidth = Math.max(0.8, baseW * (0.22 + 1.25 * pAvg));
            c.beginPath();
            c.moveTo(a.x, a.y);
            if (i < pts.length - 2) {
              const midX = (b.x + pts[i + 2].x) / 2;
              const midY = (b.y + pts[i + 2].y) / 2;
              c.quadraticCurveTo(b.x, b.y, (a.x + b.x) / 2 + (midX - a.x) * 0.15, (a.y + b.y) / 2 + (midY - a.y) * 0.15);
            } else {
              c.lineTo(b.x, b.y);
            }
            c.stroke();
          }
        } else {
          c.lineWidth = baseW;
          c.beginPath();
          c.moveTo(pts[0].x, pts[0].y);
          for (let i = 1; i < pts.length - 1; i++) {
            const midX = (pts[i].x + pts[i + 1].x) / 2;
            const midY = (pts[i].y + pts[i + 1].y) / 2;
            c.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
          }
          if (pts.length > 1) {
            c.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
          }
          c.stroke();
        }
      }
    } else if (n.type === "rect" || n.type === "ellipse" || n.type === "polygon") {
      c.fillStyle = n.styles?.fill || "rgba(122, 162, 247, 0.2)";
      c.strokeStyle = n.styles?.stroke || "#7aa2f7";
      c.lineWidth = n.styles?.strokeWidth || 2.5;
      c.beginPath();
      if (n.type === "rect") {
        c.roundRect ? c.roundRect(0, 0, w, h, 8) : c.rect(0, 0, w, h);
      } else if (n.type === "ellipse") {
        c.ellipse(w / 2, h / 2, Math.max(1, w / 2), Math.max(1, h / 2), 0, 0, Math.PI * 2);
      } else {
        const sides = n.sides || 6;
        for (let i = 0; i < sides; i++) {
          const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
          const px = w / 2 + (w / 2) * Math.cos(a);
          const py = h / 2 + (h / 2) * Math.sin(a);
          if (i === 0) c.moveTo(px, py);
          else c.lineTo(px, py);
        }
        c.closePath();
      }
      c.fill();
      c.stroke();
    } else if (n.type === "crochet") {
      c.save();
      c.translate(w / 2, h / 2);
      desenharSimboloCrocheCanvas(c, n.symbolId, w, h, n.styles?.color, n.styles?.strokeWidth);
      c.restore();
    } else if (n.type === "matrix") {
      c.fillStyle = n.styles?.bgColor || "rgba(15, 25, 68, 0.78)";
      c.fillRect(0, 0, w, h);
      const cw = w / n.cols;
      const ch = h / n.rows;
      for (const key in n.cells) {
        const [colStr, rowStr] = key.split(",");
        const col = Number(colStr);
        const row = Number(rowStr);
        if (col >= 0 && col < n.cols && row >= 0 && row < n.rows) {
          c.fillStyle = n.cells[key];
          c.fillRect(col * cw, row * ch, cw + 0.4, ch + 0.4);
        }
      }
      c.strokeStyle = n.styles?.gridColor || "rgba(247, 244, 235, 0.22)";
      c.lineWidth = 0.8;
      c.beginPath();
      for (let i = 0; i <= n.cols; i++) {
        c.moveTo(i * cw, 0);
        c.lineTo(i * cw, h);
      }
      for (let j = 0; j <= n.rows; j++) {
        c.moveTo(0, j * ch);
        c.lineTo(w, j * ch);
      }
      c.stroke();
      c.strokeStyle = "rgba(247, 244, 235, 0.55)";
      c.lineWidth = 1.5;
      c.strokeRect(0, 0, w, h);
    } else if (n.type === "sticky" || n.type === "text") {
      if (n.type === "sticky") {
        c.shadowColor = "rgba(0,0,0,0.28)";
        c.shadowBlur = 12;
        c.shadowOffsetY = 4;
        c.fillStyle = n.styles?.bgColor || "#fff3a1";
        c.beginPath();
        c.roundRect ? c.roundRect(0, 0, w, h, 8) : c.rect(0, 0, w, h);
        c.fill();
        c.shadowColor = "transparent";
      }
      const fs = n.styles?.fontSize || 15;
      const fw = n.styles?.bold ? "700" : "500";
      const fi = n.styles?.italic ? "italic" : "normal";
      c.font = `${fi} ${fw} ${fs}px sans-serif`;
      c.fillStyle = n.styles?.color || (n.type === "sticky" ? "#1b1f3b" : "#f7f4eb");
      c.textBaseline = "top";
      const pad = n.type === "sticky" ? 12 : 6;
      const lines = String(n.text || "").split("\n");
      let yy = pad;
      for (const line of lines) {
        c.fillText(line, pad, yy, Math.max(20, w - pad * 2));
        yy += fs * 1.35;
        if (yy > h - pad) break;
      }
    } else if (n.type === "image") {
      let img = imageCache.get(n.src);
      if (!img) {
        img = new Image();
        img.onload = () => solicitarRender();
        img.src = n.src;
        imageCache.set(n.src, img);
      }
      if (img.complete && img.naturalWidth > 0) {
        const cr = n.crop || { sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight };
        c.drawImage(img, cr.sx, cr.sy, cr.sw, cr.sh, 0, 0, w, h);
      } else {
        c.fillStyle = "rgba(247, 244, 235, 0.1)";
        c.fillRect(0, 0, w, h);
      }
    } else if (n.type === "swatch") {
      const hex = n.meta?.hex || n.styles?.color || "#ff7eb6";
      c.fillStyle = "rgba(11, 22, 68, 0.88)";
      c.strokeStyle = "rgba(247, 244, 235, 0.25)";
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect ? c.roundRect(0, 0, w, h, 10) : c.rect(0, 0, w, h);
      c.fill();
      c.stroke();

      c.fillStyle = hex;
      if (n.styles?.shape === "square") {
        c.fillRect(w / 2 - 24, 10, 48, 48);
      } else {
        c.beginPath();
        c.arc(w / 2, 34, 24, 0, Math.PI * 2);
        c.fill();
      }
      c.fillStyle = "#f7f4eb";
      c.font = "700 11px sans-serif";
      c.textAlign = "center";
      c.fillText(n.meta?.nome || "Fio", w / 2, 68, w - 10);
      c.fillStyle = "#b7d0ff";
      c.font = "600 10px monospace";
      c.fillText(hex.toUpperCase(), w / 2, 84, w - 10);
      if (n.meta?.marca || n.meta?.lote) {
        c.fillStyle = "rgba(247,244,235,0.7)";
        c.font = "500 9.5px sans-serif";
        c.fillText(`${n.meta.marca || ""} ${n.meta.lote || ""}`.trim(), w / 2, 98, w - 10);
      }
    }

    if (n.locked) {
      c.fillStyle = "rgba(1, 7, 54, 0.78)";
      c.beginPath();
      c.arc(w - 10, 10, 9, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#f6c945";
      c.font = "11px sans-serif";
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText("🔒", w - 10, 10);
    }

    c.restore();
  }

  function renderizarCanvas() {
    if (!canvas || !ctx) return;
    const viewW = canvas.clientWidth;
    const viewH = canvas.clientHeight;
    if (viewW === 0 || viewH === 0) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    // 1. Grade
    desenharGrade(ctx, viewW, viewH);

    // 2. Transformação da Câmera + Culling de Viewport (RNF02)
    ctx.save();
    ctx.translate(state.camera.x, state.camera.y);
    ctx.scale(state.camera.zoom, state.camera.zoom);

    const tl = screenToWorld(0, 0);
    const br = screenToWorld(viewW, viewH);
    const ordenados = [...state.nodes].sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));

    for (const n of ordenados) {
      const b = obterBoundsNode(n);
      if (b.x + b.w < tl.x - 40 || b.x > br.x + 40 || b.y + b.h < tl.y - 40 || b.y > br.y + 40) {
        continue;
      }
      desenharNode(ctx, n);
    }

    // Guias magnéticas de alinhamento (RF03)
    if (smartGuides.length > 0) {
      ctx.save();
      ctx.strokeStyle = "#ff5c8a";
      ctx.lineWidth = 1.2 / state.camera.zoom;
      ctx.setLineDash([5 / state.camera.zoom, 4 / state.camera.zoom]);
      ctx.beginPath();
      for (const g of smartGuides) {
        if (g.type === "v") {
          ctx.moveTo(g.pos, tl.y);
          ctx.lineTo(g.pos, br.y);
        } else {
          ctx.moveTo(tl.x, g.pos);
          ctx.lineTo(br.x, g.pos);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();

    // 3. Réguas Interativas de Carreira (RF13)
    if (state.guides.h.enabled) {
      const sy = state.guides.h.y * state.camera.zoom + state.camera.y;
      ctx.save();
      ctx.strokeStyle = state.guides.h.locked ? "#f6c945" : "#3dd68c";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.moveTo(0, sy);
      ctx.lineTo(viewW, sy);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(8, sy - 11, 86, 20);
      ctx.fillStyle = "#010736";
      ctx.font = "700 11px sans-serif";
      ctx.fillText(state.guides.h.locked ? "🔒 Guia H" : "↕ Guia H", 14, sy + 3);
      ctx.restore();
    }
    if (state.guides.v.enabled) {
      const sx = state.guides.v.x * state.camera.zoom + state.camera.x;
      ctx.save();
      ctx.strokeStyle = state.guides.v.locked ? "#f6c945" : "#3dd68c";
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 4]);
      ctx.beginPath();
      ctx.moveTo(sx, 0);
      ctx.lineTo(sx, viewH);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(sx + 4, 8, 66, 20);
      ctx.fillStyle = "#010736";
      ctx.font = "700 11px sans-serif";
      ctx.fillText(state.guides.v.locked ? "🔒 V" : "↔ Guia V", sx + 9, 22);
      ctx.restore();
    }

    // 4. Seleção + Alças (em coordenadas de tela para nitidez)
    const sel = obterSelecionados();
    for (const n of sel) {
      desenharCaixaSelecao(ctx, n, sel.length === 1);
    }
    if (sel.length > 1) {
      desenharCaixaSelecaoGrupo(ctx, sel);
    }

    // 5. Caixa de seleção por arraste (Marquee) — com pré-visualização em tempo real
    if (interaction && interaction.mode === "marquee") {
      const x = Math.min(interaction.startScreen.x, interaction.currScreen.x);
      const y = Math.min(interaction.startScreen.y, interaction.currScreen.y);
      const w = Math.abs(interaction.currScreen.x - interaction.startScreen.x);
      const h = Math.abs(interaction.currScreen.y - interaction.startScreen.y);
      ctx.save();
      ctx.fillStyle = "rgba(122, 162, 247, 0.16)";
      ctx.strokeStyle = "#7aa2f7";
      ctx.lineWidth = 1.4;
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
      if (w > 28 && h > 20 && selectedIds.size > 0) {
        const txt = `${selectedIds.size}`;
        ctx.font = "700 11px sans-serif";
        const tw = Math.max(20, ctx.measureText(txt).width + 10);
        ctx.fillStyle = "#7aa2f7";
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(x + w - tw - 4, y + 4, tw, 18, 9) : ctx.rect(x + w - tw - 4, y + 4, tw, 18);
        ctx.fill();
        ctx.fillStyle = "#010736";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, x + w - tw / 2 - 4, y + 13);
      }
      ctx.restore();
    }

    // 6. Cursor de precisão da caneta (Mesa Digitalizadora 5080 LPI)
    if (hoverPenScreen && interaction?.mode !== "erase" && (activeTool === "pen" || activeTool === "matrix")) {
      const baseDiam = toolOpts.penHighlighter ? Math.max(14, toolOpts.penWidth * 3) : toolOpts.penWidth;
      const r = Math.max(3, (baseDiam * state.camera.zoom) / 2);
      ctx.save();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(hoverPenScreen.x, hoverPenScreen.y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = toolOpts.penColor;
      ctx.beginPath();
      ctx.arc(hoverPenScreen.x, hoverPenScreen.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. Cursor da Borracha (círculo do tamanho real da área apagada)
    const posBorracha = hoverEraserScreen || (interaction?.mode === "erase" ? hoverPenScreen : null);
    if (posBorracha && (activeTool === "eraser" || interaction?.mode === "erase")) {
      const r = Math.max(2, toolOpts.eraserSize / 2);
      const apagando = interaction?.mode === "erase";
      ctx.save();
      ctx.fillStyle = apagando ? "rgba(255, 122, 122, 0.22)" : "rgba(255, 255, 255, 0.10)";
      ctx.strokeStyle = apagando ? "#ff7a7a" : "rgba(255, 255, 255, 0.9)";
      ctx.lineWidth = 1.4;
      if (toolOpts.eraserMode === "object") ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(posBorracha.x, posBorracha.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(0, 0, 0, 0.45)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(posBorracha.x, posBorracha.y, r + 1.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function desenharCaixaSelecao(c, n, mostrarAlcas) {
    c.save();
    if (n.type === "line" || n.type === "arrow") {
      const p1 = worldToScreen(n.x, n.y);
      const p2 = worldToScreen(n.x2, n.y2);
      c.strokeStyle = "#7aa2f7";
      c.lineWidth = 1.5;
      c.setLineDash([4, 3]);
      c.beginPath();
      c.moveTo(p1.x, p1.y);
      c.lineTo(p2.x, p2.y);
      c.stroke();
      c.setLineDash([]);
      if (mostrarAlcas && !n.locked) {
        for (const p of [p1, p2]) {
          c.fillStyle = "#ffffff";
          c.strokeStyle = "#7aa2f7";
          c.beginPath();
          c.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
          c.fill();
          c.stroke();
        }
      }
      c.restore();
      return;
    }

    const w = (n.width || 40) * state.camera.zoom;
    const h = (n.height || 40) * state.camera.zoom;
    const sc = worldToScreen(n.x + (n.width || 40) / 2, n.y + (n.height || 40) / 2);
    c.translate(sc.x, sc.y);
    if (n.rotation) c.rotate(n.rotation);

    c.strokeStyle = n.locked ? "#f6c945" : mostrarAlcas ? "#7aa2f7" : "rgba(122, 162, 247, 0.48)";
    c.lineWidth = mostrarAlcas ? 1.6 : 1.1;
    c.strokeRect(-w / 2, -h / 2, w, h);

    if (mostrarAlcas && !n.locked) {
      // Alça de rotação
      c.beginPath();
      c.moveTo(0, -h / 2);
      c.lineTo(0, -h / 2 - 22);
      c.stroke();
      c.fillStyle = "#3dd68c";
      c.beginPath();
      c.arc(0, -h / 2 - 22, 5.5, 0, Math.PI * 2);
      c.fill();

      // 4 cantos
      const pts = [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]];
      c.fillStyle = "#ffffff";
      c.strokeStyle = "#7aa2f7";
      for (const [px, py] of pts) {
        c.fillRect(px - 4.5, py - 4.5, 9, 9);
        c.strokeRect(px - 4.5, py - 4.5, 9, 9);
      }
    }
    c.restore();
  }

  function desenharCaixaSelecaoGrupo(c, selNodes) {
    const gb = calcularBoundsLista(selNodes);
    if (!gb) return;
    const p1 = worldToScreen(gb.minX, gb.minY);
    const p2 = worldToScreen(gb.maxX, gb.maxY);
    const pad = 6;
    const left = p1.x - pad;
    const top = p1.y - pad;
    const w = (p2.x - p1.x) + pad * 2;
    const h = (p2.y - p1.y) + pad * 2;
    const midX = left + w / 2;
    const todosTravados = selNodes.every((n) => n.locked);

    c.save();
    c.fillStyle = "rgba(122, 162, 247, 0.04)";
    c.fillRect(left, top, w, h);
    c.strokeStyle = todosTravados ? "#f6c945" : "#7aa2f7";
    c.lineWidth = 1.8;
    c.setLineDash([6, 4]);
    c.strokeRect(left, top, w, h);
    c.setLineDash([]);

    if (!todosTravados) {
      // Alça de rotação coletiva
      c.strokeStyle = "#7aa2f7";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(midX, top);
      c.lineTo(midX, top - 22);
      c.stroke();
      c.fillStyle = "#3dd68c";
      c.beginPath();
      c.arc(midX, top - 22, 5.8, 0, Math.PI * 2);
      c.fill();

      // 4 alças de redimensionamento proporcional do grupo
      const pts = [
        [left, top],
        [left + w, top],
        [left + w, top + h],
        [left, top + h]
      ];
      c.fillStyle = "#ffffff";
      c.strokeStyle = "#7aa2f7";
      c.lineWidth = 1.6;
      for (const [px, py] of pts) {
        c.fillRect(px - 5, py - 5, 10, 10);
        c.strokeRect(px - 5, py - 5, 10, 10);
      }
    }

    // Etiqueta discreta com contagem de itens (estilo Figma / Miro)
    const label = `${selNodes.length} itens`;
    c.font = "700 11px sans-serif";
    const lw = Math.ceil(c.measureText(label).width) + 14;
    const lx = clamp(midX - lw / 2, 6, Math.max(6, (canvas?.clientWidth || 800) - lw - 6));
    const ly = top + h + 8;
    c.fillStyle = "rgba(11, 22, 68, 0.92)";
    c.strokeStyle = "rgba(122, 162, 247, 0.65)";
    c.lineWidth = 1;
    c.beginPath();
    c.roundRect ? c.roundRect(lx, ly, lw, 20, 10) : c.rect(lx, ly, lw, 20);
    c.fill();
    c.stroke();
    c.fillStyle = "#dbeafe";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(label, lx + lw / 2, ly + 10);
    c.restore();
  }

  // RF05 - Mini-mapa (Radar)
  function renderizarMinimap() {
    if (!minimapCanvas || !minimapCtx || !canvas) return;
    const mw = minimapCanvas.width;
    const mh = minimapCanvas.height;
    minimapCtx.clearRect(0, 0, mw, mh);
    minimapCtx.fillStyle = "#081034";
    minimapCtx.fillRect(0, 0, mw, mh);

    const b = calcularBoundsTodos();
    const pad = 120;
    const minX = b.minX - pad;
    const minY = b.minY - pad;
    const spanW = Math.max(400, b.maxX - b.minX + pad * 2);
    const spanH = Math.max(300, b.maxY - b.minY + pad * 2);
    const scale = Math.min(mw / spanW, mh / spanH);

    minimapCtx.save();
    minimapCtx.translate((mw - spanW * scale) / 2, (mh - spanH * scale) / 2);
    for (const n of state.nodes) {
      const nb = obterBoundsNode(n);
      minimapCtx.fillStyle = selectedIds.has(n.id) ? "#f6c945" : "rgba(183, 208, 255, 0.55)";
      minimapCtx.fillRect(
        (nb.x - minX) * scale,
        (nb.y - minY) * scale,
        Math.max(2, nb.w * scale),
        Math.max(2, nb.h * scale)
      );
    }

    // Retângulo do Viewport atual
    const tl = screenToWorld(0, 0);
    const br = screenToWorld(canvas.clientWidth, canvas.clientHeight);
    minimapCtx.strokeStyle = "#3dd68c";
    minimapCtx.lineWidth = 1.5;
    minimapCtx.strokeRect(
      (tl.x - minX) * scale,
      (tl.y - minY) * scale,
      (br.x - tl.x) * scale,
      (br.y - tl.y) * scale
    );
    minimapCtx.restore();
  }

  // --------------------------------------------------------------------------
  // POINTER EVENTS (MOUSE, TOUCH 2 DEDOS, STYLUS PALM REJECTION) (RNF05)
  // --------------------------------------------------------------------------
  function getCanvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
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

  function mundoParaLocalNode(n, wx, wy) {
    const w = n.width || 40;
    const h = n.height || 40;
    const ang = -(n.rotation || 0);
    const dx = wx - (n.x + w / 2);
    const dy = wy - (n.y + h / 2);
    return {
      x: dx * Math.cos(ang) - dy * Math.sin(ang) + w / 2,
      y: dx * Math.sin(ang) + dy * Math.cos(ang) + h / 2
    };
  }

  function localParaMundoNode(n, lx, ly) {
    const w = n.width || 40;
    const h = n.height || 40;
    const ang = n.rotation || 0;
    const dx = lx - w / 2;
    const dy = ly - h / 2;
    return {
      x: dx * Math.cos(ang) - dy * Math.sin(ang) + n.x + w / 2,
      y: dx * Math.sin(ang) + dy * Math.cos(ang) + n.y + h / 2
    };
  }

  function tracoTocaCirculo(n, wx, wy, raio) {
    const pts = n.points || [];
    if (pts.length === 0) return false;
    const loc = mundoParaLocalNode(n, wx, wy);
    const tol = raio + (n.styles?.strokeWidth || 4) / 2;
    if (pts.length === 1) return Math.hypot(pts[0].x - loc.x, pts[0].y - loc.y) <= tol;
    for (let i = 0; i < pts.length - 1; i++) {
      if (distPontoSegmento(loc.x, loc.y, pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y) <= tol) return true;
    }
    return false;
  }

  // Remove o trecho do traço dentro do círculo, devolvendo os pedaços restantes como novos nós
  function dividirTracoPelaBorracha(n, wx, wy, raio) {
    const loc = mundoParaLocalNode(n, wx, wy);
    const tol = raio + (n.styles?.strokeWidth || 4) / 2;
    const passo = Math.max(1, raio / 2);
    // Densifica os segmentos para que o corte seja preciso mesmo em traços rápidos
    const densos = [];
    const pts = n.points || [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      densos.push(a);
      const b = pts[i + 1];
      if (!b) break;
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const passos = Math.floor(d / passo);
      for (let k = 1; k < passos; k++) {
        const t = k / passos;
        densos.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          p: typeof a.p === "number" && typeof b.p === "number" ? a.p + (b.p - a.p) * t : a.p
        });
      }
    }

    const pedacos = [];
    let atual = [];
    let cortou = false;
    for (const p of densos) {
      if (Math.hypot(p.x - loc.x, p.y - loc.y) <= tol) {
        cortou = true;
        if (atual.length) pedacos.push(atual);
        atual = [];
      } else {
        atual.push(p);
      }
    }
    if (atual.length) pedacos.push(atual);
    if (!cortou) return null;

    const novos = [];
    pedacos
      .filter((seg) => seg.length >= 2)
      .forEach((seg, idx) => {
        const mundo = seg.map((p) => ({ ...localParaMundoNode(n, p.x, p.y), p: p.p }));
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const p of mundo) {
          minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
        }
        const c = cloneJson(n);
        c.id = idx === 0 ? n.id : gerarId("pen");
        c.x = minX;
        c.y = minY;
        c.width = Math.max(8, maxX - minX);
        c.height = Math.max(8, maxY - minY);
        c.rotation = 0;
        c.points = mundo.map((p) => ({ x: p.x - minX, y: p.y - minY, p: p.p }));
        delete c.rawPoints;
        novos.push(c);
      });
    return novos;
  }

  function apagarCelulasMatriz(n, wx, wy, raio) {
    if (!n.cells || wx < n.x - raio || wx > n.x + n.width + raio || wy < n.y - raio || wy > n.y + n.height + raio) return false;
    const cw = n.width / Math.max(1, n.cols);
    const ch = n.height / Math.max(1, n.rows);
    let apagou = false;
    const col0 = Math.max(0, Math.floor((wx - raio - n.x) / cw));
    const col1 = Math.min(n.cols - 1, Math.floor((wx + raio - n.x) / cw));
    const row0 = Math.max(0, Math.floor((wy - raio - n.y) / ch));
    const row1 = Math.min(n.rows - 1, Math.floor((wy + raio - n.y) / ch));
    for (let col = col0; col <= col1; col++) {
      for (let row = row0; row <= row1; row++) {
        const ccx = n.x + (col + 0.5) * cw;
        const ccy = n.y + (row + 0.5) * ch;
        const dentro = (wx >= n.x + col * cw && wx < n.x + (col + 1) * cw && wy >= n.y + row * ch && wy < n.y + (row + 1) * ch);
        if (dentro || Math.hypot(ccx - wx, ccy - wy) <= raio) {
          const key = `${col},${row}`;
          if (n.cells[key]) {
            delete n.cells[key];
            apagou = true;
          }
        }
      }
    }
    return apagou;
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
    undoStack.push(interaction.snapshot);
    if (undoStack.length > MAX_HISTORY) undoStack.shift();
    redoStack = [];
    interaction.recordedUndo = true;
    atualizarBotoesHistorico();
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
    // RNF05: Rejeição de palma — ignora touch enquanto stylus está ativo ou contato largo
    if (e.pointerType === "pen") {
      stylusActiveUntil = Date.now() + 1000;
      tabletDetected = true;
    }
    if (e.pointerType === "touch" && (Date.now() < stylusActiveUntil || (e.width > 36 && e.height > 36))) {
      return;
    }

    fecharEditorTexto(true);
    const pos = getCanvasPos(e);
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
    const ehBotaoDireito = e.button === 2 || (e.pointerType === "pen" && e.buttons === 2);

    // Botão 4 (e.buttons === 4 / middle / botão 3) => Pan/Drag de viewport
    if (e.buttons === 4 || e.button === 1 || (ehBotaoDireito && toolOpts.penRightAction === "pan") || spacePressed || activeTool === "pan") {
      interaction = { mode: "pan", lastScreen: pos };
      return;
    }

    // Ponta borracha da caneta (button 5 / buttons 32) ou botão lateral (e.buttons === 2) para switch transitório de borracha
    if (ehPontaBorracha || (ehBotaoDireito && (toolOpts.penRightAction === "eraser" || e.pointerType === "pen")) || (activeTool === "eraser" && e.button === 0 && !spacePressed)) {
      const worldErase = screenToWorld(pos.x, pos.y);
      const snapshot = JSON.stringify({ nodes: state.nodes, grid: state.grid, guides: state.guides });
      interaction = { mode: "erase", recordedUndo: false, snapshot, lastWorld: worldErase };
      hoverEraserScreen = { x: pos.x, y: pos.y };
      if (apagarComBorracha(worldErase.x, worldErase.y, obterRaioBorrachaMundo())) {
        registrarHistoricoBorracha();
      }
      solicitarRender();
      return;
    }

    if (ehBotaoDireito && toolOpts.penRightAction === "eyedropper") {
      const worldPick = screenToWorld(pos.x, pos.y);
      capturarCorNaPosicaoLousa(worldPick.x, worldPick.y);
      return;
    }

    const world = screenToWorld(pos.x, pos.y);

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

    // Ferramenta Pincel / Marca-texto (RF06)
    if (activeTool === "pen") {
      registrarHistorico();
      const pressaoIni = e.pointerType === "pen" ? clamp(e.pressure || 0.5, 0.05, 1) : 0.5;
      const usarPressao = Boolean(toolOpts.penPressure && e.pointerType === "pen" && !toolOpts.penHighlighter);
      const node = {
        id: gerarId("pen"),
        type: "pen",
        x: world.x,
        y: world.y,
        width: 10,
        height: 10,
        points: [{ x: 0, y: 0, p: pressaoIni, tiltX: e.tiltX || 0, tiltY: e.tiltY || 0 }],
        rawPoints: [{ x: world.x, y: world.y, p: pressaoIni, tiltX: e.tiltX || 0, tiltY: e.tiltY || 0 }],
        rotation: 0,
        zIndex: state.nodes.length + 1,
        styles: {
          color: toolOpts.penColor,
          strokeWidth: toolOpts.penHighlighter ? Math.max(14, toolOpts.penWidth * 3) : toolOpts.penWidth,
          opacity: toolOpts.penHighlighter ? 0.38 : toolOpts.penOpacity,
          pressureSensitive: usarPressao
        }
      };
      state.nodes.push(node);
      interaction = { mode: "drawPen", node };
      solicitarRender();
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
    const pos = getCanvasPos(e);
    if (e.pointerType === "pen") {
      stylusActiveUntil = Date.now() + 1000;
      tabletDetected = true;
      hoverPenScreen = { x: pos.x, y: pos.y, pressure: e.pressure || 0 };
      if (!interaction && (activeTool === "pen" || activeTool === "matrix")) {
        solicitarRender();
      }
    } else if (hoverPenScreen && e.pointerType === "mouse") {
      hoverPenScreen = null;
    }
    if (activePointers.has(e.pointerId)) activePointers.set(e.pointerId, pos);
    if (activeTool === "eraser" || interaction?.mode === "erase") {
      hoverEraserScreen = { x: pos.x, y: pos.y };
      solicitarRender();
    } else if (hoverEraserScreen) {
      hoverEraserScreen = null;
    }
    if (!interaction) {
      if (!spacePressed && activeTool === "select") {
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

    const world = screenToWorld(pos.x, pos.y);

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
      const n = interaction.node;
      const evs = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : null;
      const listaEv = evs && evs.length > 0 ? evs : [e];
      const minDist = e.pointerType === "pen" ? 1.3 / Math.max(0.25, state.camera.zoom) : 2.5;
      let adicionou = false;

      for (const ev of listaEv) {
        const pScreen = getCanvasPos(ev);
        const wpt = screenToWorld(pScreen.x, pScreen.y);
        const last = n.rawPoints[n.rawPoints.length - 1];
        if (Math.hypot(wpt.x - last.x, wpt.y - last.y) >= minDist) {
          const pr = ev.pointerType === "pen" ? clamp(ev.pressure || 0.5, 0.05, 1) : 0.5;
          n.rawPoints.push({ x: wpt.x, y: wpt.y, p: pr });
          adicionou = true;
        }
      }

      if (adicionou) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        for (const p of n.rawPoints) {
          minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
        }
        n.x = minX; n.y = minY;
        n.width = Math.max(8, maxX - minX);
        n.height = Math.max(8, maxY - minY);
        n.points = n.rawPoints.map((p) => ({ x: p.x - minX, y: p.y - minY, p: p.p }));
        solicitarRender();
      }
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
      const p1 = screenToWorld(interaction.startScreen.x, interaction.startScreen.y);
      const p2 = screenToWorld(interaction.currScreen.x, interaction.currScreen.y);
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
    const world = screenToWorld(sx, sy);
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
    if (!interaction) {
      if (!spacePressed && activeTool === "select") {
        atualizarCursorSelecaoHover(pos.x, pos.y);
      }
      return;
    }

    if (interaction.mode === "erase") {
      if (interaction.recordedUndo) agendarSalvamento();
      if (activeTool !== "eraser") hoverEraserScreen = null;
      solicitarRender();
    } else if (interaction.mode === "drawPen" && interaction.node) {
      delete interaction.node.rawPoints;
      agendarSalvamento();
    } else if (interaction.mode === "marquee") {
      const p1 = screenToWorld(interaction.startScreen.x, interaction.startScreen.y);
      const p2 = screenToWorld(interaction.currScreen.x, interaction.currScreen.y);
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
      const p1 = screenToWorld(interaction.startScreen.x, interaction.startScreen.y);
      const p2 = screenToWorld(interaction.currScreen.x, interaction.currScreen.y);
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
        if (!interaction.altDuplicou && undoStack.length > 0) {
          undoStack.pop();
          atualizarBotoesHistorico();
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
    solicitarRender();
  }

  function onDoubleClick(e) {
    const pos = getCanvasPos(e);
    const world = screenToWorld(pos.x, pos.y);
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
        html += `
          <div class="lousa-prop-grupo">
            <span class="lousa-prop-titulo">Imagem (RF18)</span>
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
      if (sel.length === 0) titulo.textContent = "Pincel & Marca-texto";
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Traço (RF06)</span>
          <div class="lousa-prop-linha">
            <label>Cor <input type="color" id="lousa-opt-pen-cor" value="${toolOpts.penColor}"></label>
            <label>Espessura <input type="number" id="lousa-opt-pen-w" min="1" max="40" value="${toolOpts.penWidth}"></label>
          </div>
          <div class="lousa-prop-linha">
            <button type="button" class="lousa-pill-btn ${!toolOpts.penHighlighter ? "ativo" : ""}" id="lousa-opt-pen-normal">${SVG_ICONS.pen} Caneta</button>
            <button type="button" class="lousa-pill-btn ${toolOpts.penHighlighter ? "ativo" : ""}" id="lousa-opt-pen-mark">${SVG_ICONS.highlighter} Marca-texto</button>
          </div>
          <span class="lousa-prop-titulo" style="margin-top:6px;">Mesa Digitalizadora (5080 LPI)</span>
          <label class="lousa-prop-linha" style="gap:6px;cursor:pointer;">
            <input type="checkbox" id="lousa-opt-pen-pressure" ${toolOpts.penPressure ? "checked" : ""}>
            <span>Sensibilidade à pressão</span>
          </label>
          <div class="lousa-prop-linha">
            <label style="width:100%;">Botão lateral da caneta
              <select id="lousa-opt-pen-right" style="width:100%;margin-top:3px;">
                <option value="pan" ${toolOpts.penRightAction === "pan" ? "selected" : ""}>Mover tela (Pan)</option>
                <option value="eraser" ${toolOpts.penRightAction === "eraser" ? "selected" : ""}>Borracha rápida</option>
                <option value="eyedropper" ${toolOpts.penRightAction === "eyedropper" ? "selected" : ""}>Conta-gotas</option>
              </select>
            </label>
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
      if (sel.length === 0) titulo.textContent = "Símbolos de Crochê";
      html += `
        <div class="lousa-prop-grupo">
          <span class="lousa-prop-titulo">Biblioteca CYC (Clique ou Arraste)</span>
          <div class="lousa-prop-linha">
            <label>Cor <input type="color" id="lousa-opt-croche-cor" value="${toolOpts.crochetColor}"></label>
          </div>
          <div class="lousa-simbolos-grid">
            ${SIMBOLOS_CROCHE.map(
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
    if (activeTool === "palette") carregarFiosInventario();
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
      el.innerHTML = fios.slice(0, 12).map((f) => {
        const hex = f.cor_hex || "#c9a0dc";
        const nome = String(f.nome || f.cor_nome || "Fio").replace(/</g, "&lt;");
        return `<span class="lousa-cor-chip" data-inv-fio-id="${f.id}" title="Adicionar ${nome} à Lousa"><i class="lousa-cor-bolinha" style="background:${hex}"></i>${nome}</span>`;
      }).join("");
      el.querySelectorAll("[data-inv-fio-id]").forEach((chip) => {
        chip.addEventListener("click", () => {
          const fio = fios.find((x) => String(x.id) === String(chip.dataset.invFioId));
          if (fio) {
            inserirAmostraCor({
              hex: fio.cor_hex || "#c9a0dc",
              nome: fio.cor_nome || fio.nome,
              marca: fio.marca || "",
              lote: fio.lote || ""
            });
            mostrarToast(`Fio "${fio.nome}" adicionado à Lousa`);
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
        }
      });
    });

    corpo.querySelectorAll("[data-align]").forEach((btn) => {
      btn.addEventListener("click", () => alinharSelecionados(btn.dataset.align));
    });

    corpo.querySelector("#lousa-opt-pen-cor")?.addEventListener("input", (e) => { toolOpts.penColor = e.target.value; });
    corpo.querySelector("#lousa-opt-pen-w")?.addEventListener("change", (e) => { toolOpts.penWidth = clamp(Number(e.target.value), 1, 40); });
    corpo.querySelector("#lousa-opt-pen-normal")?.addEventListener("click", () => { toolOpts.penHighlighter = false; atualizarInspetor(); });
    corpo.querySelector("#lousa-opt-pen-mark")?.addEventListener("click", () => { toolOpts.penHighlighter = true; atualizarInspetor(); });
    corpo.querySelector("#lousa-opt-pen-pressure")?.addEventListener("change", (e) => { toolOpts.penPressure = Boolean(e.target.checked); });
    corpo.querySelector("#lousa-opt-pen-right")?.addEventListener("change", (e) => { toolOpts.penRightAction = e.target.value; });
    corpo.querySelectorAll("[data-eraser-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        toolOpts.eraserMode = btn.dataset.eraserMode;
        atualizarInspetor();
        solicitarRender();
      });
    });
    corpo.querySelector("#lousa-opt-eraser-size")?.addEventListener("input", (e) => {
      toolOpts.eraserSize = clamp(Number(e.target.value) || 20, 4, 120);
      const lbl = corpo.querySelector("#lousa-opt-eraser-size-lbl");
      if (lbl) lbl.textContent = `${toolOpts.eraserSize}px`;
      solicitarRender();
    });

    corpo.querySelectorAll("[data-shape]").forEach((b) => {
      b.addEventListener("click", () => { toolOpts.shapeType = b.dataset.shape; atualizarInspetor(); });
    });
    corpo.querySelector("#lousa-opt-shape-stroke")?.addEventListener("input", (e) => { toolOpts.shapeStroke = e.target.value; });
    corpo.querySelector("#lousa-opt-shape-sw")?.addEventListener("change", (e) => { toolOpts.shapeStrokeWidth = clamp(Number(e.target.value), 1, 20); });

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
      const center = screenToWorld(canvas.clientWidth / 2, canvas.clientHeight / 2);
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
  // EXPORTAÇÃO (PNG, PNG TRANSPARENTE, JPG, SVG, PDF, JSON) (RF21, RF22)
  // --------------------------------------------------------------------------
  function baixarBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      a.remove();
      URL.revokeObjectURL(url);
    }, 500);
  }

  function gerarCanvasExportacao(transparente = false, escala = 2) {
    const b = calcularBoundsTodos();
    const pad = 40;
    const w = Math.max(400, Math.round((b.maxX - b.minX + pad * 2) * escala));
    const h = Math.max(300, Math.round((b.maxY - b.minY + pad * 2) * escala));
    const off = document.createElement("canvas");
    off.width = Math.min(4096, w);
    off.height = Math.min(4096, h);
    const octx = off.getContext("2d");
    const realScale = off.width / (b.maxX - b.minX + pad * 2);
    if (!transparente) {
      octx.fillStyle = "#0d163a";
      octx.fillRect(0, 0, off.width, off.height);
    }
    octx.save();
    octx.scale(realScale, realScale);
    octx.translate(-(b.minX - pad), -(b.minY - pad));
    const ordenados = [...state.nodes].sort((a, b2) => (a.zIndex || 0) - (b2.zIndex || 0));
    for (const n of ordenados) desenharNode(octx, n);
    octx.restore();
    return off;
  }

  function exportarSVG() {
    const b = calcularBoundsTodos();
    const pad = 40;
    const vw = Math.max(400, b.maxX - b.minX + pad * 2);
    const vh = Math.max(300, b.maxY - b.minY + pad * 2);
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${b.minX - pad} ${b.minY - pad} ${vw} ${vh}" width="${Math.round(vw)}" height="${Math.round(vh)}">`,
      `<rect x="${b.minX - pad}" y="${b.minY - pad}" width="${vw}" height="${vh}" fill="#0d163a"/>`
    ];
    const ordenados = [...state.nodes].sort((a, b2) => (a.zIndex || 0) - (b2.zIndex || 0));
    for (const n of ordenados) {
      if (n.type === "crochet") {
        const def = SIMBOLOS_CROCHE.find((s) => s.id === n.symbolId);
        if (def) {
          const cx = n.x + n.width / 2;
          const cy = n.y + n.height / 2;
          const deg = ((n.rotation || 0) * 180) / Math.PI;
          parts.push(`<g transform="translate(${cx} ${cy}) rotate(${deg}) scale(${n.width / 24} ${n.height / 28})" style="color:${n.styles?.color || "#f7f4eb"}">${def.svg}</g>`);
        }
      } else if (n.type === "rect") {
        parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="8" fill="${n.styles?.fill || "none"}" stroke="${n.styles?.stroke || "#7aa2f7"}" stroke-width="${n.styles?.strokeWidth || 2}"/>`);
      } else if (n.type === "ellipse") {
        parts.push(`<ellipse cx="${n.x + n.width / 2}" cy="${n.y + n.height / 2}" rx="${n.width / 2}" ry="${n.height / 2}" fill="${n.styles?.fill || "none"}" stroke="${n.styles?.stroke || "#7aa2f7"}" stroke-width="${n.styles?.strokeWidth || 2}"/>`);
      } else if (n.type === "line" || n.type === "arrow") {
        parts.push(`<line x1="${n.x}" y1="${n.y}" x2="${n.x2}" y2="${n.y2}" stroke="${n.styles?.stroke || "#7aa2f7"}" stroke-width="${n.styles?.strokeWidth || 2}"/>`);
      } else if (n.type === "sticky" || n.type === "text") {
        if (n.type === "sticky") {
          parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="8" fill="${n.styles?.bgColor || "#fff3a1"}"/>`);
        }
        const safe = String(n.text || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
        parts.push(`<text x="${n.x + 10}" y="${n.y + 22}" fill="${n.styles?.color || "#f7f4eb"}" font-size="${n.styles?.fontSize || 15}" font-family="sans-serif">${safe}</text>`);
      } else if (n.type === "matrix" && n.cells) {
        const cw = n.width / n.cols;
        const ch = n.height / n.rows;
        for (const k in n.cells) {
          const [cc, rr] = k.split(",").map(Number);
          parts.push(`<rect x="${n.x + cc * cw}" y="${n.y + rr * ch}" width="${cw}" height="${ch}" fill="${n.cells[k]}"/>`);
        }
      }
    }
    parts.push("</svg>");
    baixarBlob(new Blob([parts.join("\n")], { type: "image/svg+xml;charset=utf-8" }), "ponto-e-trama-lousa.svg");
  }

  // Gera PDF 1.4 paginado (Página 1: Visão Geral da Lousa, Página 2: Detalhes & Legenda)
  function exportarPDF() {
    const off = gerarCanvasExportacao(false, 2);
    const jpegDataUrl = off.toDataURL("image/jpeg", 0.9);
    const jpegBin = atob(jpegDataUrl.split(",")[1]);
    const imgBytes = new Uint8Array(jpegBin.length);
    for (let i = 0; i < jpegBin.length; i++) imgBytes[i] = jpegBin.charCodeAt(i);

    // Página 2: resumo de projeto, paleta e legenda em canvas A4
    const p2 = document.createElement("canvas");
    p2.width = 1190;
    p2.height = 842;
    const p2ctx = p2.getContext("2d");
    p2ctx.fillStyle = "#ffffff";
    p2ctx.fillRect(0, 0, p2.width, p2.height);
    p2ctx.fillStyle = "#0d1b4c";
    p2ctx.font = "bold 28px sans-serif";
    const proj = obterProjetoAtivoSafe();
    p2ctx.fillText(`Ponto & Trama — A Lousa (${proj?.nome || "Lousa Avulsa"})`, 50, 64);
    p2ctx.font = "16px sans-serif";
    p2ctx.fillText(`Total de elementos: ${state.nodes.length}   |   Modo de grade: ${state.grid.mode}`, 50, 102);

    const cores = calcularResumoCores();
    p2ctx.font = "bold 20px sans-serif";
    p2ctx.fillText("Paleta de Cores Utilizada", 50, 155);
    let cy = 190;
    cores.slice(0, 14).forEach((c, idx) => {
      const col = idx >= 7 ? 320 : 50;
      const rowY = cy + (idx % 7) * 34;
      p2ctx.fillStyle = c.hex;
      p2ctx.fillRect(col, rowY - 16, 22, 22);
      p2ctx.strokeStyle = "#333";
      p2ctx.strokeRect(col, rowY - 16, 22, 22);
      p2ctx.fillStyle = "#111";
      p2ctx.font = "15px sans-serif";
      p2ctx.fillText(`${c.hex.toUpperCase()} (${c.count}x)`, col + 32, rowY);
    });

    const p2Bin = atob(p2.toDataURL("image/jpeg", 0.9).split(",")[1]);
    const p2Bytes = new Uint8Array(p2Bin.length);
    for (let i = 0; i < p2Bin.length; i++) p2Bytes[i] = p2Bin.charCodeAt(i);

    const pdfBlob = montarPDFDuasPaginas(imgBytes, off.width, off.height, p2Bytes, p2.width, p2.height);
    baixarBlob(pdfBlob, "ponto-e-trama-lousa.pdf");
  }

  function montarPDFDuasPaginas(img1, w1, h1, img2, w2, h2) {
    const enc = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let pos = 0;
    const pushStr = (s) => { const b = enc.encode(s); chunks.push(b); pos += b.length; };
    const pushBin = (b) => { chunks.push(b); pos += b.length; };
    const beginObj = (id) => { offsets[id] = pos; pushStr(`${id} 0 obj\n`); };

    pushStr("%PDF-1.4\n");
    beginObj(1); pushStr("<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    beginObj(2); pushStr("<< /Type /Pages /Kids [3 0 R 6 0 R] /Count 2 >>\nendobj\n");

    const fitA4 = (w, h) => {
      const pw = 842, ph = 595;
      const sc = Math.min((pw - 40) / w, (ph - 40) / h);
      const dw = (w * sc).toFixed(2), dh = (h * sc).toFixed(2);
      const dx = ((pw - dw) / 2).toFixed(2), dy = ((ph - dh) / 2).toFixed(2);
      return { pw, ph, dw, dh, dx, dy };
    };

    const f1 = fitA4(w1, h1);
    const c1 = `q ${f1.dw} 0 0 ${f1.dh} ${f1.dx} ${f1.dy} cm /Im1 Do Q\n`;
    beginObj(3); pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f1.pw} ${f1.ph}] /Resources << /XObject << /Im1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n`);
    beginObj(4); pushStr(`<< /Type /XObject /Subtype /Image /Width ${w1} /Height ${h1} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img1.length} >>\nstream\n`);
    pushBin(img1); pushStr("\nendstream\nendobj\n");
    beginObj(5); pushStr(`<< /Length ${c1.length} >>\nstream\n${c1}endstream\nendobj\n`);

    const f2 = fitA4(w2, h2);
    const c2 = `q ${f2.dw} 0 0 ${f2.dh} ${f2.dx} ${f2.dy} cm /Im2 Do Q\n`;
    beginObj(6); pushStr(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f2.pw} ${f2.ph}] /Resources << /XObject << /Im2 7 0 R >> >> /Contents 8 0 R >>\nendobj\n`);
    beginObj(7); pushStr(`<< /Type /XObject /Subtype /Image /Width ${w2} /Height ${h2} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img2.length} >>\nstream\n`);
    pushBin(img2); pushStr("\nendstream\nendobj\n");
    beginObj(8); pushStr(`<< /Length ${c2.length} >>\nstream\n${c2}endstream\nendobj\n`);

    const xrefPos = pos;
    pushStr(`xref\n0 9\n0000000000 65535 f \n`);
    for (let i = 1; i <= 8; i++) {
      pushStr(`${String(offsets[i]).padStart(10, "0")} 00000 n \n`);
    }
    pushStr(`trailer\n<< /Size 9 /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);
    return new Blob(chunks, { type: "application/pdf" });
  }

  function executarExportacao(tipo) {
    if (tipo === "png" || tipo === "png-transparent") {
      const off = gerarCanvasExportacao(tipo === "png-transparent", 2);
      off.toBlob((b) => b && baixarBlob(b, `ponto-e-trama-lousa${tipo === "png-transparent" ? "-transparente" : ""}.png`), "image/png");
    } else if (tipo === "jpg") {
      const off = gerarCanvasExportacao(false, 2);
      off.toBlob((b) => b && baixarBlob(b, "ponto-e-trama-lousa.jpg"), "image/jpeg", 0.92);
    } else if (tipo === "svg") {
      exportarSVG();
    } else if (tipo === "pdf") {
      exportarPDF();
    } else if (tipo === "json") {
      baixarBlob(new Blob([JSON.stringify(state, null, 2)], { type: "application/json" }), "ponto-e-trama-lousa.json");
    }
  }

  // --------------------------------------------------------------------------
  // CONTROLES DE UI, ATALHOS E INICIALIZAÇÃO
  // --------------------------------------------------------------------------
  function definirFerramenta(tool) {
    activeTool = tool;
    document.querySelectorAll(".lousa-dock-btn").forEach((b) => {
      b.classList.toggle("ativo", b.dataset.lousaTool === tool);
    });
    if (canvas) canvas.classList.toggle("modo-borracha", tool === "eraser");
    if (tool !== "eraser" && hoverEraserScreen) {
      hoverEraserScreen = null;
      solicitarRender();
    }
    if (tool === "image") {
      document.getElementById("lousa-input-imagem")?.click();
    }
    atualizarInspetor();
  }

  function sincronizarControlesTopo() {
    const sel = document.getElementById("lousa-select-grade");
    if (sel) sel.value = state.grid.mode;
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
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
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
    window.addEventListener("pointercancel", onPointerUp);
    canvas.addEventListener("pointerleave", () => {
      if (hoverPenScreen || hoverEraserScreen) {
        hoverPenScreen = null;
        if (interaction?.mode !== "erase") hoverEraserScreen = null;
        solicitarRender();
      }
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("dblclick", onDoubleClick);

    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const pos = getCanvasPos(e);
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        aplicarZoom(state.camera.zoom * factor, pos.x, pos.y);
      },
      { passive: false }
    );

    // Drag & Drop de símbolos ou imagens no canvas
    canvas.addEventListener("dragover", (e) => e.preventDefault());
    canvas.addEventListener("drop", (e) => {
      e.preventDefault();
      const pos = getCanvasPos(e);
      const world = screenToWorld(pos.x, pos.y);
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
      if (state.guides.h.enabled) state.guides.h.y = screenToWorld(0, canvas.clientHeight / 2).y;
      e.currentTarget.classList.toggle("ativo", state.guides.h.enabled);
      solicitarRender();
    });
    document.getElementById("lousa-btn-regua-v")?.addEventListener("click", (e) => {
      state.guides.v.enabled = !state.guides.v.enabled;
      if (state.guides.v.enabled) state.guides.v.x = screenToWorld(canvas.clientWidth / 2, 0).x;
      e.currentTarget.classList.toggle("ativo", state.guides.v.enabled);
      solicitarRender();
    });

    // Zoom HUD
    document.getElementById("lousa-zoom-in")?.addEventListener("click", () => aplicarZoom(state.camera.zoom * 1.25));
    document.getElementById("lousa-zoom-out")?.addEventListener("click", () => aplicarZoom(state.camera.zoom / 1.25));
    document.getElementById("lousa-zoom-reset")?.addEventListener("click", () => aplicarZoom(1));
    document.getElementById("lousa-zoom-fit")?.addEventListener("click", ajustarATela);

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

    // Inspetor toggle
    document.getElementById("lousa-btn-toggle-inspetor")?.addEventListener("click", () => {
      document.getElementById("lousa-inspetor")?.classList.toggle("recolhido");
    });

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
    document.getElementById("lousa-btn-limpar-tudo")?.addEventListener("click", () => {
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

    // Modal Atalhos
    document.getElementById("lousa-btn-atalhos")?.addEventListener("click", () => {
      document.getElementById("lousa-modal-atalhos").hidden = false;
    });
    document.getElementById("lousa-atalhos-fechar")?.addEventListener("click", () => {
      document.getElementById("lousa-modal-atalhos").hidden = true;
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

    // Atalhos de Teclado (RNF04)
    window.addEventListener("keydown", (e) => {
      const sec = document.getElementById("secao-lousa");
      if (!sec || sec.style.display === "none") return;
      if (e.key === "Shift") shiftPressed = true;
      const emInput = ["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName);
      if (emInput) {
        if (e.key === "Escape") fecharEditorTexto(true);
        return;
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
          solicitarRender();
          mostrarToast(`Tamanho da borracha: ${toolOpts.eraserSize}px`);
        } else if (e.key === "]" && activeTool === "eraser") {
          toolOpts.eraserSize = clamp(toolOpts.eraserSize + 4, 4, 120);
          atualizarInspetor();
          solicitarRender();
          mostrarToast(`Tamanho da borracha: ${toolOpts.eraserSize}px`);
        } else if (e.key === "[") {
          toolOpts.penWidth = clamp(toolOpts.penWidth - 1, 1, 40);
          atualizarInspetor();
          solicitarRender();
          mostrarToast(`Espessura do pincel: ${toolOpts.penWidth}px`);
        } else if (e.key === "]") {
          toolOpts.penWidth = clamp(toolOpts.penWidth + 1, 1, 40);
          atualizarInspetor();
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
      if (e.code === "Space") {
        spacePressed = false;
        if (canvas) canvas.style.cursor = "default";
      }
    });

    window.addEventListener("resize", redimensionarCanvas);
    window.addEventListener("ponto-trama:ferramenta-alterada", (e) => {
      if (e.detail?.ferramenta === "lousa") {
        setTimeout(redimensionarCanvas, 30);
      }
    });
    window.addEventListener("ponto-trama:projeto-ativo-mudou", () => {
      carregarDoProjetoOuLocal();
    });
  }

  function init() {
    if (initialized) {
      redimensionarCanvas();
      return;
    }
    initialized = true;
    canvas = document.getElementById("lousa-canvas");
    if (!canvas) return;
    ctx = canvas.getContext("2d");
    minimapCanvas = document.getElementById("lousa-minimap");
    minimapCtx = minimapCanvas ? minimapCanvas.getContext("2d") : null;

    vincularEventos();
    carregarDoProjetoOuLocal();
    redimensionarCanvas();
  }

  return {
    init,
    carregarDoProjeto: carregarDoProjetoOuLocal,
    flushParaProjeto,
    limparDoProjeto,
    obterEstado: () => cloneJson(state)
  };
})();
