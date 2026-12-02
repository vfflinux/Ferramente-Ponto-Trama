// ==========================================================================
// PONTO & TRAMA — SCANNER DE HABITAT SÓLIDO 3D (UIScanner.js)
// Classificação Tridimensional da Interface:
// - Nível 0 (Solo / Fundo — 0 px): Corredores abertos entre cards.
// - Nível 1 (Blocos Sólidos — +4 px virtuais): Sidebar, cards principais e painéis.
//   Tratados como obstáculos sólidos 3D com 4 paredes (solidWalls) e topo escalável
//   (PROIBIDO transpassar por baixo como folha de papel!).
// - Nível 2 (Elementos Ativos / HotZones — +8 px virtuais): Contadores, botões,
//   inputs e títulos (passagem livre, mas LEAVE_HOTZONE após 2.2s / 3.0s Golias).
// - Mapeamento de Vãos para Teias (webGaps: pares sólidos distantes 70–260 px).
// ==========================================================================

(function initUIScannerModule(root) {
  "use strict";

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function pointToSegmentDist(px, py, x1, y1, x2, y2, out) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const lenSq = vx * vx + vy * vy;
    let t = 0;
    if (lenSq > 1e-8) {
      t = clamp(((px - x1) * vx + (py - y1) * vy) / lenSq, 0, 1);
    }
    const cx = x1 + vx * t;
    const cy = y1 + vy * t;
    const dist = Math.hypot(px - cx, py - cy);
    if (out) {
      out.x = cx;
      out.y = cy;
      out.dist = dist;
      out.t = t;
    }
    return dist;
  }

  const BLOCK_SELECTORS = [
    ".barraLateral",
    ".cabecalho",
    ".home-hero-card",
    ".home-metrica-card",
    ".card-contador",
    ".bloco-config",
    ".card-home",
    ".card",
    ".painel-ferramenta > section",
    ".cartao-estatistica",
    ".atalho-card",
    ".grade-temas-cfg",
    ".bloco-ferramenta",
    ".cartao-projeto",
    ".card-projeto",
    ".card-fio",
    ".card-agulha",
    ".card-amostra",
    ".card-receita",
    ".modal-box-cfg",
    ".sobre-item-cfg"
  ].join(", ");

  const HOTZONE_SELECTORS = [
    "button",
    "a",
    "input:not([type='hidden'])",
    "select",
    "textarea",
    "[role='button']",
    "[contenteditable='true']",
    ".botaoFerramenta",
    ".home-atalho-btn",
    ".btn-toque",
    ".btn-seg-cfg",
    ".card-tema-cfg",
    "h1",
    "h2",
    "h3",
    ".titulo-ferramenta",
    ".numero-kpi",
    ".valor-contador",
    ".valor-total-pontos",
    "label"
  ].join(", ");

  function parseRgbLuminance(colorStr, fallback = 0.18) {
    if (!colorStr || colorStr === "transparent") return fallback;
    const m = colorStr.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return fallback;
    const a = m[4] !== undefined ? parseFloat(m[4]) : 1;
    if (Number.isFinite(a) && a < 0.08) return fallback;
    const r = parseFloat(m[1]) / 255;
    const g = parseFloat(m[2]) / 255;
    const b = parseFloat(m[3]) / 255;
    return clamp(0.2126 * r + 0.7152 * g + 0.0722 * b, 0, 1);
  }

  function isElementVisible(el, rect, vw, vh) {
    if (!el || !rect) return null;
    if (el.hasAttribute("hidden")) return null;
    if (el.closest("[data-spider-overlay='true'], .camada-aranhas-atelie, #aranhas-debug-hud")) return null;
    if (rect.width < 12 || rect.height < 12) return null;
    if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= vw || rect.top >= vh) return null;
    if (typeof el.checkVisibility === "function") {
      try {
        if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return null;
      } catch {
        // Compatibilidade com WebViews sem todas as opções de checkVisibility
      }
    }
    const style = window.getComputedStyle(el);
    if (!style || style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) <= 0.02) {
      return null;
    }
    return style;
  }

  class UIScanner {
    constructor() {
      this.vw = typeof window !== "undefined" ? window.innerWidth || 1280 : 1280;
      this.vh = typeof window !== "undefined" ? window.innerHeight || 720 : 720;
      this.blocks = [];
      this.hotZones = [];
      this.solidWalls = [];
      this.webGaps = [];
      this.sidebarItems = [];
      this.bgLuminance = 0.14;
      this._elIds = new WeakMap();
      this._nextElId = 1;
      this._debounceTimer = null;
      this._started = false;
      this._observer = null;
      this._scratchSeg = { x: 0, y: 0, dist: Infinity, t: 0 };

      this._onSchedule = () => this.scheduleScan();
    }

    _getElId(el) {
      let id = this._elIds.get(el);
      if (!id) {
        id = `dom-${this._nextElId++}`;
        this._elIds.set(el, id);
      }
      return id;
    }

    start() {
      if (this._started || typeof window === "undefined") return;
      this._started = true;
      this.scanNow();

      window.addEventListener("resize", this._onSchedule, { passive: true });
      window.addEventListener("scroll", this._onSchedule, { passive: true, capture: true });
      window.addEventListener("ponto-trama:ferramenta-alterada", this._onSchedule);

      if (typeof MutationObserver !== "undefined" && document.body) {
        this._observer = new MutationObserver((mutations) => {
          for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            const target = m.target;
            if (target && target.nodeType === 1) {
              const el = /** @type {Element} */ (target);
              if (el.closest("[data-spider-overlay='true'], .camada-aranhas-atelie, #aranhas-debug-hud")) continue;
              if (m.type === "attributes" && m.attributeName === "style" && el.hasAttribute("data-spider-phys")) {
                continue;
              }
            }
            this.scheduleScan();
            break;
          }
        });
        this._observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: true,
          attributeFilter: ["class", "style", "hidden", "open"]
        });
      }
    }

    stop() {
      if (!this._started || typeof window === "undefined") return;
      this._started = false;
      clearTimeout(this._debounceTimer);
      window.removeEventListener("resize", this._onSchedule);
      window.removeEventListener("scroll", this._onSchedule, { capture: true });
      window.removeEventListener("ponto-trama:ferramenta-alterada", this._onSchedule);
      if (this._observer) {
        this._observer.disconnect();
        this._observer = null;
      }
    }

    scheduleScan(delayMs = 140) {
      clearTimeout(this._debounceTimer);
      this._debounceTimer = setTimeout(() => this.scanNow(), delayMs);
    }

    scanNow() {
      if (typeof document === "undefined") return;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      this.vw = vw;
      this.vh = vh;

      const bodyStyle = document.body ? window.getComputedStyle(document.body) : null;
      const htmlStyle = document.documentElement ? window.getComputedStyle(document.documentElement) : null;
      const baseLum = parseRgbLuminance(bodyStyle?.backgroundColor, parseRgbLuminance(htmlStyle?.backgroundColor, 0.14));
      this.bgLuminance = baseLum;

      const nextBlocks = [];
      const seenBlocks = new Set();
      const candidateBlocks = document.querySelectorAll(BLOCK_SELECTORS);

      for (let i = 0; i < candidateBlocks.length; i++) {
        const el = candidateBlocks[i];
        if (seenBlocks.has(el)) continue;
        seenBlocks.add(el);
        const rect = el.getBoundingClientRect();
        if (rect.width < 64 || rect.height < 42) continue;
        if (rect.width > vw * 0.94 && rect.height > vh * 0.94) continue;
        const style = isElementVisible(el, rect, vw, vh);
        if (!style) continue;

        const left = clamp(rect.left, 0, vw);
        const top = clamp(rect.top, 0, vh);
        const right = clamp(rect.right, 0, vw);
        const bottom = clamp(rect.bottom, 0, vh);
        if (right - left < 44 || bottom - top < 36) continue;

        const isSidebar = el.classList.contains("barraLateral");
        nextBlocks.push({
          id: this._getElId(el),
          el,
          isSidebar,
          level: 1,
          elevationPx: 4,
          left,
          top,
          right,
          bottom,
          width: right - left,
          height: bottom - top,
          cx: (left + right) * 0.5,
          cy: (top + bottom) * 0.5,
          luminance: parseRgbLuminance(style.backgroundColor, baseLum)
        });
      }

      const nextHotZones = [];
      const nextSidebarItems = [];
      const seenHot = new Set();
      const candidateHot = document.querySelectorAll(HOTZONE_SELECTORS);

      for (let i = 0; i < candidateHot.length; i++) {
        const el = candidateHot[i];
        if (seenHot.has(el)) continue;
        seenHot.add(el);
        const rect = el.getBoundingClientRect();
        if (rect.width > vw * 0.85 && rect.height > vh * 0.85) continue;
        const style = isElementVisible(el, rect, vw, vh);
        if (!style) continue;

        const left = clamp(rect.left, 0, vw);
        const top = clamp(rect.top, 0, vh);
        const right = clamp(rect.right, 0, vw);
        const bottom = clamp(rect.bottom, 0, vh);
        if (right - left < 12 || bottom - top < 12) continue;

        const hzObj = {
          id: this._getElId(el),
          el,
          level: 2,
          elevationPx: 8,
          left,
          top,
          right,
          bottom,
          width: right - left,
          height: bottom - top,
          cx: (left + right) * 0.5,
          cy: (top + bottom) * 0.5,
          luminance: parseRgbLuminance(style.backgroundColor, baseLum)
        };
        nextHotZones.push(hzObj);

        if (el.classList.contains("botaoFerramenta")) {
          nextSidebarItems.push(hzObj);
        }
      }

      // 4 paredes sólidas reais de cada bloco de Nível 1
      const walls = [];
      for (let i = 0; i < nextBlocks.length; i++) {
        const b = nextBlocks[i];
        walls.push(
          { x1: b.left, y1: b.top, x2: b.right, y2: b.top, nx: 0, ny: -1, edge: "top", blockId: b.id, block: b, el: b.el },
          { x1: b.right, y1: b.top, x2: b.right, y2: b.bottom, nx: 1, ny: 0, edge: "right", blockId: b.id, block: b, el: b.el },
          { x1: b.right, y1: b.bottom, x2: b.left, y2: b.bottom, nx: 0, ny: 1, edge: "bottom", blockId: b.id, block: b, el: b.el },
          { x1: b.left, y1: b.bottom, x2: b.left, y2: b.top, nx: -1, ny: 0, edge: "left", blockId: b.id, block: b, el: b.el }
        );
      }

      // 5.3 Mapeamento de Vãos para Teias (webGaps entre 70 px e 260 px)
      const gaps = [];
      const seenGapKeys = new Set();
      for (let i = 0; i < nextBlocks.length; i++) {
        const a = nextBlocks[i];
        for (let j = i + 1; j < nextBlocks.length; j++) {
          const b = nextBlocks[j];
          // Vão horizontal (bloco esquerdo <-> bloco direito)
          const vOverlapMin = Math.max(a.top, b.top);
          const vOverlapMax = Math.min(a.bottom, b.bottom);
          if (vOverlapMax - vOverlapMin >= 42) {
            const leftBlk = a.right <= b.left ? a : b.right <= a.left ? b : null;
            const rightBlk = leftBlk === a ? b : leftBlk === b ? a : null;
            if (leftBlk && rightBlk) {
              const dist = rightBlk.left - leftBlk.right;
              if (dist >= 70 && dist <= 260) {
                const midY = (vOverlapMin + vOverlapMax) * 0.5;
                const key = `H:${leftBlk.id}:${rightBlk.id}`;
                if (!seenGapKeys.has(key)) {
                  seenGapKeys.add(key);
                  gaps.push({
                    id: key,
                    orientation: "horizontal",
                    distance: dist,
                    anchorA: { x: leftBlk.right, y: midY, blockId: leftBlk.id, el: leftBlk.el },
                    anchorB: { x: rightBlk.left, y: midY, blockId: rightBlk.id, el: rightBlk.el },
                    center: { x: (leftBlk.right + rightBlk.left) * 0.5, y: midY }
                  });
                }
              }
            }
          }

          // Vão vertical (bloco superior <-> bloco inferior)
          const hOverlapMin = Math.max(a.left, b.left);
          const hOverlapMax = Math.min(a.right, b.right);
          if (hOverlapMax - hOverlapMin >= 42) {
            const topBlk = a.bottom <= b.top ? a : b.bottom <= a.top ? b : null;
            const botBlk = topBlk === a ? b : topBlk === b ? a : null;
            if (topBlk && botBlk) {
              const dist = botBlk.top - topBlk.bottom;
              if (dist >= 70 && dist <= 260) {
                const midX = (hOverlapMin + hOverlapMax) * 0.5;
                const key = `V:${topBlk.id}:${botBlk.id}`;
                if (!seenGapKeys.has(key)) {
                  seenGapKeys.add(key);
                  gaps.push({
                    id: key,
                    orientation: "vertical",
                    distance: dist,
                    anchorA: { x: midX, y: topBlk.bottom, blockId: topBlk.id, el: topBlk.el },
                    anchorB: { x: midX, y: botBlk.top, blockId: botBlk.id, el: botBlk.el },
                    center: { x: midX, y: (topBlk.bottom + botBlk.top) * 0.5 }
                  });
                }
              }
            }
          }
        }

        // Vãos entre bloco sólido e borda externa da viewport (70..260 px)
        const distRightEdge = vw - a.right;
        if (distRightEdge >= 70 && distRightEdge <= 260 && a.height >= 70) {
          gaps.push({
            id: `EDGE-R:${a.id}`,
            orientation: "horizontal",
            distance: distRightEdge,
            anchorA: { x: a.right, y: a.cy, blockId: a.id, el: a.el },
            anchorB: { x: vw - 2, y: a.cy, blockId: "viewport-right", el: null },
            center: { x: (a.right + vw) * 0.5, y: a.cy }
          });
        }
        const distBottomEdge = vh - a.bottom;
        if (distBottomEdge >= 70 && distBottomEdge <= 260 && a.width >= 70) {
          gaps.push({
            id: `EDGE-B:${a.id}`,
            orientation: "vertical",
            distance: distBottomEdge,
            anchorA: { x: a.cx, y: a.bottom, blockId: a.id, el: a.el },
            anchorB: { x: a.cx, y: vh - 2, blockId: "viewport-bottom", el: null },
            center: { x: a.cx, y: (a.bottom + vh) * 0.5 }
          });
        }
      }

      this.blocks = nextBlocks;
      this.hotZones = nextHotZones;
      this.solidWalls = walls;
      this.webGaps = gaps;
      this.sidebarItems = nextSidebarItems;
    }

    getBlockAt(x, y) {
      for (let i = this.blocks.length - 1; i >= 0; i--) {
        const b = this.blocks[i];
        if (x >= b.left && x <= b.right && y >= b.top && y <= b.bottom) {
          return b;
        }
      }
      return null;
    }

    getHotZoneAt(x, y) {
      for (let i = this.hotZones.length - 1; i >= 0; i--) {
        const hz = this.hotZones[i];
        if (x >= hz.left && x <= hz.right && y >= hz.top && y <= hz.bottom) {
          return hz;
        }
      }
      return null;
    }

    getZoneIdAt(x, y) {
      const b = this.getBlockAt(x, y);
      if (b) return b.id;
      const col = Math.floor(clamp(x, 0, this.vw - 1) / Math.max(160, this.vw / 4));
      const row = Math.floor(clamp(y, 0, this.vh - 1) / Math.max(140, this.vh / 3));
      return `sec-${col}-${row}`;
    }

    getSurfaceAt(x, y, out = null) {
      const res = out || { level: 0, elevationPx: 0, rect: null, el: null, blockId: null, luminance: this.bgLuminance };
      const hz = this.getHotZoneAt(x, y);
      if (hz) {
        res.level = 2;
        res.elevationPx = 8;
        res.rect = hz;
        res.el = hz.el;
        res.blockId = hz.id;
        res.luminance = hz.luminance;
        return res;
      }
      const b = this.getBlockAt(x, y);
      if (b) {
        res.level = 1;
        res.elevationPx = 4;
        res.rect = b;
        res.el = b.el;
        res.blockId = b.id;
        res.luminance = b.luminance;
        return res;
      }
      res.level = 0;
      res.elevationPx = 0;
      res.rect = null;
      res.el = null;
      res.blockId = null;
      res.luminance = this.bgLuminance;
      return res;
    }

    getElevationAt(x, y) {
      if (this.getHotZoneAt(x, y)) return 2;
      if (this.getBlockAt(x, y)) return 1;
      return 0;
    }

    getElevationPxAt(x, y) {
      const lvl = this.getElevationAt(x, y);
      return lvl === 2 ? 8 : lvl === 1 ? 4 : 0;
    }

    isInsideHotZone(x, y) {
      return Boolean(this.getHotZoneAt(x, y));
    }

    getLuminanceAt(x, y) {
      const hz = this.getHotZoneAt(x, y);
      if (hz) return hz.luminance;
      const b = this.getBlockAt(x, y);
      if (b) return b.luminance;
      return this.bgLuminance;
    }

    getNearestSolidWall(x, y, maxDist = 240, out = null) {
      let bestDist = maxDist;
      let bestWall = null;
      let bestX = x;
      let bestY = y;
      const segOut = this._scratchSeg;

      for (let i = 0; i < this.solidWalls.length; i++) {
        const w = this.solidWalls[i];
        const d = pointToSegmentDist(x, y, w.x1, w.y1, w.x2, w.y2, segOut);
        if (d < bestDist) {
          bestDist = d;
          bestWall = w;
          bestX = segOut.x;
          bestY = segOut.y;
        }
      }

      if (!bestWall) return null;
      const res = out || { x: 0, y: 0, nx: 0, ny: 0, dist: 0, wall: null };
      res.x = bestX;
      res.y = bestY;
      res.nx = bestWall.nx;
      res.ny = bestWall.ny;
      res.dist = bestDist;
      res.wall = bestWall;
      return res;
    }

    /**
     * Trata os blocos de Nível 1 (cards e sidebar) como obstáculos sólidos reais 3D:
     * - Se `allowClimb` for falso (ex.: patrulha rasante, baixa stamina ou ângulo raso < 34°),
     *   impede atravessar a parede do card como papel e desliza tangencialmente pela borda!
     * - Se `allowClimb` for verdadeiro e a abordagem for frontal (>= 34°), autoriza a escalada
     *   do degrau para o topo sólido (+4 px) sinalizando `climbedStep = true`.
     */
    resolveSolidObstacleStep(prevX, prevY, nextX, nextY, allowClimb = true) {
      const prevBlk = this.getBlockAt(prevX, prevY);
      const nextBlk = this.getBlockAt(nextX, nextY);

      if (prevBlk === nextBlk) {
        return { x: nextX, y: nextY, deflected: false, climbedStep: false, wallHit: null };
      }

      // Tentando entrar num bloco sólido a partir do solo (Level 0 -> Level 1)
      if (!prevBlk && nextBlk) {
        const dx = nextX - prevX;
        const dy = nextY - prevY;
        const stepLen = Math.hypot(dx, dy);

        // Identifica qual parede do bloco foi atingida
        const dLeft = Math.abs(prevX - nextBlk.left);
        const dRight = Math.abs(prevX - nextBlk.right);
        const dTop = Math.abs(prevY - nextBlk.top);
        const dBottom = Math.abs(prevY - nextBlk.bottom);
        const minD = Math.min(dLeft, dRight, dTop, dBottom);

        let nx = 0;
        let ny = 0;
        if (minD === dLeft) nx = -1;
        else if (minD === dRight) nx = 1;
        else if (minD === dTop) ny = -1;
        else ny = 1;

        // Ângulo de ataque contra a parede: se for rasante (< sin 34° = 0.56) ou sem permissão de escalada,
        // deflete como parede física sólida em vez de atravessar o card como papel!
        let impactDot = 1;
        if (stepLen > 1e-4) {
          impactDot = Math.abs((dx / stepLen) * (-nx) + (dy / stepLen) * (-ny));
        }

        if (!allowClimb || impactDot < 0.56) {
          const clearance = 4.5;
          let adjX = nextX;
          let adjY = nextY;
          if (nx === -1) adjX = Math.min(nextX, nextBlk.left - clearance);
          else if (nx === 1) adjX = Math.max(nextX, nextBlk.right + clearance);
          else if (ny === -1) adjY = Math.min(nextY, nextBlk.top - clearance);
          else adjY = Math.max(nextY, nextBlk.bottom + clearance);

          return {
            x: adjX,
            y: adjY,
            deflected: true,
            climbedStep: false,
            wallNormalX: nx,
            wallNormalY: ny,
            wallHit: nextBlk
          };
        }

        // Escalada legítima para o topo do bloco sólido (+4 px virtuais)
        return { x: nextX, y: nextY, deflected: false, climbedStep: true, wallHit: nextBlk };
      }

      // Descendo do topo de um bloco sólido para o solo (Level 1 -> Level 0)
      return { x: nextX, y: nextY, deflected: false, climbedStep: true, wallHit: prevBlk };
    }

    getWebGaps() {
      return this.webGaps;
    }

    findBestWebGapNear(x, y, maxDist = 360) {
      let best = null;
      let bestScore = Infinity;
      for (let i = 0; i < this.webGaps.length; i++) {
        const g = this.webGaps[i];
        // Prioriza vãos reais entre 2 elementos DOM sólidos quando disponíveis
        const bothSolidEls = g.anchorA.el && g.anchorB.el ? 0 : 45;
        const d = Math.hypot(g.center.x - x, g.center.y - y) + bothSolidEls;
        if (d < maxDist && d < bestScore) {
          bestScore = d;
          best = g;
        }
      }
      return best;
    }

    getSidebarItemsNear(x, y, radius = 95) {
      const out = [];
      for (let i = 0; i < this.sidebarItems.length; i++) {
        const it = this.sidebarItems[i];
        if (x >= it.left - radius && x <= it.right + radius && Math.abs(y - it.cy) <= radius) {
          out.push(it);
        }
      }
      return out;
    }

    getEscapePointFromHotZone(x, y) {
      const pad = 28;
      const dirs = 16;
      let bestX = clamp(x + 54, pad, Math.max(pad, this.vw - pad));
      let bestY = clamp(y, pad, Math.max(pad, this.vh - pad));
      let found = false;
      let minScore = Infinity;

      for (let r = 34; r <= 190; r += 32) {
        for (let k = 0; k < dirs; k++) {
          const ang = (k / dirs) * Math.PI * 2;
          const cx = clamp(x + Math.cos(ang) * r, pad, Math.max(pad, this.vw - pad));
          const cy = clamp(y + Math.sin(ang) * r, pad, Math.max(pad, this.vh - pad));
          if (!this.isInsideHotZone(cx, cy)) {
            const wall = this.getNearestSolidWall(cx, cy, 42);
            // Bônus leve para pousar na moldura segura de um card ou corredor livre
            const wallBonus = wall && wall.dist < 18 ? -6 : 0;
            const score = r + wallBonus;
            if (score < minScore) {
              minScore = score;
              bestX = cx;
              bestY = cy;
              found = true;
            }
          }
        }
        if (found) break;
      }

      return { x: bestX, y: bestY, blockId: null, kind: "escape_hotzone" };
    }

    getRandomHabitatWaypoint(excludeBlockIds = [], options = {}) {
      const pad = 34;
      const excl = excludeBlockIds && excludeBlockIds.length > 0 ? new Set(excludeBlockIds) : null;
      const preferGap = Boolean(options.preferGap);
      const preferHigh = Boolean(options.preferHigh);
      const preferDark = Boolean(options.preferDark);

      if (preferGap && this.webGaps.length > 0) {
        const g = this.webGaps[Math.floor(Math.random() * this.webGaps.length)];
        return {
          x: clamp(g.center.x + randRange(-14, 14), pad, Math.max(pad, this.vw - pad)),
          y: clamp(g.center.y + randRange(-14, 14), pad, Math.max(pad, this.vh - pad)),
          blockId: g.id,
          gap: g,
          kind: "web_gap"
        };
      }

      let candidates = excl ? this.blocks.filter((b) => !excl.has(b.id)) : this.blocks.slice();
      if (candidates.length === 0) candidates = this.blocks.slice();

      if (candidates.length > 1) {
        if (preferHigh) {
          candidates.sort((a, b) => a.top - b.top);
          candidates = candidates.slice(0, Math.max(2, Math.ceil(candidates.length * 0.5)));
        } else if (preferDark) {
          candidates.sort((a, b) => a.luminance - b.luminance);
          candidates = candidates.slice(0, Math.max(2, Math.ceil(candidates.length * 0.5)));
        }
      }

      // 72% de chance de escolher borda/quina externa de um bloco sólido (corredor seguro)
      if (candidates.length > 0 && Math.random() < 0.74) {
        for (let attempt = 0; attempt < 6; attempt++) {
          const b = candidates[Math.floor(Math.random() * candidates.length)];
          const edge = preferHigh ? 0 : Math.floor(Math.random() * 4);
          let wx = b.cx;
          let wy = b.cy;
          // Posiciona rente pelo lado externo da parede sólida (6px fora) para contornar sem cruzar por cima à toa
          if (edge === 0) {
            wx = randRange(b.left + 8, Math.max(b.left + 8, b.right - 8));
            wy = b.top - 6;
          } else if (edge === 1) {
            wx = b.right + 6;
            wy = randRange(b.top + 8, Math.max(b.top + 8, b.bottom - 8));
          } else if (edge === 2) {
            wx = randRange(b.left + 8, Math.max(b.left + 8, b.right - 8));
            wy = b.bottom + 6;
          } else {
            wx = b.left - 6;
            wy = randRange(b.top + 8, Math.max(b.top + 8, b.bottom - 8));
          }
          wx = clamp(wx, pad, Math.max(pad, this.vw - pad));
          wy = clamp(wy, pad, Math.max(pad, this.vh - pad));
          if (!this.isInsideHotZone(wx, wy) || attempt === 5) {
            return { x: wx, y: wy, blockId: b.id, el: b.el, kind: "wall_perch" };
          }
        }
      }

      if (this.webGaps.length > 0 && Math.random() < 0.48) {
        const g = this.webGaps[Math.floor(Math.random() * this.webGaps.length)];
        return {
          x: clamp(g.center.x + randRange(-16, 16), pad, Math.max(pad, this.vw - pad)),
          y: clamp(g.center.y + randRange(-16, 16), pad, Math.max(pad, this.vh - pad)),
          blockId: g.id,
          gap: g,
          kind: "web_gap"
        };
      }

      for (let attempt = 0; attempt < 8; attempt++) {
        const wx = randRange(pad, Math.max(pad, this.vw - pad));
        const wy = randRange(pad, Math.max(pad, this.vh - pad));
        if (!this.isInsideHotZone(wx, wy) && !this.getBlockAt(wx, wy)) {
          return { x: wx, y: wy, blockId: this.getZoneIdAt(wx, wy), kind: "open_ground" };
        }
      }

      return { x: this.vw * 0.5, y: this.vh * 0.5, blockId: null, kind: "open_ground" };
    }

    getDebugSnapshot() {
      return {
        vw: this.vw,
        vh: this.vh,
        bgLuminance: this.bgLuminance,
        blocks: this.blocks,
        hotZones: this.hotZones,
        solidWalls: this.solidWalls,
        webGaps: this.webGaps
      };
    }
  }

  root.UIScanner = UIScanner;
})(typeof globalThis !== "undefined" ? globalThis : window);
