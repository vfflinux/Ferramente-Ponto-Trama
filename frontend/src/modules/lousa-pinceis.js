// ==========================================================================
// PONTO & TRAMA — A LOUSA: MOTOR DE CANETAS E TEXTURAS PRÉ-GERADAS (60 FPS)
// Perfis realistas (Técnica, Lápis, Marca-Texto, Caligráfica, Aquarela, Giz)
// + Carimbos e padrões offscreen pré-gerados com PRNG determinístico.
// Zero dependências externas — compatível com Web, Ubuntu (.deb) e Android (.apk).
// ==========================================================================

const LousaPinceis = (() => {
  const PEN_PRESETS = [
    {
      id: "fineliner",
      nome: "Caneta Técnica",
      curto: "Técnica",
      desc: "Traço sólido, nítido e uniforme — ideal para escrita e esquemas",
      defaultTexture: "smooth",
      defaultWidth: 3,
      defaultOpacity: 1,
      widthMult: 1,
      pressureWidthMin: 0.88,
      pressureWidthMax: 1.12,
      pressureAlphaMin: 1,
      pressureAlphaMax: 1,
      usePressure: true,
      blendModeLight: "source-over",
      blendModeDark: "source-over"
    },
    {
      id: "pencil",
      nome: "Lápis Grafite",
      curto: "Lápis",
      desc: "Granulação sutil, espessura e opacidade sensíveis à pressão",
      defaultTexture: "graphite",
      defaultWidth: 4,
      defaultOpacity: 0.88,
      widthMult: 1.05,
      pressureWidthMin: 0.42,
      pressureWidthMax: 1.18,
      pressureAlphaMin: 0.28,
      pressureAlphaMax: 0.96,
      usePressure: true,
      blendModeLight: "source-over",
      blendModeDark: "source-over"
    },
    {
      id: "highlighter",
      nome: "Marca-Texto",
      curto: "Marca-texto",
      desc: "Ponta larga chanfrada e semitransparente que preserva o conteúdo abaixo",
      defaultTexture: "smooth",
      defaultWidth: 6,
      defaultOpacity: 0.36,
      widthMult: 3.2,
      pressureWidthMin: 0.96,
      pressureWidthMax: 1.04,
      pressureAlphaMin: 1,
      pressureAlphaMax: 1,
      usePressure: false,
      nibAngleDeg: 22,
      blendModeLight: "multiply",
      blendModeDark: "source-over"
    },
    {
      id: "calligraphy",
      nome: "Caneta Caligráfica",
      curto: "Caligráfica",
      desc: "Ponta inclinada elíptica que varia a largura conforme direção e pressão",
      defaultTexture: "smooth",
      defaultWidth: 7,
      defaultOpacity: 0.98,
      widthMult: 1.35,
      pressureWidthMin: 0.55,
      pressureWidthMax: 1.35,
      pressureAlphaMin: 0.92,
      pressureAlphaMax: 1,
      usePressure: true,
      nibAngleDeg: 38,
      nibThinRatio: 0.24,
      blendModeLight: "source-over",
      blendModeDark: "source-over"
    },
    {
      id: "watercolor",
      nome: "Pincel / Aquarela",
      curto: "Aquarela",
      desc: "Bordas macias, mistura suave e variação orgânica pela pressão e velocidade",
      defaultTexture: "rough_paper",
      defaultWidth: 10,
      defaultOpacity: 0.52,
      widthMult: 1.7,
      pressureWidthMin: 0.45,
      pressureWidthMax: 1.55,
      pressureAlphaMin: 0.35,
      pressureAlphaMax: 0.92,
      usePressure: true,
      blendModeLight: "multiply",
      blendModeDark: "source-over"
    },
    {
      id: "chalk",
      nome: "Giz / Carvão",
      curto: "Giz/Carvão",
      desc: "Traço poroso e seco com falhas orgânicas nas bordas",
      defaultTexture: "charcoal",
      defaultWidth: 9,
      defaultOpacity: 0.85,
      widthMult: 1.6,
      pressureWidthMin: 0.65,
      pressureWidthMax: 1.35,
      pressureAlphaMin: 0.45,
      pressureAlphaMax: 1,
      usePressure: true,
      blendModeLight: "source-over",
      blendModeDark: "source-over"
    }
  ];

  const STROKE_TEXTURES = [
    { id: "smooth", nome: "Liso" },
    { id: "graphite", nome: "Grafite" },
    { id: "rough_paper", nome: "Papel Rugoso" },
    { id: "charcoal", nome: "Carvão" }
  ];

  const BG_TEXTURES = [
    { id: "liso", nome: "Fundo Liso" },
    { id: "algodao", nome: "Papel Algodão" },
    { id: "kraft", nome: "Papel Kraft" },
    { id: "linho", nome: "Trama Linho" }
  ];

  const PRESET_MAP = new Map(PEN_PRESETS.map((p) => [p.id, p]));
  const TEXTURE_IDS = new Set(STROKE_TEXTURES.map((t) => t.id));
  const BG_TEXTURE_IDS = new Set(BG_TEXTURES.map((t) => t.id));

  // Caches offscreen pré-gerados (zero alocação por pointermove)
  const strokeMaskCache = new Map(); // textureId -> HTMLCanvasElement (64x64)
  const tintedStampCache = new Map(); // `${presetId}|${textureId}|${color}` -> HTMLCanvasElement (64x64)
  const MAX_STAMP_CACHE = 48;
  const bgTileCache = new Map(); // `${bgId}|${temaClaro ? 'L' : 'D'}` -> HTMLCanvasElement (128x128)
  let offscreenStrokeCanvas = null;
  let offscreenStrokeCtx = null;
  let prewarmed = false;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  // PRNG determinístico rápido (Mulberry32) para texturas 100% estáveis no pan/zoom
  function criarPrng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // Hash determinístico leve para micro-variação de giz/lápis sem tremor
  function hashDeterministico(i, salt = 0) {
    let x = ((i + 1) * 374761393 + salt * 668265263) | 0;
    x = Math.imul(x ^ (x >>> 13), 1274126177);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }

  function criarOffscreenCanvas(w, h) {
    if (typeof document === "undefined") return null;
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }

  function obterPreset(penType) {
    return PRESET_MAP.get(penType) || PRESET_MAP.get("fineliner");
  }

  function resolverPenTypeDeNode(styles) {
    if (styles?.penType && PRESET_MAP.has(styles.penType)) return styles.penType;
    if (styles && (styles.opacity ?? 1) < 0.5 && !styles.pressureSensitive) return "highlighter";
    return "fineliner";
  }

  function resolverTexturaDeNode(styles, preset) {
    if (styles?.penTexture && TEXTURE_IDS.has(styles.penTexture)) return styles.penTexture;
    return (preset || obterPreset(resolverPenTypeDeNode(styles))).defaultTexture;
  }

  function calcularDiametroVisualCursor(penType, penWidth) {
    const preset = obterPreset(penType);
    const base = Math.max(1, Number(penWidth) || 4);
    if (preset.id === "highlighter") return Math.max(14, base * preset.widthMult);
    return Math.max(3, base * preset.widthMult);
  }

  function calcularLarguraComPreset(baseWidth, pressure, preset, pressureSensitive = true) {
    const base = Math.max(0.8, Number(baseWidth) || 4);
    if (!pressureSensitive || !preset.usePressure) return base;
    const p = clamp(Number.isFinite(pressure) ? pressure : 0.5, 0.05, 1);
    const fator = preset.pressureWidthMin + (preset.pressureWidthMax - preset.pressureWidthMin) * p;
    return Math.max(0.75, base * fator);
  }

  function calcularOpacidadeComPreset(baseOpacity, pressure, preset, dinamicaOpacidade = false) {
    const op = clamp(Number.isFinite(baseOpacity) ? baseOpacity : 1, 0.04, 1);
    const usarDin = dinamicaOpacidade || preset.pressureAlphaMin < 0.99;
    if (!usarDin) return op;
    const p = clamp(Number.isFinite(pressure) ? pressure : 0.5, 0.05, 1);
    const minA = dinamicaOpacidade ? Math.min(preset.pressureAlphaMin, 0.35) : preset.pressureAlphaMin;
    const maxA = preset.pressureAlphaMax;
    return clamp(op * (minA + (maxA - minA) * p), 0.05, 1);
  }

  /**
   * Calcula a largura instantânea da pena caligráfica em função da direção do
   * movimento (dx, dy) em relação ao ângulo da ponta chanfrada.
   */
  function calcularLarguraCaligrafica(baseWidth, dx, dy, pressure, preset, pressureSensitive = true) {
    const w = calcularLarguraComPreset(baseWidth, pressure, preset, pressureSensitive);
    const nibRad = ((preset.nibAngleDeg || 38) * Math.PI) / 180;
    const dirRad = Math.atan2(dy, dx);
    const sinComp = Math.abs(Math.sin(dirRad - nibRad));
    const thinRatio = preset.nibThinRatio || 0.24;
    return Math.max(0.75, w * (thinRatio + (1 - thinRatio) * sinComp));
  }

  // --------------------------------------------------------------------------
  // PRÉ-GERAÇÃO DE CARIMBOS DE TEXTURA (OFFSCREEN 64x64)
  // --------------------------------------------------------------------------

  function gerarMascaraCarimbo(presetId, textureId) {
    const key = `${presetId}|${textureId}`;
    if (strokeMaskCache.has(key)) return strokeMaskCache.get(key);
    const size = 64;
    const c = criarOffscreenCanvas(size, size);
    if (!c) return null;
    const ctx = c.getContext("2d");
    const img = ctx.createImageData(size, size);
    const data = img.data;
    const half = size / 2;
    const seed =
      (presetId.charCodeAt(0) * 131 + textureId.charCodeAt(0) * 977 + textureId.length * 53) >>> 0;
    const rand = criarPrng(seed);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5 - half) / half;
        const dy = (y + 0.5 - half) / half;
        const dist = Math.hypot(dx, dy);
        if (dist > 1) continue;

        // Perfil radial base por tipo de caneta
        let radial = 1;
        if (presetId === "watercolor") {
          // Aquarela: centro macio, borda sutilmente pigmentada ("wet edge") e queda suave
          const edge = Math.exp(-Math.pow((dist - 0.72) / 0.22, 2)) * 0.24;
          radial = clamp((1 - Math.pow(dist, 1.85)) * 0.78 + edge, 0, 1);
        } else if (presetId === "pencil") {
          radial = clamp(1 - Math.pow(dist, 2.2), 0, 1);
        } else if (presetId === "chalk") {
          radial = clamp(1 - Math.pow(dist, 1.6), 0, 1);
        } else {
          // Sólido com anti-aliasing na borda
          radial = dist < 0.86 ? 1 : clamp((1 - dist) / 0.14, 0, 1);
        }

        // Modulação pela textura escolhida
        let grain = 1;
        const n1 = rand();
        const n2 = Math.sin(x * 0.65 + y * 0.45) * 0.5 + 0.5;
        if (textureId === "graphite") {
          grain = n1 > 0.28 ? 0.45 + 0.55 * n1 : 0.12 * n1;
          grain *= 0.78 + 0.22 * n2;
        } else if (textureId === "rough_paper") {
          const ridge = (Math.sin(x * 0.52) * Math.cos(y * 0.52) + 1) * 0.5;
          grain = 0.42 + 0.42 * ridge + 0.28 * n1;
        } else if (textureId === "charcoal") {
          // Poroso e seco com falhas acentuadas nas bordas
          const limiar = 0.24 + dist * 0.46;
          grain = n1 > limiar ? clamp((n1 - limiar) / (1 - limiar) * 1.35, 0, 1) : 0;
        }

        const alpha = clamp(radial * grain, 0, 1);
        const idx = (y * size + x) * 4;
        data[idx] = 255;
        data[idx + 1] = 255;
        data[idx + 2] = 255;
        data[idx + 3] = Math.round(alpha * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    strokeMaskCache.set(key, c);
    return c;
  }

  function obterCarimboColorido(presetId, textureId, color) {
    const key = `${presetId}|${textureId}|${color}`;
    if (tintedStampCache.has(key)) return tintedStampCache.get(key);
    const mask = gerarMascaraCarimbo(presetId, textureId);
    if (!mask) return null;

    const c = criarOffscreenCanvas(mask.width, mask.height);
    if (!c) return null;
    const ctx = c.getContext("2d");
    ctx.drawImage(mask, 0, 0);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, c.width, c.height);

    if (tintedStampCache.size >= MAX_STAMP_CACHE) {
      const oldestKey = tintedStampCache.keys().next().value;
      tintedStampCache.delete(oldestKey);
    }
    tintedStampCache.set(key, c);
    return c;
  }

  // --------------------------------------------------------------------------
  // PRÉ-GERAÇÃO DE TEXTURAS DE FUNDO DA LOUSA (OFFSCREEN 128x128)
  // --------------------------------------------------------------------------

  function obterTileFundo(bgId, temaClaro) {
    if (!bgId || bgId === "liso" || !BG_TEXTURE_IDS.has(bgId)) return null;
    const key = `${bgId}|${temaClaro ? "L" : "D"}`;
    if (bgTileCache.has(key)) return bgTileCache.get(key);

    const size = 128;
    const c = criarOffscreenCanvas(size, size);
    if (!c) return null;
    const ctx = c.getContext("2d");
    const rand = criarPrng((bgId.charCodeAt(0) * 199 + (temaClaro ? 17 : 71)) >>> 0);

    if (bgId === "kraft") {
      // Tom quente sutil sobre o fundo atual + fibras orgânicas
      ctx.fillStyle = temaClaro ? "rgba(186, 146, 98, 0.16)" : "rgba(168, 124, 76, 0.08)";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < 420; i++) {
        const x = rand() * size;
        const y = rand() * size;
        const len = 1.5 + rand() * 5.5;
        const ang = rand() * Math.PI * 2;
        ctx.strokeStyle = rand() > 0.5
          ? (temaClaro ? "rgba(110, 76, 38, 0.09)" : "rgba(235, 198, 145, 0.06)")
          : (temaClaro ? "rgba(255, 245, 224, 0.14)" : "rgba(40, 26, 14, 0.12)");
        ctx.lineWidth = 0.7 + rand() * 0.6;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
        ctx.stroke();
      }
    } else if (bgId === "algodao") {
      // Granulação fina de papel algodão prensado a frio
      const img = ctx.createImageData(size, size);
      const d = img.data;
      for (let i = 0; i < size * size; i++) {
        const n = rand();
        const idx = i * 4;
        if (n > 0.58) {
          d[idx] = temaClaro ? 130 : 247;
          d[idx + 1] = temaClaro ? 122 : 241;
          d[idx + 2] = temaClaro ? 108 : 222;
          d[idx + 3] = Math.round((n - 0.58) * (temaClaro ? 28 : 18));
        } else if (n < 0.2) {
          d[idx] = temaClaro ? 255 : 5;
          d[idx + 1] = temaClaro ? 252 : 10;
          d[idx + 2] = temaClaro ? 245 : 28;
          d[idx + 3] = Math.round((0.2 - n) * (temaClaro ? 35 : 22));
        }
      }
      ctx.putImageData(img, 0, 0);
    } else if (bgId === "linho") {
      // Trama cruzada sutil de tecido linho (identidade artesanal Ponto & Trama)
      ctx.strokeStyle = temaClaro ? "rgba(22, 38, 77, 0.055)" : "rgba(252, 241, 208, 0.045)";
      ctx.lineWidth = 1;
      for (let y = 0; y < size; y += 6) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(size, y + 0.5);
        ctx.stroke();
      }
      ctx.strokeStyle = temaClaro ? "rgba(22, 38, 77, 0.04)" : "rgba(252, 241, 208, 0.032)";
      for (let x = 0; x < size; x += 6) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, size);
        ctx.stroke();
      }
      // Pequenos nós de fio
      ctx.fillStyle = temaClaro ? "rgba(22, 38, 77, 0.05)" : "rgba(252, 241, 208, 0.045)";
      for (let i = 0; i < 65; i++) {
        ctx.fillRect(Math.floor(rand() * size), Math.floor(rand() * size), 2, 1);
      }
    }

    bgTileCache.set(key, c);
    return c;
  }

  function preaquecerTexturas() {
    if (prewarmed || typeof document === "undefined") return;
    prewarmed = true;
    // Pré-gera todas as máscaras base na inicialização (custo único < 4ms)
    gerarMascaraCarimbo("pencil", "graphite");
    gerarMascaraCarimbo("watercolor", "rough_paper");
    gerarMascaraCarimbo("chalk", "charcoal");
    gerarMascaraCarimbo("fineliner", "graphite");
    gerarMascaraCarimbo("fineliner", "rough_paper");
    gerarMascaraCarimbo("fineliner", "charcoal");
  }

  function desenharTexturaFundo(ctx, viewW, viewH, camera, bgId, temaClaro) {
    if (!ctx || !bgId || bgId === "liso") return;
    const tile = obterTileFundo(bgId, temaClaro);
    if (!tile) return;
    const pat = ctx.createPattern(tile, "repeat");
    if (!pat) return;
    ctx.save();
    const ox = ((camera?.x || 0) % tile.width + tile.width) % tile.width;
    const oy = ((camera?.y || 0) % tile.height + tile.height) % tile.height;
    ctx.translate(ox - tile.width, oy - tile.height);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, viewW + tile.width * 2, viewH + tile.height * 2);
    ctx.restore();
  }

  // --------------------------------------------------------------------------
  // RENDERIZAÇÃO DOS 6 PERFIS DE CANETA + TEXTURAS
  // --------------------------------------------------------------------------

  function usaCarimboTexturizado(presetId, textureId) {
    return (
      presetId === "pencil" ||
      presetId === "watercolor" ||
      presetId === "chalk" ||
      (textureId && textureId !== "smooth")
    );
  }

  /**
   * Renderiza traço com carimbos offscreen pré-gerados ao longo dos segmentos
   * (usado por Lápis Grafite, Aquarela, Giz/Carvão ou qualquer caneta com textura).
   */
  function desenharComCarimbos(ctx, pts, opts, preset, textureId, idxInicio = 0) {
    const stamp = obterCarimboColorido(preset.id, textureId, opts.color || "#f7f4eb");
    if (!stamp) return false;

    const baseWidth = opts.strokeWidth || 4;
    const baseOpacity = opts.opacity ?? preset.defaultOpacity;
    const pressureSensitive = Boolean(opts.pressureSensitive && preset.usePressure);
    const dinamicaOpacidade = Boolean(opts.dinamicaOpacidade);

    // Espaçamento adaptativo por tipo de pincel (equilibra fidelidade e 60fps)
    const spacingRatio =
      preset.id === "watercolor" ? 0.24 : preset.id === "chalk" ? 0.22 : preset.id === "pencil" ? 0.28 : 0.25;
    const alphaPerStamp =
      preset.id === "watercolor" ? 0.22 : preset.id === "pencil" ? 0.58 : preset.id === "chalk" ? 0.72 : 0.78;
    const jitterFactor =
      preset.id === "chalk" ? 0.16 : textureId === "charcoal" ? 0.12 : preset.id === "pencil" ? 0.04 : 0;

    if (pts.length === 1 && idxInicio === 0) {
      const p0 = pts[0];
      const w = calcularLarguraComPreset(baseWidth, p0.p, preset, pressureSensitive);
      const a = calcularOpacidadeComPreset(baseOpacity, p0.p, preset, dinamicaOpacidade);
      ctx.globalAlpha = clamp(a * (preset.id === "watercolor" ? 0.55 : 0.9), 0.05, 1);
      ctx.drawImage(stamp, p0.x - w * 0.5, p0.y - w * 0.5, w, w);
      return true;
    }

    const start = Math.max(1, idxInicio);
    for (let i = start; i < pts.length; i++) {
      const aPt = pts[i - 1];
      const bPt = pts[i];
      const dx = bPt.x - aPt.x;
      const dy = bPt.y - aPt.y;
      const dist = Math.hypot(dx, dy);
      const pMid = ((aPt.p ?? 0.5) + (bPt.p ?? 0.5)) * 0.5;
      const wAvg = calcularLarguraComPreset(baseWidth, pMid, preset, pressureSensitive);
      const step = Math.max(0.85, wAvg * spacingRatio);
      const steps = Math.max(1, Math.min(80, Math.ceil(dist / step)));

      for (let s = 0; s < steps; s++) {
        const t = steps === 1 ? 1 : s / steps;
        const x = aPt.x + dx * t;
        const y = aPt.y + dy * t;
        const p = (aPt.p ?? 0.5) + ((bPt.p ?? 0.5) - (aPt.p ?? 0.5)) * t;
        const w = calcularLarguraComPreset(baseWidth, p, preset, pressureSensitive);
        const alpha = calcularOpacidadeComPreset(baseOpacity, p, preset, dinamicaOpacidade) * alphaPerStamp;
        ctx.globalAlpha = clamp(alpha, 0.03, 1);

        let jx = 0;
        let jy = 0;
        if (jitterFactor > 0) {
          const h1 = hashDeterministico(i * 97 + s, 1) - 0.5;
          const h2 = hashDeterministico(i * 97 + s, 2) - 0.5;
          jx = h1 * w * jitterFactor;
          jy = h2 * w * jitterFactor;
        }
        ctx.drawImage(stamp, x + jx - w * 0.5, y + jy - w * 0.5, w, w);
      }
    }
    return true;
  }

  /**
   * Renderiza Caneta Caligráfica / Pena (ponta inclinada elíptica que varia
   * conforme direção do traço e pressão).
   */
  function desenharCaligrafica(ctx, pts, opts, preset, idxInicio = 0) {
    const baseWidth = opts.strokeWidth || 7;
    const baseOpacity = opts.opacity ?? 0.98;
    const pressureSensitive = Boolean(opts.pressureSensitive && preset.usePressure);
    const dinamicaOpacidade = Boolean(opts.dinamicaOpacidade);
    const nibRad = ((preset.nibAngleDeg || 38) * Math.PI) / 180;
    const thinRatio = preset.nibThinRatio || 0.24;

    ctx.fillStyle = opts.color || "#f7f4eb";
    ctx.strokeStyle = opts.color || "#f7f4eb";

    if (pts.length === 1 && idxInicio === 0) {
      const p0 = pts[0];
      const w = calcularLarguraComPreset(baseWidth, p0.p, preset, pressureSensitive);
      ctx.globalAlpha = calcularOpacidadeComPreset(baseOpacity, p0.p, preset, dinamicaOpacidade);
      ctx.save();
      ctx.translate(p0.x, p0.y);
      ctx.rotate(nibRad);
      ctx.beginPath();
      ctx.ellipse(0, 0, w * 0.5, Math.max(0.6, w * 0.5 * thinRatio), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const start = Math.max(1, idxInicio);
    const cosN = Math.cos(nibRad);
    const sinN = Math.sin(nibRad);

    for (let i = start; i < pts.length; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const w0 = calcularLarguraComPreset(baseWidth, p0.p, preset, pressureSensitive) * 0.5;
      const w1 = calcularLarguraComPreset(baseWidth, p1.p, preset, pressureSensitive) * 0.5;
      const pAvg = ((p0.p ?? 0.5) + (p1.p ?? 0.5)) * 0.5;
      ctx.globalAlpha = calcularOpacidadeComPreset(baseOpacity, pAvg, preset, dinamicaOpacidade);

      // Fita de pena chanfrada (paralelogramo exato da ponta inclinada entre p0 e p1)
      const ox0 = cosN * w0;
      const oy0 = sinN * w0;
      const ox1 = cosN * w1;
      const oy1 = sinN * w1;

      ctx.beginPath();
      ctx.moveTo(p0.x - ox0, p0.y - oy0);
      ctx.lineTo(p0.x + ox0, p0.y + oy0);
      ctx.lineTo(p1.x + ox1, p1.y + oy1);
      ctx.lineTo(p1.x - ox1, p1.y - oy1);
      ctx.closePath();
      ctx.fill();

      // Fecha junções com elipse fina da pena para eliminar micro-fendas em curvas fechadas
      ctx.save();
      ctx.translate(p1.x, p1.y);
      ctx.rotate(nibRad);
      ctx.beginPath();
      ctx.ellipse(0, 0, w1, Math.max(0.55, w1 * thinRatio), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /**
   * Renderiza Marca-Texto chanfrado em camada uniforme (sem escurecer junções)
   * usando multiply no tema claro para nunca cobrir o texto abaixo.
   */
  function desenharMarcaTexto(ctx, pts, opts, preset, temaClaro) {
    const baseWidth = opts.strokeWidth || 18;
    const baseOpacity = opts.opacity ?? preset.defaultOpacity;
    const prevComp = ctx.globalCompositeOperation;
    ctx.globalCompositeOperation = temaClaro ? preset.blendModeLight : preset.blendModeDark;
    ctx.strokeStyle = opts.color || "#f6c945";
    ctx.fillStyle = opts.color || "#f6c945";
    ctx.globalAlpha = clamp(baseOpacity, 0.12, 0.65);
    ctx.lineWidth = baseWidth;
    ctx.lineCap = "butt";
    ctx.lineJoin = "round";

    if (pts.length === 1) {
      const nibRad = ((preset.nibAngleDeg || 22) * Math.PI) / 180;
      ctx.save();
      ctx.translate(pts[0].x, pts[0].y);
      ctx.rotate(nibRad);
      ctx.fillRect(-baseWidth * 0.5, -baseWidth * 0.22, baseWidth, baseWidth * 0.44);
      ctx.restore();
      ctx.globalCompositeOperation = prevComp;
      return;
    }

    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const midX = (pts[i].x + pts[i + 1].x) * 0.5;
      const midY = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
    ctx.stroke();
    ctx.globalCompositeOperation = prevComp;
  }

  /**
   * Renderiza um traço completo (usado em lousa-canvas.js, exportação e
   * fallback de traços translúcidos no activeCanvas).
   */
  function desenharTraco(ctx, pts, styles = {}, extra = {}) {
    if (!ctx || !Array.isArray(pts) || pts.length === 0) return;
    preaquecerTexturas();

    const penType = resolverPenTypeDeNode(styles);
    const preset = obterPreset(penType);
    const textureId = resolverTexturaDeNode(styles, preset);
    const temaClaro = Boolean(extra.temaClaro);

    ctx.save();

    if (penType === "highlighter") {
      desenharMarcaTexto(ctx, pts, styles, preset, temaClaro);
      ctx.restore();
      return;
    }

    if (penType === "calligraphy" && textureId === "smooth") {
      desenharCaligrafica(ctx, pts, styles, preset, 0);
      ctx.restore();
      return;
    }

    if (usaCarimboTexturizado(penType, textureId)) {
      if (penType === "watercolor" && temaClaro) {
        ctx.globalCompositeOperation = preset.blendModeLight;
      }
      if (desenharComCarimbos(ctx, pts, styles, preset, textureId, 0)) {
        ctx.restore();
        return;
      }
    }

    // Caneta Técnica (Fineliner) lisa — delega ao motor Bézier C1 suave de alta nitidez
    const baseWidth = styles.strokeWidth || 4;
    const baseOpacity = styles.opacity ?? 1;
    const pressureSensitive = Boolean(styles.pressureSensitive && preset.usePressure);
    const dinamicaOpacidade = Boolean(styles.dinamicaOpacidade);

    ctx.strokeStyle = styles.color || "#f7f4eb";
    ctx.fillStyle = styles.color || "#f7f4eb";
    ctx.globalAlpha = baseOpacity;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (pts.length === 1) {
      const r = calcularLarguraComPreset(baseWidth, pts[0].p, preset, pressureSensitive) * 0.5;
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
      ctx.fill();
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

    // Segmentos Bézier com variação controlada pela curva da Fineliner
    const pIni = ((pts[0].p ?? 0.5) + (pts[1].p ?? 0.5)) * 0.5;
    ctx.lineWidth = calcularLarguraComPreset(baseWidth, pIni, preset, pressureSensitive);
    if (dinamicaOpacidade) ctx.globalAlpha = calcularOpacidadeComPreset(baseOpacity, pIni, preset, true);
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo((pts[0].x + pts[1].x) * 0.5, (pts[0].y + pts[1].y) * 0.5);
    ctx.stroke();

    for (let i = 1; i < pts.length - 1; i++) {
      const p0 = pts[i - 1];
      const p1 = pts[i];
      const p2 = pts[i + 1];
      const mid1X = (p0.x + p1.x) * 0.5;
      const mid1Y = (p0.y + p1.y) * 0.5;
      const mid2X = (p1.x + p2.x) * 0.5;
      const mid2Y = (p1.y + p2.y) * 0.5;
      const pAvg = ((p0.p ?? 0.5) + (p1.p ?? 0.5) * 2 + (p2.p ?? 0.5)) * 0.25;
      ctx.lineWidth = calcularLarguraComPreset(baseWidth, pAvg, preset, pressureSensitive);
      if (dinamicaOpacidade) ctx.globalAlpha = calcularOpacidadeComPreset(baseOpacity, pAvg, preset, true);
      ctx.beginPath();
      ctx.moveTo(mid1X, mid1Y);
      ctx.quadraticCurveTo(p1.x, p1.y, mid2X, mid2Y);
      ctx.stroke();
    }

    const n = pts.length;
    const pFim = ((pts[n - 2].p ?? 0.5) + (pts[n - 1].p ?? 0.5)) * 0.5;
    ctx.lineWidth = calcularLarguraComPreset(baseWidth, pFim, preset, pressureSensitive);
    if (dinamicaOpacidade) ctx.globalAlpha = calcularOpacidadeComPreset(baseOpacity, pFim, preset, true);
    ctx.beginPath();
    ctx.moveTo((pts[n - 2].x + pts[n - 1].x) * 0.5, (pts[n - 2].y + pts[n - 1].y) * 0.5);
    ctx.lineTo(pts[n - 1].x, pts[n - 1].y);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Desenho estritamente incremental O(k) no canvas ativo durante `pointermove`.
   * Retorna `true` se desenhou incrementalmente; `false` se o chamador deve
   * limpar e redesenhar o traço ativo inteiro (ex.: Marca-Texto translúcido).
   */
  function desenharIncrementoAtivo(ctx, pts, styles = {}, idxInicio = 0, extra = {}) {
    if (!ctx || !Array.isArray(pts) || pts.length === 0) return true;
    preaquecerTexturas();

    const penType = resolverPenTypeDeNode(styles);
    const preset = obterPreset(penType);
    const textureId = resolverTexturaDeNode(styles, preset);

    // Marca-texto precisa de traço único sem sobreposição nas junções
    if (penType === "highlighter") return false;

    ctx.save();
    if (penType === "calligraphy" && textureId === "smooth") {
      desenharCaligrafica(ctx, pts, styles, preset, idxInicio);
      ctx.restore();
      return true;
    }

    if (usaCarimboTexturizado(penType, textureId)) {
      if (penType === "watercolor" && extra.temaClaro) {
        ctx.globalCompositeOperation = preset.blendModeLight;
      }
      desenharComCarimbos(ctx, pts, styles, preset, textureId, idxInicio);
      ctx.restore();
      return true;
    }

    // Fineliner opaca incremental O(k)
    if ((styles.opacity ?? 1) < 0.99 || styles.dinamicaOpacidade) {
      ctx.restore();
      return false;
    }

    const baseWidth = styles.strokeWidth || 4;
    const pressureSensitive = Boolean(styles.pressureSensitive && preset.usePressure);
    ctx.strokeStyle = styles.color || "#f7f4eb";
    ctx.fillStyle = styles.color || "#f7f4eb";
    ctx.globalAlpha = styles.opacity ?? 1;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (pts.length === 1 && idxInicio === 0) {
      const r = calcularLarguraComPreset(baseWidth, pts[0].p, preset, pressureSensitive) * 0.5;
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    const de = Math.max(1, idxInicio);
    for (let i = de; i < pts.length; i++) {
      if (i === 1) {
        const pAvg = ((pts[0].p ?? 0.5) + (pts[1].p ?? 0.5)) * 0.5;
        ctx.lineWidth = calcularLarguraComPreset(baseWidth, pAvg, preset, pressureSensitive);
        ctx.beginPath();
        ctx.moveTo(pts[0].x, pts[0].y);
        ctx.lineTo((pts[0].x + pts[1].x) * 0.5, (pts[0].y + pts[1].y) * 0.5);
        ctx.stroke();
      } else if (i >= 2) {
        const p0 = pts[i - 2];
        const p1 = pts[i - 1];
        const p2 = pts[i];
        const pAvg = ((p0.p ?? 0.5) + (p1.p ?? 0.5) * 2 + (p2.p ?? 0.5)) * 0.25;
        ctx.lineWidth = calcularLarguraComPreset(baseWidth, pAvg, preset, pressureSensitive);
        ctx.beginPath();
        ctx.moveTo((p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
        ctx.quadraticCurveTo(p1.x, p1.y, (p1.x + p2.x) * 0.5, (p1.y + p2.y) * 0.5);
        ctx.stroke();
      }
    }
    ctx.restore();
    return true;
  }

  return {
    PEN_PRESETS,
    STROKE_TEXTURES,
    BG_TEXTURES,
    obterPreset,
    resolverPenTypeDeNode,
    resolverTexturaDeNode,
    calcularDiametroVisualCursor,
    calcularLarguraComPreset,
    calcularOpacidadeComPreset,
    calcularLarguraCaligrafica,
    preaquecerTexturas,
    desenharTexturaFundo,
    desenharTraco,
    desenharIncrementoAtivo
  };
})();

if (typeof window !== "undefined") {
  window.LousaPinceis = LousaPinceis;
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = LousaPinceis;
}
