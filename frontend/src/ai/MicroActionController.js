// ==========================================================================
// PONTO & TRAMA — ANTI-REPETIÇÃO E VARIAÇÃO PARAMÉTRICA (MicroActionController.js)
// - Action Ring Buffer (4 a 6 últimas ações e micro-ações) com penalidade
//   decrescente (-0.55 / -0.30 / -0.15) decaindo suavemente em 30–90 segundos
//   e bloqueio absoluto contra repetição consecutiva.
// - Saturação Espacial (visitedZones: últimos 3 cards/regiões com decaimento
//   de 60–120s) forçando migração real pela interface.
// - Variação Paramétrica em toda execução (alternância esq/dir, pares I/II/III/IV,
//   2 a 6 passadas de limpeza, pausas de inspeção variadas e segmentos retos
//   estritamente limitados a 90–140 px com desvios orgânicos de 25°–75°).
// ==========================================================================

(function initMicroActionControllerModule(root) {
  "use strict";

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(randRange(min, max + 0.999));
  }

  // Penalidades diretas na pontuação de utilidade por ordem de recência (0 = última executada)
  const RECENCY_PENALTIES = [0.55, 0.30, 0.15, 0.08, 0.04, 0.02];

  // Catálogo paramétrico de micro-ações por espécie (Seção 4.3 + Seção 7)
  // Mapeia cada gesto exclusivo para parâmetros cinemáticos compatíveis com o IK congelado.
  const MICRO_CATALOG = {
    // 1. Ñanduobyeté
    ANCHOR_DRAGLINE: { ikKey: "ancorar_seda", kind: "silk", strokesMin: 1, strokesMax: 2, durMin: 0.75, durMax: 1.35 },
    PEEK_RETRACT: { ikKey: "curiosa", kind: "inspect", strokesMin: 1, strokesMax: 2, durMin: 0.65, durMax: 1.30 },
    PALP_CHECK: { ikKey: "curiosa", kind: "palp", strokesMin: 2, strokesMax: 5, durMin: 0.70, durMax: 1.45 },
    FRONT_LEG_PROBE: { ikKey: "probing", kind: "single_probe", strokesMin: 1, strokesMax: 3, durMin: 0.55, durMax: 1.25 },

    // 2. Papa-Moscas
    HEAD_TILT_SNAP: { ikKey: "curiosa", kind: "head_tilt", strokesMin: 2, strokesMax: 4, durMin: 0.50, durMax: 1.15 },
    EYE_WIPE: { ikKey: "grooming", kind: "groom", pairOptions: [0], strokesMin: 2, strokesMax: 5, durMin: 0.65, durMax: 1.45 },
    PALP_BOB: { ikKey: "curiosa", kind: "palp", strokesMin: 3, strokesMax: 6, durMin: 0.55, durMax: 1.20 },
    CROUCH_COIL: { ikKey: "probing", kind: "coil", strokesMin: 1, strokesMax: 2, durMin: 0.45, durMax: 0.90 },
    SAFETY_SILK_TAP: { ikKey: "ancorar_seda", kind: "silk", strokesMin: 1, strokesMax: 2, durMin: 0.50, durMax: 0.95 },

    // 3. Argiope (tecela_canto)
    LEG_PAIR_ALIGN: { ikKey: "postura_x", kind: "still_align", strokesMin: 1, strokesMax: 2, durMin: 0.90, durMax: 1.85 },
    WEB_PLUCKING: { ikKey: "beliscar_teia", kind: "pluck", strokesMin: 2, strokesMax: 4, durMin: 0.65, durMax: 1.30 },
    STABILIMENTUM_TOUCH: { ikKey: "probing", kind: "single_probe", strokesMin: 1, strokesMax: 3, durMin: 0.70, durMax: 1.35 },
    PREY_CHECK_TURN: { ikKey: "curiosa", kind: "head_tilt", strokesMin: 1, strokesMax: 2, durMin: 0.60, durMax: 1.20 },

    // 4. Aranha-Joro
    HIGH_KNEE_STEP: { ikKey: "probing", kind: "single_probe", strokesMin: 1, strokesMax: 2, durMin: 0.75, durMax: 1.45 },
    FROZEN_TUCK: { ikKey: "soneca_espreguica", kind: "still_tuck", strokesMin: 1, strokesMax: 1, durMin: 0.95, durMax: 1.50 },
    GOLDEN_PLUCK: { ikKey: "beliscar_teia", kind: "pluck", strokesMin: 2, strokesMax: 4, durMin: 0.70, durMax: 1.35 },
    SILK_REEL: { ikKey: "grooming", kind: "groom", pairOptions: [0, 1], strokesMin: 2, strokesMax: 4, durMin: 0.80, durMax: 1.55 },

    // 5. Aranha-Pavão
    FAN_FLICK_TEST: { ikKey: "curiosa", kind: "fan_flick", strokesMin: 2, strokesMax: 3, durMin: 0.55, durMax: 1.10 },
    LEG3_WAVE_ALT: { ikKey: "probing", kind: "single_probe", strokesMin: 2, strokesMax: 4, durMin: 0.65, durMax: 1.25 },
    ABDOMEN_DRUM: { ikKey: "ancorar_seda", kind: "drum", strokesMin: 2, strokesMax: 5, durMin: 0.60, durMax: 1.15 },
    ARC_SIDESTEP: { ikKey: "curiosa", kind: "head_tilt", strokesMin: 1, strokesMax: 3, durMin: 0.50, durMax: 1.05 },
    LEG3_GROOM: { ikKey: "banho_completo", kind: "groom", pairOptions: [0, 1], strokesMin: 2, strokesMax: 5, durMin: 0.75, durMax: 1.50 },

    // 6. Filhote Tecelão
    ABDOMEN_TIPTOE: { ikKey: "ancorar_seda", kind: "tiptoe", strokesMin: 1, strokesMax: 2, durMin: 0.55, durMax: 1.05 },
    GENTLE_TOUCH_RECOIL: { ikKey: "probing", kind: "single_probe", strokesMin: 1, strokesMax: 2, durMin: 0.45, durMax: 0.95 },
    MICRO_BOUNCE: { ikKey: "curiosa", kind: "coil", strokesMin: 2, strokesMax: 3, durMin: 0.45, durMax: 0.90 },
    FAST_PALP_WIGGLE: { ikKey: "curiosa", kind: "palp", strokesMin: 3, strokesMax: 6, durMin: 0.50, durMax: 1.05 },

    // 7. Tarântula Golias
    TACTILE_PROBE_PAUSE: { ikKey: "probing", kind: "single_probe", strokesMin: 1, strokesMax: 2, durMin: 1.10, durMax: 2.15 },
    CHELICERAE_GROOM: { ikKey: "grooming", kind: "groom", pairOptions: [0, 1], strokesMin: 2, strokesMax: 6, durMin: 1.15, durMax: 2.20 },
    URTICATING_BRUSH: { ikKey: "escovar_cerdas", kind: "rear_groom", pairOptions: [3], strokesMin: 2, strokesMax: 5, durMin: 1.05, durMax: 1.95 },
    WEIGHT_SHIFT: { ikKey: "soneca_espreguica", kind: "still_align", strokesMin: 1, strokesMax: 1, durMin: 0.95, durMax: 1.45 },

    // Genéricos compartilhados (higiene sensorial / repouso)
    GROOM_SENSOR_GENERIC: { ikKey: "banho_completo", kind: "groom", pairOptions: [0, 1], strokesMin: 2, strokesMax: 6, durMin: 0.85, durMax: 1.85 },
    ATTENTIVE_STILL: { ikKey: "postura_x", kind: "still_align", strokesMin: 1, strokesMax: 1, durMin: 0.50, durMax: 1.25 }
  };

  const SPECIES_MICRO_POOLS = {
    nandu: ["FRONT_LEG_PROBE", "PALP_CHECK", "ANCHOR_DRAGLINE", "PEEK_RETRACT", "GROOM_SENSOR_GENERIC", "ATTENTIVE_STILL"],
    papa_moscas: ["HEAD_TILT_SNAP", "PALP_BOB", "EYE_WIPE", "CROUCH_COIL", "SAFETY_SILK_TAP", "ATTENTIVE_STILL"],
    tecela_canto: ["LEG_PAIR_ALIGN", "WEB_PLUCKING", "STABILIMENTUM_TOUCH", "PREY_CHECK_TURN"],
    aranha_joro: ["HIGH_KNEE_STEP", "GOLDEN_PLUCK", "SILK_REEL", "FROZEN_TUCK", "ATTENTIVE_STILL"],
    aranha_pavao: ["FAN_FLICK_TEST", "LEG3_WAVE_ALT", "ABDOMEN_DRUM", "ARC_SIDESTEP", "LEG3_GROOM"],
    filhote: ["FAST_PALP_WIGGLE", "GENTLE_TOUCH_RECOIL", "ABDOMEN_TIPTOE", "MICRO_BOUNCE", "ATTENTIVE_STILL"],
    tarantula_golias: ["TACTILE_PROBE_PAUSE", "WEIGHT_SHIFT", "CHELICERAE_GROOM", "URTICATING_BRUSH"]
  };

  class MicroActionController {
    constructor(speciesId = "nandu", options = {}) {
      this.speciesId = speciesId;
      this.maxRingSize = clamp(options.ringSize || 6, 4, 6);
      this.maxVisitedZones = 3;

      // Ring Buffers (0 = mais recente .. N-1 = mais antiga)
      this.actionHistory = [];
      this.microHistory = [];

      // Saturação espacial (últimos 3 cards / zonas visitadas com decaimento 60–120s)
      this.visitedZones = [];
      this._currentZoneId = null;
      this._currentZoneDwell = 0;

      // Memória paramétrica para alternar lados/pares/ângulos sem repetição mecânica
      this._lastLegSide = Math.random() < 0.5 ? -1 : 1;
      this._lastPairIndex = 0;
      this._lastTurnSign = Math.random() < 0.5 ? -1 : 1;
      this._noiseSeed = randRange(1, 1000);

      // Estado ativo do micro-gesto paramétrico corrente
      this.activeGesture = null;
    }

    _nowSec() {
      return typeof performance !== "undefined" ? performance.now() * 0.001 : Date.now() * 0.001;
    }

    /**
     * 4.1 Action Ring Buffer: Registra ação executada e aplica penalidades decrescentes
     */
    recordAction(actionId) {
      if (!actionId || actionId === "LEAVE_HOTZONE") return;
      const now = this._nowSec();
      this._pruneActionHistory(now);
      this.actionHistory.unshift({
        id: actionId,
        timestamp: now,
        decayWindowSec: randRange(30, 90)
      });
      if (this.actionHistory.length > this.maxRingSize) {
        this.actionHistory.length = this.maxRingSize;
      }
    }

    recordMicroAction(microActionId) {
      if (!microActionId) return;
      const now = this._nowSec();
      this._pruneMicroHistory(now);
      this.microHistory.unshift({
        id: microActionId,
        timestamp: now,
        decayWindowSec: randRange(30, 75)
      });
      if (this.microHistory.length > this.maxRingSize) {
        this.microHistory.length = this.maxRingSize;
      }
    }

    _pruneActionHistory(now) {
      for (let i = this.actionHistory.length - 1; i >= 0; i--) {
        const entry = this.actionHistory[i];
        if (now - entry.timestamp >= entry.decayWindowSec) {
          this.actionHistory.splice(i, 1);
        }
      }
    }

    _pruneMicroHistory(now) {
      for (let i = this.microHistory.length - 1; i >= 0; i--) {
        const entry = this.microHistory[i];
        if (now - entry.timestamp >= entry.decayWindowSec) {
          this.microHistory.splice(i, 1);
        }
      }
    }

    /**
     * Proibição estrita: nunca repetir exatamente a última ação em sequência!
     */
    wasJustExecuted(actionId) {
      if (this.actionHistory.length === 0) return false;
      const last = this.actionHistory[0];
      if (last.id !== actionId) return false;
      const age = this._nowSec() - last.timestamp;
      return age < Math.min(28, last.decayWindowSec * 0.65);
    }

    wasMicroJustExecuted(microActionId) {
      if (this.microHistory.length === 0) return false;
      return this.microHistory[0].id === microActionId;
    }

    /**
     * Retorna a penalidade acumulada (0.0 a 0.85) para uma ação recente:
     * Última: -0.55 | Penúltima: -0.30 | Antepenúltima: -0.15 (decaindo suavemente em 30–90s)
     */
    getActionPenalty(actionId) {
      const now = this._nowSec();
      let penalty = 0;
      for (let i = 0; i < this.actionHistory.length; i++) {
        const entry = this.actionHistory[i];
        if (entry.id !== actionId) continue;
        const age = now - entry.timestamp;
        if (age >= entry.decayWindowSec) continue;
        const basePen = RECENCY_PENALTIES[i] !== undefined ? RECENCY_PENALTIES[i] : 0.02;
        const decay = 0.5 * (1 + Math.cos((Math.PI * age) / entry.decayWindowSec));
        penalty += basePen * decay;
      }
      return clamp(penalty, 0, 0.88);
    }

    getMicroPenalty(microActionId) {
      const now = this._nowSec();
      let penalty = 0;
      for (let i = 0; i < this.microHistory.length; i++) {
        const entry = this.microHistory[i];
        if (entry.id !== microActionId) continue;
        const age = now - entry.timestamp;
        if (age >= entry.decayWindowSec) continue;
        const basePen = RECENCY_PENALTIES[i] !== undefined ? RECENCY_PENALTIES[i] : 0.03;
        const decay = 0.5 * (1 + Math.cos((Math.PI * age) / entry.decayWindowSec));
        penalty += basePen * decay;
      }
      return clamp(penalty, 0, 0.90);
    }

    /**
     * 4.2 Saturação Espacial (visitedZones: últimos 3 cards/regiões com decaimento em 60–120s)
     */
    updateSpatialMemory(dt, zoneId) {
      const now = this._nowSec();
      for (let i = this.visitedZones.length - 1; i >= 0; i--) {
        const z = this.visitedZones[i];
        const age = now - z.timestamp;
        if (age >= z.decaySec) {
          this.visitedZones.splice(i, 1);
        } else {
          z.saturation = 0.5 * (1 + Math.cos((Math.PI * age) / z.decaySec));
        }
      }

      if (!zoneId) {
        this._currentZoneId = null;
        this._currentZoneDwell = 0;
        return;
      }

      if (zoneId === this._currentZoneId) {
        this._currentZoneDwell += dt;
        if (this._currentZoneDwell >= 0.85) {
          this.markZoneVisited(zoneId);
        }
      } else {
        this._currentZoneId = zoneId;
        this._currentZoneDwell = dt;
      }
    }

    markZoneVisited(zoneId) {
      if (!zoneId) return;
      const now = this._nowSec();
      const existingIdx = this.visitedZones.findIndex((z) => z.zoneId === zoneId);
      if (existingIdx !== -1) {
        const item = this.visitedZones.splice(existingIdx, 1)[0];
        item.timestamp = now;
        item.saturation = 1.0;
        this.visitedZones.unshift(item);
      } else {
        this.visitedZones.unshift({
          zoneId,
          timestamp: now,
          decaySec: randRange(60, 120),
          saturation: 1.0
        });
        if (this.visitedZones.length > this.maxVisitedZones) {
          this.visitedZones.length = this.maxVisitedZones;
        }
      }
    }

    getZonePenalty(zoneId) {
      if (!zoneId) return 0;
      for (let i = 0; i < this.visitedZones.length; i++) {
        if (this.visitedZones[i].zoneId === zoneId) {
          return this.visitedZones[i].saturation * (i === 0 ? 0.92 : i === 1 ? 0.65 : 0.40);
        }
      }
      return 0;
    }

    getExcludedZoneIds() {
      const out = [];
      for (let i = 0; i < this.visitedZones.length; i++) {
        if (this.visitedZones[i].saturation > 0.25) {
          out.push(this.visitedZones[i].zoneId);
        }
      }
      return out;
    }

    /**
     * 4.3 Variação Paramétrica de Gestos:
     * Sorteia uma micro-ação permitida à espécie (sem repetir a anterior!) e gera
     * parâmetros únicos de pata (esq/dir), par (I/II/IV), número de passadas (2 a 6) e cadência.
     */
    nextParametricGesture(forcedKind = null) {
      const pool = SPECIES_MICRO_POOLS[this.speciesId] || SPECIES_MICRO_POOLS.nandu;
      let candidates = [];

      if (forcedKind === "groom") {
        candidates = pool.filter((id) => {
          const def = MICRO_CATALOG[id];
          return def && (def.kind === "groom" || def.kind === "rear_groom");
        });
        if (candidates.length === 0) candidates = ["GROOM_SENSOR_GENERIC"];
      } else {
        candidates = pool.filter((id) => !this.wasMicroJustExecuted(id));
        if (candidates.length === 0) candidates = pool.slice();
      }

      // Pondera inversamente pela penalidade recente
      let totalW = 0;
      const weights = [];
      for (let i = 0; i < candidates.length; i++) {
        const pen = this.getMicroPenalty(candidates[i]);
        const w = Math.max(0.05, 1.0 - pen);
        weights.push(w);
        totalW += w;
      }

      let pickedId = candidates[0];
      let r = Math.random() * totalW;
      for (let i = 0; i < candidates.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          pickedId = candidates[i];
          break;
        }
      }

      this.recordMicroAction(pickedId);
      const spec = MICRO_CATALOG[pickedId] || MICRO_CATALOG.FRONT_LEG_PROBE;

      // Alterna sempre o lado principal em relação à execução anterior (com 22% de chance de variar livre)
      const legSide = Math.random() < 0.78 ? -this._lastLegSide : this._lastLegSide;
      this._lastLegSide = legSide;

      const pairOpts = spec.pairOptions || [0, 1];
      let pairIndex = pairOpts[0];
      if (pairOpts.length > 1) {
        const otherPairs = pairOpts.filter((p) => p !== this._lastPairIndex);
        pairIndex = otherPairs.length > 0 && Math.random() < 0.72
          ? otherPairs[Math.floor(Math.random() * otherPairs.length)]
          : pairOpts[Math.floor(Math.random() * pairOpts.length)];
      }
      this._lastPairIndex = pairIndex;

      const strokes = randInt(spec.strokesMin || 2, spec.strokesMax || 6);
      const cadence = randRange(0.78, 1.32);
      const baseDur = randRange(spec.durMin || 0.65, spec.durMax || 1.55);
      const duration = spec.kind === "groom" || spec.kind === "rear_groom"
        ? clamp((strokes * 0.27) / cadence, 0.55, 2.45)
        : clamp(baseDur / Math.sqrt(cadence), 0.42, 2.35);

      // Calcula janela temporal paramétrica de `tempoComportamento` para o solver IK selecionar
      // exatamente a pata esquerda/direita e o par dianteiro/intermediário desejado!
      let phaseStart = 0;
      let phaseSpan = 0.80;
      let ikKey = spec.ikKey;

      if (spec.kind === "groom") {
        if (pairIndex === 1) {
          ikKey = "banho_completo";
          phaseStart = legSide === -1 ? 1.66 : 2.48;
          phaseSpan = 0.74;
        } else {
          ikKey = "grooming";
          phaseStart = legSide === -1 ? 0.02 : 0.84;
          phaseSpan = 0.76;
        }
      } else if (spec.kind === "rear_groom") {
        ikKey = "escovar_cerdas";
        phaseStart = legSide === -1 ? 0.04 : 1.08;
        phaseSpan = 0.96;
      } else if (spec.kind === "single_probe") {
        ikKey = "probing";
        // Em `probing`, wave = sin(tm * 5.2 + (s===1 ? PI : 0)):
        // [0..0.58] ergue apenas pata esquerda; [0.61..1.18] ergue apenas pata direita!
        phaseStart = legSide === -1 ? 0.02 : 0.62;
        phaseSpan = 0.54;
      } else if (spec.kind === "still_tuck") {
        ikKey = "soneca_espreguica";
        phaseStart = 0.05;
        phaseSpan = 1.35;
      }

      const gesture = {
        id: pickedId,
        kind: spec.kind,
        ikKey,
        legSide,
        pairIndex,
        strokes,
        cadence,
        duration,
        elapsed: 0,
        phaseStart,
        phaseSpan,
        headTiltDeg: legSide * randRange(6, 16),
        palpFreqMul: randRange(0.82, 1.38)
      };

      this.activeGesture = gesture;
      return gesture;
    }

    /**
     * Avança o relógio paramétrico do gesto ativo e devolve o `tempoComportamento`
     * modulado para que nenhuma limpeza ou tateio tenha ritmo ou pata repetitivos.
     */
    stepActiveGesture(dt) {
      const g = this.activeGesture;
      if (!g) return { ikKey: "probing", virtualTime: 0, done: true };
      g.elapsed += dt;
      const done = g.elapsed >= g.duration;

      let virtualTime = g.elapsed * g.cadence;
      if (g.kind === "groom" || g.kind === "rear_groom" || g.kind === "single_probe" || g.kind === "still_tuck") {
        // Mantém dentro da janela da pata escolhida enquanto oscila com `strokes` passadas
        const localCycle = (g.elapsed * g.cadence * (g.strokes / Math.max(0.4, g.duration))) % 1;
        virtualTime = g.phaseStart + localCycle * g.phaseSpan;
      }
      return {
        id: g.id,
        kind: g.kind,
        ikKey: g.ikKey,
        virtualTime,
        headTiltDeg: g.headTiltDeg,
        done
      };
    }

    /**
     * 4.3 Locomoção Orgânica:
     * Limite estrito de segmento reto entre 90 e 140 px com desvios orgânicos de 25° a 75°!
     */
    nextWanderSegment(currentHeadingRad, x, y, vw, vh) {
      const limitPx = randRange(90, 140);
      // Alterna preferencialmente o sentido da curva, mas corrige se estiver perto da parede da tela
      let turnSign = Math.random() < 0.68 ? -this._lastTurnSign : this._lastTurnSign;
      const margin = 95;
      if (x < margin || x > vw - margin || y < margin || y > vh - margin) {
        const toCenter = Math.atan2(vh * 0.5 - y, vw * 0.5 - x);
        let diff = (toCenter - currentHeadingRad) % (Math.PI * 2);
        if (diff > Math.PI) diff -= Math.PI * 2;
        if (diff < -Math.PI) diff += Math.PI * 2;
        turnSign = diff >= 0 ? 1 : -1;
      }
      this._lastTurnSign = turnSign;

      const deviationDeg = turnSign * randRange(25, 75);
      const deviationRad = (deviationDeg * Math.PI) / 180;
      return {
        straightLimitPx: limitPx,
        deviationDeg,
        deviationRad,
        pauseSec: randRange(0.26, 0.72)
      };
    }

    /**
     * Ruído 1D suave de 3 oitavas para Wander Steering contínuo entre guinadas
     */
    sampleWanderNoise(timeSec) {
      const t = timeSec + this._noiseSeed;
      return (
        Math.sin(t * 0.83) * 0.54 +
        Math.sin(t * 1.91 + 1.3) * 0.31 +
        Math.sin(t * 3.67 + 2.7) * 0.15
      );
    }
  }

  MicroActionController.MICRO_CATALOG = MICRO_CATALOG;
  MicroActionController.SPECIES_MICRO_POOLS = SPECIES_MICRO_POOLS;

  root.MicroActionController = MicroActionController;
})(typeof globalThis !== "undefined" ? globalThis : window);
