// ==========================================================================
// PONTO & TRAMA — A LOUSA: MOTOR DE CANVAS 2D, SÍMBOLOS, BORRACHA & EXPORTAÇÃO
// Extraído de lousa.js para modularidade sem regressão.
// ==========================================================================

const LousaCanvas = (() => {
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

  const SIMBOLOS_TRICO = [
    { id: "trico_meia", sigla: "m", nome: "Ponto Meia (Knit)", w: 24, h: 28, svg: `<path d="M0 -9 L0 9" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>` },
    { id: "trico_pt", sigla: "t", nome: "Ponto Tricô (Purl)", w: 24, h: 24, svg: `<path d="M-7.5 0 L7.5 0" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>` },
    { id: "trico_lacada", sigla: "laç", nome: "Laçada (YO)", w: 24, h: 24, svg: `<circle cx="0" cy="0" r="6" fill="none" stroke="currentColor" stroke-width="2.2"/>` },
    { id: "trico_2jm", sigla: "2jm", nome: "2 Juntos em Meia (K2tog)", w: 24, h: 28, svg: `<path d="M-7 8.5 L7 -8.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>` },
    { id: "trico_ssk", sigla: "ssk", nome: "Mate Simples (SSK)", w: 24, h: 28, svg: `<path d="M-7 -8.5 L7 8.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>` },
    { id: "trico_psf", sigla: "psf", nome: "Sem Fazer / Deslizar (Sl)", w: 24, h: 28, svg: `<path d="M-6.5 -8 L0 8 L6.5 -8" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>` },
    { id: "trico_borda", sigla: "p.b.", nome: "Ponto de Borda", w: 24, h: 24, svg: `<rect x="-6.5" y="-6.5" width="13" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.9"/><circle cx="0" cy="0" r="2.2" fill="currentColor"/>` }
  ];


  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function cloneJson(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function distPontoSegmento(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const l2 = vx * vx + vy * vy;
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    const t = clamp(((px - x1) * vx + (py - y1) * vy) / l2, 0, 1);
    return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
  }

  function criarMotorCanvas(deps) {
    const imageCache = new Map();
    const {
      obterDimensoesCelulaGrade,
      canvasToWorld: canvasToWorldDep,
      screenToWorld,
      worldToScreen,
      obterBoundsNode,
      calcularBoundsLista,
      calcularBoundsTodos,
      obterSelecionados,
      solicitarRender,
      gerarId,
      obterProjetoAtivoSafe,
      calcularResumoCores,
      invalidarRectCache
    } = deps;
    const toWorldCanvas = canvasToWorldDep || screenToWorld;

  function ehTemaClaroAtivo() {
    return typeof document !== "undefined" && document.documentElement?.dataset?.temaBase === "claro";
  }

  function desenharGrade(c, viewW, viewH) {
    const state = deps.getState();
    const mode = state.grid.mode;
    if (mode === "none") return;
    const { cw, ch } = obterDimensoesCelulaGrade();
    const z = state.camera.zoom;
    const stepX = cw * z;
    const stepY = ch * z;
    if (stepX < 8 || stepY < 8) return; // evita sobrecarga em zoom muito distante

    const startWorld = toWorldCanvas(0, 0);
    const firstX = Math.floor(startWorld.x / cw) * cw;
    const firstY = Math.floor(startWorld.y / ch) * ch;
    const endWorld = toWorldCanvas(viewW, viewH);
    const temaClaro = ehTemaClaroAtivo();

    c.save();
    if (mode === "dots") {
      c.fillStyle = temaClaro ? "rgba(22, 38, 77, 0.28)" : "rgba(247, 244, 235, 0.22)";
      const r = clamp(1.3 * Math.min(z, 1.4), 0.8, 2.2);
      for (let wx = firstX; wx <= endWorld.x; wx += cw) {
        const sx = wx * z + state.camera.x;
        for (let wy = firstY; wy <= endWorld.y; wy += ch) {
          const sy = wy * z + state.camera.y;
          c.fillRect(sx - r * 0.5, sy - r * 0.5, r, r);
        }
      }
    } else {
      if (mode === "gauge") {
        c.strokeStyle = temaClaro ? "rgba(42, 86, 189, 0.24)" : "rgba(122, 162, 247, 0.22)";
      } else {
        c.strokeStyle = temaClaro ? "rgba(22, 38, 77, 0.14)" : "rgba(247, 244, 235, 0.12)";
      }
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
      case "trico_meia":
        c.beginPath();
        c.moveTo(0, -11); c.lineTo(0, 11);
        c.stroke();
        break;
      case "trico_pt":
        c.beginPath();
        c.moveTo(-9, 0); c.lineTo(9, 0);
        c.stroke();
        break;
      case "trico_lacada":
        c.beginPath();
        c.arc(0, 0, 7.5, 0, Math.PI * 2);
        c.stroke();
        break;
      case "trico_2jm":
        c.beginPath();
        c.moveTo(-8, 10); c.lineTo(8, -10);
        c.stroke();
        break;
      case "trico_ssk":
        c.beginPath();
        c.moveTo(-8, -10); c.lineTo(8, 10);
        c.stroke();
        break;
      case "trico_psf":
        c.beginPath();
        c.moveTo(-8, -10); c.lineTo(0, 10); c.lineTo(8, -10);
        c.stroke();
        break;
      case "trico_borda":
        c.beginPath();
        c.rect(-8, -8, 16, 16);
        c.stroke();
        c.beginPath();
        c.arc(0, 0, 2.5, 0, Math.PI * 2);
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
        if (typeof window !== "undefined" && window.LousaPinceis?.desenharTraco) {
          window.LousaPinceis.desenharTraco(c, pts, {
            strokeWidth: n.styles?.strokeWidth || 4,
            color: n.styles?.color || "#f7f4eb",
            opacity: n.styles?.opacity ?? 1,
            penType: n.styles?.penType,
            penTexture: n.styles?.penTexture,
            pressureSensitive: Boolean(n.styles?.pressureSensitive && pts.some((p) => typeof p.p === "number")),
            dinamicaOpacidade: Boolean(n.styles?.dinamicaOpacidade)
          }, { temaClaro: ehTemaClaroAtivo() });
        } else if (typeof window !== "undefined" && window.MesaDigitalizadoraPT?.desenharTracoCompleto) {
          window.MesaDigitalizadoraPT.desenharTracoCompleto(c, pts, {
            strokeWidth: n.styles?.strokeWidth || 4,
            color: n.styles?.color || "#f7f4eb",
            opacity: n.styles?.opacity ?? 1,
            pressureSensitive: Boolean(n.styles?.pressureSensitive && pts.some((p) => typeof p.p === "number")),
            dinamicaOpacidade: Boolean(n.styles?.dinamicaOpacidade)
          });
        } else {
          const baseW = n.styles?.strokeWidth || 4;
          c.globalAlpha = n.styles?.opacity ?? 1;
          c.strokeStyle = n.styles?.color || "#f7f4eb";
          c.fillStyle = n.styles?.color || "#f7f4eb";
          c.lineCap = "round";
          c.lineJoin = "round";

          if (pts.length === 1) {
            const p0 = pts[0];
            const r = Math.max(0.8, (n.styles?.pressureSensitive && typeof p0.p === "number" ? baseW * (0.2 + 1.25 * p0.p) : baseW) / 2);
            c.beginPath();
            c.arc(p0.x, p0.y, r, 0, Math.PI * 2);
            c.fill();
          } else {
            c.lineWidth = baseW;
            c.beginPath();
            c.moveTo(pts[0].x, pts[0].y);
            for (let i = 1; i < pts.length - 1; i++) {
              const midX = (pts[i].x + pts[i + 1].x) / 2;
              const midY = (pts[i].y + pts[i + 1].y) / 2;
              c.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
            }
            c.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
            c.stroke();
          }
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
      const prevAlpha = c.globalAlpha;
      c.globalAlpha = clamp(n.styles?.opacity ?? 1, 0.1, 1);
      if (img.complete && img.naturalWidth > 0) {
        const cr = n.crop || { sx: 0, sy: 0, sw: img.naturalWidth, sh: img.naturalHeight };
        c.drawImage(img, cr.sx, cr.sy, cr.sw, cr.sh, 0, 0, w, h);
      } else {
        c.fillStyle = "rgba(247, 244, 235, 0.1)";
        c.fillRect(0, 0, w, h);
      }
      c.globalAlpha = prevAlpha;
    } else if (n.type === "swatch") {
      const hex = n.meta?.hex || n.styles?.color || "#ff7eb6";
      const ehCardFio = n.styles?.shape === "card" || Boolean(n.meta?.tex || n.meta?.agulha);
      const temaClaro = ehTemaClaroAtivo();
      c.fillStyle = temaClaro ? "rgba(255, 255, 255, 0.96)" : "rgba(11, 22, 68, 0.92)";
      c.strokeStyle = temaClaro ? "rgba(22, 38, 77, 0.25)" : "rgba(247, 244, 235, 0.28)";
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect ? c.roundRect(0, 0, w, h, 10) : c.rect(0, 0, w, h);
      c.fill();
      c.stroke();

      if (ehCardFio) {
        const corTexto = temaClaro ? "#16264d" : "#f7f4eb";
        const corSub = temaClaro ? "#233b72" : "#b7d0ff";
        const corMeta = temaClaro ? "rgba(22, 38, 77, 0.78)" : "rgba(247, 244, 235, 0.8)";
        c.fillStyle = hex;
        c.beginPath();
        c.arc(28, 32, 18, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = temaClaro ? "rgba(22, 38, 77, 0.28)" : "rgba(255, 255, 255, 0.35)";
        c.lineWidth = 1.2;
        c.stroke();

        const tx = 54;
        const maxTw = Math.max(40, w - tx - 10);
        c.textAlign = "left";
        c.textBaseline = "top";
        c.fillStyle = corTexto;
        c.font = "700 12px sans-serif";
        c.fillText(n.meta?.nome || "Fio", tx, 14, maxTw);

        c.fillStyle = corSub;
        c.font = "600 10.5px sans-serif";
        const linhaMarca = [n.meta?.marca, hex.toUpperCase()].filter(Boolean).join(" • ");
        c.fillText(linhaMarca, tx, 31, maxTw);

        c.fillStyle = corMeta;
        c.font = "600 10px sans-serif";
        const meta1 = [
          n.meta?.tex ? `TEX ${n.meta.tex}` : "",
          n.meta?.lote ? `Lote ${n.meta.lote}` : ""
        ].filter(Boolean).join("  |  ");
        if (meta1) c.fillText(meta1, 12, 62, w - 24);
        if (n.meta?.agulha) {
          c.fillText(`Agulha: ${n.meta.agulha}`, 12, 79, w - 24);
        }
      } else {
        c.fillStyle = hex;
        if (n.styles?.shape === "square") {
          c.fillRect(w / 2 - 24, 10, 48, 48);
        } else {
          c.beginPath();
          c.arc(w / 2, 34, 24, 0, Math.PI * 2);
          c.fill();
        }
        c.fillStyle = temaClaro ? "#16264d" : "#f7f4eb";
        c.font = "700 11px sans-serif";
        c.textAlign = "center";
        c.fillText(n.meta?.nome || "Fio", w / 2, 68, w - 10);
        c.fillStyle = temaClaro ? "#233b72" : "#b7d0ff";
        c.font = "600 10px monospace";
        c.fillText(hex.toUpperCase(), w / 2, 84, w - 10);
        if (n.meta?.marca || n.meta?.lote) {
          c.fillStyle = temaClaro ? "rgba(22, 38, 77, 0.72)" : "rgba(247,244,235,0.7)";
          c.font = "500 9.5px sans-serif";
          c.fillText(`${n.meta.marca || ""} ${n.meta.lote || ""}`.trim(), w / 2, 98, w - 10);
        }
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
    const { canvas, ctx, activeCanvas, dpr, selectedIds, smartGuides, interaction, hoverPenScreen, hoverEraserScreen, activeTool, toolOpts } = deps.getView();
    const state = deps.getState();
    if (!canvas || !ctx) return;
    const viewW = canvas.clientWidth;
    const viewH = canvas.clientHeight;
    if (viewW === 0 || viewH === 0) return;

    const targetW = Math.round(viewW * dpr);
    const targetH = Math.round(viewH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      if (activeCanvas && (activeCanvas.width !== targetW || activeCanvas.height !== targetH)) {
        activeCanvas.width = targetW;
        activeCanvas.height = targetH;
      }
      if (typeof invalidarRectCache === "function") invalidarRectCache();
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, viewW, viewH);

    // 0. Textura de fundo da Lousa (tile offscreen pré-gerado — 1 fillRect)
    if (typeof window !== "undefined" && window.LousaPinceis?.desenharTexturaFundo && state.backgroundTexture && state.backgroundTexture !== "liso") {
      window.LousaPinceis.desenharTexturaFundo(ctx, viewW, viewH, state.camera, state.backgroundTexture, ehTemaClaroAtivo());
    }

    // 1. Grade
    desenharGrade(ctx, viewW, viewH);

    // 2. Transformação da Câmera + Culling de Viewport (RNF02)
    ctx.save();
    ctx.translate(state.camera.x, state.camera.y);
    ctx.scale(state.camera.zoom, state.camera.zoom);

    const tl = toWorldCanvas(0, 0);
    const br = toWorldCanvas(viewW, viewH);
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

    const overlayGpuAtivo =
      typeof window !== "undefined" && window.InputCursorPT?.overlayAtivoNoCanvas?.("lousa-canvas");

    // 6. Cursor de precisão da caneta (Mesa Digitalizadora 5080 LPI — contraste duplo)
    if (!overlayGpuAtivo && hoverPenScreen && interaction?.mode !== "erase" && activeTool !== "eraser") {
      ctx.save();
      if (activeTool === "pen" || activeTool === "matrix") {
        const baseDiam = typeof window !== "undefined" && window.LousaPinceis?.calcularDiametroVisualCursor
          ? window.LousaPinceis.calcularDiametroVisualCursor(toolOpts.penType || (toolOpts.penHighlighter ? "highlighter" : "fineliner"), toolOpts.penWidth)
          : (toolOpts.penHighlighter ? Math.max(14, toolOpts.penWidth * 3) : toolOpts.penWidth);
        const r = Math.max(3, (baseDiam * state.camera.zoom) / 2);
        // Contorno escuro externo + anel claro interno (nunca some em tema claro ou escuro)
        ctx.strokeStyle = "rgba(4, 8, 20, 0.88)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(hoverPenScreen.x, hoverPenScreen.y, r + 0.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(hoverPenScreen.x, hoverPenScreen.y, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "rgba(4, 8, 20, 0.9)";
        ctx.beginPath();
        ctx.arc(hoverPenScreen.x, hoverPenScreen.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = toolOpts.penColor;
        ctx.beginPath();
        ctx.arc(hoverPenScreen.x, hoverPenScreen.y, 1.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Retículo duplo de alto contraste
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
        ctx.arc(hoverPenScreen.x, hoverPenScreen.y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 7. Cursor da Borracha (círculo do tamanho real da área apagada)
    const posBorracha = hoverEraserScreen || (interaction?.mode === "erase" ? hoverPenScreen : null);
    if (!overlayGpuAtivo && posBorracha && (activeTool === "eraser" || interaction?.mode === "erase")) {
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
    const state = deps.getState();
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
    const { canvas } = deps.getView();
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
    const { canvas, minimapCanvas, minimapCtx, selectedIds } = deps.getView();
    const state = deps.getState();
    if (!minimapCanvas || !minimapCtx || !canvas) return;
    const mw = minimapCanvas.width;
    const mh = minimapCanvas.height;
    const temaClaro = ehTemaClaroAtivo();
    minimapCtx.clearRect(0, 0, mw, mh);
    minimapCtx.fillStyle = temaClaro ? "#e8e0cf" : "#081034";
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
      minimapCtx.fillStyle = selectedIds.has(n.id)
        ? (temaClaro ? "#2a56bd" : "#f6c945")
        : (temaClaro ? "rgba(22, 38, 77, 0.45)" : "rgba(183, 208, 255, 0.55)");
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
    const state = deps.getState();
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
    const state = deps.getState();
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
        const def = SIMBOLOS_CROCHE.find((s) => s.id === n.symbolId) || SIMBOLOS_TRICO.find((s) => s.id === n.symbolId);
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
      } else if (n.type === "swatch") {
        const hex = n.meta?.hex || n.styles?.color || "#ff7eb6";
        const esc = (v) => String(v || "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
        parts.push(`<rect x="${n.x}" y="${n.y}" width="${n.width}" height="${n.height}" rx="10" fill="#0b1644" stroke="rgba(247,244,235,0.28)"/>`);
        parts.push(`<circle cx="${n.x + 28}" cy="${n.y + 32}" r="18" fill="${hex}"/>`);
        parts.push(`<text x="${n.x + 54}" y="${n.y + 26}" fill="#f7f4eb" font-size="12" font-weight="700" font-family="sans-serif">${esc(n.meta?.nome || "Fio")}</text>`);
        const sub = [n.meta?.marca, hex.toUpperCase()].filter(Boolean).join(" • ");
        parts.push(`<text x="${n.x + 54}" y="${n.y + 42}" fill="#b7d0ff" font-size="10.5" font-family="sans-serif">${esc(sub)}</text>`);
        const metaTxt = [n.meta?.tex ? `TEX ${n.meta.tex}` : "", n.meta?.lote ? `Lote ${n.meta.lote}` : "", n.meta?.agulha ? `Agulha: ${n.meta.agulha}` : ""].filter(Boolean).join(" | ");
        if (metaTxt) parts.push(`<text x="${n.x + 12}" y="${n.y + 74}" fill="#f7f4eb" font-size="10" font-family="sans-serif">${esc(metaTxt)}</text>`);
      }
    }
    parts.push("</svg>");
    baixarBlob(new Blob([parts.join("\n")], { type: "image/svg+xml;charset=utf-8" }), "ponto-e-trama-lousa.svg");
  }

  // Gera PDF 1.4 paginado (Página 1: Visão Geral da Lousa, Página 2: Detalhes & Legenda)
  function exportarPDF() {
    const state = deps.getState();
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
    const state = deps.getState();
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


    return {
      desenharGrade,
      desenharSimboloCrocheCanvas,
      desenharNode,
      renderizarCanvas,
      desenharCaixaSelecao,
      desenharCaixaSelecaoGrupo,
      renderizarMinimap,
      mundoParaLocalNode,
      localParaMundoNode,
      tracoTocaCirculo,
      dividirTracoPelaBorracha,
      apagarCelulasMatriz,
      executarExportacao
    };
  }

  return { SIMBOLOS_CROCHE, SIMBOLOS_TRICO, criarMotorCanvas };
})();
if (typeof window !== "undefined") {
  window.LousaCanvas = LousaCanvas;
}
