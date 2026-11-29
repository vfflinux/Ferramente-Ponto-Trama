// ==========================================================================
// PONTO & TRAMA — ENTIDADE ARANHA (ETAPA 1: FÍSICA, TERRENO E LOCOMOÇÃO)
// Locomoção selvagem orgânica (Wander Steering 1D, Turn-Before-Move > 25°,
// Burst & Hesitate, limite de segmento reto 90–140 px, passagem livre com
// limite em hotZone, desaceleração de escalada 0.15–0.25s e elevação por pata).
// Campos biológicos prontos para SpiderBrain (Etapa 2) e Renderer (Etapa 4).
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

const BASIC_PROFILE = {
  nandu: {
    nome: "Ñanduobyeté",
    size: 46,
    baseSpeed: 82,
    sprintSpeed: 140,
    turnSpeed: 4.0,
    hotZoneLimit: 2.2,
    corBody: "#162A60",
    corLine: "#FCF1D0",
    corAccent: "#7CA7FF",
    luminancePref: 0.5
  },
  papa_moscas: {
    nome: "Papa-Moscas",
    size: 38,
    baseSpeed: 126,
    sprintSpeed: 210,
    turnSpeed: 4.8,
    hotZoneLimit: 2.2,
    corBody: "#27334F",
    corLine: "#FCF1D0",
    corAccent: "#38BDF8",
    luminancePref: 0.72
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
    luminancePref: 0.2
  }
};

let nextSpiderId = 1;

export class Spider {
  constructor(speciesId = "nandu", options = {}) {
    const spec = BASIC_PROFILE[speciesId] || BASIC_PROFILE.nandu;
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

    // Relevo 3D e elevação individual por pata
    this.currentElevation = 0;
    this.elevationSmooth = 0;
    this.scale = 1.0;
    this.climbSlowTimer = 0;
    this.legElevation = new Float32Array(8);
    this.legElevationSmooth = new Float32Array(8);

    // Locomoção selvagem: Wander Steering, limite reto 90-140 px, Burst & Hesitate
    this.seed = randRange(0, 1000);
    this.age = 0;
    this.wanderPhase = randRange(0, 100);
    this.straightDist = 0;
    this.straightLimit = randRange(90, 140);
    this.maxObservedStraight = 0;
    this.lastTurnHeading = this.heading;

    this.locoPhase = "burst"; // "burst" | "hesitate" | "turn_pause"
    this.phaseElapsed = 0;
    this.phaseDuration = randRange(0.45, 1.15);
    this.hesitateTurnTarget = 0;
    this.microBackupVel = 0;

    // Destino autônomo no habitat
    this.waypoint = null;
    this.visitedBlocks = [];
    this.hotZoneDwellTime = 0;
    this.hotZoneLimit = spec.hotZoneLimit || 2.2;

    // Estrutura fisiológica / cognitiva preparada para Etapas 2–4
    this.needs = {
      hunger: randRange(20, 45),
      safety: randRange(75, 92),
      stamina: randRange(78, 96),
      nestDrive: randRange(25, 65),
      curiosity: randRange(45, 85),
      socialDrive: randRange(30, 70)
    };
    this.physiology = {
      silkReserve: randRange(70, 95),
      hydration: randRange(70, 95),
      adrenaline: 8,
      groomingNeed: 15,
      lightComfort: 80
    };
    this.mood = "ALERT";
    this.abdomenScale = 1.0;
    this.currentAction = "EXPLORE_HABITAT";
    this.currentMicroAction = null;
    this.postMeal = null;
    this.moltState = null;

    this.gait = new GaitController(this, {
      size: this.spec.size || 46,
      legReachMul: options.legReachMul || 1.0,
      stepDuration: speciesId === "tarantula_golias" ? 0.21 : speciesId === "papa_moscas" ? 0.115 : 0.145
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
    this.waypoint = uiScanner.getRandomHabitatWaypoint(this.visitedBlocks);
  }

  _recordVisitedBlock(blockId) {
    if (!blockId) return;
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

    // 1. Leitura do terreno sólido 3D sob a aranha (NUNCA desaparece sob cards)
    const inHotZone = uiScanner ? uiScanner.isInsideHotZone(this.x, this.y) : false;
    const newElev = uiScanner ? uiScanner.getElevationAt(this.x, this.y) : 0;
    if (newElev !== this.currentElevation) {
      this.climbSlowTimer = randRange(0.15, 0.25);
      this.currentElevation = newElev;
    }
    if (this.climbSlowTimer > 0) {
      this.climbSlowTimer = Math.max(0, this.climbSlowTimer - dt);
    }

    this.elevationSmooth += (this.currentElevation - this.elevationSmooth) * Math.min(1, dt * 10);
    const targetScale = this.currentElevation === 2 ? 1.06 : this.currentElevation === 1 ? 1.035 : 1.0;
    this.scale = lerp(this.scale, targetScale, Math.min(1, dt * 10));

    // Regra de passagem livre sem acampar sobre hotZone
    if (inHotZone) {
      this.hotZoneDwellTime += dt;
      if (this.hotZoneDwellTime > this.hotZoneLimit) {
        this._pickNewWaypoint(uiScanner, true);
        if (this.locoPhase === "hesitate") {
          this.locoPhase = "burst";
          this.phaseElapsed = 0;
          this.phaseDuration = randRange(0.55, 1.0);
        }
      }
    } else {
      this.hotZoneDwellTime = Math.max(0, this.hotZoneDwellTime - dt * 2.5);
    }

    // 2. Verifica chegada ao waypoint ou pressão por borda da viewport
    const vw = uiScanner ? uiScanner.vw : (typeof window !== "undefined" ? window.innerWidth : 1200);
    const vh = uiScanner ? uiScanner.vh : (typeof window !== "undefined" ? window.innerHeight : 720);
    const pad = 26;
    const distToWp = Math.hypot(this.waypoint.x - this.x, this.waypoint.y - this.y);
    if (distToWp < 26) {
      if (this.waypoint.blockId) this._recordVisitedBlock(this.waypoint.blockId);
      this._pickNewWaypoint(uiScanner, false);
    }

    // 3. Direção Orgânica (Wander Steering com ruído 1D + limite de segmento reto 90–140 px)
    let desiredAngle = Math.atan2(this.waypoint.y - this.y, this.waypoint.x - this.x);
    const wanderJitter = noise1D(this.wanderPhase, this.seed) * 0.62; // +-35 deg orgânico
    desiredAngle = normalizeAngle(desiredAngle + wanderJitter);

    // Repulsão suave das bordas externas da tela para não sair da viewport
    if (this.x < pad + 18 || this.x > vw - pad - 18 || this.y < pad + 18 || this.y > vh - pad - 18) {
      const centerAng = Math.atan2(vh * 0.5 - this.y, vw * 0.5 - this.x);
      desiredAngle = centerAng;
    }

    // 4. Ciclo Burst & Hesitate + limite estrito de segmento reto (<= 140 px)
    this.phaseElapsed += dt;

    if (this.locoPhase === "burst") {
      if (this.straightDist >= this.straightLimit) {
        // Nunca ultrapassa 90–140 px em linha reta: pausa breve e muda 25°–75°
        if (this.straightDist > this.maxObservedStraight) {
          this.maxObservedStraight = this.straightDist;
        }
        this.straightDist = 0;
        this.straightLimit = randRange(90, 140);
        const turnSign = Math.random() < 0.5 ? -1 : 1;
        const deltaAng = turnSign * randRange((25 * Math.PI) / 180, (75 * Math.PI) / 180);
        this.hesitateTurnTarget = normalizeAngle(this.heading + deltaAng);
        this.locoPhase = inHotZone ? "turn_pause" : "hesitate";
        this.phaseElapsed = 0;
        this.phaseDuration = inHotZone ? randRange(0.18, 0.35) : randRange(0.4, 1.35);
        this.microBackupVel = !inHotZone && Math.random() < 0.35 ? -randRange(12, 22) : 0;
        // Projeta próximo waypoint coerente com o desvio para não voltar em linha reta
        const legProbeDist = randRange(85, 165);
        this.waypoint = {
          x: clamp(this.x + Math.cos(this.hesitateTurnTarget) * legProbeDist, pad, Math.max(pad, vw - pad)),
          y: clamp(this.y + Math.sin(this.hesitateTurnTarget) * legProbeDist, pad, Math.max(pad, vh - pad)),
          blockId: null,
          kind: "wander_turn"
        };
      } else if (this.phaseElapsed >= this.phaseDuration && !inHotZone) {
        this.locoPhase = "hesitate";
        this.phaseElapsed = 0;
        this.phaseDuration = randRange(0.4, 1.8);
        const turnSign = Math.random() < 0.5 ? -1 : 1;
        this.hesitateTurnTarget = normalizeAngle(
          this.heading + turnSign * randRange((20 * Math.PI) / 180, (70 * Math.PI) / 180)
        );
        this.microBackupVel = Math.random() < 0.3 ? -randRange(10, 18) : 0;
      }
    } else if (this.locoPhase === "hesitate" || this.locoPhase === "turn_pause") {
      desiredAngle = this.hesitateTurnTarget;
      if (this.phaseElapsed >= this.phaseDuration || (inHotZone && this.phaseElapsed >= 0.35)) {
        this.locoPhase = "burst";
        this.phaseElapsed = 0;
        this.phaseDuration = randRange(0.35, 1.15);
        this.straightDist = 0;
        this.straightLimit = randRange(90, 140);
        this.lastTurnHeading = this.heading;
      }
    }

    // 5. Regra Turn-Before-Move (|angleDiff| > 25° => zera velocidade linear e gira no eixo)
    const diff = angleDiff(this.heading, desiredAngle);
    const absDiff = Math.abs(diff);
    const corridorBrake = this.gait.hasCorridorPressure() ? 0.25 : 1.0;
    const turnRate = (this.spec.turnSpeed || 4.0) * (this.climbSlowTimer > 0 ? 0.65 : 1.0) * corridorBrake;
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

    if (this.locoPhase === "burst") {
      if (isSteepTurn) {
        targetSpeed = 0; // Turn-Before-Move: gira no próprio eixo antes de acelerar
      } else {
        const tBurst = clamp(this.phaseElapsed / Math.max(0.2, this.phaseDuration), 0, 1);
        const burstEnv = tBurst < 0.3 ? easeOutCubic(tBurst / 0.3) : 1 - Math.max(0, tBurst - 0.72) * 1.4;
        const base = (this.spec.baseSpeed || 70) * (this.needs.stamina < 25 ? 0.82 : 1.0);
        const climbMul = this.climbSlowTimer > 0 ? 0.42 : 1.0;
        targetSpeed = base * clamp(burstEnv, 0.25, 1.05) * climbMul;
      }
    } else if (this.locoPhase === "hesitate" && this.phaseElapsed < 0.28 && this.microBackupVel < 0) {
      targetSpeed = this.microBackupVel;
    } else {
      targetSpeed = 0;
    }

    // Suavização linear + atualização de posição
    this.speed = lerp(this.speed, targetSpeed, Math.min(1, dt * 14));
    const vxTarget = Math.cos(this.heading) * this.speed;
    const vyTarget = Math.sin(this.heading) * this.speed;
    this.vx = vxTarget;
    this.vy = vyTarget;

    const prevX = this.x;
    const prevY = this.y;
    this.x = clamp(this.x + this.vx * dt, pad, Math.max(pad, vw - pad));
    this.y = clamp(this.y + this.vy * dt, pad, Math.max(pad, vh - pad));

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

    // 6. Atualiza GaitController (Zero Foot Sliding + IK + legElevation[0..7])
    this.gait.update(dt, uiScanner);

    // 7. Peso secundário (sway + atraso elástico do abdômen)
    this.swayOffset = this.gait.getSwayOffset();
    const abdDiff = angleDiff(this.abdomenAngle, this.heading);
    this.abdomenAngle = normalizeAngle(this.abdomenAngle + abdDiff * Math.min(1, dt * 9.5));
    this.abdomenLag = angleDiff(this.heading, this.abdomenAngle);
  }
}
