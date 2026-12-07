// ==========================================================================
// PONTO & TRAMA — EDITOR DE GRÁFICOS: RENDERIZADOR DE GRADE CANVAS & GEOMETRIA
// Extraído de editor-graficos.js para modularidade sem regressão.
// ==========================================================================

const EditorGraficosCanvas = (() => {
  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function pontosLinhaBresenham(x0, y0, x1, y1) {
    const pts = [];
    let dx = Math.abs(x1 - x0);
    let dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;
    let cx = x0;
    let cy = y0;
    while (true) {
      pts.push({ x: cx, y: cy });
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
    }
    return pts;
  }

  function pontosRetangulo(x0, y0, x1, y1, cheio) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
    const pts = [];
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (cheio || x === minX || x === maxX || y === minY || y === maxY) {
          pts.push({ x, y });
        }
      }
    }
    return pts;
  }

  function pontosElipse(x0, y0, x1, y1, cheio) {
    const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const rx = Math.max(0.5, (maxX - minX) / 2);
    const ry = Math.max(0.5, (maxY - minY) / 2);
    const pts = [];
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const nx = (x - cx) / (rx + 0.35);
        const ny = (y - cy) / (ry + 0.35);
        const d = nx * nx + ny * ny;
        if (cheio) {
          if (d <= 1.0) pts.push({ x, y });
        } else {
          const inX = rx > 1 ? (x - cx) / Math.max(0.1, rx - 0.65) : 99;
          const inY = ry > 1 ? (y - cy) / Math.max(0.1, ry - 0.65) : 99;
          if (d <= 1.0 && inX * inX + inY * inY >= 0.88) pts.push({ x, y });
        }
      }
    }
    return pts;
  }

  function normalizarSelecao(sel) {
    if (!sel) return null;
    return {
      x1: clamp(Math.min(sel.x1, sel.x2), 0, estado.largura - 1),
      y1: clamp(Math.min(sel.y1, sel.y2), 0, estado.altura - 1),
      x2: clamp(Math.max(sel.x1, sel.x2), 0, estado.largura - 1),
      y2: clamp(Math.max(sel.y1, sel.y2), 0, estado.altura - 1)
    };
  }



  function criarRenderizadorGrade(deps) {
    let rafId = null;
    let precisaRedesenhar = true;
    let resizeObserver = null;
    let wrapObservado = null;
    const {
      estado,
      impEstado,
      corContrasteTexto,
      carreiraParaY,
      yParaCarreira,
      obterSentidoCarreira
    } = deps;

    function agendarRedesenhoTransicao() {
      solicitarRedesenho();
      if (typeof requestAnimationFrame === "function") {
        requestAnimationFrame(() => solicitarRedesenho());
      }
      setTimeout(() => solicitarRedesenho(), 80);
    }

    function garantirObservadorPalco() {
      if (typeof ResizeObserver !== "function" || typeof document === "undefined") return;
      const wrap = document.getElementById("graf-palco-wrap");
      if (!wrap || wrap === wrapObservado) return;
      if (resizeObserver) resizeObserver.disconnect();
      wrapObservado = wrap;
      resizeObserver = new ResizeObserver(() => solicitarRedesenho());
      resizeObserver.observe(wrap);
    }

    if (typeof document !== "undefined") {
      document.addEventListener("fullscreenchange", agendarRedesenhoTransicao);
    }
    if (typeof window !== "undefined") {
      window.addEventListener("ponto-trama:fullscreen-alterado", agendarRedesenhoTransicao);
    }
    garantirObservadorPalco();

  function obterMetricasCelula() {
    const cw = estado.cellBasePx * estado.zoom * estado.proporcaoCelula;
    const ch = estado.cellBasePx * estado.zoom;
    return { cw, ch };
  }

  function ajustarZoomNaTela() {
    const wrap = document.getElementById("graf-palco-wrap");
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const dispW = Math.max(220, rect.width - 76);
    const dispH = Math.max(200, rect.height - 64);
    const zW = dispW / (estado.largura * estado.cellBasePx * estado.proporcaoCelula);
    const zH = dispH / (estado.altura * estado.cellBasePx);
    estado.zoom = clamp(Math.min(zW, zH, 2.2), 0.18, 4.0);

    const { cw, ch } = obterMetricasCelula();
    const gridW = estado.largura * cw;
    const gridH = estado.altura * ch;
    estado.panX = Math.max(38, Math.round((rect.width - gridW) / 2));
    estado.panY = Math.max(26, Math.round((rect.height - gridH) / 2));

    atualizarIndicadorZoom();
    solicitarRedesenho();
  }

  function atualizarIndicadorZoom() {
    const el = document.getElementById("graf-zoom-pct");
    if (el) el.textContent = `${Math.round(estado.zoom * 100)}%`;
  }

  function solicitarRedesenho() {
    precisaRedesenhar = true;
    if (rafId === null && typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(() => {
        rafId = null;
        if (precisaRedesenhar) {
          precisaRedesenhar = false;
          renderizarCanvas();
        }
      });
    }
  }

  function renderizarCanvas() {
    const { previaForma, celulaHover, ponteiroAtivo, hoverPenScreen } = deps.getRuntime();
    const canvas = document.getElementById("canvas-editor-graficos");
    const wrap = document.getElementById("graf-palco-wrap");
    if (!canvas || !wrap) return;
    garantirObservadorPalco();

    const rect = wrap.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.floor(rect.width * dpr);
    const targetH = Math.floor(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const { cw, ch } = obterMetricasCelula();
    const ox = estado.panX;
    const oy = estado.panY;
    const gridW = estado.largura * cw;
    const gridH = estado.altura * ch;

    // Culling de células visíveis (mantém 60fps mesmo em 200x200!)
    const startX = clamp(Math.floor(-ox / cw), 0, estado.largura - 1);
    const endX = clamp(Math.ceil((rect.width - ox) / cw), 0, estado.largura - 1);
    const startY = clamp(Math.floor(-oy / ch), 0, estado.altura - 1);
    const endY = clamp(Math.ceil((rect.height - oy) / ch), 0, estado.altura - 1);

    // 1. Pinta células visíveis
    for (let y = startY; y <= endY; y++) {
      const py = oy + y * ch;
      const baseRow = y * estado.largura;
      for (let x = startX; x <= endX; x++) {
        const corIdx = estado.celulas[baseRow + x] || 0;
        const itemPal = estado.paleta[corIdx] || estado.paleta[0];
        ctx.fillStyle = itemPal.hex;
        ctx.fillRect(ox + x * cw, py, cw + 0.4, ch + 0.4);
      }
    }

    // 2. Prévia ao vivo de forma (linha / retângulo / elipse)
    if (previaForma.length > 0 && estado.modo === "edicao") {
      const corPrev = estado.paleta[estado.corAtivaIdx]?.hex || "#1b2e5a";
      ctx.save();
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = corPrev;
      for (const p of previaForma) {
        const pts = [[p.x, p.y]];
        if (estado.simetriaH) pts.push([estado.largura - 1 - p.x, p.y]);
        if (estado.simetriaV) pts.push([p.x, estado.altura - 1 - p.y]);
        if (estado.simetriaH && estado.simetriaV) pts.push([estado.largura - 1 - p.x, estado.altura - 1 - p.y]);
        for (const [px, py] of pts) {
          if (px >= 0 && py >= 0 && px < estado.largura && py < estado.altura) {
            ctx.fillRect(ox + px * cw, oy + py * ch, cw, ch);
          }
        }
      }
      ctx.restore();
    }

    // 3. Símbolos de acessibilidade dentro das células (RF15 + RNF03)
    if (estado.mostrarSimbolos && cw >= 10 && ch >= 10) {
      ctx.save();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const fontSize = clamp(Math.floor(Math.min(cw, ch) * 0.56), 8, 22);
      ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
      for (let y = startY; y <= endY; y++) {
        const py = oy + y * ch + ch / 2;
        const baseRow = y * estado.largura;
        for (let x = startX; x <= endX; x++) {
          const corIdx = estado.celulas[baseRow + x] || 0;
          const itemPal = estado.paleta[corIdx];
          if (!itemPal || !itemPal.simbolo) continue;
          ctx.fillStyle = corContrasteTexto(itemPal.hex);
          ctx.fillText(itemPal.simbolo, ox + x * cw + cw / 2, py + 0.5);
        }
      }
      ctx.restore();
    }

    // 4. Linhas da grade & divisórias a cada 5 ou 10 pontos (RF05)
    if (estado.mostrarGrade && cw >= 4 && ch >= 4) {
      ctx.save();
      ctx.beginPath();
      ctx.strokeStyle = "rgba(15, 25, 55, 0.24)";
      ctx.lineWidth = 1;
      for (let x = startX; x <= endX + 1; x++) {
        const px = Math.round(ox + x * cw) + 0.5;
        ctx.moveTo(px, oy + startY * ch);
        ctx.lineTo(px, oy + (endY + 1) * ch);
      }
      for (let y = startY; y <= endY + 1; y++) {
        const py = Math.round(oy + y * ch) + 0.5;
        ctx.moveTo(ox + startX * cw, py);
        ctx.lineTo(ox + (endX + 1) * cw, py);
      }
      ctx.stroke();

      if (estado.divisoriaCada > 0) {
        const passo = estado.divisoriaCada;
        ctx.beginPath();
        ctx.strokeStyle = "rgba(15, 25, 55, 0.68)";
        ctx.lineWidth = 1.7;
        for (let x = 0; x <= estado.largura; x += passo) {
          if (x < startX || x > endX + 1) continue;
          const px = Math.round(ox + x * cw) + 0.5;
          ctx.moveTo(px, oy);
          ctx.lineTo(px, oy + gridH);
        }
        // Divisórias horizontais contadas a partir da base (Carreira 1 embaixo - RN01)
        for (let c = 0; c <= estado.altura; c += passo) {
          const y = estado.altura - c;
          if (y < startY || y > endY + 1) continue;
          const py = Math.round(oy + y * ch) + 0.5;
          ctx.moveTo(ox, py);
          ctx.lineTo(ox + gridW, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Eixos de simetria em tempo real (RF03)
    if (estado.modo === "edicao" && (estado.simetriaH || estado.simetriaV)) {
      ctx.save();
      ctx.strokeStyle = "#f59e0b";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      if (estado.simetriaH) {
        const mx = ox + gridW / 2;
        ctx.beginPath();
        ctx.moveTo(mx, oy - 6);
        ctx.lineTo(mx, oy + gridH + 6);
        ctx.stroke();
      }
      if (estado.simetriaV) {
        const my = oy + gridH / 2;
        ctx.beginPath();
        ctx.moveTo(ox - 6, my);
        ctx.lineTo(ox + gridW + 6, my);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Modo Execução: destaque de carreira ativa, esmaecimento e seta de direção (RF18 + RNF03)
    if (estado.modo === "execucao") {
      const activeY = carreiraParaY(estado.carreiraAtual);
      const activeTop = oy + activeY * ch;
      const activeBottom = activeTop + ch;

      ctx.save();
      // Carreiras futuras (acima da ativa)
      if (activeY > 0) {
        ctx.fillStyle = estado.altoContraste ? "rgba(0, 0, 0, 0.72)" : "rgba(6, 13, 38, 0.52)";
        ctx.fillRect(ox, oy, gridW, activeTop - oy);
      }
      // Carreiras concluídas (abaixo da ativa)
      if (activeY < estado.altura - 1) {
        ctx.fillStyle = estado.altoContraste ? "rgba(0, 0, 0, 0.55)" : "rgba(6, 13, 38, 0.34)";
        ctx.fillRect(ox, activeBottom, gridW, oy + gridH - activeBottom);
      }

      // Moldura brilhante na carreira ativa
      ctx.strokeStyle = estado.altoContraste ? "#ffff00" : "#5b87e8";
      ctx.lineWidth = estado.altoContraste ? 3.5 : 2.6;
      ctx.strokeRect(ox - 1, activeTop, gridW + 2, ch);

      // Seta de direção na lateral de início da carreira
      const sentido = obterSentidoCarreira(estado.carreiraAtual);
      const badgeW = 28;
      const badgeH = Math.max(20, Math.min(28, ch));
      const bx = sentido.codigo === "DE" ? ox + gridW + 8 : ox - badgeW - 8;
      const by = activeTop + (ch - badgeH) / 2;
      ctx.fillStyle = estado.altoContraste ? "#ffff00" : "#2c4a91";
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(bx, by, badgeW, badgeH, 6) : ctx.rect(bx, by, badgeW, badgeH);
      ctx.fill();
      ctx.fillStyle = estado.altoContraste ? "#000000" : "#ffffff";
      ctx.font = "900 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(sentido.seta, bx + badgeW / 2, by + badgeH / 2 + 0.5);
      ctx.restore();
    }

    // 6. Retângulo de seleção ativa (RF03)
    const sel = normalizarSelecao(estado.selecao);
    if (sel && estado.modo === "edicao") {
      ctx.save();
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.strokeRect(
        ox + sel.x1 * cw,
        oy + sel.y1 * ch,
        (sel.x2 - sel.x1 + 1) * cw,
        (sel.y2 - sel.y1 + 1) * ch
      );
      ctx.fillStyle = "rgba(56, 189, 248, 0.14)";
      ctx.fillRect(
        ox + sel.x1 * cw,
        oy + sel.y1 * ch,
        (sel.x2 - sel.x1 + 1) * cw,
        (sel.y2 - sel.y1 + 1) * ch
      );
      ctx.restore();
    }

    // 6b. Destaque da célula sob o cursor/caneta em hover (precisão 5080 LPI)
    if (estado.modo === "edicao" && celulaHover && !ponteiroAtivo) {
      ctx.save();
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 1.6;
      ctx.strokeRect(ox + celulaHover.x * cw + 0.5, oy + celulaHover.y * ch + 0.5, Math.max(2, cw - 1), Math.max(2, ch - 1));
      ctx.restore();
    }

    // 6c. Retículo de alto contraste da caneta em hover (evita duplicação quando overlay GPU está ativo)
    const overlayGpuAtivo =
      typeof window !== "undefined" && window.InputCursorPT?.overlayAtivoNoCanvas?.("canvas-editor-graficos");
    if (hoverPenScreen && !overlayGpuAtivo) {
      ctx.save();
      // Contorno escuro externo + cruz clara interna (visível em tema claro e escuro)
      ctx.strokeStyle = "rgba(4, 8, 20, 0.9)";
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(hoverPenScreen.x - 7, hoverPenScreen.y);
      ctx.lineTo(hoverPenScreen.x + 7, hoverPenScreen.y);
      ctx.moveTo(hoverPenScreen.x, hoverPenScreen.y - 7);
      ctx.lineTo(hoverPenScreen.x, hoverPenScreen.y + 7);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(hoverPenScreen.x - 6, hoverPenScreen.y);
      ctx.lineTo(hoverPenScreen.x + 6, hoverPenScreen.y);
      ctx.moveTo(hoverPenScreen.x, hoverPenScreen.y - 6);
      ctx.lineTo(hoverPenScreen.x, hoverPenScreen.y + 6);
      ctx.stroke();
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(hoverPenScreen.x, hoverPenScreen.y, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7. Moldura externa + Numeração de Carreiras (1 embaixo -> cima, RN01) e Colunas (RF05)
    ctx.save();
    ctx.strokeStyle = "rgba(252, 241, 208, 0.55)";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(ox, oy, gridW, gridH);

    const temaClaro =
      document.documentElement.getAttribute("data-tema-base") === "claro" ||
      document.documentElement.getAttribute("data-tema") === "claro";
    ctx.fillStyle = temaClaro ? "#16264d" : "rgba(252, 241, 208, 0.85)";
    const passoNumY = ch < 12 ? 5 : ch < 18 ? 2 : 1;
    const passoNumX = cw < 14 ? 5 : cw < 20 ? 2 : 1;
    ctx.font = "700 10.5px system-ui, sans-serif";
    ctx.textBaseline = "middle";

    // Numeração de carreiras (esquerda) — Carreira 1 na base!
    ctx.textAlign = "right";
    for (let y = startY; y <= endY; y++) {
      const carr = yParaCarreira(y);
      if (carr === 1 || carr === estado.altura || carr % passoNumY === 0 || (estado.modo === "execucao" && carr === estado.carreiraAtual)) {
        const isAtiva = estado.modo === "execucao" && carr === estado.carreiraAtual;
        ctx.fillStyle = isAtiva ? (estado.altoContraste ? "#ffff00" : "#7aa2f7") : temaClaro ? "#16264d" : "rgba(252, 241, 208, 0.8)";
        ctx.fillText(String(carr), ox - 6, oy + y * ch + ch / 2);
      }
    }

    // Numeração de colunas (embaixo)
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = temaClaro ? "#16264d" : "rgba(252, 241, 208, 0.8)";
    for (let x = startX; x <= endX; x++) {
      const col = x + 1;
      if (col === 1 || col === estado.largura || col % passoNumX === 0) {
        ctx.fillText(String(col), ox + x * cw + cw / 2, oy + gridH + 5);
      }
    }
    ctx.restore();
  }

  function clientParaCelula(clientX, clientY) {
    const canvas = document.getElementById("canvas-editor-graficos");
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { cw, ch } = obterMetricasCelula();
    const x = Math.floor((clientX - rect.left - estado.panX) / cw);
    const y = Math.floor((clientY - rect.top - estado.panY) / ch);
    if (x < 0 || y < 0 || x >= estado.largura || y >= estado.altura) return null;
    return { x, y };
  }

  function desenharPreviasImportador(srcCanvas, cropX, cropY, cropW, cropH, startX, startY, gridW, gridH, cols, rows) {
    // 1. Canvas de Calibração (Imagem original + máscara de Crop + Grid Overlay)
    const cCal = document.getElementById("canvas-graf-imp-calibrar");
    if (cCal) {
      const maxW = 460;
      const maxH = 340;
      const ratio = Math.min(maxW / srcCanvas.width, maxH / srcCanvas.height, 1);
      const dw = Math.round(srcCanvas.width * ratio);
      const dh = Math.round(srcCanvas.height * ratio);
      cCal.width = dw;
      cCal.height = dh;
      const ctx = cCal.getContext("2d");
      ctx.drawImage(srcCanvas, 0, 0, dw, dh);

      // Escurece área fora do recorte (Crop RF07)
      ctx.fillStyle = "rgba(1, 7, 54, 0.58)";
      const rx = cropX * ratio, ry = cropY * ratio, rw = cropW * ratio, rh = cropH * ratio;
      ctx.fillRect(0, 0, dw, ry);
      ctx.fillRect(0, ry + rh, dw, dh - (ry + rh));
      ctx.fillRect(0, ry, rx, rh);
      ctx.fillRect(rx + rw, ry, dw - (rx + rw), rh);

      // Malha virtual sobreposta (Grid Overlay RF08)
      const gx = startX * ratio, gy = startY * ratio, gw = gridW * ratio, gh = gridH * ratio;
      const cw = gw / cols, ch = gh / rows;
      ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = 0; c <= cols; c++) {
        const px = gx + c * cw;
        ctx.moveTo(px, gy);
        ctx.lineTo(px, gy + gh);
      }
      for (let r = 0; r <= rows; r++) {
        const py = gy + r * ch;
        ctx.moveTo(gx, py);
        ctx.lineTo(gx + gw, py);
      }
      ctx.stroke();

      // Borda da área útil
      ctx.strokeStyle = "#facc15";
      ctx.lineWidth = 2;
      ctx.strokeRect(rx, ry, rw, rh);
    }

    // 2. Canvas da Grade Extraída (Prévia em tempo real RF10)
    const cRes = document.getElementById("canvas-graf-imp-resultado");
    if (cRes && impEstado.celulasExtraidas) {
      const maxW = 460;
      const maxH = 340;
      const cellPx = Math.max(2, Math.floor(Math.min(maxW / cols, maxH / rows)));
      cRes.width = cols * cellPx;
      cRes.height = rows * cellPx;
      const ctx = cRes.getContext("2d");
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const pIdx = impEstado.celulasExtraidas[r * cols + c] || 0;
          ctx.fillStyle = impEstado.paletaExtraida[pIdx]?.hex || "#ffffff";
          ctx.fillRect(c * cellPx, r * cellPx, cellPx, cellPx);
        }
      }
      if (cellPx >= 5) {
        ctx.strokeStyle = "rgba(0,0,0,0.22)";
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        for (let c = 0; c <= cols; c++) { ctx.moveTo(c * cellPx, 0); ctx.lineTo(c * cellPx, rows * cellPx); }
        for (let r = 0; r <= rows; r++) { ctx.moveTo(0, r * cellPx); ctx.lineTo(cols * cellPx, r * cellPx); }
        ctx.stroke();
      }
    }
  }


    return {
      obterMetricasCelula,
      ajustarZoomNaTela,
      atualizarIndicadorZoom,
      solicitarRedesenho,
      renderizarCanvas,
      clientParaCelula,
      desenharPreviasImportador
    };
  }

  return {
    pontosLinhaBresenham,
    pontosRetangulo,
    pontosElipse,
    floodFill: function floodFillGrid(estado, startX, startY, novaCor) {
      const alvo = estado.celulas[startY * estado.largura + startX];
      if (alvo === novaCor) return false;
      const visitado = new Uint8Array(estado.largura * estado.altura);
      const filaX = new Int16Array(estado.largura * estado.altura);
      const filaY = new Int16Array(estado.largura * estado.altura);
      let ini = 0;
      let fim = 0;
      filaX[fim] = startX;
      filaY[fim] = startY;
      fim++;
      visitado[startY * estado.largura + startX] = 1;
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      while (ini < fim) {
        const cx = filaX[ini];
        const cy = filaY[ini];
        ini++;
        estado.celulas[cy * estado.largura + cx] = novaCor;
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx >= 0 && ny >= 0 && nx < estado.largura && ny < estado.altura) {
            const idx = ny * estado.largura + nx;
            if (!visitado[idx] && estado.celulas[idx] === alvo) {
              visitado[idx] = 1;
              filaX[fim] = nx;
              filaY[fim] = ny;
              fim++;
            }
          }
        }
      }
      return true;
    },
    normalizarSelecao,
    criarRenderizadorGrade
  };
})();
if (typeof window !== "undefined") {
  window.EditorGraficosCanvas = EditorGraficosCanvas;
}
