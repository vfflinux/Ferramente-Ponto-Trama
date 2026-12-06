// ==========================================================================
// PONTO & TRAMA (ÑANDUOBYETÉ) — ENGINE VETORIAL 2D, CINEMÁTICA INVERSA (IK)
// & BIOMECÂNICA POR ESPÉCIE (Baseada no modelo Vec2 + SpiderLeg + Steering)
// ==========================================================================
// 1. Vec2: Biblioteca matemática vetorial 2D pura (add, sub, mult, div, mag,
//    normalize, setMag, limit, rotate, angle, dist, dot, lerp, perp).
// 2. SPECIES_CONFIG: Dicionário anatômico e biomecânico por espécie:
//    - Tarântula Golias (Theraphosa blondi)
//    - Papa-moscas (Salticidae)
//    - Aranha Tecelã (Araneidae / Nephila — tecela_canto & nandu)
//    - Aranha-Joro (Trichonephila clavata — aranha_joro)
//    - Aranha-Pavão (Maratus volans — aranha_pavao)
//    - Filhote Tecelão (filhote)
// 3. SpiderLeg: Instância independente para cada uma das 8 patas com âncora
//    no cefalotórax, alvo ideal no solo, estado de passo parabólico
//    (isStepping, stepProgress, liftHeight = 4*t*(1-t)) e Cinemática Inversa
//    Analítica (Lei dos Cossenos + projeção perpendicular do joelho/patela e
//    articulação secundária tíbia-metatarso), garantindo que NENHUMA pata
//    jamais fique como uma linha reta única.
// 4. Renderização Híbrida HiDPI:
//    - Atualiza os vértices reais (Coxa -> Joelho/Patela -> Tíbia/Metatarso -> Tarso)
//      dos elementos vetoriais de cada aranha a 60 FPS.
//    - Projeta sombras 3D segmentadas por pata que se deslocam conforme liftHeight.
//    - Modo Debug Vetorial & IK em tempo real (Velocidade, Steering, Wander,
//      Raios de Passo, Triângulo IK e Articulações dos Joelhos).
// ==========================================================================

const AranhasCinematicaIK = (() => {
  /**
   * =====================================================================
   * 1. CLASSE VEC2 — BIBLIOTECA COMPLETA DE VETORES 2D
   * =====================================================================
   */
  class Vec2 {
    constructor(x = 0, y = 0) {
      this.x = x;
      this.y = y;
    }

    copy() {
      return new Vec2(this.x, this.y);
    }

    set(x, y) {
      this.x = x;
      this.y = y;
      return this;
    }

    add(v) {
      this.x += v.x;
      this.y += v.y;
      return this;
    }

    sub(v) {
      this.x -= v.x;
      this.y -= v.y;
      return this;
    }

    mult(s) {
      this.x *= s;
      this.y *= s;
      return this;
    }

    div(s) {
      if (s !== 0) {
        this.x /= s;
        this.y /= s;
      }
      return this;
    }

    mag() {
      return Math.hypot(this.x, this.y);
    }

    magSq() {
      return this.x * this.x + this.y * this.y;
    }

    normalize() {
      const m = this.mag();
      if (Number.isFinite(m) && m > 1e-8) {
        this.div(m);
      } else {
        this.set(0, 0);
      }
      return this;
    }

    setMag(len) {
      return this.normalize().mult(len);
    }

    limit(max) {
      const mSq = this.magSq();
      if (!Number.isFinite(mSq)) {
        this.set(0, 0);
      } else if (mSq > max * max) {
        this.div(Math.sqrt(mSq)).mult(max);
      }
      return this;
    }

    rotate(rad) {
      const cos = Math.cos(rad);
      const sin = Math.sin(rad);
      const nx = this.x * cos - this.y * sin;
      const ny = this.x * sin + this.y * cos;
      this.x = nx;
      this.y = ny;
      return this;
    }

    angle() {
      return Math.atan2(this.y, this.x);
    }

    dist(v) {
      return Math.hypot(this.x - v.x, this.y - v.y);
    }

    dot(v) {
      return this.x * v.x + this.y * v.y;
    }

    lerp(v, t) {
      this.x += (v.x - this.x) * t;
      this.y += (v.y - this.y) * t;
      return this;
    }

    perp() {
      return new Vec2(-this.y, this.x);
    }

    static add(a, b) {
      return new Vec2(a.x + b.x, a.y + b.y);
    }

    static sub(a, b) {
      return new Vec2(a.x - b.x, a.y - b.y);
    }

    static mult(v, s) {
      return new Vec2(v.x * s, v.y * s);
    }

    static dist(a, b) {
      return Math.hypot(a.x - b.x, a.y - b.y);
    }

    static dot(a, b) {
      return a.x * b.x + a.y * b.y;
    }

    static lerp(a, b, t) {
      return new Vec2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    }

    static fromAngle(rad, mag = 1) {
      return new Vec2(Math.cos(rad) * mag, Math.sin(rad) * mag);
    }
  }

  function wrapAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function lerpAngle(current, target, t) {
    const diff = wrapAngle(target - current);
    return current + diff * t;
  }

  function smoothstep(t) {
    const c = Math.max(0, Math.min(1, t));
    return c * c * (3 - 2 * c);
  }

  function easeOutCubic(t) {
    const c = Math.max(0, Math.min(1, t));
    return 1 - Math.pow(1 - c, 3);
  }

  function easeInOutQuad(t) {
    const c = Math.max(0, Math.min(1, t));
    return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
  }

  /**
   * =====================================================================
   * 2. SPECIES_CONFIG — PARÂMETROS ANATÔMICOS E BIOMECÂNICOS POR ESPÉCIE
   * =====================================================================
   * Coordenadas definidas no sistema local do viewBox SVG de cada espécie:
   * - Centro do viewBox: (60, 60) para viewBox 120x120; (90, 90) para 180x180 (Golias)
   * - Frente da aranha no SVG: -Y (topo do SVG, ângulo 0° da instância)
   * - Lado: side = -1 (esquerda, -X) | side = +1 (direita, +X)
   * - Calibrado conforme Dossiê das 7 Espécies + realismo de articulação 3-segmentos.
   */
  const SPECIES_CONFIG = {
    // 1. Tarântula Golias (Theraphosa blondi — 146 px, viewBox 180x180, centro 90,90)
    // Passada pesada, ampla e bem visível (18-32 px/s; emboscada 130 px/s); marcha tetrapode cadenciada.
    tarantula_golias: {
      id: "tarantula_golias",
      nome: "Tarântula Golias (Theraphosa blondi)",
      viewBoxSize: 180,
      baseMaxSpeed: 26,
      sprintSpeed: 130,
      baseMaxForce: 110,
      turnRateBase: 2.3,
      abdomenFollowRate: 2.4,
      abdomenSwayAmp: 0.048,
      stepThresholdSvg: 25,
      emergencyThresholdSvg: 44,
      idleSettleFactor: 0.56,
      stepDurationMin: 0.26,
      stepDurationMax: 0.4,
      leadTimeBase: 0.19,
      liftHeightScale: 1.05,
      kneeLiftSvg: 7.8,
      tibiaCurveSvg: 3.4,
      topDownKneeRatio: 0.25,
      minSepKneeSvg: 25,
      minSepFootSvg: 35,
      maxSimultaneousSteps: 4,
      strictTetrapod: true,
      weightBobAmp: 1.65,
      weightSwayAmp: 2.4,
      weightTremorAmp: 0.15,
      gaitStyle: "heavy_cadenced",
      burstCfg: {
        moveMin: 1.8,
        moveMax: 3.2,
        pauseMin: 1.15,
        pauseMax: 2.15,
        burstPower: 1.12,
        brakeSharpness: 5.0,
      },
      pairs: [
        { ax: 17, ay: 63, ix: 66, iy: 8, f: 46, t: 54, bendFront: true },
        { ax: 20, ay: 72, ix: 84, iy: 52, f: 45, t: 53, bendFront: true },
        { ax: 20, ay: 81, ix: 83, iy: 112, f: 48, t: 56, bendFront: false },
        { ax: 17, ay: 89, ix: 70, iy: 158, f: 59, t: 69, bendFront: false },
      ],
    },

    // 2. Papa-Moscas Curiosa (Salticidae — 40 px, viewBox 120x120, centro 60,60)
    // Postura compacta "pronta para o bote", stop-and-go seco (arrancada 20-40px -> trava 0.5-1.5s).
    papa_moscas: {
      id: "papa_moscas",
      nome: "Papa-moscas (Salticidae)",
      viewBoxSize: 120,
      baseMaxSpeed: 132,
      sprintSpeed: 325,
      baseMaxForce: 540,
      turnRateBase: 17.5,
      abdomenFollowRate: 8.5,
      abdomenSwayAmp: 0.052,
      stepThresholdSvg: 11.5,
      emergencyThresholdSvg: 24,
      idleSettleFactor: 0.44,
      stepDurationMin: 0.055,
      stepDurationMax: 0.098,
      leadTimeBase: 0.085,
      liftHeightScale: 1.24,
      kneeLiftSvg: 5.4,
      tibiaCurveSvg: 3.0,
      topDownKneeRatio: 0.28,
      minSepKneeSvg: 14,
      minSepFootSvg: 19,
      maxSimultaneousSteps: 4,
      strictTetrapod: true,
      weightBobAmp: 0.62,
      weightSwayAmp: 1.1,
      weightTremorAmp: 0.25,
      gaitStyle: "start_stop_jumper",
      burstCfg: {
        moveMin: 0.15,
        moveMax: 0.28,
        pauseMin: 0.52,
        pauseMax: 1.45,
        burstPower: 1.42,
        brakeSharpness: 22.0,
      },
      pairs: [
        // Raio de repouso ~14% mais compacto ao redor do corpo (postura Salticidae pronta para o bote!)
        { ax: 12, ay: 43, ix: 33, iy: 16, f: 24, t: 28, bendFront: true },
        { ax: 14, ay: 50, ix: 42, iy: 40, f: 23, t: 27, bendFront: true },
        { ax: 14, ay: 58, ix: 41, iy: 71, f: 25, t: 29, bendFront: false },
        { ax: 12, ay: 65, ix: 33, iy: 92, f: 30, t: 36, bendFront: false },
      ],
    },

    // 3A. Aranha Tecelã — Guardiã das Teias de Canto (Argiope — 58 px, viewBox 120x120)
    // Quase estática na teia em "X" (disparo 160 px/s); fora da teia cautelosa e rígida (40-65 px/s).
    tecela_canto: {
      id: "tecela_canto",
      nome: "Aranha Tecelã (Araneidae / Argiope)",
      viewBoxSize: 120,
      baseMaxSpeed: 54,
      sprintSpeed: 160,
      baseMaxForce: 180,
      turnRateBase: 5.2,
      abdomenFollowRate: 3.5,
      abdomenSwayAmp: 0.055,
      stepThresholdSvg: 16,
      emergencyThresholdSvg: 33,
      idleSettleFactor: 0.5,
      stepDurationMin: 0.13,
      stepDurationMax: 0.21,
      leadTimeBase: 0.115,
      liftHeightScale: 1.15,
      kneeLiftSvg: 5.8,
      tibiaCurveSvg: 3.4,
      topDownKneeRatio: 0.29,
      minSepKneeSvg: 17,
      minSepFootSvg: 25,
      maxSimultaneousSteps: 4,
      strictTetrapod: true,
      weightBobAmp: 0.65,
      weightTremorAmp: 0.3,
      gaitStyle: "cautious_stiff",
      burstCfg: {
        moveMin: 0.55,
        moveMax: 1.15,
        pauseMin: 0.45,
        pauseMax: 1.05,
        burstPower: 1.12,
        brakeSharpness: 9.0,
      },
      pairs: [
        { ax: 7, ay: 44, ix: 46, iy: 4, f: 34, t: 41, bendFront: true },
        { ax: 9, ay: 49, ix: 56, iy: 32, f: 32, t: 39, bendFront: true },
        { ax: 9, ay: 55, ix: 55, iy: 77, f: 33, t: 40, bendFront: false },
        { ax: 7, ay: 60, ix: 46, iy: 104, f: 40, t: 48, bendFront: false },
      ],
    },

    // 3B. Ñanduobyeté — Tecelã Oficial / Mascote (54 px, viewBox 120x120)
    // Ágil e exploratória (65-95 px/s, sprint 140 px/s); marcha tetrapode fluida e confiante.
    nandu: {
      id: "nandu",
      nome: "Ñanduobyeté (Aranha Tecelã Oficial)",
      viewBoxSize: 120,
      baseMaxSpeed: 82,
      sprintSpeed: 140,
      baseMaxForce: 260,
      turnRateBase: 7.4,
      abdomenFollowRate: 4.6,
      abdomenSwayAmp: 0.048,
      stepThresholdSvg: 15,
      emergencyThresholdSvg: 31,
      idleSettleFactor: 0.48,
      stepDurationMin: 0.105,
      stepDurationMax: 0.175,
      leadTimeBase: 0.115,
      liftHeightScale: 1.12,
      kneeLiftSvg: 5.2,
      tibiaCurveSvg: 3.1,
      topDownKneeRatio: 0.27,
      minSepKneeSvg: 16,
      minSepFootSvg: 24,
      maxSimultaneousSteps: 4,
      strictTetrapod: true,
      weightBobAmp: 0.62,
      weightTremorAmp: 0.3,
      gaitStyle: "fluid_exploratory",
      burstCfg: {
        moveMin: 0.75,
        moveMax: 1.55,
        pauseMin: 0.35,
        pauseMax: 0.85,
        burstPower: 1.18,
        brakeSharpness: 10.5,
      },
      pairs: [
        { ax: 9, ay: 43, ix: 45, iy: 6, f: 32, t: 38, bendFront: true },
        { ax: 10, ay: 49, ix: 55, iy: 34, f: 31, t: 37, bendFront: true },
        { ax: 10, ay: 56, ix: 54, iy: 76, f: 32, t: 38, bendFront: false },
        { ax: 9, ay: 61, ix: 44, iy: 102, f: 38, t: 46, bendFront: false },
      ],
    },

    // 4. Aranha-Joro (Trichonephila clavata — 68 px, viewBox 120x120)
    // Elegante, pausada e longa fora da teia (35-55 px/s; teia dourada 150-170 px/s); joelhos altos.
    aranha_joro: {
      id: "aranha_joro",
      nome: "Aranha-Joro (Trichonephila clavata)",
      viewBoxSize: 120,
      baseMaxSpeed: 56,
      sprintSpeed: 165,
      baseMaxForce: 205,
      turnRateBase: 6.8,
      abdomenFollowRate: 4.4,
      abdomenSwayAmp: 0.025,
      stepThresholdSvg: 16.5,
      emergencyThresholdSvg: 34,
      idleSettleFactor: 0.52,
      stepDurationMin: 0.135,
      stepDurationMax: 0.225,
      leadTimeBase: 0.125,
      liftHeightScale: 1.32,
      kneeLiftSvg: 6.8,
      tibiaCurveSvg: 3.6,
      topDownKneeRatio: 0.31,
      minSepKneeSvg: 18,
      minSepFootSvg: 27,
      maxSimultaneousSteps: 4,
      strictTetrapod: true,
      weightBobAmp: 0.32,
      weightTremorAmp: 0.12,
      gaitStyle: "graceful_deliberate",
      burstCfg: {
        moveMin: 0.85,
        moveMax: 1.7,
        pauseMin: 0.5,
        pauseMax: 1.15,
        burstPower: 1.08,
        brakeSharpness: 8.0,
      },
      pairs: [
        { ax: 6, ay: 42, ix: 48, iy: 4, f: 37, t: 45, bendFront: true },
        { ax: 8, ay: 47, ix: 58, iy: 30, f: 35, t: 41, bendFront: true },
        { ax: 8, ay: 54, ix: 55, iy: 77, f: 34, t: 41, bendFront: false },
        { ax: 6, ay: 58, ix: 46, iy: 104, f: 42, t: 50, bendFront: false },
      ],
    },

    // 5. Aranha-Pavão (Maratus volans — 34 px, viewBox 120x120)
    // Arrancadas rápidas stop-and-go (95-135 px/s; salto 280+ px/s; dança lateral 40-65 px/s).
    aranha_pavao: {
      id: "aranha_pavao",
      nome: "Aranha-Pavão (Maratus volans)",
      viewBoxSize: 120,
      baseMaxSpeed: 116,
      sprintSpeed: 285,
      baseMaxForce: 490,
      turnRateBase: 15.0,
      abdomenFollowRate: 8.8,
      abdomenSwayAmp: 0.04,
      stepThresholdSvg: 11.5,
      emergencyThresholdSvg: 24,
      idleSettleFactor: 0.44,
      stepDurationMin: 0.052,
      stepDurationMax: 0.095,
      leadTimeBase: 0.08,
      liftHeightScale: 1.1,
      kneeLiftSvg: 5.0,
      tibiaCurveSvg: 2.9,
      topDownKneeRatio: 0.28,
      minSepKneeSvg: 14,
      minSepFootSvg: 19,
      maxSimultaneousSteps: 4,
      strictTetrapod: true,
      weightBobAmp: 0.48,
      weightTremorAmp: 0.22,
      gaitStyle: "start_stop_jumper",
      burstCfg: {
        moveMin: 0.16,
        moveMax: 0.32,
        pauseMin: 0.3,
        pauseMax: 0.8,
        burstPower: 1.35,
        brakeSharpness: 18.5,
      },
      pairs: [
        { ax: 10, ay: 45, ix: 40, iy: 18, f: 24, t: 28, bendFront: true },
        { ax: 11, ay: 50, ix: 48, iy: 42, f: 25, t: 29, bendFront: true },
        { ax: 11, ay: 56, ix: 52, iy: 71, f: 30, t: 36, bendFront: false },
        { ax: 9, ay: 61, ix: 42, iy: 96, f: 30, t: 36, bendFront: false },
      ],
    },

    // 6. Filhote Tecelão (Spiderling — 30 px, viewBox 120x120)
    // Levíssimo (55-80 px/s; flutuação 25-50 px/s); passinhos miúdos e alta frequência.
    filhote: {
      id: "filhote",
      nome: "Filhote Tecelão",
      viewBoxSize: 120,
      baseMaxSpeed: 68,
      sprintSpeed: 120,
      baseMaxForce: 340,
      turnRateBase: 11.5,
      abdomenFollowRate: 7.0,
      abdomenSwayAmp: 0.045,
      stepThresholdSvg: 11,
      emergencyThresholdSvg: 23,
      idleSettleFactor: 0.46,
      stepDurationMin: 0.055,
      stepDurationMax: 0.098,
      leadTimeBase: 0.085,
      liftHeightScale: 1.05,
      kneeLiftSvg: 4.2,
      tibiaCurveSvg: 2.4,
      topDownKneeRatio: 0.25,
      minSepKneeSvg: 13,
      minSepFootSvg: 18,
      maxSimultaneousSteps: 4,
      strictTetrapod: true,
      weightBobAmp: 0.35,
      weightTremorAmp: 0.18,
      gaitStyle: "light_patter",
      burstCfg: {
        moveMin: 0.35,
        moveMax: 0.72,
        pauseMin: 0.22,
        pauseMax: 0.55,
        burstPower: 1.24,
        brakeSharpness: 15.0,
      },
      pairs: [
        { ax: 7, ay: 47, ix: 34, iy: 18, f: 24, t: 29, bendFront: true },
        { ax: 8, ay: 52, ix: 42, iy: 41, f: 23, t: 28, bendFront: true },
        { ax: 8, ay: 57, ix: 40, iy: 70, f: 24, t: 29, bendFront: false },
        { ax: 7, ay: 62, ix: 34, iy: 90, f: 27, t: 33, bendFront: false },
      ],
    },
  };

  function obterConfigEspecie(especieId) {
    return SPECIES_CONFIG[especieId] || SPECIES_CONFIG.nandu;
  }

  /**
   * =====================================================================
   * 3. CONVERSÃO DE ESPAÇO VETORIAL (VIEWBOX SVG <-> MUNDO TELA)
   * =====================================================================
   */
  function svgParaMundo(svgX, svgY, st, tamPx, centroSvg) {
    const rad = ((st.angulo || 0) * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const esc = tamPx / (centroSvg * 2);
    const dx = (svgX - centroSvg) * esc;
    const dy = (svgY - centroSvg) * esc;
    return new Vec2(
      st.x + (dx * cosA - dy * sinA),
      st.y + (dx * sinA + dy * cosA),
    );
  }

  function mundoParaSvg(mundoVec, st, tamPx, centroSvg) {
    const dxM = mundoVec.x - st.x;
    const dyM = mundoVec.y - st.y;
    const rad = (-(st.angulo || 0) * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const escInv = (centroSvg * 2) / Math.max(12, tamPx);
    return new Vec2(
      centroSvg + (dxM * cosA - dyM * sinA) * escInv,
      centroSvg + (dxM * sinA + dyM * cosA) * escInv,
    );
  }

  /**
   * =====================================================================
   * 4. CLASSE SPIDERLEG — PATA COM CINEMÁTICA INVERSA E PASSO PARABÓLICO
   * =====================================================================
   */
  class SpiderLeg {
    /**
     * @param {number} index - Índice da pata (0 a 7)
     * @param {number} side - -1 (esquerda) ou +1 (direita)
     * @param {number} pairIndex - 0 (dianteira) até 3 (traseira)
     * @param {Vec2} anchorSvg - Posição local no cefalotórax (unidades do viewBox SVG)
     * @param {Vec2} idealSvg - Posição ideal local de repouso no chão (unidades do viewBox SVG)
     * @param {number} femurLenSvg - Comprimento base do fêmur no viewBox
     * @param {number} tibiaLenSvg - Comprimento base da tíbia+tarso no viewBox
     * @param {number} bendDir - Direção anatômica de dobra do joelho (+1 ou -1)
     * @param {object} speciesCfg - Configuração biomecânica da espécie
     */
    constructor(
      index,
      side,
      pairIndex,
      anchorSvg,
      idealSvg,
      femurLenSvg,
      tibiaLenSvg,
      bendDir,
      speciesCfg,
    ) {
      this.index = index;
      this.side = side;
      this.pairIndex = pairIndex;
      this.anchorSvgBase = anchorSvg.copy();
      this.idealSvgBase = idealSvg.copy();
      this.baseFemurLenSvg = femurLenSvg;
      this.baseTibiaLenSvg = tibiaLenSvg;
      this.bendDir = bendDir;
      this.speciesCfg = speciesCfg;

      // Vetores no espaço do mundo (px da tela)
      this.anchorWorld = new Vec2();
      this.idealWorld = new Vec2();
      this.footPos = new Vec2();
      this.kneePos = new Vec2();
      this.anklePos = new Vec2();

      // Vetores resolvidos no espaço local do viewBox SVG (para atualizar os segmentos vetoriais reais)
      this.anchorSvg = anchorSvg.copy();
      this.kneeSvg = new Vec2();
      this.ankleSvg = new Vec2();
      this.footSvg = idealSvg.copy();

      // Estado do passo (Gait)
      this.tetrapodGroup = (pairIndex + (side === 1 ? 1 : 0)) % 2; // 0 = Grupo A (1,3,6,8), 1 = Grupo B (2,4,5,7)
      this.isStepping = false;
      this.stepProgress = 1;
      this.stepDuration = speciesCfg.stepDurationMin || 0.14;
      this.stepStart = new Vec2();
      this.stepTarget = new Vec2();
      this.liftHeight = 0;
      this.cooldown = 0;
      this.poseBlend = 0;
      this.renderFootWorld = new Vec2();

      // Ângulos equivalentes para compatibilidade com posturas especiais
      this.angFemurGraus = 0;
      this.angDistalGraus = 0;
    }

    /**
     * Atualiza âncora e alvo ideal no espaço do mundo usando rotação vetorial
     */
    updateTargets(st, tamPx, centroSvg, reachScale) {
      this.anchorWorld = svgParaMundo(
        this.anchorSvgBase.x,
        this.anchorSvgBase.y,
        st,
        tamPx,
        centroSvg,
      );

      // Escala o alcance radial a partir da âncora do cefalotórax
      const relIdeal = Vec2.sub(this.idealSvgBase, this.anchorSvgBase).mult(
        reachScale,
      );
      const scaledIdealSvg = Vec2.add(this.anchorSvgBase, relIdeal);
      this.idealWorld = svgParaMundo(
        scaledIdealSvg.x,
        scaledIdealSvg.y,
        st,
        tamPx,
        centroSvg,
      );
    }

    /**
     * Inicia um passo suave projetando o destino à frente via vetor velocidade
     * (translação linear + velocidade tangencial de giro no próprio eixo)
     */
    startStep(bodyVel, speedScale, stepThresholdWorld, cadenceMult = 1.0) {
      this.isStepping = true;
      this.stepProgress = 0;
      this.stepStart = this.footPos.copy();

      const cfg = this.speciesCfg;
      const speedMag = bodyVel.mag();
      const leadTime =
        ((cfg.leadTimeBase || 0.12) + 0.025 * (1 / Math.max(0.5, speedScale))) *
        (speedMag > 12 ? 1.0 : 0.4);
      const velocityProjection = Vec2.mult(bodyVel, leadTime).limit(
        stepThresholdWorld * 0.96,
      );

      // Micro-variação orgânica sutil para evitar simetria mecânica
      const jitter = Vec2.fromAngle(
        Math.random() * Math.PI * 2,
        Math.min(2.0, stepThresholdWorld * 0.065),
      );
      this.stepTarget = Vec2.add(this.idealWorld, velocityProjection).add(
        jitter,
      );

      const dMin = (cfg.stepDurationMin || 0.08) / Math.max(0.75, cadenceMult);
      const dMax = (cfg.stepDurationMax || 0.18) / Math.max(0.75, cadenceMult);
      // Passos ficam mais rápidos quando a aranha acelera ou gira bruscamente
      const velFactor = Math.min(
        1,
        speedMag / Math.max(40, (cfg.baseMaxSpeed || 70) * 1.4),
      );
      this.stepDuration = Math.max(0.045, dMax - (dMax - dMin) * velFactor);
    }

    /**
     * Avança a animação parabólica do passo (fast-lift / soft-land) e resolve a Cinemática Inversa
     * mantendo ZERO FOOT SLIDING nas patas apoiadas no solo!
     */
    updateStep(dt, st, tamPx, centroSvg, reachScale, overridePoseSvg = null) {
      if (this.cooldown > 0) this.cooldown = Math.max(0, this.cooldown - dt);

      if (overridePoseSvg) {
        // Postura especial ou micro-animação idle via IK suave (sem estalo/pop!)
        this.isStepping = false;
        this.stepProgress = 1;
        this.poseBlend = Math.min(1, this.poseBlend + dt * 11);
        const targetWorld = svgParaMundo(
          overridePoseSvg.fx,
          overridePoseSvg.fy,
          st,
          tamPx,
          centroSvg,
        );
        const followRate = Math.min(1, dt * (overridePoseSvg.snappy ? 26 : 15));
        this.footPos.lerp(targetWorld, followRate);
        const targetLift = overridePoseSvg.lift || 0;
        this.liftHeight +=
          (targetLift - this.liftHeight) * Math.min(1, dt * 16);
      } else {
        if (this.poseBlend > 0)
          this.poseBlend = Math.max(0, this.poseBlend - dt * 10);
        if (this.isStepping) {
          this.stepProgress += dt / Math.max(0.045, this.stepDuration);
          if (this.stepProgress >= 1) {
            this.stepProgress = 1;
            this.isStepping = false;
            this.footPos = this.stepTarget.copy();
            this.liftHeight = 0;
            this.cooldown =
              this.speciesCfg.gaitStyle === "heavy_cadenced" ? 0.065 : 0.024;
          } else {
            // Easing rápido no início e pouso suave (easeOutCubic) — exatamente como patas reais de aranha!
            const eased = easeOutCubic(this.stepProgress);
            // Atualiza levemente o alvo caso o corpo gire durante o voo do passo
            const liveTarget = Vec2.lerp(
              this.stepTarget,
              this.idealWorld,
              0.22,
            );
            this.footPos = Vec2.lerp(this.stepStart, liveTarget, eased);
            // Arco parabólico assimétrico: ergue rápido na decolagem e pousa macio no chão
            const arcPhase = Math.pow(this.stepProgress, 0.76);
            this.liftHeight =
              Math.sin(arcPhase * Math.PI) *
              (this.speciesCfg.liftHeightScale || 1.0);
          }
        } else {
          // PATA PLANTADA: ZERO FOOT SLIDING! footPos permanece 100% fixo nas coordenadas do mundo!
          this.liftHeight = 0;
        }
      }

      this.solveIK(st, tamPx, centroSvg, reachScale);
    }

    /**
     * Cinemática Inversa Analítica de 3 Segmentos (Fêmur -> Joelho/Patela -> Tíbia/Metatarso -> Tarso)
     * IMPORTANTE: Nunca sobrescreve this.footPos quando a pata está plantada (Zero Foot Sliding real!).
     */
    solveIK(st, tamPx, centroSvg, reachScale) {
      const cfg = this.speciesCfg;
      const scaleL = 0.74 + 0.26 * reachScale;
      const L1 = this.baseFemurLenSvg * scaleL;
      const L2 = this.baseTibiaLenSvg * scaleL;

      this.anchorSvg = this.anchorSvgBase.copy();
      const rawFootSvg = mundoParaSvg(this.footPos, st, tamPx, centroSvg);

      // Vetor da âncora até a ponta da pata no espaço do viewBox SVG
      const toFoot = Vec2.sub(rawFootSvg, this.anchorSvg);
      const rawDist = toFoot.mag();
      let dist = rawDist;

      // Clamping físico apenas na geometria renderizada (preserva dobra natural do joelho)
      const minDist = Math.abs(L1 - L2) + 3.0;
      const maxDist = (L1 + L2) * 0.955;
      if (dist < minDist) dist = minDist;
      if (dist > maxDist) dist = maxDist;

      const dir = toFoot.copy().normalize();
      if (toFoot.magSq() < 1e-6) {
        dir.set(this.side, 0);
      }

      this.footSvg = Vec2.add(this.anchorSvg, Vec2.mult(dir, dist));

      // Lei dos Cossenos: projeção 'a' ao longo de dir e altura perpendicular 'h' do joelho (patela)
      // Articulação nítida de 3 segmentos estilo vídeo de referência (joelho sempre dobrado para fora/frente ou fora/trás)
      const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
      const hRaw = Math.sqrt(Math.max(5.0, L1 * L1 - a * a));
      const maxTopDownH = dist * (cfg.topDownKneeRatio || 0.27);
      const minTopDownH = dist * 0.16;
      const h = Math.max(minTopDownH, Math.min(maxTopDownH, hRaw * 0.56));

      // Vetor perpendicular para dobrar o joelho no sentido anatômico correto
      const perp = dir.perp().mult(this.bendDir);

      // Elevação 2.5D pronunciada do joelho durante o arco do passo
      const liftOffsetSvg = perp
        .copy()
        .mult(this.liftHeight * (cfg.kneeLiftSvg || 5.0));

      // Posição exata do Joelho (Fêmur-Patela) no SVG
      this.kneeSvg = this.anchorSvg
        .copy()
        .add(Vec2.mult(dir, a))
        .add(Vec2.mult(perp, h))
        .add(liftOffsetSvg);

      // Articulação secundária Tíbia-Metatarso (Ankle) formando curva orgânica até o tarso
      const toTip = Vec2.sub(this.footSvg, this.kneeSvg);
      const tibiaCurve = cfg.tibiaCurveSvg || 3.0;
      const tipPerp = toTip
        .perp()
        .normalize()
        .mult(this.bendDir * tibiaCurve);
      this.ankleSvg = Vec2.lerp(this.kneeSvg, this.footSvg, 0.54).add(tipPerp);

      // Coordenadas de mundo APENAS para renderização de sombras 3D e Debug (NÃO sobrescreve this.footPos!)
      this.kneePos = svgParaMundo(
        this.kneeSvg.x,
        this.kneeSvg.y,
        st,
        tamPx,
        centroSvg,
      );
      this.anklePos = svgParaMundo(
        this.ankleSvg.x,
        this.ankleSvg.y,
        st,
        tamPx,
        centroSvg,
      );
      this.renderFootWorld = svgParaMundo(
        this.footSvg.x,
        this.footSvg.y,
        st,
        tamPx,
        centroSvg,
      );

      // Só arrasta o footPos real em caso extremo de hiperextensão física (evita descolamento em teleporte/fuga)
      if (!this.isStepping && rawDist > (L1 + L2) * 1.18) {
        this.footPos = this.renderFootWorld.copy();
      }
    }
  }

  /**
   * =====================================================================
   * 5. ESTADO DO MOTOR, CONTROLES EM TEMPO REAL & CACHE DE CARDS
   * =====================================================================
   */
  let canvasEl = null;
  let ctx = null;
  let dpr = 1;
  let larg = 1200;
  let alt = 800;

  let cardsCache = []; // terrainLevel 1 (cards, sidebar, painéis principais)
  let inputsCache = []; // terrainLevel 2 (hotZones: botões, inputs, números, links, textos-chave)
  let perchEdgesCache = []; // 4 bordas/molduras de cada card/sidebar para poleiro e EDGE_WALK
  let focusClearZone = null; // { left, top, right, bottom, expiresAt }
  let ultimoCacheCardsTs = 0;
  let scrollListenerRegistrado = false;

  // Controles interativos em tempo real (compatíveis com o painel de controle / Configurações / DebugHud)
  const runtimeConfig = {
    mode: "autonomous", // 'autonomous' | 'seek' | 'flee'
    speedScale: 1.0,
    reachScale: 1.0,
    showDebug: false,
    poi: null, // { pos: Vec2, life: 0, maxLife: 8.5, arrivedTime: 0 }
  };

  function registrarZonaFocoUsuario(el, duracaoMs = 4500) {
    if (!el || typeof el.getBoundingClientRect !== "function") return null;
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) return null;
    const pad = 18;
    focusClearZone = {
      left: r.left - pad,
      top: r.top - pad,
      right: r.right + pad,
      bottom: r.bottom + pad,
      cx: (r.left + r.right) * 0.5,
      cy: (r.top + r.bottom) * 0.5,
      expiresAt: performance.now() + duracaoMs,
    };
    return focusClearZone;
  }

  function obterZonaFocoUsuario() {
    if (focusClearZone && performance.now() > focusClearZone.expiresAt) {
      focusClearZone = null;
    }
    return focusClearZone;
  }

  function isInsideHotZone(x, y) {
    for (let i = 0; i < inputsCache.length; i++) {
      const h = inputsCache[i];
      if (x >= h.left && x <= h.right && y >= h.top && y <= h.bottom)
        return true;
    }
    return false;
  }

  function getElevationAt(x, y) {
    if (isInsideHotZone(x, y)) return 2;
    for (let i = 0; i < cardsCache.length; i++) {
      const c = cardsCache[i];
      if (x >= c.left && x <= c.right && y >= c.top && y <= c.bottom) return 1;
    }
    return 0;
  }

  function getNearestPerchPoint(x, y) {
    let best = null;
    let bestDist = Infinity;

    for (let i = 0; i < perchEdgesCache.length; i++) {
      const e = perchEdgesCache[i];
      const dx = e.x2 - e.x1;
      const dy = e.y2 - e.y1;
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1) continue;
      const t = Math.max(
        0.08,
        Math.min(0.92, ((x - e.x1) * dx + (y - e.y1) * dy) / lenSq),
      );
      // Desloca 6px para fora da borda para evitar cair dentro de uma hotZone interna
      const px = e.x1 + dx * t + e.nx * 6;
      const py = e.y1 + dy * t + e.ny * 6;
      if (px < 18 || px > larg - 18 || py < 18 || py > alt - 18) continue;
      if (isInsideHotZone(px, py)) continue;
      const d = Math.hypot(px - x, py - y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: px, y: py, angleDeg: e.angleDeg, edge: e, dist: d };
      }
    }

    if (best) return best;

    // Fallback seguro: borda livre mais próxima da tela
    const candidates = [
      { x: Math.max(36, Math.min(larg - 36, x)), y: 28, angleDeg: 90 },
      { x: Math.max(36, Math.min(larg - 36, x)), y: alt - 28, angleDeg: -90 },
      { x: 28, y: Math.max(36, Math.min(alt - 36, y)), angleDeg: 180 },
      { x: larg - 28, y: Math.max(36, Math.min(alt - 36, y)), angleDeg: 0 },
    ];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      const d = Math.hypot(c.x - x, c.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = { x: c.x, y: c.y, angleDeg: c.angleDeg, edge: null, dist: d };
      }
    }
    return (
      best || { x: larg * 0.5, y: 32, angleDeg: 90, edge: null, dist: 100 }
    );
  }

  function getRandomUIWaypoint(fromX = 0, fromY = 0, minDist = 220) {
    const pool = [];
    // Pontos reais nas bordas/quinas dos cards e da barra lateral
    for (let i = 0; i < perchEdgesCache.length; i++) {
      const e = perchEdgesCache[i];
      const frac = 0.2 + Math.random() * 0.6;
      const px = e.x1 + (e.x2 - e.x1) * frac;
      const py = e.y1 + (e.y2 - e.y1) * frac;
      if (px < 28 || px > larg - 28 || py < 28 || py > alt - 28) continue;
      if (isInsideHotZone(px, py)) continue;
      const d = Math.hypot(px - fromX, py - fromY);
      if (d >= minDist) {
        pool.push({ x: px, y: py, edge: e, kind: "perch_edge" });
      }
    }
    // Cantos estratégicos da tela como complemento
    const cantos = [
      { x: 48, y: 54, edge: null, kind: "corner" },
      { x: larg - 48, y: 54, edge: null, kind: "corner" },
      { x: 48, y: alt - 54, edge: null, kind: "corner" },
      { x: larg - 48, y: alt - 54, edge: null, kind: "corner" },
    ];
    for (let i = 0; i < cantos.length; i++) {
      if (Math.hypot(cantos[i].x - fromX, cantos[i].y - fromY) >= minDist) {
        pool.push(cantos[i]);
      }
    }
    if (pool.length > 0) {
      return pool[Math.floor(Math.random() * pool.length)];
    }
    return {
      x: 60 + Math.random() * Math.max(120, larg - 120),
      y: 60 + Math.random() * Math.max(120, alt - 120),
      edge: null,
      kind: "fallback",
    };
  }

  function obterCardProximoParaEsconderijo(x, y, maxDist = 110) {
    let best = null;
    let bestD = maxDist;
    for (let i = 0; i < cardsCache.length; i++) {
      const c = cardsCache[i];
      if (c.right - c.left < 110 || c.bottom - c.top < 70) continue;
      const cx = Math.max(c.left, Math.min(c.right, x));
      const cy = Math.max(c.top, Math.min(c.bottom, y));
      const d = Math.hypot(cx - x, cy - y);
      if (d < bestD) {
        bestD = d;
        // Identifica qual borda do card está mais próxima
        const dL = Math.abs(x - c.left);
        const dR = Math.abs(x - c.right);
        const dT = Math.abs(y - c.top);
        const dB = Math.abs(y - c.bottom);
        const m = Math.min(dL, dR, dT, dB);
        const lado =
          m === dL ? "left" : m === dR ? "right" : m === dT ? "top" : "bottom";
        best = { card: c, lado, dist: d };
      }
    }
    return best;
  }

  function obterElementosUI() {
    return {
      cards: cardsCache,
      inputs: inputsCache,
      perchEdges: perchEdgesCache,
      focusZone: obterZonaFocoUsuario(),
    };
  }

  function garantirCanvas(camadaEl) {
    if (!camadaEl) return null;
    if (!canvasEl || !camadaEl.contains(canvasEl)) {
      canvasEl = document.createElement("canvas");
      canvasEl.className = "canvas-ik-aranhas";
      canvasEl.setAttribute("aria-hidden", "true");
      camadaEl.insertBefore(canvasEl, camadaEl.firstChild);
      ctx = canvasEl.getContext("2d", { alpha: true });
      redimensionar(window.innerWidth || 1200, window.innerHeight || 800);
    }
    return canvasEl;
  }

  function redimensionar(w, h) {
    larg = Math.max(320, w || window.innerWidth || 1200);
    alt = Math.max(320, h || window.innerHeight || 800);
    const ehMobile =
      typeof window !== "undefined" &&
      (window.innerWidth < 768 || Boolean(window.PontoETramaAndroid));
    dpr = Math.min(
      ehMobile ? 1.5 : 2,
      (typeof window !== "undefined" && window.devicePixelRatio) || 1,
    );
    if (!canvasEl) return;
    canvasEl.width = Math.round(larg * dpr);
    canvasEl.height = Math.round(alt * dpr);
    canvasEl.style.width = `${larg}px`;
    canvasEl.style.height = `${alt}px`;
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function atualizarCacheCards(ts, forcar = false) {
    if (!scrollListenerRegistrado && typeof window !== "undefined") {
      scrollListenerRegistrado = true;
      window.addEventListener(
        "scroll",
        () => {
          ultimoCacheCardsTs = 0;
        },
        { passive: true, capture: true },
      );
      window.addEventListener(
        "resize",
        () => {
          ultimoCacheCardsTs = 0;
        },
        { passive: true },
      );
    }
    if (!forcar && ts - ultimoCacheCardsTs < 1100) return;
    ultimoCacheCardsTs = ts;

    // terrainLevel 1: Sidebar, cards principais e painéis de ferramenta
    const seletoresCards =
      ".barraLateral, .home-hero-card, .card-contador, .card-fio, .card-projeto, .bloco-config, .card-amostra, .home-metrica-card, .cabecalho";
    const els = document.querySelectorAll(seletoresCards);
    const novos = [];
    const novasBordas = [];
    for (let i = 0; i < els.length && novos.length < 20; i++) {
      const r = els[i].getBoundingClientRect();
      if (
        r.width >= 72 &&
        r.height >= 44 &&
        r.bottom > 0 &&
        r.top < alt &&
        r.right > 0 &&
        r.left < larg
      ) {
        const box = {
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
        };
        novos.push(box);
        // Extrai as 4 molduras/bordas como perchEdges (linhas de poleiro com normal externa)
        if (box.top > 12 && box.top < alt - 12) {
          novasBordas.push({
            x1: box.left,
            y1: box.top,
            x2: box.right,
            y2: box.top,
            nx: 0,
            ny: -1,
            angleDeg: 90,
            card: box,
          });
        }
        if (box.bottom > 12 && box.bottom < alt - 12) {
          novasBordas.push({
            x1: box.left,
            y1: box.bottom,
            x2: box.right,
            y2: box.bottom,
            nx: 0,
            ny: 1,
            angleDeg: -90,
            card: box,
          });
        }
        if (box.left > 12 && box.left < larg - 12) {
          novasBordas.push({
            x1: box.left,
            y1: box.top,
            x2: box.left,
            y2: box.bottom,
            nx: -1,
            ny: 0,
            angleDeg: 180,
            card: box,
          });
        }
        if (box.right > 12 && box.right < larg - 12) {
          novasBordas.push({
            x1: box.right,
            y1: box.top,
            x2: box.right,
            y2: box.bottom,
            nx: 1,
            ny: 0,
            angleDeg: 0,
            card: box,
          });
        }
      }
    }
    cardsCache = novos;
    perchEdgesCache = novasBordas;

    // terrainLevel 2 (hotZones): botões, inputs, números do contador, links de menu e títulos principais
    const seletoresHot =
      "input:not([type='hidden']):not([type='checkbox']), textarea, select, [contenteditable='true'], .botaoFerramenta, .home-atalho-btn, .btn-toque, .valor-total-pontos, .titulo-ferramenta";
    const elsIn = document.querySelectorAll(seletoresHot);
    const novosIn = [];
    for (let i = 0; i < elsIn.length && novosIn.length < 32; i++) {
      const r = elsIn[i].getBoundingClientRect();
      if (
        r.width >= 26 &&
        r.height >= 18 &&
        r.bottom > 0 &&
        r.top < alt &&
        r.right > 0 &&
        r.left < larg
      ) {
        novosIn.push({
          left: r.left,
          top: r.top,
          right: r.right,
          bottom: r.bottom,
        });
      }
    }
    inputsCache = novosIn;
  }

  function obterFatorFrestaCard(x, y, raio) {
    for (let i = 0; i < cardsCache.length; i++) {
      const c = cardsCache[i];
      const dentroX = x >= c.left - raio && x <= c.right + raio;
      const dentroY = y >= c.top - raio && y <= c.bottom + raio;
      if (!dentroX || !dentroY) continue;
      const dBorda = Math.min(
        Math.abs(x - c.left),
        Math.abs(x - c.right),
        Math.abs(y - c.top),
        Math.abs(y - c.bottom),
      );
      if (dBorda < 18) {
        return { ativo: true, intensidade: 1 - dBorda / 18, x, y };
      }
    }
    return null;
  }

  /**
   * =====================================================================
   * 6. INICIALIZAÇÃO DAS 8 INSTÂNCIAS SPIDERLEG E STEERING POR ARANHA
   * =====================================================================
   */
  function obterFaseMetacronal(par, lado) {
    const grupo = (par + (lado === 1 ? 1 : 0)) % 2;
    const atrasoPar = (3 - par) * 0.12;
    return (grupo * 0.5 + atrasoPar) % 1.0;
  }

  function inicializarPatasIK(inst) {
    const st = inst.estado;
    const cfg = obterConfigEspecie(inst.especie.id);
    const centroSvg = cfg.viewBoxSize * 0.5;
    inst._centroSvgIK = centroSvg;
    inst._speciesCfg = cfg;

    // Estado vetorial Vec2 para Steering Behaviors e telemetria de Debug
    inst._posVec = new Vec2(st.x, st.y);
    const radMov = (((st.angulo || 0) - 90) * Math.PI) / 180;
    inst._velVec = Vec2.fromAngle(radMov, cfg.baseMaxSpeed * 0.4);
    inst._accVec = new Vec2(0, 0);
    inst._lastSteeringVec = new Vec2(0, 0);
    inst._wanderAngle = (Math.random() - 0.5) * 1.5;
    inst._wanderCircleCenter = new Vec2(st.x, st.y);
    inst._wanderTargetPoint = new Vec2(st.x, st.y);

    // Estado de locomoção start-stop para Salticidae (Papa-moscas / Aranha-Pavão)
    inst._burstTimer = 0.45 + Math.random() * 0.35;
    inst._pauseScanTimer = 0;
    inst._crabSideDir = Math.random() < 0.5 ? 1 : -1;

    const esc = inst.tamPx / cfg.viewBoxSize;
    const stepThresholdWorld =
      cfg.stepThresholdSvg * esc * runtimeConfig.reachScale;
    const dirFrente = Vec2.fromAngle(radMov, 1);

    inst.ikPatas = inst.patas.map((pataDom, idx) => {
      const side = Number(pataDom.lado) || 1;
      const pairIndex = Number(pataDom.par) || 0;
      const pairCfg = cfg.pairs[pairIndex] || cfg.pairs[0];

      // Constrói âncora e alvo ideal no viewBox SVG a partir de SPECIES_CONFIG
      const anchorSvg = new Vec2(centroSvg + side * pairCfg.ax, pairCfg.ay);
      const idealSvg = new Vec2(centroSvg + side * pairCfg.ix, pairCfg.iy);

      // No sistema de coordenadas da tela (+X direita, +Y baixo, frente da aranha em -Y no SVG):
      // bendFront = true dobra o joelho para frente/fora; bendFront = false dobra para trás/fora
      const bendDir = pairCfg.bendFront ? side : -side;

      const leg = new SpiderLeg(
        idx,
        side,
        pairIndex,
        anchorSvg,
        idealSvg,
        pairCfg.f,
        pairCfg.t,
        bendDir,
        cfg,
      );

      // Cacheia referências DOM internas da pata para atualização direta dos vértices SVG
      leg.dom = {
        g: pataDom.el,
        distalG: pataDom.distalEl,
        femurPath: pataDom.el.querySelector(".pata-seg-femur"),
        distalPath: pataDom.el.querySelector(".pata-seg-distal"),
        tarsoPath: pataDom.el.querySelector(".pata-seg-tarso"),
        kneeCircle: pataDom.el.querySelector(".pata-junta-joelho"),
        ankleCircle: pataDom.el.querySelector(".pata-junta-tarso"),
        footCircle: pataDom.el.querySelector(".pata-ponta-tarso"),
        anelFemur: pataDom.el.querySelector(".pata-anel-femur"),
        anelDistal: pataDom.el.querySelector(".pata-anel-distal"),
        // Camadas exclusivas da Tarântula Golias 2.0
        goliasFemurBorda: pataDom.el.querySelector(".golias-femur-borda"),
        goliasFemurMiolo: pataDom.el.querySelector(".golias-femur-miolo"),
        goliasFemurFio: pataDom.el.querySelector(".golias-femur-fio"),
        goliasPatelaAcento: pataDom.el.querySelector(".golias-patela-acento"),
        goliasDistalBorda: pataDom.el.querySelector(".golias-distal-borda"),
        goliasDistalMiolo: pataDom.el.querySelector(".golias-distal-miolo"),
        goliasTarsoBorda: pataDom.el.querySelector(".golias-tarso-borda"),
        goliasTarsoAcento: pataDom.el.querySelector(".golias-tarso-acento"),
        goliasCerdasFemurL: pataDom.el.querySelector(".golias-cerdas-femur-l"),
        goliasCerdasFemurC: pataDom.el.querySelector(".golias-cerdas-femur-c"),
        goliasCerdasDistalL: pataDom.el.querySelector(
          ".golias-cerdas-distal-l",
        ),
        goliasCerdasDistalC: pataDom.el.querySelector(
          ".golias-cerdas-distal-c",
        ),
        goliasGarras: pataDom.el.querySelector(".golias-garras"),
      };

      // Remove qualquer rotação rígida antiga dos grupos <g>, pois os próprios vértices (A -> K -> M -> F) são atualizados via IK
      pataDom.el.removeAttribute("transform");
      if (pataDom.distalEl) pataDom.distalEl.removeAttribute("transform");

      leg.updateTargets(st, inst.tamPx, centroSvg, runtimeConfig.reachScale);

      // Defasagem metacronal inicial para que as 8 patas já comecem em marcha alternada tetrapodal
      const faseGait = obterFaseMetacronal(pairIndex, side);
      const offsetIni = (faseGait - 0.45) * stepThresholdWorld * 0.72;
      leg.footPos = Vec2.sub(leg.idealWorld, Vec2.mult(dirFrente, offsetIni));
      leg.stepStart = leg.footPos.copy();
      leg.stepTarget = leg.idealWorld.copy();
      leg.cooldown = (1 - faseGait) * 0.06;
      leg.solveIK(st, inst.tamPx, centroSvg, runtimeConfig.reachScale);

      return leg;
    });

    inst._angAntIK = st.angulo;
    inst._xAntIK = st.x;
    inst._yAntIK = st.y;
    inst._inerciaAbd = 0;
    inst._velInerciaAbd = 0;
    inst._headSaccadeAng = 0;
    inst._headSaccadeTimer = 0;

    aplicarGeometriaVetorialPatasSVG(inst);
  }

  /**
   * Regra biomecânica de marcha tetrapode estrita (Grupo A: 1,3,6,8 vs Grupo B: 2,4,5,7):
   * Uma pata só inicia um passo quando nenhuma pata do grupo tetrapode oposto está no ar
   * (ou seja, sempre garante 4 patas firmemente apoiadas no solo formando base estável!).
   */
  function canLegStep(legs, leg) {
    const strict = leg.speciesCfg && leg.speciesCfg.strictTetrapod !== false;
    for (let i = 0; i < legs.length; i++) {
      const other = legs[i];
      if (other.index === leg.index || !other.isStepping) continue;
      if (strict && other.tetrapodGroup !== leg.tetrapodGroup) {
        return false;
      }
      if (other.pairIndex === leg.pairIndex && other.side !== leg.side) {
        return false;
      }
      if (
        other.side === leg.side &&
        Math.abs(other.pairIndex - leg.pairIndex) === 1
      ) {
        return false;
      }
    }
    return true;
  }

  /**
   * =====================================================================
   * 7. STEERING BEHAVIORS (WANDER, ARRIVE/SEEK, FLEE, WALL AVOIDANCE)
   * =====================================================================
   */
  // Ruído suave 1D (soma de 3 senoides com frequências irracionais) para Wander Steering orgânico sem trancos
  function smoothNoise1D(t, seed = 0) {
    return (
      Math.sin(t * 0.73 + seed * 1.9) * 0.55 +
      Math.sin(t * 1.67 + seed * 3.7) * 0.3 +
      Math.sin(t * 3.11 + seed * 5.3) * 0.15
    );
  }

  /**
   * Calcula vetor de Wander Steering + Tigmotaxia (atração suave a bordas da tela e contornos de cards)
   * Retorna { targetAngleDeg, inOpenCenter, nearCorner } para o motor comportamental.
   */
  function calcularDirecaoOrganica(inst, dt, headingDeg, tempoVida) {
    const x = inst.estado.x;
    const y = inst.estado.y;
    const tam = inst.tamPx || 54;
    const seed = (inst.uid || 1) * 1.37;

    // 1. Círculo de Wander projetado à frente com ruído suave 1D
    const radAtual = ((headingDeg - 90) * Math.PI) / 180;
    const circleDist = Math.max(46, tam * 1.05);
    const circleRadius = Math.max(26, tam * 0.62);
    const noiseVal = smoothNoise1D(tempoVida * 0.85, seed);
    inst._wanderAngle = (inst._wanderAngle || 0) + noiseVal * 1.85 * dt;
    // Mantém o ângulo de wander oscilando naturalmente sem espiralar indefinidamente
    inst._wanderAngle *= Math.pow(0.72, dt);

    const cx = x + Math.cos(radAtual) * circleDist;
    const cy = y + Math.sin(radAtual) * circleDist;
    const wx = cx + Math.cos(radAtual + inst._wanderAngle * 1.4) * circleRadius;
    const wy = cy + Math.sin(radAtual + inst._wanderAngle * 1.4) * circleRadius;

    let steerX = wx - x;
    let steerY = wy - y;
    const steerLen = Math.hypot(steerX, steerY) || 1;
    steerX /= steerLen;
    steerY /= steerLen;

    // 2. Tigmotaxia: atração suave às bordas da tela e contornos de cards da interface
    const edgeBand = Math.max(68, Math.min(130, tam * 1.65));
    const dLeft = x;
    const dRight = larg - x;
    const dTop = y;
    const dBottom = alt - y;
    const minEdge = Math.min(dLeft, dRight, dTop, dBottom);

    let inOpenCenter = minEdge > edgeBand * 1.45;
    let nearCorner = false;

    // Verifica proximidade com bordas de cards reais da tela
    let bestCardDist = 9999;
    let cardPullX = 0;
    let cardPullY = 0;
    for (let i = 0; i < cardsCache.length; i++) {
      const c = cardsCache[i];
      const clampedX = Math.max(c.left, Math.min(c.right, x));
      const clampedY = Math.max(c.top, Math.min(c.bottom, y));
      const dxC = clampedX - x;
      const dyC = clampedY - y;
      const dC = Math.hypot(dxC, dyC);
      if (dC < bestCardDist) {
        bestCardDist = dC;
        if (dC > 4 && dC < edgeBand * 1.35) {
          // Atração suave para a borda do card + componente tangencial para contornar
          const nxC = dxC / dC;
          const nyC = dyC / dC;
          const dirContorno = inst.uid % 2 === 0 ? 1 : -1;
          const tangX = -nyC * dirContorno;
          const tangY = nxC * dirContorno;
          const pesoBorda = dC < 24 ? 0.15 : 0.42;
          cardPullX = nxC * pesoBorda + tangX * 0.52;
          cardPullY = nyC * pesoBorda + tangY * 0.52;
        }
        // Detecta proximidade de quina de card para pausar e espiar
        const dQuina = Math.min(
          Math.hypot(x - c.left, y - c.top),
          Math.hypot(x - c.right, y - c.top),
          Math.hypot(x - c.right, y - c.bottom),
          Math.hypot(x - c.left, y - c.bottom),
        );
        if (dQuina < 30) nearCorner = true;
      }
    }

    if (bestCardDist < edgeBand) {
      inOpenCenter = false;
      steerX += cardPullX * 0.55;
      steerY += cardPullY * 0.55;
    }

    // Repulsão suave muito perto da parede (para circular rente sem sair antes da hora)
    const wallMargin = Math.max(38, tam * 0.65);
    if (x < wallMargin) steerX += (1 - x / wallMargin) * 1.45;
    else if (x > larg - wallMargin)
      steerX -= (1 - (larg - x) / wallMargin) * 1.45;
    if (y < wallMargin) steerY += (1 - y / wallMargin) * 1.45;
    else if (y > alt - wallMargin)
      steerY -= (1 - (alt - y) / wallMargin) * 1.45;

    // Atualiza visualização de Debug do círculo de Wander
    if (inst._wanderCircleCenter) inst._wanderCircleCenter.set(cx, cy);
    if (inst._wanderTargetPoint) inst._wanderTargetPoint.set(wx, wy);

    const targetAngleDeg = (Math.atan2(steerY, steerX) * 180) / Math.PI + 90;
    return { targetAngleDeg, inOpenCenter, nearCorner };
  }

  function computeWander(inst, dt, maxSpeed, maxForce) {
    const circleDist = Math.max(42, inst.tamPx * 0.95);
    const circleRadius = Math.max(24, inst.tamPx * 0.55);
    const noiseVal = smoothNoise1D(
      (inst.tempoVida || 0) * 0.9,
      (inst.uid || 1) * 1.37,
    );
    inst._wanderAngle += noiseVal * 2.4 * dt;
    inst._wanderAngle *= Math.pow(0.75, dt);

    const radFrente = (((inst.estado.angulo || 0) - 90) * Math.PI) / 180;
    const forward =
      inst._velVec.magSq() > 4
        ? inst._velVec.copy().normalize()
        : Vec2.fromAngle(radFrente);

    inst._wanderCircleCenter = Vec2.add(
      inst._posVec,
      Vec2.mult(forward, circleDist),
    );
    const displacement = Vec2.fromAngle(
      radFrente + inst._wanderAngle,
      circleRadius,
    );
    inst._wanderTargetPoint = Vec2.add(inst._wanderCircleCenter, displacement);

    const desired = Vec2.sub(inst._wanderTargetPoint, inst._posVec).setMag(
      maxSpeed * 0.82,
    );
    return Vec2.sub(desired, inst._velVec).limit(maxForce * 0.8);
  }

  function computeArrive(
    pos,
    vel,
    target,
    maxSpeed,
    maxForce,
    slowRadius = 105,
  ) {
    const desired = Vec2.sub(target, pos);
    const d = desired.mag();
    if (d < 4) {
      return Vec2.mult(vel, -2.5).limit(maxForce);
    }
    let speed = maxSpeed;
    if (d < slowRadius) {
      speed = maxSpeed * (d / slowRadius);
    }
    desired.setMag(speed);
    return Vec2.sub(desired, vel).limit(maxForce);
  }

  function computeFlee(
    pos,
    vel,
    threatPos,
    maxSpeed,
    maxForce,
    panicRadius = 260,
  ) {
    const away = Vec2.sub(pos, threatPos);
    const d = away.mag();
    if (d > panicRadius || d < 0.001) {
      return new Vec2(0, 0);
    }
    const urgency = 1 - d / panicRadius;
    const desired = away.setMag(maxSpeed * (0.95 + urgency * 0.6));
    return Vec2.sub(desired, vel).limit(maxForce * (1.25 + urgency * 0.9));
  }

  function computeWallAvoidance(pos, vel, width, height, maxSpeed, maxForce) {
    const margin = Math.max(48, Math.min(115, Math.min(width, height) * 0.16));
    const desired = new Vec2(0, 0);
    let nearWall = false;

    if (pos.x < margin) {
      desired.x = maxSpeed * Math.max(0, 1 - pos.x / margin);
      nearWall = true;
    } else if (pos.x > width - margin) {
      desired.x = -maxSpeed * Math.max(0, 1 - (width - pos.x) / margin);
      nearWall = true;
    }

    if (pos.y < margin) {
      desired.y = maxSpeed * Math.max(0, 1 - pos.y / margin);
      nearWall = true;
    } else if (pos.y > height - margin) {
      desired.y = -maxSpeed * Math.max(0, 1 - (height - pos.y) / margin);
      nearWall = true;
    }

    if (!nearWall || desired.magSq() < 1e-8) return new Vec2(0, 0);
    desired.setMag(maxSpeed);
    return Vec2.sub(desired, vel).limit(maxForce * 1.9);
  }

  /**
   * =====================================================================
   * 8. ATUALIZAÇÃO DE FÍSICA, BIOMECÂNICA E IK A CADA FRAME
   * =====================================================================
   */
  function diffAnguloGraus(a, b) {
    return ((a - b + 540) % 360) - 180;
  }

  // Gera cerdas inclinadas para trás acompanhando o fluxo natural das patas da Tarântula Golias
  // (sem efeito "escova de garrafa" a 90°!)
  function gerarCerdasSegmentoGolias(
    x1,
    y1,
    x2,
    y2,
    comp,
    passos,
    seed,
    baseOff = 4.2,
  ) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 3) return "";
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    let d = "";
    for (let k = 1; k <= passos; k++) {
      const t = k / (passos + 0.45);
      const bx = x1 + dx * t;
      const by = y1 + dy * t;
      const vari = ((k * 13 + seed * 7) % 10) / 10;
      const c = comp * (0.76 + vari * 0.36);
      // Inclinação pronunciada acompanhando o fluxo do segmento (evita cerdas espetadas a 90°)
      const tilt = 0.92 + (vari - 0.5) * 0.22;
      for (const s of [-1, 1]) {
        const rx = bx + nx * s * baseOff;
        const ry = by + ny * s * baseOff;
        const ex = rx + (nx * s * 0.58 + ux * tilt) * c;
        const ey = ry + (ny * s * 0.58 + uy * tilt) * c;
        d += `M${rx.toFixed(1)} ${ry.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)} `;
      }
    }
    return d;
  }

  // Calcula postura especial em coordenadas SVG quando a aranha realiza um comportamento não-locomotor
  function obterPosturaEspecialSvg(inst, leg, flags, t) {
    const centroSvg = inst._centroSvgIK || 60;
    const s = leg.side;
    const p = leg.pairIndex;
    const ideal = leg.idealSvgBase;

    if (flags.segurada) {
      // Aranha pega no ar: todas as 8 patas se debatem rapidamente e fora de fase tentando alcançar apoio
      const freq = 26 + (p % 2) * 5;
      const fase = t * freq + p * 1.75 + (s === 1 ? 0 : Math.PI * 0.85);
      const chuteX = Math.sin(fase) * 14 + Math.cos(fase * 0.63) * 6;
      const chuteY = Math.cos(fase * 1.15) * 13 + Math.sin(fase * 0.5) * 5;
      const biasY = p <= 1 ? -5 : 5;
      return {
        fx: ideal.x + s * (6 + chuteX * 0.55),
        fy: ideal.y + biasY + chuteY,
        lift: 0.7 + 0.3 * Math.abs(Math.sin(fase)),
        snappy: true,
      };
    }

    if (flags.camuflagemGalhinho) {
      // Postura Tetragnatha: patas alinhadas junto ao eixo longitudinal do corpo
      const fx = centroSvg + s * (p <= 1 ? 8 + p * 3 : 9 + (3 - p) * 3);
      const fy = p <= 1 ? 6 + p * 8 : 112 - (3 - p) * 8;
      return { fx, fy, lift: 0 };
    }
    if (flags.chuteUrticante && p === 3) {
      // Golias raspando o 4º par traseiro no abdômen
      const osc = Math.sin(t * 44 + (s === 1 ? Math.PI : 0)) * 12;
      return {
        fx: centroSvg + s * (32 + osc),
        fy: 146 + Math.abs(osc),
        lift: 0.5,
      };
    }
    if (inst && inst.especie && inst.especie.id === "aranha_pavao") {
      if (flags.dancaPavao && p === 2) {
        // Aranha-Pavão: 3º par (robusto, pontas claras) erguido bem acima da cabeça, acenando alternado
        const aceno = Math.sin(t * 9 + (s === 1 ? 0 : Math.PI)) * 7;
        return {
          fx: centroSvg + s * (30 + aceno * 0.6),
          fy: 14 + aceno,
          lift: 1.0,
        };
      }
      if (flags.cortejoExibicao && (p === 0 || p === 2)) {
        // Semáforos exclusivos da Aranha-Pavão (Maratus) com 1º e 3º pares erguidos e vibrantes
        const osc = Math.sin(t * 18 + s) * 8;
        return {
          fx: ideal.x + s * (10 + osc),
          fy: ideal.y - (p === 0 ? 10 : 18) + Math.cos(t * 16) * 5,
          lift: 0.85,
        };
      }
      if ((flags.cortejoZigueZague || flags.dancaCortejo) && p === 0) {
        const osc = Math.sin(t * 11) * 6;
        return { fx: ideal.x + s * (12 + osc), fy: ideal.y - 8, lift: 0.75 };
      }
    }
    if (flags.disputaCombate && p <= 1) {
      const golpe = Math.sin(t * 28 + (s === 1 ? 0 : Math.PI) + p) * 11;
      return {
        fx: ideal.x - s * 8 + golpe,
        fy: ideal.y - 10 - Math.abs(golpe) * 0.5,
        lift: 0.7,
      };
    }
    if (flags.disputaEsgrima && p === 0) {
      const toque = Math.sin(t * 24 + (s === 1 ? 0 : Math.PI * 0.85)) * 12;
      return {
        fx: ideal.x - s * 10 + s * toque * 0.4,
        fy: ideal.y - 10 + toque,
        lift: 0.8,
      };
    }
    if (
      (flags.disputaAmeaca || flags.emDefesa || flags.armandoBoteGolias) &&
      p <= 1
    ) {
      const vib = Math.sin(t * 18 + s) * 4;
      return { fx: ideal.x + s * (8 + vib), fy: ideal.y - 10, lift: 0.65 };
    }
    if (flags.arremessandoSeda && p === 3) {
      const osc = Math.sin(t * 24 + (s === 1 ? Math.PI : 0)) * 14;
      return { fx: ideal.x - s * 10 + osc, fy: ideal.y - 8, lift: 0.6 };
    }
    if (flags.agachando || flags.preparandoSalto) {
      // Preparação real de salto (Salticidae / Papa-moscas):
      // - Pares traseiros III e IV (p = 2, 3) recolhem e flexionam profundamente junto ao corpo como molas carregadas!
      // - Par I dianteiro (p = 0) ergue-se e abre levemente mirando o alvo do salto!
      if (p === 0) {
        const mira = Math.sin(t * 28) * 2.2;
        return { fx: ideal.x - s * 4, fy: ideal.y - 7 + mira, lift: 0.72 };
      }
      if (p === 1) {
        return { fx: ideal.x + s * 3, fy: ideal.y + 4, lift: 0.2 };
      }
      if (p === 2) {
        return { fx: ideal.x - s * 7, fy: ideal.y - 9, lift: 0.35 };
      }
      // p === 3 (4º par propulsor principal)
      return { fx: ideal.x - s * 6, fy: ideal.y - 12, lift: 0.4 };
    }
    if (flags.noAr || flags.boteHidraulico) {
      // Durante o salto balístico veloz:
      // - Pares dianteiros I e II estendem-se para frente prontos para agarrar/aterrissar!
      // - Pares traseiros III e IV ficam esticados para trás pelo impulso explosivo da catapulta!
      if (p <= 1) {
        return {
          fx: ideal.x - s * 6,
          fy: ideal.y - 11,
          lift: 0.95,
          snappy: true,
        };
      }
      return {
        fx: ideal.x - s * 5,
        fy: ideal.y + 10,
        lift: 0.85,
        snappy: true,
      };
    }
    if (flags.vibrandoTeia) {
      // Argiope web pumping: postura em X pulsando ritmicamente para confundir predadores
      const osc = Math.sin(t * 32 + p) * 4.5;
      const xOff = p === 0 ? -10 : p === 1 ? -14 : p === 2 ? -14 : -9;
      const yOff = p === 0 ? -8 : p === 1 ? -18 : p === 2 ? 18 : 8;
      return {
        fx: ideal.x + s * (xOff + osc * 0.5),
        fy: ideal.y + yOff + osc,
        lift: 0.25,
        snappy: true,
      };
    }
    if (flags.emPosturaX) {
      // Argiope postura cruciforme icônica em "X": pares I+II unidos à frente e III+IV unidos atrás!
      const resp = Math.sin(t * 1.6 + p) * 1.1;
      if (p === 0) {
        const pluck = flags.beliscando && s === 1 ? Math.sin(t * 16) * 7.5 : 0;
        return {
          fx: ideal.x - s * 7 + pluck * 0.4,
          fy: ideal.y + 3 + pluck,
          lift: flags.beliscando && s === 1 ? 0.55 : 0.08,
        };
      }
      if (p === 1) {
        return { fx: ideal.x - s * 13, fy: ideal.y - 16 + resp, lift: 0.05 };
      }
      if (p === 2) {
        return { fx: ideal.x - s * 13, fy: ideal.y + 16 + resp, lift: 0.05 };
      }
      return { fx: ideal.x - s * 7, fy: ideal.y - 3 + resp, lift: 0.05 };
    }
    if (flags.tateandoCursor && p === 0) {
      // Papa-Moscas tateia curiosamente o cursor com o 1º par dianteiro
      if (s === 1) {
        const tap = Math.sin(t * 13) * 6.5;
        return {
          fx: centroSvg + 14 + tap * 0.4,
          fy: ideal.y - 10 + tap,
          lift: 0.8,
        };
      }
      return { fx: ideal.x - s * 3, fy: ideal.y - 5, lift: 0.45 };
    }
    if (flags.bebendoAgua && p === 0) {
      // Apoia delicadamente as patas dianteiras nas bordas da gota de orvalho
      return { fx: centroSvg + s * 18, fy: ideal.y + 5, lift: 0.15 };
    }
    if (flags.espreguicando) {
      // Espreguiçar gradual pós-soneca: estica par I bem à frente e par IV bem para trás
      if (p === 0) return { fx: ideal.x - s * 5, fy: ideal.y - 12, lift: 0.45 };
      if (p === 3) return { fx: ideal.x - s * 4, fy: ideal.y + 12, lift: 0.35 };
      return null;
    }
    if (flags.encolhida) {
      // Cochilo: recolhe todas as patas mais próximas do corpo enquanto z abaixa
      const tuck = p <= 1 ? 0.72 : 0.75;
      return {
        fx: leg.anchorSvgBase.x + (ideal.x - leg.anchorSvgBase.x) * tuck,
        fy: leg.anchorSvgBase.y + (ideal.y - leg.anchorSvgBase.y) * tuck,
        lift: 0,
      };
    }

    // 5 Micro-animações de pausa em repouso (IDLE) 100% via IK suave (sem transform rígido!)
    if (!flags.andando && !flags.noAr && inst.comportamentoAtual) {
      const tm = inst.tempoComportamento || 0;
      const bocaY = centroSvg * 0.62;
      if (
        inst.comportamentoAtual === "banho_completo" ||
        inst.comportamentoAtual === "grooming"
      ) {
        // Grooming: leva uma pata dianteira até as quelíceras/pedipalpos e faz 3-5 passadas ritmadas, trocando de pata!
        const seq =
          inst.comportamentoAtual === "banho_completo"
            ? [
                { par: 0, lado: -1 },
                { par: 0, lado: 1 },
                { par: 1, lado: -1 },
                { par: 1, lado: 1 },
              ]
            : [
                { par: 0, lado: -1 },
                { par: 0, lado: 1 },
              ];
        const atual = seq[Math.floor(tm / 0.82) % seq.length];
        if (p === atual.par && s === atual.lado) {
          const stroke = Math.sin(tm * 18) * 5.2;
          return {
            fx: centroSvg + s * (7.5 + Math.abs(stroke) * 0.4),
            fy: bocaY - 3 + stroke,
            lift: 0.85,
          };
        }
      } else if (inst.comportamentoAtual === "soneca_espreguica") {
        // Cochilar e se espreguiçar: 0-1.5s encolhida relaxada -> 1.5-2.15s estica par I -> 2.15-2.8s estica par IV
        if (tm < 1.55) {
          const tuck = 0.76;
          return {
            fx: leg.anchorSvgBase.x + (ideal.x - leg.anchorSvgBase.x) * tuck,
            fy: leg.anchorSvgBase.y + (ideal.y - leg.anchorSvgBase.y) * tuck,
            lift: 0,
          };
        } else if (tm < 2.18 && p === 0) {
          const ext = Math.sin(((tm - 1.55) / 0.63) * Math.PI);
          return {
            fx: ideal.x - s * 4 * ext,
            fy: ideal.y - 11 * ext,
            lift: 0.45 * ext,
          };
        } else if (tm >= 2.18 && tm < 2.85 && p === 3) {
          const ext = Math.sin(((tm - 2.18) / 0.67) * Math.PI);
          return {
            fx: ideal.x - s * 3 * ext,
            fy: ideal.y + 11 * ext,
            lift: 0.4 * ext,
          };
        }
      } else if (inst.comportamentoAtual === "probing" && p === 0) {
        // Tateia o ar à frente alternando delicadamente as 2 patas dianteiras
        const wave = Math.sin(tm * 5.2 + (s === 1 ? Math.PI : 0));
        const lift = Math.max(0, wave) * 0.65;
        return { fx: ideal.x - s * 4 * lift, fy: ideal.y - 7 * lift, lift };
      } else if (inst.comportamentoAtual === "escovar_cerdas" && p === 3) {
        const ladoAtivo = Math.floor(tm / 1.05) % 2 === 0 ? -1 : 1;
        if (s === ladoAtivo) {
          const brush = Math.sin(tm * 13) * 8;
          return {
            fx: centroSvg + s * (20 + Math.abs(brush) * 0.5),
            fy: centroSvg * 1.48 + brush,
            lift: 0.6,
          };
        }
      } else if (
        inst.comportamentoAtual === "beliscar_teia" &&
        p === 0 &&
        s === 1
      ) {
        // Web Plucking: puxa e solta um fio 2-3 vezes rapidamente
        const pluck = Math.sin(tm * 19) * 6.5;
        return {
          fx: ideal.x - s * 3 + pluck * 0.3,
          fy: ideal.y - 4 + pluck,
          lift: 0.55,
        };
      }
    }
    return null;
  }

  // Corredores angulares exclusivos (em radianos a partir da frente -Y = 0° até trás +Y = 180°)
  // Garantem matematicamente que 2 patas adjacentes do mesmo lado JAMAIS se cruzem em "X"!
  // Par 0: 14°..45° | Par 1: 55°..85° | Par 2: 96°..126° | Par 3: 136°..168°
  const LEG_CORRIDORS = [
    { min: 0.24, max: 0.78 },
    { min: 0.96, max: 1.48 },
    { min: 1.67, max: 2.2 },
    { min: 2.37, max: 2.93 },
  ];

  function obterCentroCorredorSvg(inst, centroSvg) {
    return inst.especie.id === "tarantula_golias"
      ? { x: centroSvg, y: 76 }
      : { x: centroSvg, y: centroSvg * 0.88 };
  }

  function calcularAnguloCorredor(px, py, cx, cy, side) {
    const vx = Math.max(0.5, (px - cx) * side);
    const vy = py - cy;
    return Math.atan2(vx, -vy);
  }

  function projetarNoCorredor(px, py, cx, cy, side, minAng, maxAng) {
    const dx = px - cx;
    const dy = py - cy;
    const r = Math.max(4, Math.hypot(dx, dy));
    const vx = (px - cx) * side;
    const angAtual = Math.atan2(Math.max(0.5, vx), -dy);
    const angClamped = Math.max(minAng, Math.min(maxAng, angAtual));
    if (Math.abs(angClamped - angAtual) < 1e-4 && vx >= 0.5) {
      return { x: px, y: py, ang: angAtual, r, clamped: false };
    }
    return {
      x: cx + side * Math.sin(angClamped) * r,
      y: cy - Math.cos(angClamped) * r,
      ang: angClamped,
      r,
      clamped: true,
    };
  }

  /**
   * Garante matematicamente que NENHUMA pata cruze ou entre dentro de outra em TODAS as 7 espécies!
   * Cada um dos 4 pares de cada lado é mantido estritamente dentro de sua fatia angular exclusiva
   * (joelho, tornozelo e ponta do pé), com espaçamento angular mínimo garantido entre patas vizinhas.
   * Ajusta APENAS coordenadas de renderização (footSvg/kneeSvg/ankleSvg); nunca sobrescreve leg.footPos!
   */
  function aplicarSeparacaoRadialPatas(inst, st, centroSvg, flags = {}) {
    if (!inst.ikPatas || inst.ikPatas.length < 8) return;
    // Posturas intencionais que unem pares (ex.: Argiope em "X", camuflagem galhinho, aceno Pavão)
    if (
      flags.emPosturaX ||
      flags.vibrandoTeia ||
      flags.camuflagemGalhinho ||
      flags.dancaPavao ||
      flags.cortejoExibicao
    ) {
      return;
    }

    const cfg = inst._speciesCfg || obterConfigEspecie(inst.especie.id);
    const ehGolias = inst.especie.id === "tarantula_golias";
    const c = obterCentroCorredorSvg(inst, centroSvg);
    // Folga angular mínima adicional entre patas vizinhas (maior na Golias por ter membros mais largos)
    const minAngGap = ehGolias ? 0.3 : 0.24; // ~17° Golias, ~14° demais espécies

    for (const side of [-1, 1]) {
      const legsSide = inst.ikPatas
        .filter((l) => l.side === side)
        .sort((a, b) => a.pairIndex - b.pairIndex);

      // 1. Mantém footSvg e kneeSvg dentro do corredor angular exclusivo de cada par
      const footAngs = [];
      const kneeAngs = [];
      const footRadii = [];
      const kneeRadii = [];

      for (let i = 0; i < legsSide.length; i++) {
        const leg = legsSide[i];
        const corr = LEG_CORRIDORS[leg.pairIndex] || LEG_CORRIDORS[0];
        const pf = projetarNoCorredor(
          leg.footSvg.x,
          leg.footSvg.y,
          c.x,
          c.y,
          side,
          corr.min,
          corr.max,
        );
        const pk = projetarNoCorredor(
          leg.kneeSvg.x,
          leg.kneeSvg.y,
          c.x,
          c.y,
          side,
          corr.min,
          corr.max,
        );
        leg._corridorClamped = pf.clamped;
        footAngs.push(pf.ang);
        footRadii.push(pf.r);
        kneeAngs.push(pk.ang);
        kneeRadii.push(pk.r);
      }

      // 2. Ordem estritamente crescente (theta_0 < theta_1 < theta_2 < theta_3) com folga angular mínima
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < legsSide.length - 1; i++) {
          if (footAngs[i + 1] - footAngs[i] < minAngGap) {
            const mid = (footAngs[i] + footAngs[i + 1]) * 0.5;
            const cFront = LEG_CORRIDORS[legsSide[i].pairIndex];
            const cBack = LEG_CORRIDORS[legsSide[i + 1].pairIndex];
            footAngs[i] = Math.max(
              cFront.min,
              Math.min(cFront.max, mid - minAngGap * 0.5),
            );
            footAngs[i + 1] = Math.max(
              cBack.min,
              Math.min(cBack.max, mid + minAngGap * 0.5),
            );
          }
          if (kneeAngs[i + 1] - kneeAngs[i] < minAngGap) {
            const midK = (kneeAngs[i] + kneeAngs[i + 1]) * 0.5;
            const cFront = LEG_CORRIDORS[legsSide[i].pairIndex];
            const cBack = LEG_CORRIDORS[legsSide[i + 1].pairIndex];
            kneeAngs[i] = Math.max(
              cFront.min,
              Math.min(cFront.max, midK - minAngGap * 0.5),
            );
            kneeAngs[i + 1] = Math.max(
              cBack.min,
              Math.min(cBack.max, midK + minAngGap * 0.5),
            );
          }
        }
      }

      // 3. Reconstrói footSvg, kneeSvg e ankleSvg (também dentro do corredor exclusivo!)
      for (let i = 0; i < legsSide.length; i++) {
        const leg = legsSide[i];
        const corr = LEG_CORRIDORS[leg.pairIndex] || LEG_CORRIDORS[0];
        leg.footSvg.x = c.x + side * Math.sin(footAngs[i]) * footRadii[i];
        leg.footSvg.y = c.y - Math.cos(footAngs[i]) * footRadii[i];
        leg.kneeSvg.x = c.x + side * Math.sin(kneeAngs[i]) * kneeRadii[i];
        leg.kneeSvg.y = c.y - Math.cos(kneeAngs[i]) * kneeRadii[i];

        const toTip = Vec2.sub(leg.footSvg, leg.kneeSvg);
        const tipPerp = toTip
          .perp()
          .normalize()
          .mult(leg.bendDir * (cfg.tibiaCurveSvg || 3.0));
        const rawAnkle = Vec2.lerp(leg.kneeSvg, leg.footSvg, 0.54).add(tipPerp);
        const pa = projetarNoCorredor(
          rawAnkle.x,
          rawAnkle.y,
          c.x,
          c.y,
          side,
          corr.min,
          corr.max,
        );
        leg.ankleSvg.x = pa.x;
        leg.ankleSvg.y = pa.y;

        leg.kneePos = svgParaMundo(
          leg.kneeSvg.x,
          leg.kneeSvg.y,
          st,
          inst.tamPx,
          centroSvg,
        );
        leg.anklePos = svgParaMundo(
          leg.ankleSvg.x,
          leg.ankleSvg.y,
          st,
          inst.tamPx,
          centroSvg,
        );
        leg.renderFootWorld = svgParaMundo(
          leg.footSvg.x,
          leg.footSvg.y,
          st,
          inst.tamPx,
          centroSvg,
        );
      }
    }
  }

  /**
   * Atualiza diretamente os atributos "d", "cx" e "cy" dos segmentos vetoriais SVG de cada pata
   * a partir da solução exata (anchorSvg -> kneeSvg -> ankleSvg -> footSvg) de SpiderLeg.solveIK()!
   */
  function aplicarGeometriaVetorialPatasSVG(inst) {
    if (!inst.ikPatas) return;
    const ehGolias = inst.especie.id === "tarantula_golias";

    for (let i = 0; i < inst.ikPatas.length; i++) {
      const leg = inst.ikPatas[i];
      const dom = leg.dom;
      if (!dom) continue;

      const ax = leg.anchorSvg.x;
      const ay = leg.anchorSvg.y;
      const kx = leg.kneeSvg.x;
      const ky = leg.kneeSvg.y;
      const mx = leg.ankleSvg.x;
      const my = leg.ankleSvg.y;
      const fx = leg.footSvg.x;
      const fy = leg.footSvg.y;

      // Chave de cache para evitar mutação DOM redundante quando a pata está 100% imóvel
      const cacheKey = `${ax.toFixed(1)},${ay.toFixed(1)},${kx.toFixed(1)},${ky.toFixed(1)},${mx.toFixed(1)},${my.toFixed(1)},${fx.toFixed(1)},${fy.toFixed(1)}`;
      if (leg._lastSvgKey === cacheKey) continue;
      leg._lastSvgKey = cacheKey;

      if (ehGolias) {
        // Ponto intermediário do fêmur para leve curvatura orgânica da coxa/trocanter até o joelho
        const fMidX = (ax + kx) * 0.5 + (kx - ax) * 0.04;
        const fMidY = (ay + ky) * 0.5 - (ky - ay) * 0.04;
        const dFemur = `M${ax.toFixed(1)} ${ay.toFixed(1)} L${fMidX.toFixed(1)} ${fMidY.toFixed(1)} L${kx.toFixed(1)} ${ky.toFixed(1)}`;
        const dTibia = `M${kx.toFixed(1)} ${ky.toFixed(1)} L${mx.toFixed(1)} ${my.toFixed(1)}`;
        const dTarso = `M${mx.toFixed(1)} ${my.toFixed(1)} L${fx.toFixed(1)} ${fy.toFixed(1)}`;

        if (dom.goliasFemurBorda)
          dom.goliasFemurBorda.setAttribute("d", dFemur);
        if (dom.goliasFemurMiolo)
          dom.goliasFemurMiolo.setAttribute("d", dFemur);
        if (dom.goliasFemurFio)
          dom.goliasFemurFio.setAttribute(
            "d",
            `M${ax.toFixed(1)} ${ay.toFixed(1)} L${kx.toFixed(1)} ${ky.toFixed(1)}`,
          );

        // Faixa patelar de destaque exatamente sobre a articulação do joelho (kx, ky)
        if (dom.goliasPatelaAcento) {
          const p1x = ax + (kx - ax) * 0.68;
          const p1y = ay + (ky - ay) * 0.68;
          const p2x = kx + (mx - kx) * 0.32;
          const p2y = ky + (my - ky) * 0.32;
          dom.goliasPatelaAcento.setAttribute(
            "d",
            `M${p1x.toFixed(1)} ${p1y.toFixed(1)} L${kx.toFixed(1)} ${ky.toFixed(1)} L${p2x.toFixed(1)} ${p2y.toFixed(1)}`,
          );
        }

        if (dom.goliasDistalBorda)
          dom.goliasDistalBorda.setAttribute("d", dTibia);
        if (dom.goliasDistalMiolo)
          dom.goliasDistalMiolo.setAttribute("d", dTibia);
        if (dom.goliasTarsoBorda)
          dom.goliasTarsoBorda.setAttribute("d", dTarso);
        if (dom.goliasTarsoAcento)
          dom.goliasTarsoAcento.setAttribute("d", dTarso);

        if (dom.kneeCircle) {
          dom.kneeCircle.setAttribute("cx", kx.toFixed(1));
          dom.kneeCircle.setAttribute("cy", ky.toFixed(1));
        }
        if (dom.ankleCircle) {
          dom.ankleCircle.setAttribute("cx", mx.toFixed(1));
          dom.ankleCircle.setAttribute("cy", my.toFixed(1));
        }
        if (dom.footCircle) {
          dom.footCircle.setAttribute("cx", fx.toFixed(1));
          dom.footCircle.setAttribute("cy", fy.toFixed(1));
        }

        // Garras tarsais alinhadas à direção do tarso (mx, my) -> (fx, fy)
        if (dom.goliasGarras) {
          const dtx = fx - mx;
          const dty = fy - my;
          const dlen = Math.max(1, Math.hypot(dtx, dty));
          const ux = dtx / dlen;
          const uy = dty / dlen;
          const nx = -uy;
          const ny = ux;
          const g1x = fx + ux * 2.8 + nx * 1.6;
          const g1y = fy + uy * 2.8 + ny * 1.6;
          const g2x = fx + ux * 2.8 - nx * 1.6;
          const g2y = fy + uy * 2.8 - ny * 1.6;
          dom.goliasGarras.setAttribute(
            "d",
            `M${fx.toFixed(1)} ${fy.toFixed(1)} L${g1x.toFixed(1)} ${g1y.toFixed(1)} M${fx.toFixed(1)} ${fy.toFixed(1)} L${g2x.toFixed(1)} ${g2y.toFixed(1)}`,
          );
        }

        // Cerdas sensoriais superdensas e inclinadas acompanhando o fêmur e a tíbia/tarso robustos da Golias
        if (dom.goliasCerdasFemurL) {
          dom.goliasCerdasFemurL.setAttribute(
            "d",
            gerarCerdasSegmentoGolias(
              ax,
              ay,
              kx,
              ky,
              6.8,
              13,
              leg.pairIndex + 5,
              4.9,
            ),
          );
        }
        if (dom.goliasCerdasFemurC) {
          dom.goliasCerdasFemurC.setAttribute(
            "d",
            gerarCerdasSegmentoGolias(
              ax,
              ay,
              kx,
              ky,
              4.6,
              20,
              leg.pairIndex + 1,
              4.7,
            ),
          );
        }
        if (dom.goliasCerdasDistalL) {
          dom.goliasCerdasDistalL.setAttribute(
            "d",
            gerarCerdasSegmentoGolias(
              kx,
              ky,
              fx,
              fy,
              5.8,
              12,
              leg.pairIndex + 7,
              3.4,
            ),
          );
        }
        if (dom.goliasCerdasDistalC) {
          dom.goliasCerdasDistalC.setAttribute(
            "d",
            gerarCerdasSegmentoGolias(
              kx,
              ky,
              fx,
              fy,
              4.0,
              18,
              leg.pairIndex + 3,
              3.2,
            ),
          );
        }
      } else {
        // Demais 6 espécies: afilamento real em 3 segmentos (Fêmur grosso -> Tíbia média -> Tarso fino/curvo)
        const ehPernaLonga =
          inst.especie.id === "aranha_joro" ||
          inst.especie.id === "tecela_canto";
        if (dom.femurPath) {
          dom.femurPath.setAttribute(
            "d",
            `M${ax.toFixed(1)} ${ay.toFixed(1)} L${kx.toFixed(1)} ${ky.toFixed(1)}`,
          );
        }
        if (dom.tarsoPath) {
          if (dom.distalPath) {
            if (ehPernaLonga) {
              const qx = (kx + mx) * 0.5 + (mx - kx) * 0.06;
              const qy = (ky + my) * 0.5 - leg.bendDir * 1.4;
              dom.distalPath.setAttribute(
                "d",
                `M${kx.toFixed(1)} ${ky.toFixed(1)} Q${qx.toFixed(1)} ${qy.toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`,
              );
            } else {
              dom.distalPath.setAttribute(
                "d",
                `M${kx.toFixed(1)} ${ky.toFixed(1)} L${mx.toFixed(1)} ${my.toFixed(1)}`,
              );
            }
          }
          if (ehPernaLonga) {
            const tx = (mx + fx) * 0.5;
            const ty = (my + fy) * 0.5 + leg.bendDir * 1.1;
            dom.tarsoPath.setAttribute(
              "d",
              `M${mx.toFixed(1)} ${my.toFixed(1)} Q${tx.toFixed(1)} ${ty.toFixed(1)} ${fx.toFixed(1)} ${fy.toFixed(1)}`,
            );
          } else {
            dom.tarsoPath.setAttribute(
              "d",
              `M${mx.toFixed(1)} ${my.toFixed(1)} L${fx.toFixed(1)} ${fy.toFixed(1)}`,
            );
          }
        } else if (dom.distalPath) {
          dom.distalPath.setAttribute(
            "d",
            `M${kx.toFixed(1)} ${ky.toFixed(1)} L${mx.toFixed(1)} ${my.toFixed(1)} L${fx.toFixed(1)} ${fy.toFixed(1)}`,
          );
        }
        if (dom.kneeCircle) {
          dom.kneeCircle.setAttribute("cx", kx.toFixed(1));
          dom.kneeCircle.setAttribute("cy", ky.toFixed(1));
        }
        if (dom.ankleCircle) {
          dom.ankleCircle.setAttribute("cx", mx.toFixed(1));
          dom.ankleCircle.setAttribute("cy", my.toFixed(1));
        }
        if (dom.footCircle) {
          dom.footCircle.setAttribute("cx", fx.toFixed(1));
          dom.footCircle.setAttribute("cy", fy.toFixed(1));
        }
        // Anéis de acento acompanhando o meio do fêmur e o meio da tíbia
        if (dom.anelFemur) {
          const a1x = ax + (kx - ax) * 0.45;
          const a1y = ay + (ky - ay) * 0.45;
          const a2x = ax + (kx - ax) * 0.74;
          const a2y = ay + (ky - ay) * 0.74;
          dom.anelFemur.setAttribute(
            "d",
            `M${a1x.toFixed(1)} ${a1y.toFixed(1)} L${a2x.toFixed(1)} ${a2y.toFixed(1)}`,
          );
        }
        if (dom.anelDistal) {
          const b1x = kx + (mx - kx) * 0.28;
          const b1y = ky + (my - ky) * 0.28;
          const b2x = kx + (mx - kx) * 0.68;
          const b2y = ky + (my - ky) * 0.68;
          dom.anelDistal.setAttribute(
            "d",
            `M${b1x.toFixed(1)} ${b1y.toFixed(1)} L${b2x.toFixed(1)} ${b2y.toFixed(1)}`,
          );
        }
      }
    }
  }

  function atualizarBiomecanicaAranha(
    inst,
    dt,
    flags,
    cursorAtual,
    presasAtivas,
  ) {
    const st = inst.estado;
    if (!inst.ikPatas || inst.ikPatas.length !== inst.patas.length) {
      inicializarPatasIK(inst);
    }
    const cfg = inst._speciesCfg || obterConfigEspecie(inst.especie.id);
    const centroSvg = inst._centroSvgIK || cfg.viewBoxSize * 0.5;
    const reachScale = runtimeConfig.reachScale || 1.0;
    const speedScale = runtimeConfig.speedScale || 1.0;

    // 0. Modo de Steering Interativo (Seek Mouse, Flee Mouse ou Ponto de Interesse POI clicado)
    const livreParaSteering =
      !inst._segurada &&
      !inst.caca &&
      !inst.acaoEspecial &&
      !inst.interacao &&
      !inst.fugindo &&
      st.tipo !== "repouso_teia_canto" &&
      st.tipo !== "rapel_fio" &&
      st.tipo !== "ballooning";

    if (
      livreParaSteering &&
      (runtimeConfig.mode === "seek" ||
        runtimeConfig.mode === "flee" ||
        runtimeConfig.poi)
    ) {
      const maxSpeed = cfg.baseMaxSpeed * speedScale;
      const maxForce = cfg.baseMaxForce * speedScale;
      inst._posVec.set(st.x, st.y);
      let steering = new Vec2(0, 0);

      if (runtimeConfig.mode === "seek" && cursorAtual && cursorAtual.ativo) {
        steering.add(
          computeArrive(
            inst._posVec,
            inst._velVec,
            new Vec2(cursorAtual.x, cursorAtual.y),
            maxSpeed * 1.15,
            maxForce * 1.25,
            110,
          ),
        );
      } else if (
        runtimeConfig.mode === "flee" &&
        cursorAtual &&
        cursorAtual.ativo
      ) {
        const fleeF = computeFlee(
          inst._posVec,
          inst._velVec,
          new Vec2(cursorAtual.x, cursorAtual.y),
          maxSpeed * 1.35,
          maxForce * 1.5,
          280,
        );
        if (fleeF.magSq() > 1) steering.add(fleeF);
        else steering.add(computeWander(inst, dt, maxSpeed * 0.7, maxForce));
      } else if (runtimeConfig.poi) {
        runtimeConfig.poi.life += dt;
        const dPoi = Vec2.dist(inst._posVec, runtimeConfig.poi.pos);
        if (dPoi < 36) {
          runtimeConfig.poi.arrivedTime += dt;
          steering.add(
            computeArrive(
              inst._posVec,
              inst._velVec,
              runtimeConfig.poi.pos,
              maxSpeed * 0.65,
              maxForce,
              85,
            ),
          );
          if (runtimeConfig.poi.arrivedTime > 1.5) runtimeConfig.poi = null;
        } else {
          steering.add(
            computeArrive(
              inst._posVec,
              inst._velVec,
              runtimeConfig.poi.pos,
              maxSpeed * 1.1,
              maxForce * 1.15,
              105,
            ),
          );
        }
        if (
          runtimeConfig.poi &&
          runtimeConfig.poi.life > runtimeConfig.poi.maxLife
        ) {
          runtimeConfig.poi = null;
        }
      }

      // Wall Avoidance suave quando guiada por Steering interativo
      steering.add(
        computeWallAvoidance(
          inst._posVec,
          inst._velVec,
          larg,
          alt,
          maxSpeed,
          maxForce,
        ),
      );

      // Locomoção Start-Stop característica de Salticidae (Papa-moscas)
      if (
        cfg.gaitStyle === "start_stop_jumper" &&
        runtimeConfig.mode !== "flee"
      ) {
        if (inst._pauseScanTimer > 0) {
          inst._pauseScanTimer -= dt;
          steering.set(0, 0);
          inst._velVec.mult(Math.pow(0.05, dt));
        } else {
          inst._burstTimer -= dt;
          if (inst._burstTimer <= 0) {
            inst._pauseScanTimer = 0.35 + Math.random() * 0.45;
            inst._burstTimer = 0.42 + Math.random() * 0.45;
          }
        }
      }

      inst._lastSteeringVec = steering.copy();
      inst._velVec.add(Vec2.mult(steering, dt)).limit(maxSpeed * 1.35);
      if (steering.magSq() < 20) inst._velVec.mult(Math.pow(0.25, dt));
      inst._posVec.add(Vec2.mult(inst._velVec, dt));

      st.x = inst._posVec.x;
      st.y = inst._posVec.y;
      st.pausaRestante = 0;

      if (inst._velVec.mag() > 5) {
        let angAlvoRad = inst._velVec.angle() + Math.PI * 0.5;
        st.anguloAlvo = (angAlvoRad * 180) / Math.PI;
        flags.andando = true;
      } else {
        flags.andando = false;
      }
    } else {
      // Calcula telemetria vetorial (Vec2) real a partir da coreografia autônoma / caçada / interação
      const vx = (st.x - (inst._xAntIK ?? st.x)) / Math.max(0.004, dt);
      const vy = (st.y - (inst._yAntIK ?? st.y)) / Math.max(0.004, dt);
      const novaVel = new Vec2(vx, vy);
      inst._lastSteeringVec = Vec2.sub(novaVel, inst._velVec)
        .div(Math.max(0.01, dt))
        .limit(cfg.baseMaxForce * 1.6);
      inst._velVec = novaVel;
      inst._posVec.set(st.x, st.y);
      computeWander(inst, dt, cfg.baseMaxSpeed, cfg.baseMaxForce);
    }

    const velEsc = inst._velVec.mag();
    const dAng = diffAnguloGraus(st.angulo, inst._angAntIK ?? st.angulo);
    const velAng = dAng / Math.max(0.004, dt);

    inst._xAntIK = st.x;
    inst._yAntIK = st.y;
    inst._angAntIK = st.angulo;

    // 1. Balanço elástico sutil do Abdômen articulado no pedicelo (atraso suave em curvas, sem tremer!)
    const swayAmpDeg =
      velEsc > 10
        ? Math.min(2.6, (cfg.abdomenSwayAmp || 0.035) * (180 / Math.PI) * 0.85)
        : 0;
    inst._swayPhase =
      (inst._swayPhase || 0) + dt * (velEsc > 10 ? 3.2 + velEsc * 0.028 : 1.0);
    const alvoInercia = Math.max(
      -11,
      Math.min(11, -velAng * 0.065 + Math.sin(inst._swayPhase) * swayAmpDeg),
    );
    const forcaMola =
      (alvoInercia - inst._inerciaAbd) * (18 * (cfg.abdomenFollowRate || 3.8)) -
      inst._velInerciaAbd * 18;
    inst._velInerciaAbd += forcaMola * dt;
    inst._inerciaAbd = Math.max(
      -12,
      Math.min(12, inst._inerciaAbd + inst._velInerciaAbd * dt),
    );

    // 2. Escaneamento rápido do cefalotórax (Saccades de Salticidae / Papa-moscas e Aranha-Pavão)
    if (
      inst.especie.id === "papa_moscas" ||
      inst.especie.id === "aranha_pavao"
    ) {
      inst._headSaccadeTimer -= dt;
      if (inst._headSaccadeTimer <= 0) {
        inst._headSaccadeTimer = 0.16 + Math.random() * 0.22;
        let alvoOlhar = null;
        let menorD = 260;
        for (let i = 0; i < presasAtivas.length; i++) {
          const pr = presasAtivas[i];
          const dp = Math.hypot(pr.x - st.x, pr.y - st.y);
          if (dp < menorD) {
            menorD = dp;
            alvoOlhar = { x: pr.x, y: pr.y };
          }
        }
        if (!alvoOlhar && cursorAtual && cursorAtual.ativo) {
          const dc = Math.hypot(cursorAtual.x - st.x, cursorAtual.y - st.y);
          if (dc >= 65 && dc <= 280) {
            alvoOlhar = { x: cursorAtual.x, y: cursorAtual.y };
          }
        }
        if (alvoOlhar) {
          const angMundo =
            (Math.atan2(alvoOlhar.y - st.y, alvoOlhar.x - st.x) * 180) /
              Math.PI +
            90;
          const rel = diffAnguloGraus(angMundo, st.angulo);
          inst._headSaccadeAng = Math.max(
            -16,
            Math.min(16, Math.round((rel * 0.45) / 4) * 4),
          );
        } else if (velEsc < 8) {
          // Nas pausas de observação, gira o cefalotórax para escanear o ambiente
          inst._headSaccadeAng = (Math.random() - 0.5) * 18;
        } else {
          inst._headSaccadeAng *= 0.4;
        }
      }
    }

    // 3. Coordenação de Marcha (Gait) e Cinemática Inversa das 8 Instâncias SpiderLeg
    const esc = inst.tamPx / cfg.viewBoxSize;
    const stepThresholdWorld = cfg.stepThresholdSvg * esc * reachScale;
    const emergencyThresholdWorld =
      cfg.emergencyThresholdSvg * esc * reachScale;
    const teleportThresholdWorld = inst.tamPx * 1.15;

    // 3.1 Atualiza âncoras e alvos ideais no espaço do mundo
    let activeStepsCount = 0;
    for (let i = 0; i < inst.ikPatas.length; i++) {
      const leg = inst.ikPatas[i];
      leg.updateTargets(st, inst.tamPx, centroSvg, reachScale);
      if (leg.isStepping) activeStepsCount++;

      // Reposicionamento instantâneo caso a aranha tenha acabado de nascer ou teletransportado
      const dErr = Vec2.dist(leg.footPos, leg.idealWorld);
      if (dErr > teleportThresholdWorld) {
        const radF = (((st.angulo || 0) - 90) * Math.PI) / 180;
        const faseGait = obterFaseMetacronal(leg.pairIndex, leg.side);
        const off = (faseGait - 0.45) * stepThresholdWorld * 0.65;
        leg.footPos = Vec2.sub(leg.idealWorld, Vec2.fromAngle(radF, off));
        leg.stepStart = leg.footPos.copy();
        leg.stepTarget = leg.idealWorld.copy();
        leg.isStepping = false;
        leg.stepProgress = 1;
        leg.liftHeight = 0;
      }
    }

    // 3.2 Ordena patas não-ativas pela distância ao alvo ideal (prioriza a pata mais esticada)
    if (!(flags && flags.segurada)) {
      const maxSteps = cfg.maxSimultaneousSteps || 4;
      const estaGirando = Math.abs(velAng) > 26;
      const quaseParada = velEsc < 9 && Math.abs(velAng) < 16;
      const cadenceMult =
        (inst.personalidade && inst.personalidade.ritmo) || 1.0;

      // Limiar dinâmico:
      // - Durante giros no próprio eixo, reduz levemente para produzir passos curtos e ágeis (estilo vídeo Itsy)
      // - Quando para de andar, aciona "settling step" suave para nenhuma pata ficar esticada artificialmente
      const effectiveThreshold = estaGirando
        ? stepThresholdWorld * 0.72
        : quaseParada
          ? stepThresholdWorld * (cfg.idleSettleFactor || 0.5)
          : stepThresholdWorld;

      const candidates = inst.ikPatas
        .filter((l) => !l.isStepping && l.cooldown <= 0)
        .map((l) => ({
          leg: l,
          dist: Vec2.dist(l.footPos, l.idealWorld) + l.pairIndex * 0.35,
        }))
        .sort((a, b) => b.dist - a.dist);

      // Vetor velocidade efetivo (combina translação linear + velocidade tangencial de giro no próprio eixo)
      for (
        let i = 0;
        i < candidates.length && activeStepsCount < maxSteps;
        i++
      ) {
        const item = candidates[i];
        const leg = item.leg;
        const distReal = Vec2.dist(leg.footPos, leg.idealWorld);

        const relAnchor = Vec2.sub(leg.idealWorld, inst._posVec);
        const tangVel = relAnchor.perp().mult((velAng * Math.PI) / 180);
        const effectiveVel = Vec2.add(inst._velVec, tangVel);

        // Verifica se a pata está perto do limite de extensão física ou saindo do corredor angular exclusivo
        const scaleL = 0.74 + 0.26 * reachScale;
        const maxReachWorld =
          (leg.baseFemurLenSvg + leg.baseTibiaLenSvg) * scaleL * esc;
        const anchorFootDist = Vec2.dist(leg.anchorWorld, leg.footPos);
        const overStretched =
          anchorFootDist > maxReachWorld * 0.86 ||
          Boolean(leg._corridorClamped);
        const legThreshold =
          leg.pairIndex === 3 ? effectiveThreshold * 0.85 : effectiveThreshold;

        if (
          distReal > emergencyThresholdWorld ||
          (overStretched && canLegStep(inst.ikPatas, leg))
        ) {
          leg.startStep(
            effectiveVel,
            speedScale,
            stepThresholdWorld,
            cadenceMult * 1.15,
          );
          activeStepsCount++;
        } else if (distReal > legThreshold && canLegStep(inst.ikPatas, leg)) {
          leg.startStep(
            effectiveVel,
            speedScale,
            stepThresholdWorld,
            cadenceMult,
          );
          activeStepsCount++;
        }
      }
    }

    // 3.3 Avança interpolação parabólica dos passos e resolve IK de cada pata
    const t = inst.tempoVida || 0;
    let liftGroupA = 0;
    let liftGroupB = 0;
    for (let i = 0; i < inst.ikPatas.length; i++) {
      const leg = inst.ikPatas[i];
      const overridePose = obterPosturaEspecialSvg(inst, leg, flags || {}, t);
      leg.updateStep(dt, st, inst.tamPx, centroSvg, reachScale, overridePose);
      if (leg.tetrapodGroup === 0) liftGroupA += leg.liftHeight;
      else liftGroupB += leg.liftHeight;
    }

    // 3.3b Suspensão biomecânica sutil e estável (normalizada em [-1, +1] para nunca balançar a aranha inteira!)
    if (flags && flags.segurada) {
      inst._bodyBobY = Math.cos(t * 18) * 2.0;
      inst._bodySwayX = Math.sin(t * 21) * 1.6;
      inst._bodyRollDeg = Math.sin(t * 22) * 5.5;
      inst._inerciaAbd = Math.sin(t * 19) * 10;
    } else {
      const totalLift = Math.min(1, (liftGroupA + liftGroupB) * 0.25);
      const diffGrupoNorm = Math.max(
        -1,
        Math.min(1, (liftGroupA - liftGroupB) * 0.25),
      );
      const alvoBobY =
        -totalLift * Math.min(0.95, (cfg.weightBobAmp || 0.55) * 0.52);
      const alvoSwayX =
        diffGrupoNorm * (cfg.gaitStyle === "heavy_cadenced" ? 0.75 : 0.35);
      const alvoRoll =
        diffGrupoNorm * (cfg.gaitStyle === "heavy_cadenced" ? 0.85 : 0.45);
      inst._bodyBobY =
        (inst._bodyBobY || 0) +
        (alvoBobY - (inst._bodyBobY || 0)) * Math.min(1, dt * 10);
      inst._bodySwayX =
        (inst._bodySwayX || 0) +
        (alvoSwayX - (inst._bodySwayX || 0)) * Math.min(1, dt * 10);
      inst._bodyRollDeg =
        (inst._bodyRollDeg || 0) +
        (alvoRoll - (inst._bodyRollDeg || 0)) * Math.min(1, dt * 10);
    }

    // 3.4 Garante corredores angulares exclusivos por par (matematicamente impossível cruzar patas em X!)
    aplicarSeparacaoRadialPatas(inst, st, centroSvg, flags || {});

    // 3.5 Escreve os vértices resolvidos (Coxa -> Joelho/Patela -> Tíbia/Metatarso -> Tarso) diretamente no SVG
    aplicarGeometriaVetorialPatasSVG(inst);
  }

  /**
   * =====================================================================
   * 9. RENDERIZAÇÃO NO CANVAS HIDPI (SOMBRAS SEGMENTADAS 3D + MODO DEBUG IK)
   * =====================================================================
   */
  function desenharSetaDebug(origin, vec, scale, color) {
    if (!ctx) return;
    const end = Vec2.add(origin, Vec2.mult(vec, scale));
    const len = Vec2.dist(origin, end);
    if (len < 3) return;
    const ang = Math.atan2(end.y - origin.y, end.x - origin.x);

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    const head = 7;
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - head * Math.cos(ang - 0.45),
      end.y - head * Math.sin(ang - 0.45),
    );
    ctx.lineTo(
      end.x - head * Math.cos(ang + 0.45),
      end.y - head * Math.sin(ang + 0.45),
    );
    ctx.closePath();
    ctx.fill();
  }

  function desenharDebugAranha(inst) {
    if (!ctx || !inst.ikPatas) return;
    const st = inst.estado;
    const cfg = inst._speciesCfg || obterConfigEspecie(inst.especie.id);
    const esc = inst.tamPx / cfg.viewBoxSize;
    const stepThresholdWorld =
      cfg.stepThresholdSvg * esc * (runtimeConfig.reachScale || 1.0);

    ctx.save();

    // 1. Círculo de Wander projetado à frente
    if (inst._wanderCircleCenter && inst._wanderTargetPoint) {
      const rWander = Math.max(20, inst.tamPx * 0.45);
      ctx.strokeStyle = "rgba(252, 241, 208, 0.25)";
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(
        inst._wanderCircleCenter.x,
        inst._wanderCircleCenter.y,
        rWander,
        0,
        Math.PI * 2,
      );
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(st.x, st.y);
      ctx.lineTo(inst._wanderCircleCenter.x, inst._wanderCircleCenter.y);
      ctx.lineTo(inst._wanderTargetPoint.x, inst._wanderTargetPoint.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#FCF1D0";
      ctx.beginPath();
      ctx.arc(
        inst._wanderTargetPoint.x,
        inst._wanderTargetPoint.y,
        3.2,
        0,
        Math.PI * 2,
      );
      ctx.fill();
    }

    // 2. Raios de gatilho de passo, alvos ideais, linhas de erro e articulações dos joelhos (IK)
    for (let i = 0; i < inst.ikPatas.length; i++) {
      const leg = inst.ikPatas[i];

      // Círculo do limiar de passo ao redor do alvo ideal no solo
      ctx.strokeStyle = leg.isStepping
        ? "rgba(244, 114, 182, 0.55)"
        : "rgba(252, 241, 208, 0.22)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(
        leg.idealWorld.x,
        leg.idealWorld.y,
        stepThresholdWorld,
        0,
        Math.PI * 2,
      );
      ctx.stroke();

      // Ponto alvo ideal
      ctx.fillStyle = "rgba(252, 241, 208, 0.8)";
      ctx.beginPath();
      ctx.arc(leg.idealWorld.x, leg.idealWorld.y, 2.2, 0, Math.PI * 2);
      ctx.fill();

      // Linha tracejada de erro (ponta da pata -> alvo ideal)
      ctx.strokeStyle = "rgba(252, 241, 208, 0.4)";
      ctx.setLineDash([2, 3]);
      ctx.beginPath();
      ctx.moveTo(leg.footPos.x, leg.footPos.y);
      ctx.lineTo(leg.idealWorld.x, leg.idealWorld.y);
      ctx.stroke();
      ctx.setLineDash([]);

      // Base do triângulo IK (âncora -> ponta da pata)
      ctx.strokeStyle = "rgba(244, 114, 182, 0.38)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leg.anchorWorld.x, leg.anchorWorld.y);
      ctx.lineTo(leg.footPos.x, leg.footPos.y);
      ctx.stroke();

      // Destaque da articulação do Joelho / Patela (IK) em rosa #F472B6
      ctx.fillStyle = "#F472B6";
      ctx.beginPath();
      ctx.arc(leg.kneePos.x, leg.kneePos.y, 3.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Vetor Velocidade (#38BDF8 Azul Celeste) e Vetor Steering (#FB923C Laranja)
    if (inst._velVec) {
      desenharSetaDebug(new Vec2(st.x, st.y), inst._velVec, 0.55, "#38BDF8");
    }
    if (inst._lastSteeringVec) {
      desenharSetaDebug(
        new Vec2(st.x, st.y),
        inst._lastSteeringVec,
        0.28,
        "#FB923C",
      );
    }

    // 4. Etiqueta de Telemetria FSM + Consciência (curiosity/caution/energy) + Micro-Animação ativa
    const fsmLabel = inst.fugindo
      ? "FLEE"
      : inst._evadirFoco
        ? "CLEAR_FOCUS"
        : inst._startle
          ? `STARTLE:${inst._startle.tipo.toUpperCase()}`
          : inst.caca
            ? `HUNT:${inst.caca.fase || "active"}`
            : inst.acaoEspecial
              ? `SPEC:${inst.acaoEspecial.tipo}`
              : inst._burst && inst._burst.fase === "pausa_curta"
                ? `HESITATE (${inst.comportamentoAtual || "idle"})`
                : st.pausaRestante > 0
                  ? `IDLE (${inst.comportamentoAtual || "rest"})`
                  : (st.tipo || "WANDER").toUpperCase();

    const mem = inst.mente || { curiosity: 50, caution: 30, energy: 80 };
    const line1 = `${inst.especie.id} | ${fsmLabel}`;
    const line2 = `CUR:${Math.round(mem.curiosity)} CAU:${Math.round(mem.caution)} ENE:${Math.round(mem.energy)}`;

    ctx.font = "600 10.5px ui-monospace, SFMono-Regular, Menlo, monospace";
    const wBox =
      Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 12;
    const bx = st.x - wBox * 0.5;
    const by = st.y - inst.tamPx * 0.62 - 30;
    ctx.fillStyle = "rgba(6, 12, 32, 0.84)";
    ctx.strokeStyle = "rgba(124, 167, 255, 0.55)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect
      ? ctx.roundRect(bx, by, wBox, 28, 5)
      : ctx.rect(bx, by, wBox, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FCF1D0";
    ctx.fillText(line1, bx + 6, by + 11);
    ctx.fillStyle = "#38BDF8";
    ctx.fillText(line2, bx + 6, by + 23);

    ctx.restore();
  }

  function desenharDebugUIScanner() {
    if (!ctx || !runtimeConfig.showDebug) return;
    ctx.save();
    // terrainLevel 1 (Cards & Sidebar) em AZUL
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.2;
    ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
    for (let i = 0; i < cardsCache.length; i++) {
      const c = cardsCache[i];
      ctx.strokeRect(c.left, c.top, c.right - c.left, c.bottom - c.top);
    }
    // perchEdges (linhas de poleiro) em VERDE
    ctx.setLineDash([]);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = "rgba(74, 222, 128, 0.62)";
    for (let i = 0; i < perchEdgesCache.length; i++) {
      const e = perchEdgesCache[i];
      ctx.beginPath();
      ctx.moveTo(e.x1, e.y1);
      ctx.lineTo(e.x2, e.y2);
      ctx.stroke();
    }
    // terrainLevel 2 (hotZones: botões, inputs, números, menus) em LARANJA
    ctx.setLineDash([3, 3]);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = "rgba(251, 146, 60, 0.72)";
    for (let i = 0; i < inputsCache.length; i++) {
      const c = inputsCache[i];
      ctx.strokeRect(c.left, c.top, c.right - c.left, c.bottom - c.top);
    }
    const fz = obterZonaFocoUsuario();
    if (fz) {
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(250, 204, 21, 0.9)";
      ctx.fillStyle = "rgba(250, 204, 21, 0.08)";
      ctx.fillRect(fz.left, fz.top, fz.right - fz.left, fz.bottom - fz.top);
      ctx.strokeRect(fz.left, fz.top, fz.right - fz.left, fz.bottom - fz.top);
    }
    ctx.restore();
  }

  // Object Pool estático para vetores e matrizes de projeção (zero alocação dinâmica por tick -> 60 FPS)
  const _shadowProjOut = { ox: 0, oy: 0, sx: 1, sy: 1, alpha: 0.25 };
  function calcularProjecaoSombraMatricial(x, y, z, out) {
    const zClamped = Math.max(-2.2, Number.isFinite(z) ? z : 0);
    out.ox = 2.6 + Math.max(0, zClamped) * 0.65;
    out.oy = 4.2 + Math.max(0, zClamped) * 0.85;
    out.sx = 1 + Math.max(0, zClamped) * 0.015;
    out.sy = 1 + Math.max(0, zClamped) * 0.012;
    out.alpha = Math.max(0.08, 0.34 - Math.max(0, zClamped) * 0.012);
    return out;
  }

  function renderizarFrame(camadaEl, ativas, presasAtivas, ts) {
    if (!ativas.length && !presasAtivas.length && !runtimeConfig.poi) {
      if (ctx && canvasEl) ctx.clearRect(0, 0, larg, alt);
      return;
    }
    garantirCanvas(camadaEl);
    if (!ctx) return;

    atualizarCacheCards(ts || 0);
    ctx.clearRect(0, 0, larg, alt);
    if (runtimeConfig.showDebug) {
      desenharDebugUIScanner();
    }

    const temaClaro =
      document.documentElement.getAttribute("data-tema-base") === "claro";
    const alphaSombraBase = temaClaro ? 0.24 : 0.48;

    // (Anel pulsante do Ponto de Interesse removido: aparecia como "onda de toque")

    // 1. Sombras de contato 3D das presas
    for (let i = 0; i < presasAtivas.length; i++) {
      const pr = presasAtivas[i];
      if (!isFinite(pr.x) || !isFinite(pr.y)) continue;
      const alturaVoo = Math.max(0, ((pr.escalaExtraX || 1) - 1) * 65);
      const sx = pr.x + alturaVoo * 0.85;
      const sy = pr.y + 3 + alturaVoo * 1.15;
      const rx = Math.max(
        5,
        pr.tamPx * 0.28 * Math.max(0.55, 1 - alturaVoo * 0.015),
      );
      const ry = rx * 0.62;
      const alpha = alphaSombraBase * Math.max(0.28, 1 - alturaVoo * 0.022);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(((pr.angulo || 0) * Math.PI) / 180);
      const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
      grad.addColorStop(0, `rgba(1, 5, 22, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, "rgba(1, 5, 22, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2. Nó hierárquico unificado SpiderNode (Sprite + Sombra projetada via matriz (X, Y, Z))
    for (let i = 0; i < ativas.length; i++) {
      const inst = ativas[i];
      const st = inst && inst.estado;
      // Ciclo de vida conjunto: se invisível ou destruída, oculta/destrói sombra no mesmo tick
      if (!inst || inst.visible === false || inst.destruida === true || !st || !isFinite(st.x) || !isFinite(st.y)) {
        if (inst && inst.wrap && inst.wrap.style.display !== "none") {
          inst.wrap.style.display = "none";
        }
        continue;
      }

      const ehGolias = inst.especie.id === "tarantula_golias";
      const zDynamic = Number.isFinite(inst._alturaZ)
        ? inst._alturaZ
        : inst._elevadaAtiva
          ? 12
          : st.tipo === "ballooning"
            ? 16
            : st.tipo === "rapel_fio"
              ? 7
              : 0;
      const alturaAranha = Math.max(-2.2, zDynamic);
      const proj = calcularProjecaoSombraMatricial(st.x, st.y, alturaAranha, _shadowProjOut);

      // 2.1 Sombra projetada segmentada de 3 juntas por pata (Anchor -> Knee -> Ankle -> Foot)
      // Descola suavemente do pé quando leg.liftHeight sobe e reconecta com nitidez no pouso!
      if (inst.ikPatas && alturaAranha < 14) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = `rgba(1, 5, 22, ${(alphaSombraBase * (ehGolias ? 0.85 : 0.68)).toFixed(3)})`;
        ctx.lineWidth = ehGolias ? 4.4 : 2.1;

        const baseOffX = proj.ox;
        const baseOffY = proj.oy;

        for (let k = 0; k < inst.ikPatas.length; k++) {
          const leg = inst.ikPatas[k];
          const footW = leg.renderFootWorld || leg.footPos;
          if (
            !leg.anchorWorld ||
            !leg.kneePos ||
            !leg.anklePos ||
            !footW ||
            !isFinite(leg.anchorWorld.x) ||
            !isFinite(leg.anchorWorld.y) ||
            !isFinite(leg.kneePos.x) ||
            !isFinite(leg.kneePos.y) ||
            !isFinite(leg.anklePos.x) ||
            !isFinite(leg.anklePos.y) ||
            !isFinite(footW.x) ||
            !isFinite(footW.y)
          ) {
            continue;
          }
          const liftShadow =
            (Number.isFinite(leg.liftHeight) ? leg.liftHeight : 0) *
              (ehGolias ? 9.5 : 6.8) +
            Math.max(0, alturaAranha) * 0.55;
          ctx.beginPath();
          ctx.moveTo(
            leg.anchorWorld.x + baseOffX,
            leg.anchorWorld.y + baseOffY,
          );
          ctx.lineTo(
            leg.kneePos.x + baseOffX + 1.4 + liftShadow * 0.5,
            leg.kneePos.y + baseOffY + 2.0 + liftShadow * 0.62,
          );
          ctx.lineTo(
            leg.anklePos.x + baseOffX * 0.7 + liftShadow * 0.65,
            leg.anklePos.y + baseOffY * 0.7 + liftShadow * 0.8,
          );
          ctx.lineTo(
            footW.x + 1.2 + liftShadow * 0.72,
            footW.y + 1.8 + liftShadow,
          );
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2.2 Sombra suave do corpo (relevo 0/1/2 ajusta offset/opacidade; agachar cola; saltar afasta; Golias camada dupla)
      const elev = Number.isFinite(inst._currentElevation)
        ? inst._currentElevation
        : 0;
      const zPos = Math.max(0, alturaAranha);
      const crouchTight = alturaAranha < 0 ? 1 + alturaAranha * 0.14 : 1;
      const sx = st.x + (2.6 + zPos * 0.95 + elev * 1.15) * crouchTight;
      const sy = st.y + (4.5 + zPos * 1.25 + elev * 1.45) * crouchTight;
      const rx = Math.max(
        9,
        inst.tamPx * (0.31 + elev * 0.012) * Math.max(0.56, 1 - zPos * 0.018),
      );
      const ry = rx * 0.76;
      const alpha =
        alphaSombraBase *
        (ehGolias ? 1.28 : 1) *
        (1 + elev * 0.08) *
        Math.max(0.28, 1 - zPos * 0.024);

      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(((st.angulo || 0) * Math.PI) / 180);

      // Golias 146 px: sombra profunda em camada dupla (penumbra larga + núcleo denso de contato)
      if (ehGolias) {
        const gOuter = ctx.createRadialGradient(
          0,
          0,
          rx * 0.15,
          0,
          0,
          rx * 1.32,
        );
        gOuter.addColorStop(
          0,
          `rgba(1, 5, 22, ${Math.min(0.42, alpha * 0.75).toFixed(3)})`,
        );
        gOuter.addColorStop(1, "rgba(1, 5, 22, 0)");
        ctx.fillStyle = gOuter;
        ctx.beginPath();
        ctx.ellipse(2, 3, rx * 1.32, ry * 1.24, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const grad = ctx.createRadialGradient(0, 0, rx * 0.12, 0, 0, rx);
      grad.addColorStop(
        0,
        `rgba(1, 5, 22, ${Math.min(0.56, alpha).toFixed(3)})`,
      );
      grad.addColorStop(1, "rgba(1, 5, 22, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2.3 Oclusão de fresta nas bordas dos cards
      if (!alturaMaiorQueZero(inst)) {
        const fresta = obterFatorFrestaCard(st.x, st.y, inst.tamPx * 0.4);
        if (fresta) {
          ctx.save();
          const rF = inst.tamPx * 0.38;
          const gF = ctx.createRadialGradient(st.x, st.y, 2, st.x, st.y, rF);
          gF.addColorStop(
            0,
            `rgba(1, 6, 28, ${(0.28 * fresta.intensidade).toFixed(3)})`,
          );
          gF.addColorStop(1, "rgba(1, 6, 28, 0)");
          ctx.fillStyle = gF;
          ctx.beginPath();
          ctx.arc(st.x, st.y, rF, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // 2.4 Sobreposição de Debug Vetorial e IK (se ativada)
      if (runtimeConfig.showDebug) {
        desenharDebugAranha(inst);
      }
    }
  }

  function alturaMaiorQueZero(inst) {
    return Boolean(inst._elevadaAtiva || inst.estado.tipo === "ballooning");
  }

  // API de configuração em tempo real para o painel de controles e laboratório
  function definirModoComportamento(modo) {
    if (["autonomous", "seek", "flee"].includes(modo)) {
      runtimeConfig.mode = modo;
      if (modo !== "autonomous") runtimeConfig.poi = null;
    }
    return runtimeConfig.mode;
  }

  function definirEscalaVelocidade(val) {
    const num = parseFloat(val);
    if (Number.isFinite(num)) {
      runtimeConfig.speedScale = Math.max(0.4, Math.min(2.4, num));
    }
    return runtimeConfig.speedScale;
  }

  function definirEscalaAlcance(val) {
    const num = parseFloat(val);
    if (Number.isFinite(num)) {
      runtimeConfig.reachScale = Math.max(0.75, Math.min(1.45, num));
    }
    return runtimeConfig.reachScale;
  }

  function definirMostrarDebug(ativo) {
    runtimeConfig.showDebug = Boolean(ativo);
    return runtimeConfig.showDebug;
  }

  function definirPontoInteresse(x, y) {
    if (
      runtimeConfig.mode === "autonomous" &&
      Number.isFinite(x) &&
      Number.isFinite(y)
    ) {
      runtimeConfig.poi = {
        pos: new Vec2(x, y),
        life: 0,
        maxLife: 8.5,
        arrivedTime: 0,
      };
    }
  }

  function obterConfiguracaoRuntime() {
    return { ...runtimeConfig };
  }

  return {
    Vec2,
    SpiderLeg,
    SPECIES_CONFIG,
    garantirCanvas,
    redimensionar,
    atualizarBiomecanicaAranha,
    calcularDirecaoOrganica,
    registrarZonaFocoUsuario,
    obterZonaFocoUsuario,
    obterElementosUI,
    getElevationAt,
    isInsideHotZone,
    getNearestPerchPoint,
    getRandomUIWaypoint,
    obterCardProximoParaEsconderijo,
    atualizarCacheCards,
    renderizarFrame,
    definirModoComportamento,
    definirEscalaVelocidade,
    definirEscalaAlcance,
    definirMostrarDebug,
    definirPontoInteresse,
    obterConfiguracaoRuntime,
  };
})();

if (typeof window !== "undefined") {
  window.AranhasCinematicaIK = AranhasCinematicaIK;
}
