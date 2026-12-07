// ==========================================================================
// PONTO & TRAMA — MOTOR DA MESA DIGITALIZADORA (SUAVIZAÇÃO, PRESSÃO & ATALHOS)
// Módulo puro (zero dependências externas) compartilhado entre Web, Ubuntu (.deb)
// e Android (.apk). Compatível com OpenTabletDriver, Wacom, Huion, XP-Pen e
// Apple Pencil / S-Pen.
// ==========================================================================

const MesaDigitalizadoraPT = (() => {
  const STORAGE_KEY = "ponto_trama_mesa_config_v1";

  const ACOES_DISPONIVEIS = [
    { id: "none", label: "Desativado" },
    { id: "undo", label: "Desfazer (Ctrl+Z)" },
    { id: "redo", label: "Refazer (Ctrl+Y)" },
    { id: "toggle_pen_eraser", label: "Alternar Caneta / Borracha" },
    { id: "eraser_hold", label: "Segurar para Borracha Temporária" },
    { id: "pan_hold", label: "Segurar para Mover Tela (Pan / Mãozinha)" },
    { id: "zoom_in", label: "Zoom In (+)" },
    { id: "zoom_out", label: "Zoom Out (−)" },
    { id: "clear_canvas", label: "Limpar Tela" },
    { id: "brush_inc", label: "Aumentar Espessura do Pincel" },
    { id: "brush_dec", label: "Diminuir Espessura do Pincel" },
    { id: "cycle_color", label: "Trocar Cor do Pincel" },
    { id: "eyedropper", label: "Conta-gotas (Capturar Cor)" }
  ];

  const ACOES_IDS = new Set(ACOES_DISPONIVEIS.map((a) => a.id));

  const CURVAS_PRESSAO = {
    suave: { id: "suave", label: "Suave", gamma: 0.62, desc: "Atinge traço cheio com menos força" },
    linear: { id: "linear", label: "Linear", gamma: 1.0, desc: "Resposta 1:1 fiel ao sensor" },
    firme: { id: "firme", label: "Firme", gamma: 1.55, desc: "Mais controle para traços finos" }
  };

  function criarConfigPadrao() {
    return {
      version: 1,
      estabilizador: 35, // 0..100
      curvaPressao: "linear", // suave | linear | firme
      pressaoAtiva: true,
      pressaoPorVelocidade: true,
      dinamicaOpacidade: false,
      palmRejection: true,
      estiloCursor: "circulo", // circulo | mira | nativo
      botoesCaneta: {
        barrel1: "pan_hold",
        barrel2: "eraser_hold",
        eraserTip: "eraser_hold"
      },
      expressKeys: [
        { id: "ek_1", combo: "Ctrl+Z", acao: "undo" },
        { id: "ek_2", combo: "Ctrl+Y", acao: "redo" },
        { id: "ek_3", combo: "E", acao: "toggle_pen_eraser" },
        { id: "ek_4", combo: "Space", acao: "pan_hold" }
      ]
    };
  }

  let config = criarConfigPadrao();
  const ouvintes = new Set();

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function validarAcao(acao, fallback = "none") {
    return ACOES_IDS.has(acao) ? acao : fallback;
  }

  function sanitizarConfig(raw) {
    const base = criarConfigPadrao();
    if (!raw || typeof raw !== "object") return base;

    const estab = Number(raw.estabilizador);
    const curva = CURVAS_PRESSAO[raw.curvaPressao] ? raw.curvaPressao : base.curvaPressao;
    const cursor = ["circulo", "mira", "nativo"].includes(raw.estiloCursor)
      ? raw.estiloCursor
      : base.estiloCursor;

    const bc = raw.botoesCaneta && typeof raw.botoesCaneta === "object" ? raw.botoesCaneta : {};
    const expressRaw = Array.isArray(raw.expressKeys) ? raw.expressKeys : base.expressKeys;
    const expressKeys = [];
    for (let i = 0; i < expressRaw.length && expressKeys.length < 24; i++) {
      const item = expressRaw[i];
      if (!item || typeof item !== "object") continue;
      const combo = typeof item.combo === "string" ? item.combo.trim() : "";
      if (!combo) continue;
      expressKeys.push({
        id: typeof item.id === "string" && item.id ? item.id : `ek_${i + 1}`,
        combo,
        acao: validarAcao(item.acao, "none")
      });
    }

    return {
      version: 1,
      estabilizador: Number.isFinite(estab) ? Math.round(clamp(estab, 0, 100)) : base.estabilizador,
      curvaPressao: curva,
      pressaoAtiva: typeof raw.pressaoAtiva === "boolean" ? raw.pressaoAtiva : base.pressaoAtiva,
      pressaoPorVelocidade:
        typeof raw.pressaoPorVelocidade === "boolean" ? raw.pressaoPorVelocidade : base.pressaoPorVelocidade,
      dinamicaOpacidade:
        typeof raw.dinamicaOpacidade === "boolean" ? raw.dinamicaOpacidade : base.dinamicaOpacidade,
      palmRejection: typeof raw.palmRejection === "boolean" ? raw.palmRejection : base.palmRejection,
      estiloCursor: cursor,
      botoesCaneta: {
        barrel1: validarAcao(bc.barrel1, base.botoesCaneta.barrel1),
        barrel2: validarAcao(bc.barrel2, base.botoesCaneta.barrel2),
        eraserTip: validarAcao(bc.eraserTip, base.botoesCaneta.eraserTip)
      },
      expressKeys
    };
  }

  function carregarConfig() {
    try {
      if (typeof localStorage !== "undefined") {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          config = sanitizarConfig(JSON.parse(raw));
          return obterConfig();
        }
      }
    } catch {
      // fallback para padrão
    }
    config = criarConfigPadrao();
    return obterConfig();
  }

  function salvarConfig(parcial, notificar = true) {
    const mesclada =
      parcial && typeof parcial === "object"
        ? {
            ...config,
            ...parcial,
            botoesCaneta: {
              ...config.botoesCaneta,
              ...(parcial.botoesCaneta || {})
            },
            expressKeys: Array.isArray(parcial.expressKeys) ? parcial.expressKeys : config.expressKeys
          }
        : config;

    config = sanitizarConfig(mesclada);
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
      }
    } catch {
      // ignora quota cheia
    }
    if (notificar) {
      const snap = obterConfig();
      for (const fn of ouvintes) {
        try {
          fn(snap);
        } catch {
          // isola erro de listener
        }
      }
      if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
        try {
          window.dispatchEvent(new CustomEvent("ponto-trama:mesa-config-alterada", { detail: snap }));
        } catch {
          // ignora
        }
      }
    }
    return obterConfig();
  }

  function restaurarPadroes() {
    return salvarConfig(criarConfigPadrao(), true);
  }

  function obterConfig() {
    return {
      ...config,
      botoesCaneta: { ...config.botoesCaneta },
      expressKeys: config.expressKeys.map((k) => ({ ...k }))
    };
  }

  function aoAlterar(fn) {
    if (typeof fn !== "function") return () => {};
    ouvintes.add(fn);
    return () => ouvintes.delete(fn);
  }

  // --------------------------------------------------------------------------
  // DINÂMICA DE PRESSÃO E FALLBACK POR VELOCIDADE
  // --------------------------------------------------------------------------

  function aplicarCurvaPressao(pressaoBruta, curvaId = config.curvaPressao) {
    const p = clamp(Number.isFinite(pressaoBruta) ? pressaoBruta : 0.5, 0.04, 1);
    const gamma = CURVAS_PRESSAO[curvaId]?.gamma || 1.0;
    return clamp(Math.pow(p, gamma), 0.05, 1);
  }

  /**
   * Quando a mesa/driver não entrega pressão real (ex.: valor constante 0 ou 0.5),
   * estima uma pressão orgânica inversamente proporcional à velocidade do traço:
   * movimentos lentos = traço mais firme; movimentos rápidos = traço mais fino.
   */
  function calcularPressaoPorVelocidade(velocidadePxMs, pressaoAnterior = 0.55) {
    const v = clamp(Number.isFinite(velocidadePxMs) ? velocidadePxMs : 0, 0, 3.2);
    const alvo = clamp(0.82 - (v / 2.6) * 0.58, 0.22, 0.88);
    const ant = Number.isFinite(pressaoAnterior) ? pressaoAnterior : 0.55;
    return clamp(ant * 0.72 + alvo * 0.28, 0.18, 0.92);
  }

  function temPressaoReal(e) {
    if (!e || typeof e.pressure !== "number" || !Number.isFinite(e.pressure)) return false;
    if (e.pressure <= 0) return false;
    // Mouse e drivers sem pressão costumam fixar 0.5 exatamente
    if (e.pointerType !== "pen" && Math.abs(e.pressure - 0.5) < 0.0005) return false;
    return true;
  }

  function calcularLarguraTraco(baseWidth, pressure, pressureSensitive = true) {
    const base = Math.max(0.8, Number(baseWidth) || 4);
    if (!pressureSensitive) return base;
    const p = clamp(Number.isFinite(pressure) ? pressure : 0.5, 0.05, 1);
    return Math.max(0.75, base * (0.2 + 1.25 * p));
  }

  function calcularOpacidadeTraco(baseOpacity, pressure, dinamicaOpacidade = config.dinamicaOpacidade) {
    const op = clamp(Number.isFinite(baseOpacity) ? baseOpacity : 1, 0.05, 1);
    if (!dinamicaOpacidade) return op;
    const p = clamp(Number.isFinite(pressure) ? pressure : 0.5, 0.05, 1);
    return clamp(op * (0.35 + 0.65 * p), 0.08, 1);
  }

  // --------------------------------------------------------------------------
  // ESTABILIZADOR / SUAVIZADOR ADAPTATIVO (BAIXA LATÊNCIA + ZERO PICOTE)
  // --------------------------------------------------------------------------

  /**
   * Cria um filtro de estabilização para um traço individual.
   * Combina EMA adaptativa (tipo One-Euro simplificado / Lazy Brush):
   * - Em 0%: passa os pontos praticamente crus (latência zero).
   * - Em 1..100%: filtra tremor de mão em baixa velocidade e aumenta o ganho
   *   em movimentos rápidos para nunca criar atraso incômodo.
   */
  function criarSuavizador(estabilizadorPct = config.estabilizador) {
    const nivel = clamp(Number(estabilizadorPct) || 0, 0, 100) / 100;
    // Alpha base: 1.0 em 0% -> 0.16 em 100%
    const alphaBase = 1 - nivel * 0.84;
    let sx = null;
    let sy = null;
    let sp = null;
    let lastRawX = null;
    let lastRawY = null;
    let lastTime = 0;

    return {
      adicionar(x, y, pressure, timeMs = 0) {
        if (sx === null) {
          sx = x;
          sy = y;
          sp = pressure;
          lastRawX = x;
          lastRawY = y;
          lastTime = timeMs;
          return { x, y, p: pressure, velocidade: 0 };
        }

        const dt = Math.max(1, timeMs - lastTime || 8);
        const distRaw = Math.hypot(x - lastRawX, y - lastRawY);
        const velocidade = distRaw / dt;

        // Compensação adaptativa: movimentos rápidos puxam o alpha para cima,
        // eliminando a sensação de "elástico lento" mesmo com estabilizador alto.
        const boostVelocidade = nivel > 0 ? clamp(velocidade * 0.22, 0, 0.45) : 0;
        const alpha = clamp(alphaBase + boostVelocidade, 0.14, 1);

        sx = sx + (x - sx) * alpha;
        sy = sy + (y - sy) * alpha;
        sp = sp + (pressure - sp) * 0.42;

        lastRawX = x;
        lastRawY = y;
        lastTime = timeMs;

        return { x: sx, y: sy, p: sp, velocidade };
      },
      obterAtual() {
        return sx === null ? null : { x: sx, y: sy, p: sp };
      },
      finalizar(alvoX, alvoY, alvoP) {
        if (sx === null) return null;
        const dist = Math.hypot(alvoX - sx, alvoY - sy);
        if (dist < 0.4) return null;
        sx = alvoX;
        sy = alvoY;
        sp = alvoP;
        return { x: sx, y: sy, p: sp };
      }
    };
  }

  /**
   * Desenha um segmento contínuo entre os pontos médios de (p0, p1) e (p1, p2)
   * usando curva quadrática de Bézier com p1 como ponto de controle.
   * Garante junções C1 suaves sem degraus ou "picotes", inclusive com pressão variável.
   */
  function desenharSegmentoBezier(ctx, p0, p1, p2, baseWidth, pressureSensitive, baseOpacity = 1, dinamicaOpacidade = false) {
    if (!ctx || !p0 || !p1 || !p2) return;
    const mid1X = (p0.x + p1.x) * 0.5;
    const mid1Y = (p0.y + p1.y) * 0.5;
    const mid2X = (p1.x + p2.x) * 0.5;
    const mid2Y = (p1.y + p2.y) * 0.5;

    const pAvg = ((p0.p ?? 0.5) + (p1.p ?? 0.5) * 2 + (p2.p ?? 0.5)) * 0.25;
    ctx.lineWidth = calcularLarguraTraco(baseWidth, pAvg, pressureSensitive);
    if (dinamicaOpacidade) {
      ctx.globalAlpha = calcularOpacidadeTraco(baseOpacity, pAvg, true);
    }
    ctx.beginPath();
    ctx.moveTo(mid1X, mid1Y);
    ctx.quadraticCurveTo(p1.x, p1.y, mid2X, mid2Y);
    ctx.stroke();
  }

  /**
   * Renderiza um traço completo (array de pontos {x, y, p}) usando curvas quadráticas
   * contínuas por pontos médios. Usado tanto na camada consolidada quanto no scratchpad.
   */
  function desenharTracoCompleto(ctx, pts, opts = {}) {
    if (!ctx || !Array.isArray(pts) || pts.length === 0) return;
    const baseWidth = opts.strokeWidth || 4;
    const color = opts.color || "#f7f4eb";
    const baseOpacity = opts.opacity ?? 1;
    const pressureSensitive = Boolean(opts.pressureSensitive);
    const dinamicaOpacidade = Boolean(opts.dinamicaOpacidade);

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.globalAlpha = baseOpacity;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (pts.length === 1) {
      const r = calcularLarguraTraco(baseWidth, pts[0].p, pressureSensitive) * 0.5;
      if (dinamicaOpacidade) {
        ctx.globalAlpha = calcularOpacidadeTraco(baseOpacity, pts[0].p, true);
      }
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    if (pts.length === 2) {
      const pAvg = ((pts[0].p ?? 0.5) + (pts[1].p ?? 0.5)) * 0.5;
      ctx.lineWidth = calcularLarguraTraco(baseWidth, pAvg, pressureSensitive);
      if (dinamicaOpacidade) {
        ctx.globalAlpha = calcularOpacidadeTraco(baseOpacity, pAvg, true);
      }
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      ctx.lineTo(pts[1].x, pts[1].y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    if (!pressureSensitive && !dinamicaOpacidade) {
      ctx.lineWidth = baseWidth;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) * 0.5;
        const midY = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
      ctx.stroke();
      ctx.restore();
      return;
    }

    // Primeiro meio-segmento: pts[0] -> mid(pts[0], pts[1])
    const pIni = ((pts[0].p ?? 0.5) + (pts[1].p ?? 0.5)) * 0.5;
    ctx.lineWidth = calcularLarguraTraco(baseWidth, pIni, pressureSensitive);
    if (dinamicaOpacidade) ctx.globalAlpha = calcularOpacidadeTraco(baseOpacity, pIni, true);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo((pts[0].x + pts[1].x) * 0.5, (pts[0].y + pts[1].y) * 0.5);
    ctx.stroke();

    // Segmentos centrais C1 contínuos
    for (let i = 1; i < pts.length - 1; i++) {
      desenharSegmentoBezier(
        ctx,
        pts[i - 1],
        pts[i],
        pts[i + 1],
        baseWidth,
        pressureSensitive,
        baseOpacity,
        dinamicaOpacidade
      );
    }

    // Último meio-segmento: mid(pts[n-2], pts[n-1]) -> pts[n-1]
    const n = pts.length;
    const pFim = ((pts[n - 2].p ?? 0.5) + (pts[n - 1].p ?? 0.5)) * 0.5;
    ctx.lineWidth = calcularLarguraTraco(baseWidth, pFim, pressureSensitive);
    if (dinamicaOpacidade) ctx.globalAlpha = calcularOpacidadeTraco(baseOpacity, pFim, true);
    ctx.beginPath();
    ctx.moveTo((pts[n - 2].x + pts[n - 1].x) * 0.5, (pts[n - 2].y + pts[n - 1].y) * 0.5);
    ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
    ctx.stroke();
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // NORMALIZAÇÃO E DETECÇÃO DE EXPRESS KEYS & BOTÕES DA CANETA
  // --------------------------------------------------------------------------

  const TECLAS_MODIFICADORAS = new Set(["Control", "Shift", "Alt", "Meta"]);

  function normalizarNomeTecla(key, code = "") {
    if (!key) return "";
    if (key === " " || code === "Space") return "Space";
    if (key.length === 1) return key.toUpperCase();
    const mapa = {
      ArrowUp: "ArrowUp",
      ArrowDown: "ArrowDown",
      ArrowLeft: "ArrowLeft",
      ArrowRight: "ArrowRight",
      Escape: "Esc",
      Backspace: "Backspace",
      Delete: "Delete",
      Enter: "Enter",
      Tab: "Tab"
    };
    return mapa[key] || key;
  }

  /**
   * Converte um KeyboardEvent em string canônica (ex.: "Ctrl+Z", "Ctrl+Shift+Z",
   * "F13", "Alt+E", "Space"). Retorna "" se for apenas uma tecla modificadora isolada.
   */
  function normalizarComboTecla(e) {
    if (!e || !e.key) return "";
    if (TECLAS_MODIFICADORAS.has(e.key)) return "";
    const partes = [];
    if (e.ctrlKey || e.metaKey) partes.push("Ctrl");
    if (e.altKey) partes.push("Alt");
    if (e.shiftKey && e.key.length > 1) partes.push("Shift");
    else if (e.shiftKey && (e.ctrlKey || e.metaKey || e.altKey)) partes.push("Shift");
    const nome = normalizarNomeTecla(e.key, e.code);
    if (!nome) return "";
    partes.push(nome);
    return partes.join("+");
  }

  function resolverAcaoExpressKey(e) {
    const combo = normalizarComboTecla(e);
    if (!combo) return null;
    const alvo = combo.toLowerCase();
    for (const item of config.expressKeys) {
      if (item.acao && item.acao !== "none" && item.combo.toLowerCase() === alvo) {
        return { combo: item.combo, acao: item.acao, id: item.id };
      }
    }
    return null;
  }

  function resolverAcaoBotaoCaneta(tipoBotao) {
    if (tipoBotao === "eraserTip") return config.botoesCaneta.eraserTip || "eraser_hold";
    if (tipoBotao === "barrel1") return config.botoesCaneta.barrel1 || "pan_hold";
    if (tipoBotao === "barrel2") return config.botoesCaneta.barrel2 || "eraser_hold";
    return "none";
  }

  // Inicializa carregando do localStorage ao carregar o módulo
  carregarConfig();

  return {
    STORAGE_KEY,
    ACOES_DISPONIVEIS,
    CURVAS_PRESSAO,
    criarConfigPadrao,
    carregarConfig,
    salvarConfig,
    restaurarPadroes,
    obterConfig,
    aoAlterar,
    aplicarCurvaPressao,
    calcularPressaoPorVelocidade,
    temPressaoReal,
    calcularLarguraTraco,
    calcularOpacidadeTraco,
    criarSuavizador,
    desenharSegmentoBezier,
    desenharTracoCompleto,
    normalizarComboTecla,
    resolverAcaoExpressKey,
    resolverAcaoBotaoCaneta
  };
})();

if (typeof window !== "undefined") {
  window.MesaDigitalizadoraPT = MesaDigitalizadoraPT;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = MesaDigitalizadoraPT;
}
