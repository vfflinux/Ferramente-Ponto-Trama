// ==========================================================================
// PONTO & TRAMA — CÉREBRO BIOLÓGICO DAS ARANHAS (SpiderBrain.js — Utility AI)
// Especificação Cognitiva Definitiva para as 7 Espécies Procedurais:
// - 6 Impulsos Homeostáticos contínuos (0..100):
//     hunger, safety, stamina, nestDrive, curiosity, socialDrive
// - 5 Status Fisiológicos contínuos (0..100):
//     silkReserve, hydration, adrenaline, groomingNeed, lightComfort
// - Avaliação contínua a cada 0.25s–0.45s (ou imediata se safety < 20 / HotZone)
// - Histerese (+0.20 na ação ativa + minCommitTime) contra tremores de indecisão
// - Seleção Ponderada Softmax Top-K (K = 2..3) fora de emergência
// - Pausa de Antecipação Cognitiva (DECIDE_PAUSE: 0.25s–0.65s encarando o alvo)
// - Hierarquia de 4 Camadas de Frequência (Cotidiana 70%, Ocasional 20%,
//   Rara 8% com cooldown 90–180s, Lendária 2% com cooldown 120–300s).
// ==========================================================================

(function initSpiderBrainModule(root) {
  "use strict";

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  // Hierarquia biológica de frequência e cooldowns (em segundos)
  const FREQUENCY_TIERS = {
    DAILY: { id: "cotidiana", weightCap: 0.92, cdMin: 0, cdMax: 2.5 },
    OCCASIONAL: { id: "ocasional", weightCap: 0.84, cdMin: 16, cdMax: 38 },
    RARE: { id: "rara", weightCap: 0.78, cdMin: 90, cdMax: 180 },
    LEGENDARY: { id: "lendaria", weightCap: 0.82, cdMin: 120, cdMax: 300 }
  };

  // Perfis ecológicos exclusivos das 7 espécies (Seção 7 da Especificação)
  const SPECIES_ECOLOGY = {
    nandu: {
      id: "nandu",
      nome: "Ñanduobyeté",
      perfil: "Patrulheira de bordas e mascote ágil",
      isWeaver: true,
      isSalticid: false,
      luminancePref: 0.48,
      hotZoneLimit: 2.2,
      metabolism: 1.0,
      courageBase: 0.62,
      threatReaction: "RETREAT_SOLID_CORNER",
      macroActions: [
        "PATROL_EDGE",
        "CORNER_PEEK",
        "RAPPEL",
        "ANCHOR_WEB_LINE",
        "LASSO_HUNT",
        "TENSION_BRIDGE",
        "SEEK_DEW",
        "GROOM_SENSOR",
        "REST_NAP",
        "MOLT_EVENT"
      ],
      microActions: [
        "ANCHOR_DRAGLINE",
        "PEEK_RETRACT",
        "PALP_CHECK",
        "FRONT_LEG_PROBE"
      ]
    },

    papa_moscas: {
      id: "papa_moscas",
      nome: "Papa-Moscas",
      perfil: "Salticídeo curioso de visão frontal longa",
      isWeaver: false,
      isSalticid: true,
      luminancePref: 0.74,
      hotZoneLimit: 2.2,
      metabolism: 1.28,
      courageBase: 0.68,
      threatReaction: "EVASIVE_BACK_ARC_JUMP",
      macroActions: [
        "STOP_AND_GO_EXPLORE",
        "TRACK_CURSOR",
        "STALK_PREY",
        "BALLISTIC_POUNCE",
        "HIGH_VANTAGE_HOP",
        "CHAIN_HOP_RECOIL",
        "SEEK_DEW",
        "GROOM_SENSOR",
        "REST_NAP"
      ],
      microActions: [
        "HEAD_TILT_SNAP",
        "EYE_WIPE",
        "PALP_BOB",
        "CROUCH_COIL",
        "SAFETY_SILK_TAP"
      ]
    },

    tecela_canto: {
      id: "tecela_canto",
      nome: "Argiope",
      perfil: "Tecelã paciente de postura cruciforme",
      isWeaver: true,
      isSalticid: false,
      luminancePref: 0.38,
      hotZoneLimit: 2.2,
      metabolism: 0.72,
      courageBase: 0.54,
      threatReaction: "WEB_PUMPING",
      macroActions: [
        "WEAVE_ORB_WEB",
        "X_POSTURE_WAIT",
        "RADIAL_RUSH",
        "SILK_WRAP_PREY",
        "MIGRATE_GAP",
        "TENSION_BRIDGE",
        "SILK_VEIL_DRAPE",
        "SEEK_DEW",
        "GROOM_SENSOR"
      ],
      microActions: [
        "LEG_PAIR_ALIGN",
        "WEB_PLUCKING",
        "STABILIMENTUM_TOUCH",
        "PREY_CHECK_TURN"
      ]
    },

    aranha_joro: {
      id: "aranha_joro",
      nome: "Aranha-Joro",
      perfil: "Tecelã graciosa e tímida de fios dourados",
      isWeaver: true,
      isSalticid: false,
      luminancePref: 0.30,
      hotZoneLimit: 2.2,
      metabolism: 0.78,
      courageBase: 0.32,
      threatReaction: "FREEZE_SHY",
      macroActions: [
        "WEAVE_GOLDEN_WEB",
        "GOLDEN_WAIT",
        "GOLDEN_CAPTURE",
        "SILK_GLIDE",
        "GRACEFUL_RELOCATE",
        "TENSION_BRIDGE",
        "SILK_VEIL_DRAPE",
        "SEEK_DEW",
        "GROOM_SENSOR",
        "MOLT_EVENT"
      ],
      microActions: [
        "HIGH_KNEE_STEP",
        "FROZEN_TUCK",
        "GOLDEN_PLUCK",
        "SILK_REEL"
      ]
    },

    aranha_pavao: {
      id: "aranha_pavao",
      nome: "Aranha-Pavão",
      perfil: "Dançarina acrobática e teatral",
      isWeaver: false,
      isSalticid: true,
      luminancePref: 0.70,
      hotZoneLimit: 2.2,
      metabolism: 1.22,
      courageBase: 0.58,
      threatReaction: "FOLD_AND_RETREAT",
      macroActions: [
        "SALTICID_EXPLORE",
        "STAGE_SEEK",
        "PEACOCK_DANCE",
        "STALK_LEAP",
        "FOLD_AND_RETREAT",
        "CHAIN_HOP_RECOIL",
        "SEEK_DEW",
        "GROOM_SENSOR",
        "REST_NAP"
      ],
      microActions: [
        "FAN_FLICK_TEST",
        "LEG3_WAVE_ALT",
        "ABDOMEN_DRUM",
        "ARC_SIDESTEP",
        "LEG3_GROOM"
      ]
    },

    filhote: {
      id: "filhote",
      nome: "Filhote Tecelão",
      perfil: "Explorador diminuto e delicado",
      isWeaver: true,
      isSalticid: false,
      luminancePref: 0.56,
      hotZoneLimit: 2.2,
      metabolism: 1.15,
      courageBase: 0.26,
      threatReaction: "AERIAL_THREAD_ESCAPE",
      macroActions: [
        "TIMID_EXPLORE",
        "ICON_PERCH",
        "RAPPEL_MINI",
        "TIPTOE_LAUNCH",
        "BALLOON_DRIFT",
        "SEEK_DEW",
        "GROOM_SENSOR"
      ],
      microActions: [
        "ABDOMEN_TIPTOE",
        "GENTLE_TOUCH_RECOIL",
        "MICRO_BOUNCE",
        "FAST_PALP_WIGGLE"
      ]
    },

    tarantula_golias: {
      id: "tarantula_golias",
      nome: "Tarântula Golias",
      perfil: "Predadora dominante de peso e emboscada",
      isWeaver: false,
      isSalticid: false,
      luminancePref: 0.18,
      hotZoneLimit: 3.0,
      metabolism: 0.65,
      courageBase: 0.94,
      threatReaction: "THREAT_POSE",
      macroActions: [
        "HEAVY_PROWL",
        "EDGE_AMBUSH",
        "SHORT_LUNGE_STRIKE",
        "INTIMIDATE_PASS",
        "THREAT_POSE",
        "THREAT_SHOCKWAVE",
        "SEEK_DEW",
        "GROOM_SENSOR",
        "REST_NAP",
        "MOLT_EVENT"
      ],
      microActions: [
        "TACTILE_PROBE_PAUSE",
        "CHELICERAE_GROOM",
        "URTICATING_BRUSH",
        "WEIGHT_SHIFT"
      ]
    }
  };

  // Metadados de cada ação: camada de raridade, tempo mínimo de compromisso (histerese),
  // custo mínimo de seda (bloqueado se silkReserve < 20) e se exige pausa cognitiva prévia.
  const ACTION_META = {
    // Emergência / Regra de UI
    LEAVE_HOTZONE: { tier: "DAILY", minCommit: 0.9, needsDecidePause: false, silkMin: 0 },
    RETREAT_SOLID_CORNER: { tier: "OCCASIONAL", minCommit: 1.4, needsDecidePause: false, silkMin: 0 },
    EVASIVE_BACK_ARC_JUMP: { tier: "OCCASIONAL", minCommit: 0.85, needsDecidePause: false, silkMin: 8 },
    WEB_PUMPING: { tier: "OCCASIONAL", minCommit: 1.2, needsDecidePause: false, silkMin: 0 },
    FREEZE_SHY: { tier: "LEGENDARY", minCommit: 2.6, cdMin: 90, cdMax: 190, needsDecidePause: false, silkMin: 0 },
    FOLD_AND_RETREAT: { tier: "OCCASIONAL", minCommit: 1.2, needsDecidePause: false, silkMin: 0 },
    AERIAL_THREAD_ESCAPE: { tier: "OCCASIONAL", minCommit: 1.8, needsDecidePause: false, silkMin: 15 },

    // Cotidianas (~70% do tempo)
    PATROL_EDGE: { tier: "DAILY", minCommit: 2.8, needsDecidePause: true, silkMin: 0 },
    CORNER_PEEK: { tier: "DAILY", minCommit: 2.2, needsDecidePause: true, silkMin: 0 },
    STOP_AND_GO_EXPLORE: { tier: "DAILY", minCommit: 2.4, needsDecidePause: true, silkMin: 0 },
    X_POSTURE_WAIT: { tier: "DAILY", minCommit: 4.0, needsDecidePause: false, silkMin: 0 },
    GOLDEN_WAIT: { tier: "DAILY", minCommit: 3.8, needsDecidePause: false, silkMin: 0 },
    SALTICID_EXPLORE: { tier: "DAILY", minCommit: 2.4, needsDecidePause: true, silkMin: 0 },
    STAGE_SEEK: { tier: "DAILY", minCommit: 2.2, needsDecidePause: true, silkMin: 0 },
    TIMID_EXPLORE: { tier: "DAILY", minCommit: 2.3, needsDecidePause: true, silkMin: 0 },
    ICON_PERCH: { tier: "DAILY", minCommit: 2.5, needsDecidePause: true, silkMin: 0 },
    HEAVY_PROWL: { tier: "DAILY", minCommit: 3.4, needsDecidePause: true, silkMin: 0 },
    EDGE_AMBUSH: { tier: "DAILY", minCommit: 3.8, needsDecidePause: true, silkMin: 0 },
    REST_NAP: { tier: "DAILY", minCommit: 2.6, needsDecidePause: false, silkMin: 0 },

    // Ocasionais (~20% do tempo)
    RAPPEL: { tier: "OCCASIONAL", minCommit: 3.0, needsDecidePause: true, silkMin: 25 },
    RAPPEL_MINI: { tier: "OCCASIONAL", minCommit: 2.6, needsDecidePause: true, silkMin: 25 },
    ANCHOR_WEB_LINE: { tier: "OCCASIONAL", minCommit: 1.8, needsDecidePause: false, silkMin: 20 },
    WEAVE_ORB_WEB: { tier: "OCCASIONAL", minCommit: 4.2, needsDecidePause: true, silkMin: 25 },
    WEAVE_GOLDEN_WEB: { tier: "OCCASIONAL", minCommit: 4.2, needsDecidePause: true, silkMin: 25 },
    MIGRATE_GAP: { tier: "OCCASIONAL", minCommit: 2.8, needsDecidePause: true, silkMin: 20 },
    GRACEFUL_RELOCATE: { tier: "OCCASIONAL", minCommit: 2.8, needsDecidePause: true, silkMin: 0 },
    TRACK_CURSOR: { tier: "OCCASIONAL", minCommit: 1.9, needsDecidePause: false, silkMin: 0 },
    HIGH_VANTAGE_HOP: { tier: "OCCASIONAL", minCommit: 1.6, needsDecidePause: true, silkMin: 12 },
    TIPTOE_LAUNCH: { tier: "OCCASIONAL", minCommit: 1.8, needsDecidePause: true, silkMin: 20 },
    LASSO_HUNT: { tier: "OCCASIONAL", minCommit: 2.6, needsDecidePause: false, silkMin: 20 },
    STALK_PREY: { tier: "OCCASIONAL", minCommit: 2.2, needsDecidePause: false, silkMin: 0 },
    BALLISTIC_POUNCE: { tier: "OCCASIONAL", minCommit: 1.4, needsDecidePause: false, silkMin: 10 },
    RADIAL_RUSH: { tier: "OCCASIONAL", minCommit: 1.8, needsDecidePause: false, silkMin: 0 },
    SILK_WRAP_PREY: { tier: "OCCASIONAL", minCommit: 2.2, needsDecidePause: false, silkMin: 20 },
    GOLDEN_CAPTURE: { tier: "OCCASIONAL", minCommit: 2.2, needsDecidePause: false, silkMin: 20 },
    STALK_LEAP: { tier: "OCCASIONAL", minCommit: 1.8, needsDecidePause: false, silkMin: 8 },
    SHORT_LUNGE_STRIKE: { tier: "OCCASIONAL", minCommit: 2.0, needsDecidePause: false, silkMin: 0 },
    INTIMIDATE_PASS: { tier: "OCCASIONAL", minCommit: 2.0, needsDecidePause: false, silkMin: 0 },
    SEEK_DEW: { tier: "OCCASIONAL", minCommit: 2.8, needsDecidePause: true, silkMin: 0 },
    GROOM_SENSOR: { tier: "OCCASIONAL", minCommit: 1.9, needsDecidePause: false, silkMin: 0 },

    // Raras (~8% do tempo — cooldown 90..180s)
    PEACOCK_DANCE: { tier: "RARE", minCommit: 3.4, cdMin: 90, cdMax: 180, needsDecidePause: true, silkMin: 0 },
    TENSION_BRIDGE: { tier: "RARE", minCommit: 3.2, cdMin: 95, cdMax: 185, needsDecidePause: true, silkMin: 35 },
    SILK_VEIL_DRAPE: { tier: "RARE", minCommit: 3.6, cdMin: 110, cdMax: 200, needsDecidePause: false, silkMin: 30 },
    CHAIN_HOP_RECOIL: { tier: "RARE", minCommit: 2.2, cdMin: 90, cdMax: 165, needsDecidePause: false, silkMin: 15 },
    SILK_GLIDE: { tier: "RARE", minCommit: 2.8, cdMin: 90, cdMax: 170, needsDecidePause: true, silkMin: 25 },
    BALLOON_DRIFT: { tier: "RARE", minCommit: 4.5, cdMin: 90, cdMax: 180, needsDecidePause: true, silkMin: 28 },

    // Lendárias (~2% do tempo — cooldown 120..300s)
    THREAT_POSE: { tier: "LEGENDARY", minCommit: 2.4, cdMin: 120, cdMax: 260, needsDecidePause: false, silkMin: 0 },
    THREAT_SHOCKWAVE: { tier: "LEGENDARY", minCommit: 2.2, cdMin: 140, cdMax: 300, needsDecidePause: false, silkMin: 0 },
    MOLT_EVENT: { tier: "LEGENDARY", minCommit: 5.0, cdMin: 180, cdMax: 300, needsDecidePause: true, silkMin: 25 }
  };

  // Cooldowns globais compartilhados por espécie/ação rara ou lendária para garantir
  // que mesmo quando novas aranhas nascem, eventos raros/lendários respeitem 90–300s!
  const GLOBAL_ACTION_COOLDOWNS = new Map();

  function getGlobalCooldownRemaining(speciesId, actionId, nowSec) {
    const key = `${speciesId}:${actionId}`;
    const until = GLOBAL_ACTION_COOLDOWNS.get(key) || 0;
    return Math.max(0, until - nowSec);
  }

  function setGlobalCooldown(speciesId, actionId, nowSec, durationSec) {
    if (durationSec <= 0) return;
    GLOBAL_ACTION_COOLDOWNS.set(`${speciesId}:${actionId}`, nowSec + durationSec);
  }

  class SpiderBrain {
    constructor(speciesId = "nandu", options = {}) {
      this.speciesId = SPECIES_ECOLOGY[speciesId] ? speciesId : "nandu";
      this.ecology = SPECIES_ECOLOGY[this.speciesId];
      this.microController = options.microController || (root.MicroActionController ? new root.MicroActionController(this.speciesId) : null);

      const traits = options.personality || {};
      this.traits = {
        courage: clamp(traits.coragem || traits.courage || randRange(0.86, 1.14), 0.75, 1.25),
        curiosity: clamp(traits.curiosidade || traits.curiosity || randRange(0.86, 1.14), 0.75, 1.25),
        rhythm: clamp(traits.ritmo || traits.rhythm || randRange(0.88, 1.12), 0.75, 1.25)
      };

      const isDaytime = (() => {
        const h = new Date().getHours();
        return h >= 6 && h < 19;
      })();

      // 3.1 Vetor Homeostático (6 Impulsos Vitais contínuos de 0 a 100)
      this.drives = {
        hunger: clamp(randRange(24, 54), 0, 100),
        safety: clamp(randRange(74, 94), 0, 100),
        stamina: clamp(randRange(76, 96), 0, 100),
        nestDrive: clamp(this.ecology.isWeaver ? randRange(46, 76) : randRange(12, 34), 0, 100),
        curiosity: clamp((this.ecology.isSalticid ? 64 : 44) + (isDaytime ? 10 : -8) + randRange(-10, 10), 0, 100),
        socialDrive: clamp(randRange(28, 68), 0, 100)
      };

      // 3.2 Status Fisiológicos Contínuos (5 Variáveis de 0 a 100)
      this.physiology = {
        silkReserve: clamp(this.ecology.isWeaver ? randRange(68, 96) : randRange(48, 84), 0, 100),
        hydration: clamp(randRange(64, 94), 0, 100),
        adrenaline: clamp(randRange(4, 14), 0, 100),
        groomingNeed: clamp(randRange(18, 46), 0, 100),
        lightComfort: 78
      };

      // Estado de decisão Utility AI
      this.currentAction = this._defaultActionForSpecies();
      this.previousAction = null;
      this.currentUtility = 0.65;
      this.commitRemaining = 1.2;
      this.actionElapsed = 0;
      this.evalTimer = randRange(0.18, 0.36);
      this.mood = "SERENE"; // "SERENE" | "ALERT" | "CURIOUS" | "HUNTING" | "THREATENED" | "FATIGUED"
      this.sereneTime = 0;
      this.provocationCount = 0;
      this.provocationDecayTimer = 0;
      this.ageSec = 0;

      // Pausa de Antecipação Cognitiva (DECIDE_PAUSE: 0.25s a 0.65s)
      this.decidePause = {
        active: false,
        remaining: 0,
        duration: 0.4,
        targetAngleDeg: null,
        probeSide: 1,
        pendingAction: null
      };

      // Cooldowns individuais por ação
      this.cooldowns = new Map();
      // Pré-aquece cooldown leve apenas em MOLT_EVENT para que ecdise continue autenticamente lendária (~2%)
      this.cooldowns.set("MOLT_EVENT", randRange(75, 160));

      // Buffer reutilizável para avaliação zero-GC
      this._scoredPool = [];
      this.lastTopCandidates = [];
    }

    _defaultActionForSpecies() {
      switch (this.speciesId) {
        case "nandu":
          return "PATROL_EDGE";
        case "papa_moscas":
          return "STOP_AND_GO_EXPLORE";
        case "tecela_canto":
          return "WEAVE_ORB_WEB";
        case "aranha_joro":
          return "GRACEFUL_RELOCATE";
        case "aranha_pavao":
          return "SALTICID_EXPLORE";
        case "filhote":
          return "TIMID_EXPLORE";
        case "tarantula_golias":
          return "HEAVY_PROWL";
        default:
          return "PATROL_EDGE";
      }
    }

    _nowSec() {
      return typeof performance !== "undefined" ? performance.now() * 0.001 : Date.now() * 0.001;
    }

    isActionOnCooldown(actionId) {
      const localCd = this.cooldowns.get(actionId) || 0;
      if (localCd > 0) return true;
      const meta = ACTION_META[actionId];
      if (meta && (meta.tier === "RARE" || meta.tier === "LEGENDARY")) {
        return getGlobalCooldownRemaining(this.speciesId, actionId, this._nowSec()) > 0;
      }
      return false;
    }

    triggerActionCooldown(actionId) {
      const meta = ACTION_META[actionId];
      if (!meta) return;
      const tier = FREQUENCY_TIERS[meta.tier] || FREQUENCY_TIERS.DAILY;
      const cdMin = meta.cdMin != null ? meta.cdMin : tier.cdMin;
      const cdMax = meta.cdMax != null ? meta.cdMax : tier.cdMax;
      if (cdMax > 0) {
        const dur = randRange(cdMin, cdMax);
        this.cooldowns.set(actionId, dur);
        if (meta.tier === "RARE" || meta.tier === "LEGENDARY") {
          setGlobalCooldown(this.speciesId, actionId, this._nowSec(), dur);
        }
      }
    }

    // Eventos biológicos externos para realimentação homeostática
    onPreyConsumed(preySize = 1.0) {
      this.drives.hunger = clamp(this.drives.hunger - 62 * preySize, 0, 100);
      this.drives.stamina = clamp(this.drives.stamina + 16, 0, 100);
      this.physiology.silkReserve = clamp(this.physiology.silkReserve + 24, 0, 100);
      this.physiology.groomingNeed = clamp(this.physiology.groomingNeed + 32, 0, 100);
      this.physiology.adrenaline = clamp(this.physiology.adrenaline - 18, 0, 100);
    }

    onSilkSpent(amount = 14) {
      this.physiology.silkReserve = clamp(this.physiology.silkReserve - amount, 0, 100);
    }

    onDewDrunk() {
      this.physiology.hydration = clamp(this.physiology.hydration + 58, 0, 100);
      this.drives.stamina = clamp(this.drives.stamina + 20, 0, 100);
    }

    onGroomCompleted() {
      this.physiology.groomingNeed = clamp(this.physiology.groomingNeed - 48, 0, 100);
      this.drives.safety = clamp(this.drives.safety + 4, 0, 100);
    }

    onWebBroken() {
      if (this.ecology.isWeaver) {
        this.drives.nestDrive = clamp(this.drives.nestDrive + 36, 0, 100);
      }
      this.drives.safety = clamp(this.drives.safety - 22, 0, 100);
      this.physiology.adrenaline = clamp(this.physiology.adrenaline + 28, 0, 100);
    }

    onStartle(intensity = 1.0, fromCursorProvocation = false) {
      const drop = (26 * intensity) / this.traits.courage;
      this.drives.safety = clamp(this.drives.safety - drop, 0, 100);
      this.physiology.adrenaline = clamp(this.physiology.adrenaline + 34 * intensity, 0, 100);
      this.sereneTime = 0;
      if (fromCursorProvocation) {
        this.provocationCount = Math.min(8, this.provocationCount + 1);
        this.provocationDecayTimer = 14.0;
      }
      // Força reavaliação imediata se safety cair abaixo de 20
      if (this.drives.safety < 20) {
        this.evalTimer = 0;
      }
    }

    /**
     * Passo 1: Atualiza Homeostase Contínua e Fisiologia (0..100) a cada frame
     */
    _updateHomeostasis(dt, env) {
      const d = this.drives;
      const p = this.physiology;
      const eco = this.ecology;

      // Decai cooldowns locais
      if (this.cooldowns.size > 0) {
        for (const [k, v] of this.cooldowns.entries()) {
          if (v <= dt) this.cooldowns.delete(k);
          else this.cooldowns.set(k, v - dt);
        }
      }

      if (this.provocationDecayTimer > 0) {
        this.provocationDecayTimer = Math.max(0, this.provocationDecayTimer - dt);
        if (this.provocationDecayTimer <= 0) {
          this.provocationCount = Math.max(0, this.provocationCount - 1);
          if (this.provocationCount > 0) this.provocationDecayTimer = 8.0;
        }
      }

      const isMoving = Boolean(env.isMoving);
      const isSprinting = Boolean(env.isSprinting);
      const isClimbing = Boolean(env.isClimbing);
      const isWeaving = Boolean(env.isWeaving);
      const isDancing = this.currentAction === "PEACOCK_DANCE";
      const isResting =
        !isMoving &&
        (this.currentAction === "REST_NAP" ||
          this.currentAction === "X_POSTURE_WAIT" ||
          this.currentAction === "GOLDEN_WAIT" ||
          this.currentAction === "EDGE_AMBUSH" ||
          this.currentAction === "ICON_PERCH");

      const effort =
        (isMoving ? 1.0 : 0.12) +
        (isSprinting ? 1.6 : 0) +
        (isClimbing ? 0.85 : 0) +
        (isWeaving ? 1.1 : 0) +
        (isDancing ? 1.45 : 0);

      // 1. hunger: cresce continuamente com o tempo e mais rápido sob esforço físico
      d.hunger = clamp(d.hunger + dt * (0.42 + effort * 0.48) * eco.metabolism, 0, 100);

      // 2. safety: decai bruscamente com cursor > 500 px/s, cliques próximos ou predador
      const cursorSpeed = env.cursorSpeed || 0;
      const cursorDist = Number.isFinite(env.cursorDist) ? env.cursorDist : 9999;
      const clickDist = Number.isFinite(env.recentClickDist) ? env.recentClickDist : 9999;
      const predatorDist = Number.isFinite(env.predatorDist) ? env.predatorDist : 9999;

      let threatDelta = 0;
      if (cursorSpeed > 500 && cursorDist < 290) {
        const prox = 1 - cursorDist / 290;
        threatDelta -= dt * (65 + prox * 120) / this.traits.courage;
        if (cursorDist < 190 && this.provocationDecayTimer < 12.5) {
          this.provocationCount = Math.min(8, this.provocationCount + dt * 2.6);
          this.provocationDecayTimer = 14.0;
        }
      }
      if (clickDist < 140) {
        threatDelta -= dt * 55 * (1 - clickDist / 140);
      }
      if (predatorDist < 260 && this.speciesId !== "tarantula_golias") {
        threatDelta -= dt * 75 * (1 - predatorDist / 260);
      }

      if (threatDelta < -0.01) {
        d.safety = clamp(d.safety + threatDelta, 0, 100);
        p.adrenaline = clamp(p.adrenaline + Math.abs(threatDelta) * 0.85, 0, 100);
        this.sereneTime = 0;
      } else {
        const shelterBonus = env.nearWallOrCorner || env.inWeb ? 1.65 : 1.0;
        d.safety = clamp(d.safety + dt * 3.4 * shelterBonus * this.traits.courage, 0, 100);
        if (cursorSpeed < 160) {
          this.sereneTime += dt;
        } else {
          this.sereneTime = Math.max(0, this.sereneTime - dt * 2);
        }
      }

      // 3. stamina: consumida em saltos/escaladas/tecelagem/cortejo; recupera em repouso
      if (isResting) {
        d.stamina = clamp(d.stamina + dt * 5.4, 0, 100);
      } else {
        d.stamina = clamp(d.stamina - dt * (effort * 1.35 - 0.35), 8, 100);
      }

      // 4. nestDrive: cresce em tecelãs sem teia ativa
      if (eco.isWeaver) {
        if (env.inWeb) {
          d.nestDrive = clamp(d.nestDrive - dt * 1.8, 10, 100);
        } else {
          d.nestDrive = clamp(d.nestDrive + dt * 1.45, 0, 100);
        }
      } else {
        d.nestDrive = clamp(d.nestDrive + (env.nearWallOrCorner ? -dt * 0.6 : dt * 0.4), 5, 65);
      }

      // 5. curiosity: sobe em ambiente sereno diante de estímulos novos
      const hasCalmCursorStimulus = env.cursorActive && cursorSpeed < 160 && cursorDist >= 75 && cursorDist <= 320;
      const hasClickStimulus = clickDist >= 75 && clickDist <= 250;
      const hasDistantPrey = Number.isFinite(env.nearestPreyDist) && env.nearestPreyDist < 360;
      if (d.safety > 55 && (hasCalmCursorStimulus || hasClickStimulus || hasDistantPrey)) {
        d.curiosity = clamp(d.curiosity + dt * 4.2 * this.traits.curiosity, 0, 100);
      } else if (d.safety < 40) {
        d.curiosity = clamp(d.curiosity - dt * 6.0, 8, 100);
      } else {
        d.curiosity = clamp(lerp(d.curiosity, eco.isSalticid ? 58 : 42, dt * 0.18), 0, 100);
      }

      // 6. socialDrive: modula reações ao avistar outra aranha
      if (env.nearbySpider) {
        d.socialDrive = clamp(d.socialDrive + dt * 5.5, 0, 100);
      } else {
        d.socialDrive = clamp(lerp(d.socialDrive, 42, dt * 0.12), 0, 100);
      }

      // Fisiologia 1 — silkReserve: recarrega em repouso; consome ao tecer
      if (isWeaving) {
        p.silkReserve = clamp(p.silkReserve - dt * 3.8, 0, 100);
      } else if (isResting) {
        p.silkReserve = clamp(p.silkReserve + dt * 2.1, 0, 100);
      } else {
        p.silkReserve = clamp(p.silkReserve + dt * 0.45, 0, 100);
      }

      // Fisiologia 2 — hydration: cai com esforço contínuo
      p.hydration = clamp(p.hydration - dt * (0.22 + effort * 0.36), 0, 100);

      // Fisiologia 3 — adrenaline: decai gradualmente; enquanto alta bloqueia cochilos
      p.adrenaline = clamp(p.adrenaline - dt * (d.safety > 65 ? 4.8 : 1.8), 0, 100);

      // Fisiologia 4 — groomingNeed: sobe após caminhadas e escaladas
      if (this.currentAction === "GROOM_SENSOR") {
        p.groomingNeed = clamp(p.groomingNeed - dt * 18, 0, 100);
      } else if (isMoving || isClimbing) {
        p.groomingNeed = clamp(p.groomingNeed + dt * (isClimbing ? 2.4 : 1.15), 0, 100);
      } else {
        p.groomingNeed = clamp(p.groomingNeed + dt * 0.25, 0, 100);
      }

      // Fisiologia 5 — lightComfort: afinidade entre luminância local e preferência da espécie
      const localLum = Number.isFinite(env.localLuminance) ? env.localLuminance : 0.2;
      const lumDiff = Math.abs(localLum - eco.luminancePref);
      const targetLightComfort = clamp((1 - lumDiff * 1.45) * 100, 5, 100);
      p.lightComfort = lerp(p.lightComfort, targetLightComfort, Math.min(1, dt * 3.0));

      // Atualiza estado emocional sintetizado (mood)
      if (d.safety < 38 || p.adrenaline > 62) {
        this.mood = "THREATENED";
      } else if (d.hunger > 64 && Number.isFinite(env.nearestPreyDist) && env.nearestPreyDist < 340) {
        this.mood = "HUNTING";
      } else if (d.stamina < 28) {
        this.mood = "FATIGUED";
      } else if (d.curiosity > 68 && d.safety > 62) {
        this.mood = "CURIOUS";
      } else if (this.sereneTime > 18 && d.safety > 78) {
        this.mood = "SERENE";
      } else {
        this.mood = "ALERT";
      }
    }

    /**
     * Passo 2: Calcula utilidade bruta (0.0..1.0) de uma ação com base na Homeostase e Ambiente
     */
    _scoreActionRaw(actionId, env) {
      const d = this.drives;
      const p = this.physiology;
      const meta = ACTION_META[actionId];
      if (!meta) return 0;

      // Bloqueio fisiológico estrito: abaixo de 20 de seda (ou silkMin), bloqueia novas teias/fios!
      if (meta.silkMin > 0 && (p.silkReserve < 20 || p.silkReserve < meta.silkMin)) {
        return 0;
      }

      // Cooldown de raridade (Rara 90–180s / Lendária 120–300s)
      if (this.isActionOnCooldown(actionId)) {
        return 0;
      }

      // Dentro de HotZone, proibido repousar, limpar-se, tecer ou dançar
      if (env.inHotZone) {
        if (
          actionId === "REST_NAP" ||
          actionId === "GROOM_SENSOR" ||
          actionId === "X_POSTURE_WAIT" ||
          actionId === "GOLDEN_WAIT" ||
          actionId === "PEACOCK_DANCE" ||
          actionId === "SILK_VEIL_DRAPE" ||
          actionId === "MOLT_EVENT" ||
          actionId === "EDGE_AMBUSH"
        ) {
          return 0;
        }
      }

      const h = d.hunger * 0.01;
      const s = d.safety * 0.01;
      const st = d.stamina * 0.01;
      const n = d.nestDrive * 0.01;
      const c = d.curiosity * 0.01;
      const soc = d.socialDrive * 0.01;
      const silk = p.silkReserve * 0.01;
      const hyd = p.hydration * 0.01;
      const adr = p.adrenaline * 0.01;
      const groom = p.groomingNeed * 0.01;
      const lightDiscomfort = (100 - p.lightComfort) * 0.01;

      const hasPrey = Number.isFinite(env.nearestPreyDist) && env.nearestPreyDist < 360;
      const hasWebGap = Boolean(env.hasAvailableWebGap);
      const hasAudience =
        Boolean(env.nearbySpider) ||
        (env.cursorActive && (env.cursorSpeed || 0) < 150 && (env.cursorDist || 9999) <= 320);

      let score = 0;

      switch (actionId) {
        // --- Ações Cotidianas (~70%) ---
        case "PATROL_EDGE":
          score = 0.54 + (1 - n * 0.2) * 0.14 + st * 0.14 + lightDiscomfort * 0.12;
          break;
        case "CORNER_PEEK":
          score = env.nearWallOrCorner ? 0.50 + c * 0.22 + (1 - s) * 0.12 : 0.24 + c * 0.15;
          break;
        case "STOP_AND_GO_EXPLORE":
        case "SALTICID_EXPLORE":
          score = 0.56 + c * 0.18 + st * 0.14 + lightDiscomfort * 0.10;
          break;
        case "STAGE_SEEK":
          score = hasAudience && st > 0.45 ? 0.48 + soc * 0.24 + c * 0.14 : 0.22;
          break;
        case "X_POSTURE_WAIT":
        case "GOLDEN_WAIT":
          score = env.inWeb ? 0.68 + (1 - st) * 0.16 + s * 0.10 : 0.12;
          break;
        case "TIMID_EXPLORE":
          score = 0.52 + s * 0.18 + c * 0.14 + lightDiscomfort * 0.10;
          break;
        case "ICON_PERCH":
          score = 0.46 + (1 - st) * 0.22 + s * 0.16;
          break;
        case "HEAVY_PROWL":
          score = 0.56 + h * 0.18 + st * 0.12 + lightDiscomfort * 0.12;
          break;
        case "EDGE_AMBUSH":
          score = env.nearWallOrCorner ? 0.58 + h * 0.24 + (1 - st) * 0.12 : 0.30 + h * 0.16;
          break;
        case "REST_NAP":
          // Adrenalina alta bloqueia cochilos até decair!
          if (p.adrenaline > 25 || d.safety < 62) return 0;
          score = st < 0.42 ? 0.66 + (1 - st) * 0.28 : 0.14 + (1 - st) * 0.18;
          break;

        // --- Ações Ocasionais (~20%) ---
        case "GROOM_SENSOR":
          if (p.groomingNeed < 60 || d.safety < 60) return 0;
          score = 0.46 + groom * 0.42;
          break;
        case "SEEK_DEW":
          if (p.hydration >= 35) return 0.08 * (1 - hyd);
          score = 0.62 + (0.35 - hyd) * 0.95;
          break;
        case "TRACK_CURSOR":
          if (!env.cursorActive || (env.cursorSpeed || 0) > 220 || (env.cursorDist || 9999) > 300 || (env.cursorDist || 9999) < 70) {
            return 0;
          }
          score = 0.44 + c * 0.38 * s;
          break;
        case "RAPPEL":
        case "RAPPEL_MINI":
          score = (d.curiosity > 60 || d.safety < 45) && st > 0.35 ? 0.42 + c * 0.28 + silk * 0.12 : 0.14;
          break;
        case "ANCHOR_WEB_LINE":
          score = n > 0.52 && silk > 0.3 ? 0.42 + n * 0.32 : 0.14;
          break;
        case "WEAVE_ORB_WEB":
        case "WEAVE_GOLDEN_WEB":
          if (env.inWeb) return 0.08;
          score = n > 0.5 ? 0.48 + n * 0.36 + silk * 0.10 : 0.18;
          break;
        case "MIGRATE_GAP":
          score = hasWebGap && (n > 0.52 || lightDiscomfort > 0.4) ? 0.48 + n * 0.28 + lightDiscomfort * 0.16 : 0.14;
          break;
        case "GRACEFUL_RELOCATE":
          score = 0.44 + lightDiscomfort * 0.30 + (1 - s) * 0.18;
          break;
        case "HIGH_VANTAGE_HOP":
          score = st > 0.45 ? 0.38 + c * 0.30 + st * 0.14 : 0.08;
          break;
        case "TIPTOE_LAUNCH":
          score = st > 0.45 && c > 0.55 ? 0.38 + c * 0.28 : 0.10;
          break;
        case "LASSO_HUNT":
        case "STALK_PREY":
        case "BALLISTIC_POUNCE":
        case "RADIAL_RUSH":
        case "SILK_WRAP_PREY":
        case "GOLDEN_CAPTURE":
        case "STALK_LEAP":
        case "SHORT_LUNGE_STRIKE":
          if (!hasPrey) return 0;
          score = 0.56 + h * 0.38 + st * 0.08;
          break;
        case "INTIMIDATE_PASS":
          if (!env.nearbySpider) return 0;
          score = 0.52 + soc * 0.34 + adr * 0.12;
          break;
        case "FOLD_AND_RETREAT":
          score = d.safety < 48 ? 0.66 + (1 - s) * 0.30 : 0;
          break;

        // --- Ações Raras (~8% — Cooldown 90..180s) ---
        case "PEACOCK_DANCE":
          if (!hasAudience || d.safety < 68 || d.stamina < 42) return 0;
          score = 0.46 + soc * 0.26 + c * 0.16;
          break;
        case "TENSION_BRIDGE":
          // Gatilho Seção 6.2: nestDrive > 65 e silkReserve > 35 em vão sólido calmo
          if (d.nestDrive <= 65 || p.silkReserve <= 35 || !hasWebGap || d.safety < 65) return 0;
          score = 0.52 + n * 0.26 + silk * 0.12;
          break;
        case "SILK_VEIL_DRAPE":
          // Gatilho Seção 6.2: silêncio prolongado (SERENE > 40s), safety > 80, nestDrive > 50
          if (this.sereneTime <= 40 || d.safety <= 80 || d.nestDrive <= 50 || p.silkReserve <= 30) return 0;
          score = 0.56 + n * 0.24;
          break;
        case "CHAIN_HOP_RECOIL":
          if (d.stamina < 38 || !(hasPrey || d.safety < 46 || d.curiosity > 72)) return 0;
          score = 0.48 + (hasPrey ? h * 0.25 : c * 0.24);
          break;
        case "SILK_GLIDE":
          if (p.silkReserve < 30 || d.stamina < 35) return 0;
          score = 0.42 + lightDiscomfort * 0.26 + n * 0.16;
          break;
        case "BALLOON_DRIFT":
          if (p.silkReserve < 30) return 0;
          score = 0.44 + c * 0.24 + lightDiscomfort * 0.18;
          break;

        // --- Ações Lendárias (~2% — Cooldown 120..300s) ---
        case "THREAT_POSE":
          // Exige provocação extrema do cursor (safety < 42, adrenaline > 60, provocations >= 2)
          if (d.safety >= 42 || p.adrenaline <= 60 || this.provocationCount < 1.6) return 0;
          score = 0.72 + adr * 0.24;
          break;
        case "THREAT_SHOCKWAVE":
          // Gatilho Seção 6.2: safety < 40 e adrenaline > 65 sob provocação repetida
          if (d.safety >= 40 || p.adrenaline <= 65 || this.provocationCount < 2.2) return 0;
          score = 0.78 + adr * 0.20;
          break;
        case "MOLT_EVENT":
          if (this.sereneTime < 28 || d.safety < 82 || d.stamina < 60 || env.inHotZone) return 0;
          score = 0.36 + s * 0.18;
          break;
        default:
          score = 0.2;
      }

      const tier = FREQUENCY_TIERS[meta.tier] || FREQUENCY_TIERS.DAILY;
      return clamp(score, 0, tier.weightCap);
    }

    /**
     * Passo 3: Ciclo de Avaliação Utility AI com Histerese (+0.20), Penalidade Anti-Repetição
     * e Amostragem Ponderada Softmax Top-K (K = 3).
     */
    evaluate(env = {}, forceImmediate = false) {
      // Prioridade 1 absoluta: Regra HotZone Dwell Limit (2.2s normal / 3.0s Golias)
      if (env.hotZoneDwellTime >= this.ecology.hotZoneLimit) {
        if (this.currentAction !== "LEAVE_HOTZONE") {
          this._commitAction("LEAVE_HOTZONE", 1.0, env, false);
        }
        return this.currentAction;
      }

      // Prioridade 2: Emergência de segurança (safety < 20) -> reação imediata exclusiva da espécie!
      if (this.drives.safety < 20) {
        let reaction = this.ecology.threatReaction;
        if (this.speciesId === "tarantula_golias" && this.physiology.adrenaline > 65 && !this.isActionOnCooldown("THREAT_SHOCKWAVE")) {
          reaction = "THREAT_SHOCKWAVE";
        } else if (reaction === "FREEZE_SHY" && this.isActionOnCooldown("FREEZE_SHY")) {
          reaction = "GRACEFUL_RELOCATE";
        } else if (reaction === "THREAT_POSE" && this.isActionOnCooldown("THREAT_POSE")) {
          reaction = "HEAVY_PROWL";
        }
        if (this.currentAction !== reaction) {
          this._commitAction(reaction, 0.98, env, false);
        }
        return this.currentAction;
      }

      // Respeita tempo mínimo de compromisso (minCommitTime) para erradicar indecisão
      if (!forceImmediate && this.commitRemaining > 0 && this.currentAction !== "LEAVE_HOTZONE") {
        return this.currentAction;
      }

      const actions = this.ecology.macroActions;
      const scored = this._scoredPool;
      scored.length = 0;

      for (let i = 0; i < actions.length; i++) {
        const act = actions[i];
        let u = this._scoreActionRaw(act, env);
        if (u <= 0.01) continue;

        if (act === this.currentAction) {
          // Bônus de Compromisso (Histerese +0.20) apenas enquanto não saturou seu ciclo natural
          if (this.actionElapsed < 7.5) {
            u = clamp(u + 0.20, 0, 1.0);
          } else {
            // Saturação biológica pós-ciclo: incentiva transição fluida sem repetição
            u = Math.max(0.02, u - 0.38);
          }
        } else if (this.microController) {
          // Penalidade de histórico recente (-0.55 / -0.30 / -0.15 decaindo em 30-90s)
          if (this.microController.wasJustExecuted(act)) {
            continue; // Proibido repetir a mesma ação em sequência!
          }
          const pen = this.microController.getActionPenalty(act);
          u = clamp(u - pen, 0, 1.0);
        }

        if (u > 0.04) {
          scored.push({ action: act, score: u });
        }
      }

      if (scored.length === 0) {
        const fallback = this._defaultActionForSpecies();
        this._commitAction(fallback, 0.4, env, false);
        return this.currentAction;
      }

      scored.sort((a, b) => b.score - a.score);
      const kCount = Math.min(3, scored.length);
      this.lastTopCandidates = scored.slice(0, kCount);

      // Seleção Ponderada Softmax Top-K (fora de perigo iminente)
      let chosen = scored[0];
      if (this.drives.safety >= 28 && kCount >= 2) {
        const temp = 0.14; // Temperatura calibrada: respeita prioridades mas mantém imprevisibilidade orgânica
        const maxS = scored[0].score;
        let sumExp = 0;
        const weights = [];
        for (let i = 0; i < kCount; i++) {
          // Ignora candidatos muito fracos em relação ao líder
          if (maxS - scored[i].score > 0.36) {
            weights.push(0);
            continue;
          }
          const w = Math.exp((scored[i].score - maxS) / temp);
          weights.push(w);
          sumExp += w;
        }
        if (sumExp > 0) {
          let r = Math.random() * sumExp;
          for (let i = 0; i < kCount; i++) {
            r -= weights[i];
            if (r <= 0) {
              chosen = scored[i];
              break;
            }
          }
        }
      }

      if (chosen.action !== this.currentAction) {
        const meta = ACTION_META[chosen.action];
        const useAnticipation =
          Boolean(meta && meta.needsDecidePause) &&
          this.drives.safety >= 35 &&
          !env.inHotZone;
        this._commitAction(chosen.action, chosen.score, env, useAnticipation);
      } else {
        this.currentUtility = chosen.score;
        this.commitRemaining = randRange(0.8, 1.6);
      }

      return this.currentAction;
    }

    _commitAction(nextAction, utilityScore, env, withDecidePause) {
      if (this.currentAction && this.currentAction !== nextAction && this.microController) {
        this.microController.recordAction(this.currentAction);
      }
      this.previousAction = this.currentAction;
      this.currentAction = nextAction;
      this.currentUtility = utilityScore;
      this.actionElapsed = 0;

      const meta = ACTION_META[nextAction] || { minCommit: 1.5 };
      this.commitRemaining = meta.minCommit * randRange(0.88, 1.18);
      this.triggerActionCooldown(nextAction);

      if (meta.silkMin >= 15) {
        this.onSilkSpent(meta.silkMin * 0.45);
      }

      if (withDecidePause) {
        const dur = randRange(0.25, 0.65);
        this.decidePause.active = true;
        this.decidePause.duration = dur;
        this.decidePause.remaining = dur;
        this.decidePause.targetAngleDeg = Number.isFinite(env.suggestedHeadingDeg) ? env.suggestedHeadingDeg : null;
        this.decidePause.probeSide = Math.random() < 0.5 ? -1 : 1;
        this.decidePause.pendingAction = nextAction;
      } else {
        this.decidePause.active = false;
        this.decidePause.remaining = 0;
      }
    }

    /**
     * Atualização principal por frame (chamada em Spider.js e aranhas-atelie.js)
     */
    update(dtRaw, env = {}) {
      const dt = clamp(dtRaw, 0.001, 0.05);
      this.ageSec += dt;
      this.actionElapsed += dt;
      if (this.commitRemaining > 0) {
        this.commitRemaining = Math.max(0, this.commitRemaining - dt);
      }

      this._updateHomeostasis(dt, env);

      // Avança DECIDE_PAUSE (pausa cognitiva de 0.25s–0.65s encarando o novo alvo + tateio prévio)
      if (this.decidePause.active) {
        if (this.drives.safety < 22 || (env.hotZoneDwellTime || 0) >= this.ecology.hotZoneLimit) {
          this.decidePause.active = false;
          this.decidePause.remaining = 0;
        } else {
          this.decidePause.remaining -= dt;
          if (this.decidePause.remaining <= 0) {
            this.decidePause.active = false;
            this.decidePause.remaining = 0;
          }
        }
      }

      // Ciclo de avaliação a cada 0.25s–0.45s (ou imediato em emergência / HotZone vencida)
      this.evalTimer -= dt;
      const emergency =
        this.drives.safety < 20 ||
        (env.hotZoneDwellTime || 0) >= this.ecology.hotZoneLimit ||
        (this.currentAction === "LEAVE_HOTZONE" && !env.inHotZone);

      if (emergency || this.evalTimer <= 0) {
        this.evalTimer = randRange(0.25, 0.45);
        if (this.currentAction === "LEAVE_HOTZONE" && !env.inHotZone) {
          this.commitRemaining = 0;
        }
        this.evaluate(env, emergency);
      }

      return {
        action: this.currentAction,
        utility: this.currentUtility,
        mood: this.mood,
        inDecidePause: this.decidePause.active,
        decidePauseProgress: this.decidePause.active
          ? 1 - this.decidePause.remaining / Math.max(0.1, this.decidePause.duration)
          : 1,
        probeSide: this.decidePause.probeSide,
        adrenalineSpeedMul: 1 + (this.physiology.adrenaline / 100) * 0.28,
        staminaSpeedMul: this.drives.stamina < 25 ? 0.80 : 1.0
      };
    }

    getTelemetrySnapshot() {
      return {
        speciesId: this.speciesId,
        action: this.currentAction,
        utility: Number(this.currentUtility.toFixed(2)),
        mood: this.mood,
        inDecidePause: this.decidePause.active,
        drives: {
          hunger: Math.round(this.drives.hunger),
          safety: Math.round(this.drives.safety),
          stamina: Math.round(this.drives.stamina),
          nestDrive: Math.round(this.drives.nestDrive),
          curiosity: Math.round(this.drives.curiosity),
          socialDrive: Math.round(this.drives.socialDrive)
        },
        physiology: {
          silkReserve: Math.round(this.physiology.silkReserve),
          hydration: Math.round(this.physiology.hydration),
          adrenaline: Math.round(this.physiology.adrenaline),
          groomingNeed: Math.round(this.physiology.groomingNeed),
          lightComfort: Math.round(this.physiology.lightComfort)
        }
      };
    }
  }

  SpiderBrain.SPECIES_ECOLOGY = SPECIES_ECOLOGY;
  SpiderBrain.ACTION_META = ACTION_META;
  SpiderBrain.FREQUENCY_TIERS = FREQUENCY_TIERS;

  root.SpiderBrain = SpiderBrain;
})(typeof globalThis !== "undefined" ? globalThis : window);
