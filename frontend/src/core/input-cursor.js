// ==========================================================================
// PONTO & TRAMA — SISTEMA UNIFICADO DE ENTRADA (POINTER EVENTS) E CURSOR
// Compatibilidade total com Ubuntu Linux (Wayland / XWayland / X11),
// OpenTabletDriver / Tomate / Wacom / Huion, WebKit2GTK 4.1 e navegadores.
//
// Por que este módulo existe:
// 1. No Ubuntu Linux (Mutter/Wayland + XWayland), ao entrar em tela cheia
//    (direct scanout), o compositor frequentemente oculta o cursor de
//    hardware para dispositivos `tablet_tool` (caneta) ou quando `cursor: none`
//    é aplicado.
// 2. Drivers como OpenTabletDriver (Absolute Mode) e o próprio WebKit2GTK
//    podem reportar eventos da caneta com `pointerType === "mouse"`, o que
//    quebrava filtros rígidos `e.pointerType !== "pen"`.
// 3. No navegador (Chrome/Firefox), F11 ativa `display-mode: fullscreen`
//    sem preencher `document.fullscreenElement`.
//
// Arquitetura inspirada em Krita, Aseprite e Figma:
// - Normalização única de Pointer Events (pressure, tiltX/Y, twist, botões
//   laterais, ponta borracha, rejeição de palma, getCoalescedEvents()).
// - Cursor de software GPU (translate3d) com contraste duplo (escuro + claro)
//   contextual à ferramenta ativa (pincel proporcional, borracha, mira, seta).
// ==========================================================================

const InputCursorPT = (() => {
  let inicializado = false;
  let cursorEl = null;
  let corpoEl = null;
  let visivel = false;
  let modoVisualAtual = "";
  let assinaturaVisualAtual = "";

  // Estado de detecção de tela cheia e dispositivo
  let fullscreenGtk = false;
  let fullscreenMediaQuery = null;
  let tabletDetectada = false;
  let ultimoEventoCanetaMs = 0;
  let ultimoEventoNativoCanetaMs = 0;
  let canetaEmProximidadeNativa = false;
  let ponteiroDentroJanela = false;

  // Última coordenada conhecida para sincronização instantânea em fullscreenchange
  let ultimoPonteiro = {
    x: -9999,
    y: -9999,
    pointerType: "mouse",
    canvasId: "",
    valido: false
  };
  let rafOverlayId = null;
  let overlayPendente = false;

  // Contexto visual registrado por cada canvas (lousa-canvas, canvas-editor-graficos)
  const contextosCanvas = new Map();

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function ehAmbienteLinuxDesktop() {
    if (typeof window !== "undefined" && window.__PONTO_TRAMA_DESKTOP__ === true) {
      return true;
    }
    if (typeof navigator !== "undefined" && typeof navigator.userAgent === "string") {
      return /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);
    }
    return false;
  }

  function estaEmTelaCheia() {
    if (typeof document === "undefined") return false;
    if (fullscreenGtk || document.documentElement.classList.contains("modo-tela-cheia-gtk")) {
      return true;
    }
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      return true;
    }
    if (fullscreenMediaQuery && fullscreenMediaQuery.matches) {
      return true;
    }
    return false;
  }

  /**
   * Ponte nativa chamada por `desktop/app.py` (GTK3/GDK) quando um dispositivo
   * físico PEN/ERASER gera `proximity-in`, `proximity-out` ou `motion-notify`.
   * Essencial no Wayland/WebKit2GTK quando o DOM recebe `pointerType === "mouse"`.
   */
  function notificarDispositivoNativo(tipo, info = {}) {
    const agora = Date.now();
    const ehCaneta = tipo === "pen" || tipo === "eraser";
    if (ehCaneta) {
      tabletDetectada = true;
      ultimoEventoNativoCanetaMs = agora;
      ultimoEventoCanetaMs = agora;
      if (typeof info.inProximity === "boolean") {
        canetaEmProximidadeNativa = info.inProximity;
        if (!info.inProximity) {
          ocultarOverlay();
          return;
        }
      } else {
        canetaEmProximidadeNativa = true;
      }
      if (estaEmTelaCheia() && ultimoPonteiro.valido && ponteiroDentroJanela) {
        ultimoPonteiro.pointerType = "pen";
        atualizarOverlay(ultimoPonteiro.x, ultimoPonteiro.y, "pen", ultimoPonteiro.canvasId);
      }
    } else if (tipo === "mouse") {
      canetaEmProximidadeNativa = false;
    }
  }

  /**
   * Resolve o tipo efetivo do ponteiro combinando PointerEvent padrão,
   * telemetria de caneta (pressão variável / inclinação) e ponte nativa GDK.
   */
  function resolverTipoPonteiro(e) {
    if (!e) return "mouse";
    const raw = e.pointerType || "";
    if (raw === "pen") {
      tabletDetectada = true;
      ultimoEventoCanetaMs = Date.now();
      return "pen";
    }
    if (raw === "touch") return "touch";

    // Heurística segura para OpenTabletDriver / WebKit2GTK reportando "mouse":
    // Mouses comuns nunca reportam tilt != 0 nem pressão intermediária (diferente de 0, 0.5 e 1).
    const temTilt = (typeof e.tiltX === "number" && e.tiltX !== 0) || (typeof e.tiltY === "number" && e.tiltY !== 0);
    const temPressaoVariavel =
      typeof e.pressure === "number" &&
      Number.isFinite(e.pressure) &&
      e.pressure > 0 &&
      Math.abs(e.pressure - 0.5) > 0.001 &&
      Math.abs(e.pressure - 1) > 0.001;
    const nativoRecente = canetaEmProximidadeNativa || Date.now() - ultimoEventoNativoCanetaMs < 1500;

    if (temTilt || temPressaoVariavel || nativoRecente) {
      tabletDetectada = true;
      ultimoEventoCanetaMs = Date.now();
      return "pen";
    }
    return "mouse";
  }

  function obterEstiloCursorPreferido() {
    if (typeof window !== "undefined" && window.MesaDigitalizadoraPT?.obterConfig) {
      return window.MesaDigitalizadoraPT.obterConfig().estiloCursor || "circulo";
    }
    return "circulo";
  }

  function normalizarPressao(e, pressaoAnterior = null, pointerTypeForcado = null) {
    const tipo = pointerTypeForcado || resolverTipoPonteiro(e);
    if (!e || tipo !== "pen") return 0.5;
    let raw =
      typeof e.pressure === "number" && Number.isFinite(e.pressure) && e.pressure > 0
        ? clamp(e.pressure, 0.05, 1)
        : 0.5;
    if (typeof window !== "undefined" && window.MesaDigitalizadoraPT?.aplicarCurvaPressao) {
      raw = window.MesaDigitalizadoraPT.aplicarCurvaPressao(raw);
    }
    if (typeof pressaoAnterior === "number" && Number.isFinite(pressaoAnterior)) {
      return clamp(pressaoAnterior * 0.65 + raw * 0.35, 0.05, 1);
    }
    return raw;
  }

  /**
   * Extrai um pacote padronizado de dados de qualquer PointerEvent
   * (pressão, inclinação, rotação, botões laterais e ponta borracha).
   */
  function normalizarEventoPonteiro(e, pressaoAnterior = null) {
    const pointerType = resolverTipoPonteiro(e);
    const isPen = pointerType === "pen";
    const buttons = typeof e?.buttons === "number" ? e.buttons : 0;
    const button = typeof e?.button === "number" ? e.button : 0;

    return {
      pointerType,
      rawPointerType: e?.pointerType || "mouse",
      isPen,
      isTouch: pointerType === "touch",
      isMouse: pointerType === "mouse",
      clientX: typeof e?.clientX === "number" ? e.clientX : 0,
      clientY: typeof e?.clientY === "number" ? e.clientY : 0,
      pressure: normalizarPressao(e, pressaoAnterior, pointerType),
      tiltX: typeof e?.tiltX === "number" && Number.isFinite(e.tiltX) ? clamp(e.tiltX, -90, 90) : 0,
      tiltY: typeof e?.tiltY === "number" && Number.isFinite(e.tiltY) ? clamp(e.tiltY, -90, 90) : 0,
      twist: typeof e?.twist === "number" && Number.isFinite(e.twist) ? e.twist : 0,
      tangentialPressure:
        typeof e?.tangentialPressure === "number" && Number.isFinite(e.tangentialPressure)
          ? e.tangentialPressure
          : 0,
      button,
      buttons,
      isEraserTip: button === 5 || (buttons & 32) !== 0,
      isBarrelPrimary: button === 2 || (isPen && (buttons & 2) !== 0),
      isBarrelSecondary: button === 1 || (buttons & 4) !== 0,
      isPrimary: e?.isPrimary !== false
    };
  }

  /**
   * Captura amostras intermediárias de alta frequência via `getCoalescedEvents()`
   * (evita traços poligonais/serrilhados em mesas 200-300 RPS).
   */
  function obterEventosCoalescidos(e) {
    if (!e) return [];
    if (typeof e.getCoalescedEvents === "function") {
      try {
        const lista = e.getCoalescedEvents();
        if (lista && lista.length > 0) return lista;
      } catch {
        // Fallback seguro para engines onde getCoalescedEvents lança exceção em eventos sintéticos
      }
    }
    return [e];
  }

  /**
   * Rejeição de palma (RNF): ignora toques acidentais enquanto a caneta está
   * em uso recente ou quando a área de contato indica palma da mão.
   */
  function ehPalmaOuToqueBloqueado(e, janelaMs = 1000) {
    if (!e || e.pointerType !== "touch") return false;
    const agora = Date.now();
    if (agora - ultimoEventoCanetaMs < janelaMs) return true;
    return (typeof e.width === "number" && e.width > 36) && (typeof e.height === "number" && e.height > 36);
  }

  /**
   * Evita eventos `mouse` sintéticos duplicados emitidos logo após a caneta
   * ou em dispositivos híbridos touch+mouse.
   */
  function ehMouseSinteticoDuplicado(e) {
    if (!e || e.pointerType !== "mouse") return false;
    if (canetaEmProximidadeNativa || Date.now() - ultimoEventoNativoCanetaMs < 1500) {
      // Quando o evento vem via GDK/WebKit2GTK como "mouse" da própria caneta,
      // ele NÃO é duplicado — é o único evento entregue ao DOM.
      return false;
    }
    return Date.now() - ultimoEventoCanetaMs < 80 || Boolean(e.sourceCapabilities?.firesTouchEvents);
  }

  // --------------------------------------------------------------------------
  // CURSOR DE SOFTWARE GPU (OVERLAY DE CONTRASTE DUPLO)
  // --------------------------------------------------------------------------

  function deveExibirOverlayPara(pointerType, canvasId = "") {
    if (pointerType === "touch") return false;
    const estilo = obterEstiloCursorPreferido();

    // Sobre canvas de desenho (ex.: Lousa), usa cursor GPU translate3d de baixa latência
    // mesmo fora de tela cheia quando configurado como círculo ou mira e o modo pede cursor de precisão.
    if (canvasId && contextosCanvas.has(canvasId)) {
      if (estilo === "nativo" && !estaEmTelaCheia()) return false;
      const ctxC = contextosCanvas.get(canvasId);
      if (ctxC && (ctxC.mode === "brush" || ctxC.mode === "eraser" || ctxC.mode === "crosshair" || ctxC.mode === "eyedropper")) {
        if (estilo !== "nativo") return true;
      }
    }

    if (!estaEmTelaCheia()) return false;
    if (estilo === "nativo" && !ehAmbienteLinuxDesktop()) return false;
    // Em Tela Cheia:
    // - Sempre exibe para `pen`.
    // - No Ubuntu Linux (Desktop ou navegador Linux), também exibe para `mouse`
    //   porque o OpenTabletDriver (Absolute Mode) envia a caneta como `mouse`
    //   e o compositor Wayland pode ocultar o cursor de hardware em fullscreen.
    if (pointerType === "pen") return true;
    return ehAmbienteLinuxDesktop() || tabletDetectada;
  }

  function overlayAtivoNoCanvas(canvasId) {
    if (!visivel || !canvasId) return false;
    return ultimoPonteiro.canvasId === canvasId;
  }

  function definirContextoCanvas(canvasId, config) {
    if (!canvasId) return;
    const norm = {
      mode: config?.mode || "crosshair",
      sizePx: clamp(Number(config?.sizePx) || 16, 4, 220),
      color: typeof config?.color === "string" && config.color ? config.color : "#fcf1d0",
      dashed: Boolean(config?.dashed),
      active: Boolean(config?.active)
    };
    contextosCanvas.set(canvasId, norm);

    // Se o ponteiro já está sobre este canvas e o overlay está visível, atualiza na hora
    if (visivel && ultimoPonteiro.canvasId === canvasId) {
      aplicarAparenciaContextual(ultimoPonteiro.canvasId);
    }
  }

  function limparContextoCanvas(canvasId) {
    if (!canvasId) return;
    contextosCanvas.delete(canvasId);
    if (visivel && ultimoPonteiro.canvasId === canvasId) {
      aplicarAparenciaContextual("");
    }
  }

  function garantirCamadaTopo() {
    if (!cursorEl || typeof document === "undefined") return;
    const hostAlvo = document.fullscreenElement || document.webkitFullscreenElement || document.documentElement;
    if (cursorEl.parentElement !== hostAlvo) {
      try {
        hostAlvo.appendChild(cursorEl);
      } catch {
        // Alguns elementos fullscreen (ex.: video/canvas) não aceitam filhos; mantém no documentElement
      }
    }
    // Promove para Top Layer nativo via Popover API (manual) quando suportado
    if (typeof cursorEl.showPopover === "function") {
      try {
        if (!cursorEl.matches(":popover-open")) {
          cursorEl.showPopover();
        }
      } catch {
        // Fallback silencioso para z-index máximo (2147483647)
      }
    }
  }

  function gerarMarkupCursor(ctx) {
    const modo = ctx?.mode || "arrow";

    if (modo === "brush" || modo === "eraser") {
      const diam = Math.round(clamp(ctx.sizePx || 16, 6, 200));
      const pad = 6;
      const box = diam + pad * 2;
      const c = box / 2;
      const r = diam / 2;
      const dash = ctx.dashed ? ' stroke-dasharray="4 3"' : "";
      const corInterna = modo === "eraser"
        ? (ctx.active ? "#ff6b6b" : "#ffffff")
        : "#ffffff";
      const fillInterno = modo === "eraser"
        ? (ctx.active ? "rgba(255,107,107,0.22)" : "rgba(255,255,255,0.08)")
        : "none";
      const pontoCor = modo === "brush" ? (ctx.color || "#facc15") : "#ff6b6b";

      return {
        offsetX: c,
        offsetY: c,
        centered: true,
        width: box,
        height: box,
        html:
          `<svg width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" xmlns="http://www.w3.org/2000/svg">` +
          // Halo escuro externo (garante leitura sobre fundo branco/claro)
          `<circle cx="${c}" cy="${c}" r="${(r + 0.9).toFixed(1)}" fill="${fillInterno}" stroke="rgba(4,8,20,0.92)" stroke-width="2.4"${dash}/>` +
          // Anel claro interno (garante leitura sobre fundo escuro/azul-marinho)
          `<circle cx="${c}" cy="${c}" r="${r.toFixed(1)}" fill="none" stroke="${corInterna}" stroke-width="1.3"${dash}/>` +
          // Ponto central de precisão 1px estilo Krita/Aseprite
          `<circle cx="${c}" cy="${c}" r="2.1" fill="rgba(4,8,20,0.92)"/>` +
          `<circle cx="${c}" cy="${c}" r="1.2" fill="${pontoCor}"/>` +
          `</svg>`
      };
    }

    if (modo === "crosshair") {
      const box = 26;
      const c = 13;
      return {
        offsetX: c,
        offsetY: c,
        centered: true,
        width: box,
        height: box,
        html:
          `<svg width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" xmlns="http://www.w3.org/2000/svg">` +
          // Contorno escuro duplo
          `<path d="M2 ${c} H10 M16 ${c} H24 M${c} 2 V10 M${c} 16 V24" stroke="rgba(4,8,20,0.92)" stroke-width="3.2" stroke-linecap="round"/>` +
          // Traço claro interno
          `<path d="M2 ${c} H10 M16 ${c} H24 M${c} 2 V10 M${c} 16 V24" stroke="#ffffff" stroke-width="1.4" stroke-linecap="round"/>` +
          // Ponto central dourado/escuro
          `<circle cx="${c}" cy="${c}" r="2.2" fill="rgba(4,8,20,0.92)"/>` +
          `<circle cx="${c}" cy="${c}" r="1.2" fill="#facc15"/>` +
          `</svg>`
      };
    }

    if (modo === "pan" || modo === "grabbing") {
      const box = 24;
      const c = 12;
      const r = modo === "grabbing" ? 5.5 : 7;
      return {
        offsetX: c,
        offsetY: c,
        centered: true,
        width: box,
        height: box,
        html:
          `<svg width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" xmlns="http://www.w3.org/2000/svg">` +
          `<circle cx="${c}" cy="${c}" r="${r}" fill="rgba(252,241,208,0.18)" stroke="rgba(4,8,20,0.92)" stroke-width="3"/>` +
          `<circle cx="${c}" cy="${c}" r="${r}" fill="none" stroke="#fcf1d0" stroke-width="1.4"/>` +
          `<circle cx="${c}" cy="${c}" r="1.6" fill="#fcf1d0"/>` +
          `</svg>`
      };
    }

    if (modo === "eyedropper") {
      const box = 28;
      const c = 14;
      const cor = ctx?.color || "#facc15";
      return {
        offsetX: c,
        offsetY: c,
        centered: true,
        width: box,
        height: box,
        html:
          `<svg width="${box}" height="${box}" viewBox="0 0 ${box} ${box}" xmlns="http://www.w3.org/2000/svg">` +
          `<circle cx="${c}" cy="${c}" r="9" fill="none" stroke="rgba(4,8,20,0.92)" stroke-width="3.6"/>` +
          `<circle cx="${c}" cy="${c}" r="9" fill="none" stroke="${cor}" stroke-width="2"/>` +
          `<circle cx="${c}" cy="${c}" r="1.6" fill="#ffffff" stroke="rgba(4,8,20,0.92)" stroke-width="1"/>` +
          `</svg>`
      };
    }

    // Padrão: Seta de alta visibilidade (UI geral em tela cheia)
    return {
      offsetX: 2,
      offsetY: 1.5,
      centered: false,
      width: 24,
      height: 24,
      html:
        '<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">' +
        '<path d="M2 1.5 L2 18.5 L6.8 14.3 L10.2 21 L13 19.6 L9.6 13 L16 13 Z" fill="#fcf1d0" stroke="#060c1d" stroke-width="2.1" stroke-linejoin="round"/>' +
        "</svg>"
    };
  }

  let hotspotAtual = { x: 2, y: 1.5, centered: false };

  function aplicarAparenciaContextual(canvasId) {
    if (!cursorEl || !corpoEl) return;
    const ctxRaw = canvasId && contextosCanvas.has(canvasId) ? contextosCanvas.get(canvasId) : { mode: "arrow" };
    const estilo = obterEstiloCursorPreferido();
    const ctx =
      canvasId && estilo === "mira" && ctxRaw.mode === "brush"
        ? { ...ctxRaw, mode: "crosshair" }
        : ctxRaw;
    const assinatura = `${ctx.mode}|${Math.round(ctx.sizePx || 0)}|${ctx.color || ""}|${ctx.dashed ? 1 : 0}|${ctx.active ? 1 : 0}|${estilo}`;
    if (assinatura === assinaturaVisualAtual) return;

    assinaturaVisualAtual = assinatura;
    modoVisualAtual = ctx.mode;
    const spec = gerarMarkupCursor(ctx);
    hotspotAtual = { x: spec.offsetX, y: spec.offsetY, centered: Boolean(spec.centered) };
    cursorEl.style.width = `${spec.width}px`;
    cursorEl.style.height = `${spec.height}px`;
    corpoEl.innerHTML = spec.html;

    // Reaplica transform com o novo hotspot imediatamente
    if (visivel && ultimoPonteiro.valido) {
      posicionarOverlay(ultimoPonteiro.x, ultimoPonteiro.y);
    }
  }

  function posicionarOverlay(clientX, clientY) {
    if (!cursorEl || !Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    if (hotspotAtual.centered) {
      cursorEl.style.transform = `translate3d(${clientX}px, ${clientY}px, 0) translate(-50%, -50%)`;
    } else {
      const tx = clientX - hotspotAtual.x;
      const ty = clientY - hotspotAtual.y;
      cursorEl.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
    }
  }

  function agendarAtualizacaoOverlay() {
    overlayPendente = true;
    if (rafOverlayId !== null) return;
    if (typeof requestAnimationFrame !== "function") {
      overlayPendente = false;
      if (ultimoPonteiro.valido) {
        atualizarOverlay(ultimoPonteiro.x, ultimoPonteiro.y, ultimoPonteiro.pointerType, ultimoPonteiro.canvasId);
      }
      return;
    }
    rafOverlayId = requestAnimationFrame(() => {
      rafOverlayId = null;
      if (!overlayPendente) return;
      overlayPendente = false;
      if (!ponteiroDentroJanela || !ultimoPonteiro.valido) return;
      atualizarOverlay(ultimoPonteiro.x, ultimoPonteiro.y, ultimoPonteiro.pointerType, ultimoPonteiro.canvasId);
    });
  }

  function atualizarOverlay(clientX, clientY, pointerType, canvasId) {
    if (!cursorEl) return;
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    if (!deveExibirOverlayPara(pointerType, canvasId)) {
      ocultarOverlay();
      return;
    }
    aplicarAparenciaContextual(canvasId);
    posicionarOverlay(clientX, clientY);
    if (!visivel) {
      visivel = true;
      garantirCamadaTopo();
      cursorEl.classList.add("visivel");
    }
  }

  function ocultarOverlay() {
    overlayPendente = false;
    if (rafOverlayId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafOverlayId);
      rafOverlayId = null;
    }
    if (!visivel || !cursorEl) return;
    visivel = false;
    cursorEl.classList.remove("visivel");
  }

  function detectarCanvasAlvo(target) {
    if (!target || typeof target.id !== "string") return "";
    if (target.id === "lousa-canvas" || target.id === "canvas-editor-graficos") {
      return target.id;
    }
    return "";
  }

  function processarEventoGlobal(e) {
    if (!e || typeof e.clientX !== "number" || typeof e.clientY !== "number") return;
    if (!Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return;
    const tipo = resolverTipoPonteiro(e);
    if (tipo === "touch") {
      ocultarOverlay();
      return;
    }
    ponteiroDentroJanela = true;
    const canvasId = detectarCanvasAlvo(e.target);
    const mudouCanvas = ultimoPonteiro.canvasId !== canvasId;
    ultimoPonteiro = {
      x: e.clientX,
      y: e.clientY,
      pointerType: tipo,
      canvasId,
      valido: true
    };
    // Posicionamento síncrono 1:1 (elimina atraso de 1 frame no retículo da caneta)
    if (visivel && !mudouCanvas && deveExibirOverlayPara(tipo, canvasId)) {
      posicionarOverlay(e.clientX, e.clientY);
      return;
    }
    agendarAtualizacaoOverlay();
  }

  function sincronizarAposMudancaFullscreen() {
    if (estaEmTelaCheia()) {
      garantirCamadaTopo();
      if (ponteiroDentroJanela && ultimoPonteiro.valido && deveExibirOverlayPara(ultimoPonteiro.pointerType, ultimoPonteiro.canvasId)) {
        atualizarOverlay(
          ultimoPonteiro.x,
          ultimoPonteiro.y,
          ultimoPonteiro.pointerType,
          ultimoPonteiro.canvasId
        );
      }
    } else if (ponteiroDentroJanela && ultimoPonteiro.valido && deveExibirOverlayPara(ultimoPonteiro.pointerType, ultimoPonteiro.canvasId)) {
      atualizarOverlay(
        ultimoPonteiro.x,
        ultimoPonteiro.y,
        ultimoPonteiro.pointerType,
        ultimoPonteiro.canvasId
      );
    } else {
      ocultarOverlay();
    }
  }

  function init() {
    if (inicializado || typeof document === "undefined") return;
    inicializado = true;

    // Reutiliza ou cria o elemento do overlay de software
    cursorEl = document.getElementById("pt-cursor-caneta-fs");
    if (!cursorEl) {
      cursorEl = document.createElement("div");
      cursorEl.id = "pt-cursor-caneta-fs";
      cursorEl.setAttribute("aria-hidden", "true");
      // Popover manual coloca o cursor na Top Layer acima de modais e elementos fullscreen
      if (typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype) {
        cursorEl.setAttribute("popover", "manual");
      }
      document.documentElement.appendChild(cursorEl);
    }
    corpoEl = document.createElement("div");
    corpoEl.className = "pt-cursor-corpo";
    cursorEl.innerHTML = "";
    cursorEl.appendChild(corpoEl);
    aplicarAparenciaContextual("");

    // Media query para detectar F11 nativo de navegadores (Chrome/Firefox no Ubuntu)
    if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
      fullscreenMediaQuery = window.matchMedia("(display-mode: fullscreen)");
      const onMediaChange = () => sincronizarAposMudancaFullscreen();
      if (typeof fullscreenMediaQuery.addEventListener === "function") {
        fullscreenMediaQuery.addEventListener("change", onMediaChange);
      } else if (typeof fullscreenMediaQuery.addListener === "function") {
        fullscreenMediaQuery.addListener(onMediaChange);
      }
    }

    // Captura de baixíssima latência: pointerrawupdate (se suportado) + pointermove + pointerenter + pointerdown/up
    const optsPassivo = { capture: true, passive: true };
    if (typeof window !== "undefined" && "onpointerrawupdate" in window) {
      window.addEventListener("pointerrawupdate", processarEventoGlobal, optsPassivo);
    }
    window.addEventListener("pointermove", processarEventoGlobal, optsPassivo);
    window.addEventListener("pointerdown", processarEventoGlobal, optsPassivo);
    window.addEventListener("pointerup", processarEventoGlobal, optsPassivo);
    document.documentElement.addEventListener("pointerenter", processarEventoGlobal, optsPassivo);

    // Ocultação limpa ao sair da janela, cancelar ou perder foco
    const aoSair = () => {
      ponteiroDentroJanela = false;
      ocultarOverlay();
    };
    document.documentElement.addEventListener("pointerleave", aoSair, { passive: true });
    window.addEventListener("pointercancel", ocultarOverlay, { passive: true });
    window.addEventListener("blur", aoSair, { passive: true });

    // Sincronização imediata em todas as transições de tela cheia
    document.addEventListener("fullscreenchange", sincronizarAposMudancaFullscreen);
    document.addEventListener("webkitfullscreenchange", sincronizarAposMudancaFullscreen);
    window.addEventListener("ponto-trama:fullscreen-alterado", (e) => {
      fullscreenGtk = Boolean(e?.detail?.ativo);
      sincronizarAposMudancaFullscreen();
    });
    window.addEventListener("ponto-trama:mesa-config-alterada", () => {
      assinaturaVisualAtual = "";
      if (ponteiroDentroJanela && ultimoPonteiro.valido) {
        atualizarOverlay(
          ultimoPonteiro.x,
          ultimoPonteiro.y,
          ultimoPonteiro.pointerType,
          ultimoPonteiro.canvasId
        );
      }
    });
    window.addEventListener("resize", sincronizarAposMudancaFullscreen, { passive: true });
  }

  return {
    init,
    estaEmTelaCheia,
    notificarDispositivoNativo,
    resolverTipoPonteiro,
    normalizarPressao,
    normalizarEventoPonteiro,
    obterEventosCoalescidos,
    ehPalmaOuToqueBloqueado,
    ehMouseSinteticoDuplicado,
    definirContextoCanvas,
    limparContextoCanvas,
    overlayAtivoNoCanvas,
    estaVisivel: () => visivel,
    obterModoAtual: () => modoVisualAtual,
    // Exposto para testes unitários determinísticos
    _gerarMarkupCursor: gerarMarkupCursor
  };
})();

if (typeof window !== "undefined") {
  window.InputCursorPT = InputCursorPT;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = InputCursorPT;
}
