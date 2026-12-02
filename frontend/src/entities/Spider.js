// ==========================================================================
// PONTO & TRAMA — ENTIDADE ARANHA (FÍSICA, TERRENO SÓLIDO 3D & CÉREBRO IA)
// Integra SpiderBrain (Utility AI), MicroActionController (anti-repetição e
// variação paramétrica), UIScanner (obstáculos sólidos Nível 1, HotZones Nível 2
// com LEAVE_HOTZONE após 2.2s / 3.0s Golias e webGaps) e GaitController (IK).
// ==========================================================================

import {
  angleDiff,
  clamp,
  easeOutCubic,
  lerp,
  noise1D,
  normalizeAngle,
  randRange
} from "../core/math.js";
import { GaitController } from "./GaitController.js";

const SPECIES_PROFILES = {
  nandu: {
    nome: "Ñanduobyeté",
    size: 46,
    baseSpeed: 82,
    sprintSpeed: 140,
    turnSpeed: 4.2,
    hotZoneLimit: 2.2,
    corBody: "#162A60",
    corLine: "#FCF1D0",
    corAccent: "#7CA7FF",
    luminancePref: 0.48
  },
  papa_moscas: {
    nome: "Papa-Moscas",
    size: 38,
    baseSpeed: 126,
    sprintSpeed: 210,
    turnSpeed: 5.2,
    hotZoneLimit: 2.2,
    corBody: "#27334F",
    corLine: "#FCF1D0",
    corAccent: "#38BDF8",
    luminancePref: 0.74
  },
  tecela_canto: {
    nome: "Argiope",
    size: 54,
    baseSpeed: 54,
    sprintSpeed: 160,
    turnSpeed: 3.8,
    hotZoneLimit: 2.2,
    corBody: "#E6DFB5",
    corLine: "#18233C",
    corAccent: "#7CA7FF",
    luminancePref: 0.38
  },
  aranha_joro: {
    nome: "Aranha-Joro",
    size: 64,
    baseSpeed: 45,
    sprintSpeed: 165,
    turnSpeed: 3.6,
    hotZoneLimit: 2.2,
    corBody: "#E5BC3C",
    corLine: "#162038",
    corAccent: "#C82333",
    luminancePref: 0.30
  },
  aranha_pavao: {
    nome: "Aranha-Pavão",
    size: 34,
    baseSpeed: 116,
    sprintSpeed: 240,
    turnSpeed: 5.0,
    hotZoneLimit: 2.2,
    corBody: "#1E293B",
    corLine: "#FCF1D0",
    corAccent: "#00E5FF",
    luminancePref: 0.70
  },
  filhote: {
    nome: "Filhote Tecelão",
    size: 30,
    baseSpeed: 68,
    sprintSpeed: 120,
    turnSpeed: 4.8,
    hotZoneLimit: 2.2,
    corBody: "#3C5EA8",
    corLine: "#FCF1D0",
    corAccent: "#93C5FD",
    luminancePref: 0.56
  },
  tarantula_golias: {
    nome: "Tarântula Golias",
    size: 112,
    baseSpeed: 27,
    sprintSpeed: 95,
    turnSpeed: 2.4,
    hotZoneLimit: 3.0,
    corBody: "#5A3825",
    corLine: "#C8A47E",
    corAccent: "#8B5E3C",
    luminancePref: 0.18
  }
};

let nextSpiderId = 1;

export class Spider {
  constructor(speciesId = "nandu", options = {}) {
    const spec = SPECIES_PROFILES[speciesId] || SPECIES_PROFILES.nandu;
    this.id = `sp-${nextSpiderId++}`;
    this.speciesId = speciesId;
    this.spec = options.speciesConfig || spec;

    this.x = Number.isFinite(options.x) ? options.x : 180;
    this.y = Number.isFinite(options.y) ? options.y : 180;
    this.z = 0;
    this.vx = 0;
    this.vy = 0;
    this.speed = 0;
    this.heading = Number.isFinite(options.heading) ? options.heading : randRange(-Math.PI, Math.PI);
    this.angularVel = 0;

    // Atraso elástico do abdômen e oscilação lateral (sway)
    this.abdomenAngle = this.heading;
    this.abdomenLag = 0;
    this.swayOffset = 0;

    // Relevo sólido 3D e elevação individual por pata (sem travessia por baixo de cards!)
    this.currentElevation = 0;
    this.elevationSmooth = 0;
    this.scale = 1.0;
    this.climbSlowTimer = 0;
    this.legElevation = new Float32Array(8);
    this.legElevationSmooth = new Float32Array(8);

    // Locomoção orgânica: Wander Steering, limite estrito 90–140 px, desvios 25°–75°
    this.seed = randRange(0, 1000);
    this.age = 0;
    this.wanderPhase = randRange(0, 100);
    this.straightDist = 0;
    this.straightLimit = randRange(90, 140);
    this.maxObservedStraight = 0;
    this.lastTurnHeading = this.heading;

    this.locoPhase = "burst"; // "burst" | "hesitate" | "turn_pause" | "decide_pause"
    this.phaseElapsed = 0;
    this.phaseDuration = randRange(0.45, 1.15);
    this.hesitateTurnTarget = this.heading;
    this.microBackupVel = 0;

    // Destino autônomo no habitat + Saturação espacial + Limite em HotZone
    this.waypoint = null;
    this.visitedBlocks = [];
    this.hotZoneDwellTime = 0;
    this.hotZoneLimit = spec.hotZoneLimit || 2.2;

    // Cérebro Utility AI + Controlador Anti-Repetição Paramétrico
    const gRoot = typeof globalThis !== "undefined" ? globalThis : {};
    this.microController =
      options.microController ||
      (gRoot.MicroActionController ? new gRoot.MicroActionController(speciesId) : null);
    this.brain =
      options.brain ||
      (gRoot.SpiderBrain ? new gRoot.SpiderBrain(speciesId, { microController: this.microController }) : null);

    // Espelha drives/fisiologia da Utility AI
    this.needs = this.brain
      ? this.brain.drives
      : {
          hunger: randRange(20, 45),
          safety: randRange(75, 92),
          stamina: randRange(78, 96),
          nestDrive: randRange(25, 65),
          curiosity: randRange(45, 85),
          socialDrive: randRange(30, 70)
        };
    this.physiology = this.brain
      ? this.brain.physiology
      : {
          silkReserve: randRange(70, 95),
          hydration: randRange(70, 95),
          adrenaline: 8,
          groomingNeed: 15,
          lightComfort: 80
        };

    this.mood = "SERENE";
    this.abdomenScale = 1.0;
    this.currentAction = this.brain ? this.brain.currentAction : "PATROL_EDGE";
    this.currentMicroAction = null;
    this.postMeal = null;
    this.moltState = null;

    // GaitController congelado (Cinemática Inversa e marcha tetrapode aprovadas)
    this.gait = new GaitController(this, {
      size: this.spec.size || 46,
      legReachMul: options.legReachMul || 1.0,
      stepDuration:
        speciesId === "tarantula_golias" ? 0.21 : speciesId === "papa_moscas" || speciesId === "aranha_pavao" ? 0.115 : 0.145
    });
  }

  _pickNewWaypoint(uiScanner, forceEscape = false) {
    if (!uiScanner) {
      const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
      const vh = typeof window !== "undefined" ? window.innerHeight : 720;
      this.waypoint = { x: randRange(60, vw - 60), y: randRange(60, vh - 60), blockId: null, kind: "open_ground" };
      return;
    }
    if (forceEscape) {
      this.waypoint = uiScanner.getEscapePointFromHotZone(this.x, this.y);
      return;
    }
    const excluded = this.microController ? this.microController.getExcludedZoneIds() : this.visitedBlocks;
    const preferGap = this.currentAction === "MIGRATE_GAP" || this.currentAction === "TENSION_BRIDGE";
    const preferHigh = this.currentAction === "HIGH_VANTAGE_HOP" || this.currentAction === "STAGE_SEEK";
    const preferDark = this.spec.luminancePref < 0.35;
    this.waypoint = uiScanner.getRandomHabitatWaypoint(excluded, { preferGap, preferHigh, preferDark });
  }

  _recordVisitedBlock(blockId) {
    if (!blockId) return;
    if (this.microController) {
      this.microController.markZoneVisited(blockId);
    }
    if (this.visitedBlocks[this.visitedBlocks.length - 1] === blockId) return;
    this.visitedBlocks.push(blockId);
    if (this.visitedBlocks.length > 3) this.visitedBlocks.shift();
  }

  update(dtRaw, uiScanner = null, context = {}) {
    const dt = clamp(dtRaw, 0.001, 0.05);
    this.age += dt;
    this.wanderPhase += dt * 1.35;

    if (!this.waypoint) {
      this._pickNewWaypoint(uiScanner, false);
    }

    // 1. Leitura do habitat sólido 3D e HotZones (sem efeito folha de papel!)
    const inHotZone = uiScanner ? uiScanner.isInsideHotZone(this.x, this.y) : false;
    const newElev = uiScanner ? uiScanner.getElevationAt(this.x, this.y) : 0;
    const zoneId = uiScanner && uiScanner.getZoneIdAt ? uiScanner.getZoneIdAt(this.x, this.y) : null;

    if (this.microController) {
      this.microController.updateSpatialMemory(dt, zoneId);
    }

    if (newElev !== this.currentElevation) {
      this.climbSlowTimer = randRange(0.15, 0.25);
      this.currentElevation = newElev;
    }
    if (this.climbSlowTimer > 0) {
      this.climbSlowTimer = Math.max(0, this.climbSlowTimer - dt);
    }

    this.elevationSmooth += (this.currentElevation - this.elevationSmooth) * Math.min(1, dt * 10);
    this.z = this.elevationSmooth * 4;
    const targetScale = this.currentElevation === 2 ? 1.06 : this.currentElevation === 1 ? 1.035 : 1.0;
    this.scale = lerp(this.scale, targetScale, Math.min(1, dt * 10));

    // Regra de Passagem Livre sem Acampar (LEAVE_HOTZONE após 2.2s / 3.0s Golias)
    let leaveHotZoneActive = false;
    if (inHotZone) {
      this.hotZoneDwellTime += dt;
      if (this.hotZoneDwellTime >= this.hotZoneLimit) {
        leaveHotZoneActive = true;
        if (!this.waypoint || this.waypoint.kind !== "escape_hotzone") {
          this._pickNewWaypoint(uiScanner, true);
        }
        if (this.locoPhase !== "burst") {
          this.locoPhase = "burst";
          this.phaseElapsed = 0;
          this.phaseDuration = randRange(0.6, 1.1);
        }
      }
    } else {
      this.hotZoneDwellTime = Math.max(0, this.hotZoneDwellTime - dt * 2.5);
    }

    // 2. Atualização Cognitiva (SpiderBrain — Utility AI)
    let inDecidePause = false;
    let adrenalineMul = 1.0;
    if (this.brain) {
      const nearWall = uiScanner ? Boolean(uiScanner.getNearestSolidWall(this.x, this.y, 38)) : false;
      const localLum = uiScanner ? uiScanner.getLuminanceAt(this.x, this.y) : 0.2;
      const hasGap = uiScanner ? uiScanner.getWebGaps().length > 0 : false;
      const suggestedAngDeg = this.waypoint
        ? (Math.atan2(this.waypoint.y - this.y, this.waypoint.x - this.x) * 180) / Math.PI
        : 0;

      const decision = this.brain.update(dt, {
        isMoving: Math.abs(this.speed) > 4,
        isSprinting: Math.abs(this.speed) > (this.spec.baseSpeed || 70) * 1.25,
        isClimbing: this.climbSlowTimer > 0,
        isWeaving: this.currentAction === "WEAVE_ORB_WEB" || this.currentAction === "WEAVE_GOLDEN_WEB",
        inHotZone,
        hotZoneDwellTime: this.hotZoneDwellTime,
        nearWallOrCorner: nearWall,
        localLuminance: localLum,
        hasAvailableWebGap: hasGap,
        cursorActive: Boolean(context.cursorActive),
        cursorSpeed: context.cursorSpeed || 0,
        cursorDist: context.cursorDist,
        recentClickDist: context.recentClickDist,
        nearestPreyDist: context.nearestPreyDist,
        nearbySpider: context.nearbySpider,
        predatorDist: context.predatorDist,
        suggestedHeadingDeg: suggestedAngDeg
      });

      const prevAct = this.currentAction;
      this.currentAction = decision.action;
      this.mood = decision.mood;
      inDecidePause = decision.inDecidePause;
      adrenalineMul = decision.adrenalineSpeedMul || 1.0;

      if (prevAct !== this.currentAction && this.currentAction !== "LEAVE_HOTZONE") {
        this._pickNewWaypoint(uiScanner, false);
        if (this.microController) {
          const gesture = this.microController.nextParametricGesture(
            this.currentAction === "GROOM_SENSOR" ? "groom" : null
          );
          this.currentMicroAction = gesture.id;
        }
      }
    }

    // 3. Verifica chegada ao waypoint
    const vw = uiScanner ? uiScanner.vw : typeof window !== "undefined" ? window.innerWidth : 1200;
    const vh = uiScanner ? uiScanner.vh : typeof window !== "undefined" ? window.innerHeight : 720;
    const pad = 26;
    const distToWp = Math.hypot(this.waypoint.x - this.x, this.waypoint.y - this.y);
    if (distToWp < 26) {
      if (this.waypoint.blockId) this._recordVisitedBlock(this.waypoint.blockId);
      this._pickNewWaypoint(uiScanner, false);
    }

    // 4. Direção Orgânica (Wander Steering com ruído 1D + limite reto 90–140 px e desvios 25°–75°)
    let desiredAngle = Math.atan2(this.waypoint.y - this.y, this.waypoint.x - this.x);
    const wanderJitter = this.microController
      ? this.microController.sampleWanderNoise(this.age) * 0.58
      : noise1D(this.wanderPhase, this.seed) * 0.58;
    if (!leaveHotZoneActive) {
      desiredAngle = normalizeAngle(desiredAngle + wanderJitter);
    }

    if (this.x < pad + 18 || this.x > vw - pad - 18 || this.y < pad + 18 || this.y > vh - pad - 18) {
      desiredAngle = Math.atan2(vh * 0.5 - this.y, vw * 0.5 - this.x);
    }

    this.phaseElapsed += dt;

    if (inDecidePause && !leaveHotZoneActive) {
      // Pausa de Antecipação Cognitiva (0.25s–0.65s): encara o novo destino antes de partir
      this.locoPhase = "decide_pause";
    } else if (this.locoPhase === "decide_pause") {
      this.locoPhase = "burst";
      this.phaseElapsed = 0;
      this.phaseDuration = randRange(0.45, 1.15);
    }

    if (this.locoPhase === "burst") {
      if (this.straightDist >= this.straightLimit) {
        if (this.straightDist > this.maxObservedStraight) {
          this.maxObservedStraight = this.straightDist;
        }
        this.straightDist = 0;
        const seg = this.microController
          ? this.microController.nextWanderSegment(this.heading, this.x, this.y, vw, vh)
          : {
              straightLimitPx: randRange(90, 140),
              deviationRad: (Math.random() < 0.5 ? -1 : 1) * randRange((25 * Math.PI) / 180, (75 * Math.PI) / 180),
              pauseSec: randRange(0.32, 0.95)
            };
        this.straightLimit = seg.straightLimitPx;
        this.hesitateTurnTarget = normalizeAngle(this.heading + seg.deviationRad);
        this.locoPhase = inHotZone ? "turn_pause" : "hesitate";
        this.phaseElapsed = 0;
        this.phaseDuration = inHotZone ? randRange(0.16, 0.30) : seg.pauseSec;
        this.microBackupVel = !inHotZone && Math.random() < 0.3 ? -randRange(10, 20) : 0;

        if (!leaveHotZoneActive) {
          const legProbeDist = randRange(90, 140);
          this.waypoint = {
            x: clamp(this.x + Math.cos(this.hesitateTurnTarget) * legProbeDist, pad, Math.max(pad, vw - pad)),
            y: clamp(this.y + Math.sin(this.hesitateTurnTarget) * legProbeDist, pad, Math.max(pad, vh - pad)),
            blockId: null,
            kind: "wander_turn"
          };
        }
      } else if (this.phaseElapsed >= this.phaseDuration && !inHotZone && !leaveHotZoneActive) {
        this.locoPhase = "hesitate";
        this.phaseElapsed = 0;
        const gesture = this.microController ? this.microController.nextParametricGesture() : null;
        this.currentMicroAction = gesture ? gesture.id : "FRONT_LEG_PROBE";
        this.phaseDuration = gesture ? gesture.duration : randRange(0.45, 1.45);
        const turnSign = Math.random() < 0.5 ? -1 : 1;
        this.hesitateTurnTarget = normalizeAngle(
          this.heading + turnSign * randRange((25 * Math.PI) / 180, (75 * Math.PI) / 180)
        );
        this.microBackupVel = Math.random() < 0.26 ? -randRange(10, 18) : 0;
      }
    } else if (this.locoPhase === "hesitate" || this.locoPhase === "turn_pause") {
      desiredAngle = leaveHotZoneActive ? desiredAngle : this.hesitateTurnTarget;
      if (leaveHotZoneActive || this.phaseElapsed >= this.phaseDuration || (inHotZone && this.phaseElapsed >= 0.3)) {
        this.locoPhase = "burst";
        this.phaseElapsed = 0;
        this.phaseDuration = randRange(0.38, 1.15);
        this.straightDist = 0;
        this.straightLimit = randRange(90, 140);
        this.lastTurnHeading = this.heading;
      }
    }

    // 5. Regra Turn-Before-Move (|angleDiff| > 25° => zera velocidade linear e gira no eixo)
    const diff = angleDiff(this.heading, desiredAngle);
    const absDiff = Math.abs(diff);
    const corridorBrake = this.gait.hasCorridorPressure() ? 0.25 : 1.0;
    const turnRate = (this.spec.turnSpeed || 4.0) * (this.climbSlowTimer > 0 ? 0.65 : 1.0) * corridorBrake * adrenalineMul;
    const maxStep = turnRate * dt;
    const prevHeading = this.heading;
    if (absDiff <= maxStep) {
      this.heading = desiredAngle;
    } else {
      this.heading = normalizeAngle(this.heading + Math.sign(diff) * maxStep);
    }
    this.angularVel = angleDiff(prevHeading, this.heading) / dt;

    let targetSpeed = 0;
    const isSteepTurn = absDiff > (25 * Math.PI) / 180;
    const isStaticAction =
      !leaveHotZoneActive &&
      (this.currentAction === "REST_NAP" ||
        this.currentAction === "GROOM_SENSOR" ||
        this.currentAction === "FREEZE_SHY" ||
        this.currentAction === "THREAT_POSE" ||
        this.currentAction === "THREAT_SHOCKWAVE" ||
        this.currentAction === "X_POSTURE_WAIT" ||
        this.currentAction === "GOLDEN_WAIT");

    if (isStaticAction || this.locoPhase === "decide_pause") {
      targetSpeed = 0;
    } else if (this.locoPhase === "burst") {
      if (isSteepTurn) {
        targetSpeed = 0;
      } else {
        const tBurst = clamp(this.phaseElapsed / Math.max(0.2, this.phaseDuration), 0, 1);
        const burstEnv = tBurst < 0.3 ? easeOutCubic(tBurst / 0.3) : 1 - Math.max(0, tBurst - 0.72) * 1.4;
        const base =
          (this.spec.baseSpeed || 70) *
          (this.needs.stamina < 25 ? 0.80 : 1.0) *
          (leaveHotZoneActive ? 1.35 : 1.0) *
          adrenalineMul;
        const climbMul = this.climbSlowTimer > 0 ? 0.45 : 1.0;
        targetSpeed = base * clamp(burstEnv, 0.28, 1.1) * climbMul;
      }
    } else if (this.locoPhase === "hesitate" && this.phaseElapsed < 0.26 && this.microBackupVel < 0) {
      targetSpeed = this.microBackupVel;
    }

    this.speed = lerp(this.speed, targetSpeed, Math.min(1, dt * 14));
    this.vx = Math.cos(this.heading) * this.speed;
    this.vy = Math.sin(this.heading) * this.speed;

    const prevX = this.x;
    const prevY = this.y;
    let candX = clamp(this.x + this.vx * dt, pad, Math.max(pad, vw - pad));
    let candY = clamp(this.y + this.vy * dt, pad, Math.max(pad, vh - pad));

    // 6. Resolução de colisão/escalada contra paredes sólidas de Nível 1 (nunca papel!)
    if (uiScanner && typeof uiScanner.resolveSolidObstacleStep === "function") {
      const canClimb =
        leaveHotZoneActive ||
        (this.needs.stamina >= 24 &&
          this.currentAction !== "PATROL_EDGE" &&
          this.currentAction !== "EDGE_AMBUSH");
      const stepRes = uiScanner.resolveSolidObstacleStep(prevX, prevY, candX, candY, canClimb);
      candX = clamp(stepRes.x, pad, Math.max(pad, vw - pad));
      candY = clamp(stepRes.y, pad, Math.max(pad, vh - pad));
      if (stepRes.climbedStep) {
        this.climbSlowTimer = randRange(0.16, 0.25);
      } else if (stepRes.deflected) {
        // Desliza organicamente ao longo da parede sólida do card
        const tangAng = Math.atan2(stepRes.wallNormalX || 0, -(stepRes.wallNormalY || 1));
        this.hesitateTurnTarget = tangAng;
      }
    }

    this.x = candX;
    this.y = candY;

    const movedDist = Math.hypot(this.x - prevX, this.y - prevY);
    if (Math.abs(angleDiff(this.lastTurnHeading, this.heading)) > (22 * Math.PI) / 180) {
      if (this.straightDist > this.maxObservedStraight) {
        this.maxObservedStraight = this.straightDist;
      }
      this.straightDist = 0;
      this.lastTurnHeading = this.heading;
    } else {
      this.straightDist += movedDist;
      if (this.straightDist > this.maxObservedStraight) {
        this.maxObservedStraight = this.straightDist;
      }
    }

    // 7. Atualiza GaitController (Zero Foot Sliding + IK + legElevation[0..7])
    this.gait.update(dt, uiScanner);

    // 8. Peso secundário (sway + atraso elástico do abdômen)
    this.swayOffset = this.gait.getSwayOffset();
    const abdDiff = angleDiff(this.abdomenAngle, this.heading);
    this.abdomenAngle = normalizeAngle(this.abdomenAngle + abdDiff * Math.min(1, dt * 9.5));
    this.abdomenLag = angleDiff(this.heading, this.abdomenAngle);
  }
}
