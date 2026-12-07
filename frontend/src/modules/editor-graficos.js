// ==========================================================================
// PONTO & TRAMA — FERRAMENTA: EDITOR DE GRÁFICOS (CROCHÊ / C2C / TAPESTRY / TRICÔ)
// - Motor HTML5 Canvas 60fps (RNF01) com zoom, pan, Undo/Redo, simetria H/V
// - Ferramentas: Pincel, Borracha, Balde (Flood Fill), Conta-gotas, Linha,
//   Retângulo, Elipse, Seleção (Copiar/Colar/Mover/Espelhar) (RF01-RF05)
// - Importador de Imagens: Foto e Pixel Art Quadriculada com Recorte (Crop),
//   Calibração de Malha (Grid Overlay + Detecção Automática), Amostragem
//   Central 45% (RN02), Limpeza/Mesclagem de Cores e Sugestão de Fios (RF06-RF13)
// - Modo Execução: Trava edição, destaque de carreira ativa (Carreira 1 na base,
//   RN01), leitura Plano/Circular & Destro/Canhoto, sincronização bidirecional
//   com o Contador de Carreiras, leitura em blocos marcáveis e Alto Contraste
// - Autosave local + salvamento em Projetos + Exportação PNG e PDF (RF21-RF22)
// ==========================================================================

const EditorGraficos = (() => {
  const STORAGE_AUTOSAVE = "ponto_trama_editor_graficos_autosave_v1";
  const MIN_DIM = 5;
  const MAX_DIM = 200; // RN04
  const MAX_HISTORICO = 50;
  const {
    SIMBOLOS_PADRAO,
    CORES_TEXTO_MAPA,
    hexParaRgb,
    rgbParaHex,
    corContrasteTexto,
    distanciaPerceptualRgb,
    inferirHexFio
  } = EditorGraficosPaleta;
  const {
    pontosLinhaBresenham,
    pontosRetangulo,
    pontosElipse,
    normalizarSelecao
  } = EditorGraficosCanvas;

  let jaInicializado = false;
  let rafId = null;
  let precisaRedesenhar = true;
  let timerToast = null;
  let sincronizandoContador = false;

  // Estado principal do gráfico
  const estado = {
    nome: "Meu Gráfico",
    largura: 24,
    altura: 24,
    proporcaoCelula: 1, // largura / altura (1 = 1:1)
    celulas: new Uint8Array(24 * 24), // índice na paleta (0 = fundo)
    paleta: [
      { hex: "#f7f3e8", nome: "Fundo (Creme)", simbolo: "", fio_id: null, fio_marca: "", fio_cor_codigo: "" },
      { hex: "#1b2e5a", nome: "Azul Marinho", simbolo: "●", fio_id: null, fio_marca: "", fio_cor_codigo: "" },
      { hex: "#d64550", nome: "Vermelho", simbolo: "▲", fio_id: null, fio_marca: "", fio_cor_codigo: "" },
      { hex: "#2e8b57", nome: "Verde Folha", simbolo: "■", fio_id: null, fio_marca: "", fio_cor_codigo: "" },
      { hex: "#eab308", nome: "Amarelo Ouro", simbolo: "★", fio_id: null, fio_marca: "", fio_cor_codigo: "" },
      { hex: "#222222", nome: "Preto", simbolo: "×", fio_id: null, fio_marca: "", fio_cor_codigo: "" }
    ],
    corAtivaIdx: 1,

    // Modo & Ferramentas
    modo: "edicao", // 'edicao' | 'execucao'
    ferramenta: "pincel", // pincel | borracha | balde | contagotas | linha | retangulo | elipse | selecao | pan
    formaPreenchida: false,
    simetriaH: false,
    simetriaV: false,
    mostrarGrade: true,
    mostrarSimbolos: false,
    divisoriaCada: 5, // 5 | 10 | 0

    // Execução (RF16-RF20)
    tipoTrabalho: "plano", // 'plano' | 'circular'
    perfilMao: "destro", // 'destro' | 'canhoto'
    altoContraste: false,
    syncContador: true,
    carreiraAtual: 1, // RN01: 1..altura (1 = base)
    blocosMarcados: new Set(),

    // Câmera Canvas
    zoom: 1,
    cellBasePx: 22,
    panX: 44,
    panY: 28,

    // Seleção & Clipboard (RF03)
    selecao: null, // { x1, y1, x2, y2 }
    clipboard: null, // { w, h, dados: Uint8Array }
    arrastandoSelecao: false,
    selDragOrigem: null,
    selBufferMovido: null,
    selFundoSemBloco: null,

    // Histórico Undo/Redo (RF04)
    undoStack: [],
    redoStack: []
  };

  // Interação de ponteiro e gestos multi-touch no Canvas
  let ponteiroAtivo = false;
  let botaoMeioOuEspaco = false;
  let espacoPressionado = false;
  let panInicio = { x: 0, y: 0, panX: 0, panY: 0 };
  let celulaInicio = null;
  let celulaAnterior = null;
  let celulaHover = null;
  let previaForma = []; // [{x, y}]
  let fiosInventarioCache = [];
  // Suporte avançado a Mesa Digitalizadora (Tomate 5080 LPI MTM-1106)
  let stylusActiveUntil = 0;
  let lastPenEventAt = 0;
  let lastPenPressure = 0.5;
  let hoverPenScreen = null;
  let ponteiroDentroCanvas = false;
  let mesaDetectada = false;
  let botaoDireitoAcao = "borracha"; // 'borracha' | 'pan' | 'contagotas'
  let pressaoPincelLargo = false;
  let acaoTemporariaBotao = null; // null | 'borracha'

  // Estado multi-touch (Pinch-to-Zoom, Pan 2 dedos, Undo 2 dedos, Redo 3 dedos, Long-Press Conta-gotas)
  const ponteirosToque = new Map(); // pointerId -> { x, y, startX, startY, ts }
  let gestoMultiAtivo = false;
  let gestoMultiMaxDedos = 0;
  let gestoMultiInicioMs = 0;
  let gestoMultiMoveu = false;
  let pinchRef = null; // { dist, midX, midY, zoom, panX, panY }
  let tracoRecenteUndo = null; // { ts, cel, undoLenAntes }
  let timerLongPress = null;
  let longPressDisparado = false;
  let execDragPendente = null; // { x, y, panX, panY, arrastou, cel }
  let ultimoToqueExecMs = 0;

  // Estado do Importador de Imagens (RF06-RF11, RN02)
  const impEstado = {
    imagem: null,
    modo: "quadriculada", // 'quadriculada' | 'foto'
    visao: "calibrar", // 'calibrar' | 'resultado'
    cropL: 0, cropR: 0, cropT: 0, cropB: 0,
    cols: 32, rows: 32,
    offX: 0, offY: 0,
    escX: 100, escY: 100,
    maxCores: 8,
    tolerancia: 24,
    celulasExtraidas: null,
    paletaExtraida: [],
    mergesManuais: new Map() // hexOrig -> hexAlvo
  };

  // ==========================================================================
  // UTILITÁRIOS DE COR, COORDENADAS (RN01) E RLE COMPACTO
  // ==========================================================================

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function escapeHtml(txt) {
    return typeof BancoDadosPT !== "undefined"
      ? BancoDadosPT.escapeHtml(txt)
      : String(txt ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function mostrarToast(msg) {
    const el = document.getElementById("toast-graficos");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("visivel");
    if (timerToast) clearTimeout(timerToast);
    timerToast = setTimeout(() => el.classList.remove("visivel"), 2600);
  }

  function carreiraParaY(carreira) {
    return clamp(estado.altura - carreira, 0, estado.altura - 1);
  }

  function yParaCarreira(y) {
    return clamp(estado.altura - y, 1, estado.altura);
  }


  // Codificação RLE compacta para persistência (suporta 200x200 em poucos KB)
  function codificarCelulasRle(arr) {
    if (!arr || arr.length === 0) return "";
    const partes = [];
    let atual = arr[0];
    let cont = 1;
    for (let i = 1; i < arr.length; i++) {
      if (arr[i] === atual) {
        cont++;
      } else {
        partes.push(cont > 1 ? `${atual}x${cont}` : `${atual}`);
        atual = arr[i];
        cont = 1;
      }
    }
    partes.push(cont > 1 ? `${atual}x${cont}` : `${atual}`);
    return partes.join(",");
  }

  function decodificarCelulasRle(str, totalEsperado) {
    const out = new Uint8Array(totalEsperado);
    if (!str || typeof str !== "string") return out;
    const tokens = str.split(",");
    let idx = 0;
    for (const tok of tokens) {
      if (idx >= totalEsperado) break;
      const p = tok.split("x");
      const val = parseInt(p[0], 10) || 0;
      const rep = p.length > 1 ? Math.max(1, parseInt(p[1], 10) || 1) : 1;
      const fim = Math.min(totalEsperado, idx + rep);
      out.fill(val, idx, fim);
      idx = fim;
    }
    return out;
  }

  function obterSentidoCarreira(carreiraNum) {
    // RF17: Plano (Ida e Volta) alterna D->E (ímpar) e E->D (par) para Destro; Canhoto inverte
    // Circular mantém sempre a mesma direção (D->E para Destro, E->D para Canhoto)
    const impar = carreiraNum % 2 === 1;
    let dirDE;
    if (estado.tipoTrabalho === "circular") {
      dirDE = estado.perfilMao !== "canhoto";
    } else {
      dirDE = estado.perfilMao === "canhoto" ? !impar : impar;
    }
    return dirDE
      ? { codigo: "DE", seta: "←", texto: "D → E", descricao: "Direita → Esquerda (D → E)" }
      : { codigo: "ED", seta: "→", texto: "E → D", descricao: "Esquerda → Direita (E → D)" };
  }

  function gerarBlocosCarreira(carreiraNum) {
    const y = carreiraParaY(carreiraNum);
    const sentido = obterSentidoCarreira(carreiraNum);
    const blocos = [];
    const passo = sentido.codigo === "DE" ? -1 : 1;
    const inicio = sentido.codigo === "DE" ? estado.largura - 1 : 0;
    const fim = sentido.codigo === "DE" ? -1 : estado.largura;

    let corAtual = -1;
    let cont = 0;
    for (let x = inicio; x !== fim; x += passo) {
      const idxCor = estado.celulas[y * estado.largura + x] || 0;
      if (idxCor === corAtual) {
        cont++;
      } else {
        if (cont > 0) blocos.push({ corIdx: corAtual, qtd: cont });
        corAtual = idxCor;
        cont = 1;
      }
    }
    if (cont > 0) blocos.push({ corIdx: corAtual, qtd: cont });
    return { sentido, blocos };
  }

  // ==========================================================================
  // HISTÓRICO UNDO / REDO (RF04) E REDIMENSIONAMENTO NÃO-DESTRUTIVO
  // ==========================================================================

  function empilharHistorico() {
    estado.undoStack.push({
      largura: estado.largura,
      altura: estado.altura,
      celulas: new Uint8Array(estado.celulas),
      paleta: estado.paleta.map((p) => ({ ...p }))
    });
    if (estado.undoStack.length > MAX_HISTORICO) estado.undoStack.shift();
    estado.redoStack = [];
    atualizarBotoesHistorico();
  }

  function desfazer() {
    if (!estado.undoStack.length) return;
    estado.redoStack.push({
      largura: estado.largura,
      altura: estado.altura,
      celulas: new Uint8Array(estado.celulas),
      paleta: estado.paleta.map((p) => ({ ...p }))
    });
    const snap = estado.undoStack.pop();
    estado.largura = snap.largura;
    estado.altura = snap.altura;
    estado.celulas = snap.celulas;
    estado.paleta = snap.paleta;
    estado.corAtivaIdx = clamp(estado.corAtivaIdx, 0, estado.paleta.length - 1);
    estado.carreiraAtual = clamp(estado.carreiraAtual, 1, estado.altura);
    estado.selecao = null;
    atualizarTudoAposEdicao();
  }

  function refazer() {
    if (!estado.redoStack.length) return;
    estado.undoStack.push({
      largura: estado.largura,
      altura: estado.altura,
      celulas: new Uint8Array(estado.celulas),
      paleta: estado.paleta.map((p) => ({ ...p }))
    });
    const snap = estado.redoStack.pop();
    estado.largura = snap.largura;
    estado.altura = snap.altura;
    estado.celulas = snap.celulas;
    estado.paleta = snap.paleta;
    estado.corAtivaIdx = clamp(estado.corAtivaIdx, 0, estado.paleta.length - 1);
    estado.carreiraAtual = clamp(estado.carreiraAtual, 1, estado.altura);
    estado.selecao = null;
    atualizarTudoAposEdicao();
  }

  function atualizarBotoesHistorico() {
    const u = document.getElementById("btn-graf-undo");
    const r = document.getElementById("btn-graf-redo");
    if (u) u.disabled = estado.undoStack.length === 0;
    if (r) r.disabled = estado.redoStack.length === 0;
  }

  function criarNovaGrade(novaLarg, novaAlt, novaProp = null, manterDesenho = false) {
    const w = clamp(parseInt(novaLarg, 10) || 24, MIN_DIM, MAX_DIM);
    const h = clamp(parseInt(novaAlt, 10) || 24, MIN_DIM, MAX_DIM);
    empilharHistorico();

    const novasCel = new Uint8Array(w * h);
    if (manterDesenho) {
      // Preserva a partir da base (Carreira 1 = fundo) e esquerda!
      const minW = Math.min(estado.largura, w);
      const minH = Math.min(estado.altura, h);
      for (let c = 1; c <= minH; c++) {
        const yAnt = estado.altura - c;
        const yNov = h - c;
        for (let x = 0; x < minW; x++) {
          novasCel[yNov * w + x] = estado.celulas[yAnt * estado.largura + x];
        }
      }
    }

    estado.largura = w;
    estado.altura = h;
    estado.celulas = novasCel;
    if (novaProp !== null && novaProp > 0.25 && novaProp < 4) {
      estado.proporcaoCelula = novaProp;
    }
    estado.carreiraAtual = clamp(estado.carreiraAtual, 1, h);
    estado.selecao = null;
    ajustarZoomNaTela();
    atualizarTudoAposEdicao();
  }

  // ==========================================================================
  // OPERAÇÕES DE DESENHO & GEOMETRIA EM GRADE (RF02, RF03)
  // ==========================================================================

  function pintarCelulaComSimetria(x, y, corIdx) {
    if (x < 0 || y < 0 || x >= estado.largura || y >= estado.altura) return;
    const pontos = [[x, y]];
    if (estado.simetriaH) pontos.push([estado.largura - 1 - x, y]);
    if (estado.simetriaV) pontos.push([x, estado.altura - 1 - y]);
    if (estado.simetriaH && estado.simetriaV) pontos.push([estado.largura - 1 - x, estado.altura - 1 - y]);

    for (const [px, py] of pontos) {
      estado.celulas[py * estado.largura + px] = corIdx;
    }
  }

  function pintarComPressao(x, y, corIdx, pressure = 0.5, pointerType = "mouse") {
    if (pressaoPincelLargo && pointerType === "pen" && pressure > 0.72) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          pintarCelulaComSimetria(x + dx, y + dy, corIdx);
        }
      }
      return;
    }
    pintarCelulaComSimetria(x, y, corIdx);
  }

  function marcarMesaDetectada() {
    stylusActiveUntil = Date.now() + 1000;
    if (mesaDetectada) return;
    mesaDetectada = true;
    const st = document.getElementById("graf-mesa-status");
    if (st) {
      st.textContent = "✓ Caneta 5080 LPI ativa";
      st.style.opacity = "1";
      st.style.color = "#4ade80";
    }
  }


  function floodFill(startX, startY, novaCor) {
    return EditorGraficosCanvas.floodFill(estado, startX, startY, novaCor);
  }
  function copiarSelecao() {
    const s = normalizarSelecao(estado.selecao);
    if (!s) {
      mostrarToast("Selecione uma região com a ferramenta ⬚ Seleção primeiro.");
      return;
    }
    const w = s.x2 - s.x1 + 1;
    const h = s.y2 - s.y1 + 1;
    const dados = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        dados[y * w + x] = estado.celulas[(s.y1 + y) * estado.largura + (s.x1 + x)];
      }
    }
    estado.clipboard = { w, h, dados };
    mostrarToast(`📋 Região ${w}×${h} copiada!`);
  }

  function colarSelecao() {
    if (!estado.clipboard) {
      mostrarToast("Nada copiado ainda.");
      return;
    }
    empilharHistorico();
    const s = normalizarSelecao(estado.selecao);
    const destX = s ? s.x1 : Math.max(0, Math.floor((estado.largura - estado.clipboard.w) / 2));
    const destY = s ? s.y1 : Math.max(0, Math.floor((estado.altura - estado.clipboard.h) / 2));
    const { w, h, dados } = estado.clipboard;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const tx = destX + x;
        const ty = destY + y;
        if (tx >= 0 && ty >= 0 && tx < estado.largura && ty < estado.altura) {
          estado.celulas[ty * estado.largura + tx] = dados[y * w + x];
        }
      }
    }
    estado.selecao = {
      x1: destX,
      y1: destY,
      x2: Math.min(estado.largura - 1, destX + w - 1),
      y2: Math.min(estado.altura - 1, destY + h - 1)
    };
    atualizarTudoAposEdicao();
    mostrarToast("📌 Região colada! Arraste a seleção para reposicionar.");
  }

  function espelharRegiao(eixo) {
    empilharHistorico();
    const s = normalizarSelecao(estado.selecao) || { x1: 0, y1: 0, x2: estado.largura - 1, y2: estado.altura - 1 };
    const w = s.x2 - s.x1 + 1;
    const h = s.y2 - s.y1 + 1;
    const copia = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        copia[y * w + x] = estado.celulas[(s.y1 + y) * estado.largura + (s.x1 + x)];
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = eixo === "h" ? w - 1 - x : x;
        const sy = eixo === "v" ? h - 1 - y : y;
        estado.celulas[(s.y1 + y) * estado.largura + (s.x1 + x)] = copia[sy * w + sx];
      }
    }
    atualizarTudoAposEdicao();
    mostrarToast(eixo === "h" ? "↔ Espelhado horizontalmente!" : "↕ Espelhado verticalmente!");
  }


  const renderizadorGrade = EditorGraficosCanvas.criarRenderizadorGrade({
    estado,
    impEstado,
    corContrasteTexto,
    carreiraParaY,
    yParaCarreira,
    obterSentidoCarreira,
    getRuntime: () => ({ previaForma, celulaHover, ponteiroAtivo, hoverPenScreen })
  });

  const {
    obterMetricasCelula,
    ajustarZoomNaTela,
    atualizarIndicadorZoom,
    solicitarRedesenho,
    renderizarCanvas,
    clientParaCelula,
    desenharPreviasImportador
  } = renderizadorGrade;

  const controladorPaleta = EditorGraficosPaleta.criarControladorPaletaExport({
    estado,
    mostrarToast,
    selecionarFerramenta: (...a) => selecionarFerramenta(...a),
    empilharHistorico,
    atualizarTudoAposEdicao: (...a) => atualizarTudoAposEdicao(...a),
    gerarBlocosCarreira,
    yParaCarreira
  });

  const {
    sugerirFioMaisProximo,
    carregarFiosInventario,
    contarPontosPorCor,
    renderizarPaletaUI,
    abrirModalEditarCor,
    salvarEdicaoCorModal,
    removerCorAtualModal,
    puxarProporcaoDaAmostra,
    enviarReceitaParaAnotacoes,
    gerarCanvasExportacao,
    exportarPng,
    exportarPdf
  } = controladorPaleta;
  // MODO EXECUÇÃO & SINCRONIZAÇÃO BIDIRECIONAL COM CONTADOR (RF16-RF20)
  // ==========================================================================

  function definirModo(novoModo) {
    estado.modo = novoModo === "execucao" ? "execucao" : "edicao";
    const emExec = estado.modo === "execucao";

    document.getElementById("btn-graf-modo-edicao")?.classList.toggle("ativo", !emExec);
    document.getElementById("btn-graf-modo-execucao")?.classList.toggle("ativo", emExec);
    document.getElementById("btn-graf-modo-edicao")?.setAttribute("aria-selected", !emExec ? "true" : "false");
    document.getElementById("btn-graf-modo-execucao")?.setAttribute("aria-selected", emExec ? "true" : "false");

    const barraFerr = document.getElementById("graf-barra-ferramentas");
    const resizeMini = document.getElementById("graf-resize-mini");
    const barraCfgExec = document.getElementById("graf-barra-config-exec");
    const barraExec = document.getElementById("graf-barra-execucao");
    const layout = document.getElementById("layout-editor-graficos");

    if (barraFerr) barraFerr.style.display = emExec ? "none" : "flex";
    if (resizeMini) resizeMini.style.display = emExec ? "none" : "inline-flex";
    if (barraCfgExec) barraCfgExec.style.display = emExec ? "flex" : "none";
    if (barraExec) barraExec.style.display = emExec ? "flex" : "none";
    if (layout) layout.classList.toggle("modo-execucao-ativo", emExec);

    if (emExec) {
      estado.selecao = null;
      atualizarBarraExecucao();
    }
    setTimeout(ajustarZoomNaTela, 30);
    agendarAutosave();
  }

  function definirCarreiraAtual(novaCarreira, { sincronizarComContador = true, limparBlocos = true } = {}) {
    const alvo = clamp(parseInt(novaCarreira, 10) || 1, 1, estado.altura);
    if (alvo !== estado.carreiraAtual && limparBlocos) {
      estado.blocosMarcados.clear();
    }
    estado.carreiraAtual = alvo;
    atualizarBarraExecucao();
    solicitarRedesenho();

    if (sincronizarComContador && estado.syncContador && !sincronizandoContador) {
      sincronizandoContador = true;
      try {
        if (typeof ContadorCarreiras !== "undefined" && typeof ContadorCarreiras.definirCarreiraPrincipal === "function") {
          ContadorCarreiras.definirCarreiraPrincipal(alvo, "editor-graficos");
        }
      } finally {
        sincronizandoContador = false;
      }
    }
    agendarAutosave();
  }

  function atualizarBarraExecucao() {
    const tit = document.getElementById("graf-exec-titulo");
    const dirEl = document.getElementById("graf-exec-direcao");
    const blocosEl = document.getElementById("graf-exec-blocos");
    const btnAnt = document.getElementById("btn-graf-exec-ant");
    const btnProx = document.getElementById("btn-graf-exec-prox");
    if (!tit || !blocosEl) return;

    const { sentido, blocos } = gerarBlocosCarreira(estado.carreiraAtual);
    tit.textContent = `Carreira ${estado.carreiraAtual} / ${estado.altura}`;
    if (dirEl) dirEl.textContent = `${sentido.seta} ${sentido.descricao}`;
    if (btnAnt) btnAnt.disabled = estado.carreiraAtual <= 1;
    if (btnProx) btnProx.disabled = estado.carreiraAtual >= estado.altura;

    blocosEl.innerHTML = "";
    blocos.forEach((b, idx) => {
      const cor = estado.paleta[b.corIdx] || estado.paleta[0];
      const feito = estado.blocosMarcados.has(idx);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `graf-bloco-chip${feito ? " feito" : ""}`;
      chip.innerHTML = `
        <span class="graf-bloco-dot" style="background:${escapeHtml(cor.hex)};color:${corContrasteTexto(cor.hex)}">${escapeHtml(cor.simbolo || "")}</span>
        <strong>${b.qtd}</strong>
        <span>${escapeHtml(cor.nome)}</span>
        ${feito ? '<span class="graf-bloco-check">✓</span>' : ""}
      `;
      chip.addEventListener("click", () => {
        if (estado.blocosMarcados.has(idx)) estado.blocosMarcados.delete(idx);
        else estado.blocosMarcados.add(idx);
        if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(10);
        atualizarBarraExecucao();
      });
      blocosEl.appendChild(chip);
    });
  }

  // ==========================================================================
  // IMPORTADOR DE IMAGENS (PIXEL ART QUADRICULADA + FOTO) (RF06-RF11, RN02)
  // ==========================================================================

  function detectarGradeAutomatica(img, cropL, cropR, cropT, cropB) {
    const tmp = document.createElement("canvas");
    const maxSide = 600;
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    tmp.width = Math.max(20, Math.round(img.width * scale));
    tmp.height = Math.max(20, Math.round(img.height * scale));
    const ctx = tmp.getContext("2d");
    ctx.drawImage(img, 0, 0, tmp.width, tmp.height);

    const x0 = Math.floor((cropL / 100) * tmp.width);
    const x1 = Math.ceil((1 - cropR / 100) * tmp.width);
    const y0 = Math.floor((cropT / 100) * tmp.height);
    const y1 = Math.ceil((1 - cropB / 100) * tmp.height);
    const cw = Math.max(10, x1 - x0);
    const ch = Math.max(10, y1 - y0);

    const data = ctx.getImageData(x0, y0, cw, ch).data;
    const lum = (x, y) => {
      const i = (y * cw + x) * 4;
      return 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    };

    // Perfil de energia de bordas verticais (para colunas) e horizontais (para linhas)
    const projX = new Float32Array(cw);
    const projY = new Float32Array(ch);
    for (let y = 1; y < ch - 1; y++) {
      for (let x = 1; x < cw - 1; x++) {
        projX[x] += Math.abs(lum(x + 1, y) - lum(x - 1, y));
        projY[y] += Math.abs(lum(x, y + 1) - lum(x, y - 1));
      }
    }

    const estimarContagem = (perfil, len) => {
      let melhorPeriodo = 0;
      let melhorScore = -1;
      const minP = Math.max(3, Math.floor(len / 120));
      const maxP = Math.min(Math.floor(len / 5), 60);
      for (let p = minP; p <= maxP; p++) {
        let corr = 0;
        let n = 0;
        for (let i = 0; i < len - p; i++) {
          corr += perfil[i] * perfil[i + p];
          n++;
        }
        const score = n > 0 ? corr / n : 0;
        if (score > melhorScore) {
          melhorScore = score;
          melhorPeriodo = p;
        }
      }
      if (melhorPeriodo <= 0) return 32;
      return clamp(Math.round(len / melhorPeriodo), MIN_DIM, MAX_DIM);
    };

    return {
      cols: estimarContagem(projX, cw),
      rows: estimarContagem(projY, ch)
    };
  }

  function extrairGradeDaImagem() {
    if (!impEstado.imagem) return;
    const img = impEstado.imagem;
    const cols = clamp(parseInt(impEstado.cols, 10) || 32, MIN_DIM, MAX_DIM);
    const rows = clamp(parseInt(impEstado.rows, 10) || 32, MIN_DIM, MAX_DIM);

    // Canvas fonte em resolução controlada
    const srcCanvas = document.createElement("canvas");
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const sw = Math.max(20, Math.round(img.width * scale));
    const sh = Math.max(20, Math.round(img.height * scale));
    srcCanvas.width = sw;
    srcCanvas.height = sh;
    const sctx = srcCanvas.getContext("2d");
    sctx.drawImage(img, 0, 0, sw, sh);
    const imgData = sctx.getImageData(0, 0, sw, sh).data;

    // Retângulo útil após Crop + Offset + Escala (RF07, RF08)
    const cropX = (impEstado.cropL / 100) * sw;
    const cropY = (impEstado.cropT / 100) * sh;
    const cropW = Math.max(10, sw * (1 - (impEstado.cropL + impEstado.cropR) / 100));
    const cropH = Math.max(10, sh * (1 - (impEstado.cropT + impEstado.cropB) / 100));

    const gridW = cropW * (impEstado.escX / 100);
    const gridH = cropH * (impEstado.escY / 100);
    const startX = cropX + impEstado.offX;
    const startY = cropY + impEstado.offY;
    const cellW = gridW / cols;
    const cellH = gridH / rows;

    // RN02: No modo Pixel Art Quadriculada, amostrar APENAS os 45% centrais de cada célula!
    // (margem 27.5% de cada lado -> intervalo [27.5% .. 72.5%] = 45% central)
    const margem = impEstado.modo === "quadriculada" ? 0.275 : 0.1;
    const amostrasRgb = new Array(cols * rows);

    for (let r = 0; r < rows; r++) {
      const cy0 = startY + (r + margem) * cellH;
      const cy1 = startY + (r + 1 - margem) * cellH;
      const py0 = clamp(Math.floor(cy0), 0, sh - 1);
      const py1 = clamp(Math.max(py0 + 1, Math.ceil(cy1)), 1, sh);

      for (let c = 0; c < cols; c++) {
        const cx0 = startX + (c + margem) * cellW;
        const cx1 = startX + (c + 1 - margem) * cellW;
        const px0 = clamp(Math.floor(cx0), 0, sw - 1);
        const px1 = clamp(Math.max(px0 + 1, Math.ceil(cx1)), 1, sw);

        let sr = 0, sg = 0, sb = 0, cnt = 0;
        const stepX = Math.max(1, Math.floor((px1 - px0) / 8));
        const stepY = Math.max(1, Math.floor((py1 - py0) / 8));
        for (let py = py0; py < py1; py += stepY) {
          const rowOff = py * sw * 4;
          for (let px = px0; px < px1; px += stepX) {
            const p = rowOff + px * 4;
            sr += imgData[p];
            sg += imgData[p + 1];
            sb += imgData[p + 2];
            cnt++;
          }
        }
        amostrasRgb[r * cols + c] = cnt > 0 ? [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)] : [255, 255, 255];
      }
    }

    // RF10: Agrupamento / Limpeza de cores parecidas + Limite máximo de cores
    const tol = Number(impEstado.tolerancia) || 0;
    const maxCores = clamp(parseInt(impEstado.maxCores, 10) || 8, 2, 24);
    const grupos = []; // { rSum, gSum, bSum, count, rgb }

    for (let i = 0; i < amostrasRgb.length; i++) {
      const rgb = amostrasRgb[i];
      let melhorIdx = -1;
      let menorDist = Infinity;
      for (let g = 0; g < grupos.length; g++) {
        const d = distanciaPerceptualRgb(rgb, grupos[g].rgb);
        if (d < menorDist) {
          menorDist = d;
          melhorIdx = g;
        }
      }
      if (melhorIdx !== -1 && menorDist <= tol * 2.2) {
        const gr = grupos[melhorIdx];
        gr.rSum += rgb[0];
        gr.gSum += rgb[1];
        gr.bSum += rgb[2];
        gr.count++;
        gr.rgb = [gr.rSum / gr.count, gr.gSum / gr.count, gr.bSum / gr.count];
      } else {
        grupos.push({ rSum: rgb[0], gSum: rgb[1], bSum: rgb[2], count: 1, rgb: [...rgb] });
      }
    }

    // Reduz até maxCores mesclando o par mais próximo (ponderado pela frequência)
    while (grupos.length > maxCores) {
      let bestA = 0, bestB = 1, bestScore = Infinity;
      for (let a = 0; a < grupos.length; a++) {
        for (let b = a + 1; b < grupos.length; b++) {
          const dist = distanciaPerceptualRgb(grupos[a].rgb, grupos[b].rgb);
          const peso = Math.min(grupos[a].count, grupos[b].count);
          const score = dist * (1 + Math.log1p(peso) * 0.15);
          if (score < bestScore) {
            bestScore = score;
            bestA = a;
            bestB = b;
          }
        }
      }
      const ga = grupos[bestA];
      const gb = grupos[bestB];
      ga.rSum += gb.rSum;
      ga.gSum += gb.gSum;
      ga.bSum += gb.bSum;
      ga.count += gb.count;
      ga.rgb = [ga.rSum / ga.count, ga.gSum / ga.count, ga.bSum / ga.count];
      grupos.splice(bestB, 1);
    }

    // Ordena por maior frequência (índice 0 = cor predominante de fundo)
    grupos.sort((a, b) => b.count - a.count);

    // Aplica merges manuais feitos pelo usuário na lista de cores (RF10)
    const paletaBase = grupos.map((g, i) => {
      const hex = rgbParaHex(g.rgb[0], g.rgb[1], g.rgb[2]);
      const sug = sugerirFioMaisProximo(hex);
      return {
        hex,
        rgb: g.rgb,
        nome: sug ? `${sug.fio.nome} (${sug.fio.cor_nome || ""})` : i === 0 ? "Fundo" : `Cor ${i}`,
        simbolo: SIMBOLOS_PADRAO[i % SIMBOLOS_PADRAO.length] || "",
        fio_id: sug ? sug.fio.id : null,
        fio_marca: sug ? sug.fio.marca || "" : "",
        fio_cor_codigo: sug ? sug.fio.cor_codigo || "" : "",
        sugestaoFio: sug ? sug.fio : null
      };
    });

    // Filtra cores que o usuário mesclou manualmente
    const paletaAtiva = paletaBase.filter((c) => !impEstado.mergesManuais.has(c.hex));
    const paletaFinal = paletaAtiva.length > 0 ? paletaAtiva : paletaBase.slice(0, 1);

    const celulasOut = new Uint8Array(cols * rows);
    for (let i = 0; i < amostrasRgb.length; i++) {
      const rgb = amostrasRgb[i];
      let best = 0;
      let bestD = Infinity;
      for (let p = 0; p < paletaFinal.length; p++) {
        const d = distanciaPerceptualRgb(rgb, paletaFinal[p].rgb);
        if (d < bestD) { bestD = d; best = p; }
      }
      celulasOut[i] = best;
    }

    impEstado.celulasExtraidas = celulasOut;
    impEstado.paletaExtraida = paletaFinal;

    desenharPreviasImportador(srcCanvas, cropX, cropY, cropW, cropH, startX, startY, gridW, gridH, cols, rows);
    renderizarListaCoresImportador(celulasOut, paletaFinal);
  }


  function renderizarListaCoresImportador(celulas, paleta) {
    const lista = document.getElementById("graf-imp-cores-lista");
    if (!lista) return;
    const cont = new Int32Array(paleta.length);
    for (let i = 0; i < celulas.length; i++) cont[celulas[i]]++;

    lista.innerHTML = "";
    paleta.forEach((cor, idx) => {
      const row = document.createElement("div");
      row.className = "graf-imp-cor-row";
      const sugTxt = cor.sugestaoFio ? `🧶 Sugestão: ${cor.sugestaoFio.nome}` : cor.hex.toUpperCase();
      row.innerHTML = `
        <span class="graf-imp-swatch" style="background:${escapeHtml(cor.hex)}"></span>
        <div class="graf-imp-cor-txt">
          <strong>${escapeHtml(cor.nome)} (${cont[idx]} pts)</strong>
          <small>${escapeHtml(sugTxt)}</small>
        </div>
        ${paleta.length > 2 ? '<button type="button" class="btn-graf-mini btn-imp-mesclar-cor" title="Mesclar esta cor com a tonalidade mais próxima">Mesclar</button>' : ""}
      `;
      row.querySelector(".btn-imp-mesclar-cor")?.addEventListener("click", () => {
        impEstado.mergesManuais.set(cor.hex, true);
        extrairGradeDaImagem();
      });
      lista.appendChild(row);
    });
  }

  function confirmarImportacaoParaEditor() {
    if (!impEstado.celulasExtraidas || !impEstado.paletaExtraida.length) return;
    empilharHistorico();
    estado.largura = clamp(parseInt(impEstado.cols, 10) || 32, MIN_DIM, MAX_DIM);
    estado.altura = clamp(parseInt(impEstado.rows, 10) || 32, MIN_DIM, MAX_DIM);
    estado.celulas = new Uint8Array(impEstado.celulasExtraidas);
    estado.paleta = impEstado.paletaExtraida.map((c, i) => ({
      hex: c.hex,
      nome: c.nome,
      simbolo: c.simbolo || SIMBOLOS_PADRAO[i % SIMBOLOS_PADRAO.length] || "",
      fio_id: c.fio_id || null,
      fio_marca: c.fio_marca || "",
      fio_cor_codigo: c.fio_cor_codigo || ""
    }));
    estado.corAtivaIdx = Math.min(1, estado.paleta.length - 1);
    estado.carreiraAtual = 1;
    estado.selecao = null;

    document.getElementById("modal-graf-importar-img").style.display = "none";
    definirModo("edicao");
    ajustarZoomNaTela();
    atualizarTudoAposEdicao();
    mostrarToast(`✓ Imagem convertida (${estado.largura}×${estado.altura}, ${estado.paleta.length} cores) e pronta para editar!`);
  }

  // ==========================================================================
  // PERSISTÊNCIA, AUTOSAVE (RNF04) E SALVAMENTO EM PROJETO (RF21)
  // ==========================================================================

  function serializarEstadoGrafico() {
    return {
      versao: 1,
      nome: estado.nome,
      largura: estado.largura,
      altura: estado.altura,
      proporcaoCelula: estado.proporcaoCelula,
      celulasRle: codificarCelulasRle(estado.celulas),
      paleta: estado.paleta.map((c) => ({ ...c })),
      tipoTrabalho: estado.tipoTrabalho,
      perfilMao: estado.perfilMao,
      divisoriaCada: estado.divisoriaCada,
      mostrarSimbolos: estado.mostrarSimbolos,
      carreiraAtual: estado.carreiraAtual,
      atualizado_em: new Date().toISOString()
    };
  }

  function restaurarEstadoGrafico(obj) {
    if (!obj || typeof obj !== "object" || !obj.largura || !obj.altura) return false;
    const w = clamp(parseInt(obj.largura, 10) || 24, MIN_DIM, MAX_DIM);
    const h = clamp(parseInt(obj.altura, 10) || 24, MIN_DIM, MAX_DIM);
    estado.nome = String(obj.nome || "Meu Gráfico");
    estado.largura = w;
    estado.altura = h;
    estado.proporcaoCelula = Number(obj.proporcaoCelula) > 0.25 ? Number(obj.proporcaoCelula) : 1;
    estado.celulas = decodificarCelulasRle(obj.celulasRle || "", w * h);
    if (Array.isArray(obj.paleta) && obj.paleta.length > 0) {
      estado.paleta = obj.paleta.map((c, i) => ({
        hex: c.hex || "#ffffff",
        nome: c.nome || `Cor ${i}`,
        simbolo: c.simbolo || "",
        fio_id: c.fio_id ?? null,
        fio_marca: c.fio_marca || "",
        fio_cor_codigo: c.fio_cor_codigo || ""
      }));
    }
    estado.corAtivaIdx = clamp(estado.corAtivaIdx, 0, estado.paleta.length - 1);
    estado.tipoTrabalho = obj.tipoTrabalho === "circular" ? "circular" : "plano";
    estado.perfilMao = obj.perfilMao === "canhoto" ? "canhoto" : "destro";
    estado.divisoriaCada = [0, 5, 10].includes(Number(obj.divisoriaCada)) ? Number(obj.divisoriaCada) : 5;
    estado.mostrarSimbolos = Boolean(obj.mostrarSimbolos);
    estado.carreiraAtual = clamp(parseInt(obj.carreiraAtual, 10) || 1, 1, h);

    const selTrab = document.getElementById("select-graf-tipo-trab");
    const selMao = document.getElementById("select-graf-mao");
    const selDiv = document.getElementById("select-graf-divisoria");
    const btnSim = document.getElementById("btn-graf-toggle-simbolos");
    if (selTrab) selTrab.value = estado.tipoTrabalho;
    if (selMao) selMao.value = estado.perfilMao;
    if (selDiv) selDiv.value = String(estado.divisoriaCada);
    if (btnSim) {
      btnSim.classList.toggle("ativo", estado.mostrarSimbolos);
      btnSim.setAttribute("aria-pressed", estado.mostrarSimbolos ? "true" : "false");
    }

    renderizarPaletaUI();
    atualizarBarraExecucao();
    ajustarZoomNaTela();
    return true;
  }

  function agendarAutosave() {
    const statusEl = document.getElementById("graf-autosave-status");
    if (statusEl) statusEl.textContent = "Salvando...";
    if (timerAutosave) clearTimeout(timerAutosave);
    timerAutosave = setTimeout(() => {
      const snap = serializarEstadoGrafico();
      if (typeof ProjetoContexto !== "undefined" && ProjetoContexto.obterProjetoAtivo()) {
        if (!ProjetoContexto.estaHidratando()) {
          ProjetoContexto.atualizarSecaoAtiva("grafico", snap, { origem: "editor-graficos" });
        }
        if (statusEl) statusEl.textContent = "✓ Salvo";
        return;
      }
      try {
        localStorage.setItem(STORAGE_AUTOSAVE, JSON.stringify(snap));
      } catch {
        // ignora quota
      }
      if (statusEl) statusEl.textContent = "✓ Salvo";
    }, 320);
  }

  function resetarParaGradeLimpa(nomeGrafico = "Meu Gráfico") {
    estado.nome = nomeGrafico;
    estado.largura = 24;
    estado.altura = 24;
    estado.proporcaoCelula = 1;
    estado.celulas = new Uint16Array(24 * 24);
    estado.carreiraAtual = 1;
    estado.corAtivaIdx = 0;
    undoStack = [];
    redoStack = [];
    renderizarPaletaUI();
    atualizarBotoesHistorico();
    atualizarBarraExecucao();
    ajustarZoomNaTela();
  }

  function carregarDoProjeto(projeto) {
    if (!projeto) return;
    if (projeto.grafico && projeto.grafico.largura && projeto.grafico.altura) {
      restaurarEstadoGrafico(projeto.grafico);
    } else {
      resetarParaGradeLimpa(projeto.nome ? `Gráfico: ${projeto.nome}` : "Meu Gráfico");
    }
    if (Array.isArray(projeto.contadores) && projeto.contadores.length > 0 && estado.syncContador) {
      const c = parseInt(projeto.contadores[0].carreiras, 10) || 1;
      if (c >= 1 && c <= estado.altura) {
        estado.carreiraAtual = c;
        atualizarBarraExecucao();
        solicitarRedesenho();
      }
    }
  }

  function flushParaProjeto() {
    if (timerAutosave) {
      clearTimeout(timerAutosave);
      timerAutosave = null;
    }
    if (typeof ProjetoContexto === "undefined" || !ProjetoContexto.obterProjetoAtivo()) return;
    ProjetoContexto.atualizarSecaoAtiva("grafico", serializarEstadoGrafico(), {
      origem: "editor-graficos",
      imediato: true
    });
  }

  function limparDoProjeto() {
    if (timerAutosave) {
      clearTimeout(timerAutosave);
      timerAutosave = null;
    }
    try {
      localStorage.removeItem(STORAGE_AUTOSAVE);
    } catch {
      // ignora
    }
    resetarParaGradeLimpa("Meu Gráfico");
    const statusEl = document.getElementById("graf-autosave-status");
    if (statusEl) statusEl.textContent = "";
  }

  async function abrirModalSalvarProjeto() {
    const modal = document.getElementById("modal-graf-salvar-proj");
    const sel = document.getElementById("select-graf-projeto-alvo");
    if (!modal || !sel) return;

    sel.innerHTML = "";
    let lista = [];
    if (typeof BancoDadosPT !== "undefined") {
      try {
        lista = (await BancoDadosPT.obterTodos("projetos")) || [];
      } catch {
        lista = [];
      }
    }
    if (!lista.length) {
      sel.innerHTML = `<option value="">Nenhum projeto cadastrado ainda (crie no Gerenciador de Projetos)</option>`;
    } else {
      const ativoId = typeof ProjetoContexto !== "undefined" ? ProjetoContexto.obterProjetoAtivoId() : null;
      lista.forEach((p) => {
        const opt = document.createElement("option");
        opt.value = String(p.id);
        const temGraf = p.grafico && p.grafico.largura ? " [possui gráfico]" : "";
        opt.textContent = `${p.nome}${temGraf}`;
        if (ativoId && Number(p.id) === Number(ativoId)) opt.selected = true;
        sel.appendChild(opt);
      });
    }
    modal.style.display = "flex";
  }

  async function salvarGraficoNoProjetoSelecionado() {
    const idStr = document.getElementById("select-graf-projeto-alvo")?.value;
    if (!idStr || typeof BancoDadosPT === "undefined") {
      mostrarToast("Selecione um projeto válido.");
      return;
    }
    const lista = await BancoDadosPT.obterTodos("projetos");
    const proj = (lista || []).find((p) => String(p.id) === idStr);
    if (!proj) return;
    proj.grafico = serializarEstadoGrafico();

    // Opcional: sincroniza fios vinculados na paleta do gráfico para a Ficha Técnica do projeto
    const syncFios = document.getElementById("chk-graf-sync-fios-proj")?.checked !== false;
    let fiosAdicionados = 0;
    if (syncFios) {
      await carregarFiosInventario();
      proj.materiais = proj.materiais || { fios: [], agulha_id: null, agulha_mm: "", agulha_nome: "" };
      proj.materiais.fios = Array.isArray(proj.materiais.fios) ? proj.materiais.fios : [];
      const contagens = contarPontosPorCor();
      estado.paleta.forEach((cor, idx) => {
        if (!cor.fio_id || !(contagens[idx] > 0)) return;
        const jaTem = proj.materiais.fios.some((f) => Number(f.fio_id) === Number(cor.fio_id));
        if (jaTem) return;
        const fEst = fiosInventarioCache.find((f) => Number(f.id) === Number(cor.fio_id));
        proj.materiais.fios.push({
          id: `fio-${Date.now()}-${idx}`,
          fio_id: cor.fio_id,
          nome: fEst?.nome || cor.nome,
          marca: fEst?.marca || cor.fio_marca || "",
          cor: fEst?.cor_nome || cor.nome,
          lote: fEst?.lote || "",
          quantidade: 1,
          preco_pago: Number(fEst?.preco_pago) || 0,
          peso_novelo_g: Number(fEst?.peso_novelo_g) || 0
        });
        fiosAdicionados++;
      });
    }

    proj.atualizado_em = new Date().toISOString();
    const salvo = await BancoDadosPT.salvar("projetos", proj);
    if (typeof ProjetoContexto !== "undefined" && Number(ProjetoContexto.obterProjetoAtivoId()) === Number(proj.id)) {
      await ProjetoContexto.retirarProjeto(salvo || proj, { origem: "editor-graficos-salvar" });
    }
    if (typeof GerenciadorProjetos !== "undefined" && typeof GerenciadorProjetos.recarregar === "function") {
      await GerenciadorProjetos.recarregar();
    }
    document.getElementById("modal-graf-salvar-proj").style.display = "none";
    const extraTxt = fiosAdicionados > 0 ? ` (+${fiosAdicionados} fio(s) na ficha técnica)` : "";
    mostrarToast(`💾 Gráfico salvo em "${proj.nome}"${extraTxt}!`);
  }

  async function carregarGraficoDoProjetoSelecionado() {
    const idStr = document.getElementById("select-graf-projeto-alvo")?.value;
    if (!idStr || typeof BancoDadosPT === "undefined") return;
    const lista = await BancoDadosPT.obterTodos("projetos");
    const proj = (lista || []).find((p) => String(p.id) === idStr);
    if (!proj || !proj.grafico || !proj.grafico.largura) {
      mostrarToast("Este projeto ainda não possui gráfico salvo.");
      return;
    }
    empilharHistorico();
    restaurarEstadoGrafico(proj.grafico);
    document.getElementById("modal-graf-salvar-proj").style.display = "none";
    mostrarToast(`📂 Gráfico carregado de "${proj.nome}"!`);
  }


  // EVENTOS DO CANVAS E DA INTERFACE
  // ==========================================================================

  function obterCursorPadraoFerramenta() {
    if (espacoPressionado || estado.ferramenta === "pan") return "grab";
    if (estado.modo === "execucao") return "grab";
    return "crosshair";
  }

  function resolverTipoPonteiro(e) {
    if (typeof window !== "undefined" && window.InputCursorPT?.resolverTipoPonteiro) {
      return window.InputCursorPT.resolverTipoPonteiro(e);
    }
    return e?.pointerType || "mouse";
  }

  function sincronizarCursorCanvas(forcarCursor = null) {
    const canvas = document.getElementById("canvas-editor-graficos");
    if (!canvas) return;
    canvas.style.cursor = forcarCursor || obterCursorPadraoFerramenta();

    // Sincroniza cursor de software contextual (GPU translate3d) para Tela Cheia / Linux
    if (typeof window !== "undefined" && window.InputCursorPT?.definirContextoCanvas) {
      let ctxCursor;
      if (forcarCursor === "grabbing" || botaoMeioOuEspaco) {
        ctxCursor = { mode: "grabbing" };
      } else if (espacoPressionado || estado.ferramenta === "pan" || estado.modo === "execucao") {
        ctxCursor = { mode: "pan" };
      } else if (estado.ferramenta === "contagotas") {
        const corAtual = estado.paleta?.[estado.corSelecionada]?.cor || "#facc15";
        ctxCursor = { mode: "eyedropper", color: corAtual };
      } else if (estado.ferramenta === "borracha" || acaoTemporariaBotao === "borracha") {
        ctxCursor = {
          mode: "eraser",
          sizePx: Math.max(14, Math.min(48, Math.round(24 * (estado.zoom || 1)))),
          active: ponteiroAtivo
        };
      } else {
        ctxCursor = { mode: "crosshair" };
      }
      window.InputCursorPT.definirContextoCanvas("canvas-editor-graficos", ctxCursor);
    }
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
    const canvas = document.getElementById("canvas-editor-graficos");
    if (e && e.pointerId !== undefined) {
      try { canvas?.releasePointerCapture?.(e.pointerId); } catch {}
    }
    finalizarInteracaoCanvas();
    acaoTemporariaBotao = null;
    botaoMeioOuEspaco = false;
    ponteiroAtivo = false;
    if (!ponteiroDentroCanvas) {
      hoverPenScreen = null;
      celulaHover = null;
    }
    sincronizarCursorCanvas();
    solicitarRedesenho();
  }

  function selecionarFerramenta(tool) {
    estado.ferramenta = tool;
    document.querySelectorAll(".btn-graf-tool").forEach((b) => {
      b.classList.toggle("ativo", b.dataset.grafTool === tool);
    });
    sincronizarCursorCanvas();
  }

  function atualizarTudoAposEdicao() {
    renderizarPaletaUI();
    atualizarBotoesHistorico();
    if (estado.modo === "execucao") atualizarBarraExecucao();
    solicitarRedesenho();
    agendarAutosave();
  }

  function cancelarLongPressCanvas() {
    if (timerLongPress) {
      clearTimeout(timerLongPress);
      timerLongPress = null;
    }
  }

  function reverterTracoAcidentalSeRecente() {
    if (!tracoRecenteUndo) return;
    const snap = tracoRecenteUndo;
    tracoRecenteUndo = null;
    if (Date.now() - snap.ts <= 520 && estado.undoStack.length > snap.undoLenAntes) {
      const anterior = estado.undoStack.pop();
      if (anterior) {
        estado.largura = anterior.largura;
        estado.altura = anterior.altura;
        estado.celulas = new Uint8Array(anterior.celulas);
        estado.paleta = anterior.paleta.map((c) => ({ ...c }));
        atualizarBotoesHistorico();
        renderizarPaletaUI();
        solicitarRedesenho();
      }
    }
  }

  function iniciarInteracaoCanvas(clientX, clientY, button = 0, pointerType = "mouse", pressure = 0.5, buttons = 0) {
    const cel = clientParaCelula(clientX, clientY);
    ponteiroAtivo = true;
    longPressDisparado = false;
    execDragPendente = null;
    tracoRecenteUndo = null;
    acaoTemporariaBotao = null;
    cancelarLongPressCanvas();

    const ehPontaBorracha = button === 5 || (buttons & 32) !== 0;
    const ehBotaoDireito = button === 2 || (pointerType === "pen" && buttons === 2);

    // Pan com ferramenta Mão, botão do meio (buttons === 4), Espaço ou botão direito configurado como Pan
    if (estado.ferramenta === "pan" || button === 1 || buttons === 4 || espacoPressionado || (ehBotaoDireito && botaoDireitoAcao === "pan")) {
      botaoMeioOuEspaco = true;
      panInicio = { x: clientX, y: clientY, panX: estado.panX, panY: estado.panY };
      sincronizarCursorCanvas("grabbing");
      return;
    }

    // Modo Execução: arrastar faz pan suave em qualquer lugar; toque rápido seleciona a carreira; toque duplo enquadra
    if (estado.modo === "execucao") {
      execDragPendente = {
        x: clientX,
        y: clientY,
        panX: estado.panX,
        panY: estado.panY,
        arrastou: false,
        cel
      };
      return;
    }

    if (!cel) {
      botaoMeioOuEspaco = true;
      panInicio = { x: clientX, y: clientY, panX: estado.panX, panY: estado.panY };
      return;
    }

    celulaInicio = cel;
    celulaAnterior = cel;

    // Pressionar e segurar (460ms) no toque -> Conta-gotas instantâneo sem trocar de ferramenta
    if (pointerType === "touch" && estado.ferramenta !== "contagotas" && estado.ferramenta !== "selecao") {
      const corOriginalCel = estado.celulas[cel.y * estado.largura + cel.x] || 0;
      const sx = clientX;
      const sy = clientY;
      timerLongPress = setTimeout(() => {
        timerLongPress = null;
        if (!ponteiroAtivo || gestoMultiAtivo) return;
        const pAtual = Array.from(ponteirosToque.values())[0];
        if (pAtual && Math.hypot(pAtual.x - sx, pAtual.y - sy) > 10) return;

        longPressDisparado = true;
        reverterTracoAcidentalSeRecente();
        estado.corAtivaIdx = corOriginalCel;
        renderizarPaletaUI();
        if (estado.ferramenta === "borracha") selecionarFerramenta("pincel");
        if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(22);
        mostrarToast(`💧 Cor capturada: ${estado.paleta[estado.corAtivaIdx]?.nome || ""}`);
        ponteiroAtivo = false;
        previaForma = [];
        celulaInicio = null;
        celulaAnterior = null;
      }, 460);
    }

    if (estado.ferramenta === "contagotas" || (ehBotaoDireito && botaoDireitoAcao === "contagotas")) {
      estado.corAtivaIdx = estado.celulas[cel.y * estado.largura + cel.x] || 0;
      renderizarPaletaUI();
      if (estado.ferramenta === "contagotas") selecionarFerramenta("pincel");
      mostrarToast(`💧 Cor capturada: ${estado.paleta[estado.corAtivaIdx]?.nome || ""}`);
      ponteiroAtivo = false;
      return;
    }

    if (ehPontaBorracha || (ehBotaoDireito && botaoDireitoAcao === "borracha")) {
      const undoAntes = estado.undoStack.length;
      empilharHistorico();
      tracoRecenteUndo = { ts: Date.now(), cel, undoLenAntes: undoAntes };
      acaoTemporariaBotao = "borracha";
      pintarComPressao(cel.x, cel.y, 0, pressure, pointerType);
      solicitarRedesenho();
      return;
    }

    if (estado.ferramenta === "balde") {
      const undoAntes = estado.undoStack.length;
      empilharHistorico();
      tracoRecenteUndo = { ts: Date.now(), cel, undoLenAntes: undoAntes };
      floodFill(cel.x, cel.y, estado.corAtivaIdx);
      if (estado.simetriaH) floodFill(estado.largura - 1 - cel.x, cel.y, estado.corAtivaIdx);
      if (estado.simetriaV) floodFill(cel.x, estado.altura - 1 - cel.y, estado.corAtivaIdx);
      if (estado.simetriaH && estado.simetriaV) floodFill(estado.largura - 1 - cel.x, estado.altura - 1 - cel.y, estado.corAtivaIdx);
      atualizarTudoAposEdicao();
      ponteiroAtivo = false;
      return;
    }

    if (estado.ferramenta === "pincel" || estado.ferramenta === "borracha") {
      const undoAntes = estado.undoStack.length;
      empilharHistorico();
      tracoRecenteUndo = { ts: Date.now(), cel, undoLenAntes: undoAntes };
      const cor = estado.ferramenta === "borracha" ? 0 : estado.corAtivaIdx;
      pintarComPressao(cel.x, cel.y, cor, pressure, pointerType);
      solicitarRedesenho();
      return;
    }

    if (estado.ferramenta === "selecao") {
      const s = normalizarSelecao(estado.selecao);
      // Se clicou DENTRO da seleção atual, inicia MOVER (RF03)
      if (s && cel.x >= s.x1 && cel.x <= s.x2 && cel.y >= s.y1 && cel.y <= s.y2) {
        empilharHistorico();
        estado.arrastandoSelecao = true;
        estado.selDragOrigem = { x: cel.x, y: cel.y, s };
        const w = s.x2 - s.x1 + 1;
        const h = s.y2 - s.y1 + 1;
        const bloco = new Uint8Array(w * h);
        const fundo = new Uint8Array(estado.celulas);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            bloco[y * w + x] = estado.celulas[(s.y1 + y) * estado.largura + (s.x1 + x)];
            fundo[(s.y1 + y) * estado.largura + (s.x1 + x)] = 0;
          }
        }
        estado.selBufferMovido = { w, h, bloco };
        estado.selFundoSemBloco = fundo;
      } else {
        estado.arrastandoSelecao = false;
        estado.selecao = { x1: cel.x, y1: cel.y, x2: cel.x, y2: cel.y };
        solicitarRedesenho();
      }
      return;
    }

    // Formas (linha, retângulo, elipse)
    previaForma = [{ x: cel.x, y: cel.y }];
    solicitarRedesenho();
  }

  function moverInteracaoCanvas(clientX, clientY, pressure = 0.5, pointerType = "mouse") {
    const cel = clientParaCelula(clientX, clientY);
    if (cel && (!celulaHover || cel.x !== celulaHover.x || cel.y !== celulaHover.y)) {
      celulaHover = cel;
      const hud = document.getElementById("graf-coord-hud");
      if (hud) {
        const cor = estado.paleta[estado.celulas[cel.y * estado.largura + cel.x] || 0];
        hud.textContent = `Carr ${yParaCarreira(cel.y)} · Pt ${cel.x + 1}${cor ? ` · ${cor.nome}` : ""}`;
      }
      if (!ponteiroAtivo && estado.modo === "edicao") {
        solicitarRedesenho();
      }
    }

    if (!ponteiroAtivo) return;

    if (execDragPendente) {
      const dx = clientX - execDragPendente.x;
      const dy = clientY - execDragPendente.y;
      if (!execDragPendente.arrastou && Math.hypot(dx, dy) > 8) {
        execDragPendente.arrastou = true;
      }
      if (execDragPendente.arrastou) {
        estado.panX = execDragPendente.panX + dx;
        estado.panY = execDragPendente.panY + dy;
        solicitarRedesenho();
      }
      return;
    }

    if (botaoMeioOuEspaco) {
      estado.panX = panInicio.panX + (clientX - panInicio.x);
      estado.panY = panInicio.panY + (clientY - panInicio.y);
      solicitarRedesenho();
      return;
    }

    if (estado.modo !== "edicao" || !cel) return;

    if (celulaInicio && (cel.x !== celulaInicio.x || cel.y !== celulaInicio.y)) {
      cancelarLongPressCanvas();
    }

    if (acaoTemporariaBotao === "borracha" || estado.ferramenta === "pincel" || estado.ferramenta === "borracha") {
      const cor = (acaoTemporariaBotao === "borracha" || estado.ferramenta === "borracha") ? 0 : estado.corAtivaIdx;
      const prev = celulaAnterior || cel;
      const linha = pontosLinhaBresenham(prev.x, prev.y, cel.x, cel.y);
      for (const p of linha) pintarComPressao(p.x, p.y, cor, pressure, pointerType);
      celulaAnterior = cel;
      solicitarRedesenho();
      return;
    }

    if (estado.ferramenta === "selecao") {
      if (estado.arrastandoSelecao && estado.selDragOrigem && estado.selBufferMovido) {
        const dx = cel.x - estado.selDragOrigem.x;
        const dy = cel.y - estado.selDragOrigem.y;
        const s0 = estado.selDragOrigem.s;
        estado.celulas.set(estado.selFundoSemBloco);
        const { w, h, bloco } = estado.selBufferMovido;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const tx = s0.x1 + dx + x;
            const ty = s0.y1 + dy + y;
            if (tx >= 0 && ty >= 0 && tx < estado.largura && ty < estado.altura) {
              estado.celulas[ty * estado.largura + tx] = bloco[y * w + x];
            }
          }
        }
        estado.selecao = { x1: s0.x1 + dx, y1: s0.y1 + dy, x2: s0.x2 + dx, y2: s0.y2 + dy };
        solicitarRedesenho();
      } else if (celulaInicio) {
        estado.selecao = { x1: celulaInicio.x, y1: celulaInicio.y, x2: cel.x, y2: cel.y };
        solicitarRedesenho();
      }
      return;
    }

    if (celulaInicio) {
      if (estado.ferramenta === "linha") {
        previaForma = pontosLinhaBresenham(celulaInicio.x, celulaInicio.y, cel.x, cel.y);
      } else if (estado.ferramenta === "retangulo") {
        previaForma = pontosRetangulo(celulaInicio.x, celulaInicio.y, cel.x, cel.y, estado.formaPreenchida);
      } else if (estado.ferramenta === "elipse") {
        previaForma = pontosElipse(celulaInicio.x, celulaInicio.y, cel.x, cel.y, estado.formaPreenchida);
      }
      solicitarRedesenho();
    }
  }

  function finalizarInteracaoCanvas() {
    cancelarLongPressCanvas();
    if (!ponteiroAtivo) {
      execDragPendente = null;
      acaoTemporariaBotao = null;
      botaoMeioOuEspaco = false;
      sincronizarCursorCanvas();
      return;
    }
    ponteiroAtivo = false;

    if (execDragPendente) {
      const infoExec = execDragPendente;
      execDragPendente = null;
      acaoTemporariaBotao = null;
      botaoMeioOuEspaco = false;
      sincronizarCursorCanvas();
      if (!infoExec.arrastou) {
        const agora = Date.now();
        if (agora - ultimoToqueExecMs < 320) {
          ultimoToqueExecMs = 0;
          ajustarZoomNaTela();
          if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(12);
          return;
        }
        ultimoToqueExecMs = agora;
        if (infoExec.cel) {
          definirCarreiraAtual(yParaCarreira(infoExec.cel.y), { sincronizarComContador: true });
          if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(14);
        }
      }
      return;
    }

    if (botaoMeioOuEspaco) {
      botaoMeioOuEspaco = false;
      acaoTemporariaBotao = null;
      sincronizarCursorCanvas();
      return;
    }

    if (longPressDisparado) {
      longPressDisparado = false;
      acaoTemporariaBotao = null;
      sincronizarCursorCanvas();
      return;
    }

    if (estado.modo === "edicao") {
      if (previaForma.length > 0 && (estado.ferramenta === "linha" || estado.ferramenta === "retangulo" || estado.ferramenta === "elipse")) {
        empilharHistorico();
        for (const p of previaForma) pintarCelulaComSimetria(p.x, p.y, estado.corAtivaIdx);
        previaForma = [];
        atualizarTudoAposEdicao();
      } else if (acaoTemporariaBotao === "borracha" || estado.ferramenta === "pincel" || estado.ferramenta === "borracha" || estado.arrastandoSelecao) {
        estado.arrastandoSelecao = false;
        estado.selBufferMovido = null;
        estado.selFundoSemBloco = null;
        atualizarTudoAposEdicao();
      }
    }

    acaoTemporariaBotao = null;
    celulaInicio = null;
    celulaAnterior = null;
    sincronizarCursorCanvas();
  }

  function calcularMetricasPinch(wrap) {
    const pts = Array.from(ponteirosToque.values());
    if (pts.length < 2 || !wrap) return null;
    const rect = wrap.getBoundingClientRect();
    const p1 = pts[0];
    const p2 = pts[1];
    const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const midX = (p1.x + p2.x) / 2 - rect.left;
    const midY = (p1.y + p2.y) / 2 - rect.top;
    return { dist: Math.max(12, dist), midX, midY };
  }

  function vincularEventos() {
    const canvas = document.getElementById("canvas-editor-graficos");
    const wrap = document.getElementById("graf-palco-wrap");

    // Pointer Events unificados (mouse + caneta + multi-touch no celular)
    // Suporta: Pinça para Zoom + Pan com 2 dedos, Toque 2 dedos = Desfazer,
    // Toque 3 dedos = Refazer, Long-Press = Conta-gotas e Toque Duplo na Execução = Enquadrar.
    canvas?.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    canvas?.addEventListener("pointerenter", () => {
      ponteiroDentroCanvas = true;
      sincronizarCursorCanvas();
    });
    canvas?.addEventListener("pointerleave", () => {
      ponteiroDentroCanvas = false;
      celulaHover = null;
      hoverPenScreen = null;
      sincronizarCursorCanvas();
      solicitarRedesenho();
    });

    canvas?.addEventListener("pointerdown", (e) => {
      if (ehEventoMouseSinteticoDuplicado(e)) return;
      e.preventDefault();
      ponteiroDentroCanvas = true;
      const tipoPonteiro = resolverTipoPonteiro(e);
      if (tipoPonteiro === "pen") {
        lastPenEventAt = Date.now();
        marcarMesaDetectada();
      } else if (tipoPonteiro === "touch" && (Date.now() < stylusActiveUntil || (e.width > 36 && e.height > 36))) {
        return;
      }
      try { canvas.setPointerCapture?.(e.pointerId); } catch {}

      if (tipoPonteiro === "touch") {
        ponteirosToque.set(e.pointerId, {
          x: e.clientX,
          y: e.clientY,
          startX: e.clientX,
          startY: e.clientY,
          ts: Date.now()
        });

        if (ponteirosToque.size >= 2) {
          cancelarLongPressCanvas();
          // Reverte ponto acidental pintado pelo 1º dedo logo antes do 2º dedo encostar
          if (!gestoMultiAtivo) {
            reverterTracoAcidentalSeRecente();
            ponteiroAtivo = false;
            botaoMeioOuEspaco = false;
            execDragPendente = null;
            previaForma = [];
            celulaInicio = null;
            celulaAnterior = null;
            gestoMultiAtivo = true;
            gestoMultiInicioMs = Date.now();
            gestoMultiMoveu = false;
          }
          gestoMultiMaxDedos = Math.max(gestoMultiMaxDedos, ponteirosToque.size);
          const m = calcularMetricasPinch(wrap);
          if (m) {
            pinchRef = {
              dist: m.dist,
              midX: m.midX,
              midY: m.midY,
              zoom: estado.zoom,
              panX: estado.panX,
              panY: estado.panY
            };
          }
          return;
        }
      }

      if (!gestoMultiAtivo) {
        const pressaoNorm = normalizarPressaoCaneta(e);
        if (tipoPonteiro === "pen") lastPenPressure = pressaoNorm;
        iniciarInteracaoCanvas(e.clientX, e.clientY, e.button, tipoPonteiro, pressaoNorm, e.buttons || 0);
      }
    });

    canvas?.addEventListener("pointermove", (e) => {
      if (ehEventoMouseSinteticoDuplicado(e)) return;
      const rect = canvas.getBoundingClientRect();
      ponteiroDentroCanvas = e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom;
      const tipoPonteiro = resolverTipoPonteiro(e);
      if (tipoPonteiro === "pen") {
        lastPenEventAt = Date.now();
        marcarMesaDetectada();
        hoverPenScreen = ponteiroDentroCanvas ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : null;
        if (!ponteiroAtivo && ponteiroDentroCanvas) solicitarRedesenho();
        if (ponteiroAtivo && acaoTemporariaBotao === "borracha" && (e.buttons & 2) === 0 && (e.buttons & 32) === 0) {
          finalizarInteracaoCanvas();
          return;
        }
        if (ponteiroAtivo && botaoMeioOuEspaco && estado.ferramenta !== "pan" && !espacoPressionado && (e.buttons & 4) === 0 && (e.buttons & 2) === 0) {
          finalizarInteracaoCanvas();
          return;
        }
      } else if (tipoPonteiro === "mouse" && hoverPenScreen) {
        hoverPenScreen = null;
        solicitarRedesenho();
      } else if (tipoPonteiro === "touch" && Date.now() < stylusActiveUntil) {
        return;
      }
      if (tipoPonteiro === "touch" && ponteirosToque.has(e.pointerId)) {
        const reg = ponteirosToque.get(e.pointerId);
        reg.x = e.clientX;
        reg.y = e.clientY;
        if (Math.hypot(reg.x - reg.startX, reg.y - reg.startY) > 10) {
          cancelarLongPressCanvas();
        }
      }

      if (gestoMultiAtivo) {
        if (ponteirosToque.size >= 2 && pinchRef) {
          const m = calcularMetricasPinch(wrap);
          if (!m) return;
          const distDelta = Math.abs(m.dist - pinchRef.dist);
          const panDelta = Math.hypot(m.midX - pinchRef.midX, m.midY - pinchRef.midY);
          if (distDelta > 8 || panDelta > 10) {
            gestoMultiMoveu = true;
          }
          const fator = m.dist / pinchRef.dist;
          const novoZoom = clamp(pinchRef.zoom * fator, 0.18, 4.5);
          const razao = novoZoom / pinchRef.zoom;
          estado.zoom = novoZoom;
          estado.panX = m.midX - (pinchRef.midX - pinchRef.panX) * razao;
          estado.panY = m.midY - (pinchRef.midY - pinchRef.panY) * razao;
          atualizarIndicadorZoom();
          solicitarRedesenho();
        }
        return;
      }

      if (
        tipoPonteiro === "pen" &&
        ponteiroAtivo &&
        (acaoTemporariaBotao === "borracha" || estado.ferramenta === "pincel" || estado.ferramenta === "borracha")
      ) {
        const coalesced =
          typeof window !== "undefined" && window.InputCursorPT?.obterEventosCoalescidos
            ? window.InputCursorPT.obterEventosCoalescidos(e)
            : (typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : null);
        if (coalesced && coalesced.length > 0) {
          for (const ev of coalesced) {
            const pNorm = normalizarPressaoCaneta(ev, lastPenPressure);
            lastPenPressure = pNorm;
            moverInteracaoCanvas(ev.clientX, ev.clientY, pNorm, resolverTipoPonteiro(ev));
          }
          return;
        }
      }

      const pNorm = normalizarPressaoCaneta(e, tipoPonteiro === "pen" ? lastPenPressure : null);
      if (tipoPonteiro === "pen") lastPenPressure = pNorm;
      moverInteracaoCanvas(e.clientX, e.clientY, pNorm, tipoPonteiro);
    });

    const aoSoltarPonteiro = (e) => {
      try { canvas?.releasePointerCapture?.(e.pointerId); } catch {}
      if (e.pointerType === "touch") {
        ponteirosToque.delete(e.pointerId);
        if (gestoMultiAtivo) {
          if (ponteirosToque.size >= 2) {
            const m = calcularMetricasPinch(wrap);
            if (m) {
              pinchRef = {
                dist: m.dist,
                midX: m.midX,
                midY: m.midY,
                zoom: estado.zoom,
                panX: estado.panX,
                panY: estado.panY
              };
            }
          } else if (ponteirosToque.size === 0) {
            const duracao = Date.now() - gestoMultiInicioMs;
            const foiTapRapido = !gestoMultiMoveu && duracao < 280;
            const dedos = gestoMultiMaxDedos;
            gestoMultiAtivo = false;
            gestoMultiMaxDedos = 0;
            pinchRef = null;

            if (foiTapRapido && estado.modo === "edicao") {
              if (dedos === 2 && estado.undoStack.length > 0) {
                desfazer();
                if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(14);
                mostrarToast("↩ Desfeito (toque com 2 dedos)");
              } else if (dedos >= 3 && estado.redoStack.length > 0) {
                refazer();
                if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(14);
                mostrarToast("↪ Refeito (toque com 3 dedos)");
              }
            }
          }
          return;
        }
      }
      finalizarInteracaoCanvas();
    };

    window.addEventListener("pointerup", aoSoltarPonteiro);
    window.addEventListener("pointercancel", aoSoltarPonteiro);
    canvas?.addEventListener("lostpointercapture", resetarEstadoPonteiro);
    window.addEventListener("blur", () => {
      espacoPressionado = false;
      ponteiroDentroCanvas = false;
      ponteirosToque.clear();
      gestoMultiAtivo = false;
      resetarEstadoPonteiro();
    });

    // Swipe horizontal na barra de execução via Pointer Events
    const barraExec = document.getElementById("graf-barra-execucao");
    let swipeExec = null;
    barraExec?.addEventListener(
      "pointerdown",
      (e) => {
        if (!e.isPrimary) return;
        swipeExec = { x: e.clientX, y: e.clientY, pointerId: e.pointerId };
      },
      { passive: true }
    );
    barraExec?.addEventListener(
      "pointerup",
      (e) => {
        if (!swipeExec || swipeExec.pointerId !== e.pointerId) return;
        const dx = e.clientX - swipeExec.x;
        const dy = e.clientY - swipeExec.y;
        swipeExec = null;
        if (Math.abs(dx) >= 60 && Math.abs(dy) < 42) {
          if (dx < 0 && estado.carreiraAtual < estado.altura) {
            definirCarreiraAtual(estado.carreiraAtual + 1, { sincronizarComContador: true });
            if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(16);
          } else if (dx > 0 && estado.carreiraAtual > 1) {
            definirCarreiraAtual(estado.carreiraAtual - 1, { sincronizarComContador: true });
            if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(16);
          }
        }
      },
      { passive: true }
    );
    barraExec?.addEventListener("pointercancel", () => {
      swipeExec = null;
    });

    // Zoom com roda do mouse centrado no cursor (RF04)
    wrap?.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const fator = e.deltaY < 0 ? 1.12 : 0.89;
        const rect = wrap.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const prevZ = estado.zoom;
        estado.zoom = clamp(estado.zoom * fator, 0.18, 4.5);
        const razao = estado.zoom / prevZ;
        estado.panX = mx - (mx - estado.panX) * razao;
        estado.panY = my - (my - estado.panY) * razao;
        atualizarIndicadorZoom();
        solicitarRedesenho();
      },
      { passive: false }
    );

    // Switch Edição / Execução (RF16)
    document.getElementById("btn-graf-modo-edicao")?.addEventListener("click", () => definirModo("edicao"));
    document.getElementById("btn-graf-modo-execucao")?.addEventListener("click", () => definirModo("execucao"));

    // Ferramentas de desenho (RF02)
    document.querySelectorAll(".btn-graf-tool").forEach((b) => {
      b.addEventListener("click", () => selecionarFerramenta(b.dataset.grafTool || "pincel"));
    });
    document.getElementById("chk-graf-forma-cheia")?.addEventListener("change", (e) => {
      estado.formaPreenchida = Boolean(e.target.checked);
    });
    document.getElementById("select-graf-mesa-dir")?.addEventListener("change", (e) => {
      botaoDireitoAcao = e.target.value || "borracha";
    });
    document.getElementById("chk-graf-mesa-pressao")?.addEventListener("change", (e) => {
      pressaoPincelLargo = Boolean(e.target.checked);
    });

    // Simetria & Manipulação (RF03)
    document.getElementById("btn-graf-sim-h")?.addEventListener("click", (e) => {
      estado.simetriaH = !estado.simetriaH;
      e.currentTarget.classList.toggle("ativo", estado.simetriaH);
      e.currentTarget.setAttribute("aria-pressed", estado.simetriaH ? "true" : "false");
      solicitarRedesenho();
    });
    document.getElementById("btn-graf-sim-v")?.addEventListener("click", (e) => {
      estado.simetriaV = !estado.simetriaV;
      e.currentTarget.classList.toggle("ativo", estado.simetriaV);
      e.currentTarget.setAttribute("aria-pressed", estado.simetriaV ? "true" : "false");
      solicitarRedesenho();
    });
    document.getElementById("btn-graf-espelhar-h")?.addEventListener("click", () => espelharRegiao("h"));
    document.getElementById("btn-graf-espelhar-v")?.addEventListener("click", () => espelharRegiao("v"));
    document.getElementById("btn-graf-copiar-sel")?.addEventListener("click", copiarSelecao);
    document.getElementById("btn-graf-colar-sel")?.addEventListener("click", colarSelecao);
    document.getElementById("btn-graf-undo")?.addEventListener("click", desfazer);
    document.getElementById("btn-graf-redo")?.addEventListener("click", refazer);

    // Redimensionamento rápido (RF04 + RN04)
    document.getElementById("btn-graf-add-col")?.addEventListener("click", () => {
      if (estado.largura >= MAX_DIM) return mostrarToast(`Limite máximo de ${MAX_DIM} colunas atingido.`);
      criarNovaGrade(estado.largura + 1, estado.altura, null, true);
    });
    document.getElementById("btn-graf-rem-col")?.addEventListener("click", () => {
      if (estado.largura <= MIN_DIM) return mostrarToast(`Mínimo de ${MIN_DIM} colunas.`);
      criarNovaGrade(estado.largura - 1, estado.altura, null, true);
    });
    document.getElementById("btn-graf-add-row")?.addEventListener("click", () => {
      if (estado.altura >= MAX_DIM) return mostrarToast(`Limite máximo de ${MAX_DIM} carreiras atingido.`);
      criarNovaGrade(estado.largura, estado.altura + 1, null, true);
    });
    document.getElementById("btn-graf-rem-row")?.addEventListener("click", () => {
      if (estado.altura <= MIN_DIM) return mostrarToast(`Mínimo de ${MIN_DIM} carreiras.`);
      criarNovaGrade(estado.largura, estado.altura - 1, null, true);
    });

    // Zoom & Guias (RF04, RF05, RNF03)
    document.getElementById("btn-graf-zoom-in")?.addEventListener("click", () => {
      estado.zoom = clamp(estado.zoom * 1.2, 0.18, 4.5);
      atualizarIndicadorZoom();
      solicitarRedesenho();
    });
    document.getElementById("btn-graf-zoom-out")?.addEventListener("click", () => {
      estado.zoom = clamp(estado.zoom * 0.82, 0.18, 4.5);
      atualizarIndicadorZoom();
      solicitarRedesenho();
    });
    document.getElementById("btn-graf-zoom-fit")?.addEventListener("click", ajustarZoomNaTela);

    document.getElementById("select-graf-divisoria")?.addEventListener("change", (e) => {
      estado.divisoriaCada = parseInt(e.target.value, 10) || 0;
      solicitarRedesenho();
      agendarAutosave();
    });
    document.getElementById("btn-graf-toggle-simbolos")?.addEventListener("click", (e) => {
      estado.mostrarSimbolos = !estado.mostrarSimbolos;
      e.currentTarget.classList.toggle("ativo", estado.mostrarSimbolos);
      e.currentTarget.setAttribute("aria-pressed", estado.mostrarSimbolos ? "true" : "false");
      solicitarRedesenho();
      agendarAutosave();
    });
    document.getElementById("btn-graf-toggle-grade")?.addEventListener("click", (e) => {
      estado.mostrarGrade = !estado.mostrarGrade;
      e.currentTarget.classList.toggle("ativo", estado.mostrarGrade);
      e.currentTarget.setAttribute("aria-pressed", estado.mostrarGrade ? "true" : "false");
      solicitarRedesenho();
    });

    // Controles do Modo Execução (RF17-RF20)
    document.getElementById("select-graf-tipo-trab")?.addEventListener("change", (e) => {
      estado.tipoTrabalho = e.target.value === "circular" ? "circular" : "plano";
      atualizarBarraExecucao();
      solicitarRedesenho();
      agendarAutosave();
    });
    document.getElementById("select-graf-mao")?.addEventListener("change", (e) => {
      estado.perfilMao = e.target.value === "canhoto" ? "canhoto" : "destro";
      atualizarBarraExecucao();
      solicitarRedesenho();
      agendarAutosave();
    });
    document.getElementById("btn-graf-alto-contraste")?.addEventListener("click", (e) => {
      estado.altoContraste = !estado.altoContraste;
      e.currentTarget.classList.toggle("ativo", estado.altoContraste);
      e.currentTarget.setAttribute("aria-pressed", estado.altoContraste ? "true" : "false");
      solicitarRedesenho();
    });
    document.getElementById("btn-graf-sync-contador")?.addEventListener("click", (e) => {
      estado.syncContador = !estado.syncContador;
      e.currentTarget.classList.toggle("ativo", estado.syncContador);
      e.currentTarget.setAttribute("aria-pressed", estado.syncContador ? "true" : "false");
    });
    document.getElementById("btn-graf-exec-ant")?.addEventListener("click", () => {
      if (estado.carreiraAtual > 1) {
        if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(14);
        definirCarreiraAtual(estado.carreiraAtual - 1, { sincronizarComContador: true });
      }
    });
    document.getElementById("btn-graf-exec-prox")?.addEventListener("click", () => {
      if (estado.carreiraAtual < estado.altura) {
        if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(20);
        definirCarreiraAtual(estado.carreiraAtual + 1, { sincronizarComContador: true });
      }
    });

    // Paleta & Fios
    document.getElementById("btn-graf-add-cor")?.addEventListener("click", () => abrirModalEditarCor(-1, false));
    document.getElementById("btn-graf-add-fio")?.addEventListener("click", () => abrirModalEditarCor(-1, true));
    document.getElementById("btn-fechar-modal-cor")?.addEventListener("click", () => { document.getElementById("modal-graf-editar-cor").style.display = "none"; });
    document.getElementById("btn-graf-cancelar-cor")?.addEventListener("click", () => { document.getElementById("modal-graf-editar-cor").style.display = "none"; });
    document.getElementById("btn-graf-salvar-cor")?.addEventListener("click", salvarEdicaoCorModal);
    document.getElementById("btn-graf-remover-cor")?.addEventListener("click", removerCorAtualModal);

    document.getElementById("input-graf-cor-picker")?.addEventListener("input", (e) => {
      const h = document.getElementById("input-graf-cor-hex");
      if (h) h.value = e.target.value;
    });
    document.getElementById("input-graf-cor-hex")?.addEventListener("input", (e) => {
      const v = e.target.value.trim();
      const p = document.getElementById("input-graf-cor-picker");
      if (p && /^#[0-9a-fA-F]{6}$/.test(v)) p.value = v;
    });
    document.getElementById("select-graf-fio-inv")?.addEventListener("change", (e) => {
      const fio = fiosInventarioCache.find((f) => String(f.id) === e.target.value);
      if (!fio) return;
      const hex = inferirHexFio(fio);
      const inpP = document.getElementById("input-graf-cor-picker");
      const inpH = document.getElementById("input-graf-cor-hex");
      const inpN = document.getElementById("input-graf-cor-nome");
      if (hex && inpP && inpH) { inpP.value = hex; inpH.value = hex; }
      if (inpN) inpN.value = fio.cor_nome ? `${fio.nome} — ${fio.cor_nome}` : fio.nome;
    });

    // Modal Nova Grade / Redimensionar (RF01)
    document.getElementById("btn-graf-nova-grade")?.addEventListener("click", () => {
      document.getElementById("input-graf-largura").value = estado.largura;
      document.getElementById("input-graf-altura").value = estado.altura;
      document.getElementById("input-graf-nome-padrao").value = estado.nome;
      document.getElementById("modal-graf-nova-grade").style.display = "flex";
    });
    document.getElementById("select-graf-proporcao")?.addEventListener("change", (e) => {
      const box = document.getElementById("graf-box-prop-custom");
      if (box) box.style.display = e.target.value === "custom" ? "grid" : "none";
    });
    document.getElementById("btn-graf-puxar-amostra")?.addEventListener("click", puxarProporcaoDaAmostra);
    const lerProporcaoModal = () => {
      const val = document.getElementById("select-graf-proporcao")?.value || "1";
      if (val === "custom") {
        const pts = parseFloat(document.getElementById("input-graf-prop-w")?.value) || 18;
        const carr = parseFloat(document.getElementById("input-graf-prop-h")?.value) || 22;
        return clamp(carr / pts, 0.4, 2.5);
      }
      return parseFloat(val) || 1;
    };
    document.getElementById("btn-graf-aplicar-resize")?.addEventListener("click", () => {
      estado.nome = (document.getElementById("input-graf-nome-padrao")?.value || "").trim() || estado.nome;
      criarNovaGrade(
        document.getElementById("input-graf-largura").value,
        document.getElementById("input-graf-altura").value,
        lerProporcaoModal(),
        true
      );
      document.getElementById("modal-graf-nova-grade").style.display = "none";
      mostrarToast(`⊞ Grade redimensionada para ${estado.largura}×${estado.altura}!`);
    });
    document.getElementById("btn-graf-criar-limpa")?.addEventListener("click", () => {
      estado.nome = (document.getElementById("input-graf-nome-padrao")?.value || "").trim() || "Novo Gráfico";
      criarNovaGrade(
        document.getElementById("input-graf-largura").value,
        document.getElementById("input-graf-altura").value,
        lerProporcaoModal(),
        false
      );
      document.getElementById("modal-graf-nova-grade").style.display = "none";
      mostrarToast(`✨ Nova grade limpa ${estado.largura}×${estado.altura} criada!`);
    });
    document.getElementById("btn-fechar-modal-grade")?.addEventListener("click", () => { document.getElementById("modal-graf-nova-grade").style.display = "none"; });
    document.getElementById("btn-graf-cancelar-grade")?.addEventListener("click", () => { document.getElementById("modal-graf-nova-grade").style.display = "none"; });

    // Modal Importar Imagem (RF06-RF11)
    document.getElementById("btn-graf-importar-img")?.addEventListener("click", async () => {
      await carregarFiosInventario();
      document.getElementById("modal-graf-importar-img").style.display = "flex";
    });
    document.getElementById("btn-fechar-modal-imp")?.addEventListener("click", () => { document.getElementById("modal-graf-importar-img").style.display = "none"; });
    document.getElementById("btn-graf-cancelar-imp")?.addEventListener("click", () => { document.getElementById("modal-graf-importar-img").style.display = "none"; });

    document.querySelectorAll(".btn-imp-modo").forEach((btn) => {
      btn.addEventListener("click", () => {
        impEstado.modo = btn.dataset.impModo === "foto" ? "foto" : "quadriculada";
        document.querySelectorAll(".btn-imp-modo").forEach((b) => b.classList.toggle("ativo", b === btn));
        const boxCal = document.getElementById("graf-imp-box-calibracao");
        const nota = document.getElementById("graf-imp-nota-rn02");
        if (boxCal) boxCal.style.display = impEstado.modo === "quadriculada" ? "grid" : "none";
        if (nota) {
          nota.textContent =
            impEstado.modo === "quadriculada"
              ? "✓ Amostragem Central (RN02): lê apenas os 45% centrais de cada célula, ignorando linhas da grade original."
              : "📷 Modo Foto/Ilustração: pixeliza a área recortada reduzindo para a paleta de cores selecionada.";
        }
        if (impEstado.imagem) extrairGradeDaImagem();
      });
    });

    document.querySelectorAll(".btn-imp-prev").forEach((btn) => {
      btn.addEventListener("click", () => {
        impEstado.visao = btn.dataset.impVisao === "resultado" ? "resultado" : "calibrar";
        document.querySelectorAll(".btn-imp-prev").forEach((b) => b.classList.toggle("ativo", b === btn));
        const c1 = document.getElementById("canvas-graf-imp-calibrar");
        const c2 = document.getElementById("canvas-graf-imp-resultado");
        if (c1) c1.style.display = impEstado.visao === "calibrar" ? "block" : "none";
        if (c2) c2.style.display = impEstado.visao === "resultado" ? "block" : "none";
      });
    });

    document.getElementById("input-graf-img-file")?.addEventListener("change", (e) => {
      const arq = e.target.files?.[0];
      if (!arq) return;
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          impEstado.imagem = img;
          impEstado.mergesManuais.clear();
          document.getElementById("graf-imp-vazio").style.display = "none";
          document.getElementById("graf-imp-conteudo").style.display = "grid";
          document.getElementById("btn-graf-confirmar-imp").disabled = false;
          if (impEstado.modo === "quadriculada") {
            const det = detectarGradeAutomatica(img, impEstado.cropL, impEstado.cropR, impEstado.cropT, impEstado.cropB);
            impEstado.cols = det.cols;
            impEstado.rows = det.rows;
            document.getElementById("imp-cols").value = det.cols;
            document.getElementById("imp-rows").value = det.rows;
          }
          extrairGradeDaImagem();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(arq);
      e.target.value = "";
    });

    const ligarRangeImp = (id, chave, lblId, sufixo = "") => {
      document.getElementById(id)?.addEventListener("input", (e) => {
        const v = parseFloat(e.target.value) || 0;
        impEstado[chave] = v;
        if (chave === "maxCores" || chave === "tolerancia") impEstado.mergesManuais.clear();
        const l = document.getElementById(lblId);
        if (l) l.textContent = `${v}${sufixo}`;
        if (impEstado.imagem) extrairGradeDaImagem();
      });
    };
    ligarRangeImp("imp-crop-l", "cropL", "lbl-crop-l", "%");
    ligarRangeImp("imp-crop-r", "cropR", "lbl-crop-r", "%");
    ligarRangeImp("imp-crop-t", "cropT", "lbl-crop-t", "%");
    ligarRangeImp("imp-crop-b", "cropB", "lbl-crop-b", "%");
    ligarRangeImp("imp-off-x", "offX", "lbl-off-x", " px");
    ligarRangeImp("imp-off-y", "offY", "lbl-off-y", " px");
    ligarRangeImp("imp-esc-x", "escX", "lbl-esc-x", "%");
    ligarRangeImp("imp-esc-y", "escY", "lbl-esc-y", "%");
    ligarRangeImp("imp-max-cores", "maxCores", "lbl-max-cores", "");
    ligarRangeImp("imp-tol-cor", "tolerancia", "lbl-tol-cor", "");

    document.getElementById("imp-cols")?.addEventListener("input", (e) => {
      impEstado.cols = clamp(parseInt(e.target.value, 10) || 32, MIN_DIM, MAX_DIM);
      if (impEstado.imagem) extrairGradeDaImagem();
    });
    document.getElementById("imp-rows")?.addEventListener("input", (e) => {
      impEstado.rows = clamp(parseInt(e.target.value, 10) || 32, MIN_DIM, MAX_DIM);
      if (impEstado.imagem) extrairGradeDaImagem();
    });
    document.getElementById("btn-imp-auto-grade")?.addEventListener("click", () => {
      if (!impEstado.imagem) return;
      const det = detectarGradeAutomatica(impEstado.imagem, impEstado.cropL, impEstado.cropR, impEstado.cropT, impEstado.cropB);
      impEstado.cols = det.cols;
      impEstado.rows = det.rows;
      document.getElementById("imp-cols").value = det.cols;
      document.getElementById("imp-rows").value = det.rows;
      extrairGradeDaImagem();
      mostrarToast(`✨ Grade detectada: ${det.cols} × ${det.rows} células`);
    });
    document.getElementById("btn-graf-confirmar-imp")?.addEventListener("click", confirmarImportacaoParaEditor);

    // Modal Exportar (RF22)
    document.getElementById("btn-graf-exportar")?.addEventListener("click", () => {
      document.getElementById("modal-graf-exportar").style.display = "flex";
    });
    document.getElementById("btn-fechar-modal-exp")?.addEventListener("click", () => { document.getElementById("modal-graf-exportar").style.display = "none"; });
    document.getElementById("btn-graf-cancelar-exp")?.addEventListener("click", () => { document.getElementById("modal-graf-exportar").style.display = "none"; });
    document.getElementById("btn-graf-enviar-receitas")?.addEventListener("click", enviarReceitaParaAnotacoes);
    document.getElementById("btn-graf-baixar-png")?.addEventListener("click", exportarPng);
    document.getElementById("btn-graf-gerar-pdf")?.addEventListener("click", exportarPdf);

    // Modal Projeto (RF21)
    document.getElementById("btn-graf-salvar-proj")?.addEventListener("click", abrirModalSalvarProjeto);
    document.getElementById("btn-fechar-modal-proj")?.addEventListener("click", () => { document.getElementById("modal-graf-salvar-proj").style.display = "none"; });
    document.getElementById("btn-graf-cancelar-proj")?.addEventListener("click", () => { document.getElementById("modal-graf-salvar-proj").style.display = "none"; });
    document.getElementById("btn-graf-confirmar-salvar-proj")?.addEventListener("click", salvarGraficoNoProjetoSelecionado);
    document.getElementById("btn-graf-carregar-de-proj")?.addEventListener("click", carregarGraficoDoProjetoSelecionado);

    // Fechar modais ao clicar fora
    ["modal-graf-nova-grade", "modal-graf-importar-img", "modal-graf-editar-cor", "modal-graf-exportar", "modal-graf-salvar-proj"].forEach((id) => {
      document.getElementById(id)?.addEventListener("click", (e) => {
        if (e.target.id === id) e.target.style.display = "none";
      });
    });

    // Atalhos de teclado (Ctrl+Z, Ctrl+Y, Espaço para pan, Esc fecha modais)
    document.addEventListener("keydown", (e) => {
      const sec = document.getElementById("secao-editor-graficos");
      if (!sec || sec.style.display === "none") return;
      if (e.key === "Escape") {
        ["modal-graf-nova-grade", "modal-graf-importar-img", "modal-graf-editar-cor", "modal-graf-exportar", "modal-graf-salvar-proj"].forEach((id) => {
          const m = document.getElementById(id);
          if (m) m.style.display = "none";
        });
        estado.selecao = null;
        solicitarRedesenho();
        return;
      }
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.code === "Space") {
        espacoPressionado = true;
        sincronizarCursorCanvas();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) refazer(); else desfazer();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        refazer();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "b") selecionarFerramenta("pincel");
        else if (k === "e") selecionarFerramenta("borracha");
        else if (k === "g") selecionarFerramenta("balde");
        else if (k === "i") selecionarFerramenta("contagotas");
        else if (k === "l") selecionarFerramenta("linha");
        else if (k === "r") selecionarFerramenta("retangulo");
        else if (k === "o") selecionarFerramenta("elipse");
        else if (k === "s") selecionarFerramenta("selecao");
        else if (k === "h") selecionarFerramenta("pan");
        else if (e.key === "[") {
          estado.corAtivaIdx = (estado.corAtivaIdx - 1 + estado.paleta.length) % estado.paleta.length;
          renderizarPaletaUI();
          mostrarToast(`Cor: ${estado.paleta[estado.corAtivaIdx]?.nome || ""}`);
        } else if (e.key === "]") {
          estado.corAtivaIdx = (estado.corAtivaIdx + 1) % estado.paleta.length;
          renderizarPaletaUI();
          mostrarToast(`Cor: ${estado.paleta[estado.corAtivaIdx]?.nome || ""}`);
        } else if (e.key === "+" || e.key === "=") {
          estado.zoom = clamp(estado.zoom * 1.18, 0.18, 4.5);
          atualizarIndicadorZoom();
          solicitarRedesenho();
        } else if (e.key === "-") {
          estado.zoom = clamp(estado.zoom * 0.85, 0.18, 4.5);
          atualizarIndicadorZoom();
          solicitarRedesenho();
        } else if (e.key === "0") {
          ajustarZoomNaTela();
        } else if (estado.modo === "execucao" && (e.key === "ArrowUp" || e.key === "PageUp")) {
          e.preventDefault();
          if (estado.carreiraAtual < estado.altura) definirCarreiraAtual(estado.carreiraAtual + 1, { sincronizarComContador: true });
        } else if (estado.modo === "execucao" && (e.key === "ArrowDown" || e.key === "PageDown")) {
          e.preventDefault();
          if (estado.carreiraAtual > 1) definirCarreiraAtual(estado.carreiraAtual - 1, { sincronizarComContador: true });
        }
      }
    });
    document.addEventListener("keyup", (e) => {
      if (e.code === "Space") {
        espacoPressionado = false;
        sincronizarCursorCanvas();
      }
    });

    // Sincronização bidirecional vinda do Contador de Carreiras (RF19)
    window.addEventListener("ponto-trama:contador-alterado", (e) => {
      if (!estado.syncContador || sincronizandoContador) return;
      const c = parseInt(e.detail?.carreiras, 10);
      if (!Number.isNaN(c) && c >= 1 && c <= estado.altura && c !== estado.carreiraAtual) {
        definirCarreiraAtual(c, { sincronizarComContador: false });
      }
    });

    window.addEventListener("ponto-trama:fios-atualizados", async () => {
      await carregarFiosInventario();
      renderizarPaletaUI();
    });

    window.addEventListener("ponto-trama:ferramenta-alterada", (e) => {
      if (e.detail?.ferramenta === "editor-graficos") {
        setTimeout(ajustarZoomNaTela, 40);
      }
    });

    window.addEventListener("resize", () => {
      const sec = document.getElementById("secao-editor-graficos");
      if (sec && sec.style.display !== "none") solicitarRedesenho();
    });
  }

  async function init() {
    if (jaInicializado) {
      setTimeout(ajustarZoomNaTela, 40);
      return;
    }
    jaInicializado = true;
    await carregarFiosInventario();
    vincularEventos();

    // Tenta restaurar do projeto ativo ou do autosave local (RNF04)
    const projAtivo = typeof ProjetoContexto !== "undefined" ? ProjetoContexto.obterProjetoAtivo() : null;
    let restaurou = false;
    if (projAtivo) {
      carregarDoProjeto(projAtivo);
      restaurou = true;
    }
    if (!restaurou) {
      try {
        const raw = localStorage.getItem(STORAGE_AUTOSAVE);
        if (raw) restaurou = restaurarEstadoGrafico(JSON.parse(raw));
      } catch {
        restaurou = false;
      }
    }
    if (!restaurou) {
      renderizarPaletaUI();
      atualizarBotoesHistorico();
    }
    setTimeout(ajustarZoomNaTela, 50);
  }

  return {
    init,
    carregarDoProjeto,
    flushParaProjeto,
    limparDoProjeto,
    criarNovaGrade,
    definirModo,
    definirCarreiraAtual,
    gerarBlocosCarreira,
    obterSentidoCarreira,
    codificarCelulasRle,
    decodificarCelulasRle,
    serializarEstadoGrafico,
    restaurarEstadoGrafico,
    obterEstado: () => estado
  };
})();
