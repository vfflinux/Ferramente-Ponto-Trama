// ==========================================================================
// PONTO & TRAMA — NÚCLEO MATEMÁTICO & IK 2D (ETAPA 1)
// Vetores 2D reutilizáveis (zero GC no loop), interpolação, easing,
// ruído 1D suave e solver analítico de Cinemática Inversa (2 segmentos).
// ==========================================================================

export const TWO_PI = Math.PI * 2;

export function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  const span = b - a;
  if (Math.abs(span) < 1e-8) return 0;
  return clamp((v - a) / span, 0, 1);
}

export function smoothstep(edge0, edge1, x) {
  const t = invLerp(edge0, edge1, x);
  return t * t * (3 - 2 * t);
}

export function normalizeAngle(rad) {
  let a = rad % TWO_PI;
  if (a > Math.PI) a -= TWO_PI;
  else if (a <= -Math.PI) a += TWO_PI;
  return a;
}

export function angleDiff(from, to) {
  return normalizeAngle(to - from);
}

export function lerpAngle(a, b, t) {
  return normalizeAngle(a + angleDiff(a, b) * clamp(t, 0, 1));
}

export function easeOutCubic(t) {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

export function easeInOutQuad(t) {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
}

export function parabolicLift(t) {
  const u = clamp(t, 0, 1);
  return 4 * u * (1 - u);
}

export function randRange(min, max) {
  return min + Math.random() * (max - min);
}

export function randInt(min, max) {
  return Math.floor(randRange(min, max + 1));
}

/**
 * Ruído 1D suave composto por 3 senoides de frequências incomensuráveis,
 * normalizado em [-1, 1], determinístico por semente.
 */
export function noise1D(x, seed = 0) {
  const t = x + seed * 17.31;
  const s1 = Math.sin(t * 1.0);
  const s2 = Math.sin(t * 2.17 + 1.37) * 0.55;
  const s3 = Math.sin(t * 4.31 + 2.83) * 0.25;
  return (s1 + s2 + s3) / 1.8;
}

/**
 * Vetor 2D leve com métodos mutáveis em cadeia para evitar alocações em 60 FPS.
 */
export class Vec2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  set(x, y) {
    this.x = x;
    this.y = y;
    return this;
  }

  copyFrom(v) {
    this.x = v.x;
    this.y = v.y;
    return this;
  }

  clone() {
    return new Vec2(this.x, this.y);
  }

  add(v) {
    this.x += v.x;
    this.y += v.y;
    return this;
  }

  addXY(dx, dy) {
    this.x += dx;
    this.y += dy;
    return this;
  }

  sub(v) {
    this.x -= v.x;
    this.y -= v.y;
    return this;
  }

  scale(s) {
    this.x *= s;
    this.y *= s;
    return this;
  }

  len() {
    return Math.hypot(this.x, this.y);
  }

  lenSq() {
    return this.x * this.x + this.y * this.y;
  }

  normalize() {
    const m = Math.hypot(this.x, this.y);
    if (Number.isFinite(m) && m > 1e-8) {
      this.x /= m;
      this.y /= m;
    } else {
      this.x = 0;
      this.y = 0;
    }
    return this;
  }

  limit(maxLen) {
    const mSq = this.x * this.x + this.y * this.y;
    if (!Number.isFinite(mSq)) {
      this.x = 0;
      this.y = 0;
    } else if (mSq > maxLen * maxLen) {
      const s = maxLen / Math.sqrt(mSq);
      this.x *= s;
      this.y *= s;
    }
    return this;
  }

  rotate(rad) {
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const nx = this.x * c - this.y * s;
    const ny = this.x * s + this.y * c;
    this.x = nx;
    this.y = ny;
    return this;
  }

  angle() {
    return Math.atan2(this.y, this.x);
  }

  distTo(v) {
    return Math.hypot(v.x - this.x, v.y - this.y);
  }
}

// Funções utilitárias zero-GC com objeto `out`
export function vecSet(out, x, y) {
  out.x = x;
  out.y = y;
  return out;
}

export function vecAdd(a, b, out) {
  out.x = a.x + b.x;
  out.y = a.y + b.y;
  return out;
}

export function vecSub(a, b, out) {
  out.x = a.x - b.x;
  out.y = a.y - b.y;
  return out;
}

export function vecScale(a, s, out) {
  out.x = a.x * s;
  out.y = a.y * s;
  return out;
}

export function vecDist(ax, ay, bx, by) {
  return Math.hypot(bx - ax, by - ay);
}

export function vecDistSq(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return dx * dx + dy * dy;
}

export function vecLen(x, y) {
  return Math.hypot(x, y);
}

export function vecNormalize(x, y, out) {
  const m = Math.hypot(x, y);
  if (Number.isFinite(m) && m > 1e-8) {
    out.x = x / m;
    out.y = y / m;
  } else {
    out.x = 1;
    out.y = 0;
  }
  return out;
}

export function vecDot(ax, ay, bx, by) {
  return ax * bx + ay * by;
}

export function vecRotate(x, y, rad, out) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  out.x = x * c - y * s;
  out.y = x * s + y * c;
  return out;
}

export function vecLerp(a, b, t, out) {
  out.x = a.x + (b.x - a.x) * t;
  out.y = a.y + (b.y - a.y) * t;
  return out;
}

/**
 * Distância de um ponto (px, py) ao segmento (x1, y1) -> (x2, y2).
 * Preenche `out` ({ x, y, dist, t }) se fornecido e retorna `dist`.
 */
export function pointToSegmentDist(px, py, x1, y1, x2, y2, out = null) {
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

/**
 * Solver analítico de Cinemática Inversa (IK) de 2 segmentos via Lei dos Cossenos.
 * Garante que a distância fique dentro do alcance viável e que o joelho sempre
 * mantenha dobra anatômica (nunca colapsando em NaN ou linha reta absoluta).
 */
export function solveTwoBoneIK(rootX, rootY, targetX, targetY, L1, L2, bendDirection = 1, out = null) {
  const res = out || {
    rootX: 0,
    rootY: 0,
    kneeX: 0,
    kneeY: 0,
    footX: 0,
    footY: 0,
    reachRatio: 0,
    dist: 0
  };

  let dx = targetX - rootX;
  let dy = targetY - rootY;
  let rawDist = Math.hypot(dx, dy);

  const minReach = Math.max(2, Math.abs(L1 - L2) + 0.5);
  const maxReach = Math.max(minReach + 1, (L1 + L2) * 0.995);

  let dirX = 1;
  let dirY = 0;
  if (Number.isFinite(rawDist) && rawDist > 1e-5) {
    dirX = dx / rawDist;
    dirY = dy / rawDist;
  } else {
    rawDist = minReach;
  }

  const d = clamp(rawDist, minReach, maxReach);
  const footX = rootX + dirX * d;
  const footY = rootY + dirY * d;

  // Lei dos Cossenos: a = distância ao longo da reta até a projeção do joelho
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const hSq = Math.max(0, L1 * L1 - a * a);
  const minBend = d * 0.08;
  const h = Math.max(minBend, Math.sqrt(hSq));

  const bend = bendDirection >= 0 ? 1 : -1;
  const perpX = -dirY * bend;
  const perpY = dirX * bend;

  res.rootX = rootX;
  res.rootY = rootY;
  res.kneeX = rootX + dirX * a + perpX * h;
  res.kneeY = rootY + dirY * a + perpY * h;
  res.footX = footX;
  res.footY = footY;
  res.dist = d;
  res.reachRatio = d / (L1 + L2);
  return res;
}
