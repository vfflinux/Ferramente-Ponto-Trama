// ==========================================================================
// PONTO & TRAMA — CONTROLADOR DE MARCHA TETRAPODE & IK (ETAPA 1)
// - Grupo A: [0, 2, 5, 7] (L1, L3, R2, R4 — patas 1, 3, 6, 8)
// - Grupo B: [1, 3, 4, 6] (L2, L4, R1, R3 — patas 2, 4, 5, 7)
// - Zero Foot Sliding: footWorld é ancorado no mundo quando !isStepping.
// - Corredores angulares exclusivos impedem qualquer cruzamento em "X".
// - Suporte a elevação individual por pata (legElevation[0..7]), fadiga
//   motora e salto balístico parabólico em z.
// ==========================================================================

import {
  angleDiff,
  clamp,
  easeOutCubic,
  parabolicLift,
  solveTwoBoneIK,
  vecDist
} from "../core/math.js";

// Índices: 0..3 Esquerda (I..IV), 4..7 Direita (I..IV)
export const GROUP_A_SET = new Set([0, 2, 5, 7]);
export const GROUP_B_SET = new Set([1, 3, 4, 6]);

// Corredores angulares exclusivos (radianos relativos ao heading do corpo)
export const LEG_CORRIDORS = [
  { rest: 0.54, min: 0.32, max: 0.80 }, // Par I (frontal)
  { rest: 1.18, min: 0.96, max: 1.42 }, // Par II (médio-anterior)
  { rest: 1.84, min: 1.60, max: 2.08 }, // Par III (médio-posterior)
  { rest: 2.50, min: 2.26, max: 2.76 }  // Par IV (traseiro)
];

const SHOULDER_OFFSETS = [
  { x: 0.36, y: 0.24 },  // Par I
  { x: 0.14, y: 0.34 },  // Par II
  { x: -0.10, y: 0.34 }, // Par III
  { x: -0.32, y: 0.24 }  // Par IV
];

export class GaitController {
  constructor(spider, config = {}) {
    this.spider = spider;
    const size = config.size || 48;
    const legReachMul = config.legReachMul || 1.0;

    this.baseReach = size * 0.74 * legReachMul;
    this.L1 = this.baseReach * 0.58;
    this.L2 = this.baseReach * 0.72;
    this.stepTriggerDist = clamp(size * 0.22, 8, 24);
    this.stepLiftHeight = clamp(size * 0.16, 4, 14);
    this.baseStepDuration = config.stepDuration || 0.135;
    this.maxFootSlipPx = 0;

    this.legs = [];
    for (let i = 0; i < 8; i++) {
      const side = i < 4 ? -1 : 1; // -1 esquerda, +1 direita
      const pair = i % 4;
      const corridor = LEG_CORRIDORS[pair];
      const sh = SHOULDER_OFFSETS[pair];
      const reachMult = pair === 0 || pair === 3 ? 1.06 : 0.96;

      this.legs.push({
        index: i,
        side,
        pair,
        group: GROUP_A_SET.has(i) ? "A" : "B",
        corridor,
        bendDir: pair <= 1 ? side : -side,
        shoulderLocalX: sh.x * size * 0.34,
        shoulderLocalY: sh.y * size * 0.34 * side,
        restDist: this.baseReach * reachMult,
        L1: this.L1 * reachMult,
        L2: this.L2 * reachMult,
        footWorldX: spider.x,
        footWorldY: spider.y,
        prevPlantedX: spider.x,
        prevPlantedY: spider.y,
        stepStartX: spider.x,
        stepStartY: spider.y,
        stepTargetX: spider.x,
        stepTargetY: spider.y,
        isStepping: false,
        stepT: 1,
        stepDuration: this.baseStepDuration,
        liftZ: 0,
        elevation: 0,
        elevationSmooth: 0,
        ik: {
          rootX: spider.x,
          rootY: spider.y,
          kneeX: spider.x,
          kneeY: spider.y,
          footX: spider.x,
          footY: spider.y,
          reachRatio: 0.6,
          dist: this.baseReach
        }
      });
    }

    this.jump = {
      active: false,
      elapsed: 0,
      duration: 0.32,
      startX: spider.x,
      startY: spider.y,
      targetX: spider.x,
      targetY: spider.y,
      peakZ: 28
    };

    this._idealOut = { x: 0, y: 0 };
    this._rootOut = { x: 0, y: 0 };
    this._activeGroup = "A";
    this._swayPhase = 0;

    this.resetFeetToRest();
  }

  _getShoulderWorld(leg, cx, cy, cosH, sinH, scale, out) {
    const lx = leg.shoulderLocalX * scale;
    const ly = leg.shoulderLocalY * scale;
    out.x = cx + lx * cosH - ly * sinH;
    out.y = cy + lx * sinH + ly * cosH;
    return out;
  }

  _getIdealWorld(leg, cx, cy, heading, angularVel, scale, vx, vy, stepDur, predFactor, out) {
    const rotPred = clamp((angularVel || 0) * stepDur * predFactor, -0.22, 0.22);
    const targetAng = heading + leg.corridor.rest * leg.side + rotPred;
    const r = leg.restDist * scale;
    let tx = cx + Math.cos(targetAng) * r + vx * stepDur * predFactor;
    let ty = cy + Math.sin(targetAng) * r + vy * stepDur * predFactor;

    // Projeta no corredor angular exclusivo da pata (garante zero cruzamento em "X")
    const dx = tx - cx;
    const dy = ty - cy;
    const dist = Math.hypot(dx, dy);
    const maxLen = (leg.L1 + leg.L2) * 0.90 * scale;
    const minLen = r * 0.56;
    const clampedDist = clamp(dist, minLen, maxLen);
    const rawRel = angleDiff(heading, Math.atan2(dy, dx));
    const minSigned = leg.corridor.min * leg.side;
    const maxSigned = leg.corridor.max * leg.side;
    const clampedRel =
      leg.side > 0 ? clamp(rawRel, minSigned, maxSigned) : clamp(rawRel, maxSigned, minSigned);

    const finalAng = heading + clampedRel;
    out.x = cx + Math.cos(finalAng) * clampedDist;
    out.y = cy + Math.sin(finalAng) * clampedDist;
    return out;
  }

  resetFeetToRest() {
    const s = this.spider;
    const scale = s.scale || 1;
    const cosH = Math.cos(s.heading);
    const sinH = Math.sin(s.heading);

    for (let i = 0; i < 8; i++) {
      const leg = this.legs[i];
      this._getIdealWorld(leg, s.x, s.y, s.heading, 0, scale, 0, 0, this.baseStepDuration, 0, this._idealOut);
      leg.footWorldX = this._idealOut.x;
      leg.footWorldY = this._idealOut.y;
      leg.prevPlantedX = leg.footWorldX;
      leg.prevPlantedY = leg.footWorldY;
      leg.stepStartX = leg.footWorldX;
      leg.stepStartY = leg.footWorldY;
      leg.stepTargetX = leg.footWorldX;
      leg.stepTargetY = leg.footWorldY;
      leg.isStepping = false;
      leg.stepT = 1;
      leg.liftZ = 0;

      this._getShoulderWorld(leg, s.x, s.y, cosH, sinH, scale, this._rootOut);
      solveTwoBoneIK(
        this._rootOut.x,
        this._rootOut.y,
        leg.footWorldX,
        leg.footWorldY,
        leg.L1 * scale,
        leg.L2 * scale,
        leg.bendDir,
        leg.ik
      );
    }
  }

  startJump(targetX, targetY, duration = 0.34, peakZ = 28) {
    const s = this.spider;
    this.jump.active = true;
    this.jump.elapsed = 0;
    this.jump.duration = clamp(duration, 0.16, 0.65);
    this.jump.startX = s.x;
    this.jump.startY = s.y;
    this.jump.targetX = targetX;
    this.jump.targetY = targetY;
    this.jump.peakZ = peakZ;
    s.heading = Math.atan2(targetY - s.y, targetX - s.x);
  }

  _updateJump(dt, uiScanner) {
    const s = this.spider;
    const j = this.jump;
    j.elapsed += dt;
    const rawT = clamp(j.elapsed / j.duration, 0, 1);
    const moveT = easeOutCubic(rawT);

    s.x = j.startX + (j.targetX - j.startX) * moveT;
    s.y = j.startY + (j.targetY - j.startY) * moveT;
    s.z = parabolicLift(rawT) * j.peakZ;

    const scale = s.scale || 1;
    const cosH = Math.cos(s.heading);
    const sinH = Math.sin(s.heading);

    for (let i = 0; i < 8; i++) {
      const leg = this.legs[i];
      const tuck = 1 - parabolicLift(rawT) * 0.24;
      this._getIdealWorld(leg, s.x, s.y, s.heading, 0, scale * tuck, 0, 0, 0.1, 0, this._idealOut);
      leg.footWorldX = this._idealOut.x;
      leg.footWorldY = this._idealOut.y;
      leg.prevPlantedX = leg.footWorldX;
      leg.prevPlantedY = leg.footWorldY;
      leg.isStepping = false;
      leg.liftZ = s.z;
      this._getShoulderWorld(leg, s.x, s.y, cosH, sinH, scale, this._rootOut);
      solveTwoBoneIK(
        this._rootOut.x,
        this._rootOut.y,
        leg.footWorldX,
        leg.footWorldY,
        leg.L1 * scale,
        leg.L2 * scale,
        leg.bendDir,
        leg.ik
      );
      if (uiScanner) {
        leg.elevation = uiScanner.getElevationAt(leg.footWorldX, leg.footWorldY);
        leg.elevationSmooth += (leg.elevation - leg.elevationSmooth) * Math.min(1, dt * 16);
      }
    }

    if (rawT >= 1) {
      j.active = false;
      s.z = 0;
      this.resetFeetToRest();
    }
  }

  update(dt, uiScanner = null) {
    const s = this.spider;
    if (this.jump.active) {
      this._updateJump(dt, uiScanner);
      return;
    }

    const scale = s.scale || 1;
    const speed = Math.hypot(s.vx, s.vy);
    const turnSpeedTangential = Math.abs(s.angularVel || 0) * this.baseReach * 1.15;
    const effSpeed = speed + turnSpeedTangential;
    const stamina = s.needs ? s.needs.stamina : 80;
    const fatigueFactor = stamina < 25 ? 1.18 : 1.0;
    // Escala cadência proporcional ao tamanho/alcance da aranha (aranhas pequenas dão passos mais rápidos)
    const desiredStepTime = effSpeed > 1 ? clamp((this.baseReach * 0.34) / effSpeed, 0.038, 0.22) : this.baseStepDuration;
    const stepDur = clamp(Math.min(this.baseStepDuration, desiredStepTime) * fatigueFactor, 0.038, 0.24);

    const cosH = Math.cos(s.heading);
    const sinH = Math.sin(s.heading);

    let groupAStepping = 0;
    let groupBStepping = 0;

    // 1. Avança passos em andamento e mede estabilidade de patas plantadas (Zero Foot Sliding)
    for (let i = 0; i < 8; i++) {
      const leg = this.legs[i];
      if (leg.isStepping) {
        leg.stepT = clamp(leg.stepT + dt / leg.stepDuration, 0, 1);
        const eased = easeOutCubic(leg.stepT);
        leg.footWorldX = leg.stepStartX + (leg.stepTargetX - leg.stepStartX) * eased;
        leg.footWorldY = leg.stepStartY + (leg.stepTargetY - leg.stepStartY) * eased;
        leg.liftZ = parabolicLift(leg.stepT) * this.stepLiftHeight * (stamina < 25 ? 0.78 : 1.0);
        if (leg.stepT >= 1) {
          leg.isStepping = false;
          leg.liftZ = 0;
          leg.footWorldX = leg.stepTargetX;
          leg.footWorldY = leg.stepTargetY;
          leg.prevPlantedX = leg.footWorldX;
          leg.prevPlantedY = leg.footWorldY;
        }
      } else {
        // Pata plantada NÃO desliza em relação ao mundo!
        const slip = Math.hypot(leg.footWorldX - leg.prevPlantedX, leg.footWorldY - leg.prevPlantedY);
        if (slip > this.maxFootSlipPx) this.maxFootSlipPx = slip;
        leg.prevPlantedX = leg.footWorldX;
        leg.prevPlantedY = leg.footWorldY;
        leg.liftZ = 0;
      }

      if (leg.isStepping) {
        if (leg.group === "A") groupAStepping++;
        else groupBStepping++;
      }
    }

    // 2. Avalia necessidade de novo passo respeitando marcha tetrapode (Grupo A <-> Grupo B)
    const isMovingOrTurning = speed > 4 || Math.abs(s.angularVel || 0) > 0.22;
    const triggerThreshold = isMovingOrTurning ? this.stepTriggerDist : this.stepTriggerDist * 0.72;
    const predFactor = isMovingOrTurning ? 0.72 : 0.08;

    let bestGroupAScore = 0;
    let bestGroupBScore = 0;
    const errs = new Float32Array(8);
    const idealX = new Float32Array(8);
    const idealY = new Float32Array(8);
    const emergency = new Uint8Array(8);

    for (let i = 0; i < 8; i++) {
      const leg = this.legs[i];
      this._getShoulderWorld(leg, s.x, s.y, cosH, sinH, scale, this._rootOut);
      this._getIdealWorld(leg, s.x, s.y, s.heading, s.angularVel, scale, s.vx, s.vy, stepDur, predFactor, this._idealOut);
      idealX[i] = this._idealOut.x;
      idealY[i] = this._idealOut.y;

      if (leg.isStepping) continue;

      const err = vecDist(leg.footWorldX, leg.footWorldY, this._idealOut.x, this._idealOut.y);
      const rootDist = vecDist(this._rootOut.x, this._rootOut.y, leg.footWorldX, leg.footWorldY);
      const maxArm = (leg.L1 + leg.L2) * scale;
      const footRelSigned = angleDiff(s.heading, Math.atan2(leg.footWorldY - s.y, leg.footWorldX - s.x)) * leg.side;
      const outOfCorridor = footRelSigned < leg.corridor.min || footRelSigned > leg.corridor.max;
      const isEmerg = rootDist > maxArm * 0.96 || rootDist < maxArm * 0.25 || outOfCorridor ? 1 : 0;

      errs[i] = err;
      emergency[i] = isEmerg;
      const score = isEmerg ? err + 50 : err;
      if (leg.group === "A" && score > bestGroupAScore) bestGroupAScore = score;
      if (leg.group === "B" && score > bestGroupBScore) bestGroupBScore = score;
    }

    const canStartA = groupBStepping === 0 && (groupAStepping > 0 || bestGroupAScore >= bestGroupBScore);
    const canStartB = groupAStepping === 0 && !canStartA;

    for (let i = 0; i < 8; i++) {
      const leg = this.legs[i];
      if (leg.isStepping) continue;
      const groupAllowed = leg.group === "A" ? canStartA : canStartB;
      const totalStepping = groupAStepping + groupBStepping;
      const shouldStep =
        (groupAllowed && errs[i] > triggerThreshold) ||
        (emergency[i] === 1 && totalStepping < 4);

      if (shouldStep) {
        leg.isStepping = true;
        leg.stepT = 0;
        leg.stepDuration = stepDur * (0.94 + Math.random() * 0.12);
        leg.stepStartX = leg.footWorldX;
        leg.stepStartY = leg.footWorldY;
        leg.stepTargetX = idealX[i];
        leg.stepTargetY = idealY[i];
        this._activeGroup = leg.group;
        if (leg.group === "A") groupAStepping++;
        else groupBStepping++;
      }
    }

    // 3. Atualiza IK de cada pata + elevação individual sobre o terreno DOM
    const swaySign = groupAStepping > groupBStepping ? 1 : groupBStepping > groupAStepping ? -1 : 0;
    const targetSway = swaySign * (speed > 6 ? 1.25 : 0.25);
    this._swayPhase += (targetSway - this._swayPhase) * Math.min(1, dt * 14);

    for (let i = 0; i < 8; i++) {
      const leg = this.legs[i];
      this._getShoulderWorld(leg, s.x, s.y, cosH, sinH, scale, this._rootOut);
      solveTwoBoneIK(
        this._rootOut.x,
        this._rootOut.y,
        leg.footWorldX,
        leg.footWorldY,
        leg.L1 * scale,
        leg.L2 * scale,
        leg.bendDir,
        leg.ik
      );
      if (uiScanner) {
        leg.elevation = uiScanner.getElevationAt(leg.footWorldX, leg.footWorldY);
        leg.elevationSmooth += (leg.elevation - leg.elevationSmooth) * Math.min(1, dt * 16);
      }
      if (s.legElevation) s.legElevation[i] = leg.elevation;
      if (s.legElevationSmooth) s.legElevationSmooth[i] = leg.elevationSmooth;
    }
  }

  getSwayOffset() {
    return this._swayPhase;
  }

  hasCorridorPressure() {
    const s = this.spider;
    for (let i = 0; i < 8; i++) {
      const leg = this.legs[i];
      if (leg.isStepping) continue;
      const footRelSigned = angleDiff(s.heading, Math.atan2(leg.footWorldY - s.y, leg.footWorldX - s.x)) * leg.side;
      if (footRelSigned < leg.corridor.min - 0.03 || footRelSigned > leg.corridor.max + 0.03) {
        return true;
      }
    }
    return false;
  }

  getElevationArray() {
    return this.legs.map((l) => l.elevation);
  }
}
