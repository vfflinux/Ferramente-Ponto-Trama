// ==========================================================================
// PONTO & TRAMA — TEMPLATES VETORIAIS APROVADOS (DESIGN CONGELADO)
// Copiados integralmente de aranhas-atelie.js e aranhas-cinematica-ik.js.
// REGRA DE OURO: Nao alterar cores, proporcoes, tracos ou silhuetas.
// ==========================================================================

function pata(lado, par, ox, oy, conteudo) {
  const regexPathPrincipal = /<path\s+d="M([\d.]+)\s+([\d.]+)\s+L([\d.]+)\s+([\d.]+)\s+(L[^"]+)"([^>]*)\/>/;
  const match = conteudo.match(regexPathPrincipal);
  if (match) {
    const [, mOxStr, mOyStr, , , restoDistal, attrs] = match;
    const mOx = parseFloat(mOxStr) || ox;
    const mOy = parseFloat(mOyStr) || oy;
    const todosVertices = Array.from(restoDistal.matchAll(/L([\d.]+)\s+([\d.]+)/g));
    const ultimoV = todosVertices.length > 0 ? todosVertices[todosVertices.length - 1] : null;
    const fx = ultimoV ? parseFloat(ultimoV[1]) : mOx + lado * 28;
    const fy = ultimoV ? parseFloat(ultimoV[2]) : mOy;

    // Calcula a posição anatômica inicial do joelho (kx, ky) e metatarso (mx, my) pela Lei dos Cossenos + Vetor Perpendicular
    // para que NENHUMA pata jamais nasça ou apareça como uma linha reta!
    const dx = fx - mOx;
    const dy = fy - mOy;
    const dist = Math.max(8, Math.hypot(dx, dy));
    const L1 = dist * 0.64;
    const L2 = dist * 0.76;
    const dirX = dx / dist;
    const dirY = dy / dist;
    const bendDir = par <= 1 ? lado : -lado;
    const perpX = -dirY * bendDir;
    const perpY = dirX * bendDir;
    const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
    const hRaw = Math.sqrt(Math.max(4, L1 * L1 - a * a));
    const h = Math.max(dist * 0.10, Math.min(dist * 0.15, hRaw * 0.42));
    const kx = mOx + dirX * a + perpX * h;
    const ky = mOy + dirY * a + perpY * h;
    const mx = kx + (fx - kx) * 0.56 + perpX * 2.0;
    const my = ky + (fy - ky) * 0.56 + perpY * 2.0;

    // Afilamento progressivo real (Fêmur grosso -> Tíbia média -> Tarso fino e pontiagudo)
    // e juntas suaves discretas (sem "bolinhas" marcadas!)
    const swMatch = attrs.match(/stroke-width="([\d.]+)"/);
    const swBase = swMatch ? parseFloat(swMatch[1]) : 2.5;
    const swFemur = (swBase * 1.46).toFixed(2);
    const swTibia = (swBase * 0.94).toFixed(2);
    const swTarso = (swBase * 0.54).toFixed(2);
    const rKnee = Math.max(0.95, swBase * 0.46).toFixed(2);
    const rAnkle = Math.max(0.65, swBase * 0.30).toFixed(2);
    const rFoot = Math.max(0.45, swBase * 0.22).toFixed(2);

    const extras = conteudo.replace(regexPathPrincipal, "").trim();
    const temAcento = extras.includes("var(--aranha-acento)");
    const ehPavaoPar3 = extras.includes("pavao-par3");
    const corPata = ehPavaoPar3 ? ' stroke="#141B2D"' : "";
    const corPonta = ehPavaoPar3 ? "#F8FAFC" : "var(--aranha-acento)";
    const rPontaFinal = ehPavaoPar3 ? Math.max(1.5, swBase * 0.46).toFixed(2) : rFoot;

    const a1x = mOx + (kx - mOx) * 0.42;
    const a1y = mOy + (ky - mOy) * 0.42;
    const a2x = mOx + (kx - mOx) * 0.72;
    const a2y = mOy + (ky - mOy) * 0.72;
    const b1x = kx + (mx - kx) * 0.28;
    const b1y = ky + (my - ky) * 0.28;
    const b2x = kx + (mx - kx) * 0.68;
    const b2y = ky + (my - ky) * 0.68;
    const anelFemurSvg = temAcento
      ? `<path class="pata-anel-femur" d="M${a1x.toFixed(1)} ${a1y.toFixed(1)} L${a2x.toFixed(1)} ${a2y.toFixed(1)}" stroke="var(--aranha-acento)" stroke-width="${(swBase * 1.32).toFixed(2)}" stroke-linecap="round" opacity="0.88"/>`
      : "";
    const anelDistalSvg = temAcento
      ? `<path class="pata-anel-distal" d="M${b1x.toFixed(1)} ${b1y.toFixed(1)} L${b2x.toFixed(1)} ${b2y.toFixed(1)}" stroke="var(--aranha-acento)" stroke-width="${(swBase * 0.90).toFixed(2)}" stroke-linecap="round" opacity="0.88"/>`
      : "";
    const pontaPavaoSvg = ehPavaoPar3
      ? `<path class="pata-seg-tarso" d="M${mx.toFixed(1)} ${my.toFixed(1)} L${fx} ${fy}" stroke="#F8FAFC" stroke-width="${(swBase * 0.66).toFixed(2)}" stroke-linecap="round"/>`
      : `<path class="pata-seg-tarso" d="M${mx.toFixed(1)} ${my.toFixed(1)} L${fx} ${fy}"${corPata} stroke-width="${swTarso}" stroke-linecap="round"/>`;

    return (
      `<g class="pata-art" data-lado="${lado}" data-par="${par}" data-ox="${mOx}" data-oy="${mOy}" data-kx="${kx.toFixed(1)}" data-ky="${ky.toFixed(1)}" data-fx="${fx}" data-fy="${fy}">` +
      `<path class="pata-seg-femur" d="M${mOx} ${mOy} L${kx.toFixed(1)} ${ky.toFixed(1)}"${corPata} stroke-width="${swFemur}"/>` +
      anelFemurSvg +
      `<g class="pata-distal" data-kx="${kx.toFixed(1)}" data-ky="${ky.toFixed(1)}">` +
      `<path class="pata-seg-distal" d="M${kx.toFixed(1)} ${ky.toFixed(1)} L${mx.toFixed(1)} ${my.toFixed(1)}"${corPata} stroke-width="${swTibia}"/>` +
      pontaPavaoSvg +
      anelDistalSvg +
      `<circle class="pata-junta-joelho" cx="${kx.toFixed(1)}" cy="${ky.toFixed(1)}" r="${rKnee}" fill="currentColor" opacity="0.65" stroke="none"/>` +
      `<circle class="pata-junta-tarso" cx="${mx.toFixed(1)}" cy="${my.toFixed(1)}" r="${rAnkle}" fill="currentColor" opacity="0.5" stroke="none"/>` +
      `<circle class="pata-ponta-tarso" cx="${fx}" cy="${fy}" r="${rPontaFinal}" fill="${corPonta}" opacity="${ehPavaoPar3 ? "0.96" : "0.75"}" stroke="none"/>` +
      `</g></g>`
    );
  }
  return `<g class="pata-art" data-lado="${lado}" data-par="${par}" data-ox="${ox}" data-oy="${oy}">${conteudo}</g>`;
}

// Helper para gerar cerdas (setas sensoriais) ao longo de uma polilinha
function gerarCerdasPolilinha(pts, compMin, compMax, densidade = 5.0, inclinacao = 0.52, seed = 1) {
  let d = "";
  for (let s = 0; s < pts.length - 1; s++) {
    const [x1, y1] = pts[s];
    const [x2, y2] = pts[s + 1];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 3) continue;
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const passos = Math.max(2, Math.floor(len / densidade));
    for (let k = 1; k <= passos; k++) {
      const t = k / (passos + 0.45);
      const bx = x1 + dx * t;
      const by = y1 + dy * t;
      const fatorSeg = 1 - (s / pts.length) * 0.28;
      const vari = (((k * 17 + s * 11 + seed * 7) % 10) / 10);
      const comp = (compMin + vari * (compMax - compMin)) * fatorSeg;
      for (const side of [-1, 1]) {
        const angDesvio = inclinacao + (vari - 0.5) * 0.22;
        const ex = bx + (nx * side + ux * angDesvio) * comp;
        const ey = by + (ny * side + uy * angDesvio) * comp;
        d += `M${bx.toFixed(1)} ${by.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)} `;
      }
    }
  }
  return d;
}

// ==========================================================================
// 1. CATÁLOGO DAS 7 ESPÉCIES DE ARANHAS (8 PATAS ARTICULADAS)
// ==========================================================================

let svgGradUid = 0;

function svgNanduobyete() {
  const gid = ++svgGradUid;
  return `
    <svg viewBox="0 0 120 120" class="aranha-svg especie-nandu" aria-hidden="true">
      <defs>
        <radialGradient id="nandu-vol-${gid}" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stop-color="#2c4a94"/>
          <stop offset="55%" stop-color="var(--aranha-corpo)"/>
          <stop offset="100%" stop-color="#070e28"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${pata(-1, 0, 51, 43, `<path d="M51 43 L30 28 L17 14 L12 6" stroke-width="2.4"/><path d="M27 25 L21 19" stroke="var(--aranha-acento)" stroke-width="2.8"/>`)}
        ${pata(1, 0, 69, 43, `<path d="M69 43 L90 28 L103 14 L108 6" stroke-width="2.4"/><path d="M93 25 L99 19" stroke="var(--aranha-acento)" stroke-width="2.8"/>`)}
        ${pata(-1, 1, 50, 49, `<path d="M50 49 L25 41 L11 32 L5 24" stroke-width="2.2"/><path d="M22 39 L15 35" stroke="var(--aranha-acento)" stroke-width="2.6"/>`)}
        ${pata(1, 1, 70, 49, `<path d="M70 49 L95 41 L109 32 L115 24" stroke-width="2.2"/><path d="M98 39 L105 35" stroke="var(--aranha-acento)" stroke-width="2.6"/>`)}
        ${pata(-1, 2, 50, 56, `<path d="M50 56 L26 62 L13 74 L7 84" stroke-width="2.2"/><path d="M23 64 L17 70" stroke="var(--aranha-acento)" stroke-width="2.6"/>`)}
        ${pata(1, 2, 70, 56, `<path d="M70 56 L94 62 L107 74 L113 84" stroke-width="2.2"/><path d="M97 64 L103 70" stroke="var(--aranha-acento)" stroke-width="2.6"/>`)}
        ${pata(-1, 3, 51, 61, `<path d="M51 61 L32 79 L23 97 L18 111" stroke-width="2.4"/><path d="M30 83 L26 92" stroke="var(--aranha-acento)" stroke-width="2.8"/>`)}
        ${pata(1, 3, 69, 61, `<path d="M69 61 L88 79 L97 97 L102 111" stroke-width="2.4"/><path d="M90 83 L94 92" stroke="var(--aranha-acento)" stroke-width="2.8"/>`)}
      </g>
      <g class="aranha-palpos" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round">
        <path d="M55 37 L51 28 L54 22"></path>
        <path d="M65 37 L69 28 L66 22"></path>
      </g>
      <g class="aranha-abdomen">
        <path d="M60 58 L75 69 L72 90 L60 101 L48 90 L45 69 Z" fill="url(#nandu-vol-${gid})" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round"></path>
        <path d="M52 71 L60 65 L68 71" fill="none" stroke="var(--aranha-acento)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></path>
        <polygon points="60,72 66.5,79 60,86 53.5,79" fill="var(--aranha-acento)" fill-opacity="0.34" stroke="currentColor" stroke-width="1.15"></polygon>
        <path d="M53 89 L60 83.5 L67 89" fill="none" stroke="var(--aranha-acento)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"></path>
        <ellipse cx="56" cy="70" rx="3.2" ry="5.5" fill="#FFFFFF" opacity="0.11"></ellipse>
        <path d="M58 101 L57 104.5 M62 101 L63 104.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"></path>
      </g>
      <g class="aranha-cefalotorax">
        <path d="M60 33 L70 40 L69 54 L60 58 L51 54 L50 40 Z" fill="url(#nandu-vol-${gid})" stroke="currentColor" stroke-width="1.7"></path>
        <path d="M54.5 41.5 L60 46.5 L65.5 41.5" fill="none" stroke="var(--aranha-acento)" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path>
        <g class="aranha-olhos-vivos">
          <circle cx="57" cy="36.5" r="1.55" fill="currentColor"></circle>
          <circle cx="63" cy="36.5" r="1.55" fill="currentColor"></circle>
          <circle cx="53.5" cy="38.5" r="1.05" fill="currentColor" opacity="0.8"></circle>
          <circle cx="66.5" cy="38.5" r="1.05" fill="currentColor" opacity="0.8"></circle>
        </g>
      </g>
    </svg>
  `;
}

function svgPapaMoscas() {
  const gid = ++svgGradUid;
  return `
    <svg viewBox="0 0 120 120" class="aranha-svg especie-papa-moscas" aria-hidden="true">
      <defs>
        <radialGradient id="papa-vol-${gid}" cx="38%" cy="30%" r="68%">
          <stop offset="0%" stop-color="#2b4585"/>
          <stop offset="56%" stop-color="var(--aranha-corpo)"/>
          <stop offset="100%" stop-color="#070d22"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${pata(-1, 0, 48, 44, `<path d="M48 44 L31 32 L24 22 L22 15" stroke-width="3.0"/>`)}
        ${pata(1, 0, 72, 44, `<path d="M72 44 L89 32 L96 22 L98 15" stroke-width="3.0"/>`)}
        ${pata(-1, 1, 47, 51, `<path d="M47 51 L29 45 L19 38 L15 32" stroke-width="2.6"/>`)}
        ${pata(1, 1, 73, 51, `<path d="M73 51 L91 45 L101 38 L105 32" stroke-width="2.6"/>`)}
        ${pata(-1, 2, 47, 59, `<path d="M47 59 L29 66 L20 76 L16 83" stroke-width="2.6"/>`)}
        ${pata(1, 2, 73, 59, `<path d="M73 59 L91 66 L100 76 L104 83" stroke-width="2.6"/>`)}
        ${pata(-1, 3, 49, 65, `<path d="M49 65 L34 80 L27 93 L25 102" stroke-width="2.8"/>`)}
        ${pata(1, 3, 71, 65, `<path d="M71 65 L86 80 L93 93 L95 102" stroke-width="2.8"/>`)}
      </g>
      <!-- Pedipalpos mais cheios e peludinhos típicos de Salticidae -->
      <g class="aranha-palpos" fill="var(--aranha-acento)" fill-opacity="0.46" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
        <path d="M52 38 C44 33 44 25 50 23 C54.5 23 56.5 28 55.5 34 Z"></path>
        <path d="M68 38 C76 33 76 25 70 23 C65.5 23 63.5 28 64.5 34 Z"></path>
        <circle class="palpo-mancha" cx="49" cy="27.5" r="2.4" fill="#FFFFFF" stroke="none" opacity="0.5"></circle>
        <circle class="palpo-mancha" cx="71" cy="27.5" r="2.4" fill="#FFFFFF" stroke="none" opacity="0.5"></circle>
      </g>
      <g class="aranha-abdomen">
        <g class="papa-abas-cortejo">
          <path d="M44 74 C31 64 26 76 33 88 C39 95 45 92 48 86 Z" fill="var(--aranha-acento)" fill-opacity="0.72" stroke="currentColor" stroke-width="1.4"></path>
          <path d="M76 74 C89 64 94 76 87 88 C81 95 75 92 72 86 Z" fill="var(--aranha-acento)" fill-opacity="0.72" stroke="currentColor" stroke-width="1.4"></path>
          <circle cx="36" cy="79" r="2.4" fill="#FFFFFF" opacity="0.88"></circle>
          <circle cx="84" cy="79" r="2.4" fill="#FFFFFF" opacity="0.88"></circle>
        </g>
        <ellipse cx="60" cy="79" rx="17.5" ry="19.5" fill="url(#papa-vol-${gid})" stroke="currentColor" stroke-width="1.9"></ellipse>
        <path d="M48 72 Q60 67 72 72 M46.5 81 Q60 76 73.5 81 M50 89.5 Q60 85.5 70 89.5" fill="none" stroke="var(--aranha-acento)" stroke-width="1.7" stroke-linecap="round" opacity="0.85"></path>
        <ellipse cx="55" cy="71" rx="4.2" ry="6.2" fill="#FFFFFF" opacity="0.1"></ellipse>
      </g>
      <!-- Cefalotórax mais quadrado na frente + 2 grandes olhos frontais (AME) brilhantes (sem "sorrisinho") -->
      <g class="aranha-cefalotorax">
        <rect x="44" y="33" width="32" height="27" rx="5.5" fill="url(#papa-vol-${gid})" stroke="currentColor" stroke-width="1.9"></rect>
        <path d="M49 52 Q60 55 71 52" fill="none" stroke="var(--aranha-acento)" stroke-width="1.25" stroke-linecap="round" opacity="0.55"></path>
        <ellipse cx="56" cy="44" rx="5.5" ry="3.2" fill="#FFFFFF" opacity="0.09"></ellipse>
        <g class="aranha-olhos-vivos">
          <circle cx="54.2" cy="36.8" r="5.0" fill="#060A17" stroke="currentColor" stroke-width="1.15"></circle>
          <circle cx="65.8" cy="36.8" r="5.0" fill="#060A17" stroke="currentColor" stroke-width="1.15"></circle>
          <circle cx="52.6" cy="35.1" r="1.75" fill="#FFFFFF"></circle>
          <circle cx="64.2" cy="35.1" r="1.75" fill="#FFFFFF"></circle>
          <circle cx="55.8" cy="38.2" r="0.7" fill="#FFFFFF" opacity="0.7"></circle>
          <circle cx="67.4" cy="38.2" r="0.7" fill="#FFFFFF" opacity="0.7"></circle>
          <circle cx="47.0" cy="39.5" r="2.3" fill="#060A17" stroke="currentColor" stroke-width="0.9"></circle>
          <circle cx="73.0" cy="39.5" r="2.3" fill="#060A17" stroke="currentColor" stroke-width="0.9"></circle>
          <circle cx="46.4" cy="38.8" r="0.7" fill="#FFFFFF" opacity="0.85"></circle>
          <circle cx="72.4" cy="38.8" r="0.7" fill="#FFFFFF" opacity="0.85"></circle>
        </g>
      </g>
    </svg>
  `;
}

function svgAranhaJoro() {
  // Trichonephila clavata: pernas longas aneladas com curvatura orgânica, abdômen cilíndrico
  // listrado ouro/azul-escuro com mancha carmim e cefalotórax prateado metálico com brilho.
  const gid = ++svgGradUid;
  const anel = `<circle r="0" fill="var(--aranha-acento)"/>`;
  return `
    <svg viewBox="0 0 120 120" class="aranha-svg especie-joro" aria-hidden="true">
      <defs>
        <linearGradient id="joro-abd-${gid}" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#B58E25"/>
          <stop offset="40%" stop-color="#F6DA78"/>
          <stop offset="72%" stop-color="#E5BC3C"/>
          <stop offset="100%" stop-color="#9E791C"/>
        </linearGradient>
        <radialGradient id="joro-cefa-${gid}" cx="36%" cy="30%" r="68%">
          <stop offset="0%" stop-color="#F1F5F9"/>
          <stop offset="52%" stop-color="#B8C2D1"/>
          <stop offset="100%" stop-color="#5E6878"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${pata(-1, 0, 54, 42, `<path d="M54 42 L28 19 L12 4" stroke-width="1.65"/>${anel}`)}
        ${pata(1, 0, 66, 42, `<path d="M66 42 L92 19 L108 4" stroke-width="1.65"/>${anel}`)}
        ${pata(-1, 1, 52, 47, `<path d="M52 47 L22 33 L2 20" stroke-width="1.55"/>${anel}`)}
        ${pata(1, 1, 68, 47, `<path d="M68 47 L98 33 L118 20" stroke-width="1.55"/>${anel}`)}
        ${pata(-1, 2, 52, 54, `<path d="M52 54 L26 65 L5 82" stroke-width="1.45"/>${anel}`)}
        ${pata(1, 2, 68, 54, `<path d="M68 54 L94 65 L115 82" stroke-width="1.45"/>${anel}`)}
        ${pata(-1, 3, 54, 58, `<path d="M54 58 L30 84 L16 115" stroke-width="1.55"/>${anel}`)}
        ${pata(1, 3, 66, 58, `<path d="M66 58 L90 84 L104 115" stroke-width="1.55"/>${anel}`)}
      </g>
      <g class="aranha-palpos" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round">
        <path d="M56 37 L53 29 M64 37 L67 29"></path>
      </g>
      <g class="aranha-abdomen">
        <path d="M60 55 C71 57 71 89 60 109 C49 89 49 57 60 55 Z" fill="url(#joro-abd-${gid})" stroke="currentColor" stroke-width="1.4"></path>
        <path d="M52.5 64 Q60 66.5 67.5 64 M51.5 72 Q60 74.5 68.5 72 M52 80 Q60 82.5 68 80 M53.5 88 Q60 90.5 66.5 88 M56 96 Q60 97.5 64 96" fill="none" stroke="#162038" stroke-width="2.1" stroke-linecap="round" opacity="0.9"></path>
        <path d="M60 59 L60 100" stroke="#162038" stroke-width="0.8" opacity="0.4"></path>
        <ellipse cx="60" cy="102" rx="3.2" ry="4.4" fill="#C82333" opacity="0.95"></ellipse>
        <ellipse cx="56.2" cy="68" rx="2.0" ry="8" fill="#FFFFFF" opacity="0.26"></ellipse>
      </g>
      <g class="aranha-cefalotorax">
        <ellipse cx="60" cy="46" rx="7.8" ry="9.2" fill="url(#joro-cefa-${gid})" stroke="currentColor" stroke-width="1.35"></ellipse>
        <ellipse cx="57.8" cy="43" rx="2.4" ry="3.8" fill="#FFFFFF" opacity="0.28"></ellipse>
        <path d="M60 39.5 L60 51" stroke="#475569" stroke-width="0.8" opacity="0.5"></path>
        <g class="aranha-olhos-vivos">
          <circle cx="57.4" cy="38.5" r="1.35" fill="#0F172A"></circle>
          <circle cx="62.6" cy="38.5" r="1.35" fill="#0F172A"></circle>
          <circle cx="57.8" cy="38.1" r="0.5" fill="#FFFFFF"></circle>
          <circle cx="63.0" cy="38.1" r="0.5" fill="#FFFFFF"></circle>
        </g>
      </g>
    </svg>
  `;
}

function svgAranhaPavao() {
  const gid = ++svgGradUid;
  return `
    <svg viewBox="0 0 120 120" class="aranha-svg especie-pavao" aria-hidden="true">
      <defs>
        <radialGradient id="pavao-leque-${gid}" cx="50%" cy="42%" r="58%">
          <stop offset="0%" stop-color="#00E5FF"/>
          <stop offset="34%" stop-color="#0096C7"/>
          <stop offset="62%" stop-color="#FF5400"/>
          <stop offset="86%" stop-color="#FFB703"/>
          <stop offset="100%" stop-color="#0F172A"/>
        </radialGradient>
        <radialGradient id="pavao-vol-${gid}" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stop-color="#2c4478"/>
          <stop offset="60%" stop-color="var(--aranha-corpo)"/>
          <stop offset="100%" stop-color="#070c1c"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${pata(-1, 0, 50, 45, `<path d="M50 45 L34 32 L20 18" stroke-width="2.2"/>`)}
        ${pata(1, 0, 70, 45, `<path d="M70 45 L86 32 L100 18" stroke-width="2.2"/>`)}
        ${pata(-1, 1, 49, 50, `<path d="M49 50 L28 46 L12 42" stroke-width="2.1"/>`)}
        ${pata(1, 1, 71, 50, `<path d="M71 50 L92 46 L108 42" stroke-width="2.1"/>`)}
        <!-- 3º par de pernas: assinatura da Maratus — visivelmente mais grosso, escuro e com pontas claras! -->
        ${pata(-1, 2, 49, 56, `<path d="M49 56 L26 65 L8 74" stroke-width="3.7"/>pavao-par3`)}
        ${pata(1, 2, 71, 56, `<path d="M71 56 L94 65 L112 74" stroke-width="3.7"/>pavao-par3`)}
        ${pata(-1, 3, 51, 61, `<path d="M51 61 L35 82 L20 104" stroke-width="2.1"/>`)}
        ${pata(1, 3, 69, 61, `<path d="M69 61 L85 82 L100 104" stroke-width="2.1"/>`)}
      </g>
      <g class="aranha-palpos" fill="none" stroke="currentColor" stroke-width="2.0" stroke-linecap="round">
        <path d="M54 38 L51 31 M66 38 L69 31"></path>
      </g>
      <g class="aranha-abdomen pavao-abdomen">
        <g class="pavao-leque">
          <path class="pavao-leque-esq" d="M60 65 C43 61 32 74 40 89 C48 97 57 94 60 88 Z" fill="url(#pavao-leque-${gid})" stroke="#00D4FF" stroke-width="1.35" opacity="0.95"></path>
          <path class="pavao-leque-dir" d="M60 65 C77 61 88 74 80 89 C72 97 63 94 60 88 Z" fill="url(#pavao-leque-${gid})" stroke="#00D4FF" stroke-width="1.35" opacity="0.95"></path>
          <path d="M44 74 Q49 69 54 74 M76 74 Q71 69 66 74" fill="none" stroke="#00F5FF" stroke-width="1.6" stroke-linecap="round" opacity="0.92"></path>
          <circle cx="49" cy="79" r="2.6" fill="#00E5FF"></circle>
          <circle cx="71" cy="79" r="2.6" fill="#00E5FF"></circle>
          <circle cx="54.5" cy="84" r="1.6" fill="#FFB703"></circle>
          <circle cx="65.5" cy="84" r="1.6" fill="#FFB703"></circle>
        </g>
        <ellipse cx="60" cy="74" rx="9.5" ry="12.5" fill="url(#pavao-vol-${gid})" stroke="currentColor" stroke-width="1.65"></ellipse>
        <path d="M54.5 71 L60 66.5 L65.5 71 M54.5 79 L60 74.5 L65.5 79" fill="none" stroke="#FF5400" stroke-width="1.6" stroke-linecap="round"></path>
        <path d="M56 75 L60 71.5 L64 75" fill="none" stroke="#00E5FF" stroke-width="1.25" stroke-linecap="round" opacity="0.9"></path>
      </g>
      <g class="aranha-cefalotorax">
        <rect x="49" y="39" width="22" height="20" rx="6" fill="url(#pavao-vol-${gid})" stroke="currentColor" stroke-width="1.75"></rect>
        <g class="aranha-olhos-vivos">
          <circle cx="55.3" cy="42.5" r="3.4" fill="#060A14" stroke="currentColor" stroke-width="0.9"></circle>
          <circle cx="64.7" cy="42.5" r="3.4" fill="#060A14" stroke="currentColor" stroke-width="0.9"></circle>
          <circle cx="54.3" cy="41.4" r="1.25" fill="#FFFFFF"></circle>
          <circle cx="63.7" cy="41.4" r="1.25" fill="#FFFFFF"></circle>
          <circle cx="50.8" cy="44.2" r="1.35" fill="#060A14"></circle>
          <circle cx="69.2" cy="44.2" r="1.35" fill="#060A14"></circle>
        </g>
      </g>
    </svg>
  `;
}

function svgFilhote() {
  const gid = ++svgGradUid;
  return `
    <svg viewBox="0 0 120 120" class="aranha-svg especie-filhote" aria-hidden="true">
      <defs>
        <radialGradient id="filhote-vol-${gid}" cx="38%" cy="32%" r="68%">
          <stop offset="0%" stop-color="#3c5ea8" stop-opacity="0.72"/>
          <stop offset="100%" stop-color="var(--aranha-corpo)" stop-opacity="0.68"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" opacity="0.88">
        ${pata(-1, 0, 53, 48, `<path d="M53 48 L36 35 L25 22" stroke-width="1.45"/>`)}
        ${pata(1, 0, 67, 48, `<path d="M67 48 L84 35 L95 22" stroke-width="1.45"/>`)}
        ${pata(-1, 1, 53, 52, `<path d="M53 52 L32 46 L19 38" stroke-width="1.35"/>`)}
        ${pata(1, 1, 67, 52, `<path d="M67 52 L88 46 L101 38" stroke-width="1.35"/>`)}
        ${pata(-1, 2, 53, 57, `<path d="M53 57 L34 65 L23 76" stroke-width="1.35"/>`)}
        ${pata(1, 2, 67, 57, `<path d="M67 57 L86 65 L97 76" stroke-width="1.35"/>`)}
        ${pata(-1, 3, 54, 61, `<path d="M54 61 L38 77 L29 92" stroke-width="1.45"/>`)}
        ${pata(1, 3, 66, 61, `<path d="M66 61 L82 77 L91 92" stroke-width="1.45"/>`)}
      </g>
      <g class="aranha-abdomen">
        <polygon points="60,57 71,71 60,86 49,71" fill="url(#filhote-vol-${gid})" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" opacity="0.86"></polygon>
        <polygon points="60,64 64.5,71 60,78 55.5,71" fill="var(--aranha-acento)" fill-opacity="0.34"></polygon>
      </g>
      <g class="aranha-cefalotorax">
        <circle cx="60" cy="49" r="7.5" fill="url(#filhote-vol-${gid})" stroke="currentColor" stroke-width="1.5" opacity="0.88"></circle>
        <g class="aranha-olhos-vivos">
          <circle cx="57.5" cy="45.8" r="1.35" fill="currentColor"></circle>
          <circle cx="62.5" cy="45.8" r="1.35" fill="currentColor"></circle>
        </g>
      </g>
    </svg>
  `;
}

// Pata hiperdetalhada da Tarântula Golias 2.0 recortada em 2 partes móveis anatômicas:
// Parte 1 (Trocanter + Fêmur + Patela: ox,oy -> kx,ky -> tx,ty, pivô em ox,oy)
// Parte 2 (Tíbia + Metatarso + Tarso + Garras: tx,ty -> mx,my -> fx,fy, pivô no joelho tx,ty)
function pataTarantulaGolias(lado, par, pts) {
  const [ox, oy] = pts[0];
  const [kx, ky] = pts[1];
  const [tx, ty] = pts[2];
  const [mx, my] = pts[3];
  const [fx, fy] = pts[4];
  const ptsFemur = [pts[0], pts[1], pts[2]];
  const ptsDistal = [pts[2], pts[3], pts[4]];
  // Pelos muito mais densos e inclinados acompanhando o fluxo das patas da Tarântula Golias
  const cerdasFemurCurtas = gerarCerdasPolilinha(ptsFemur, 5.8, 8.2, 2.0, 0.90, par + 1);
  const cerdasFemurLongas = gerarCerdasPolilinha(ptsFemur, 7.8, 10.8, 3.4, 1.02, par + 5);
  const cerdasDistalCurtas = gerarCerdasPolilinha(ptsDistal, 4.8, 6.8, 2.0, 0.90, par + 3);
  const cerdasDistalLongas = gerarCerdasPolilinha(ptsDistal, 6.4, 9.0, 3.4, 1.02, par + 7);

  const p1x = kx + (tx - kx) * 0.55;
  const p1y = ky + (ty - ky) * 0.55;
  const p2x = tx + (mx - tx) * 0.34;
  const p2y = ty + (my - ty) * 0.34;
  const j2x = tx + (mx - tx) * 0.22;
  const j2y = ty + (my - ty) * 0.22;
  const dtx = fx - mx;
  const dty = fy - my;
  const dlen = Math.max(1, Math.hypot(dtx, dty));
  const ux = dtx / dlen;
  const uy = dty / dlen;
  const nx = -uy;
  const ny = ux;
  const garra1x = fx + (ux * 3.0 + nx * 1.7);
  const garra1y = fy + (uy * 3.0 + ny * 1.7);
  const garra2x = fx + (ux * 3.0 - nx * 1.7);
  const garra2y = fy + (uy * 3.0 - ny * 1.7);

  return (
    `<g class="pata-art" data-lado="${lado}" data-par="${par}" data-ox="${ox}" data-oy="${oy}" data-kx="${tx}" data-ky="${ty}" data-fx="${fx}" data-fy="${fy}">` +
    `<path class="golias-cerdas-femur-l" d="${cerdasFemurLongas}" stroke="#B87E56" stroke-width="1.1" opacity="0.54" stroke-linecap="round"/>` +
    `<path class="golias-cerdas-femur-c" d="${cerdasFemurCurtas}" stroke="#6E442B" stroke-width="1.45" opacity="0.82" stroke-linecap="round"/>` +
    `<path class="golias-femur-borda" d="M${ox} ${oy} L${kx} ${ky} L${tx} ${ty}" stroke="currentColor" stroke-width="13.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path class="golias-femur-miolo" d="M${ox} ${oy} L${kx} ${ky} L${tx} ${ty}" stroke="var(--aranha-corpo)" stroke-width="8.8" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<path class="golias-femur-fio" d="M${ox} ${oy} L${kx} ${ky}" stroke="#B87E56" stroke-width="1.8" opacity="0.48" stroke-linecap="round"/>` +
    `<path class="golias-patela-acento" d="M${p1x.toFixed(1)} ${p1y.toFixed(1)} L${tx} ${ty} L${p2x.toFixed(1)} ${p2y.toFixed(1)}" stroke="#C88E64" stroke-width="4.6" stroke-linecap="round" opacity="0.72"/>` +
    `<g class="pata-distal" data-kx="${tx}" data-ky="${ty}">` +
    `<path class="golias-cerdas-distal-l" d="${cerdasDistalLongas}" stroke="#B87E56" stroke-width="1.05" opacity="0.52" stroke-linecap="round"/>` +
    `<path class="golias-cerdas-distal-c" d="${cerdasDistalCurtas}" stroke="#6E442B" stroke-width="1.3" opacity="0.80" stroke-linecap="round"/>` +
    `<path class="golias-distal-borda" d="M${tx} ${ty} L${mx} ${my}" stroke="currentColor" stroke-width="9.6" stroke-linecap="round"/>` +
    `<path class="golias-distal-miolo" d="M${tx} ${ty} L${mx} ${my}" stroke="var(--aranha-corpo)" stroke-width="5.6" stroke-linecap="round"/>` +
    `<path class="golias-tarso-borda" d="M${mx} ${my} L${fx} ${fy}" stroke="currentColor" stroke-width="6.2" stroke-linecap="round"/>` +
    `<path class="golias-tarso-acento" d="M${mx} ${my} L${fx} ${fy}" stroke="#B87E56" stroke-width="3.0" stroke-linecap="round" opacity="0.65"/>` +
    `<circle class="pata-junta-joelho" cx="${tx}" cy="${ty}" r="3.6" fill="#6E442B" opacity="0.8" stroke="none"/>` +
    `<circle class="pata-junta-tarso" cx="${mx}" cy="${my}" r="2.4" fill="#6E442B" opacity="0.7" stroke="none"/>` +
    `<circle class="pata-ponta-tarso" cx="${fx}" cy="${fy}" r="2.0" fill="currentColor" opacity="0.75" stroke="none"/>` +
    `<path class="golias-garras" d="M${fx} ${fy} L${garra1x.toFixed(1)} ${garra1y.toFixed(1)} M${fx} ${fy} L${garra2x.toFixed(1)} ${garra2y.toFixed(1)}" stroke="#C88E64" stroke-width="1.35" stroke-linecap="round" opacity="0.82"/>` +
    `</g></g>`
  );
}

function svgTarantulaGolias() {
  const gid = ++svgGradUid;
  // Pelagem abdominal bem mais densa e aveludada inclinada para trás acompanhando o fluxo do corpo
  let cerdasAbdCurtas = "";
  let cerdasAbdLongas = "";
  let cerdasAbdDorsais = "";
  const totalAbd = 112;
  for (let i = 0; i < totalAbd; i++) {
    const a = (i / totalAbd) * Math.PI * 2;
    const sx = 90 + Math.cos(a) * 24.5;
    const sy = 124 + Math.sin(a) * 29.5;
    const dirX = Math.cos(a) * 0.72;
    const dirY = Math.sin(a) * 0.72 + 0.55;
    const dLen = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / dLen;
    const uy = dirY / dLen;
    const compC = 4.4 + (i % 3) * 1.1;
    cerdasAbdCurtas += `M${sx.toFixed(1)} ${sy.toFixed(1)} L${(sx + ux * compC).toFixed(1)} ${(sy + uy * compC).toFixed(1)} `;
    if (i % 2 === 0) {
      const compL = 6.6 + (i % 4) * 1.0;
      cerdasAbdLongas += `M${sx.toFixed(1)} ${sy.toFixed(1)} L${(sx + ux * compL).toFixed(1)} ${(sy + uy * compL).toFixed(1)} `;
    }
    if (i % 2 === 0) {
      const ix = 90 + Math.cos(a) * (8 + (i % 6) * 2.6);
      const iy = 124 + Math.sin(a) * (10 + (i % 6) * 3.1);
      cerdasAbdDorsais += `M${ix.toFixed(1)} ${iy.toFixed(1)} L${(ix + ux * 4.2).toFixed(1)} ${(iy + uy * 4.2).toFixed(1)} `;
    }
  }

  // Franja superdensa da carapaça inclinada suavemente para fora/trás
  let cerdasCef = "";
  let cerdasCefLongas = "";
  const totalCef = 68;
  for (let i = 0; i < totalCef; i++) {
    const a = (i / totalCef) * Math.PI * 2;
    const sx = 90 + Math.cos(a) * 20;
    const sy = 74 + Math.sin(a) * 18;
    const dx = Math.cos(a) * 0.85;
    const dy = Math.sin(a) * 0.85 + 0.35;
    const dl = Math.hypot(dx, dy) || 1;
    const comp = 3.8 + (i % 2) * 1.4;
    cerdasCef += `M${sx.toFixed(1)} ${sy.toFixed(1)} L${(sx + (dx / dl) * comp).toFixed(1)} ${(sy + (dy / dl) * comp).toFixed(1)} `;
    if (i % 2 === 0) {
      const compL = 5.6 + (i % 3) * 0.9;
      cerdasCefLongas += `M${sx.toFixed(1)} ${sy.toFixed(1)} L${(sx + (dx / dl) * compL).toFixed(1)} ${(sy + (dy / dl) * compL).toFixed(1)} `;
    }
  }

  // Cerdas bem densas nos pedipalpos
  const palpoEsq = [[79, 59], [66, 44], [61, 27], [65, 14]];
  const palpoDir = [[101, 59], [114, 44], [119, 27], [115, 14]];
  const cerdasPalpos =
    gerarCerdasPolilinha(palpoEsq, 4.2, 6.2, 2.2, 0.88, 2) +
    gerarCerdasPolilinha(palpoDir, 4.2, 6.2, 2.2, 0.88, 3);
  const cerdasPalposLongas =
    gerarCerdasPolilinha(palpoEsq, 6.0, 8.2, 3.8, 0.98, 8) +
    gerarCerdasPolilinha(palpoDir, 6.0, 8.2, 3.8, 0.98, 9);

  const fiandEsq = [[81, 151], [75, 163], [71, 174]];
  const fiandDir = [[99, 151], [105, 163], [109, 174]];
  const cerdasFiand =
    gerarCerdasPolilinha(fiandEsq, 2.0, 3.2, 3.4, 0.85, 4) +
    gerarCerdasPolilinha(fiandDir, 2.0, 3.2, 3.4, 0.85, 5);

  return `
    <svg viewBox="0 0 180 180" class="aranha-svg especie-tarantula-golias" aria-hidden="true">
      <defs>
        <radialGradient id="golias-vol-${gid}" cx="38%" cy="30%" r="70%">
          <stop offset="0%" stop-color="#3a2824"/>
          <stop offset="55%" stop-color="var(--aranha-corpo)"/>
          <stop offset="100%" stop-color="#080c1c"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        ${pataTarantulaGolias(-1, 0, [[73, 64], [52, 48], [34, 34], [21, 18], [14, 6]])}
        ${pataTarantulaGolias(1, 0, [[107, 64], [128, 48], [146, 34], [159, 18], [166, 6]])}
        ${pataTarantulaGolias(-1, 1, [[71, 72], [47, 62], [27, 52], [13, 37], [5, 25]])}
        ${pataTarantulaGolias(1, 1, [[109, 72], [133, 62], [153, 52], [167, 37], [175, 25]])}
        ${pataTarantulaGolias(-1, 2, [[71, 81], [46, 89], [27, 103], [14, 120], [7, 134]])}
        ${pataTarantulaGolias(1, 2, [[109, 81], [134, 89], [153, 103], [166, 120], [173, 134]])}
        ${pataTarantulaGolias(-1, 3, [[73, 88], [50, 99], [33, 115], [23, 143], [18, 170]])}
        ${pataTarantulaGolias(1, 3, [[107, 88], [130, 99], [147, 115], [157, 143], [162, 170]])}
      </g>

      <g class="aranha-palpos" style="transform-origin:90px 59px" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="${cerdasPalposLongas}" stroke="#B87E56" stroke-width="1.0" opacity="0.50"/>
        <path d="${cerdasPalpos}" stroke="#6E442B" stroke-width="1.25" opacity="0.80"/>
        <path d="M79 59 L66 44 L61 27 L65 14" stroke="currentColor" stroke-width="8.8"/>
        <path d="M79 59 L66 44 L61 27" stroke="var(--aranha-corpo)" stroke-width="5.0"/>
        <path d="M70 48 L64 38 M62 30 L63 22" stroke="#C88E64" stroke-width="2.6" opacity="0.72"/>
        <circle cx="65" cy="14" r="2.6" fill="currentColor" opacity="0.8" stroke="none"/>
        <path d="M101 59 L114 44 L119 27 L115 14" stroke="currentColor" stroke-width="8.8"/>
        <path d="M101 59 L114 44 L119 27" stroke="var(--aranha-corpo)" stroke-width="5.0"/>
        <path d="M110 48 L116 38 M118 30 L117 22" stroke="#C88E64" stroke-width="2.6" opacity="0.72"/>
        <circle cx="115" cy="14" r="2.6" fill="currentColor" opacity="0.8" stroke="none"/>
      </g>

      <g class="aranha-abdomen" style="transform-origin:90px 94px">
        <path d="${cerdasAbdLongas}" fill="none" stroke="#B87E56" stroke-width="1.05" stroke-linecap="round" opacity="0.52"/>
        <path d="${cerdasAbdCurtas}" fill="none" stroke="#6E442B" stroke-width="1.35" stroke-linecap="round" opacity="0.82"/>
        <ellipse cx="90" cy="124" rx="25.5" ry="30.5" fill="url(#golias-vol-${gid})" stroke="currentColor" stroke-width="2.5"/>
        <path d="${cerdasAbdDorsais}" fill="none" stroke="#B87E56" stroke-width="0.95" stroke-linecap="round" opacity="0.45"/>
        <ellipse cx="90" cy="126" rx="18" ry="21" fill="#B87E56" fill-opacity="0.14" stroke="#B87E56" stroke-width="1.0" stroke-dasharray="2.4 2.4" opacity="0.65"/>
        <path d="M78 110 Q90 104 102 110 M74 119 Q90 113 106 119 M74 128 Q90 122 106 128 M77 137 Q90 132 103 137 M82 145 Q90 141 98 145" fill="none" stroke="#C88E64" stroke-width="1.35" stroke-linecap="round" opacity="0.58"/>
        <ellipse cx="83" cy="112" rx="6.5" ry="9.5" fill="#FFFFFF" opacity="0.06"></ellipse>
        <g fill="none" stroke="currentColor" stroke-linecap="round">
          <path d="${cerdasFiand}" stroke="#6E442B" stroke-width="0.95" opacity="0.76"/>
          <path d="M81 151 L75 163 L71 174" stroke-width="3.8"/>
          <path d="M81 151 L75 163" stroke="#C88E64" stroke-width="1.6" opacity="0.7"/>
          <path d="M99 151 L105 163 L109 174" stroke-width="3.8"/>
          <path d="M99 151 L105 163" stroke="#C88E64" stroke-width="1.6" opacity="0.7"/>
        </g>
      </g>

      <g class="aranha-cefalotorax" style="transform-origin:90px 76px">
        <path d="${cerdasCefLongas}" fill="none" stroke="#B87E56" stroke-width="1.0" stroke-linecap="round" opacity="0.48"/>
        <path d="${cerdasCef}" fill="none" stroke="#6E442B" stroke-width="1.2" stroke-linecap="round" opacity="0.80"/>
        <!-- Quelíceras articuladas que se abrem no bote e na postura defensiva -->
        <g class="golias-quelicera-esq" style="transform-origin:85px 57px">
          <path d="M81 58 L79.5 44 Q84.5 40 88.8 45 L88.8 58 Z" fill="url(#golias-vol-${gid})" stroke="currentColor" stroke-width="2.0" stroke-linejoin="round"/>
          <path d="M80 49 L77 46 M80 53 L76.5 51" stroke="#B87E56" stroke-width="0.9" stroke-linecap="round" opacity="0.6"/>
          <path d="M83.5 43 Q85.5 37 88 35.5" fill="none" stroke="#C88E64" stroke-width="1.9" stroke-linecap="round"/>
        </g>
        <g class="golias-quelicera-dir" style="transform-origin:95px 57px">
          <path d="M99 58 L100.5 44 Q95.5 40 91.2 45 L91.2 58 Z" fill="url(#golias-vol-${gid})" stroke="currentColor" stroke-width="2.0" stroke-linejoin="round"/>
          <path d="M100 49 L103 46 M100 53 L103.5 51" stroke="#B87E56" stroke-width="0.9" stroke-linecap="round" opacity="0.6"/>
          <path d="M96.5 43 Q94.5 37 92 35.5" fill="none" stroke="#C88E64" stroke-width="1.9" stroke-linecap="round"/>
        </g>

        <ellipse cx="90" cy="74" rx="21" ry="19" fill="url(#golias-vol-${gid})" stroke="currentColor" stroke-width="2.4"/>
        <path d="M77 67 Q90 61 103 67" fill="none" stroke="currentColor" stroke-width="1.0" opacity="0.38"/>
        <path d="M84 76 Q90 80 96 76" fill="none" stroke="#C88E64" stroke-width="2.3" stroke-linecap="round" opacity="0.8"/>
        <path d="M90 75.5 L75 63 M90 75.5 L105 63 M90 75.5 L72 72 M90 75.5 L108 72 M90 75.5 L73 82 M90 75.5 L107 82 M90 75.5 L80 89 M90 75.5 L100 89" fill="none" stroke="#C88E64" stroke-width="1.1" stroke-linecap="round" opacity="0.45"/>
        <ellipse cx="84" cy="68" rx="5.5" ry="4.0" fill="#FFFFFF" opacity="0.07"></ellipse>
        <g class="aranha-olhos-vivos" style="transform-origin:90px 59px">
          <ellipse cx="90" cy="59.5" rx="6.2" ry="3.3" fill="currentColor" fill-opacity="0.24"/>
          <circle cx="87.8" cy="58.6" r="1.45" fill="currentColor"/>
          <circle cx="92.2" cy="58.6" r="1.45" fill="currentColor"/>
          <circle cx="85.2" cy="59.8" r="1.05" fill="currentColor" opacity="0.88"/>
          <circle cx="94.8" cy="59.8" r="1.05" fill="currentColor" opacity="0.88"/>
          <circle cx="86.8" cy="61.0" r="0.85" fill="currentColor" opacity="0.8"/>
          <circle cx="93.2" cy="61.0" r="0.85" fill="currentColor" opacity="0.8"/>
          <circle cx="88.3" cy="58.1" r="0.55" fill="#FFFFFF"/>
          <circle cx="92.7" cy="58.1" r="0.55" fill="#FFFFFF"/>
        </g>
      </g>
    </svg>
  `;
}

function svgTecelaCanto() {
  // Argiope distinta da Ñanduobyeté: abdômen alongado/recortado prata-amarelo pálido com faixas escuras,
  // cefalotórax prateado e pares de pernas agrupados em postura "X" (I+II próximos à frente, III+IV próximos atrás)
  const gid = ++svgGradUid;
  return `
    <svg viewBox="0 0 120 120" class="aranha-svg especie-tecela-canto" aria-hidden="true">
      <defs>
        <radialGradient id="argiope-abd-${gid}" cx="38%" cy="28%" r="72%">
          <stop offset="0%" stop-color="#FAF6DC"/>
          <stop offset="52%" stop-color="#E6DFB5"/>
          <stop offset="100%" stop-color="#A8A17B"/>
        </radialGradient>
        <radialGradient id="argiope-cefa-${gid}" cx="38%" cy="30%" r="68%">
          <stop offset="0%" stop-color="#F1F5F9"/>
          <stop offset="58%" stop-color="#C7D0DC"/>
          <stop offset="100%" stop-color="#6E7989"/>
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        <!-- Postura em "X": I+II próximos à frente, III+IV próximos atrás -->
        ${pata(-1, 0, 53, 44, `<path d="M53 44 L34 25 L20 11 L13 3" stroke-width="2.0"/><path d="M40 32 L35 27" stroke="var(--aranha-acento)" stroke-width="2.2"/>`)}
        ${pata(1, 0, 67, 44, `<path d="M67 44 L86 25 L100 11 L107 3" stroke-width="2.0"/><path d="M80 32 L85 27" stroke="var(--aranha-acento)" stroke-width="2.2"/>`)}
        ${pata(-1, 1, 52, 48, `<path d="M52 48 L29 31 L14 19 L6 11" stroke-width="1.9"/><path d="M36 37 L30 32" stroke="var(--aranha-acento)" stroke-width="2.1"/>`)}
        ${pata(1, 1, 68, 48, `<path d="M68 48 L91 31 L106 19 L114 11" stroke-width="1.9"/><path d="M84 37 L90 32" stroke="var(--aranha-acento)" stroke-width="2.1"/>`)}
        ${pata(-1, 2, 52, 55, `<path d="M52 55 L31 74 L17 92 L9 105" stroke-width="1.85"/><path d="M36 69 L30 75" stroke="var(--aranha-acento)" stroke-width="2.0"/>`)}
        ${pata(1, 2, 68, 55, `<path d="M68 55 L89 74 L103 92 L111 105" stroke-width="1.85"/><path d="M84 69 L90 75" stroke="var(--aranha-acento)" stroke-width="2.0"/>`)}
        ${pata(-1, 3, 53, 59, `<path d="M53 59 L36 81 L25 101 L18 116" stroke-width="2.0"/><path d="M40 75 L36 81" stroke="var(--aranha-acento)" stroke-width="2.2"/>`)}
        ${pata(1, 3, 67, 59, `<path d="M67 59 L84 81 L95 101 L102 116" stroke-width="2.0"/><path d="M80 75 L84 81" stroke="var(--aranha-acento)" stroke-width="2.2"/>`)}
      </g>
      <g class="aranha-palpos" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
        <path d="M56 39 L52.5 31 L55 26"></path>
        <path d="M64 39 L67.5 31 L65 26"></path>
      </g>
      <g class="aranha-abdomen">
        <!-- Abdômen recortado/lobado típico da Argiope em prata/amarelo-pálido -->
        <path d="M60 55 L69 60 L74 68 L70 76 L73 84 L67 95 L60 108 L53 95 L47 84 L50 76 L46 68 L51 60 Z" fill="url(#argiope-abd-${gid})" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round"></path>
        <path d="M50 67 Q60 64.5 70 67 M50.5 76 Q60 73.5 69.5 76 M49.5 85 Q60 82.5 70.5 85 M54 94 Q60 92 66 94" fill="none" stroke="#18233C" stroke-width="2.0" stroke-linecap="round" opacity="0.88"></path>
        <ellipse cx="56.5" cy="64" rx="2.5" ry="5" fill="#FFFFFF" opacity="0.32"></ellipse>
        <path d="M58.5 108 L57.5 111 M61.5 108 L62.5 111" stroke="currentColor" stroke-width="1.35" stroke-linecap="round"></path>
      </g>
      <g class="aranha-cefalotorax">
        <ellipse cx="60" cy="47" rx="8.0" ry="9.2" fill="url(#argiope-cefa-${gid})" stroke="currentColor" stroke-width="1.5"></ellipse>
        <ellipse cx="57.8" cy="44" rx="2.3" ry="3.6" fill="#FFFFFF" opacity="0.3"></ellipse>
        <g class="aranha-olhos-vivos">
          <circle cx="57.2" cy="40" r="1.35" fill="#0F172A"></circle>
          <circle cx="62.8" cy="40" r="1.35" fill="#0F172A"></circle>
          <circle cx="54.2" cy="41.8" r="0.95" fill="#0F172A" opacity="0.8"></circle>
          <circle cx="65.8" cy="41.8" r="0.95" fill="#0F172A" opacity="0.8"></circle>
        </g>
      </g>
    </svg>
  `;
}

function svgMosca() {
  return `
    <svg viewBox="0 0 80 80" class="presa-svg presa-mosca" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
        <path class="presa-pata-f-esq" style="transform-origin:35px 31px" d="M35 31 L24 22 L21 15"/>
        <path class="presa-pata-f-dir" style="transform-origin:45px 31px" d="M45 31 L56 22 L59 15"/>
        <path d="M34 39 L20 40 L15 45 M46 39 L60 40 L65 45"/>
        <path d="M35 46 L23 56 L19 64 M45 46 L57 56 L61 64"/>
      </g>
      <g class="presa-asa-esq" style="transform-origin:36px 35px">
        <ellipse cx="22" cy="44" rx="14" ry="7.5" transform="rotate(-28 22 44)" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.35"/>
        <path d="M35 36 L15 48 M31 40 L18 42" stroke="currentColor" stroke-width="0.8" opacity="0.6"/>
      </g>
      <g class="presa-asa-dir" style="transform-origin:44px 35px">
        <ellipse cx="58" cy="44" rx="14" ry="7.5" transform="rotate(28 58 44)" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.35"/>
        <path d="M45 36 L65 48 M49 40 L62 42" stroke="currentColor" stroke-width="0.8" opacity="0.6"/>
      </g>
      <ellipse cx="40" cy="52" rx="9" ry="12" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2"/>
      <path d="M33 48 Q40 45 47 48 M32 54 Q40 51 48 54" fill="none" stroke="var(--aranha-acento)" stroke-width="1.4" opacity="0.8"/>
      <ellipse cx="40" cy="36" rx="7.5" ry="8" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2"/>
      <path d="M37 31 L37 41 M43 31 L43 41" stroke="var(--aranha-acento)" stroke-width="1.2" opacity="0.75"/>
      <circle cx="36" cy="25" r="4.2" fill="var(--aranha-acento)" stroke="currentColor" stroke-width="1.5"/>
      <circle cx="44" cy="25" r="4.2" fill="var(--aranha-acento)" stroke="currentColor" stroke-width="1.5"/>
      <g class="presa-casulo-seda" opacity="0">
        <ellipse cx="40" cy="43" rx="13" ry="19" fill="currentColor" fill-opacity="0.26" stroke="currentColor" stroke-width="1.6"/>
        <path d="M29 36 L51 42 M28 45 L52 50 M31 53 L49 56 M32 32 L48 35" stroke="currentColor" stroke-width="1.2" opacity="0.85"/>
      </g>
    </svg>
  `;
}

function svgMosquito() {
  return `
    <svg viewBox="0 0 80 80" class="presa-svg presa-mosquito" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" opacity="0.88">
        <path d="M37 34 L21 20 L11 12 M43 34 L59 20 L69 12"/>
        <path d="M36 39 L16 38 L7 43 M44 39 L64 38 L73 43"/>
        <path d="M37 44 L20 58 L11 71 M43 44 L60 58 L69 71"/>
      </g>
      <g class="presa-asa-esq" style="transform-origin:38px 36px">
        <ellipse cx="24" cy="42" rx="15" ry="4.2" transform="rotate(-20 24 42)" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.15"/>
      </g>
      <g class="presa-asa-dir" style="transform-origin:42px 36px">
        <ellipse cx="56" cy="42" rx="15" ry="4.2" transform="rotate(20 56 42)" fill="currentColor" fill-opacity="0.16" stroke="currentColor" stroke-width="1.15"/>
      </g>
      <path d="M40 24 L40 10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
      <path d="M38 25 L34 18 M42 25 L46 18" stroke="var(--aranha-acento)" stroke-width="1.1" stroke-linecap="round"/>
      <ellipse cx="40" cy="54" rx="3.4" ry="13.5" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="1.6"/>
      <path d="M37 47 L43 47 M37 52 L43 52 M37 57 L43 57 M37.5 62 L42.5 62" stroke="var(--aranha-acento)" stroke-width="1.2"/>
      <ellipse cx="40" cy="36" rx="4.4" ry="6" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="1.7"/>
      <circle cx="40" cy="27" r="3.4" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="1.6"/>
      <g class="presa-casulo-seda" opacity="0">
        <ellipse cx="40" cy="44" rx="10" ry="18" fill="currentColor" fill-opacity="0.28" stroke="currentColor" stroke-width="1.5"/>
        <path d="M32 36 L48 41 M31 45 L49 50 M33 54 L47 57" stroke="currentColor" stroke-width="1.15" opacity="0.85"/>
      </g>
    </svg>
  `;
}

function svgBarata() {
  return `
    <svg viewBox="0 0 110 110" class="presa-svg presa-barata" aria-hidden="true">
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        <g class="pata-presa" data-lado="-1" data-par="0" style="transform-origin:45px 38px">
          <path d="M45 38 L29 29 L21 19" stroke-width="2.4"/><path d="M29 29 L25 32 M25 24 L21 26" stroke-width="1"/>
        </g>
        <g class="pata-presa" data-lado="1" data-par="0" style="transform-origin:65px 38px">
          <path d="M65 38 L81 29 L89 19" stroke-width="2.4"/><path d="M81 29 L85 32 M85 24 L89 26" stroke-width="1"/>
        </g>
        <g class="pata-presa" data-lado="-1" data-par="1" style="transform-origin:42px 52px">
          <path d="M42 52 L22 50 L13 42" stroke-width="2.4"/><path d="M24 50 L21 54 M18 46 L14 49" stroke-width="1"/>
        </g>
        <g class="pata-presa" data-lado="1" data-par="1" style="transform-origin:68px 52px">
          <path d="M68 52 L88 50 L97 42" stroke-width="2.4"/><path d="M86 50 L89 54 M92 46 L96 49" stroke-width="1"/>
        </g>
        <g class="pata-presa" data-lado="-1" data-par="2" style="transform-origin:43px 68px">
          <path d="M43 68 L24 79 L16 93" stroke-width="2.6"/><path d="M26 78 L22 83 M20 86 L15 88" stroke-width="1"/>
        </g>
        <g class="pata-presa" data-lado="1" data-par="2" style="transform-origin:67px 68px">
          <path d="M67 68 L86 79 L94 93" stroke-width="2.6"/><path d="M84 78 L88 83 M90 86 L95 88" stroke-width="1"/>
        </g>
      </g>
      <!-- Antenas longas e articuladas que varrem o caminho -->
      <g class="presa-antena-esq" style="transform-origin:50px 26px" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round">
        <path d="M50 26 Q38 14 22 4"/>
      </g>
      <g class="presa-antena-dir" style="transform-origin:60px 26px" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round">
        <path d="M60 26 Q72 14 88 4"/>
      </g>
      <!-- Cercos traseiros -->
      <path d="M49 92 L45 101 M61 92 L65 101" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
      <!-- Corpo oval segmentado com asas brilhantes (tegminas) -->
      <ellipse cx="55" cy="64" rx="16.5" ry="29" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.3"/>
      <path d="M55 38 L55 91" stroke="var(--aranha-acento)" stroke-width="1.4" opacity="0.72"/>
      <path d="M42 52 Q55 48 68 52 M40 62 Q55 58 70 62 M41 72 Q55 68 69 72 M44 82 Q55 78 66 82" fill="none" stroke="var(--aranha-acento)" stroke-width="1.35" opacity="0.65"/>
      <!-- Escudo pronotal sobre a cabeça -->
      <path d="M42 40 C42 26 68 26 68 40 C62 43 48 43 42 40 Z" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.2"/>
      <ellipse cx="55" cy="34" rx="7.5" ry="4.5" fill="var(--aranha-acento)" fill-opacity="0.32" stroke="var(--aranha-acento)" stroke-width="1.1"/>
      <g class="presa-casulo-seda" opacity="0">
        <ellipse cx="55" cy="60" rx="20" ry="33" fill="currentColor" fill-opacity="0.22" stroke="currentColor" stroke-width="1.5"/>
      </g>
    </svg>
  `;
}

function svgLagartinho() {
  // Lagartinho / Lagartixa detalhada (~porte da Tarântula Golias!) dividida em 6 pedaços anatômicos consumíveis sequencialmente
  return `
    <svg viewBox="0 0 180 180" class="presa-svg presa-lagartinho" aria-hidden="true">
      <!-- Patas dianteiras (pedaço 1) e traseiras (pedaço 3) com dedinhos em leque -->
      <g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
        <g class="pedaco-presa" data-pedaco="1" style="transform-origin:90px 55px">
          <g class="pata-presa" data-lado="-1" data-par="0" style="transform-origin:81px 55px">
            <path d="M81 55 L63 49 L55 38" stroke-width="5.2"/>
            <path d="M81 55 L63 49 L55 38" stroke="var(--aranha-corpo)" stroke-width="2.2"/>
            <path d="M55 38 L48 33 M55 38 L50 30 M55 38 L55 29 M55 38 L60 32" stroke-width="1.5"/>
          </g>
          <g class="pata-presa" data-lado="1" data-par="0" style="transform-origin:99px 55px">
            <path d="M99 55 L117 49 L125 38" stroke-width="5.2"/>
            <path d="M99 55 L117 49 L125 38" stroke="var(--aranha-corpo)" stroke-width="2.2"/>
            <path d="M125 38 L132 33 M125 38 L130 30 M125 38 L125 29 M125 38 L120 32" stroke-width="1.5"/>
          </g>
        </g>
        <g class="pedaco-presa" data-pedaco="3" style="transform-origin:90px 94px">
          <g class="pata-presa" data-lado="-1" data-par="1" style="transform-origin:82px 94px">
            <path d="M82 94 L62 100 L56 112" stroke-width="5.6"/>
            <path d="M82 94 L62 100 L56 112" stroke="var(--aranha-corpo)" stroke-width="2.4"/>
            <path d="M56 112 L48 114 M56 112 L50 119 M56 112 L56 121 M56 112 L62 118" stroke-width="1.5"/>
          </g>
          <g class="pata-presa" data-lado="1" data-par="1" style="transform-origin:98px 94px">
            <path d="M98 94 L118 100 L124 112" stroke-width="5.6"/>
            <path d="M98 94 L118 100 L124 112" stroke="var(--aranha-corpo)" stroke-width="2.4"/>
            <path d="M124 112 L132 114 M124 112 L130 119 M124 112 L124 121 M124 112 L118 118" stroke-width="1.5"/>
          </g>
        </g>
      </g>

      <!-- Cauda articulada em 3 segmentos aninhados (pedaços 4 e 5 independentes sem ocultar a ponta antes da hora) -->
      <g class="lagarto-cauda-1" style="transform-origin:90px 102px">
        <g class="pedaco-presa" data-pedaco="4" style="transform-origin:90px 114px">
          <path d="M84 102 Q90 114 86 126 L94 126 Q90 114 96 102 Z" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M90 105 L90 124" stroke="var(--aranha-acento)" stroke-width="1.6" stroke-dasharray="3 3"/>
        </g>
        <g class="lagarto-cauda-2" style="transform-origin:90px 125px">
          <g class="pedaco-presa" data-pedaco="5" style="transform-origin:90px 142px">
            <path d="M86 125 L87.5 149 L92.5 149 L94 125 Z" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.0" stroke-linejoin="round"/>
            <path d="M90 127 L90 147" stroke="var(--aranha-acento)" stroke-width="1.35" stroke-dasharray="2.5 2.5"/>
          </g>
          <g class="lagarto-cauda-3 pedaco-presa" data-pedaco="5" style="transform-origin:90px 148px">
            <path d="M87.5 148 L90 174 L92.5 148 Z" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>
          </g>
        </g>
      </g>

      <!-- Tronco escamado em 3 porções contínuas (pedaços 1, 2 e 3) -->
      <g class="pedaco-presa" data-pedaco="3" style="transform-origin:90px 92px">
        <path d="M79 80 C80 91 83 100 90 104 C97 100 100 91 101 80 Q90 84 79 80 Z" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M90 82 L90 100" stroke="var(--aranha-acento)" stroke-width="2.0" stroke-linecap="round"/>
        <path d="M83 87 L90 92 L97 87" fill="none" stroke="var(--aranha-acento)" stroke-width="1.55" stroke-linecap="round" opacity="0.82"/>
      </g>
      <g class="pedaco-presa" data-pedaco="2" style="transform-origin:90px 72px">
        <path d="M78 60 C77 69 78 76 79 82 Q90 86 101 82 C102 76 103 69 102 60 Q90 64 78 60 Z" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M90 62 L90 83" stroke="var(--aranha-acento)" stroke-width="2.0" stroke-linecap="round"/>
        <path d="M81 66 L90 71 L99 66 M81 76 L90 81 L99 76" fill="none" stroke="var(--aranha-acento)" stroke-width="1.55" stroke-linecap="round" opacity="0.82"/>
      </g>
      <g class="pedaco-presa" data-pedaco="1" style="transform-origin:90px 52px">
        <path d="M90 42 C100 44 103 53 102 62 Q90 66 78 62 C77 53 80 44 90 42 Z" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M90 46 L90 63" stroke="var(--aranha-acento)" stroke-width="2.0" stroke-linecap="round"/>
        <path d="M82 54 L90 59 L98 54" fill="none" stroke="var(--aranha-acento)" stroke-width="1.55" stroke-linecap="round" opacity="0.82"/>
      </g>

      <!-- Cabeça triangular + língua bífida (pedaço 0) -->
      <g class="lagarto-cabeca pedaco-presa" data-pedaco="0" style="transform-origin:90px 36px">
        <g class="lagarto-lingua" style="transform-origin:90px 16px" opacity="0">
          <path d="M90 16 L90 8 L87 4 M90 8 L93 4" fill="none" stroke="var(--aranha-acento)" stroke-width="1.7" stroke-linecap="round"/>
        </g>
        <path d="M90 15 C97 19 101 31 98 42 Q90 46 82 42 C79 31 83 19 90 15 Z" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>
        <path d="M86 30 L90 36 L94 30" fill="none" stroke="var(--aranha-acento)" stroke-width="1.4" stroke-linecap="round"/>
        <circle cx="83.5" cy="27.5" r="2.7" fill="currentColor"/>
        <circle cx="96.5" cy="27.5" r="2.7" fill="currentColor"/>
        <circle cx="83.2" cy="26.8" r="0.95" fill="var(--aranha-brilho-olho)"/>
        <circle cx="96.8" cy="26.8" r="0.95" fill="var(--aranha-brilho-olho)"/>
      </g>
      <g class="presa-casulo-seda" opacity="0"></g>
    </svg>
  `;
}

function svgLagarta() {
  // Lagarta Gigante (Mandarová / Sphingidae) — 7 segmentos carnudos sobrepostos com coluna flexível em curva,
  // patinhas torácicas articuladas, pseudópodes abdominais com ventosas, espiráculos e chifrinho caudal móvel
  const segs = [
    { y: 44, rx: 14.8, ry: 11.8, idx: 0, patas: "torax" },
    { y: 61, rx: 16.8, ry: 12.8, idx: 1, patas: "torax" },
    { y: 79, rx: 18.4, ry: 13.4, idx: 2, patas: "pseudo" },
    { y: 97, rx: 18.8, ry: 13.5, idx: 3, patas: "pseudo" },
    { y: 115, rx: 17.8, ry: 13.0, idx: 4, patas: "pseudo" },
    { y: 132, rx: 16.0, ry: 12.2, idx: 5, patas: "pseudo" },
    { y: 147, rx: 13.4, ry: 11.0, idx: 6, patas: "cauda" }
  ];
  // Renderiza de trás para frente (6 -> 0) para que cada anel anterior se sobreponha organicamente ao seguinte
  const segsSvg = segs
    .slice()
    .reverse()
    .map((s) => {
      const pExtra =
        s.patas === "torax"
          ? `<path class="lagarta-pata-esq" d="M${90 - s.rx + 1} ${s.y - 1} L${90 - s.rx - 6} ${s.y - 5} L${90 - s.rx - 8.5} ${s.y - 2}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>` +
            `<path class="lagarta-pata-dir" d="M${90 + s.rx - 1} ${s.y - 1} L${90 + s.rx + 6} ${s.y - 5} L${90 + s.rx + 8.5} ${s.y - 2}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>`
          : s.patas === "pseudo"
            ? `<ellipse class="lagarta-pata-esq" cx="${90 - s.rx - 2.0}" cy="${s.y + 1}" rx="3.8" ry="2.8" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="1.8"/>` +
              `<ellipse class="lagarta-pata-dir" cx="${90 + s.rx + 2.0}" cy="${s.y + 1}" rx="3.8" ry="2.8" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="1.8"/>`
            : `<path class="lagarta-chifre-cauda" d="M90 ${s.y + 6} Q95 ${s.y + 17} 89.5 ${s.y + 26}" fill="none" stroke="var(--aranha-acento)" stroke-width="3.3" stroke-linecap="round"/>`;
      return `
      <g class="lagarta-seg pedaco-presa" data-seg="${s.idx}" data-pedaco="${s.idx}" style="transform-origin:90px ${s.y}px">
        ${pExtra}
        <ellipse cx="90" cy="${s.y}" rx="${s.rx}" ry="${s.ry}" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.4"/>
        <path d="M${(90 - s.rx * 0.68).toFixed(1)} ${(s.y - s.ry * 0.36).toFixed(1)} Q90 ${(s.y - s.ry * 0.62).toFixed(1)} ${(90 + s.rx * 0.68).toFixed(1)} ${(s.y - s.ry * 0.36).toFixed(1)}" fill="none" stroke="currentColor" stroke-width="0.95" opacity="0.32" stroke-linecap="round"/>
        <path d="M${90 - s.rx + 4} ${s.y + 3} L${90 - 3.5} ${s.y - 5.5} M${90 + s.rx - 4} ${s.y + 3} L${90 + 3.5} ${s.y - 5.5}" stroke="var(--aranha-acento)" stroke-width="2.0" stroke-linecap="round" opacity="0.9"/>
        <circle cx="${90 - s.rx + 5.2}" cy="${s.y + 1}" r="1.65" fill="currentColor" opacity="0.82"/>
        <circle cx="${90 + s.rx - 5.2}" cy="${s.y + 1}" r="1.65" fill="currentColor" opacity="0.82"/>
      </g>
    `;
    })
    .join("");

  return `
    <svg viewBox="0 0 180 180" class="presa-svg presa-lagarta" aria-hidden="true">
      ${segsSvg}
      <g class="lagarta-cabeca pedaco-presa" data-pedaco="0" style="transform-origin:90px 30px">
        <path class="lagarta-mandibula-esq" d="M84 21 Q80 14 77 11 M86 20 L83 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        <path class="lagarta-mandibula-dir" d="M96 21 Q100 14 103 11 M94 20 L97 14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
        <ellipse cx="90" cy="29" rx="12.5" ry="10.8" fill="var(--aranha-corpo)" stroke="currentColor" stroke-width="2.5"/>
        <path d="M90 19 L90 26 M85 27 Q90 32 95 27" fill="none" stroke="var(--aranha-acento)" stroke-width="1.65" stroke-linecap="round"/>
        <circle cx="84.2" cy="24.5" r="2.0" fill="currentColor"/>
        <circle cx="95.8" cy="24.5" r="2.0" fill="currentColor"/>
        <circle cx="83.8" cy="24.0" r="0.7" fill="var(--aranha-brilho-olho)"/>
        <circle cx="95.4" cy="24.0" r="0.7" fill="var(--aranha-brilho-olho)"/>
      </g>
      <g class="presa-casulo-seda" opacity="0"></g>
    </svg>
  `;
}
function gerarCerdasSegmentoGolias(x1, y1, x2, y2, comp, passos, seed, baseOff = 4.2) {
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

export const SPIDER_SVG_GENERATORS = {
  nandu: svgNanduobyete,
  papa_moscas: svgPapaMoscas,
  aranha_joro: svgAranhaJoro,
  aranha_pavao: svgAranhaPavao,
  filhote: svgFilhote,
  tarantula_golias: svgTarantulaGolias,
  tecela_canto: svgTecelaCanto
};

export const PREY_SVG_GENERATORS = {
  mosca: svgMosca,
  mosquito: svgMosquito,
  barata: svgBarata,
  lagartinho: svgLagartinho,
  lagarta: svgLagarta
};

export { gerarCerdasSegmentoGolias };
