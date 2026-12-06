// ==========================================================================
// PONTO & TRAMA (ÑANDUOBYETÉ) — ECOSSISTEMA VIVO DO ATELIÊ (MOTOR v4)
// - 7 espécies vetoriais com articulação INDIVIDUAL das 8 patas, incluindo:
//     * Tarântula Golias 2.0 (146 px, viewBox 180×180, cerdas em 2 camadas,
//       quelíceras articuladas que abrem no bote/defesa, fóvea e fiandeiras)
//     * Aranha Tecelã de Canto (Argiope) ancorada nas teias reais dos cantos
// - 5 presas vivas animadas (Mosca, Mosquito, Barata, Lagartinho, Lagarta)
// - Escala de Raridade em 4 níveis:
//     1. Comum (64%): passeio normal de aranhas
//     2. Incomum (22%): mosca / mosquito e caçadas das aranhas menores
//     3. Raro (10%): barata + Tarântula Golias ou encontro entre 2 aranhas
//     4. Muito Raro / Lendário (4%): lagartinho ou lagarta gigante + Golias
// - 7 hábitos de caça biologicamente distintos + interações Aranha ↔ Aranha.
// - 100% offline, 60 FPS GPU-acelerado, 0% CPU em repouso e acessibilidade total.
// ==========================================================================

const AranhasAtelie = (() => {
  // Cache de dimensões da viewport atualizado apenas no resize (evita leituras repetidas em 60 FPS)
  let vpW = (typeof window !== "undefined" && window.innerWidth) || 1200;
  let vpH = (typeof window !== "undefined" && window.innerHeight) || 800;

  const MAX_INSTANCIAS = {
    desligado: 0,
    raro: 1,
    discreto: 1,
    vivo: 2
  };

  const INTERVALOS_MS = {
    raro: [95000, 195000],
    discreto: [38000, 78000],
    vivo: [14000, 30000]
  };

  // Escala progressiva de raridade por modo (caçadas menos frequentes e Golias verdadeiramente lendária!)
  const PROBABILIDADES_EVENTO = {
    raro: {
      lendarioGolias: 0.007, // 0,7% — Golias × Lagartinho / Lagarta Gigante
      raroBarataEncontro: 0.028, // 2,8% — Barata / Encontro (~1,1% Golias × Barata)
      incomumInseto: 0.070, // 7,0% — Mosca / Mosquito (~40% vira caçada)
      chanceCacaInseto: 0.40,
      chanceCacaBarata: 0.40
    },
    discreto: {
      lendarioGolias: 0.012, // 1,2% — Golias × Lagartinho / Lagarta Gigante
      raroBarataEncontro: 0.043, // 4,3% — Barata / Encontro (~2,0% Golias × Barata)
      incomumInseto: 0.115, // 11,5% — Mosca / Mosquito (~45% vira caçada)
      chanceCacaInseto: 0.45,
      chanceCacaBarata: 0.46
    },
    vivo: {
      lendarioGolias: 0.022, // 2,2% — Golias × Lagartinho / Lagarta Gigante
      raroBarataEncontro: 0.073, // 7,3% — Encontro entre aranhas + Golias × Barata
      incomumInseto: 0.145, // 14,5% — Mosca / Mosquito (~55% vira caçada)
      chanceCacaInseto: 0.55,
      chanceCacaBarata: 0.44
    }
  };

  // Helper para criar cada pata recortada em 3 partes anatômicas articuladas via Vec2 + SpiderLeg IK:
  // Parte 1 (Fêmur robusto: ox,oy -> kx,ky) + Junta Patelar (kx,ky) + Parte 2 (Tíbia: kx,ky -> mx,my) + Junta Metatarsal (mx,my) + Parte 3 (Tarso afilado: mx,my -> fx,fy)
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

  const ESPECIES = [
    {
      id: "nandu",
      nome: "Ñanduobyeté (Tecelã Oficial)",
      raridade: "comum",
      pesoSorteio: 1.45,
      tamanho: 75,
      velocidadeBase: 82,
      fatorPassada: 0.19,
      ampPata: 10.5,
      curiosaCursor: true,
      estiloCaca: "nandu_laco",
      presasAlvo: ["mosca", "mosquito"],
      comportamentosPausa: ["banho_completo", "soneca_espreguica", "grooming", "probing", "ancorar_seda"],
      movimentos: ["rapel_fio", "contorno_card", "travessia_curva", "patrulha_borda", "espiadinha"],
      gerarSvg: svgNanduobyete
    },
    {
      id: "papa_moscas",
      nome: "Papa-Moscas Curiosa",
      raridade: "comum",
      pesoSorteio: 1.35,
      tamanho: 55,
      velocidadeBase: 130,
      fatorPassada: 0.27,
      ampPata: 11.5,
      curiosaCursor: true,
      estiloCaca: "papa_salto",
      presasAlvo: ["mosca", "mosquito"],
      comportamentosPausa: ["curiosa", "soneca_espreguica", "grooming", "probing"],
      movimentos: ["saltinhos", "saltinhos", "saltinhos", "contorno_card", "espiadinha", "patrulha_borda"],
      gerarSvg: svgPapaMoscas
    },
    {
      id: "aranha_joro",
      nome: "Aranha-Joro (Trichonephila clavata)",
      raridade: "incomum",
      pesoSorteio: 0.85,
      tamanho: 94,
      velocidadeBase: 56,
      fatorPassada: 0.13,
      ampPata: 9.8,
      rastroSeda: true,
      sedaDourada: true,
      timidaCongela: true,
      podeCamuflarGalhinho: true,
      estiloCaca: "joro_seda_dourada",
      presasAlvo: ["mosquito", "mosca"],
      comportamentosPausa: ["banho_completo", "ancorar_seda", "beliscar_teia", "probing"],
      movimentos: ["patrulha_borda", "contorno_card", "travessia_curva", "rapel_fio"],
      gerarSvg: svgAranhaJoro
    },
    {
      id: "aranha_pavao",
      nome: "Aranha-Pavão (Maratus volans)",
      raridade: "incomum",
      pesoSorteio: 0.82,
      tamanho: 47,
      velocidadeBase: 115,
      fatorPassada: 0.28,
      ampPata: 11.2,
      curiosaCursor: true,
      dancaPavao: true,
      estiloCaca: "papa_salto",
      presasAlvo: ["mosca", "mosquito"],
      comportamentosPausa: ["curiosa", "grooming", "probing"],
      movimentos: ["saltinhos", "saltinhos", "patrulha_borda", "contorno_card", "espiadinha"],
      gerarSvg: svgAranhaPavao
    },
    {
      id: "filhote",
      nome: "Filhote Tecelão",
      raridade: "incomum",
      pesoSorteio: 0.72,
      tamanho: 41,
      velocidadeBase: 68,
      fatorPassada: 0.26,
      ampPata: 10,
      estiloCaca: "filhote_curioso",
      presasAlvo: ["mosquito", "mosca"],
      comportamentosPausa: ["probing", "grooming"],
      movimentos: ["ballooning", "rapel_fio", "patrulha_borda"],
      gerarSvg: svgFilhote
    },
    {
      id: "tarantula_golias",
      nome: "Tarântula Golias (Comedora-de-Pássaros)",
      raridade: "lendaria",
      pesoSorteio: 0.14,
      tamanho: 201,
      velocidadeBase: 26,
      fatorPassada: 0.085,
      ampPata: 8.2,
      posturaDefensiva: true,
      estiloCaca: "golias_emboscada",
      presasAlvo: ["barata", "lagartinho", "lagarta"],
      comportamentosPausa: ["banho_completo", "soneca_espreguica", "escovar_cerdas", "probing"],
      movimentos: ["travessia_curva", "contorno_card", "patrulha_borda", "espiadinha"],
      gerarSvg: svgTarantulaGolias
    },
    {
      id: "tecela_canto",
      nome: "Aranha Tecelã (Guardiã das Teias de Canto)",
      raridade: "comum",
      pesoSorteio: 1.35,
      tamanho: 81,
      velocidadeBase: 54,
      fatorPassada: 0.15,
      ampPata: 9.6,
      guardiaTeia: true,
      rastroSeda: true,
      estiloCaca: "tecela_teia",
      presasAlvo: ["mosquito", "mosca"],
      comportamentosPausa: ["postura_x", "beliscar_teia", "ancorar_seda"],
      movimentos: ["repouso_teia_canto", "repouso_teia_canto", "repouso_teia_canto", "rapel_fio", "patrulha_borda"],
      gerarSvg: svgTecelaCanto
    }
  ];

  // ==========================================================================
  // 2. CATÁLOGO DAS 5 PRESAS VIVAS ANIMADAS
  // ==========================================================================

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

  const PRESAS_CATALOGO = {
    mosca: {
      id: "mosca",
      nome: "Mosca Doméstica",
      porte: "pequeno",
      tamanho: 30,
      velocidadeBase: 145,
      voadora: true,
      gerarSvg: svgMosca
    },
    mosquito: {
      id: "mosquito",
      nome: "Mosquito",
      porte: "pequeno",
      tamanho: 32,
      velocidadeBase: 112,
      voadora: true,
      gerarSvg: svgMosquito
    },
    barata: {
      id: "barata",
      nome: "Barata",
      porte: "medio",
      tamanho: 62,
      velocidadeBase: 92,
      voadora: false,
      gerarSvg: svgBarata
    },
    lagartinho: {
      id: "lagartinho",
      nome: "Lagartinho",
      porte: "gigante",
      tamanho: 163,
      velocidadeBase: 68,
      voadora: false,
      gerarSvg: svgLagartinho
    },
    lagarta: {
      id: "lagarta",
      nome: "Lagarta Gigante",
      porte: "gigante",
      tamanho: 152,
      velocidadeBase: 36,
      voadora: false,
      gerarSvg: svgLagarta
    }
  };

  // ==========================================================================
  // 3. ESTADO DO MOTOR, FÍSICA SUAVE & PONTEIRO
  // ==========================================================================

  let jaInicializado = false;
  let camadaEl = null;
  let modoAtual = "discreto";
  let reagirCursor = true;
  let timerProxima = null;
  let timerProximaTeia = null;
  let proximaTeiaPermitidaEm = 0;
  let rafId = null;
  let ultimoFrameTs = 0;
  let ultimaEspecieId = null;
  let ultimoMovimento = null;
  let contadorInstancia = 0;
  let cursorAtual = { x: -9999, y: -9999, vx: 0, vy: 0, speed: 0, lastTs: 0, ativo: false, ultimoMovX: -9999, ultimoMovY: -9999, paradoTempo: 0 };
  let scrollImpulso = 0;
  let habitatScanner = null;
  let domPhysics = null;
  let ultimoCliqueBancada = { x: -9999, y: -9999, ts: 0 };

  function garantirSubsistemaCognitivo() {
    if (!habitatScanner && typeof UIScanner !== "undefined") {
      habitatScanner = new UIScanner();
      habitatScanner.start();
    }
    if (!domPhysics && typeof DOMPhysicsBridge !== "undefined") {
      domPhysics = new DOMPhysicsBridge({
        overlayContainer: camadaEl,
        onSeismicShockwave: (ox, oy, srcUid) => {
          for (let i = 0; i < ativas.length; i++) {
            const a = ativas[i];
            if (!a || a.uid === srcUid || a.fugindo) continue;
            const d = Math.hypot(a.estado.x - ox, a.estado.y - oy);
            if (d <= 340) {
              if (a.brain) a.brain.onStartle(1.15, false);
              if (a.especie.id !== "tarantula_golias" && !a.caca) {
                const angLonge = (Math.atan2(a.estado.y - oy, a.estado.x - ox) * 180) / Math.PI + 90;
                a._startle = { tipo: a.especie.timidaCongela ? "freeze" : "veer", tempo: a.especie.timidaCongela ? rand(2.2, 4.0) : 0.65, angAlvo: angLonge };
              }
            }
          }
        }
      });
    } else if (domPhysics && camadaEl) {
      domPhysics.setOverlayContainer(camadaEl);
    }
  }

  const MAX_TEIAS_SIMULTANEAS = 1;
  const TEIA_COOLDOWN_MIN_MS = 2 * 60 * 1000;
  const TEIA_COOLDOWN_MAX_MS = 5 * 60 * 1000;

  const ativas = [];
  const presasAtivas = [];
  const efeitosSolo = [];
  const teiasCantoPersistentes = []; // Teias tecidas nos cantos que permanecem após a aranha sair

  function contarTeiasAtivas() {
    let total = teiasCantoPersistentes.length;
    for (let i = 0; i < ativas.length; i++) {
      const a = ativas[i];
      if (a && a.estado && a.estado.tipo === "repouso_teia_canto" && a.estado.temTeiaCanto && !a.estado._teiaPersistenteRef) {
        total++;
      }
    }
    return total;
  }

  function obterCantosOcupados() {
    const ocupados = new Set();
    for (let i = 0; i < teiasCantoPersistentes.length; i++) {
      if (teiasCantoPersistentes[i]?.canto) ocupados.add(teiasCantoPersistentes[i].canto);
    }
    for (let i = 0; i < ativas.length; i++) {
      const st = ativas[i]?.estado;
      if (st && st.tipo === "repouso_teia_canto" && st.temTeiaCanto && st.canto) {
        ocupados.add(st.canto);
      }
    }
    return ocupados;
  }

  function podeCriarNovaTeia(ignorarCooldown = false) {
    if (contarTeiasAtivas() >= MAX_TEIAS_SIMULTANEAS) return false;
    if (!ignorarCooldown && Date.now() < proximaTeiaPermitidaEm) return false;
    return true;
  }

  function cancelarAgendamentoTeia() {
    if (timerProximaTeia) {
      clearTimeout(timerProximaTeia);
      timerProximaTeia = null;
    }
  }

  function agendarProximaTeia(manterHorarioAtual = false) {
    cancelarAgendamentoTeia();
    if (modoAtual === "desligado" || animacoesReduzidasAtivas()) return;
    // Enquanto já houver uma teia na tela, não agenda outra (só conta os 2–5 min após ela ser retirada)
    if (contarTeiasAtivas() >= MAX_TEIAS_SIMULTANEAS) return;

    const agora = Date.now();
    if (!manterHorarioAtual || proximaTeiaPermitidaEm <= agora) {
      proximaTeiaPermitidaEm = agora + Math.round(rand(TEIA_COOLDOWN_MIN_MS, TEIA_COOLDOWN_MAX_MS));
    }

    const espera = Math.max(1000, proximaTeiaPermitidaEm - agora);
    timerProximaTeia = setTimeout(() => {
      timerProximaTeia = null;
      if (!document.hidden && modoAtual !== "desligado" && !animacoesReduzidasAtivas()) {
        if (contarTeiasAtivas() < MAX_TEIAS_SIMULTANEAS) {
          if (emZonaDeFocoProtegida()) {
            proximaTeiaPermitidaEm = Date.now() + Math.round(rand(8000, 15000));
            agendarProximaTeia(true);
            return;
          }
          const sp = gerarAranha("tecela_canto", "repouso_teia_canto", false);
          if (!sp) {
            proximaTeiaPermitidaEm = Date.now() + Math.round(rand(8000, 15000));
            agendarProximaTeia(true);
            return;
          }
          return;
        }
        return;
      }
      agendarProximaTeia(false);
    }, espera);
  }

  function marcarTeiaRetirada() {
    proximaTeiaPermitidaEm = Date.now() + Math.round(rand(TEIA_COOLDOWN_MIN_MS, TEIA_COOLDOWN_MAX_MS));
    if (modoAtual !== "desligado" && !animacoesReduzidasAtivas() && !document.hidden) {
      agendarProximaTeia(true);
    }
  }

  function removerTeiaPersistente(web, agendarCooldown = true) {
    if (!web) return;
    if (web.svg && web.svg.parentNode) web.svg.parentNode.removeChild(web.svg);
    const idx = teiasCantoPersistentes.indexOf(web);
    if (idx !== -1) teiasCantoPersistentes.splice(idx, 1);
    if (idx !== -1 && agendarCooldown && contarTeiasAtivas() === 0) {
      marcarTeiaRetirada();
    }
  }

  function registrarTeiaPersistente(inst, st) {
    if (!inst || !inst.fioSvg || !inst.fioPath || !st.teiaPropria || st._teiaPersistenteRef) return st._teiaPersistenteRef;
    // Substitui teia antiga no mesmo canto se já existir
    for (let i = teiasCantoPersistentes.length - 1; i >= 0; i--) {
      if (teiasCantoPersistentes[i].canto === st.canto) {
        removerTeiaPersistente(teiasCantoPersistentes[i], false);
      }
    }
    // Mantém no máximo 1 teia persistente simultânea na tela
    while (teiasCantoPersistentes.length >= MAX_TEIAS_SIMULTANEAS) {
      removerTeiaPersistente(teiasCantoPersistentes[0], false);
    }
    const web = {
      canto: st.canto,
      vx: st.vx,
      vy: st.vy,
      px: st.px,
      py: st.py,
      raioTeia: st.raioTeia,
      anguloRepouso: st.anguloRepouso,
      svg: inst.fioSvg,
      path: inst.fioPath,
      estabPath: inst.estabPath,
      progressoSeda: 1,
      webVibAmp: 0,
      webVibVel: 0,
      tempo: 0,
      presaPresa: null,
      dona: null,
      consumindo: false,
      _lastD: "",
      _lastEstabD: ""
    };
    st._teiaPersistenteRef = web;
    teiasCantoPersistentes.push(web);
    return web;
  }

  function renderizarTeiaPersistente(web, dt) {
    if (!web || !web.path) return;
    web.tempo += dt;
    const opSeda = Math.max(0, Math.min(1, web.progressoSeda));
    if (web.svg) web.svg.style.opacity = (0.48 * opSeda).toFixed(3);

    const springK = 240;
    const damping = 7.2;
    web.webVibVel += (-springK * web.webVibAmp - damping * web.webVibVel) * dt;
    web.webVibAmp = Math.max(-13, Math.min(13, web.webVibAmp + web.webVibVel * dt));

    const dx = web.px - web.vx;
    const dy = web.py - web.vy;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;
    const vib = web.webVibAmp;

    const r = web.raioTeia;
    const sgnX = web.canto === "top-right" || web.canto === "bottom-right" ? -1 : 1;
    const sgnY = web.canto === "bottom-left" || web.canto === "bottom-right" ? -1 : 1;
    const angs = [0.06, 0.28, 0.52, 0.78, 1.05, 1.30, 1.51];
    const radiaisVisiveis = opSeda > 0.02 ? Math.max(1, Math.ceil(Math.min(1, opSeda / 0.48) * angs.length)) : 0;

    let dTeia = "";
    for (let i = 0; i < radiaisVisiveis; i++) {
      const ang = angs[i];
      const fracR = i === radiaisVisiveis - 1 && opSeda < 0.48 ? Math.min(1, (opSeda / 0.48) * angs.length - i) : 1;
      const ex = web.vx + sgnX * Math.cos(ang) * r * fracR;
      const ey = web.vy + sgnY * Math.sin(ang) * r * fracR;
      const vibFio = vib * (0.45 + 0.55 * Math.sin(i * 1.1 + web.tempo * 6));
      const mx = (web.vx + ex) * 0.5 + nx * vibFio * 0.45;
      const my = (web.vy + ey) * 0.5 + ny * vibFio * 0.45;
      dTeia += `M ${web.vx.toFixed(1)} ${web.vy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)} `;
    }

    const aneis = [0.20, 0.36, 0.52, 0.68, 0.84, 0.96];
    const progEspiral = Math.max(0, (opSeda - 0.42) / 0.58);
    const aneisVisiveis = Math.floor(progEspiral * aneis.length);
    for (let j = 0; j < aneisVisiveis; j++) {
      const f = aneis[j];
      const rr = r * f;
      const sag = 0.66 + vib * 0.008 * f;
      dTeia += `M ${(web.vx + sgnX * rr).toFixed(1)} ${(web.vy + sgnY * 2).toFixed(1)} Q ${(web.vx + sgnX * rr * sag + nx * vib * 0.72 * f).toFixed(1)} ${(web.vy + sgnY * rr * sag + ny * vib * 0.72 * f).toFixed(1)} ${(web.vx + sgnX * 2).toFixed(1)} ${(web.vy + sgnY * rr).toFixed(1)} `;
    }

    if (dTeia !== web._lastD) {
      web._lastD = dTeia;
      web.path.setAttribute("d", dTeia);
    }

    if (web.estabPath) {
      const passos = Math.floor(opSeda * 7);
      let dZ = "";
      if (passos >= 2) {
        const ampZ = 4.6;
        const compZ = 34;
        const xIni = web.px - ux * (compZ * 0.5);
        const yIni = web.py - uy * (compZ * 0.5);
        dZ = `M ${xIni.toFixed(1)} ${yIni.toFixed(1)}`;
        for (let k = 1; k <= passos; k++) {
          const frac = k / 7;
          const lado = k % 2 === 0 ? -1 : 1;
          dZ += ` L ${(xIni + ux * (compZ * frac) + nx * (lado * ampZ + vib * 0.65)).toFixed(1)} ${(yIni + uy * (compZ * frac) + ny * (lado * ampZ + vib * 0.65)).toFixed(1)}`;
        }
      }
      if (dZ !== web._lastEstabD) {
        web._lastEstabD = dZ;
        web.estabPath.setAttribute("d", dZ);
      }
    }
  }

  function atualizarTeiasPersistentes(dt) {
    for (let i = teiasCantoPersistentes.length - 1; i >= 0; i--) {
      const web = teiasCantoPersistentes[i];
      if (!web) continue;
      if (web.presaPresa && !presasAtivas.includes(web.presaPresa)) {
        web.presaPresa = null;
      }

      // Verifica se alguma presa voadora (mosca ou mosquito) caiu na teia persistente!
      if (!web.presaPresa && !web.consumindo && web.progressoSeda > 0.6) {
        for (let pIdx = 0; pIdx < presasAtivas.length; pIdx++) {
          const pr = presasAtivas[pIdx];
          if (!pr || !pr.def.voadora) continue;
          if (pr.modo === "capturada" || pr.modo === "presa_na_teia_persistente") continue;
          const dCanto = Math.hypot(pr.x - web.vx, pr.y - web.vy);
          if (dCanto <= web.raioTeia * 0.94) {
            if (pr.cacador && pr.cacador !== web.dona && pr.cacador.caca && pr.cacador.caca.presa === pr) {
              limparFioCaca(pr.cacador);
              pr.cacador.caca = null;
            }
            // Presa enroscada! Passa a se debater na teia e chama a Aranha Tecelã!
            pr.modo = "presa_na_teia_persistente";
            pr.teiaPresa = web;
            pr.anchorX = pr.x;
            pr.anchorY = pr.y;
            pr.cacador = null;
            web.presaPresa = pr;
            web.webVibVel += 220;

            // Se a dona já não estiver cuidando desta teia, entra de fora do canto para vir embalar e comer!
            if (!web.dona || !ativas.includes(web.dona)) {
              const aranha = gerarAranha("tecela_canto", "travessia_curva", true);
              if (aranha) {
                const ehDirW = web.canto === "top-right" || web.canto === "bottom-right";
                const ehInfW = web.canto === "bottom-left" || web.canto === "bottom-right";
                const offFora = Math.max(48, Math.round(aranha.tamPx * 1.15));
                aranha.estado.x = ehDirW ? vpW + offFora : -offFora;
                aranha.estado.y = ehInfW ? vpH + offFora : -offFora;
                aranha.estado.angulo = (Math.atan2(pr.y - aranha.estado.y, pr.x - aranha.estado.x) * 180) / Math.PI + 90;
                aranha.estado.anguloAlvo = aranha.estado.angulo;
                if (aranha.wrap) {
                  const meiaRet = aranha.tamPx / 2;
                  aranha.wrap.style.transform = `translate3d(${(aranha.estado.x - meiaRet).toFixed(2)}px, ${(aranha.estado.y - meiaRet).toFixed(2)}px, 0) rotate(${aranha.estado.angulo.toFixed(2)}deg)`;
                }
                aranha.acaoEspecial = {
                  tipo: "cacar_na_teia_canto",
                  web,
                  presa: pr,
                  fase: "correndo_presa",
                  tempo: 0
                };
                web.dona = aranha;
                pr.cacador = aranha;
              }
            } else {
              // Dona ainda está na teia em vigília/repouso: assume imediatamente a caçada!
              const dona = web.dona;
              if (!dona.acaoEspecial || dona.acaoEspecial.tipo !== "cacar_na_teia_canto") {
                if (dona.caca) {
                  limparFioCaca(dona);
                  dona.caca = null;
                }
                dona.interacao = null;
                dona.fugindo = false;
                dona.fugaAlvo = null;
                if (dona.fioSvg === web.svg) {
                  dona.fioSvg = null;
                  dona.fioPath = null;
                  dona.estabPath = null;
                }
                dona.acaoEspecial = {
                  tipo: "cacar_na_teia_canto",
                  web,
                  presa: pr,
                  fase: "correndo_presa",
                  tempo: 0
                };
                pr.cacador = dona;
              }
            }
            break;
          }
        }
      }

      // Renderiza vibração elástica / progresso de consumo da teia (se não estiver sendo desenhada pela dona em repouso_teia_canto)
      const donaTecendo =
        web.dona &&
        ativas.includes(web.dona) &&
        web.dona.estado &&
        web.dona.estado.tipo === "repouso_teia_canto" &&
        (!web.dona.acaoEspecial || web.dona.acaoEspecial.tipo !== "cacar_na_teia_canto") &&
        Boolean(web.dona.fioPath);
      if (!donaTecendo) {
        renderizarTeiaPersistente(web, dt);
      }
    }
  }

  function animacoesReduzidasAtivas() {
    if (document.documentElement?.getAttribute("data-reduzir-animacoes") === "true") return true;
    if (typeof window !== "undefined" && window.matchMedia) {
      try {
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
      } catch {
        // ignora
      }
    }
    return false;
  }

  function emZonaDeFocoProtegida() {
    if (document.hidden) return true;
    const telaToda = document.getElementById("overlay-contador-tela-toda");
    if (telaToda && telaToda.style.display === "flex") return true;
    const buscaGlobal = document.getElementById("modal-busca-global");
    if (buscaGlobal && buscaGlobal.style.display === "flex") return true;
    const modais = document.querySelectorAll(
      ".modal-overlay-fio, .modal-overlay-cfg, .modal-overlay-proj, .modal-overlay-banco"
    );
    for (let i = 0; i < modais.length; i++) {
      const st = modais[i].style.display;
      if (st === "flex" || st === "block") return true;
    }
    return false;
  }

  function obterEscalaTela() {
    return window.innerWidth <= 768 ? 0.78 : 1;
  }

  function garantirCamada() {
    if (camadaEl && document.body.contains(camadaEl)) {
      garantirSubsistemaCognitivo();
      return camadaEl;
    }
    camadaEl = document.getElementById("camada-aranhas-atelie");
    if (!camadaEl) {
      camadaEl = document.createElement("div");
      camadaEl.id = "camada-aranhas-atelie";
      camadaEl.className = "camada-aranhas-atelie";
      camadaEl.setAttribute("aria-hidden", "true");
      document.body.appendChild(camadaEl);
    }
    garantirSubsistemaCognitivo();
    return camadaEl;
  }

  function rand(min, max) {
    return min + Math.random() * (max - min);
  }

  function lerp(a, b, f) {
    const aa = Number.isFinite(a) ? a : 0;
    const bb = Number.isFinite(b) ? b : aa;
    const ff = Number.isFinite(f) ? f : 0;
    return aa + (bb - aa) * ff;
  }

  function lerpAngulo(atual, alvo, f) {
    const at = Number.isFinite(atual) ? atual : 0;
    const al = Number.isFinite(alvo) ? alvo : at;
    const ff = Number.isFinite(f) ? Math.max(0, Math.min(1, f)) : 0;
    const diff = ((al - at + 540) % 360) - 180;
    return at + diff * ff;
  }

  function pontoBezierCubica(t, p0, p1, p2, p3) {
    const u = 1 - t;
    const tt = t * t;
    const uu = u * u;
    return {
      x: uu * u * p0.x + 3 * uu * t * p1.x + 3 * u * tt * p2.x + tt * t * p3.x,
      y: uu * u * p0.y + 3 * uu * t * p1.y + 3 * u * tt * p2.y + tt * t * p3.y
    };
  }

  function derivadaBezierCubica(t, p0, p1, p2, p3) {
    const u = 1 - t;
    return {
      x: 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x),
      y: 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y)
    };
  }

  function bordaMaisProxima(x, y, margem) {
    const W = vpW;
    const H = vpH;
    const m = Math.max(60, margem || 80);
    const cx = Math.max(24, Math.min(W - 24, x));
    const cy = Math.max(24, Math.min(H - 24, y));
    return [
      { d: Math.max(0, x), x: -m, y: cy },
      { d: Math.max(0, W - x), x: W + m, y: cy },
      { d: Math.max(0, y), x: cx, y: -m },
      { d: Math.max(0, H - y), x: cx, y: H + m }
    ].sort((a, b) => a.d - b.d)[0];
  }

  function estaForaDaTela(x, y, tamPx) {
    const W = vpW;
    const H = vpH;
    const margem = Math.max(28, (tamPx || 50) * 0.68);
    return x < -margem || x > W + margem || y < -margem || y > H + margem;
  }

  function garantirOrigemForaDaTela(x, y, refX, refY, margem) {
    const W = window.innerWidth || vpW || 1200;
    const H = window.innerHeight || vpH || 800;
    const m = Math.max(48, margem || 72);
    if (x != null && y != null && (x <= -28 || x >= W + 28 || y <= -28 || y >= H + 28)) {
      return { x, y };
    }
    const rx = isFinite(refX) ? refX : (isFinite(x) ? x : W * 0.5);
    const ry = isFinite(refY) ? refY : (isFinite(y) ? y : H * 0.5);
    const b = bordaMaisProxima(rx, ry, m);
    return { x: b.x, y: b.y };
  }

  // Garante transição suave e contínua da posição atual (st.x, st.y) até fora da borda mais próxima
  function encaminharParaSaidaBorda(inst, velMult = 1.0, pausaInicial = 0) {
    if (!inst || !inst.estado) return;
    const st = inst.estado;
    if (inst.wrap) {
      inst.wrap.classList.remove("exibindo-cortejo");
      inst.wrap.style.zIndex = "";
    }
    if (inst.fioSvg && inst.fioSvg.parentNode) {
      inst.fioSvg.parentNode.removeChild(inst.fioSvg);
      inst.fioSvg = null;
      inst.fioPath = null;
      inst.estabPath = null;
    }
    const saida = bordaMaisProxima(st.x, st.y, Math.max(92, inst.tamPx * 1.65));
    const dist = Math.max(40, Math.hypot(saida.x - st.x, saida.y - st.y));
    const mult = Math.max(0.7, velMult || 1.0);

    inst.fugindo = false;
    inst.fugaAlvo = null;
    st.tipo = "travessia_curva";
    st.temFio = false;
    st.temTeiaCanto = false;
    st.temFioVento = false;
    st.elAlvo = null;
    st.saindoParaBorda = true;
    st.rotaGuiada = true;
    st.p0 = { x: st.x, y: st.y };
    st.p1 = { x: lerp(st.x, saida.x, 0.35), y: lerp(st.y, saida.y, 0.35) };
    st.p2 = { x: lerp(st.x, saida.x, 0.7), y: lerp(st.y, saida.y, 0.7) };
    st.p3 = { x: saida.x, y: saida.y };
    st.t = 0;
    st.velEscalar = Math.max(0.55, mult);
    st.pausaFeita = true;
    st.pausasTato = [];
    st.pausaRestante = Math.max(0, pausaInicial || 0);
    st.faseSalto = "andando";
    st.duracao = Math.max(1.5, dist / (inst.especie.velocidadeBase * mult));
  }

  function criarRastroPonto(x, y, ehAncora = false) {
    if (!camadaEl) return;
    const dot = document.createElement("span");
    dot.className = ehAncora ? "aranha-ancora-seda" : "aranha-rastro-seda";
    dot.style.left = `${x.toFixed(1)}px`;
    dot.style.top = `${y.toFixed(1)}px`;
    camadaEl.appendChild(dot);
    setTimeout(() => {
      if (dot.parentNode) dot.parentNode.removeChild(dot);
    }, ehAncora ? 3400 : 2600);
  }

  // Ondas circulares de vibração desativadas (apareciam como "onda de toque" na tela).
  function criarOndaVibracao() {}

  // Micro-gotículas enzimáticas / farelos ao mastigar cada pedaço da Lagarta ou Lagartinho
  function criarParticulasMordida(x, y) {
    if (!camadaEl) return;
    for (let k = 0; k < 5; k++) {
      const pt = document.createElement("span");
      pt.className = "particula-mordida-golias";
      const ang = rand(0, Math.PI * 2);
      const dist = rand(10, 26);
      pt.style.left = `${x.toFixed(1)}px`;
      pt.style.top = `${y.toFixed(1)}px`;
      pt.style.setProperty("--mx", `${(Math.cos(ang) * dist).toFixed(1)}px`);
      pt.style.setProperty("--my", `${(Math.sin(ang) * dist).toFixed(1)}px`);
      camadaEl.appendChild(pt);
      setTimeout(() => {
        if (pt.parentNode) pt.parentNode.removeChild(pt);
      }, 760);
    }
  }

  function registrarEfeitoSolo(el, duracaoMs = 7000) {
    if (!el) return;
    efeitosSolo.push(el);
    setTimeout(() => {
      el.classList.add("desvanecendo");
      setTimeout(() => {
        if (el.parentNode) el.parentNode.removeChild(el);
        const idx = efeitosSolo.indexOf(el);
        if (idx !== -1) efeitosSolo.splice(idx, 1);
      }, 900);
    }, duracaoMs);
  }

  // Tapete circular de seda tecido pela Tarântula Golias durante a "Dança da Seda"
  function criarTapeteSedaGolias(x, y) {
    const wrap = document.createElement("div");
    wrap.className = "tapete-seda-golias";
    wrap.style.left = `${x.toFixed(1)}px`;
    wrap.style.top = `${y.toFixed(1)}px`;
    wrap.innerHTML = `
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <g fill="none" stroke="currentColor" stroke-linecap="round">
          <ellipse cx="60" cy="60" rx="48" ry="44" stroke-width="1.05" opacity="0.42"/>
          <path d="M60 60 C68 56 72 66 64 72 C52 78 44 64 52 50 C62 36 82 44 82 62 C82 82 56 90 42 76 C28 62 36 34 58 28 C82 22 98 46 92 70" stroke-width="1.35" opacity="0.72"/>
          <path d="M22 52 Q60 44 98 56 M24 70 Q60 76 96 66 M48 22 Q58 60 50 98 M72 22 Q64 60 74 96" stroke-width="0.9" opacity="0.45"/>
        </g>
      </svg>
    `;
    garantirCamada().appendChild(wrap);
    return wrap;
  }

  // Bolus: bolinha seca e amassada de exoesqueleto descartada após digestão externa
  function criarBolusExoesqueleto(x, y) {
    const el = document.createElement("span");
    el.className = "bolus-exoesqueleto";
    el.style.left = `${x.toFixed(1)}px`;
    el.style.top = `${y.toFixed(1)}px`;
    garantirCamada().appendChild(el);
    registrarEfeitoSolo(el, 6200);
    return el;
  }

  // 1. Gota translúcida de orvalho (escorre suavemente de fora da borda superior para dentro)
  function criarGotaOrvalho(x, yIni) {
    const el = document.createElement("div");
    el.className = "gota-orvalho-atelie";
    el.style.left = `${x.toFixed(1)}px`;
    el.style.top = `${yIni.toFixed(1)}px`;
    el.innerHTML = `
      <svg viewBox="0 0 32 32" aria-hidden="true">
        <ellipse cx="16" cy="17" rx="11.5" ry="10" fill="var(--aranha-acento)" fill-opacity="0.28" stroke="currentColor" stroke-width="1.4" stroke-opacity="0.72"/>
        <ellipse cx="12.5" cy="13.5" rx="3.4" ry="2.1" transform="rotate(-26 12.5 13.5)" fill="#ffffff" fill-opacity="0.78"/>
        <circle cx="20.5" cy="20.5" r="1.3" fill="#ffffff" fill-opacity="0.45"/>
      </svg>
    `;
    garantirCamada().appendChild(el);
    efeitosSolo.push(el);
    return el;
  }

  // 2. Micro-nuvem de pelos urticantes (Tipo III — defesa real da Tarântula Golias!)
  function lancarParticulasUrticantes(x, y, angFrenteDeg) {
    const camada = garantirCamada();
    // Lança em cone para trás/lados do abdômen
    const baseRad = ((angFrenteDeg + 90) * Math.PI) / 180;
    for (let k = 0; k < 14; k++) {
      const p = document.createElement("span");
      p.className = "particula-urticante";
      const ang = baseRad + rand(-1.05, 1.05);
      const dist = rand(38, 92);
      p.style.left = `${x.toFixed(1)}px`;
      p.style.top = `${y.toFixed(1)}px`;
      p.style.setProperty("--ux", `${(Math.cos(ang) * dist).toFixed(1)}px`);
      p.style.setProperty("--uy", `${(Math.sin(ang) * dist).toFixed(1)}px`);
      p.style.setProperty("--urot", `${Math.round(rand(-140, 140))}deg`);
      camada.appendChild(p);
      setTimeout(() => {
        if (p.parentNode) p.parentNode.removeChild(p);
      }, 1450);
    }
  }

  // 11. Exúvia (casca translúcida vazia deixada na Ecdise / Troca de Exoesqueleto)
  function criarExuviaAranha(inst) {
    const el = document.createElement("div");
    el.className = "exuvia-aranha";
    el.style.width = `${inst.tamPx}px`;
    el.style.height = `${inst.tamPx}px`;
    const meia = inst.tamPx / 2;
    el.style.transform = `translate3d(${(inst.estado.x - meia).toFixed(2)}px, ${(inst.estado.y - meia).toFixed(2)}px, 0) rotate(${inst.estado.angulo.toFixed(2)}deg)`;
    el.innerHTML = inst.especie.gerarSvg();
    garantirCamada().appendChild(el);
    registrarEfeitoSolo(el, 7400);
    return el;
  }

  // 12. Ooteca (casulo esférico prateado de ovos carregado pela Ñanduobyeté Mãe desde fora da tela)
  function criarOotecaSeda(xIni = -120, yIni = -120) {
    const el = document.createElement("div");
    el.className = "ooteca-seda";
    el.style.transform = `translate3d(${(xIni - 12).toFixed(1)}px, ${(yIni - 12).toFixed(1)}px, 0)`;
    el.innerHTML = `
      <svg viewBox="0 0 28 28" aria-hidden="true">
        <circle cx="14" cy="14" r="10.5" fill="var(--aranha-tinta)" fill-opacity="0.82" stroke="var(--aranha-acento)" stroke-width="1.5"/>
        <path d="M6 12 Q14 7 22 12 M5.5 16 Q14 21 22.5 16 M10 5 Q14 14 10 23" fill="none" stroke="var(--aranha-corpo)" stroke-width="0.95" opacity="0.45"/>
        <circle cx="10.5" cy="10" r="2.2" fill="#ffffff" fill-opacity="0.55"/>
      </svg>
    `;
    garantirCamada().appendChild(el);
    efeitosSolo.push(el);
    return el;
  }

  // 9. Descoberta de cards visíveis reais na interface para caminhar pelas bordas (Tigmotaxia)
  function encontrarCardVisivelParaContorno() {
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const seletores = ".home-hero-card, .home-boas-vindas, .pasta-card, .card-fio, .card-amostra, .bloco-precificacao, .card-config, .metrica-card";
    const candidatos = [];
    document.querySelectorAll(seletores).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 130 || r.height < 85) return;
      if (r.left < 18 || r.right > W - 18 || r.top < 24 || r.bottom > H - 24) return;
      const st = window.getComputedStyle(el);
      if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.2) return;
      candidatos.push({ el, rect: r });
    });
    if (candidatos.length === 0) return null;
    return candidatos[Math.floor(Math.random() * candidatos.length)];
  }

  // Distância mínima de um ponto (px, py) até um segmento (x1, y1)-(x2, y2)
  function distPontoSegmento(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1;
    const vy = y2 - y1;
    const l2 = vx * vx + vy * vy;
    if (l2 < 1) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * vx + (py - y1) * vy) / l2));
    return Math.hypot(px - (x1 + t * vx), py - (y1 + t * vy));
  }

  function criarSvgFio(classeExtra = "") {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", classeExtra ? `aranha-fio-dinamico ${classeExtra}` : "aranha-fio-dinamico");
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("fill", "none");
    path.setAttribute("stroke", "currentColor");
    path.setAttribute("stroke-width", "1.35");
    path.setAttribute("stroke-dasharray", "3 3");
    path.setAttribute("stroke-linecap", "round");
    svg.appendChild(path);
    garantirCamada().appendChild(svg);
    return { svg, path };
  }

  // ==========================================================================
  // 4. DETECÇÃO DE TEIAS DE CANTO VISÍVEIS & COREOGRAFIAS DE PASSEIO
  // ==========================================================================

  function calcularAncoraElemento(el, canto, offsetX, offsetY) {
    if (!el || !document.body.contains(el)) return null;
    const rect = el.getBoundingClientRect();
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    if (rect.width < 32 || rect.height < 32) return null;
    if (rect.bottom < 34 || rect.top > H - 34 || rect.right < 34 || rect.left > W - 34) return null;
    const st = window.getComputedStyle(el);
    if (st.display === "none" || st.visibility === "hidden" || parseFloat(st.opacity) < 0.04) return null;

    if (canto === "top-right") {
      const vx = Math.min(W - 2, rect.right);
      const vy = Math.max(2, rect.top);
      return {
        vx,
        vy,
        px: Math.max(46, Math.min(W - 46, vx - offsetX)),
        py: Math.max(46, Math.min(H - 46, vy + offsetY)),
        anguloRepouso: 225,
        raioTeia: Math.max(54, Math.min(130, rect.width * 0.72))
      };
    }
    const vx = Math.max(2, rect.left);
    const vy = Math.max(2, rect.top);
    return {
      vx,
      vy,
      px: Math.max(46, Math.min(W - 46, vx + offsetX)),
      py: Math.max(46, Math.min(H - 46, vy + offsetY)),
      anguloRepouso: 135,
      raioTeia: Math.max(54, Math.min(130, rect.width * 0.72))
    };
  }

  function encontrarTeiasDeCantoVisiveis() {
    // A Aranha Tecelã não nasce mais sobre teias decorativas prontas:
    // ela sempre escolhe um dos 4 cantos reais da tela e tece a própria teia orbicular ao vivo!
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const r = Math.round(rand(128, 172));
    const off = Math.round(r * 0.56);
    const cantos = [
      { el: null, canto: "top-right", vx: W - 2, vy: 2, px: W - off, py: off, anguloRepouso: 225, raioTeia: r, teiaPropria: true },
      { el: null, canto: "top-left", vx: 2, vy: 2, px: off, py: off, anguloRepouso: 135, raioTeia: r, teiaPropria: true },
      { el: null, canto: "bottom-right", vx: W - 2, vy: H - 2, px: W - off, py: H - off, anguloRepouso: 315, raioTeia: r, teiaPropria: true },
      { el: null, canto: "bottom-left", vx: 2, vy: H - 2, px: off, py: H - off, anguloRepouso: 45, raioTeia: r, teiaPropria: true }
    ];
    const ocupados = obterCantosOcupados();
    const livres = cantos.filter((c) => !ocupados.has(c.canto));
    const pool = livres.length > 0 ? livres : cantos;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function criarEstadoCoreografia(tipo, especie, opcoes = {}) {
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const margem = Math.round(especie.tamanho * 1.15);

    if (tipo === "contorno_card") {
      const alvoCard = opcoes.cardAlvo || encontrarCardVisivelParaContorno();
      if (alvoCard) {
        const r = alvoCard.rect;
        const quinas = [
          { x: r.left, y: r.top },
          { x: r.right, y: r.top },
          { x: r.right, y: r.bottom },
          { x: r.left, y: r.bottom }
        ];
        const iniIdx = Math.floor(Math.random() * 4);
        const sentido = Math.random() < 0.5 ? 1 : -1;
        const waypoints = [];
        for (let k = 0; k < 4; k++) {
          waypoints.push(quinas[(iniIdx + k * sentido + 8) % 4]);
        }
        const entrada = bordaMaisProxima(waypoints[0].x, waypoints[0].y, margem);
        const saida = bordaMaisProxima(waypoints[waypoints.length - 1].x, waypoints[waypoints.length - 1].y, margem);
        const rota = [{ x: entrada.x, y: entrada.y }, ...waypoints, { x: saida.x, y: saida.y }];
        const ang0 = (Math.atan2(rota[1].y - rota[0].y, rota[1].x - rota[0].x) * 180) / Math.PI + 90;
        return {
          tipo: "contorno_card",
          elCard: alvoCard.el,
          rota,
          idxAtual: 1,
          x: rota[0].x,
          y: rota[0].y,
          angulo: ang0,
          anguloAlvo: ang0,
          pausaRestante: 0,
          pausaFeita: false
        };
      }
      // Se não há card enquadrado no momento, cai suavemente em patrulha_borda
      tipo = "patrulha_borda";
    }

    if (tipo === "repouso_teia_canto") {
      const ancora = opcoes.ancoraForcada || encontrarTeiasDeCantoVisiveis();
      const ehDirCanto = ancora.canto === "top-right" || ancora.canto === "bottom-right";
      const ehInfCanto = ancora.canto === "bottom-left" || ancora.canto === "bottom-right";
      const xEntradaCanto = ehDirCanto ? W + margem : -margem;
      const yEntradaCanto = ehInfCanto ? H + margem : -margem;
      const angChegada = (Math.atan2(ancora.py - yEntradaCanto, ancora.px - xEntradaCanto) * 180) / Math.PI + 90;
      return {
        tipo,
        elAlvo: ancora.el,
        canto: ancora.canto,
        offsetX: ancora.offsetX || 62,
        offsetY: ancora.offsetY || 58,
        teiaPropria: Boolean(ancora.teiaPropria),
        raioTeia: ancora.raioTeia || 98,
        vx: ancora.vx,
        vy: ancora.vy,
        px: ancora.px,
        py: ancora.py,
        xEntradaCanto,
        yEntradaCanto,
        x: xEntradaCanto,
        y: yEntradaCanto,
        angulo: angChegada,
        anguloAlvo: angChegada,
        anguloRepouso: ancora.anguloRepouso,
        fase: "chegando",
        t: 0,
        tempoFase: 0,
        duracaoReparo: rand(2.3, 3.4),
        duracaoVigilia: rand(8.5, 13.5),
        progressoSeda: 0,
        proximoBelisco: rand(1.8, 3.6),
        beliscoRestante: 0,
        vibracaoRestante: 0,
        cooldownVibracao: 0,
        temTeiaCanto: true
      };
    }

    if (tipo === "rapel_fio") {
      const xBase = opcoes.xBase != null ? opcoes.xBase : rand(Math.max(100, W * 0.16), Math.max(180, W - 90));
      const profundidade = rand(Math.min(140, H * 0.24), Math.min(320, H * 0.46));
      return {
        tipo,
        xBase,
        x: xBase,
        y: -margem,
        profundidade,
        fase: "descendo",
        tempoFase: 0,
        duracaoInspecao: rand(2.6, 4.4),
        angulo: 180,
        anguloAlvo: 180,
        balancoTempo: rand(0, 6),
        temFio: true,
        fioX: xBase,
        velEscalar: 0.2
      };
    }

    if (tipo === "espiadinha") {
      const lados = ["direita", "esquerda", "topo"];
      const lado = lados[Math.floor(Math.random() * lados.length)];
      const margemFora = Math.max(82, Math.round(especie.tamanho * 1.45));
      let xFora, yFora, xEspia, yEspia, angulo;
      if (lado === "direita") {
        const y = rand(H * 0.18, H * 0.78);
        xFora = W + margemFora;
        xEspia = W - especie.tamanho * 0.42;
        yFora = yEspia = y;
        angulo = -90;
      } else if (lado === "esquerda") {
        const y = rand(H * 0.18, H * 0.78);
        xFora = -margemFora;
        xEspia = especie.tamanho * 0.42;
        yFora = yEspia = y;
        angulo = 90;
      } else {
        const x = rand(W * 0.2, W * 0.85);
        xFora = xEspia = x;
        yFora = -margemFora;
        yEspia = especie.tamanho * 0.42;
        angulo = 180;
      }
      return {
        tipo,
        fase: "entrando",
        t: 0,
        tempoPausa: 0,
        duracaoPausa: rand(1.6, 2.5),
        xFora,
        yFora,
        xEspia,
        yEspia,
        origemSaidaX: xEspia,
        origemSaidaY: yEspia,
        x: xFora,
        y: yFora,
        angulo,
        anguloAlvo: angulo,
        anguloBase: angulo
      };
    }

    if (tipo === "danca_pavao") {
      const noTopo = Math.random() < 0.45;
      const yFaixa = noTopo ? rand(56, 86) : H - rand(28, 56);
      const esqParaDir = Math.random() < 0.5;
      const xInicio = esqParaDir ? -margem : W + margem;
      const xFim = esqParaDir ? W + margem : -margem;
      const ang = esqParaDir ? 90 : -90;
      return {
        tipo,
        x: xInicio,
        y: yFaixa,
        xInicio,
        xFim,
        yBase: yFaixa,
        dir: esqParaDir ? 1 : -1,
        angulo: ang,
        anguloAlvo: ang,
        velEscalar: 0,
        pausaRestante: 0,
        tempoAtePausa: rand(2.0, 3.6)
      };
    }

    if (tipo === "ballooning") {
      const esqParaDir = Math.random() < 0.6;
      const x0 = esqParaDir ? -margem : W + margem;
      const x1 = esqParaDir ? W + margem : -margem;
      const y0 = rand(H * 0.1, H * 0.4);
      const y1 = rand(H * 0.28, H * 0.72);
      const ang = esqParaDir ? 26 : -26;
      return {
        tipo,
        t: 0,
        duracao: rand(12, 17),
        x0,
        x1,
        y0,
        y1,
        ampOnda: rand(20, 42),
        freqOnda: rand(2.0, 3.4),
        x: x0,
        y: y0,
        angulo: ang,
        anguloAlvo: ang,
        temFioVento: true
      };
    }

    if (tipo === "patrulha_borda") {
      const bordas = ["topo", "base", "direita"];
      const borda = bordas[Math.floor(Math.random() * bordas.length)];
      let p0, p1, p2, p3;
      // Curvas orgânicas em S (mudanças de rumo de 15°–35°, nunca em linha reta rígida!)
      const sinalS = Math.random() < 0.5 ? 1 : -1;
      if (borda === "topo") {
        const y = rand(58, 92);
        const dir = Math.random() < 0.5;
        p0 = { x: dir ? -margem : W + margem, y };
        p3 = { x: dir ? W + margem : -margem, y: y + rand(-18, 28) };
        p1 = { x: W * (dir ? 0.30 : 0.70), y: y + sinalS * rand(32, 68) };
        p2 = { x: W * (dir ? 0.70 : 0.30), y: y - sinalS * rand(22, 54) };
      } else if (borda === "base") {
        const y = H - rand(44, 78);
        const dir = Math.random() < 0.5;
        p0 = { x: dir ? -margem : W + margem, y };
        p3 = { x: dir ? W + margem : -margem, y: y + rand(-24, 18) };
        p1 = { x: W * (dir ? 0.30 : 0.70), y: y - sinalS * rand(32, 68) };
        p2 = { x: W * (dir ? 0.70 : 0.30), y: y + sinalS * rand(22, 54) };
      } else {
        const x = W - rand(46, 84);
        const cimaParaBaixo = Math.random() < 0.5;
        p0 = { x, y: cimaParaBaixo ? -margem : H + margem };
        p3 = { x: x + rand(-26, 20), y: cimaParaBaixo ? H + margem : -margem };
        p1 = { x: x - sinalS * rand(42, 92), y: H * (cimaParaBaixo ? 0.30 : 0.70) };
        p2 = { x: x + sinalS * rand(28, 66), y: H * (cimaParaBaixo ? 0.70 : 0.30) };
      }
      const dist = Math.hypot(p3.x - p0.x, p3.y - p0.y) * 1.15;
      const tan0 = derivadaBezierCubica(0.01, p0, p1, p2, p3);
      const ang0 = (Math.atan2(tan0.y, tan0.x) * 180) / Math.PI + 90;
      const pausasTato = especie.id === "tarantula_golias" ? [rand(0.28, 0.44), rand(0.60, 0.78)] : [];
      return {
        tipo,
        t: 0,
        duracao: Math.max(7.5, dist / especie.velocidadeBase),
        p0,
        p1,
        p2,
        p3,
        x: p0.x,
        y: p0.y,
        angulo: ang0,
        anguloAlvo: ang0,
        velEscalar: 0.25,
        pausaT: rand(0.32, 0.68),
        pausaFeita: false,
        pausasTato,
        pausaRestante: 0,
        faseSalto: "andando",
        saltoT: 0,
        proximoSaltoT: rand(0.12, 0.20)
      };
    }

    // "travessia_curva", "saltinhos" ou ponto customizado (curva orgânica em S, nunca linha reta!)
    const bordaPonto = (lado) => {
      if (lado === 0) return { x: -margem, y: rand(H * 0.16, H * 0.84) };
      if (lado === 1) return { x: W + margem, y: rand(H * 0.16, H * 0.84) };
      if (lado === 2) return { x: rand(W * 0.18, W * 0.86), y: -margem };
      return { x: rand(W * 0.18, W * 0.86), y: H + margem };
    };
    const ladoIni = opcoes.ladoIni != null ? opcoes.ladoIni : Math.floor(Math.random() * 4);
    let ladoFim = opcoes.ladoFim != null ? opcoes.ladoFim : (ladoIni + 1 + Math.floor(Math.random() * 3)) % 4;
    if (ladoFim === ladoIni) ladoFim = (ladoIni + 1) % 4;

    const p0Bruto = opcoes.p0 || bordaPonto(ladoIni);
    const p3 = opcoes.p3 || bordaPonto(ladoFim);
    const p0 = opcoes.permitirOrigemInterna
      ? p0Bruto
      : garantirOrigemForaDaTela(p0Bruto.x, p0Bruto.y, (opcoes.p1 ? opcoes.p1.x : p3.x), (opcoes.p1 ? opcoes.p1.y : p3.y), margem);
    const dxS = p3.x - p0.x;
    const dyS = p3.y - p0.y;
    const lenS = Math.max(120, Math.hypot(dxS, dyS));
    const perpX = -dyS / lenS;
    const perpY = dxS / lenS;
    const sDir = Math.random() < 0.5 ? 1 : -1;
    const curva1 = rand(lenS * 0.16, lenS * 0.30) * sDir;
    const curva2 = -rand(lenS * 0.14, lenS * 0.28) * sDir;
    const p1 = opcoes.p1 || {
      x: Math.max(60, Math.min(W - 60, p0.x + dxS * 0.33 + perpX * curva1)),
      y: Math.max(60, Math.min(H - 60, p0.y + dyS * 0.33 + perpY * curva1))
    };
    const p2 = opcoes.p2 || {
      x: Math.max(60, Math.min(W - 60, p0.x + dxS * 0.67 + perpX * curva2)),
      y: Math.max(60, Math.min(H - 60, p0.y + dyS * 0.67 + perpY * curva2))
    };
    const dist = lenS * 1.28;
    const tan0 = derivadaBezierCubica(0.01, p0, p1, p2, p3);
    const ang0 = (Math.atan2(tan0.y, tan0.x) * 180) / Math.PI + 90;
    const pausasTato = especie.id === "tarantula_golias" ? [rand(0.26, 0.42), rand(0.58, 0.76)] : [];

    return {
      tipo,
      t: 0,
      duracao: Math.max(7.2, dist / especie.velocidadeBase),
      p0,
      p1,
      p2,
      p3,
      rotaGuiada: Boolean(opcoes.rotaGuiada),
      jaEntrouNaTela: false,
      x: p0.x,
      y: p0.y,
      angulo: ang0,
      anguloAlvo: ang0,
      velEscalar: 0.25,
      pausaT: rand(0.28, 0.7),
      pausaFeita: false,
      pausasTato,
      pausaRestante: 0,
      faseSalto: "andando",
      saltoT: 0,
      proximoSaltoT: rand(0.12, 0.20)
    };
  }

  // ==========================================================================
  // 5. CRIAÇÃO DE INSTÂNCIAS (ARANHAS & PRESAS)
  // ==========================================================================

  function escolherEspecieEMovimento(especieForcada = null, movForcado = null, ignorarCooldownTeia = false) {
    let esp = especieForcada ? ESPECIES.find((e) => e.id === especieForcada) : null;
    if (!esp) {
      const pool = ESPECIES.filter((e) => e.id !== ultimaEspecieId);
      const lista = pool.length > 0 ? pool : ESPECIES;
      // Quanto mais rara a espécie (e no modo "raro"), mais difícil de ser sorteada espontaneamente!
      const pesoEfetivo = (e) => {
        const base = e.pesoSorteio || 1;
        if (modoAtual === "raro" && e.raridade === "lendaria") return base * 0.55;
        if (modoAtual === "raro" && e.raridade === "incomum") return base * 0.82;
        return base;
      };
      const somaPesos = lista.reduce((s, e) => s + pesoEfetivo(e), 0);
      let r = Math.random() * somaPesos;
      esp = lista[0];
      for (const item of lista) {
        r -= pesoEfetivo(item);
        if (r <= 0) {
          esp = item;
          break;
        }
      }
    }

    // Respeita sempre movForcado quando especificado por cenas (ex.: travessia_curva para encontros/disputas/caças)
    let mov = movForcado || null;
    if (!mov) {
      if (esp.id === "tecela_canto" && (especieForcada || Math.random() < 0.78)) {
        mov = "repouso_teia_canto";
      } else {
        const movs = esp.movimentos.filter((m) => m !== ultimoMovimento);
        const lista = movs.length > 0 ? movs : esp.movimentos;
        const chanceEvitarTravessia = modoAtual === "raro" ? 0.78 : modoAtual === "discreto" ? 0.58 : 0;
        if (chanceEvitarTravessia > 0 && !especieForcada && Math.random() < chanceEvitarTravessia) {
          const discretos = lista.filter((m) => m !== "travessia_curva");
          mov = discretos.length > 0
            ? discretos[Math.floor(Math.random() * discretos.length)]
            : lista[0];
        } else {
          mov = lista[Math.floor(Math.random() * lista.length)];
        }
      }
    }

    // Nunca excede 2 teias simultâneas e respeita o cooldown aleatório de 1–5 min para novas teias naturais
    if (mov === "repouso_teia_canto" && !podeCriarNovaTeia(ignorarCooldownTeia)) {
      const semTeia = esp.movimentos.filter((m) => m !== "repouso_teia_canto");
      mov = semTeia.length > 0 ? semTeia[Math.floor(Math.random() * semTeia.length)] : "patrulha_borda";
    }

    ultimaEspecieId = esp.id;
    ultimoMovimento = mov;
    return { especie: esp, movimento: mov };
  }

  function sortearComportamentoPausa(especie, inst = null, forcedKind = null) {
    if (inst && inst.microCtrl) {
      const gesture = inst.microCtrl.nextParametricGesture(forcedKind);
      inst._activeMicroId = gesture.id;
      return gesture.ikKey;
    }
    const lista = (especie && especie.comportamentosPausa) || ["probing"];
    return lista[Math.floor(Math.random() * lista.length)];
  }

  function ehAmbienteMobile() {
    return typeof window !== "undefined" && (window.innerWidth < 768 || Boolean(window.PontoETramaAndroid));
  }

  function limiteInstanciasAtual() {
    const base = MAX_INSTANCIAS[modoAtual] || 0;
    return ehAmbienteMobile() ? Math.min(2, base) : base;
  }

  function gerarAranha(especieForcada = null, movForcado = null, ignorarFoco = false, opcoesEstado = {}) {
    if (!ignorarFoco && (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida())) {
      return null;
    }

    const limite = ignorarFoco ? Math.max(6, ativas.length + 2) : limiteInstanciasAtual();
    if (ativas.length >= limite) return null;

    garantirCamada();
    const { especie, movimento } = escolherEspecieEMovimento(especieForcada, movForcado, ignorarFoco);
    let estado = criarEstadoCoreografia(movimento, especie, opcoesEstado);
    if (estado.temTeiaCanto) {
      if (contarTeiasAtivas() >= MAX_TEIAS_SIMULTANEAS) {
        estado = criarEstadoCoreografia("patrulha_borda", especie, opcoesEstado);
      } else {
        cancelarAgendamentoTeia();
      }
    }
    const escalaTela = obterEscalaTela();
    const tamPx = Math.round(especie.tamanho * escalaTela);

    const wrap = document.createElement("div");
    wrap.className = `aranha-viva-ator especie-${especie.id}`;
    wrap.style.width = `${tamPx}px`;
    wrap.style.height = `${tamPx}px`;
    wrap.innerHTML = especie.gerarSvg();
    // Posiciona fora/na origem imediatamente para nunca piscar em (0, 0) no canto superior esquerdo!
    const meiaIni = tamPx / 2;
    wrap.style.transform = `translate3d(${(estado.x - meiaIni).toFixed(2)}px, ${(estado.y - meiaIni).toFixed(2)}px, 0) rotate(${(estado.angulo || 0).toFixed(2)}deg)`;

    let fioSvg = null;
    let fioPath = null;
    let estabPath = null;
    if (estado.temFio || estado.temFioVento || estado.temTeiaCanto) {
      fioSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      const classeFioBase = estado.temTeiaCanto ? "aranha-fio-dinamico teia-canto-efemera" : "aranha-fio-dinamico";
      fioSvg.setAttribute("class", especie.sedaDourada ? `${classeFioBase} fio-seda-dourada` : classeFioBase);
      fioPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
      fioPath.setAttribute("fill", "none");
      fioPath.setAttribute("stroke", "currentColor");
      fioPath.setAttribute("stroke-width", estado.temTeiaCanto ? "1.15" : "1.35");
      fioPath.setAttribute("stroke-dasharray", estado.temTeiaCanto ? "none" : "3 3");
      fioPath.setAttribute("stroke-linecap", "round");
      fioSvg.appendChild(fioPath);

      if (estado.temTeiaCanto) {
        estabPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
        estabPath.setAttribute("class", "aranha-estabilimento-seda");
        estabPath.setAttribute("fill", "none");
        estabPath.setAttribute("stroke", "currentColor");
        estabPath.setAttribute("stroke-width", "1.6");
        estabPath.setAttribute("stroke-linecap", "round");
        estabPath.setAttribute("stroke-linejoin", "round");
        fioSvg.appendChild(estabPath);
      }
      camadaEl.appendChild(fioSvg);
    }

    camadaEl.appendChild(wrap);

    const patas = Array.from(wrap.querySelectorAll(".pata-art")).map((el) => {
      const lado = Number(el.dataset.lado) || 1;
      const par = Number(el.dataset.par) || 0;
      const ox = Number(el.dataset.ox) || 60;
      const oy = Number(el.dataset.oy) || 50;
      const kx = Number(el.dataset.kx) || ox + lado * 15;
      const ky = Number(el.dataset.ky) || oy;
      const fx = Number(el.dataset.fx) || kx + lado * 15;
      const fy = Number(el.dataset.fy) || ky;
      const grupoAlternado = (par % 2 === 0 ? (lado === -1 ? 0 : Math.PI) : (lado === -1 ? Math.PI : 0));
      const faseBase = grupoAlternado + par * 0.32;
      const distalEl = el.querySelector(".pata-distal");
      return { el, distalEl, lado, par, ox, oy, kx, ky, fx, fy, faseBase, angAtual: 0, angDistalAtual: 0 };
    });

    const spCfg = typeof AranhasCinematicaIK !== "undefined" && AranhasCinematicaIK.SPECIES_CONFIG
      ? AranhasCinematicaIK.SPECIES_CONFIG[especie.id]
      : null;
    const bCfg = (spCfg && spCfg.burstCfg) || { moveMin: 0.65, moveMax: 1.4, pauseMin: 0.3, pauseMax: 0.75, burstPower: 1.15, brakeSharpness: 10 };

    const horaAtual = new Date().getHours();
    const ehDia = horaAtual >= 6 && horaAtual < 19;

    const personalidade = {
      coragem: rand(0.85, 1.15),
      curiosidade: rand(0.85, 1.15),
      ritmo: rand(0.85, 1.15),
      agilidade: rand(0.85, 1.15)
    };
    const microCtrl = typeof MicroActionController !== "undefined" ? new MicroActionController(especie.id) : null;
    const brain = typeof SpiderBrain !== "undefined"
      ? new SpiderBrain(especie.id, { microController: microCtrl, personality: personalidade })
      : null;
    const gestoIni = microCtrl ? microCtrl.nextParametricGesture() : null;

    const instancia = {
      uid: ++contadorInstancia,
      especie,
      estado,
      wrap,
      fioSvg,
      fioPath,
      estabPath,
      patas,
      palpos: wrap.querySelector(".aranha-palpos"),
      abdomen: wrap.querySelector(".aranha-abdomen"),
      cefalo: wrap.querySelector(".aranha-cefalotorax"),
      queliceraEsq: wrap.querySelector(".golias-quelicera-esq"),
      queliceraDir: wrap.querySelector(".golias-quelicera-dir"),
      tamPx,
      tempoVida: 0,
      fasePassada: 0,
      // Traços individuais de personalidade (±15%) + Cérebro Utility AI + Anti-Repetição Paramétrica
      personalidade,
      microCtrl,
      brain,
      _activeMicroId: gestoIni ? gestoIni.id : "FRONT_LEG_PROBE",
      // Espelho compatível com HUD de Debug Vetorial (sincronizado a cada frame a partir de SpiderBrain)
      mente: {
        curiosity: brain ? brain.drives.curiosity : Math.min(100, Math.max(15, (especie.curiosaCursor ? 68 : 48) + (ehDia ? 14 : -12) + rand(-10, 10))),
        caution: brain ? 100 - brain.drives.safety : Math.min(100, Math.max(10, (especie.timidaCongela ? 58 : 30) + rand(-8, 8))),
        energy: brain ? brain.drives.stamina : Math.min(100, Math.max(35, (ehDia ? 86 : 68) + rand(-10, 10))),
        memoriaMedo: 0
      },
      _evadirFoco: null,
      // Terreno Sólido 3D (relevo 0/1/2), limite de permanência em HotZone e limite reto 90–140 px
      _currentElevation: 0,
      _lastTargetElev: 0,
      _stepClimbTimer: 0,
      _hotZoneDwellTime: 0,
      _exitingHotZone: null,
      _uiTarget: null,
      _edgeWalk: null,
      _straightDist: 0,
      _straightLimit: rand(90, 140),
      _lastStraightHeading: estado.angulo || 0,
      _rappelAnchorEl: null,
      _lastSeismicStepTs: 0,
      // Ciclo orgânico de arrancada e pausa (Burst & Pause)
      _burst: {
        fase: "andando",
        tempo: 0,
        duracao: rand(bCfg.moveMin, bCfg.moveMax),
        pausaDuracao: gestoIni ? gestoIni.duration : rand(bCfg.pauseMin, bCfg.pauseMax),
        olharOffset: 0
      },
      _alturaZ: 0,
      comportamentoAtual: gestoIni ? gestoIni.ikKey : sortearComportamentoPausa(especie),
      tempoComportamento: 0,
      ancoraMarcada: false,
      defesaRestante: 0,
      defesaFeita: false,
      urticanteFeito: false,
      camuflagemRestante: 0,
      camuflagemFeita: false,
      atencaoClique: null,
      scrollAgachada: 0,
      balancoScroll: 0,
      curiosidadeFeita: false,
      acaoEspecial: null,
      fugindo: false,
      fugaAlvo: null,
      tempoUltimoRastro: 0,
      caca: null,
      interacao: null,
      cooldownInteracao: 0,
      tempoImovelBorda: 0
    };

    ativas.push(instancia);
    iniciarLoop();
    return instancia;
  }

  function gerarPresa(tipoPresa, opcoes = {}) {
    const def = PRESAS_CATALOGO[tipoPresa];
    if (!def) return null;
    garantirCamada();

    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const escalaTela = obterEscalaTela();
    const tamPx = Math.round(def.tamanho * escalaTela);
    const margem = Math.round(tamPx * 1.05);

    // Origem sempre fora da borda da tela e ponto de pouso/passagem no interior do palco
    const esq = opcoes.daEsquerda != null ? opcoes.daEsquerda : Math.random() < 0.5;
    const alvoX = opcoes.alvoX != null ? opcoes.alvoX : rand(W * 0.28, W * 0.72);
    const alvoY = opcoes.alvoY != null ? opcoes.alvoY : rand(H * 0.26, H * 0.76);
    const x0Cand = opcoes.x0 != null ? opcoes.x0 : (esq ? -margem : W + margem);
    const y0Cand = opcoes.y0 != null ? opcoes.y0 : rand(H * 0.22, H * 0.78);
    const origFora = garantirOrigemForaDaTela(x0Cand, y0Cand, alvoX, alvoY, Math.max(48, margem));
    const x0 = origFora.x;
    const y0 = origFora.y;
    const xSaida = opcoes.xSaida != null ? opcoes.xSaida : (esq ? W + margem : -margem);
    const ySaida = opcoes.ySaida != null ? opcoes.ySaida : rand(H * 0.2, H * 0.8);

    const wrap = document.createElement("div");
    wrap.className = `presa-viva-ator presa-${def.id}`;
    wrap.style.width = `${tamPx}px`;
    wrap.style.height = `${tamPx}px`;
    wrap.innerHTML = def.gerarSvg();
    const ang0 = (Math.atan2(alvoY - y0, alvoX - x0) * 180) / Math.PI + 90;
    const meiaPresaIni = tamPx / 2;
    wrap.style.transform = `translate3d(${(x0 - meiaPresaIni).toFixed(2)}px, ${(y0 - meiaPresaIni).toFixed(2)}px, 0) rotate(${ang0.toFixed(2)}deg)`;
    camadaEl.appendChild(wrap);

    const presa = {
      uid: ++contadorInstancia,
      def,
      wrap,
      tamPx,
      asaEsq: wrap.querySelector(".presa-asa-esq"),
      asaDir: wrap.querySelector(".presa-asa-dir"),
      pataFEsq: wrap.querySelector(".presa-pata-f-esq"),
      pataFDir: wrap.querySelector(".presa-pata-f-dir"),
      antenaEsq: wrap.querySelector(".presa-antena-esq"),
      antenaDir: wrap.querySelector(".presa-antena-dir"),
      patas: Array.from(wrap.querySelectorAll(".pata-presa")).map((el) => ({
        el,
        lado: Number(el.dataset.lado) || 1,
        par: Number(el.dataset.par) || 0
      })),
      cauda1: wrap.querySelector(".lagarto-cauda-1"),
      cauda2: wrap.querySelector(".lagarto-cauda-2"),
      cauda3: wrap.querySelector(".lagarto-cauda-3"),
      lingua: wrap.querySelector(".lagarto-lingua"),
      cabecaLagarto: wrap.querySelector(".lagarto-cabeca"),
      // Ordena lagarta-seg sempre do índice 0 (tórax) ao 6 (cauda) para a onda peristáltica e curvatura da coluna
      segsLagarta: Array.from(wrap.querySelectorAll(".lagarta-seg")).sort(
        (a, b) => (Number(a.dataset.seg) || 0) - (Number(b.dataset.seg) || 0)
      ),
      cabecaLagarta: wrap.querySelector(".lagarta-cabeca"),
      casuloEl: wrap.querySelector(".presa-casulo-seda"),
      pedacosEls: Array.from(wrap.querySelectorAll(".pedaco-presa")),
      curvaSpine: 0,
      tempoVida: 0,
      faseMarcha: 0,
      modo: opcoes.modoInicial || "livre", // livre | pousada | alerta | defesa_presa | evadindo | presa_na_teia | capturada | escapando
      x: x0,
      y: y0,
      velocidadeX: 0,
      velocidadeY: 0,
      alvoX,
      alvoY,
      xSaida,
      ySaida,
      angulo: ang0,
      anguloAlvo: ang0,
      tempoPausa: 0,
      duracaoPouso: opcoes.duracaoPouso || rand(4.5, 7.5),
      jaPousou: false,
      vibrandoPresa: false,
      lutaIntensidade: 1,
      casuloProgresso: 0,
      cacador: null,
      linguaTimer: rand(1.4, 3.0),
      linguaAtiva: 0,
      sprintRestante: rand(1.2, 2.2),
      pausaSprint: 0,
      teiaAncora: opcoes.teiaAncora || null,
      // IA de percepção, alerta, esquiva e defesa da presa
      esquivasRestantes: opcoes.esquivasRestantes != null ? opcoes.esquivasRestantes : (def.voadora ? 2 : 1),
      tempoAlerta: 0,
      tempoDefesaPresa: 0,
      tempoEvadindo: 0,
      cooldownAlerta: 0,
      microGiroTimer: rand(0.9, 2.0),
      ultimoPulsoVib: 0,
      puloEvadeT: 0,
      origemEvadeX: x0,
      origemEvadeY: y0,
      escalaExtraX: 1,
      escalaExtraY: 1,
      // Comportamento de "barata tonta" + locomoção biológica real para todas as 5 presas
      barataDirAng: Math.atan2(alvoY - y0, alvoX - x0),
      barataDirAlvo: Math.atan2(alvoY - y0, alvoX - x0),
      barataTrocaDirTimer: rand(0.32, 0.72),
      barataPausaTimer: 0,
      barataTempoErrando: 0,
      // Estado de locomoção orgânica (mosca, mosquito, lagartinho, lagarta)
      rumoAng: Math.atan2(alvoY - y0, alvoX - x0),
      curvaturaAng: rand(-1.1, 1.1),
      timerManobra: rand(0.38, 0.95),
      timerHover: 0,
      pousosRestantes: def.id === "mosca" ? (opcoes.teiaAncora ? 0 : 2) : def.id === "mosquito" ? (opcoes.teiaAncora ? 0 : 1) : 0,
      tempoLivreTotal: 0,
      caminhandoPousada: 0,
      // Taxa de curiosidade (0 a 10): quanto mais perto de 10, maior a chance de ir investigar a teia de canto
      curiosidade: def.voadora
        ? (opcoes.curiosidade != null ? Math.max(0, Math.min(10, Number(opcoes.curiosidade) || 0)) : Math.floor(Math.random() * 11))
        : 0,
      atraidaParaTeia: null,
      _curiosidadeAvaliada: false
    };

    presasAtivas.push(presa);
    iniciarLoop();
    return presa;
  }

  function limparFioCaca(inst) {
    if (inst && inst.caca) {
      if (inst.caca.fioSvg) {
        if (inst.caca.fioSvg.parentNode) inst.caca.fioSvg.parentNode.removeChild(inst.caca.fioSvg);
        inst.caca.fioSvg = null;
        inst.caca.fioPath = null;
      }
      if (inst.caca.tapeteEl) {
        registrarEfeitoSolo(inst.caca.tapeteEl, 1200);
        inst.caca.tapeteEl = null;
      }
    }
  }

  function removerPresa(presa) {
    if (!presa) return;
    if (presa.teiaPresa && presa.teiaPresa.presaPresa === presa) {
      presa.teiaPresa.presaPresa = null;
    }
    presa.teiaPresa = null;
    if (presa.wrap && presa.wrap.parentNode) presa.wrap.parentNode.removeChild(presa.wrap);
    if (presa.disputaRef) {
      presa.disputaRef.presaRemovida = true;
      presa.disputaRef = null;
    }
    if (presa.cacador && presa.cacador.caca && presa.cacador.caca.presa === presa) {
      const cac = presa.cacador;
      limparFioCaca(cac);
      cac.caca = null;
      if (!cac.fugindo && !estaForaDaTela(cac.estado.x, cac.estado.y, cac.tamPx)) {
        encaminharParaSaidaBorda(cac, 1.0);
      }
    }
    const idx = presasAtivas.indexOf(presa);
    if (idx !== -1) presasAtivas.splice(idx, 1);
  }

  function limparAcaoEspecial(inst) {
    if (!inst || !inst.acaoEspecial) return;
    const ac = inst.acaoEspecial;
    if (ac.tipo === "cacar_na_teia_canto" && ac.web) {
      if (ac.web.dona === inst) ac.web.dona = null;
      if (ac.web.consumindo && teiasCantoPersistentes.includes(ac.web)) {
        removerTeiaPersistente(ac.web);
      }
    }
    if (ac.tipo === "disputa_presa" && ac.disputa) {
      // Se esta aranha fugiu/saiu antes da resolução, a rival vence automaticamente por W.O.!
      const d = ac.disputa;
      if (!d.resolvida && ac.rival && ativas.includes(ac.rival)) {
        d.vencedora = ac.rival;
        d.perdedora = inst;
        d.fase = "resolucao";
        d.tempoFase = 0;
        d.resolvida = true;
        d.desistiu = inst;
      }
      if (d.presa && d.presa.disputaRef === d && (!ac.rival || !ativas.includes(ac.rival))) {
        d.presa.emDisputa = false;
        d.presa.disputaRef = null;
      }
    }
    if (ac.tipo === "danca_cortejo" && ac.parceira && ac.parceira.acaoEspecial && ac.parceira.acaoEspecial.tipo === "danca_cortejo") {
      ac.parceira.acaoEspecial = null;
      if (!ac.parceira.fugindo && ativas.includes(ac.parceira)) {
        encaminharParaSaidaBorda(ac.parceira, 1.0);
      }
    }
    if (ac.gotaEl && ac.gotaEl.parentNode) ac.gotaEl.parentNode.removeChild(ac.gotaEl);
    if (ac.ootecaEl && ac.ootecaEl.parentNode) ac.ootecaEl.parentNode.removeChild(ac.ootecaEl);
    inst.acaoEspecial = null;
  }

  function removerInstancia(inst) {
    if (!inst) return;
    if (domPhysics) domPhysics.releaseSpiderEffects(inst.uid);
    limparFioCaca(inst);
    limparAcaoEspecial(inst);
    const tinhaTeiaSemPersistente = Boolean(inst.estado && inst.estado.temTeiaCanto && !inst.estado._teiaPersistenteRef);
    if (inst.estado && inst.estado._teiaPersistenteRef) {
      const webRef = inst.estado._teiaPersistenteRef;
      if (webRef.dona === inst) webRef.dona = null;
      if (inst.fioSvg === webRef.svg) {
        inst.fioSvg = null;
        inst.fioPath = null;
        inst.estabPath = null;
      }
    }
    if (inst.caca && inst.caca.presa) {
      const p = inst.caca.presa;
      if (p.modo === "capturada") {
        removerPresa(p);
      } else {
        p.cacador = null;
        if (p.modo === "pousada") p.modo = "escapando";
      }
      inst.caca = null;
    }
    if (inst.wrap && inst.wrap.parentNode) inst.wrap.parentNode.removeChild(inst.wrap);
    if (inst.fioSvg && inst.fioSvg.parentNode) inst.fioSvg.parentNode.removeChild(inst.fioSvg);
    const idx = ativas.indexOf(inst);
    if (idx !== -1) ativas.splice(idx, 1);
    if (tinhaTeiaSemPersistente && contarTeiasAtivas() === 0) {
      marcarTeiaRetirada();
    }
  }

  function limparTodas() {
    while (ativas.length > 0) removerInstancia(ativas[0]);
    while (presasAtivas.length > 0) removerPresa(presasAtivas[0]);
    while (efeitosSolo.length > 0) {
      const el = efeitosSolo.pop();
      if (el && el.parentNode) el.parentNode.removeChild(el);
    }
    limparTeias(false);
    if (domPhysics) domPhysics.cleanupAll();
    cancelarAgendamentoTeia();
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  // ==========================================================================
  // 6. DIRETOR DE CENAS DE CAÇA, ESCALA DE RARIDADE & ENCONTROS
  // ==========================================================================

  function vincularCaca(aranha, presa, podeEscapar = false, opcoes = {}) {
    if (!aranha || !presa) return;
    const estilo = aranha.especie.estiloCaca || "nandu_laco";
    presa.cacador = aranha;
    aranha.caca = {
      presa,
      estilo,
      fase:
        estilo === "tecela_teia"
          ? "aguardando_teia"
          : estilo === "pavao_bote"
            ? "emboscada_imovel"
            : estilo === "golias_emboscada"
              ? (opcoes.comTocaFios ? "chegando_toca" : "armando_fios")
              : "detectando",
      tempoFase: 0,
      tempoTotal: 0,
      podeEscapar,
      furtiva: estilo === "pavao_bote" || estilo === "golias_emboscada",
      congeladaFurtiva: 0,
      cicloEspreita: 0,
      ladoFlanqueio: Math.random() < 0.5 ? 1 : -1,
      rajadasSeda: 0,
      alvoFuga: null,
      fioSvg: null,
      fioPath: null,
      pontoSaltoIni: null,
      saltoT: 0,
      fioArremessoT: 0,
      // Exclusivo da sequência científica de 6 etapas da Tarântula Golias
      pontoEmboscada: opcoes.pontoEmboscada || { x: aranha.estado.x, y: aranha.estado.y },
      fiosAlarme: [],
      pulsoFioAlarme: 0,
      passosAlinhamento: 0,
      angAlvoAlinhamento: aranha.estado.angulo,
      tapeteEl: null,
      dancaAngIni: 0,
      bolusCriado: false
    };
  }

  function iniciarCenaCaca(especieId, tipoPresa, ignorarFoco = false) {
    if (!ignorarFoco && (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida())) {
      return null;
    }
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const podeEscapar = !ignorarFoco && Math.random() < 0.16;

    // Caso especial 1: Aranha Tecelã de Canto emboscando inseto na teia de canto!
    if (especieId === "tecela_canto") {
      if (!podeCriarNovaTeia(ignorarFoco)) {
        if (!ignorarFoco) return null;
        if (contarTeiasAtivas() >= MAX_TEIAS_SIMULTANEAS) {
          const ociosa = teiasCantoPersistentes.find((w) => !w.presaPresa && (!w.dona || !ativas.includes(w.dona)));
          if (!ociosa) return null;
          removerTeiaPersistente(ociosa, false);
        }
      }
      const ancora = encontrarTeiasDeCantoVisiveis();
      const aranha = gerarAranha("tecela_canto", "repouso_teia_canto", true, {
        ancoraForcada: ancora,
        iniciarNoCentro: false
      });
      if (!aranha || aranha.estado.tipo !== "repouso_teia_canto") {
        if (aranha) removerInstancia(aranha);
        return null;
      }

      const ehDirCanto = ancora.canto === "top-right" || ancora.canto === "bottom-right";
      const ehInfCanto = ancora.canto === "bottom-left" || ancora.canto === "bottom-right";
      const sgnX = ehDirCanto ? -1 : 1;
      const sgnY = ehInfCanto ? -1 : 1;
      const alvoTeiaX = Math.max(26, Math.min(W - 26, ancora.px + sgnX * 36));
      const alvoTeiaY = Math.max(26, Math.min(H - 26, ancora.py + sgnY * 30));
      const x0Presa = ehDirCanto ? -68 : W + 68;
      const y0Presa = rand(H * 0.24, H * 0.76);
      const presa = gerarPresa(tipoPresa || "mosquito", {
        daEsquerda: ehDirCanto,
        x0: x0Presa,
        y0: y0Presa,
        alvoX: alvoTeiaX,
        alvoY: alvoTeiaY,
        teiaAncora: ancora
      });
      vincularCaca(aranha, presa, false);
      return { aranha, presa, titulo: `${aranha.especie.nome} × ${presa.def.nome}` };
    }

    // Caso especial 2: Tarântula Golias (Emboscada Terrestre Oportunista com Fios de Alarme!)
    if (especieId === "tarantula_golias") {
      const goliasNaDir = Math.random() < 0.5;
      const tipoP = tipoPresa || "barata";
      const ehLenta = tipoP === "lagarta" || tipoP === "lagartinho";
      // Presa e Golias entram sempre pelas bordas opostas fora da tela; para lagarta/lagartinho o ponto de encontro é mais próximo da entrada da presa
      const alvoPresaX = ehLenta
        ? (goliasNaDir ? rand(135, Math.min(240, W * 0.28)) : rand(Math.max(W - 240, W * 0.72), W - 135))
        : (goliasNaDir ? W * rand(0.36, 0.48) : W * rand(0.52, 0.64));
      const emboscadaY = H * rand(0.42, 0.66);
      const emboscadaX = ehLenta
        ? (goliasNaDir ? Math.min(W - 140, alvoPresaX + rand(150, 210)) : Math.max(140, alvoPresaX - rand(150, 210)))
        : (goliasNaDir ? W * rand(0.58, 0.68) : W * rand(0.32, 0.42));
      const margemG = 165;
      const entradaGolias = ehLenta
        ? bordaMaisProxima(emboscadaX, emboscadaY, margemG)
        : { x: goliasNaDir ? W + margemG : -margemG, y: emboscadaY };

      const alvoPresaY = Math.max(95, Math.min(H - 95, emboscadaY + rand(-42, 42)));
      const x0Presa = goliasNaDir ? -92 : W + 92;
      const y0Presa = Math.max(95, Math.min(H - 95, alvoPresaY + rand(-36, 36)));

      const presa = gerarPresa(tipoP, {
        daEsquerda: goliasNaDir,
        x0: x0Presa,
        y0: y0Presa,
        alvoX: alvoPresaX,
        alvoY: alvoPresaY,
        duracaoPouso: 14
      });
      if (!presa) return null;

      const aranha = gerarAranha("tarantula_golias", "travessia_curva", true, {
        p0: { x: entradaGolias.x, y: entradaGolias.y },
        p1: { x: emboscadaX, y: emboscadaY },
        p2: { x: emboscadaX, y: emboscadaY },
        p3: { x: goliasNaDir ? -margemG : W + margemG, y: emboscadaY }
      });
      if (!aranha) {
        removerPresa(presa);
        return null;
      }

      // Lagarta e Lagartinho nunca abortam a cena da Golias antes do ataque
      const goliasPodeEscapar = tipoP === "lagarta" || tipoP === "lagartinho" ? false : podeEscapar;
      vincularCaca(aranha, presa, goliasPodeEscapar, {
        comTocaFios: true,
        pontoEmboscada: { x: emboscadaX, y: emboscadaY }
      });
      return { aranha, presa, titulo: `${aranha.especie.nome} × ${presa.def.nome}` };
    }

    // Demais cenas de caça: palco central bem visível
    const palcoX = rand(W * 0.34, W * 0.66);
    const palcoY = rand(H * 0.36, H * 0.72);
    const daEsquerda = Math.random() < 0.5;
    const espDef = ESPECIES.find((e) => e.id === especieId) || ESPECIES[0];
    const margemAranha = Math.round(espDef.tamanho * 1.1);

    const presa = gerarPresa(tipoPresa, {
      daEsquerda,
      alvoX: palcoX,
      alvoY: palcoY,
      duracaoPouso: tipoPresa === "lagarta" || tipoPresa === "lagartinho" ? 8.5 : 6.8
    });
    if (!presa) return null;

    const xAranha = daEsquerda ? W + margemAranha : -margemAranha;
    const yAranha = Math.max(80, Math.min(H - 80, palcoY + rand(-70, 70)));
    const aranha = gerarAranha(especieId, "travessia_curva", true, {
      p0: { x: xAranha, y: yAranha },
      p1: { x: lerp(xAranha, palcoX, 0.4), y: yAranha },
      p2: { x: lerp(xAranha, palcoX, 0.75), y: palcoY },
      p3: { x: daEsquerda ? -margemAranha : W + margemAranha, y: palcoY }
    });
    if (!aranha) {
      removerPresa(presa);
      return null;
    }

    vincularCaca(aranha, presa, podeEscapar);
    return { aranha, presa, titulo: `${aranha.especie.nome} × ${presa.def.nome}` };
  }

  function iniciarEncontroAranhas(comGolias = false, ignorarFoco = false) {
    if (!ignorarFoco && (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida())) {
      return null;
    }
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const yEnc = rand(H * 0.34, H * 0.68);
    const xCentro = rand(W * 0.42, W * 0.58);

    const todasMenosGolias = ["nandu", "papa_moscas", "aranha_joro", "aranha_pavao", "tecela_canto", "filhote"];
    const esp1Id = comGolias
      ? "tarantula_golias"
      : todasMenosGolias[Math.floor(Math.random() * todasMenosGolias.length)];
    const esp2Pool = todasMenosGolias.filter((id) => id !== esp1Id);
    const esp2Id = esp2Pool[Math.floor(Math.random() * esp2Pool.length)];

    const off1 = esp1Id === "tarantula_golias" ? 125 : 64;
    const a1 = gerarAranha(esp1Id, "travessia_curva", true, {
      rotaGuiada: true,
      p0: { x: -off1, y: yEnc + rand(-24, 24) },
      p1: { x: xCentro - 120, y: yEnc },
      p2: { x: xCentro + 120, y: yEnc },
      p3: { x: W + off1, y: yEnc + rand(-30, 30) }
    });
    const a2 = gerarAranha(esp2Id, "travessia_curva", true, {
      rotaGuiada: true,
      p0: { x: W + 64, y: yEnc + rand(-24, 24) },
      p1: { x: xCentro + 120, y: yEnc },
      p2: { x: xCentro - 120, y: yEnc },
      p3: { x: -64, y: yEnc + rand(-30, 30) }
    });

    if (!a1 || !a2) return null;
    return { aranha1: a1, aranha2: a2, titulo: `Encontro: ${a1.especie.nome} & ${a2.especie.nome}` };
  }

  // ==========================================================================
  // 6B. CENAS DOS NOVOS COMPORTAMENTOS VIVOS (ORVALHO, CORTEJO, ECDISE, OOTECA)
  // ==========================================================================

  // 1. Cena: Beber Gota de Orvalho (gota escorre de fora da borda superior e aranha entra pela borda!)
  function iniciarCenaBeberOrvalho(especieId = null, ignorarFoco = false) {
    if (!ignorarFoco && (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida())) return null;
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const espId = especieId || (Math.random() < 0.35 ? "tarantula_golias" : "nandu");
    const gx = Math.random() < 0.5 ? rand(170, Math.min(340, W * 0.36)) : rand(Math.max(W - 340, W * 0.64), W - 170);
    const gy = rand(175, Math.min(285, H * 0.38));
    const gotaYIni = -32;
    const gotaEl = criarGotaOrvalho(gx, gotaYIni);
    const entrada = bordaMaisProxima(gx, gy, espId === "tarantula_golias" ? 115 : 64);

    const aranha = gerarAranha(espId, "travessia_curva", true, {
      p0: { x: entrada.x, y: entrada.y },
      p1: { x: gx, y: gy },
      p2: { x: gx, y: gy },
      p3: { x: entrada.x, y: entrada.y }
    });
    if (!aranha) {
      if (gotaEl.parentNode) gotaEl.parentNode.removeChild(gotaEl);
      return null;
    }
    aranha.acaoEspecial = { tipo: "beber_orvalho", fase: "indo", gotaEl, gx, gy, gotaYAtual: gotaYIni, tempo: 0 };
    return { aranha, titulo: `${aranha.especie.nome} bebendo gota de orvalho` };
  }

  // 2. Cena teste: Nuvem de Pelos Urticantes da Tarântula Golias (entra de fora da tela primeiro!)
  function iniciarCenaNuvemUrticante() {
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const daEsq = Math.random() < 0.5;
    const alvoX = daEsq ? Math.min(260, W * 0.34) : Math.max(W - 260, W * 0.66);
    const cy = H * 0.54;
    const xIni = daEsq ? -170 : W + 170;
    const aranha = gerarAranha("tarantula_golias", "travessia_curva", true, {
      p0: { x: xIni, y: cy },
      p1: { x: alvoX, y: cy },
      p2: { x: alvoX, y: cy },
      p3: { x: daEsq ? W + 170 : -170, y: cy }
    });
    if (!aranha) return null;
    aranha.defesaFeita = true;
    aranha.urticanteFeito = true;
    aranha.acaoEspecial = {
      tipo: "chute_urticante",
      fase: "entrando",
      alvoX,
      alvoY: cy,
      tempo: 0,
      particulasLancadas: false
    };
    return { aranha, titulo: "Tarântula Golias — Nuvem de Pelos Urticantes" };
  }

  // 3. Cena teste: Camuflagem de "Galhinho" (entra de fora da borda e congela ao chegar no palco!)
  function iniciarCenaCamuflagemGalhinho() {
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const daEsq = Math.random() < 0.5;
    const aranha = gerarAranha("aranha_joro", "travessia_curva", true, {
      rotaGuiada: true,
      p0: { x: daEsq ? -58 : W + 58, y: H * 0.56 },
      p1: { x: W * (daEsq ? 0.36 : 0.64), y: H * 0.52 },
      p2: { x: W * (daEsq ? 0.66 : 0.34), y: H * 0.48 },
      p3: { x: daEsq ? W + 68 : -68, y: H * 0.46 }
    });
    if (!aranha) return null;
    aranha._gatilhoCamuflagem = {
      daEsq,
      xAlvo: daEsq ? Math.min(240, W * 0.3) : Math.max(W - 240, W * 0.7),
      duracao: 3.4
    };
    return { aranha, titulo: `${aranha.especie.nome} — Congelamento Tímido` };
  }

  // Helper compartilhado para iniciar o ritual completo de cortejo Salticidae entre Macho e Fêmea
  function montarRitualCortejoSalticidae(macho, femea, cx, cy, entrarDeFora = false) {
    const r = Math.random();
    const desfecho = r < 0.45 ? "aceitacao" : r < 0.77 ? "rejeicao_pacifica" : "ataque";

    let femeaAlvoX = femea.estado.x;
    let femeaAlvoY = femea.estado.y;
    let machoIniX = macho.estado.x;
    let machoIniY = macho.estado.y;

    if (entrarDeFora) {
      const angEixo = rand(-0.45, 0.45);
      femeaAlvoX = cx + Math.cos(angEixo) * 76;
      femeaAlvoY = cy + Math.sin(angEixo) * 46 - 24;
      machoIniX = cx - Math.cos(angEixo) * 92;
      machoIniY = cy - Math.sin(angEixo) * 46 + 38;
    }

    const dx = machoIniX - femeaAlvoX;
    const dy = machoIniY - femeaAlvoY;
    const distIni = Math.max(110, Math.min(195, Math.hypot(dx, dy) || 155));
    const eixoRad = Math.atan2(dy, dx);

    const ritual = {
      desfecho,
      chegandoPalco: Boolean(entrarDeFora),
      tempoChegada: 0,
      femeaX: femeaAlvoX,
      femeaY: femeaAlvoY,
      machoIniX,
      machoIniY,
      eixoRad,
      distIni,
      ultimoTamborilamento: 0,
      ancoraFugaCriada: false,
      femeaSaltoOrigX: femeaAlvoX,
      femeaSaltoOrigY: femeaAlvoY,
      machoSaltoOrigX: machoIniX,
      machoSaltoOrigY: machoIniY,
      desfechoIniciado: false
    };

    const duracao = desfecho === "aceitacao" ? 10.6 : desfecho === "rejeicao_pacifica" ? 9.7 : 9.1;
    macho.acaoEspecial = { tipo: "danca_cortejo", papel: "macho", parceira: femea, ritual, tempo: 0, duracao };
    femea.acaoEspecial = { tipo: "danca_cortejo", papel: "femea", parceira: macho, ritual, tempo: 0, duracao };
    macho.cooldownInteracao = 15;
    femea.cooldownInteracao = 15;
    return ritual;
  }

  // ==========================================================================
  // EVENTO: DISPUTA POR PRESA (2 Aranhas brigam pelo mesmo inseto — EXCETO Golias!)
  // ==========================================================================
  function montarDisputaPresa(aranhaA, aranhaB, presa, opcoesArena = {}) {
    if (!aranhaA || !aranhaB || !presa || aranhaA === aranhaB) return null;
    // Regra estrita: Tarântula Golias NUNCA participa de brigas por presa com outras aranhas
    if (aranhaA.especie.id === "tarantula_golias" || aranhaB.especie.id === "tarantula_golias") return null;
    if (presa.modo === "capturada" || presa.emDisputa) return null;

    // Limpa caça prévia ou fio solto caso uma delas estivesse espreitando este inseto ou em teia
    [aranhaA, aranhaB].forEach((ar) => {
      if (ar.caca) {
        limparFioCaca(ar);
        ar.caca = null;
      }
      if (ar.fioSvg && ar.fioSvg.parentNode) {
        ar.fioSvg.parentNode.removeChild(ar.fioSvg);
        ar.fioSvg = null;
        ar.fioPath = null;
        ar.estabPath = null;
      }
      ar.estado.temFio = false;
      ar.estado.temTeiaCanto = false;
      ar.estado.temFioVento = false;
      if (ar.estado.tipo === "repouso_teia_canto") {
        ar.estado.tipo = "travessia_curva";
        ar.estado.fase = null;
      }
      ar.interacao = null;
      ar.cooldownInteracao = 14;
      ar.estado.pausaRestante = 0;
    });

    presa.cacador = null;
    presa.emDisputa = true;
    presa.modo = "pousada";
    presa.vibrandoPresa = true;
    presa.lutaIntensidade = 0.55;
    presa.tempoPausa = 12;

    // Sorteia vencedora com leve peso biológico de porte (sempre deixando margem real para zebra!)
    const pesoA = aranhaA.especie.id === "filhote" ? 0.48 : aranhaA.tamPx / 50;
    const pesoB = aranhaB.especie.id === "filhote" ? 0.48 : aranhaB.tamPx / 50;
    const probA = Math.max(0.24, Math.min(0.76, pesoA / (pesoA + pesoB)));
    const vencedora = Math.random() < probA ? aranhaA : aranhaB;
    const perdedora = vencedora === aranhaA ? aranhaB : aranhaA;

    // Define centro seguro da arena e espaçamentos dinâmicos proporcionais ao tamanho (zero sobreposição!)
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const cxRef = opcoesArena.centroX != null ? opcoesArena.centroX : presa.x;
    const cyRef = opcoesArena.centroY != null ? opcoesArena.centroY : presa.y;
    const centroX = Math.max(105, Math.min(W - 105, cxRef));
    const centroY = Math.max(105, Math.min(H - 105, cyRef));
    const somaTam = (aranhaA.tamPx || 48) + (aranhaB.tamPx || 48);
    const raioOrbita = Math.max(48, somaTam * 0.56);
    const raioEsgrima = Math.max(31, somaTam * 0.41);
    const raioEngalf = Math.max(22, somaTam * 0.31);

    // Rivais de porte semelhante escalam mais para engalfinhamento; disparidade favorece bote de intimidação
    const razaoPorte = Math.max(pesoA, pesoB) / Math.max(0.2, Math.min(pesoA, pesoB));
    const probEngalf = razaoPorte < 1.25 ? 0.55 : 0.32;
    const tipoClimax = Math.random() < probEngalf ? "engalfinhamento" : "bote_intimidacao";

    // Define eixo espacial entre as duas rivais ao redor da presa
    let angEixo = Math.atan2(aranhaB.estado.y - aranhaA.estado.y, aranhaB.estado.x - aranhaA.estado.x);
    if (!isFinite(angEixo)) angEixo = 0;

    const disputa = {
      presa,
      a: aranhaA,
      b: aranhaB,
      vencedora,
      perdedora,
      fase: "convergindo", // convergindo -> avaliacao_ameaca -> esgrima_patas -> climax_embate -> resolucao
      tempoFase: 0,
      centroX,
      centroY,
      eixoRad: angEixo,
      sentidoOrbita: Math.random() < 0.5 ? 1 : -1,
      raioOrbita,
      raioEsgrima,
      raioEngalf,
      tipoClimax,
      ultimoPulsoAmeaca: -1,
      ultimoImpacto: -1,
      climaxOndaEmitida: false,
      sedaPerdedoraMarcada: false,
      resolvida: false,
      presaRemovida: false,
      capturaIniciada: false,
      desistiu: null,
      perdedoraFugiu: false
    };

    presa.disputaRef = disputa;
    aranhaA.acaoEspecial = { tipo: "disputa_presa", lado: -1, rival: aranhaB, disputa, tempo: 0 };
    aranhaB.acaoEspecial = { tipo: "disputa_presa", lado: 1, rival: aranhaA, disputa, tempo: 0 };
    return disputa;
  }

  function iniciarCenaDisputaPresa(ignorarFoco = false) {
    if (!ignorarFoco && (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida())) return null;
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const cx = rand(W * 0.34, W * 0.66);
    const cy = rand(H * 0.34, H * 0.66);

    // Todas as espécies elegíveis (EXCETO Tarântula Golias!)
    const pool = ["nandu", "papa_moscas", "aranha_joro", "aranha_pavao", "tecela_canto", "filhote"];
    const esp1 = pool[Math.floor(Math.random() * pool.length)];
    const pool2 = pool.filter((id) => id !== esp1);
    const esp2 = pool2[Math.floor(Math.random() * pool2.length)];
    const insetoId = Math.random() < 0.6 ? "mosca" : "mosquito";

    const entPresa = bordaMaisProxima(cx, cy + (Math.random() < 0.5 ? -320 : 320), 68);
    const presa = gerarPresa(insetoId, {
      x0: entPresa.x,
      y0: entPresa.y,
      alvoX: cx,
      alvoY: cy,
      esquivasRestantes: 0
    });
    if (!presa) return null;

    // Entradas reais pelas bordas externas opostas rumo à arena central (nada nasce no meio da tela!)
    const ent1 = { x: -62, y: Math.max(60, Math.min(H - 60, cy + rand(-110, 110))) };
    const ent2 = { x: W + 62, y: Math.max(60, Math.min(H - 60, cy + rand(-110, 110))) };

    const a1 = gerarAranha(esp1, "travessia_curva", true, {
      p0: ent1,
      p1: { x: lerp(ent1.x, cx, 0.5), y: lerp(ent1.y, cy, 0.5) },
      p2: { x: cx, y: cy },
      p3: { x: W + 95, y: cy }
    });
    const a2 = gerarAranha(esp2, "travessia_curva", true, {
      p0: ent2,
      p1: { x: lerp(ent2.x, cx, 0.5), y: lerp(ent2.y, cy, 0.5) },
      p2: { x: cx, y: cy },
      p3: { x: -95, y: cy }
    });
    if (!a1 || !a2) {
      removerPresa(presa);
      if (a1) removerInstancia(a1);
      if (a2) removerInstancia(a2);
      return null;
    }

    const disputa = montarDisputaPresa(a1, a2, presa, { centroX: cx, centroY: cy });
    if (!disputa) {
      removerPresa(presa);
      return null;
    }
    return {
      aranha1: a1,
      aranha2: a2,
      presa,
      titulo: `Disputa por ${presa.def.nome}: ${a1.especie.nome} × ${a2.especie.nome}`
    };
  }

  // 10. Cena Rara: Ritual Completo de Cortejo e Dança da Aranha-Pavão (Maratus volans — exclusivo da Aranha-Pavão!)
  function iniciarCenaDancaCortejo(ignorarFoco = false) {
    if (!ignorarFoco && (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida())) return null;
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const cx = rand(W * 0.36, W * 0.64);
    const cy = rand(H * 0.36, H * 0.66);

    const macho = gerarAranha("aranha_pavao", "travessia_curva", true, {
      p0: { x: -58, y: cy + 36 },
      p1: { x: cx, y: cy + 36 },
      p2: { x: cx, y: cy + 36 },
      p3: { x: W + 68, y: cy + 36 }
    });
    const femea = gerarAranha("aranha_pavao", "travessia_curva", true, {
      p0: { x: W + 58, y: cy - 36 },
      p1: { x: cx, y: cy - 36 },
      p2: { x: cx, y: cy - 36 },
      p3: { x: -68, y: cy - 36 }
    });
    if (!macho || !femea) return null;

    // Fêmea ligeiramente maior (dimorfismo real em Maratus / Salticidae)
    femea.tamPx = Math.round(femea.tamPx * 1.1);
    femea.wrap.style.width = `${femea.tamPx}px`;
    femea.wrap.style.height = `${femea.tamPx}px`;

    const ritual = montarRitualCortejoSalticidae(macho, femea, cx, cy, true);
    const rotDesfecho =
      ritual.desfecho === "aceitacao"
        ? "Aceitação"
        : ritual.desfecho === "rejeicao_pacifica"
          ? "Rejeição Pacífica"
          : "Ataque & Fuga";
    return { dancarino: macho, observadora: femea, titulo: `Dança da Aranha-Pavão (${rotDesfecho})` };
  }

  // 11. Cena Lendária: Troca de Exoesqueleto / Ecdise (deixa Exúvia translúcida!)
  function iniciarCenaEcdise(especieId = null, ignorarFoco = false) {
    if (!ignorarFoco && (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida())) return null;
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const pool = ["nandu", "aranha_joro", "tarantula_golias"];
    const espId = especieId || pool[Math.floor(Math.random() * pool.length)];
    const alvoX = rand(W * 0.3, W * 0.7);
    const alvoY = rand(H * 0.34, H * 0.7);
    const entrada = bordaMaisProxima(alvoX, alvoY, espId === "tarantula_golias" ? 115 : 64);

    const aranha = gerarAranha(espId, "travessia_curva", true, {
      p0: { x: entrada.x, y: entrada.y },
      p1: { x: alvoX, y: alvoY },
      p2: { x: alvoX, y: alvoY },
      p3: { x: entrada.x, y: entrada.y }
    });
    if (!aranha) return null;
    aranha.acaoEspecial = { tipo: "ecdise_muda", fase: "indo", alvoX, alvoY, tempo: 0, exuviaCriada: false };
    return { aranha, titulo: `${aranha.especie.nome} — Troca de Exoesqueleto (Ecdise)` };
  }

  // 12. Cena Lendária: Ñanduobyeté Mãe com Ooteca & Filhotinhos em Ballooning!
  function iniciarCenaMaeOoteca(ignorarFoco = false) {
    if (!ignorarFoco && (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida())) return null;
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const esq = Math.random() < 0.5;
    const yLinha = rand(H * 0.44, H * 0.72);
    const aranha = gerarAranha("nandu", "travessia_curva", true, {
      rotaGuiada: true,
      p0: { x: esq ? -64 : W + 64, y: yLinha },
      p1: { x: W * (esq ? 0.35 : 0.65), y: yLinha - 18 },
      p2: { x: W * (esq ? 0.65 : 0.35), y: yLinha + 18 },
      p3: { x: esq ? W + 75 : -75, y: yLinha }
    });
    if (!aranha) return null;
    const ootecaEl = criarOotecaSeda(aranha.estado.x, aranha.estado.y);
    aranha.acaoEspecial = {
      tipo: "mae_ooteca",
      fase: "caminhando",
      ootecaEl,
      pontoEclosaoX: W * rand(0.42, 0.58),
      filhotesSoltos: 0,
      tempoEclosao: 0,
      tempo: 0
    };
    return { aranha, titulo: "Ñanduobyeté Mãe com Ooteca & Filhotinhos!" };
  }

  // Escala de Raridade Natural Progressiva (caçadas menos frequentes e Tarântula Golias Lendária!)
  function dispararEventoNatural() {
    if (modoAtual === "desligado" || animacoesReduzidasAtivas() || emZonaDeFocoProtegida()) return;
    if (ativas.length >= limiteInstanciasAtual()) return;

    const probs = PROBABILIDADES_EVENTO[modoAtual] || PROBABILIDADES_EVENTO.discreto;
    const limLendario = 1 - probs.lendarioGolias;
    const limRaro = limLendario - probs.raroBarataEncontro;
    const limIncomum = limRaro - probs.incomumInseto;
    const r = Math.random();

    // Nível 4 — Lendário (0,7% a 2,2%): Golias × Lagartinho/Lagarta, Ecdise ou Mãe com Ooteca!
    if (r >= limLendario && presasAtivas.length === 0) {
      const subL = Math.random();
      if (subL < 0.56) {
        const presaGigante = Math.random() < 0.5 ? "lagartinho" : "lagarta";
        iniciarCenaCaca("tarantula_golias", presaGigante, false);
      } else if (subL < 0.78) {
        iniciarCenaEcdise(null, false);
      } else {
        iniciarCenaMaeOoteca(false);
      }
      return;
    }

    // Nível 3 — Raro (2,8% a 7,3%): Barata, Encontro, Disputa por Presa ou Dança de Cortejo da Papa-Moscas
    if (r >= limRaro && presasAtivas.length === 0) {
      if (modoAtual === "vivo" && ativas.length === 0 && Math.random() < 0.24) {
        iniciarCenaDisputaPresa(false);
      } else if (modoAtual === "vivo" && ativas.length === 0 && Math.random() < 0.36) {
        iniciarCenaDancaCortejo(false);
      } else if (modoAtual === "vivo" && ativas.length === 0 && Math.random() < 0.5) {
        iniciarEncontroAranhas(Math.random() < 0.16, false);
      } else if (Math.random() < probs.chanceCacaBarata) {
        iniciarCenaCaca("tarantula_golias", "barata", false);
      } else {
        gerarPresa("barata");
      }
      return;
    }

    // Nível 2 — Incomum (7% a 14,5%): Mosca/Mosquito ou Gota de Orvalho
    if (r >= limIncomum && presasAtivas.length === 0) {
      if (Math.random() < 0.24) {
        iniciarCenaBeberOrvalho(null, false);
        return;
      }
      const inseto = Math.random() < 0.52 ? "mosca" : "mosquito";
      if (Math.random() < probs.chanceCacaInseto) {
        const podeTeia = podeCriarNovaTeia(false);
        const cacadores = inseto === "mosquito"
          ? (podeTeia ? ["tecela_canto", "aranha_joro", "papa_moscas", "nandu", "filhote"] : ["aranha_joro", "papa_moscas", "nandu", "filhote"])
          : (podeTeia ? ["papa_moscas", "aranha_pavao", "nandu", "tecela_canto", "aranha_joro"] : ["papa_moscas", "aranha_pavao", "nandu", "aranha_joro"]);
        const escolhido = cacadores[Math.floor(Math.random() * cacadores.length)];
        iniciarCenaCaca(escolhido, inseto, false);
      } else {
        gerarPresa(inseto);
      }
      return;
    }

    // Se há teia de canto ativa esperando presa, moscas/mosquitos livres podem surgir e testar sua curiosidade (0–10)
    const temTeiaEsperando = teiasCantoPersistentes.some((w) => !w.presaPresa && !w.consumindo && w.progressoSeda > 0.6);
    if (temTeiaEsperando && presasAtivas.length === 0 && Math.random() < 0.28) {
      gerarPresa(Math.random() < 0.5 ? "mosca" : "mosquito");
      return;
    }

    // Nível 1 — Comum (~76% a ~89,5%): Passeio tranquilo de uma das 7 espécies (com Golias ~1-2%!)
    gerarAranha();
  }

  // ==========================================================================
  // 7. CINEMÁTICA E IA DE SOBREVIVÊNCIA DAS 5 PRESAS (ALERTA, EVASÃO, DEFESA, LUTA)
  // ==========================================================================

  function escolherPontoEvasao(presa, predX, predY, distMin, distMax) {
    const W = window.innerWidth || 1200;
    const H = window.innerHeight || 800;
    const margem = Math.max(74, presa.tamPx * 0.72);
    const dx = presa.x - predX;
    const dy = presa.y - predY;
    const angBase = Math.atan2(dy, dx);
    // Tenta escapar num ângulo lateral-oposto (zigue-zague natural) mantendo dentro da tela!
    const desvio = (Math.random() < 0.5 ? 1 : -1) * rand(0.42, 0.95);
    const dist = rand(distMin, distMax);
    let nx = presa.x + Math.cos(angBase + desvio) * dist;
    let ny = presa.y + Math.sin(angBase + desvio) * dist;

    if (nx < margem || nx > W - margem || ny < margem || ny > H - margem) {
      // Se bateu perto da borda, redireciona suavemente para o lado oposto dentro do palco
      nx = Math.max(margem, Math.min(W - margem, W * 0.5 + rand(-W * 0.24, W * 0.24)));
      ny = Math.max(margem, Math.min(H - margem, H * 0.5 + rand(-H * 0.22, H * 0.22)));
    }
    return { x: nx, y: ny };
  }

  function animarAnatomiaPresa(presa, dt, movendo) {
    const t = presa.tempoVida;
    const id = presa.def.id;
    const intensidadeLuta = presa.modo === "capturada" ? presa.lutaIntensidade : 1;

    // 1. Mosca & Mosquito: asas vibrantes + alerta (asas abertas) + esfregar patinhas
    if (id === "mosca" || id === "mosquito") {
      const voando = presa.modo === "livre" || presa.modo === "evadindo" || presa.modo === "escapando";
      const alerta = presa.modo === "alerta";
      // Na teia, alterna rajadas de luta desesperada (0.55s) com pausas exaustas (0.3s)!
      const cicloTeiaAtivo = presa.modo === "presa_na_teia" && ((t % 0.85) < 0.56);
      const debatendo = cicloTeiaAtivo || (presa.modo === "capturada" && presa.vibrandoPresa && intensidadeLuta > 0.08);
      const ampAsa = voando ? 34 : debatendo ? 30 * intensidadeLuta : alerta ? 16 : 3.5;
      const freqAsa = voando ? 72 : debatendo ? 58 : alerta ? 26 : 3;
      const offsetAsa = alerta ? 14 : 0;
      const angA = offsetAsa + Math.sin(t * freqAsa) * ampAsa;
      if (presa.asaEsq) presa.asaEsq.style.transform = `rotate(${(-angA).toFixed(1)}deg)`;
      if (presa.asaDir) presa.asaDir.style.transform = `rotate(${angA.toFixed(1)}deg)`;

      // Mosca pousada e tranquila esfrega as patinhas dianteiras; em alerta para na hora!
      if (id === "mosca") {
        if (presa.modo === "pousada") {
          const esfrega = Math.sin(t * 18) * 14;
          if (presa.pataFEsq) presa.pataFEsq.style.transform = `rotate(${(16 + esfrega).toFixed(1)}deg)`;
          if (presa.pataFDir) presa.pataFDir.style.transform = `rotate(${(-16 - esfrega).toFixed(1)}deg)`;
        } else {
          if (presa.pataFEsq) presa.pataFEsq.style.transform = "rotate(0deg)";
          if (presa.pataFDir) presa.pataFDir.style.transform = "rotate(0deg)";
        }
      }
    }

    // 2. Barata: radar de antenas (assimétricas explorando, apontadas/tremendo em alerta) + marcha 3+3
    if (id === "barata") {
      if (presa.modo === "alerta") {
        const trem = Math.sin(t * 36) * 8;
        if (presa.antenaEsq) presa.antenaEsq.style.transform = `rotate(${(14 + trem).toFixed(1)}deg)`;
        if (presa.antenaDir) presa.antenaDir.style.transform = `rotate(${(-14 - trem).toFixed(1)}deg)`;
      } else {
        const varr = Math.sin(t * (movendo ? 18 : 9)) * 22;
        if (presa.antenaEsq) presa.antenaEsq.style.transform = `rotate(${varr.toFixed(1)}deg)`;
        if (presa.antenaDir) presa.antenaDir.style.transform = `rotate(${(-varr * 0.85 + Math.cos(t * 11) * 10).toFixed(1)}deg)`;
      }
      if (movendo) presa.faseMarcha += dt * (presa.modo === "evadindo" ? 46 : 34);
      for (let i = 0; i < presa.patas.length; i++) {
        const p = presa.patas[i];
        const fase = (p.par % 2 === 0 ? (p.lado === -1 ? 0 : Math.PI) : (p.lado === -1 ? Math.PI : 0));
        const ang = movendo
          ? Math.sin(presa.faseMarcha + fase) * 18
          : presa.vibrandoPresa && intensidadeLuta > 0.08
            ? Math.sin(t * 28 + fase) * 18 * intensidadeLuta
            : 0;
        p.el.style.transform = `rotate(${ang.toFixed(1)}deg)`;
      }
    }

    // 3. Lagartinho: marcha diagonal + alerta (ponta da cauda tremendo + flexão) + chicoteada de cauda na luta!
    if (id === "lagartinho") {
      if (presa.sendoDevoradaPedacos) return;
      if (movendo) presa.faseMarcha += dt * (presa.modo === "evadindo" ? 24 : 16);
      const emAlerta = presa.modo === "alerta";
      const emLuta = presa.modo === "capturada" && presa.vibrandoPresa && intensidadeLuta > 0.06;
      const ampC1 = emLuta ? 26 * intensidadeLuta : movendo ? (presa.modo === "evadindo" ? 24 : 18) : emAlerta ? 4 : 5;
      const ampC3 = emLuta ? 34 * intensidadeLuta : emAlerta ? 22 : ampC1 * 1.25;
      const freqCauda = emLuta ? t * 28 : movendo ? presa.faseMarcha : emAlerta ? t * 22 : t * 2.4;
      if (presa.cauda1) presa.cauda1.style.transform = `rotate(${(Math.sin(freqCauda) * ampC1).toFixed(1)}deg)`;
      if (presa.cauda2) presa.cauda2.style.transform = `rotate(${(Math.sin(freqCauda - 1.05) * ampC1 * 1.15).toFixed(1)}deg)`;
      if (presa.cauda3) presa.cauda3.style.transform = `rotate(${(Math.sin(freqCauda - 2.0) * ampC3).toFixed(1)}deg)`;

      for (let i = 0; i < presa.patas.length; i++) {
        const p = presa.patas[i];
        const fase = (p.par === 0 ? (p.lado === -1 ? 0 : Math.PI) : (p.lado === -1 ? Math.PI : 0));
        const ang = movendo
          ? Math.sin(presa.faseMarcha + fase) * 22
          : emLuta
            ? Math.sin(t * 24 + fase) * 18 * intensidadeLuta
            : 0;
        p.el.style.transform = `rotate(${ang.toFixed(1)}deg)`;
      }

      if (presa.cabecaLagarto) {
        const scan = emAlerta ? Math.sin(t * 10) * 12 : movendo ? Math.sin(presa.faseMarcha) * 5 : Math.sin(t * 2.2) * 8;
        presa.cabecaLagarto.style.transform = `rotate(${scan.toFixed(1)}deg)`;
      }

      // Língua bífida sai rapidamente quando tranquilo ou em alerta!
      if (presa.lingua && presa.modo !== "capturada") {
        presa.linguaTimer -= dt;
        if (presa.linguaTimer <= 0 && presa.linguaAtiva <= 0) {
          presa.linguaAtiva = 0.3;
          presa.linguaTimer = emAlerta ? rand(0.9, 1.6) : rand(2.2, 4.4);
        }
        if (presa.linguaAtiva > 0) {
          presa.linguaAtiva -= dt;
          const p = Math.sin(Math.max(0, presa.linguaAtiva / 0.3) * Math.PI);
          presa.lingua.style.opacity = p.toFixed(2);
          presa.lingua.style.transform = `scaleY(${(0.4 + p * 0.95).toFixed(2)})`;
        } else {
          presa.lingua.style.opacity = "0";
        }
      }
    }

    // 4. Lagarta Gigante: onda peristáltica anterógrada real (cauda -> cabeça) + coluna flexível em curva + postura Esfinge!
    if (id === "lagarta") {
      if (presa.sendoDevoradaPedacos) return;
      if (movendo) {
        presa.faseMarcha += dt * (presa.modo === "evadindo" ? 7.8 : 5.4);
      }
      const emEsfinge = presa.modo === "defesa_presa";
      const emPausaExploracao = !movendo && presa.pausaSprint > 0 && presa.modo === "livre";
      const emLuta = presa.modo === "capturada" && presa.vibrandoPresa && intensidadeLuta > 0.06;
      const curva = presa.curvaSpine || 0;
      const nSegs = presa.segsLagarta.length || 7;

      for (let i = 0; i < nSegs; i++) {
        const seg = presa.segsLagarta[i];
        // u vai de -1 (tórax dianteiro, i=0) a +1 (cauda, i=6)
        const u = (i - 3) / 3;

        if (emEsfinge && i <= 2) {
          // Postura defensiva Sphingidae ("Esfinge"): ergue e balança vigorosamente o tórax de um lado para o outro!
          const balanco = Math.sin(t * 14 - i * 0.4) * (13 - i * 3.4);
          const rotE = Math.sin(t * 14 - i * 0.35) * (18 - i * 4.5);
          seg.style.transform = `translate(${balanco.toFixed(1)}px, ${((3 - i) * 2.2).toFixed(1)}px) rotate(${rotE.toFixed(1)}deg) scale(${(1.1 - i * 0.02).toFixed(3)}, 0.86)`;
        } else if (emPausaExploracao && i <= 2) {
          // Pausa viva de exploração: ergue levemente a frente do corpo e fareja para a esquerda e direita!
          const tateioLat = Math.sin(t * 5.2 - i * 0.45) * (9.5 - i * 2.8);
          const rotExpl = Math.sin(t * 5.2 - i * 0.4) * (13 - i * 3.5);
          const resp = Math.sin(t * 2.6 + i * 0.5) * 0.03;
          seg.style.transform = `translate(${tateioLat.toFixed(1)}px, ${(-1.5 + i * 0.5).toFixed(1)}px) rotate(${rotExpl.toFixed(1)}deg) scale(${(1.03 + resp).toFixed(3)}, ${(0.97 - resp).toFixed(3)})`;
        } else {
          // Onda peristáltica viajante da cauda (i=6) até a cabeça (i=0):
          // Fase atrasada por segmento para que a contração percorra visivelmente todo o corpo!
          const faseSeg = presa.faseMarcha - (nSegs - 1 - i) * 0.78;
          const onda = movendo
            ? Math.sin(faseSeg)
            : emLuta
              ? Math.sin(t * 17 + i * 0.85) * 1.2 * intensidadeLuta
              : Math.sin(t * 2.1 + i * 0.55) * 0.28;
          const ondaCos = movendo ? Math.cos(faseSeg) : 0;

          // Quando a onda passa pelo anel: ele avança (-Y), estica longitudinalmente e depois comprime lateralmente (conservação de volume!)
          const dy = movendo ? -onda * 6.8 - Math.max(0, ondaCos) * 2.4 : onda * 2.2;
          const sx = 1 - onda * 0.115 + Math.max(0, -onda) * 0.04;
          const sy = 1 + onda * 0.145;

          // Coluna articulada em curva ("S" suave + curvatura real das manobras): elimina 100% o aspecto de "robozinho" rígido!
          const arcoCurvaX = (1 - u * u) * curva * 13.5;
          const serpenteioX = movendo
            ? Math.sin(presa.faseMarcha * 0.5 - i * 0.65) * (3.8 + (i === 0 || i === 6 ? 1.4 : 0))
            : emLuta
              ? Math.sin(t * 16 + i * 0.9) * 9.5 * intensidadeLuta
              : Math.sin(t * 1.9 + i * 0.6) * 1.1;
          const dx = arcoCurvaX + serpenteioX;

          const rotCurva = -u * curva * 20;
          const rotOnda = movendo
            ? Math.cos(presa.faseMarcha * 0.5 - i * 0.65) * 6.5
            : emLuta
              ? Math.sin(t * 15 + i) * 14 * intensidadeLuta
              : Math.sin(t * 1.9 + i * 0.5) * 1.8;
          const rotTotal = rotCurva + rotOnda;

          seg.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) rotate(${rotTotal.toFixed(1)}deg) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
        }
      }

      if (presa.cabecaLagarta) {
        // A cabeça lidera a curva da coluna, avança com a onda torácica (i=0) e tateia ativamente o caminho!
        const faseCab = presa.faseMarcha - (nSegs - 1) * 0.78 + 0.55;
        const ondaCab = movendo ? Math.sin(faseCab) : Math.sin(t * 2.4) * 0.25;
        const dyCab = emEsfinge
          ? 4.2
          : movendo
            ? -ondaCab * 7.4 - 1.5
            : -1.0;
        const dxCab = emEsfinge
          ? Math.sin(t * 14) * 15
          : emPausaExploracao
            ? Math.sin(t * 5.2) * 12.5
            : movendo
              ? curva * 9.5 + Math.sin(presa.faseMarcha * 0.5 + 0.4) * 5.2 + Math.sin(t * 4.6) * 2.8
              : Math.sin(t * 2.8) * 3.2;
        const rotCab = emEsfinge
          ? Math.sin(t * 14) * 26
          : emPausaExploracao
            ? Math.sin(t * 5.2) * 22
            : movendo
              ? curva * 24 + Math.sin(t * 4.6) * 13
              : Math.sin(t * 3.1) * 9;
        const escCabY = movendo ? 1 + ondaCab * 0.08 : 1;
        presa.cabecaLagarta.style.transform = `translate(${dxCab.toFixed(2)}px, ${dyCab.toFixed(2)}px) rotate(${rotCab.toFixed(1)}deg) scale(1, ${escCabY.toFixed(3)})`;
      }
    }

    if (presa.casuloEl) {
      presa.casuloEl.style.opacity = Math.max(0, Math.min(1, presa.casuloProgresso)).toFixed(2);
    }
  }

  function atualizarAtracaoCuriosidadeTeia(presa) {
    if (!presa || !presa.def.voadora) return false;
    if (presa.atraidaParaTeia && (!teiasCantoPersistentes.includes(presa.atraidaParaTeia) || presa.atraidaParaTeia.presaPresa || presa.atraidaParaTeia.consumindo)) {
      presa.atraidaParaTeia = null;
    }
    if (!presa.atraidaParaTeia && !presa.teiaAncora && !presa.emDisputa && !presa.cacador && !presa._curiosidadeAvaliada) {
      const webDisp = teiasCantoPersistentes.find((w) => !w.presaPresa && !w.consumindo && w.progressoSeda > 0.6);
      if (webDisp) {
        presa._curiosidadeAvaliada = true;
        const chanceCuriosidade = Math.max(0, Math.min(1, (presa.curiosidade || 0) / 10));
        if (Math.random() < chanceCuriosidade) {
          const angCentro = Math.atan2(webDisp.py - webDisp.vy, webDisp.px - webDisp.vx) + rand(-0.38, 0.38);
          const distTeia = webDisp.raioTeia * rand(0.35, 0.72);
          presa.atraidaParaTeia = webDisp;
          presa.alvoX = webDisp.vx + Math.cos(angCentro) * distTeia;
          presa.alvoY = webDisp.vy + Math.sin(angCentro) * distTeia;
          presa.pousosRestantes = 0;
        }
      }
    }
    return Boolean(presa.teiaAncora || presa.atraidaParaTeia);
  }

  function atualizarPresa(presa, dt) {
    presa.tempoVida += dt;
    if (presa.cooldownAlerta > 0) presa.cooldownAlerta -= dt;
    presa.escalaExtraX = 1;
    presa.escalaExtraY = 1;

    let movendo = false;
    let terminado = false;
    const prevX = presa.x;
    const prevY = presa.y;
    const pred = presa.cacador && ativas.includes(presa.cacador) ? presa.cacador : null;

    // 0. Presa enroscada em uma teia de canto persistente: debate-se freneticamente vibrando os fios!
    if (presa.modo === "presa_na_teia_persistente") {
      const web = presa.teiaPresa;
      const intensidadeDebate = Math.max(0.08, 1 - (presa.casuloProgresso || 0));
      const tremX = Math.sin(presa.tempoVida * 56) * 3.8 * intensidadeDebate;
      const tremY = Math.cos(presa.tempoVida * 49) * 3.4 * intensidadeDebate;
      presa.x = (presa.anchorX != null ? presa.anchorX : presa.x) + tremX;
      presa.y = (presa.anchorY != null ? presa.anchorY : presa.y) + tremY;
      presa.angulo += Math.sin(presa.tempoVida * 42) * 180 * dt * intensidadeDebate;
      if (web && intensidadeDebate > 0.2) {
        web.webVibVel += Math.sin(presa.tempoVida * 38) * 190 * intensidadeDebate * dt;
      }
      animarAnatomiaPresa(presa, dt, intensidadeDebate > 0.25);
      const meiaP = presa.tamPx / 2;
      const escP = presa._escalaConsumo != null ? presa._escalaConsumo : 1;
      presa.wrap.style.transform = `translate3d(${(presa.x - meiaP).toFixed(1)}px, ${(presa.y - meiaP).toFixed(1)}px, 0) rotate(${presa.angulo.toFixed(1)}deg) scale(${escP.toFixed(3)})`;
      return;
    }

    // Detecção ativa do predador enquanto a presa está tranquila/pousada/livre
    if (
      pred &&
      !pred.fugindo &&
      presa.esquivasRestantes > 0 &&
      presa.cooldownAlerta <= 0 &&
      (presa.modo === "pousada" || presa.modo === "livre") &&
      presa.casuloProgresso < 0.2
    ) {
      const c = pred.caca;
      // Aranha-Pavão ultra-furtiva ou predador congelado em estátua NÃO dispara o alerta!
      const predFurtivo = c && (c.furtiva || c.congeladaFurtiva > 0 || c.fase === "aguardando_teia");
      const distPred = Math.hypot(pred.estado.x - presa.x, pred.estado.y - presa.y);
      const raioAlerta = presa.def.id === "lagartinho" ? 275 : presa.def.id === "barata" ? 240 : presa.def.id === "lagarta" ? 215 : 172;

      if (!predFurtivo && distPred < raioAlerta) {
        if (presa.def.id === "lagarta") {
          presa.modo = "defesa_presa";
          presa.tempoDefesaPresa = 0.92;
        } else {
          presa.modo = "alerta";
          presa.tempoAlerta = presa.def.voadora ? rand(0.42, 0.65) : rand(0.45, 0.72);
        }
        // Vira de lado ou na direção do predador ao perceber perigo
        const angPred = (Math.atan2(pred.estado.y - presa.y, pred.estado.x - presa.x) * 180) / Math.PI + 90;
        presa.anguloAlvo = presa.def.id === "lagartinho" ? angPred + 72 : angPred;
      }
    }

    if (presa.modo === "capturada") {
      animarAnatomiaPresa(presa, dt, false);
    } else if (presa.emDisputa) {
      // Enquanto vem de fora da tela para a arena da disputa, voa/corre suavemente até o centro; depois fica encurralada!
      const disp = presa.disputaRef;
      let andandoNervosa = false;
      if (disp && isFinite(disp.centroX) && isFinite(disp.centroY)) {
        const distCentro = Math.hypot(disp.centroX - presa.x, disp.centroY - presa.y);
        if (distCentro > 30) {
          const dxC = disp.centroX - presa.x;
          const dyC = disp.centroY - presa.y;
          const velChegada = Math.max(145, presa.def.velocidadeBase * 1.35);
          const passoC = Math.min(distCentro, velChegada * dt);
          presa.x += (dxC / distCentro) * passoC;
          presa.y += (dyC / distCentro) * passoC;
          presa.anguloAlvo = (Math.atan2(dyC, dxC) * 180) / Math.PI + 90 + Math.sin(presa.tempoVida * 12) * 10;
          andandoNervosa = true;
        } else {
          const perpX = -Math.sin(disp.eixoRad);
          const perpY = Math.cos(disp.eixoRad);
          // Desloca-se para o lado livre perpendicular ao eixo de confronto (até ~22 px do centro)
          const ladoFuga = disp.sentidoOrbita * -1;
          const pulso = 0.55 + Math.sin(presa.tempoVida * 3.4) * 0.45;
          const offsetLat = disp.fase === "convergindo" ? 5 : 15 + pulso * 9;
          const microX = Math.cos(presa.tempoVida * 7.2) * 4;
          const microY = Math.sin(presa.tempoVida * 6.5) * 4;
          const destX = disp.centroX + perpX * ladoFuga * offsetLat + microX;
          const destY = disp.centroY + perpY * ladoFuga * offsetLat + microY;
          const dxN = destX - presa.x;
          const dyN = destY - presa.y;
          const distN = Math.hypot(dxN, dyN);
          if (distN > 1.2) {
            const passo = Math.min(distN, 42 * dt);
            presa.x += (dxN / distN) * passo;
            presa.y += (dyN / distN) * passo;
            presa.anguloAlvo = (Math.atan2(dyN, dxN) * 180) / Math.PI + 90 + Math.sin(presa.tempoVida * 18) * 14;
            andandoNervosa = true;
          } else {
            presa.anguloAlvo = presa.angulo + Math.sin(presa.tempoVida * 15) * 16;
          }
        }
      } else {
        presa.anguloAlvo = presa.angulo + Math.sin(presa.tempoVida * 16) * 10;
      }
      animarAnatomiaPresa(presa, dt, andandoNervosa);
    } else if (presa.modo === "presa_na_teia") {
      // Luta em ciclos alternados na teia de canto + emite ondas de vibração radiais!
      const emRajada = (presa.tempoVida % 0.85) < 0.56;
      const vib = presa.casuloProgresso > 0.72 ? 0.25 : emRajada ? 3.1 : 0.45;
      presa.x = presa.alvoX + Math.sin(presa.tempoVida * 48) * vib;
      presa.y = presa.alvoY + Math.cos(presa.tempoVida * 41) * vib;
      presa.anguloAlvo = presa.angulo + Math.sin(presa.tempoVida * 22) * (emRajada ? 16 : 2);
      presa.ultimoPulsoVib += dt;
      if (emRajada && presa.casuloProgresso < 0.65 && presa.ultimoPulsoVib >= 0.42) {
        presa.ultimoPulsoVib = 0;
        criarOndaVibracao(presa.alvoX, presa.alvoY, "teia");
      }
      animarAnatomiaPresa(presa, dt, false);
    } else if (presa.modo === "alerta") {
      presa.tempoAlerta -= dt;
      // Lagartinho faz 2 micro-flexões territoriais rápidas em alerta!
      if (presa.def.id === "lagartinho") {
        const flex = Math.sin(presa.tempoVida * 16) * 0.05;
        presa.escalaExtraX = 1 + flex;
        presa.escalaExtraY = 1 - flex * 0.6;
      }
      if (presa.tempoAlerta <= 0) {
        const distPred = pred ? Math.hypot(pred.estado.x - presa.x, pred.estado.y - presa.y) : 999;
        const raioEvasao = presa.def.id === "lagartinho" ? 235 : presa.def.id === "barata" ? 205 : 155;
        if (pred && distPred < raioEvasao && presa.esquivasRestantes > 0) {
          // Dispara manobra evasiva curta!
          presa.esquivasRestantes -= 1;
          presa.cooldownAlerta = 2.6;
          const dest = escolherPontoEvasao(
            presa,
            pred.estado.x,
            pred.estado.y,
            presa.def.voadora ? 110 : 155,
            presa.def.voadora ? 185 : 240
          );
          presa.origemEvadeX = presa.x;
          presa.origemEvadeY = presa.y;
          presa.alvoX = dest.x;
          presa.alvoY = dest.y;
          presa.puloEvadeT = 0;
          presa.tempoEvadindo = 0;
          presa.modo = "evadindo";
          if (!presa.def.voadora) criarOndaVibracao(presa.x, presa.y, "solo");
        } else {
          presa.cooldownAlerta = 1.6;
          presa.modo = presa.def.voadora ? "pousada" : "livre";
        }
      }
      animarAnatomiaPresa(presa, dt, false);
    } else if (presa.modo === "defesa_presa") {
      // Lagarta Gigante em postura defensiva "Esfinge" antes de rastejar em curva evasiva!
      presa.tempoDefesaPresa -= dt;
      if (presa.tempoDefesaPresa <= 0) {
        presa.esquivasRestantes -= 1;
        presa.cooldownAlerta = 3.2;
        if (pred) {
          const dest = escolherPontoEvasao(presa, pred.estado.x, pred.estado.y, 110, 165);
          presa.alvoX = dest.x;
          presa.alvoY = dest.y;
        }
        presa.tempoEvadindo = 0;
        presa.modo = "evadindo";
      }
      animarAnatomiaPresa(presa, dt, false);
    } else if (presa.modo === "evadindo") {
      presa.tempoEvadindo += dt;
      movendo = true;
      const fatorFio = Math.max(0.28, 1 - presa.casuloProgresso * 0.85);

      if (presa.def.voadora) {
        // Voo evasivo curto em arco ("hop-flight") com elevação visual!
        presa.puloEvadeT = Math.min(1, presa.puloEvadeT + dt * 1.65 * fatorFio);
        const ease = 1 - Math.pow(1 - presa.puloEvadeT, 2);
        const arco = Math.sin(presa.puloEvadeT * Math.PI);
        presa.x = lerp(presa.origemEvadeX, presa.alvoX, ease);
        presa.y = lerp(presa.origemEvadeY, presa.alvoY, ease) - arco * 24;
        presa.escalaExtraX = 1 + arco * 0.22;
        presa.escalaExtraY = 1 + arco * 0.22;
        presa.anguloAlvo = (Math.atan2(presa.alvoY - presa.origemEvadeY, presa.alvoX - presa.origemEvadeX) * 180) / Math.PI + 90;
        if (presa.puloEvadeT >= 1) {
          presa.modo = "pousada";
          presa.tempoPausa = 0;
        }
      } else {
        // Fuga terrestre em zigue-zague (Barata / Lagartinho / Lagarta) emitindo ondas no chão!
        const dx = presa.alvoX - presa.x;
        const dy = presa.alvoY - presa.y;
        const dist = Math.hypot(dx, dy);
        const multVel = presa.def.id === "lagartinho" ? 1.85 : presa.def.id === "barata" ? 1.7 : 1.45;
        const vel = presa.def.velocidadeBase * multVel * fatorFio;
        if (dist <= vel * dt + 14 || presa.tempoEvadindo >= 2.6) {
          presa.modo = "pousada";
          presa.tempoPausa = 0;
        } else {
          const zig = presa.def.id === "barata" ? Math.sin(presa.tempoVida * 16) * 44 : presa.def.id === "lagartinho" ? Math.sin(presa.tempoVida * 9) * 32 : 0;
          presa.x += ((dx / dist) * vel - (dy / dist) * zig) * dt;
          presa.y += ((dy / dist) * vel + (dx / dist) * zig) * dt;
          presa.anguloAlvo = (Math.atan2(presa.y - prevY, presa.x - prevX) * 180) / Math.PI + 90;

          presa.ultimoPulsoVib += dt;
          if (presa.ultimoPulsoVib >= 0.48) {
            presa.ultimoPulsoVib = 0;
            criarOndaVibracao(presa.x, presa.y, "solo");
          }
        }
      }
      animarAnatomiaPresa(presa, dt, movendo);
    } else if (presa.modo === "pousada") {
      presa.tempoPausa += dt;
      // Barata não fica parada por muito tempo: logo volta a errar como "barata tonta"!
      if (presa.def.id === "barata") {
        if (presa.tempoPausa >= rand(0.42, 0.82)) {
          presa.modo = "livre";
          presa.barataPausaTimer = 0;
          presa.barataDirAlvo = (presa.barataDirAng || 0) + (Math.random() < 0.5 ? 1 : -1) * rand(0.7, 1.9);
        }
      } else if (presa.def.id === "mosca") {
        // Mosca pousada alterna esfregar patinhas, micro-giros nervosos e passinhos curtos a pé!
        presa.microGiroTimer -= dt;
        if (presa.microGiroTimer <= 0) {
          presa.microGiroTimer = rand(0.65, 1.45);
          presa.anguloAlvo += (Math.random() < 0.5 ? 1 : -1) * rand(26, 74);
          if (Math.random() < 0.45 && !presa.emDisputa) {
            presa.caminhandoPousada = rand(0.22, 0.44);
          }
        }
        if (presa.caminhandoPousada > 0) {
          presa.caminhandoPousada -= dt;
          const radM = ((presa.angulo - 90) * Math.PI) / 180;
          presa.x += Math.cos(radM) * 34 * dt;
          presa.y += Math.sin(radM) * 34 * dt;
          movendo = true;
        }
        // Após pouso curto, decola em voo errático para outro ponto da tela se ainda tiver pousos!
        if (presa.pousosRestantes > 0 && presa.tempoPausa >= rand(1.9, 3.1) && (!pred || !pred.caca || pred.caca.fase === "detectando")) {
          const W = window.innerWidth || 1200;
          const H = window.innerHeight || 800;
          presa.pousosRestantes -= 1;
          presa.alvoX = rand(W * 0.22, W * 0.78);
          presa.alvoY = rand(H * 0.22, H * 0.76);
          presa.rumoAng = Math.atan2(presa.alvoY - presa.y, presa.alvoX - presa.x) + (Math.random() < 0.5 ? 1 : -1) * rand(0.65, 1.35);
          presa.timerManobra = rand(0.25, 0.52);
          presa.modo = "livre";
          presa.tempoPausa = 0;
        }
      } else if (presa.def.id === "mosquito") {
        presa.microGiroTimer -= dt;
        if (presa.microGiroTimer <= 0) {
          presa.microGiroTimer = rand(0.9, 1.8);
          presa.anguloAlvo += (Math.random() < 0.5 ? 1 : -1) * rand(18, 42);
        }
        if (presa.pousosRestantes > 0 && presa.tempoPausa >= rand(2.1, 3.3) && (!pred || !pred.caca || pred.caca.fase === "detectando")) {
          const W = window.innerWidth || 1200;
          const H = window.innerHeight || 800;
          presa.pousosRestantes -= 1;
          presa.alvoX = rand(W * 0.24, W * 0.76);
          presa.alvoY = rand(H * 0.22, H * 0.76);
          presa.rumoAng = Math.atan2(presa.alvoY - presa.y, presa.alvoX - presa.x) + rand(-0.9, 0.9);
          presa.modo = "livre";
          presa.tempoPausa = 0;
        }
      } else if (presa.def.id === "lagartinho" || presa.def.id === "lagarta") {
        // Lagartinho e Lagarta nunca ficam congelados eternamente após evadir — logo retomam sua marcha natural!
        if (presa.tempoPausa >= (presa.def.id === "lagartinho" ? 1.05 : 1.25)) {
          presa.modo = "livre";
          presa.tempoPausa = 0;
          presa.rumoAng += (Math.random() < 0.5 ? 1 : -1) * rand(0.45, 1.15);
        }
      }
      if (presa.tempoPausa >= presa.duracaoPouso && (!pred || pred.fugindo)) {
        presa.modo = "escapando";
      }
      animarAnatomiaPresa(presa, dt, movendo);
    } else if (presa.modo === "escapando") {
      movendo = true;
      const dx = presa.xSaida - presa.x;
      const dy = presa.ySaida - presa.y;
      const dist = Math.hypot(dx, dy);
      const multEsc = presa.def.id === "lagarta" ? 1.25 : presa.def.voadora ? 1.85 : 1.75;
      const vel = presa.def.velocidadeBase * multEsc;
      if (estaForaDaTela(presa.x, presa.y, presa.tamPx)) {
        terminado = true;
      } else if (dist <= vel * dt + 12) {
        const novaSaida = bordaMaisProxima(presa.x, presa.y, Math.max(80, presa.tamPx * 1.5));
        presa.xSaida = novaSaida.x;
        presa.ySaida = novaSaida.y;
      } else {
        const angSaida = Math.atan2(dy, dx);
        const zig =
          presa.def.id === "mosca"
            ? Math.sin(presa.tempoVida * 13) * 0.62 + Math.cos(presa.tempoVida * 7.5) * 0.28
            : presa.def.id === "mosquito"
              ? Math.sin(presa.tempoVida * 6.5) * 0.55 + Math.sin(presa.tempoVida * 11.2) * 0.22
              : presa.def.id === "lagartinho"
                ? Math.sin(presa.tempoVida * 8.5) * 0.34
                : Math.sin(presa.tempoVida * 4.5) * 0.22;
        const angMove = angSaida + zig;
        presa.x += Math.cos(angMove) * vel * dt;
        presa.y += Math.sin(angMove) * vel * dt;
        presa.anguloAlvo = (angMove * 180) / Math.PI + 90;
        if (presa.def.voadora) {
          presa.escalaExtraX = 1.12;
          presa.escalaExtraY = 1.12;
        }
      }
      animarAnatomiaPresa(presa, dt, movendo);
    } else if (presa.def.id === "barata") {
      // Comportamento autêntico de "barata tonta": rajadas curtas + guinadas orgânicas + paradas súbitas!
      const W = window.innerWidth || 1200;
      const H = window.innerHeight || 800;
      const margem = 68;
      presa.barataTempoErrando += dt;

      if (presa.barataPausaTimer > 0) {
        presa.barataPausaTimer -= dt;
        if (presa.barataPausaTimer <= 0) {
          presa.barataDirAlvo = presa.barataDirAng + (Math.random() < 0.5 ? 1 : -1) * rand(0.68, 2.05);
          presa.barataTrocaDirTimer = rand(0.32, 0.74);
        }
      } else {
        movendo = true;
        presa.barataTrocaDirTimer -= dt;
        if (presa.barataTrocaDirTimer <= 0) {
          if (Math.random() < 0.38) {
            presa.barataPausaTimer = rand(0.26, 0.68);
          } else {
            presa.barataDirAlvo = presa.barataDirAng + (Math.random() < 0.5 ? 1 : -1) * rand(0.65, 1.95);
            if (pred && pred.caca && ["chegando_toca", "armando_fios", "esperando_fios", "congelando_alinhando"].includes(pred.caca.fase)) {
              const ptAlvo = pred.caca.pontoEmboscada || pred.estado;
              const angAlvoFios = Math.atan2(ptAlvo.y - presa.y, ptAlvo.x - presa.x);
              const diff = Math.atan2(Math.sin(angAlvoFios - presa.barataDirAng), Math.cos(angAlvoFios - presa.barataDirAng));
              presa.barataDirAlvo = presa.barataDirAng + diff * rand(0.58, 0.88);
            }
          }
          presa.barataTrocaDirTimer = rand(0.3, 0.72);
        }

        // Rebote orgânico nas margens mantendo dentro da tela
        if (presa.x < margem && Math.cos(presa.barataDirAlvo) < 0) {
          presa.barataDirAlvo = rand(-0.95, 0.95);
        } else if (presa.x > W - margem && Math.cos(presa.barataDirAlvo) > 0) {
          presa.barataDirAlvo = Math.PI + rand(-0.95, 0.95);
        }
        if (presa.y < margem && Math.sin(presa.barataDirAlvo) < 0) {
          presa.barataDirAlvo = Math.PI * 0.5 + rand(-0.95, 0.95);
        } else if (presa.y > H - margem && Math.sin(presa.barataDirAlvo) > 0) {
          presa.barataDirAlvo = -Math.PI * 0.5 + rand(-0.95, 0.95);
        }

        // Giro fluido porém rápido (sem salto brusco artificial de 1 frame)
        const diffBar = Math.atan2(Math.sin(presa.barataDirAlvo - presa.barataDirAng), Math.cos(presa.barataDirAlvo - presa.barataDirAng));
        presa.barataDirAng += diffBar * Math.min(1, dt * 13);

        const rajada = 0.92 + Math.abs(Math.sin(presa.tempoVida * 5.2)) * 0.45;
        const velBarata = presa.def.velocidadeBase * rajada;
        presa.x += Math.cos(presa.barataDirAng) * velBarata * dt;
        presa.y += Math.sin(presa.barataDirAng) * velBarata * dt;
        presa.anguloAlvo = (presa.barataDirAng * 180) / Math.PI + 90;

        presa.ultimoPulsoVib += dt;
        if (presa.ultimoPulsoVib >= 0.62) {
          presa.ultimoPulsoVib = 0;
          criarOndaVibracao(presa.x, presa.y, "solo");
        }
      }

      if (!pred && presa.barataTempoErrando > 9.5) {
        presa.modo = "escapando";
      }
      animarAnatomiaPresa(presa, dt, movendo);
    } else if (presa.def.id === "mosca") {
      // MOSCA DOMÉSTICA: voo em guinadas bruscas ("saccades") + loops rápidos até pousar (ou entrar na teia por curiosidade 0–10)!
      presa.tempoLivreTotal += dt;
      const guiadaTeia = atualizarAtracaoCuriosidadeTeia(presa);
      const dx = presa.alvoX - presa.x;
      const dy = presa.alvoY - presa.y;
      const dist = Math.hypot(dx, dy);
      const teiaProntaMosca = !presa.teiaAncora || !pred || !pred.estado || pred.estado.progressoSeda == null || pred.estado.progressoSeda >= 0.55;

      if (dist <= (guiadaTeia ? 28 : 22) && (presa.tempoLivreTotal > 1.2 || guiadaTeia) && teiaProntaMosca) {
        if (presa.teiaAncora) {
          presa.modo = "presa_na_teia";
          criarOndaVibracao(presa.alvoX, presa.alvoY, "teia");
        } else if (!presa.atraidaParaTeia) {
          presa.jaPousou = true;
          presa.modo = "pousada";
          presa.tempoPausa = 0;
        }
      } else {
        movendo = true;
        presa.timerManobra -= dt;
        const angAlvo = Math.atan2(dy, dx);
        if (presa.timerManobra <= 0) {
          // Guinada brusca de 45°–110° em zigue-zague/arco ao redor da direção geral!
          const pesoGuia = guiadaTeia ? 0.82 : dist < 110 ? 0.72 : 0.42;
          const desvioSaccade = (Math.random() < 0.5 ? 1 : -1) * rand(0.65, 1.55) * (1 - pesoGuia * 0.55);
          const diff = Math.atan2(Math.sin(angAlvo - presa.rumoAng), Math.cos(angAlvo - presa.rumoAng));
          presa.rumoAng += diff * pesoGuia + desvioSaccade;
          presa.curvaturaAng = (Math.random() < 0.5 ? 1 : -1) * rand(1.1, 2.8);
          presa.timerManobra = rand(0.24, 0.56);
        }
        // Curva contínua + leve atração suave ao ponto de pouso/teia
        const diffGuia = Math.atan2(Math.sin(angAlvo - presa.rumoAng), Math.cos(angAlvo - presa.rumoAng));
        const forcaGuiaM = guiadaTeia ? 4.8 : dist < 130 ? 3.8 : 1.7;
        presa.rumoAng += (presa.curvaturaAng * (guiadaTeia ? 0.4 : 1) + diffGuia * forcaGuiaM) * dt;

        const vel = presa.def.velocidadeBase * (0.95 + Math.abs(Math.sin(presa.tempoVida * 6.5)) * 0.35);
        presa.x += Math.cos(presa.rumoAng) * vel * dt;
        presa.y += Math.sin(presa.rumoAng) * vel * dt;
        presa.anguloAlvo = (presa.rumoAng * 180) / Math.PI + 90;
        // Elevação visual de voo (diminui suavemente ao aproximar do pouso)
        const fatorAlt = Math.min(1, dist / 90);
        const escVoo = 1 + fatorAlt * (0.14 + Math.sin(presa.tempoVida * 12) * 0.04);
        presa.escalaExtraX = escVoo;
        presa.escalaExtraY = escVoo;
      }
      animarAnatomiaPresa(presa, dt, movendo);
    } else if (presa.def.id === "mosquito") {
      // MOSQUITO: voo flutuante sinuoso (ondas duplas) + pairadas curtas (ou atraído à teia por curiosidade 0–10)!
      presa.tempoLivreTotal += dt;
      const guiadaTeia = atualizarAtracaoCuriosidadeTeia(presa);
      const dx = presa.alvoX - presa.x;
      const dy = presa.alvoY - presa.y;
      const dist = Math.hypot(dx, dy);
      const teiaProntaMosq = !presa.teiaAncora || !pred || !pred.estado || pred.estado.progressoSeda == null || pred.estado.progressoSeda >= 0.55;

      if (dist <= (guiadaTeia ? 28 : 22) && (presa.tempoLivreTotal > 1.5 || guiadaTeia) && teiaProntaMosq) {
        if (presa.teiaAncora) {
          presa.modo = "presa_na_teia";
          criarOndaVibracao(presa.alvoX, presa.alvoY, "teia");
        } else if (!presa.atraidaParaTeia) {
          presa.jaPousou = true;
          presa.modo = "pousada";
          presa.tempoPausa = 0;
        }
      } else {
        movendo = true;
        presa.timerManobra -= dt;
        if (presa.timerHover > 0 && !guiadaTeia) {
          // Pairando no ar (hovering) subindo e descendo suavemente!
          presa.timerHover -= dt;
          presa.x += Math.sin(presa.tempoVida * 5.2) * 16 * dt;
          presa.y += Math.cos(presa.tempoVida * 6.8) * 18 * dt;
          presa.anguloAlvo += Math.sin(presa.tempoVida * 4.4) * 35 * dt;
        } else {
          if (presa.timerManobra <= 0) {
            if (!guiadaTeia && Math.random() < 0.32 && dist > 65) {
              presa.timerHover = rand(0.32, 0.62);
            } else {
              presa.curvaturaAng = (Math.random() < 0.5 ? 1 : -1) * rand(0.9, 2.1);
            }
            presa.timerManobra = rand(0.48, 1.05);
          }
          const angAlvo = Math.atan2(dy, dx);
          const diffGuia = Math.atan2(Math.sin(angAlvo - presa.rumoAng), Math.cos(angAlvo - presa.rumoAng));
          const bob = Math.sin(presa.tempoVida * 4.3) * 1.45 + Math.sin(presa.tempoVida * 9.1) * 0.65;
          const forcaGuia = guiadaTeia ? 4.6 : dist < 140 ? 3.2 : 1.5;
          presa.rumoAng += ((presa.curvaturaAng * 0.7 + bob) * (guiadaTeia ? 0.45 : 1) + diffGuia * forcaGuia) * dt;

          const vel = presa.def.velocidadeBase * (0.72 + Math.sin(presa.tempoVida * 3.8) * 0.25);
          presa.x += Math.cos(presa.rumoAng) * vel * dt;
          presa.y += Math.sin(presa.rumoAng) * vel * dt;
          presa.anguloAlvo = (presa.rumoAng * 180) / Math.PI + 90;
        }
        const escMosq = 1.04 + Math.sin(presa.tempoVida * 6.2) * 0.07;
        presa.escalaExtraX = escMosq;
        presa.escalaExtraY = escMosq;
      }
      animarAnatomiaPresa(presa, dt, movendo);
    } else if (presa.def.id === "lagartinho") {
      // LAGARTINHO: locomoção reptiliana Stop-and-Go (corridinhas curtas em arco + congelamentos com língua bífida!)
      const W = window.innerWidth || 1200;
      const H = window.innerHeight || 800;
      const margem = 92;
      presa.tempoLivreTotal += dt;

      const foraMargemLag = presa.x < 45 || presa.x > W - 45 || presa.y < 45 || presa.y > H - 45;
      if (presa.pausaSprint > 0 && !foraMargemLag) {
        // Congelado em vigilância — só a cabeça e a língua bífida se movem!
        presa.pausaSprint -= dt;
        if (presa.pausaSprint <= 0) {
          presa.sprintRestante = rand(0.58, 1.15);
          presa.curvaturaAng = (Math.random() < 0.5 ? 1 : -1) * rand(0.45, 1.25);
          // Vira para nova direção natural (ou em direção ao palco/fios da Golias)
          if (pred && pred.caca && ["chegando_toca", "armando_fios", "esperando_fios", "congelando_alinhando"].includes(pred.caca.fase)) {
            const ptAlvo = pred.caca.pontoEmboscada || pred.estado;
            const angFios = Math.atan2(ptAlvo.y - presa.y, ptAlvo.x - presa.x);
            presa.rumoAng = angFios + rand(-0.35, 0.35);
          } else {
            presa.rumoAng += (Math.random() < 0.5 ? 1 : -1) * rand(0.55, 1.38);
          }
        }
      } else {
        if (foraMargemLag) {
          presa.pausaSprint = 0;
          presa.rumoAng = Math.atan2(presa.alvoY - presa.y, presa.alvoX - presa.x);
        }
        movendo = true;
        presa.sprintRestante -= dt;
        if (presa.sprintRestante <= 0 && !foraMargemLag) {
          presa.pausaSprint = rand(0.72, 1.38);
        } else {
          if (presa.sprintRestante <= 0) presa.sprintRestante = 0.8;
          // Mantém dentro da tela com desvio suave nas bordas
          if (presa.x < margem && Math.cos(presa.rumoAng) < 0) presa.rumoAng = rand(-0.75, 0.75);
          else if (presa.x > W - margem && Math.cos(presa.rumoAng) > 0) presa.rumoAng = Math.PI + rand(-0.75, 0.75);
          if (presa.y < margem && Math.sin(presa.rumoAng) < 0) presa.rumoAng = Math.PI * 0.5 + rand(-0.75, 0.75);
          else if (presa.y > H - margem && Math.sin(presa.rumoAng) > 0) presa.rumoAng = -Math.PI * 0.5 + rand(-0.75, 0.75);

          presa.rumoAng += presa.curvaturaAng * dt;
          const velLag = presa.def.velocidadeBase * 1.48;
          presa.x += Math.cos(presa.rumoAng) * velLag * dt;
          presa.y += Math.sin(presa.rumoAng) * velLag * dt;
          presa.anguloAlvo = (presa.rumoAng * 180) / Math.PI + 90;

          if (pred && pred.especie.id === "tarantula_golias") {
            presa.ultimoPulsoVib += dt;
            if (presa.ultimoPulsoVib >= 0.65) {
              presa.ultimoPulsoVib = 0;
              criarOndaVibracao(presa.x, presa.y, "solo");
            }
          }
        }
      }

      if (!pred && presa.tempoLivreTotal > 11.5) {
        presa.modo = "escapando";
      }
      animarAnatomiaPresa(presa, dt, movendo);
    } else {
      // LAGARTA GIGANTE: rastejo peristáltico vivo em curvas sinuosas + pausas erguendo o tórax e tateando com a cabeça!
      const W = window.innerWidth || 1200;
      const H = window.innerHeight || 800;
      const margem = 92;
      presa.tempoLivreTotal += dt;

      const foraMargemCat = presa.x < 45 || presa.x > W - 45 || presa.y < 45 || presa.y > H - 45;
      if (presa.pausaSprint > 0 && !foraMargemCat) {
        // Pausa de exploração viva: ergue os anéis dianteiros e balança a cabeça escolhendo a próxima curva!
        presa.pausaSprint -= dt;
        if (presa.pausaSprint <= 0) {
          presa.sprintRestante = rand(2.1, 3.4);
          presa.curvaturaAng = (Math.random() < 0.5 ? 1 : -1) * rand(0.32, 0.74);
          if (pred && pred.caca && ["chegando_toca", "armando_fios", "esperando_fios", "congelando_alinhando"].includes(pred.caca.fase)) {
            const ptAlvo = pred.caca.pontoEmboscada || pred.estado;
            const angFios = Math.atan2(ptAlvo.y - presa.y, ptAlvo.x - presa.x);
            presa.rumoAng = angFios + rand(-0.28, 0.28);
          } else {
            presa.rumoAng += (Math.random() < 0.5 ? 1 : -1) * rand(0.38, 0.85);
          }
        }
      } else {
        if (foraMargemCat) {
          presa.pausaSprint = 0;
          presa.rumoAng = Math.atan2(presa.alvoY - presa.y, presa.alvoX - presa.x);
        }
        movendo = true;
        presa.sprintRestante -= dt;
        if (presa.sprintRestante <= 0 && !foraMargemCat) {
          presa.pausaSprint = rand(0.52, 0.88);
        } else {
          if (presa.sprintRestante <= 0) presa.sprintRestante = 1.4;
          if (presa.x < margem && Math.cos(presa.rumoAng) < 0) presa.rumoAng = rand(-0.55, 0.55);
          else if (presa.x > W - margem && Math.cos(presa.rumoAng) > 0) presa.rumoAng = Math.PI + rand(-0.55, 0.55);
          if (presa.y < margem && Math.sin(presa.rumoAng) < 0) presa.rumoAng = Math.PI * 0.5 + rand(-0.55, 0.55);
          else if (presa.y > H - margem && Math.sin(presa.rumoAng) > 0) presa.rumoAng = -Math.PI * 0.5 + rand(-0.55, 0.55);

          // Quando há uma Golias emboscando, guia suavemente a curva da lagarta para passar perto da zona sensorial
          if (pred && pred.caca && ["chegando_toca", "armando_fios", "esperando_fios"].includes(pred.caca.fase)) {
            const ptAlvo = pred.caca.pontoEmboscada || pred.estado;
            const angParaGolias = Math.atan2(ptAlvo.y - presa.y, ptAlvo.x - presa.x);
            const diffG = Math.atan2(Math.sin(angParaGolias - presa.rumoAng), Math.cos(angParaGolias - presa.rumoAng));
            presa.rumoAng += diffG * dt * 1.15;
          }

          // Serpenteio orgânico contínuo ao rastejar
          const ondaRumo = Math.sin(presa.tempoVida * 1.85) * 0.36;
          presa.rumoAng += (presa.curvaturaAng * 0.65 + ondaRumo) * dt;

          // Pulso peristáltico real: o corpo desliza para frente quando a onda muscular chega ao tórax!
          const faseTorax = presa.faseMarcha - 6 * 0.78;
          const pulsoPerist = 0.38 + Math.pow(Math.max(0, Math.sin(faseTorax) * 0.5 + 0.5), 1.5) * 1.28;
          const velLagarta = presa.def.velocidadeBase * pulsoPerist;
          presa.x += Math.cos(presa.rumoAng) * velLagarta * dt;
          presa.y += Math.sin(presa.rumoAng) * velLagarta * dt;
          presa.anguloAlvo = (presa.rumoAng * 180) / Math.PI + 90;

          if (pred && pred.especie.id === "tarantula_golias") {
            presa.ultimoPulsoVib += dt;
            if (presa.ultimoPulsoVib >= 0.85) {
              presa.ultimoPulsoVib = 0;
              criarOndaVibracao(presa.x, presa.y, "solo");
            }
          }
        }
      }

      if (!pred && presa.tempoLivreTotal > 14.5) {
        presa.modo = "escapando";
      }
      // Calcula a curvatura instantânea da coluna para que os 7 segmentos dobrem suavemente nas curvas!
      const diffAngLag = ((presa.anguloAlvo - presa.angulo + 540) % 360) - 180;
      const alvoCurvaSpine = Math.max(-1.25, Math.min(1.25, (diffAngLag / 24) + (movendo ? Math.sin(presa.faseMarcha * 0.5) * 0.32 : 0)));
      presa.curvaSpine = lerp(presa.curvaSpine || 0, alvoCurvaSpine, Math.min(1, dt * 8.5));
      animarAnatomiaPresa(presa, dt, movendo);
    }

    if (terminado) {
      removerPresa(presa);
      return;
    }

    // Vetor velocidade instantâneo (usado na interceptação preditiva da Tarântula Golias!)
    presa.velocidadeX = lerp(presa.velocidadeX, (presa.x - prevX) / Math.max(0.004, dt), dt * 10);
    presa.velocidadeY = lerp(presa.velocidadeY, (presa.y - prevY) / Math.max(0.004, dt), dt * 10);

    presa.angulo = lerpAngulo(presa.angulo, presa.anguloAlvo, dt * 11);
    const meia = presa.tamPx / 2;
    const txP = `translate3d(${(presa.x - meia).toFixed(1)}px, ${(presa.y - meia).toFixed(1)}px, 0) rotate(${presa.angulo.toFixed(1)}deg) scale(${presa.escalaExtraX.toFixed(3)}, ${presa.escalaExtraY.toFixed(3)})`;
    if (txP !== presa._lastWrapTx) {
      presa._lastWrapTx = txP;
      presa.wrap.style.transform = txP;
    }
  }

  // ==========================================================================
  // 8. MÁQUINA DE ESTADOS DAS 7 ESTRATÉGIAS DE CAÇA + INTERAÇÕES ARANHA↔ARANHA
  // ==========================================================================

  function atualizarCaca(inst, dt, flags) {
    const c = inst.caca;
    const p = c.presa;
    const st = inst.estado;
    if (!p || !presasAtivas.includes(p)) {
      limparFioCaca(inst);
      inst.caca = null;
      return false;
    }

    c.tempoFase += dt;
    c.tempoTotal = (c.tempoTotal || 0) + dt;
    // Timeout de segurança: impede qualquer caçada infinita se a janela redimensionar
    if (c.tempoTotal > 48 && p.modo !== "capturada") {
      p.modo = "escapando";
      p.cacador = null;
      limparFioCaca(inst);
      inst.caca = null;
      return false;
    }

    const dx = p.x - st.x;
    const dy = p.y - st.y;
    const dist = Math.hypot(dx, dy);
    const angParaPresa = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
    const aindaForaBorda = st.x < 24 || st.x > vpW - 24 || st.y < 24 || st.y > vpH - 24;

    // ----------------------------------------------------------------------
    // ESTILO A: ARANHA TECELÃ DE CANTO (Entra pelo canto → Tece a teia → Duplo Belisco → Corrida → Casulo)
    // (Se venceu uma disputa por presa, 'contendo' e 'levando' seguem o fluxo comum mais abaixo!)
    // ----------------------------------------------------------------------
    if (c.estilo === "tecela_teia" && c.fase !== "contendo" && c.fase !== "levando") {
      if (st.tipo === "repouso_teia_canto" && (st.fase === "chegando" || st.fase === "reparando_teia")) {
        c.tempoFase = 0;
        return false;
      }
      if (c.fase === "aguardando_teia") {
        flags.andando = false;
        flags.emPosturaX = true;
        st.anguloAlvo = st.anguloRepouso + Math.sin(inst.tempoVida) * 2.5;
        if (p.modo === "presa_na_teia" || p.modo === "presa_na_teia_persistente") {
          c.fase = "beliscando_alvo";
          c.tempoFase = 0;
          st.vibracaoRestante = 0.55;
        } else if (c.tempoFase >= 14) {
          // Evita ficar congelada no canto caso a presa não alcance a teia
          p.cacador = null;
          p.modo = "escapando";
          inst.caca = null;
          return false;
        }
      } else if (c.fase === "beliscando_alvo") {
        // Duplo belisco diagnóstico nos fios radiais para medir o tamanho da presa!
        flags.andando = false;
        flags.emPosturaX = true;
        flags.beliscando = (c.tempoFase < 0.38) || (c.tempoFase > 0.55 && c.tempoFase < 0.92);
        st.anguloAlvo = angParaPresa;
        if (c.tempoFase >= 1.0) {
          c.fase = "correndo_teia";
          c.tempoFase = 0;
        }
      } else if (c.fase === "correndo_teia") {
        const vel = inst.especie.velocidadeBase * 2.05;
        st.anguloAlvo = angParaPresa;
        if (dist <= 16) {
          c.fase = "enrolando_seda";
          c.tempoFase = 0;
          p.vibrandoPresa = true;
          p.lutaIntensidade = 1;
        } else {
          const dSafe = Math.max(1, dist);
          st.x += (dx / dSafe) * vel * dt;
          st.y += (dy / dSafe) * vel * dt;
        }
      } else if (c.fase === "enrolando_seda") {
        // 0.25s mordida inicial, depois gira rapidamente puxando seda prateada!
        flags.enrolandoSeda = true;
        const frac = Math.min(1, Math.max(0, (c.tempoFase - 0.22) / 2.15));
        p.casuloProgresso = frac;
        p.lutaIntensidade = Math.max(0, 1 - frac * 1.1);
        const angGiro = c.tempoFase * 6.4;
        const raioGiro = c.tempoFase < 0.22 ? 6 : 12;
        st.x = p.alvoX + Math.cos(angGiro) * raioGiro;
        st.y = p.alvoY + Math.sin(angGiro) * raioGiro;
        st.anguloAlvo = (angGiro * 180) / Math.PI + 180;
        if (c.tempoFase > 0.22 && Math.random() < dt * 2.6) criarRastroPonto(p.x, p.y, true);
        if (frac >= 1) {
          p.modo = "capturada";
          p.vibrandoPresa = false;
          p.lutaIntensidade = 0;
          c.fase = "levando_ao_centro";
          c.tempoFase = 0;
        }
      } else if (c.fase === "levando_ao_centro") {
        const cx = st.px - st.x;
        const cy = st.py - st.y;
        const dC = Math.hypot(cx, cy);
        const vel = inst.especie.velocidadeBase * 0.95;
        if (dC <= 8) {
          c.fase = "pausa_centro_teia";
          c.tempoFase = 0;
        } else {
          st.x += (cx / dC) * vel * dt;
          st.y += (cy / dC) * vel * dt;
          st.anguloAlvo = (Math.atan2(cy, cx) * 180) / Math.PI + 90;
        }
        const rad = ((st.angulo - 90) * Math.PI) / 180;
        p.x = st.x + Math.cos(rad) * 18;
        p.y = st.y + Math.sin(rad) * 18;
        p.anguloAlvo = st.angulo;
      } else if (c.fase === "pausa_centro_teia") {
        // Segura o casulo no coração da teia de canto antes de guardar!
        flags.andando = false;
        flags.emPosturaX = true;
        st.anguloAlvo = st.anguloRepouso;
        const rad = ((st.angulo - 90) * Math.PI) / 180;
        p.x = st.x + Math.cos(rad) * 18;
        p.y = st.y + Math.sin(rad) * 18;
        p.anguloAlvo = st.angulo;
        if (c.tempoFase >= 1.45) {
          c.fase = "partindo_com_casulo";
          st.fase = "partindo";
          st.t = 0;
          st.origemPartidaX = st.x;
          st.origemPartidaY = st.y;
        }
      } else if (c.fase === "partindo_com_casulo") {
        const rad = ((st.angulo - 90) * Math.PI) / 180;
        p.x = st.x + Math.cos(rad) * 18;
        p.y = st.y + Math.sin(rad) * 18;
        p.anguloAlvo = st.angulo;
        return false;
      }
      return true;
    }

    // ----------------------------------------------------------------------
    // ESTILO B (legado, sem espécie ativa): furtividade ultra-lenta em "U" → pinça relâmpago
    // ----------------------------------------------------------------------
    if (c.estilo === "pavao_bote") {
      c.furtiva = true;
      if (c.fase === "emboscada_imovel") {
        if (aindaForaBorda) {
          c.fase = "espreitando";
          c.tempoFase = 0;
        } else {
          flags.andando = false;
          flags.emboscadaBracos = true;
          st.anguloAlvo = angParaPresa;
          if (p.modo === "pousada" || dist < 96 || c.tempoFase >= 4.2) {
            c.fase = "espreitando";
            c.tempoFase = 0;
          }
        }
      } else if (c.fase === "espreitando") {
        flags.emboscadaBracos = true;
        st.anguloAlvo = angParaPresa;
        // Rastejo ultra-lento que NÃO dispara o alerta da mosca até o instante da pinça!
        const vel = inst.especie.velocidadeBase * (p.modo === "evadindo" ? 0.95 : 0.48);
        if (dist <= 32) {
          if (c.podeEscapar) {
            p.modo = "escapando";
            inst.caca = null;
            return false;
          }
          c.fase = "contendo";
          c.tempoFase = 0;
          p.modo = "capturada";
          p.vibrandoPresa = true;
          p.lutaIntensidade = 1;
        } else {
          const dSafe = Math.max(1, dist);
          st.x += (dx / dSafe) * vel * dt;
          st.y += (dy / dSafe) * vel * dt;
        }
      }
    }

    // ----------------------------------------------------------------------
    // ESTILO C: TARÂNTULA GOLIAS — SEQUÊNCIA BIOLÓGICA COMPLETA DE 6 ETAPAS
    // 1. Detecção tátil por vibração no solo (tricobótrios, sem linhas tracejadas)
    // 2. Congelamento & Alinhamento em pequenos ajustes discretos + pressão hidráulica
    // 3. Bote Hidráulico explosivo (frações de segundo)
    // 4. Contenção puxando para baixo & Injeção de veneno (picareta vertical das quelíceras)
    // 5. A "Dança da Seda" (gira em círculo balançando o abdômen tecendo tapete de seda)
    // 6. Digestão externa, sucção bombeadora & descarte do Bolus!
    // ----------------------------------------------------------------------
    if (c.estilo === "golias_emboscada") {
      if (c.fase === "chegando_toca") {
        // Entra da borda até o ponto de emboscada terrestre oportunista (sem cortar antes de chegar no palco!)
        const ex = c.pontoEmboscada.x - st.x;
        const ey = c.pontoEmboscada.y - st.y;
        const ed = Math.hypot(ex, ey);
        const vel = inst.especie.velocidadeBase * 2.35;
        if (ed <= 18 || c.tempoFase >= 5.2) {
          c.fase = "armando_fios";
          c.tempoFase = 0;
        } else {
          st.x += (ex / ed) * vel * dt;
          st.y += (ey / ed) * vel * dt;
          st.anguloAlvo = (Math.atan2(ey, ex) * 180) / Math.PI + 90;
        }
      } else if (c.fase === "armando_fios") {
        // ETAPA 1a: Posiciona-se imóvel voltada para a área de vibração (sem desenhar tracejado!)
        flags.andando = false;
        st.anguloAlvo = angParaPresa;
        if (c.tempoFase >= 0.38) {
          c.fase = "esperando_fios";
          c.tempoFase = 0;
        }
      } else if (c.fase === "esperando_fios") {
        // ETAPA 1b: Totalmente imóvel (terrestre oportunista) sentindo vibrações pelos tricobótrios!
        flags.andando = false;
        c.furtiva = true;

        const noRaioSensorial = dist < inst.tamPx * 1.85;
        if (noRaioSensorial || c.tempoFase >= 2.35) {
          // Detecção visual 100% por ondas suaves de vibração no solo!
          criarOndaVibracao(p.x, p.y, "solo");
          criarOndaVibracao(st.x, st.y, "solo");
          c.pulsoFioAlarme = 0.38;
          c.fase = "congelando_alinhando";
          c.tempoFase = 0;
          c.passosAlinhamento = 0;
          c.angAlvoAlinhamento = st.angulo;
        }
      } else if (c.fase === "congelando_alinhando") {
        // ETAPA 2: Congelamento total (0.35s) → Alinhamento em 3 pequenos ajustes discretos + pressão hidráulica!
        flags.andando = false;
        c.furtiva = true;
        if (c.pulsoFioAlarme > 0) {
          c.pulsoFioAlarme -= dt;
          if (c.pulsoFioAlarme <= 0) {
            criarOndaVibracao(st.x, st.y, "solo");
          }
        }

        if (c.tempoFase < 0.35) {
          // Congelada completamente imóvel para não assustar a presa
          st.anguloAlvo = st.angulo;
        } else if (c.tempoFase < 1.15) {
          // Gira o corpo devagar em 3 micro-ajustes discretos até alinhar o cefalotórax com o alvo!
          const passoAtual = Math.min(3, Math.floor((c.tempoFase - 0.35) / 0.26) + 1);
          if (passoAtual > c.passosAlinhamento) {
            c.passosAlinhamento = passoAtual;
            const frac = passoAtual / 3;
            c.angAlvoAlinhamento = lerpAngulo(st.angulo, angParaPresa, frac);
          }
          st.anguloAlvo = c.angAlvoAlinhamento;
          // Começa a erguer ligeiramente pedipalpos e par I acumulando pressão de hemolinfa!
          flags.acumulandoPressao = true;
          const pComp = Math.min(1, (c.tempoFase - 0.35) / 0.8);
          flags.escalaX = 1 + pComp * 0.045;
          flags.escalaY = 1 - pComp * 0.055;
        } else {
          // Pronta: se presa está na distância ideal, dispara bote hidráulico; senão se aproxima furtivamente!
          c.furtiva = false;
          const distIdeal = p.def.porte === "gigante" ? 176 : 152;
          if (dist <= distIdeal) {
            c.fase = "bote_hidraulico";
            c.tempoFase = 0;
            c.pontoSaltoIni = { x: st.x, y: st.y };
            c.alvoBote = { x: p.x + p.velocidadeX * 0.14, y: p.y + p.velocidadeY * 0.14 };
            if (domPhysics && habitatScanner && (!inst.brain || inst.brain.drives.hunger > 55 || inst.caca)) {
              const blkApoio = habitatScanner.getBlockAt(st.x, st.y) || (habitatScanner.getNearestSolidWall(st.x, st.y, 64)?.wall?.block);
              if (blkApoio && blkApoio.el) {
                domPhysics.triggerHeavyShove(blkApoio.el, dx / Math.max(1, dist), dy / Math.max(1, dist));
              }
            }
          } else {
            c.fase = "espreitando";
            c.tempoFase = 0;
          }
        }
      } else if (c.fase === "espreitando") {
        // Caso a presa esteja mais longe, avança com passo decidido até o alcance do bote hidráulico
        const prevT = p.modo === "evadindo" ? 0.32 : 0.12;
        const idx = p.x + p.velocidadeX * prevT - st.x;
        const idy = p.y + p.velocidadeY * prevT - st.y;
        const idist = Math.max(1, Math.hypot(idx, idy));
        st.anguloAlvo = (Math.atan2(idy, idx) * 180) / Math.PI + 90;

        const distBote = p.def.porte === "gigante" ? 166 : 142;
        const vel = inst.especie.velocidadeBase * (p.modo === "evadindo" ? 2.25 : 1.85);
        if (dist <= distBote) {
          c.fase = "armando";
          c.tempoFase = 0;
        } else {
          st.x += (idx / idist) * vel * dt;
          st.y += (idy / idist) * vel * dt;
        }
      } else if (c.fase === "armando") {
        // Breve acúmulo de pressão antes do bote hidráulico após perseguição curta
        flags.andando = false;
        flags.acumulandoPressao = true;
        flags.presasAbertas = true;
        st.anguloAlvo = angParaPresa;
        const prog = Math.min(1, c.tempoFase / 0.42);
        flags.escalaX = 1 + prog * 0.05;
        flags.escalaY = 1 - prog * 0.06;
        if (c.tempoFase >= 0.42) {
          if (c.podeEscapar) {
            p.modo = "escapando";
            limparFioCaca(inst);
            inst.caca = null;
            encaminharParaSaidaBorda(inst, 1.0, 0.35);
            return false;
          }
          c.fase = "bote_hidraulico";
          c.tempoFase = 0;
          c.pontoSaltoIni = { x: st.x, y: st.y };
          c.alvoBote = { x: p.x + p.velocidadeX * 0.12, y: p.y + p.velocidadeY * 0.12 };
          if (domPhysics && habitatScanner && (!inst.brain || inst.brain.drives.hunger > 55 || inst.caca)) {
            const blkApoio = habitatScanner.getBlockAt(st.x, st.y) || (habitatScanner.getNearestSolidWall(st.x, st.y, 64)?.wall?.block);
            if (blkApoio && blkApoio.el) {
              domPhysics.triggerHeavyShove(blkApoio.el, dx / Math.max(1, dist), dy / Math.max(1, dist));
            }
          }
        }
      } else if (c.fase === "bote_hidraulico") {
        // ETAPA 3: O BOTE HIDRÁULICO — explosão de velocidade em ~0.26s estendendo as patas por hemolinfa!
        flags.andando = false;
        flags.boteHidraulico = true;
        flags.presasAbertas = true;
        limparFioCaca(inst);
        const durBote = 0.27;
        const frac = Math.min(1, c.tempoFase / durBote);
        const ease = 1 - Math.pow(1 - frac, 3);
        const alvoX = lerp(c.alvoBote.x, p.x, 0.55);
        const alvoY = lerp(c.alvoBote.y, p.y, 0.55);
        st.x = lerp(c.pontoSaltoIni.x, alvoX, ease);
        st.y = lerp(c.pontoSaltoIni.y, alvoY, ease);
        st.anguloAlvo = (Math.atan2(alvoY - c.pontoSaltoIni.y, alvoX - c.pontoSaltoIni.x) * 180) / Math.PI + 90;

        // Extensão hidráulica: corpo alonga na arrancada + elevação sutil de sombra
        const pico = Math.sin(frac * Math.PI);
        flags.escalaX = 1 - pico * 0.06;
        flags.escalaY = 1 + pico * 0.11;
        flags.sombraExtra = pico * 11;

        if (frac >= 1) {
          criarOndaVibracao(p.x, p.y, "impacto");
          c.fase = "contendo_picareta";
          c.tempoFase = 0;
          p.modo = "capturada";
          p.vibrandoPresa = true;
          p.lutaIntensidade = 1;
        }
      } else if (c.fase === "contendo_picareta") {
        // ETAPA 4: Contenção puxando para baixo + 2 golpes verticais de picareta das quelíceras (veneno!)
        flags.andando = false;
        flags.contendoPresa = true;
        const durCont = p.def.porte === "gigante" ? 2.25 : 1.75;
        const prog = Math.min(1, c.tempoFase / durCont);
        const golpe1 = c.tempoFase >= 0.14 && c.tempoFase <= 0.44;
        const golpe2 = c.tempoFase >= 0.62 && c.tempoFase <= 0.92;
        flags.golpePicareta = golpe1 || golpe2;
        flags.presasAbertas = c.tempoFase < 0.14 || (c.tempoFase > 0.44 && c.tempoFase < 0.62);

        if (flags.golpePicareta) {
          // Movimento vertical de picareta cravando as presas!
          const pulsoP = Math.sin(((golpe1 ? c.tempoFase - 0.14 : c.tempoFase - 0.62) / 0.3) * Math.PI);
          flags.escalaY = 1 - pulsoP * 0.07;
          flags.escalaX = 1 + pulsoP * 0.05;
        }

        // Veneno paralisa rapidamente o sistema nervoso da presa (1 -> 0)
        p.lutaIntensidade = Math.max(0, Math.pow(1 - prog, 1.6));
        p.vibrandoPresa = p.lutaIntensidade > 0.06;

        // Puxa a presa para baixo do cefalotórax/quelíceras!
        const rad = ((st.angulo - 90) * Math.PI) / 180;
        const distPuxada = lerp(inst.tamPx * 0.36, inst.tamPx * 0.24, Math.min(1, prog * 2.2));
        const tremor = p.lutaIntensidade * (p.def.porte === "gigante" ? 2.8 : 1.7);
        p.x = st.x + Math.cos(rad) * distPuxada + Math.sin(inst.tempoVida * 34) * tremor;
        p.y = st.y + Math.sin(rad) * distPuxada - Math.cos(inst.tempoVida * 31) * tremor * 0.7;
        p.anguloAlvo = st.angulo + (p.def.porte === "gigante" ? 74 : 50);

        if (c.tempoFase >= durCont) {
          p.vibrandoPresa = false;
          p.lutaIntensidade = 0;
          c.fase = "danca_da_seda";
          c.tempoFase = 0;
          c.dancaAngIni = st.angulo;
          c.tapeteEl = criarTapeteSedaGolias(st.x, st.y);
        }
      } else if (c.fase === "danca_da_seda") {
        // ETAPA 5: A "DANÇA DA SEDA" — gira em círculos lentos balançando o abdômen tecendo tapete no chão!
        flags.andando = true;
        flags.dancaSeda = true;
        flags.contendoPresa = true;
        const durDanca = 3.5;
        const frac = Math.min(1, c.tempoFase / durDanca);
        // Gira ~390 graus devagar no mesmo lugar
        st.anguloAlvo = c.dancaAngIni + frac * 390;
        st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, dt * 7);
        // Pequenos passinhos circulares que animam a marcha das 8 patas
        inst.fasePassada += dt * 5.2;

        // Tapete de seda vai aparecendo progressivamente sob a Tarântula!
        if (c.tapeteEl) {
          c.tapeteEl.style.opacity = (frac * 0.78).toFixed(3);
          c.tapeteEl.style.transform = `translate(-50%, -50%) scale(${(0.38 + frac * 0.62).toFixed(3)}) rotate(${(frac * 35).toFixed(1)}deg)`;
        }
        if (Math.random() < dt * 2.4) {
          const radT = ((st.angulo + 90) * Math.PI) / 180;
          criarRastroPonto(st.x + Math.cos(radT) * (inst.tamPx * 0.28), st.y + Math.sin(radT) * (inst.tamPx * 0.28), false);
        }

        // Mantém a presa firme sob as quelíceras enquanto gira
        const rad = ((st.angulo - 90) * Math.PI) / 180;
        p.x = st.x + Math.cos(rad) * (inst.tamPx * 0.24);
        p.y = st.y + Math.sin(rad) * (inst.tamPx * 0.24);
        p.anguloAlvo = st.angulo + 65;

        if (frac >= 1) {
          c.fase = "digestao_succao";
          c.tempoFase = 0;
        }
      } else if (c.fase === "digestao_succao") {
        // ETAPA 6: DIGESTÃO EXTERNA & SUCÇÃO — Para Lagarta e Lagartinho, come PEDAÇO POR PEDAÇO!
        flags.andando = false;
        flags.digestaoSuccao = true;
        const ehPresaGrande = p.def.id === "lagarta" || p.def.id === "lagartinho";
        const durDig = ehPresaGrande ? 5.6 : 3.3;
        const frac = Math.min(1, c.tempoFase / durDig);
        const rad = ((st.angulo - 90) * Math.PI) / 180;

        if (ehPresaGrande) {
          p.sendoDevoradaPedacos = true;
          const totalPedacos = p.def.id === "lagarta" ? 7 : 6;
          const idxPedaco = Math.min(totalPedacos - 1, Math.floor(frac * totalPedacos));
          const progPedaco = Math.min(1, frac * totalPedacos - idxPedaco);
          flags.mordendoPedaco = true;
          flags.pulsoMordida = Math.sin(progPedaco * Math.PI * 3);

          // Posiciona a cabeça da presa nas quelíceras e puxa o corpo restante pedaço a pedaço para dentro da boca!
          const bocaX = st.x + Math.cos(rad) * (inst.tamPx * 0.28);
          const bocaY = st.y + Math.sin(rad) * (inst.tamPx * 0.28);
          const avancoPuxada = (idxPedaco + progPedaco * 0.85) / totalPedacos;
          // Corpo começa projetado à frente da boca e vai sendo puxado para trás (direção das quelíceras)
          const distCentroPresa = inst.tamPx * (0.44 - avancoPuxada * 0.34);
          p.x = st.x + Math.cos(rad) * distCentroPresa;
          p.y = st.y + Math.sin(rad) * distCentroPresa;
          // Alinha a cabeça da presa de frente para as quelíceras da Golias
          p.anguloAlvo = st.angulo + 180;
          p.escalaExtraX = 1;
          p.escalaExtraY = 1;
          if (p.wrap) p.wrap.style.opacity = "0.96";

          // Consome os pedaços anatômicos (data-pedaco="0..N") um por um (cacheado no spawn, zero querySelectorAll por frame!)
          if (p.pedacosEls && p.pedacosEls.length > 0) {
            for (let pi = 0; pi < p.pedacosEls.length; pi++) {
              const el = p.pedacosEls[pi];
              const num = parseInt(el.dataset.pedaco, 10);
              if (isNaN(num)) continue;
              if (num < idxPedaco) {
                if (el._estadoPedaco !== "comido") {
                  el._estadoPedaco = "comido";
                  el.style.opacity = "0";
                  el.style.transform = "scale(0.08)";
                }
              } else if (num === idxPedaco) {
                // Mastigando e dissolvendo o pedaço atual com leve tremor!
                el._estadoPedaco = "ativo";
                const esc = Math.max(0.12, 1 - progPedaco * 0.88);
                const tremor = Math.sin(progPedaco * 32) * 2.4;
                el.style.opacity = Math.max(0, 1 - progPedaco * 0.95).toFixed(2);
                el.style.transform = `translate(${tremor.toFixed(1)}px, 0px) scale(${esc.toFixed(2)})`;
              } else if (el._estadoPedaco !== "inteiro") {
                el._estadoPedaco = "inteiro";
                el.style.opacity = "1";
                el.style.transform = "";
              }
            }
          }

          // Micro-gotículas enzimáticas / farelos sutis ao arrancar cada pedaço!
          if (c.ultimoPedacoComido !== idxPedaco && progPedaco >= 0.32) {
            c.ultimoPedacoComido = idxPedaco;
            criarParticulasMordida(bocaX, bocaY);
            criarOndaVibracao(bocaX, bocaY, "solo");
          }
        } else {
          // Presas menores (ex.: barata): liquefação e compactação contínua até virar o bolus
          p.x = st.x + Math.cos(rad) * (inst.tamPx * 0.23);
          p.y = st.y + Math.sin(rad) * (inst.tamPx * 0.23);
          p.anguloAlvo = st.angulo + 65;

          const escPresa = Math.max(0.24, 1 - frac * 0.76);
          p.escalaExtraX = escPresa;
          p.escalaExtraY = escPresa;
          if (p.wrap) p.wrap.style.opacity = (0.92 - frac * 0.52).toFixed(2);
        }

        if (frac >= 1) {
          // Descarta o BOLUS seco sobre o tapete de seda e encerra a refeição!
          const bx = st.x + Math.cos(rad) * (inst.tamPx * 0.24);
          const by = st.y + Math.sin(rad) * (inst.tamPx * 0.24);
          removerPresa(p);
          criarBolusExoesqueleto(bx, by);
          if (c.tapeteEl) {
            registrarEfeitoSolo(c.tapeteEl, 6200);
            c.tapeteEl = null;
          }
          // Pausa breve limpando os pedipalpos e depois parte serenamente para a toca na borda!
          if (inst.brain) inst.brain.onPreyConsumed(1.25);
          inst.caca = null;
          inst.comportamentoAtual = sortearComportamentoPausa(inst.especie, inst, "groom");
          encaminharParaSaidaBorda(inst, 1.0, 1.05);
          return false;
        }
      }
      return true;
    }

    // ----------------------------------------------------------------------
    // ESTILO D: PAPA-MOSCAS (Stop-and-Go + Paralaxe de Distância → Dragline → Salto!)
    // ----------------------------------------------------------------------
    if (c.estilo === "papa_salto") {
      if (c.fase === "detectando") {
        flags.andando = false;
        flags.paralaxe = true;
        st.anguloAlvo = angParaPresa;
        inst.comportamentoAtual = "curiosa";
        if (c.tempoFase >= 0.65) {
          c.fase = "espreitando";
          c.tempoFase = 0;
          c.cicloEspreita = 0;
        }
      } else if (c.fase === "espreitando") {
        st.anguloAlvo = angParaPresa;
        // Se a mosca está voando em evasão, apenas acompanha com os olhos até pousar!
        if (p.modo === "evadindo" || p.modo === "alerta") {
          flags.andando = false;
          flags.paralaxe = true;
          c.congeladaFurtiva = 0.1;
          return true;
        }
        c.congeladaFurtiva = 0;
        // Espreita felina Stop-and-Go: 0.44s andando → 0.30s congelada medindo distância!
        c.cicloEspreita = (c.cicloEspreita + dt) % 0.74;
        const pausando = c.cicloEspreita > 0.44;
        if (pausando) {
          flags.andando = false;
          flags.paralaxe = true;
          c.congeladaFurtiva = 0.08;
        } else {
          const vel = inst.especie.velocidadeBase * 0.85;
          // Alcance de salto longo (~196 px): inicia a preparação do bote de bem mais longe!
          if (dist <= 196) {
            c.fase = "armando";
            c.tempoFase = 0;
            criarRastroPonto(st.x, st.y, true);
            c.pontoSaltoIni = { x: st.x, y: st.y };
            const fio = criarSvgFio();
            c.fioSvg = fio.svg;
            c.fioPath = fio.path;
          } else {
            st.x += (dx / dist) * vel * dt;
            st.y += (dy / dist) * vel * dt;
          }
        }
      } else if (c.fase === "armando") {
        // ANIMAÇÃO DE PREPARAÇÃO PARA PULAR (Salticidae):
        // Recua levemente como uma mola, achata o corpo, flexiona profundamente os pares traseiros III e IV,
        // ergue o 1º par dianteiro mirando o alvo e agita rapidamente os pedipalpos antes de disparar!
        flags.andando = false;
        flags.agachando = true;
        flags.preparandoSalto = true;
        st.anguloAlvo = angParaPresa;
        // Se a mosca decolou durante o agachamento, cancela o salto e volta a rastrear!
        if (p.modo === "evadindo") {
          limparFioCaca(inst);
          c.fase = "espreitando";
          c.tempoFase = 0;
          return true;
        }
        const durPrep = 0.48;
        const prog = Math.min(1, c.tempoFase / durPrep);
        const recuoMola = Math.sin(prog * Math.PI * 0.85) * 7.5;
        if (c.pontoSaltoIni && dist > 1) {
          st.x = c.pontoSaltoIni.x - (dx / dist) * recuoMola;
          st.y = c.pontoSaltoIni.y - (dy / dist) * recuoMola;
        }
        flags.escalaX = 1 + prog * 0.16;
        flags.escalaY = 1 - prog * 0.22;
        if (c.tempoFase >= durPrep) {
          if (c.podeEscapar) {
            p.modo = "escapando";
            limparFioCaca(inst);
            inst.caca = null;
            encaminharParaSaidaBorda(inst, 1.0, 0.35);
            return false;
          }
          criarOndaVibracao(st.x, st.y, "solo");
          if (domPhysics && habitatScanner) {
            const hzTakeoff = habitatScanner.getHotZoneAt(st.x, st.y) || habitatScanner.getBlockAt(st.x, st.y);
            if (hzTakeoff && hzTakeoff.el) domPhysics.triggerHopRecoil(hzTakeoff.el, 1.0);
          }
          c.pontoSaltoIni = { x: st.x, y: st.y };
          c.fase = "bote";
          c.tempoFase = 0;
          c.saltoT = 0;
        }
      } else if (c.fase === "bote") {
        // SALTO BALÍSTICO LONGO E ULTRA-RÁPIDO (~0.21s para cruzar até 196 px!)
        flags.andando = false;
        flags.noAr = true;
        c.saltoT = Math.min(1, c.saltoT + dt * 4.65);
        const easeSalto = 1 - Math.pow(1 - c.saltoT, 1.65);
        const arco = Math.sin(c.saltoT * Math.PI);
        st.x = lerp(c.pontoSaltoIni.x, p.x, easeSalto);
        st.y = lerp(c.pontoSaltoIni.y, p.y, easeSalto) - arco * 26;
        // Estica o corpo de forma aerodinâmica na arrancada do salto
        flags.escalaX = 1 + arco * 0.12;
        flags.escalaY = 1 + arco * 0.34;
        flags.sombraExtra = arco * 18;
        if (c.fioPath) {
          c.fioPath.setAttribute("d", `M ${c.pontoSaltoIni.x.toFixed(1)} ${c.pontoSaltoIni.y.toFixed(1)} L ${st.x.toFixed(1)} ${st.y.toFixed(1)}`);
        }
        if (c.saltoT >= 1) {
          limparFioCaca(inst);
          criarOndaVibracao(p.x, p.y, "impacto");
          if (domPhysics && habitatScanner) {
            const hzLand = habitatScanner.getHotZoneAt(st.x, st.y) || habitatScanner.getBlockAt(st.x, st.y);
            if (hzLand && hzLand.el) domPhysics.triggerHopRecoil(hzLand.el, 1.15);
          }
          if (inst.brain) inst.brain.onPreyConsumed(0.85);
          c.fase = "contendo";
          c.tempoFase = 0;
          p.modo = "capturada";
          p.vibrandoPresa = true;
          p.lutaIntensidade = 1;
        }
      }
    }

    // ----------------------------------------------------------------------
    // ESTILO E: ARANHA-JORO (Aproximação graciosa + envolve a presa em seda dourada)
    // ----------------------------------------------------------------------
    if (c.estilo === "joro_seda_dourada") {
      if (c.fase === "detectando") {
        flags.andando = false;
        st.anguloAlvo = angParaPresa;
        if (c.tempoFase >= 0.5) {
          c.fase = "espreitando";
          c.tempoFase = 0;
        }
      } else if (c.fase === "espreitando") {
        st.anguloAlvo = angParaPresa;
        const vel = inst.especie.velocidadeBase * 1.45;
        if (dist <= 40) {
          c.fase = "arremessando_seda";
          c.tempoFase = 0;
          c.rajadasSeda = 0;
          const fio = criarSvgFio("fio-seda-dourada");
          c.fioSvg = fio.svg;
          c.fioPath = fio.path;
        } else {
          const dSafe = Math.max(1, dist);
          st.x += (dx / dSafe) * vel * dt;
          st.y += (dy / dSafe) * vel * dt;
        }
      } else if (c.fase === "arremessando_seda") {
        flags.andando = false;
        flags.arremessandoSeda = true;
        // Mantém distância de manipulação recuando suavemente se a presa vier perto demais
        if (dist < 24) {
          st.x -= (dx / Math.max(1, dist)) * 32 * dt;
          st.y -= (dy / Math.max(1, dist)) * 32 * dt;
        }
        st.anguloAlvo = angParaPresa + 148;
        const frac = Math.min(1, c.tempoFase / 1.85);
        // 3 rajadas nítidas de seda (33% -> 66% -> 100%)
        const rajadaAtual = Math.min(3, Math.floor(frac * 3) + 1);
        if (rajadaAtual > c.rajadasSeda) {
          c.rajadasSeda = rajadaAtual;
          criarRastroPonto(p.x, p.y, true);
        }
        p.casuloProgresso = frac;
        p.vibrandoPresa = frac < 0.8;
        p.lutaIntensidade = Math.max(0, 1 - frac);
        if (c.fioPath) {
          const arco1 = Math.sin(c.tempoFase * 15) * 16;
          const arco2 = Math.cos(c.tempoFase * 13) * 12;
          const mx = (st.x + p.x) * 0.5;
          const my = (st.y + p.y) * 0.5;
          c.fioPath.setAttribute(
            "d",
            `M ${st.x.toFixed(1)} ${st.y.toFixed(1)} Q ${(mx + arco1).toFixed(1)} ${(my - arco1).toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)} M ${st.x.toFixed(1)} ${st.y.toFixed(1)} Q ${(mx - arco2).toFixed(1)} ${(my + arco2).toFixed(1)} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
          );
        }
        if (frac >= 1) {
          limparFioCaca(inst);
          c.fase = "bote";
          c.tempoFase = 0;
        }
      } else if (c.fase === "bote") {
        st.anguloAlvo = angParaPresa;
        const vel = inst.especie.velocidadeBase * 1.3;
        if (dist <= 24) {
          c.fase = "contendo";
          c.tempoFase = 0;
          p.modo = "capturada";
          p.vibrandoPresa = false;
          p.lutaIntensidade = 0;
        } else {
          const dSafe = Math.max(1, dist);
          st.x += (dx / dSafe) * vel * dt;
          st.y += (dy / dSafe) * vel * dt;
        }
      }
    }

    // ----------------------------------------------------------------------
    // ESTILO F & G: ÑANDUOBYETÉ (Flanqueio em Arco + Laço) e FILHOTE (Aprendiz!)
    // ----------------------------------------------------------------------
    if (c.estilo === "nandu_laco" || c.estilo === "filhote_curioso") {
      if (c.fase === "detectando") {
        flags.andando = false;
        st.anguloAlvo = angParaPresa;
        if (c.tempoFase >= 0.48) {
          c.fase = "espreitando";
          c.tempoFase = 0;
        }
      } else if (c.fase === "espreitando") {
        // Ñanduobyeté descreve arco de flanqueio lateral para surpreender pelo flanco!
        const flanco = c.estilo === "nandu_laco" && dist > 65 ? c.ladoFlanqueio * 0.42 : 0;
        const angAprox = Math.atan2(dy, dx) + flanco;
        st.anguloAlvo = (angAprox * 180) / Math.PI + 90;
        const vel = inst.especie.velocidadeBase * 1.48;
        if (dist <= 46) {
          if (c.estilo === "filhote_curioso" && p.def.id === "mosca") {
            // Filhote se assusta quando a mosca grande entra em alerta e vibra as asas!
            p.modo = "alerta";
            p.tempoAlerta = 0.5;
            inst.caca = null;
            acionarFuga(inst);
            return false;
          }
          c.fase = "bote";
          c.tempoFase = 0;
        } else {
          st.x += Math.cos(angAprox) * vel * dt;
          st.y += Math.sin(angAprox) * vel * dt;
        }
      } else if (c.fase === "bote") {
        st.anguloAlvo = angParaPresa;
        const vel = inst.especie.velocidadeBase * 2.45;
        if (dist <= 22) {
          criarRastroPonto(p.x, p.y, true);
          c.fase = "contendo";
          c.tempoFase = 0;
          p.modo = "capturada";
          p.vibrandoPresa = true;
          p.lutaIntensidade = 1;
        } else {
          const dSafe = Math.max(1, dist);
          st.x += (dx / dSafe) * vel * dt;
          st.y += (dy / dSafe) * vel * dt;
        }
      }
    }

    // ----------------------------------------------------------------------
    // FASES FINAIS: DUELO DE CONTENÇÃO (PARALISIA GRADUAL) → ARRASTE COM PESO!
    // ----------------------------------------------------------------------
    if (c.fase === "contendo") {
      flags.andando = false;
      flags.contendoPresa = true;
      const durCont = p.def.porte === "gigante" ? 2.25 : p.def.porte === "medio" ? 1.45 : 1.05;
      const progCont = Math.min(1, c.tempoFase / durCont);
      // Luta intensa no início e acalma suavemente (efeito realista de contenção/veneno!)
      p.lutaIntensidade = Math.max(0, Math.pow(1 - progCont, 1.35));
      p.vibrandoPresa = p.lutaIntensidade > 0.08;
      if (c.estilo === "golias_emboscada") flags.presasAbertas = progCont < 0.42;

      // Reação física sutil do corpo do predador segurando uma presa grande se debatendo!
      if (p.def.porte === "gigante" && p.lutaIntensidade > 0.1) {
        st.anguloAlvo = st.angulo + Math.sin(inst.tempoVida * 22) * 3.8 * p.lutaIntensidade;
      }

      const rad = ((st.angulo - 90) * Math.PI) / 180;
      const offsetBoca = inst.tamPx * (p.def.porte === "gigante" ? 0.34 : 0.36);
      const tremor = p.lutaIntensidade * (p.def.porte === "gigante" ? 3.2 : 1.8);
      p.x = st.x + Math.cos(rad) * offsetBoca + Math.sin(inst.tempoVida * 34) * tremor;
      p.y = st.y + Math.sin(rad) * offsetBoca - Math.cos(inst.tempoVida * 31) * tremor * 0.7;
      p.anguloAlvo = st.angulo + (p.def.porte === "gigante" ? 74 : 45);

      if (c.tempoFase >= durCont) {
        p.vibrandoPresa = false;
        p.lutaIntensidade = 0;
        c.fase = "levando";
        c.tempoFase = 0;
        c.alvoFuga = bordaMaisProxima(st.x, st.y, inst.tamPx * 1.4);
      }
    } else if (c.fase === "levando") {
      const alvo = c.alvoFuga || bordaMaisProxima(st.x, st.y, inst.tamPx * 1.4);
      const fx = alvo.x - st.x;
      const fy = alvo.y - st.y;
      const dF = Math.hypot(fx, fy);
      // Peso real: carregar Lagartinho ou Lagarta Gigante deixa a Tarântula Golias mais lenta e cadenciada!
      const pesoPresa = p.def.porte === "gigante" ? 0.68 : p.def.porte === "medio" ? 0.86 : 0.96;
      const vel = inst.especie.velocidadeBase * pesoPresa;
      if (estaForaDaTela(st.x, st.y, inst.tamPx) || c.tempoFase > 22) {
        flags.terminado = true;
      } else if (dF <= vel * dt + 10) {
        // Caso o alvo antigo tenha ficado dentro da tela (ex.: resize), empurra a saída para bem fora da borda!
        c.alvoFuga = bordaMaisProxima(st.x, st.y, Math.max(100, inst.tamPx * 1.75));
      } else {
        st.x += (fx / dF) * vel * dt;
        st.y += (fy / dF) * vel * dt;
        st.anguloAlvo = (Math.atan2(fy, fx) * 180) / Math.PI + 90;
        const rad = ((st.angulo - 90) * Math.PI) / 180;
        const offsetBoca = inst.tamPx * (p.def.porte === "gigante" ? 0.34 : 0.36);
        p.x = st.x + Math.cos(rad) * offsetBoca;
        p.y = st.y + Math.sin(rad) * offsetBoca;
        p.anguloAlvo = st.angulo + (p.def.porte === "gigante" ? 76 : 45);
      }
    }

    return true;
  }

  // Helper: desvia a rota suavemente em arco para longe de outra aranha (sempre até fora da borda!)
  function desviarRotaAposEncontro(inst, outro, sinalPerp = 1, velMult = 1.15) {
    if (!inst || !inst.estado) return;
    const st = inst.estado;
    let dx = outro && outro.estado ? st.x - outro.estado.x : Math.cos(((st.angulo - 90) * Math.PI) / 180);
    let dy = outro && outro.estado ? st.y - outro.estado.y : Math.sin(((st.angulo - 90) * Math.PI) / 180);
    const d = Math.max(1, Math.hypot(dx, dy));
    dx /= d;
    dy /= d;
    // Combina afastamento + componente lateral para formar desvio em "V" ou arco largo
    const perpX = -dy * sinalPerp;
    const perpY = dx * sinalPerp;
    const dirX = dx * 0.72 + perpX * 0.68;
    const dirY = dy * 0.72 + perpY * 0.68;
    const alvoRefX = st.x + dirX * 260;
    const alvoRefY = st.y + dirY * 260;

    if (inst.fioSvg && inst.fioSvg.parentNode) {
      inst.fioSvg.parentNode.removeChild(inst.fioSvg);
      inst.fioSvg = null;
      inst.fioPath = null;
      inst.estabPath = null;
    }
    const saida = bordaMaisProxima(alvoRefX, alvoRefY, Math.max(72, inst.tamPx * 1.45));
    const midX = lerp(st.x, saida.x, 0.4) + perpX * 54;
    const midY = lerp(st.y, saida.y, 0.4) + perpY * 54;
    const dist = Math.max(50, Math.hypot(saida.x - st.x, saida.y - st.y));

    st.tipo = "travessia_curva";
    st.temFio = false;
    st.temTeiaCanto = false;
    st.temFioVento = false;
    st.elAlvo = null;
    st.p0 = { x: st.x, y: st.y };
    st.p1 = { x: midX, y: midY };
    st.p2 = { x: lerp(midX, saida.x, 0.6), y: lerp(midY, saida.y, 0.6) };
    st.p3 = { x: saida.x, y: saida.y };
    st.t = 0;
    st.velEscalar = Math.max(0.7, velMult);
    st.pausaFeita = true;
    st.pausaRestante = 0;
    st.faseSalto = "andando";
    st.duracao = Math.max(1.8, dist / (inst.especie.velocidadeBase * Math.max(0.8, velMult)));
  }

  // Helper: converte um filhote em fuga aérea por ballooning (dispersão real pelo vento!)
  function acionarFugaBallooning(inst, outro) {
    if (!inst || !inst.estado) return;
    const st = inst.estado;
    const W = window.innerWidth || 1200;
    if (inst.fioSvg && inst.fioSvg.parentNode) {
      inst.fioSvg.parentNode.removeChild(inst.fioSvg);
      inst.fioSvg = null;
      inst.fioPath = null;
      inst.estabPath = null;
    }
    const fio = criarSvgFio();
    inst.fioSvg = fio.svg;
    inst.fioPath = fio.path;
    const dirX = outro && outro.estado && st.x < outro.estado.x ? -1 : 1;
    st.tipo = "ballooning";
    st.temFioVento = true;
    st.temFio = false;
    st.temTeiaCanto = false;
    st.elAlvo = null;
    st.x0 = st.x;
    st.y0 = st.y;
    st.x1 = st.x + dirX * rand(220, Math.max(320, W * 0.42));
    st.y1 = -Math.max(70, inst.tamPx * 1.8);
    st.t = 0;
    st.duracao = rand(4.2, 6.0);
    st.ampOnda = rand(18, 32);
    st.freqOnda = rand(2.2, 3.2);
    inst.fugindo = false;
    inst.fugaAlvo = null;
    criarRastroPonto(st.x, st.y, true);
  }

  function obterRaioDeteccaoGolias(especieId) {
    switch (especieId) {
      case "papa_moscas": return 340; // Visão telescópica Salticidae: avista de muito longe!
      case "filhote": return 275;     // Ultra-sensível às vibrações pesadas da Golias
      case "nandu": return 235;
      case "tecela_canto": return 225;
      case "aranha_pavao": return 215;
      case "aranha_joro": return 210;
      default: return 230;
    }
  }

  let ultimoCheckEncontrosTs = 0;
  function verificarEncontrosEntreAranhas() {
    if (ativas.length < 2) return;
    const agora = performance.now();
    if (agora - ultimoCheckEncontrosTs < 120) return;
    ultimoCheckEncontrosTs = agora;

    for (let i = 0; i < ativas.length; i++) {
      const a = ativas[i];
      if (a.fugindo || a.caca || a.interacao || a.acaoEspecial || a.cooldownInteracao > 0 || a.defesaRestante > 0) continue;
      if (a.estado.tipo === "ballooning" || a.estado.tipo === "rapel_fio" || a.estado.tipo === "repouso_teia_canto") continue;

      for (let j = i + 1; j < ativas.length; j++) {
        const b = ativas[j];
        if (b.fugindo || b.caca || b.interacao || b.acaoEspecial || b.cooldownInteracao > 0 || b.defesaRestante > 0) continue;
        if (b.estado.tipo === "ballooning" || b.estado.tipo === "rapel_fio" || b.estado.tipo === "repouso_teia_canto") continue;

        const dist = Math.hypot(a.estado.x - b.estado.x, a.estado.y - b.estado.y);
        const aGolias = a.especie.id === "tarantula_golias";
        const bGolias = b.especie.id === "tarantula_golias";

        // 1. ENCONTRO COM A TARÂNTULA GOLIAS — Cada espécie reage conforme seus sentidos e biologia real!
        if (aGolias !== bGolias) {
          const gigante = aGolias ? a : b;
          const menor = aGolias ? b : a;
          const raioGolias = obterRaioDeteccaoGolias(menor.especie.id);
          if (dist >= raioGolias) continue;

          const idMenor = menor.especie.id;
          // Golias só se incomoda em virar se a menor chegou realmente perto (< 185 px)
          if (dist < 185) {
            gigante.interacao = { tipo: "presenca_golias", tempo: 0, duracao: 0.65, outro: menor };
            gigante.cooldownInteracao = 6;
          }

          if (idMenor === "papa_moscas" || idMenor === "aranha_pavao") {
            // Salticidae (Papa-Moscas / Aranha-Pavão): detecta de longe, fecha o leque, foca e salta para longe!
            menor.interacao = {
              tipo: "fuga_visual_salto",
              tempo: 0,
              duracao: 0.7,
              outro: gigante,
              origX: menor.estado.x,
              origY: menor.estado.y,
              saltoIniciado: false
            };
          } else if (idMenor === "filhote") {
            // Pânico de dispersão: sobressalto breve e fuga aérea em ballooning!
            menor.interacao = { tipo: "fuga_ballooning_panico", tempo: 0, duracao: 0.28, outro: gigante };
          } else if (idMenor === "aranha_joro") {
            // FREEZE_SHY: trava perfeitamente imóvel por 2–5 s antes de se afastar com cautela
            menor.interacao = { tipo: "galhinho_depois_fuga", tempo: 0, duracao: rand(2.0, 3.6), outro: gigante };
          } else if (idMenor === "tecela_canto") {
            // Vibração defensiva rápida (web-bouncing) e fuga veloz!
            menor.interacao = { tipo: "balanco_fuga_tecela", tempo: 0, duracao: 0.52, outro: gigante };
          } else {
            // Ñanduobyeté: recuo curto em guarda tátil + contorno largo para longe das quelíceras!
            menor.interacao = {
              tipo: "guarda_e_contorno_largo",
              tempo: 0,
              duracao: 0.58,
              outro: gigante,
              ladoContorno: Math.random() < 0.5 ? 1 : -1
            };
          }
          menor.cooldownInteracao = 10;
          break;
        }

        // 2. ENCONTROS ENTRE OUTRAS ESPÉCIES (NÃO-GOLIAS)
        const raioEncontro =
          a.especie.id === "papa_moscas" || b.especie.id === "papa_moscas"
            ? (a.tamPx + b.tamPx) * 0.85 + 68
            : (a.tamPx + b.tamPx) * 0.78 + 46;
        if (dist >= raioEncontro) continue;

        // 2A. Duas Aranhas-Pavão: Ritual Completo de Dança & Cortejo (exclusivo da Aranha-Pavão!)
        if (a.especie.id === "aranha_pavao" && b.especie.id === "aranha_pavao" && !a.acaoEspecial && !b.acaoEspecial) {
          const cx = (a.estado.x + b.estado.x) * 0.5;
          const cy = (a.estado.y + b.estado.y) * 0.5;
          montarRitualCortejoSalticidae(a, b, cx, cy, false);
          a.cooldownInteracao = 12;
          b.cooldownInteracao = 12;
          break;
        }

        // 2A''. Duas Papa-Moscas: Avaliação visual por paralaxe e cumprimento curioso (sem dança da Aranha-Pavão!)
        if (a.especie.id === "papa_moscas" && b.especie.id === "papa_moscas") {
          a.interacao = { tipo: "avaliacao_visual", tempo: 0, duracao: 0.95, outro: b, ladoDesvio: 1 };
          b.interacao = { tipo: "avaliacao_visual", tempo: 0, duracao: 0.95, outro: a, ladoDesvio: -1 };
          a.cooldownInteracao = 10;
          b.cooldownInteracao = 10;
          break;
        }

        // 2A'. Aranha-Pavão × Papa-Moscas / Ñanduobyeté: abre o leque e executa a PEACOCK_DANCE!
        const aPavao = a.especie.id === "aranha_pavao";
        const bPavao = b.especie.id === "aranha_pavao";
        if (aPavao !== bPavao) {
          const pavao = aPavao ? a : b;
          const plateia = aPavao ? b : a;
          if ((plateia.especie.id === "papa_moscas" || plateia.especie.id === "nandu") && Math.random() < 0.72) {
            pavao.interacao = { tipo: "danca_pavao_exibicao", tempo: 0, duracao: rand(3.4, 4.6), outro: plateia, ladoDesvio: Math.random() < 0.5 ? 1 : -1 };
            plateia.interacao = { tipo: "guarda_cautela", tempo: 0, duracao: 2.6, outro: pavao, ladoDesvio: -1 };
            a.cooldownInteracao = 12;
            b.cooldownInteracao = 12;
            break;
          }
        }

        // 2B. Diferença relevante de porte (>= 1.28x): Intimidação / Predação Intraguilda!
        const razaoPorte = Math.max(a.tamPx, b.tamPx) / Math.max(1, Math.min(a.tamPx, b.tamPx));
        if (razaoPorte >= 1.28 && a.especie.id !== b.especie.id) {
          const maior = a.tamPx >= b.tamPx ? a : b;
          const menor = maior === a ? b : a;
          maior.interacao = { tipo: "intimidacao_porte", tempo: 0, duracao: 0.85, outro: menor };
          if (menor.especie.id === "filhote") {
            menor.interacao = { tipo: "fuga_ballooning_panico", tempo: 0, duracao: 0.3, outro: maior };
          } else if (menor.especie.id === "papa_moscas" || menor.especie.id === "aranha_pavao") {
            menor.interacao = {
              tipo: "fuga_visual_salto",
              tempo: 0,
              duracao: 0.66,
              outro: maior,
              origX: menor.estado.x,
              origY: menor.estado.y,
              saltoIniciado: false
            };
          } else {
            menor.interacao = { tipo: "guarda_e_contorno_largo", tempo: 0, duracao: 0.55, outro: maior, ladoContorno: Math.random() < 0.5 ? 1 : -1 };
          }
          a.cooldownInteracao = 9;
          b.cooldownInteracao = 9;
          break;
        }

        // 2C. Papa-Moscas × Outra espécie (porte próximo): Avaliação visual por paralaxe + desvio cauteloso!
        if ((a.especie.id === "papa_moscas" || b.especie.id === "papa_moscas") && a.especie.id !== b.especie.id) {
          const papa = a.especie.id === "papa_moscas" ? a : b;
          const outra = papa === a ? b : a;
          papa.interacao = { tipo: "avaliacao_visual", tempo: 0, duracao: 0.95, outro: outra, ladoDesvio: Math.random() < 0.5 ? 1 : -1 };
          outra.interacao = { tipo: "guarda_cautela", tempo: 0, duracao: 0.85, outro: papa, ladoDesvio: -1 };
          a.cooldownInteracao = 9;
          b.cooldownInteracao = 9;
          break;
        }

        // 2D. Aranha-Joro (tímida) congela imóvel para a outra passar direto
        const aCriptica = a.especie.id === "aranha_joro";
        const bCriptica = b.especie.id === "aranha_joro";
        if ((aCriptica !== bCriptica) && Math.random() < 0.48) {
          const criptica = aCriptica ? a : b;
          const passante = criptica === a ? b : a;
          criptica.interacao = {
            tipo: criptica.especie.id === "aranha_joro" ? "camuflagem_galhinho_passagem" : "camuflagem_achatada_passagem",
            tempo: 0,
            duracao: 1.4,
            outro: passante
          };
          passante.interacao = { tipo: "inspecao_breve", tempo: 0, duracao: 0.48, outro: criptica, ladoDesvio: Math.random() < 0.5 ? 1 : -1 };
          a.cooldownInteracao = 9;
          b.cooldownInteracao = 9;
          break;
        }

        // 2E. Porte semelhante (demais encontros): Advertência Territorial Mútua (leg-fencing) + Desvio divergente em "V"!
        const ladoV = Math.random() < 0.5 ? 1 : -1;
        a.interacao = { tipo: "advertencia_mutua", tempo: 0, duracao: 1.05, outro: b, ladoDesvio: ladoV };
        b.interacao = { tipo: "advertencia_mutua", tempo: 0, duracao: 1.05, outro: a, ladoDesvio: -ladoV };
        a.cooldownInteracao = 9;
        b.cooldownInteracao = 9;
        break;
      }
    }
  }

  // Se uma presa solta passa perto de aranhas compatíveis já na tela:
  // - Se 2 aranhas (EXCETO Golias) avistam o mesmo inseto (ou 1 intercepta a espreita da outra) -> DISPUTA PELA PRESA!
  // - Se apenas 1 aranha avista -> caça normal.
  function verificarOportunidadesDeCaca() {
    if (ativas.length === 0 || presasAtivas.length === 0) return;
    for (let i = 0; i < presasAtivas.length; i++) {
      const p = presasAtivas[i];
      if (p.emDisputa || p.modo === "capturada" || p.modo === "escapando" || p.modo === "presa_na_teia_persistente") continue;

      // Caso 1: Presa já está sendo espreitada por uma aranha (NÃO-Golias) e outra aranha (NÃO-Golias) chega perto -> BRIGA PELA PRESA!
      if (p.cacador) {
        const atual = p.cacador;
        const faseInicial = atual.caca && (atual.caca.fase === "detectando" || atual.caca.fase === "espreitando");
        if (faseInicial && atual.especie.id !== "tarantula_golias" && !atual.fugindo && !atual.acaoEspecial) {
          for (let j = 0; j < ativas.length; j++) {
            const rival = ativas[j];
            if (rival === atual || rival.especie.id === "tarantula_golias") continue;
            if (rival.caca || rival.fugindo || rival.interacao || rival.acaoEspecial || rival.cooldownInteracao > 0 || rival.defesaRestante > 0) continue;
            if (rival.estado.tipo === "ballooning" || rival.estado.tipo === "rapel_fio") continue;
            if (!rival.especie.presasAlvo || !rival.especie.presasAlvo.includes(p.def.id)) continue;
            const dR = Math.hypot(rival.estado.x - p.x, rival.estado.y - p.y);
            if (dR < 320) {
              montarDisputaPresa(atual, rival, p);
              break;
            }
          }
        }
        continue;
      }

      // Caso 2: Presa livre -> coleta todas as candidatas no raio de visão!
      const candidatas = [];
      for (let j = 0; j < ativas.length; j++) {
        const a = ativas[j];
        if (a.caca || a.fugindo || a.interacao || a.acaoEspecial || a.defesaRestante > 0) continue;
        if (a.estado.tipo === "ballooning" || a.estado.tipo === "rapel_fio") continue;
        if (!a.especie.presasAlvo || !a.especie.presasAlvo.includes(p.def.id)) continue;
        const d = Math.hypot(a.estado.x - p.x, a.estado.y - p.y);
        if (d < 350) {
          candidatas.push({ aranha: a, dist: d });
        }
      }
      if (candidatas.length === 0) continue;
      candidatas.sort((x, y) => x.dist - y.dist);

      // Se 2+ aranhas elegíveis (NENHUMA sendo Golias) avistaram o mesmo inseto -> brigam pela presa!
      const elegiveisDisputa = candidatas.filter(
        (c) => c.aranha.especie.id !== "tarantula_golias" && c.aranha.cooldownInteracao <= 0
      );
      if (elegiveisDisputa.length >= 2) {
        montarDisputaPresa(elegiveisDisputa[0].aranha, elegiveisDisputa[1].aranha, p);
      } else {
        vincularCaca(candidatas[0].aranha, p, Math.random() < 0.22);
      }
    }
  }

  // ==========================================================================
  // 9. MOTOR DE FÍSICA, CINEMÁTICA DAS PATAS & COMPORTAMENTOS NATURAIS
  // ==========================================================================

  function acionarFuga(inst) {
    if (inst.fugindo) return;
    const st = inst.estado;
    if (inst.brain) inst.brain.onStartle(1.25, true);

    // Argiope na teia: reação exclusiva WEB_PUMPING violento na primeira ameaça!
    if (st.tipo === "repouso_teia_canto" && st.fase === "aguardando_em_x" && !inst._webPumpUsado) {
      inst._webPumpUsado = true;
      st.vibracaoRestante = 1.45;
      return;
    }

    // Aranha-Joro: FREEZE_SHY breve (0.9–1.8s) para não parecer travada na tela
    const podeFreezeShy = !inst.brain || !inst.brain.isActionOnCooldown("FREEZE_SHY");
    if (inst.especie.timidaCongela && podeFreezeShy && !inst.camuflagemFeita && !inst.caca && !inst.acaoEspecial) {
      inst.camuflagemFeita = true;
      inst.camuflagemRestante = rand(0.9, 1.8);
      if (inst.brain) inst.brain.triggerActionCooldown("FREEZE_SHY");
      return;
    }

    // Se estava caçando ou segurando presa quando o cursor chegou perto, interrompe a caça e a presa escapa/é solta!
    if (inst.caca) {
      const presaCaca = inst.caca.presa;
      limparFioCaca(inst);
      inst.caca = null;
      if (presaCaca) {
        if (presaCaca.modo === "capturada") {
          presaCaca.cacador = null;
          removerPresa(presaCaca);
        } else {
          presaCaca.modo = "escapando";
          presaCaca.cacador = null;
        }
      }
    }

    // Tarântula Golias: THREAT_POSE e THREAT_SHOCKWAVE (exigem provocação do cursor e cooldown lendário 120–300s)
    if (inst.especie.posturaDefensiva && !inst.defesaFeita) {
      const podeThreat = !inst.brain || !inst.brain.isActionOnCooldown("THREAT_POSE");
      if (podeThreat) {
        inst.defesaFeita = true;
        inst.defesaRestante = 1.45;
        if (inst.brain) {
          inst.brain.triggerActionCooldown("THREAT_POSE");
          inst.brain.physiology.adrenaline = Math.min(100, inst.brain.physiology.adrenaline + 42);
        }
        if (cursorAtual.ativo) {
          st.anguloAlvo = (Math.atan2(cursorAtual.y - st.y, cursorAtual.x - st.x) * 180) / Math.PI + 90;
        }
        // Se safety < 40 e adrenaline > 65 sob provocação, emite THREAT_SHOCKWAVE nos cards vizinhos!
        if (
          domPhysics &&
          habitatScanner &&
          inst.brain &&
          inst.brain.drives.safety < 40 &&
          inst.brain.physiology.adrenaline > 65 &&
          !inst.brain.isActionOnCooldown("THREAT_SHOCKWAVE")
        ) {
          inst.brain.triggerActionCooldown("THREAT_SHOCKWAVE");
          domPhysics.triggerThreatShockwave(st.x, st.y, habitatScanner.blocks, inst.uid);
        }
        return;
      }
    }

    // Defesa Nível 2 da Tarântula Golias: provocação repetida após THREAT_POSE aciona THREAT_SHOCKWAVE + pelos urticantes!
    if (inst.especie.posturaDefensiva && inst.defesaFeita && !inst.urticanteFeito && cursorAtual.ativo) {
      const distC = Math.hypot(cursorAtual.x - st.x, cursorAtual.y - st.y);
      if (distC < 125) {
        inst.urticanteFeito = true;
        if (domPhysics && habitatScanner && (!inst.brain || !inst.brain.isActionOnCooldown("THREAT_SHOCKWAVE"))) {
          if (inst.brain) inst.brain.triggerActionCooldown("THREAT_SHOCKWAVE");
          domPhysics.triggerThreatShockwave(st.x, st.y, habitatScanner.blocks, inst.uid);
        }
        inst.acaoEspecial = { tipo: "chute_urticante", fase: "chutando", tempo: 0, particulasLancadas: false };
        return;
      }
    }

    // Aranha-Pavão assustada: fecha o leque imediatamente e apaga o palco (COURTSHIP_STAGE_LIFT startled)
    if (inst.especie.id === "aranha_pavao") {
      if (domPhysics) domPhysics.endCourtshipStage(inst.uid, true);
      if (inst._classeDancaPavao) {
        inst._classeDancaPavao = false;
        inst.wrap.classList.remove("danca-pavao");
      }
    }

    // Filhote Tecelão: fuga instantânea pelo fio aéreo (AERIAL_THREAD_ESCAPE) se houver reserva de seda >= 20
    if (
      inst.especie.id === "filhote" &&
      st.tipo !== "ballooning" &&
      (!inst.brain || inst.brain.physiology.silkReserve >= 20)
    ) {
      if (inst.brain) inst.brain.onSilkSpent(16);
      acionarFugaBallooning(inst, cursorAtual.ativo ? cursorAtual : null);
      return;
    }

    limparAcaoEspecial(inst);
    inst.fugindo = true;
    inst.interacao = null;
    inst.camuflagemRestante = 0;
    inst._startle = null;
    inst.atencaoClique = null;
    inst._exitingHotZone = null;
    inst._evadirFoco = null;

    if (st.tipo === "rapel_fio") {
      st.fase = "subindo";
      return;
    }
    if (st.tipo === "espiadinha") {
      st.fase = "saindo";
      st.t = 0;
      st.origemSaidaX = st.x;
      st.origemSaidaY = st.y;
      return;
    }
    if (st.tipo === "repouso_teia_canto") {
      st.fase = "partindo";
      st.t = 0;
      st.origemPartidaX = st.x;
      st.origemPartidaY = st.y;
      return;
    }

    const alvo = bordaMaisProxima(st.x, st.y, inst.tamPx * 1.4);
    inst.fugaAlvo = { x: alvo.x, y: alvo.y };
    if (inst.especie.id === "papa_moscas" || inst.especie.id === "aranha_pavao") {
      st.faseSalto = "no_ar";
      st.saltoT = 0;
      if (domPhysics && habitatScanner) {
        const hzTakeoff = habitatScanner.getHotZoneAt(st.x, st.y) || habitatScanner.getBlockAt(st.x, st.y);
        if (hzTakeoff && hzTakeoff.el) domPhysics.triggerHopRecoil(hzTakeoff.el, 1.1);
      }
    }
  }

  // PEACOCK_DANCE (Maratus volans): leque iridescente aberto, abdômen erguido tamborilando, 1º/3º pares
  // acenando e passos laterais em arco com pausas teatrais. A dança oscila em torno de uma base fixa e o
  // deslocamento lateral volta a zero no fim (envelope), evitando qualquer "teleporte" ao retomar a rota.
  function aplicarDancaPavao(inst, st, flags, dt, alvo, restante) {
    if (!inst || !inst.especie || inst.especie.id !== "aranha_pavao") return;
    if (!inst._baseDanca) inst._baseDanca = { x: st.x, y: st.y, t: 0 };
    const b = inst._baseDanca;
    b.t += dt;
    flags.cortejoExibicao = true;
    flags.dancaPavao = true;
    if (alvo && Number.isFinite(alvo.x) && Number.isFinite(alvo.y)) {
      st.anguloAlvo = (Math.atan2(alvo.y - b.y, alvo.x - b.x) * 180) / Math.PI + 90;
    }
    const rad = ((st.angulo || 0) * Math.PI) / 180;
    const env = Math.max(0, Math.min(1, b.t / 0.35, Math.max(0, restante) / 0.45));
    const fase = b.t * 2.3;
    const s = Math.sin(fase);
    // Senoide "achatada" nos extremos = passo lateral rápido + pausa teatral
    const lateral = Math.sign(s) * Math.pow(Math.abs(s), 0.55) * 15 * env;
    st.x = b.x + Math.cos(rad) * lateral;
    st.y = b.y + Math.sin(rad) * lateral;
    flags.andando = Math.abs(Math.cos(fase)) > 0.4 && env > 0.2;
  }

  function animarPatasEComportamentos(inst, dt, andando, desloc, noAr, agachando, extras = {}) {
    if (typeof AranhasCinematicaIK !== "undefined") {
      AranhasCinematicaIK.atualizarBiomecanicaAranha(inst, dt, extras, cursorAtual, presasAtivas);
    }
    const t = inst.tempoVida;
    const amp = inst.especie.ampPata || 10;
    const emDefesa = Boolean(extras.emDefesa);
    const emPosturaX = Boolean(extras.emPosturaX);
    const beliscando = Boolean(extras.beliscando);
    const vibrandoTeia = Boolean(extras.vibrandoTeia);
    const presasAbertas = Boolean(extras.presasAbertas);
    const armandoBoteGolias = Boolean(extras.armandoBoteGolias);
    const contendoPresa = Boolean(extras.contendoPresa);
    const emboscadaBracos = Boolean(extras.emboscadaBracos);
    const arremessandoSeda = Boolean(extras.arremessandoSeda);
    const cumprimentando = Boolean(extras.cumprimentando);
    const paralaxe = Boolean(extras.paralaxe);
    const acumulandoPressao = Boolean(extras.acumulandoPressao);
    const boteHidraulico = Boolean(extras.boteHidraulico);
    const golpePicareta = Boolean(extras.golpePicareta);
    const dancaSeda = Boolean(extras.dancaSeda);
    const digestaoSuccao = Boolean(extras.digestaoSuccao);
    const camuflagemGalhinho = Boolean(extras.camuflagemGalhinho);
    const chuteUrticante = Boolean(extras.chuteUrticante);
    const bebendoAgua = Boolean(extras.bebendoAgua);
    const ehPavao = Boolean(inst.especie && inst.especie.id === "aranha_pavao");
    const dancaCortejo = ehPavao && Boolean(extras.dancaCortejo);
    const dancaPavao = ehPavao && Boolean(extras.dancaPavao);
    if (inst._classeDancaPavao !== dancaPavao) {
      inst._classeDancaPavao = dancaPavao;
      inst.wrap.classList.toggle("danca-pavao", dancaPavao);
    }
    if (!dancaPavao && inst._baseDanca) {
      inst._baseDanca = null;
      if (domPhysics) domPhysics.endCourtshipStage(inst.uid, false);
    } else if (dancaPavao && domPhysics && habitatScanner) {
      const palco = habitatScanner.getBlockAt(inst.estado.x, inst.estado.y) || (habitatScanner.getNearestSolidWall(inst.estado.x, inst.estado.y, 48)?.wall?.block);
      if (palco && palco.el) {
        domPhysics.updateCourtshipStage(inst.uid, palco.el, t);
      }
    }
    const cortejoZigueZague = ehPavao && Boolean(extras.cortejoZigueZague);
    const cortejoExibicao = ehPavao && Boolean(extras.cortejoExibicao);
    const cortejoCongelar = Boolean(extras.cortejoCongelar);
    const cortejoTransferencia = Boolean(extras.cortejoTransferencia);
    const femeaAceitando = Boolean(extras.femeaAceitando);
    const mordendoPedaco = Boolean(extras.mordendoPedaco);
    const pulsoMordida = Number(extras.pulsoMordida) || 0;
    const disputaAmeaca = Boolean(extras.disputaAmeaca);
    const disputaEsgrima = Boolean(extras.disputaEsgrima);
    const disputaCombate = Boolean(extras.disputaCombate);
    const ecdiseContraindo = Boolean(extras.ecdiseContraindo);
    const tateandoCursor = Boolean(extras.tateandoCursor);
    const espreguicando = Boolean(extras.espreguicando);
    const encolhida = Boolean(extras.encolhida);

    // 0. Quelíceras articuladas da Tarântula Golias (abrem na defesa/bote, fecham na picareta e mastigam pedaço por pedaço!)
    if (inst.queliceraEsq && inst.queliceraDir) {
      let angQ = 0;
      let syQ = 1;
      if (golpePicareta) {
        // Movimento vertical de picareta cravando as presas!
        angQ = 4;
        syQ = 1.18;
      } else if (mordendoPedaco) {
        // Mordidas rítmicas marcadas: abre as quelíceras, fecha cravando e tritura cada pedaço!
        angQ = 9 + pulsoMordida * 9.5;
        syQ = 1.06 + Math.max(0, -pulsoMordida) * 0.16;
      } else if (digestaoSuccao) {
        // Trituração lenta com a base das quelíceras durante digestão externa
        angQ = 6 + Math.sin(t * 7.5) * 4.5;
      } else if (emDefesa || presasAbertas) {
        angQ = 17 + Math.sin(t * 28) * 2.5;
      } else if (contendoPresa) {
        angQ = 7;
      }
      const txQE = `rotate(${(-angQ).toFixed(1)}deg) scaleY(${syQ.toFixed(2)})`;
      if (txQE !== inst._lastQTx) {
        inst._lastQTx = txQE;
        inst.queliceraEsq.style.transform = txQE;
        inst.queliceraDir.style.transform = `rotate(${angQ.toFixed(1)}deg) scaleY(${syQ.toFixed(2)})`;
      }
    }

    // 1. Respiração sutil contínua no abdômen (ou balanço na Dança da Seda / exibição Maratus / sucção!)
    if (inst.abdomen) {
      let escX = 1 + Math.sin(t * 2.1 + inst.uid) * 0.018;
      let escY = 1 - Math.sin(t * 2.1 + inst.uid) * 0.015;
      let rotAbd = andando ? Math.sin(inst.fasePassada * 0.5) * 2.2 : 0;

      if (dancaSeda) {
        rotAbd = Math.sin(t * 7.8) * 19;
        escX = 1 + Math.sin(t * 7.8) * 0.035;
        escY = 1.03;
      } else if (cortejoExibicao) {
        // Fase 3 Salticidae/Maratus: abdômen erguido verticalmente vibrando em alta velocidade + tamborilamento!
        rotAbd = Math.sin(t * 22) * 22;
        escX = 1.12;
        escY = 0.84;
      } else if (cortejoZigueZague || dancaCortejo) {
        // Fase 2 Zigue-Zague: balanço rítmico acompanhando os passos laterais
        rotAbd = Math.sin(t * 11) * 14;
        escX = 1.04;
        escY = 0.94;
      } else if (cortejoCongelar || femeaAceitando) {
        rotAbd = 0;
        escX = femeaAceitando ? 0.95 : 1;
        escY = femeaAceitando ? 0.95 : 1;
      } else if (ecdiseContraindo) {
        // 11. Ecdise: contrações metabólicas lentas bombeando hemolinfa
        const cM = Math.sin(t * 4.2);
        escX = 1 + cM * 0.075;
        escY = 1 - cM * 0.065;
        rotAbd = Math.sin(t * 2.1) * 3;
      } else if (bebendoAgua || digestaoSuccao) {
        // 1. Capilaridade / 6. Estômago bombeador: pulsação rítmica suave
        const bomba = Math.sin(t * (bebendoAgua ? 4.4 : 5.2));
        escX = 1 + bomba * 0.048;
        escY = 1 - bomba * 0.04;
        rotAbd = Math.sin(t * 2.6) * 1.6;
      } else if (encolhida) {
        // 5. Soneca: respiração bem lenta
        escX = 1 + Math.sin(t * 0.95) * 0.012;
        escY = 1 - Math.sin(t * 0.95) * 0.01;
      } else if (camuflagemGalhinho) {
        escX = 0.9;
        escY = 1.06;
        rotAbd = 0;
      } else if (disputaCombate || disputaEsgrima || disputaAmeaca) {
        // Abdômen contraído e alerta durante exibição agonística, esgrima ou engalfinhamento
        escX = disputaCombate ? 1.06 : 1.035;
        escY = disputaCombate ? 0.92 : 0.95;
        rotAbd = Math.sin(t * (disputaCombate ? 28 : disputaEsgrima ? 17 : 10)) * (disputaCombate ? 5.2 : 2.6);
      } else if (agachando) {
        // Preparação para pular da Papa-moscas: achata o abdômen e faz micro-wiggle de mira!
        escX = 1.12;
        escY = 0.85;
        rotAbd = Math.sin(t * 34) * 5.2;
      } else if (emDefesa || armandoBoteGolias || acumulandoPressao) {
        escX = 1.045;
        escY = 0.945;
        rotAbd = Math.sin(t * 28) * 1.4;
      } else if (!andando && inst.comportamentoAtual === "ancorar_seda") {
        const tap = Math.sin(Math.min(1, inst.tempoComportamento * 1.4) * Math.PI);
        escY = 1 + tap * 0.08;
        escX = 1 - tap * 0.04;
        if (!inst.ancoraMarcada && inst.tempoComportamento > 0.35) {
          inst.ancoraMarcada = true;
          criarRastroPonto(inst.estado.x, inst.estado.y, true);
        }
      } else if (!andando && inst.comportamentoAtual === "escovar_cerdas") {
        rotAbd = Math.sin(inst.tempoComportamento * 5.2) * 3.5;
      }
      // Soma micro-física de inércia (Follow-Through elástico nas curvas/arrancadas)
      rotAbd += inst._inerciaAbd || 0;
      const txAbd = `rotate(${rotAbd.toFixed(1)}deg) scale(${escX.toFixed(3)}, ${escY.toFixed(3)})`;
      if (txAbd !== inst._lastAbdTx) {
        inst._lastAbdTx = txAbd;
        inst.abdomen.style.transform = txAbd;
      }
    }

    // 2. Micro-inclinação do cefalotórax & pedipalpos
    let rotCefalo = 0;
    let rotPalpos = Math.sin(t * 4.2 + inst.uid) * 3.5;
    let tyPalpos = 0;

    if (emDefesa || armandoBoteGolias) {
      rotCefalo = Math.sin(t * 36) * 2.4;
      rotPalpos = Math.sin(t * 38) * 11;
    } else if (agachando) {
      // Preparação para pular (Salticidae): pedipalpos vibram rapidamente calibrando a mira do salto!
      rotCefalo = Math.sin(t * 28) * 3.5;
      rotPalpos = Math.sin(t * 36) * 15;
      tyPalpos = Math.sin(t * 36) * 2.6;
    } else if (acumulandoPressao || cortejoCongelar) {
      rotCefalo = 0;
      rotPalpos = cortejoCongelar ? 0 : Math.sin(t * 14) * 5;
    } else if (femeaAceitando) {
      rotCefalo = 0;
      rotPalpos = Math.sin(t * 3) * 2;
    } else if (camuflagemGalhinho) {
      rotCefalo = 0;
      rotPalpos = 0;
    } else if (tateandoCursor) {
      rotCefalo = Math.sin(t * 4.5) * 11;
      rotPalpos = Math.sin(t * 14) * 9;
    } else if (bebendoAgua) {
      rotCefalo = Math.sin(t * 4.4) * 1.8;
      rotPalpos = Math.sin(t * 8.8) * 6;
    } else if (cortejoTransferencia) {
      rotCefalo = Math.sin(t * 7) * 3.5;
      rotPalpos = Math.sin(t * 16) * 11;
      tyPalpos = Math.sin(t * 16) * 2;
    } else if (cortejoExibicao) {
      // Inclinação lateral do corpo + pedipalpos balançando vigorosamente para cima e para baixo!
      rotCefalo = Math.sin(t * 8.5) * 11;
      rotPalpos = Math.sin(t * 20) * 14;
      tyPalpos = Math.sin(t * 20) * 3.2;
    } else if (cortejoZigueZague || dancaCortejo) {
      rotCefalo = Math.sin(t * 7.5) * 7.5;
      rotPalpos = Math.sin(t * 16) * 13;
      tyPalpos = Math.sin(t * 16) * 2.8;
    } else if (disputaCombate) {
      rotCefalo = Math.sin(t * 26) * 9.5;
      rotPalpos = Math.sin(t * 36) * 18;
      tyPalpos = Math.sin(t * 36) * 2.2;
    } else if (disputaEsgrima) {
      rotCefalo = Math.sin(t * 18) * 6.5;
      rotPalpos = Math.sin(t * 28) * 15;
      tyPalpos = Math.sin(t * 28) * 1.8;
    } else if (disputaAmeaca) {
      rotCefalo = Math.sin(t * 9.5) * 4.5;
      rotPalpos = Math.sin(t * 18) * 12;
    } else if (mordendoPedaco) {
      rotCefalo = Math.sin(t * 9.5) * 3.2;
      rotPalpos = pulsoMordida * 15;
      tyPalpos = Math.max(0, -pulsoMordida) * 2.5;
    } else if (digestaoSuccao) {
      rotCefalo = Math.sin(t * 5.2) * 2.2;
      rotPalpos = Math.sin(t * 7.5) * 9;
    } else if (contendoPresa) {
      rotCefalo = Math.sin(t * 14) * 3.2;
      rotPalpos = Math.sin(t * 22) * 12;
    } else if (paralaxe) {
      // Paralaxe real de Salticidae: inclina o cefalotórax lateralmente para medir distância exata!
      rotCefalo = Math.sin(t * 7.5) * 10;
      rotPalpos = Math.sin(t * 14) * 7;
    } else if (cumprimentando) {
      rotCefalo = Math.sin(t * 6) * 5;
      rotPalpos = Math.sin(t * 18) * 11;
    } else if (vibrandoTeia) {
      rotCefalo = Math.sin(t * 26) * 3;
      rotPalpos = Math.sin(t * 24) * 6;
    } else if (!andando && !noAr) {
      let headTiltExtra = 0;
      if (inst.microCtrl && inst.microCtrl.activeGesture) {
        const gStep = inst.microCtrl.stepActiveGesture(dt);
        inst.comportamentoAtual = gStep.ikKey;
        inst.tempoComportamento = gStep.virtualTime;
        headTiltExtra = gStep.headTiltDeg * 0.35;
      } else {
        inst.tempoComportamento += dt;
      }
      if (inst.comportamentoAtual === "grooming" || inst.comportamentoAtual === "banho_completo") {
        rotCefalo = Math.sin(inst.tempoComportamento * 4.5) * 4 + headTiltExtra * 0.4;
        rotPalpos = Math.sin(inst.tempoComportamento * 12) * 11;
      } else if (inst.comportamentoAtual === "curiosa") {
        rotCefalo = Math.sin(inst.tempoComportamento * 2.6) * 8 + headTiltExtra;
        rotPalpos = Math.sin(inst.tempoComportamento * 9) * 7;
      } else if (inst.comportamentoAtual === "probing") {
        rotCefalo = Math.sin(inst.tempoComportamento * 2.2) * 4.5 + headTiltExtra * 0.5;
      } else if (inst.comportamentoAtual === "escovar_cerdas") {
        rotCefalo = Math.sin(inst.tempoComportamento * 2.4) * 2.5;
        rotPalpos = Math.sin(inst.tempoComportamento * 6.5) * 5;
      }
    } else {
      inst.tempoComportamento = 0;
      inst.ancoraMarcada = false;
    }

    if (inst.cefalo) {
      // Soma saccades visuais discretas nas Salticidae (Papa-Moscas e Aranha-Pavão)
      const ehSalticidae = inst.especie.id === "papa_moscas" || inst.especie.id === "aranha_pavao";
      const rotCefFinal = rotCefalo + (ehSalticidae ? (inst._headSaccadeAng || 0) : 0);
      const txCef = `rotate(${rotCefFinal.toFixed(1)}deg)`;
      if (txCef !== inst._lastCefTx) {
        inst._lastCefTx = txCef;
        inst.cefalo.style.transform = txCef;
      }
    }
    if (inst.palpos) {
      const txPalp = tyPalpos
        ? `translateY(${tyPalpos.toFixed(1)}px) rotate(${rotPalpos.toFixed(1)}deg)`
        : `rotate(${rotPalpos.toFixed(1)}deg)`;
      if (txPalp !== inst._lastPalpTx) {
        inst._lastPalpTx = txPalp;
        inst.palpos.style.transform = txPalp;
      }
    }

    // 3. Cinemática Individual das 8 Patas
    if (andando && desloc > 0.02) {
      inst.fasePassada += desloc * inst.especie.fatorPassada;
    }

    for (let i = 0; i < inst.patas.length; i++) {
      const p = inst.patas[i];
      const ikP = inst.ikPatas && inst.ikPatas[i] ? inst.ikPatas[i] : null;
      let alvoAng = 0;
      let alvoDistalAng = 0;

      if (camuflagemGalhinho) {
        // 3. Postura Tetragnatha: todas as 8 patas alinhadas rente ao eixo do corpo (galhinho imóvel!)
        if (p.par === 0) alvoAng = p.lado * -34;
        else if (p.par === 1) alvoAng = p.lado * -46;
        else if (p.par === 2) alvoAng = p.lado * 44;
        else alvoAng = p.lado * 32;
      } else if (chuteUrticante) {
        // 2. Tarântula Golias raspa vigorosamente o 4º par traseiro no abdômen lançando pelos urticantes!
        if (p.par === 3) alvoAng = p.lado * (-22 + Math.sin(t * 44 + (p.lado === 1 ? Math.PI : 0)) * 16);
        else alvoAng = p.lado * -6;
      } else if (cortejoCongelar) {
        // Fase 1 — Macho completamente imóvel avaliando a fêmea
        alvoAng = p.par === 0 ? p.lado * -8 : 0;
      } else if (femeaAceitando) {
        // Desfecho A — Fêmea recolhe as patas em postura passiva receptiva
        alvoAng = p.par <= 1 ? p.lado * 12 : p.lado * -12;
      } else if (cortejoExibicao) {
        // Fase 3 — Semáforos com o 1º par + 3º par erguido no ar (Maratus/Plexippus)!
        if (p.par === 0) alvoAng = p.lado * (-30 + Math.sin(t * 17 + (p.lado === 1 ? 0 : Math.PI * 0.35)) * 14);
        else if (p.par === 2) alvoAng = p.lado * (-28 + Math.sin(t * 15) * 10);
        else alvoAng = Math.sin(t * 10 + p.faseBase) * 4;
      } else if (cortejoZigueZague || dancaCortejo) {
        // Fase 2 — 1º par erguido amplo para o alto/lados (silhueta inconfundível) enquanto os outros caminham via IK!
        if (p.par === 0) {
          alvoAng = p.lado * (-26 + Math.sin(t * 11) * 7);
          alvoDistalAng = p.lado * -14;
        } else if (p.par === 2) {
          alvoAng = p.lado * (-10 + Math.sin(t * 12 + p.faseBase) * 8);
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = Math.sin(inst.fasePassada + p.faseBase) * 11;
        }
      } else if (cortejoTransferencia) {
        // Desfecho A — Macho apoiado suavemente sobre o dorso da fêmea
        alvoAng = p.par <= 1 ? p.lado * -12 : p.lado * 10;
      } else if (tateandoCursor) {
        // 6. Papa-Moscas tateia suavemente a pontinha do cursor parado com o 1º par!
        if (p.par === 0 && p.lado === 1) alvoAng = -22 + Math.sin(t * 12) * 9;
        else if (p.par === 0) alvoAng = 14;
        else alvoAng = Math.sin(t * 2 + p.faseBase) * 2;
      } else if (espreguicando) {
        // 5. Espreguiçada pós-soneca ou pós-ecdise: estica par I para frente e par IV para trás!
        if (p.par === 0) alvoAng = p.lado * -22;
        else if (p.par === 3) alvoAng = p.lado * 20;
        else alvoAng = p.lado * 4;
      } else if (encolhida) {
        // 5. Soneca encolhida: recolhe as patas perto do corpo
        alvoAng = p.par <= 1 ? p.lado * 10 : p.lado * -10;
      } else if (bebendoAgua) {
        // 1. Apoia patas dianteiras na borda da gota de orvalho
        if (p.par === 0) alvoAng = p.lado * -15;
        else alvoAng = Math.sin(t * 1.4 + p.faseBase) * 1.5;
      } else if (boteHidraulico) {
        // Etapa 3 — Extensão hidráulica por hemolinfa: todas as patas projetam-se para frente/trás no salto!
        alvoAng = p.par <= 1 ? p.lado * -24 : p.lado * 18;
      } else if (acumulandoPressao) {
        // Etapa 2 — Ergue ligeiramente o 1º par acumulando pressão interna para o bote hidráulico!
        if (p.par === 0) alvoAng = p.lado * -16;
        else if (p.par >= 2) alvoAng = p.lado * -8;
        else alvoAng = p.lado * -5;
      } else if (disputaCombate) {
        // Engalfinhamento curto: pares I e II travam e empurram com energia; pares traseiros apoiam via IK real!
        if (p.par === 0) {
          alvoAng = p.lado * (-31 + Math.sin(t * 30 + (p.lado === 1 ? 0 : Math.PI)) * 17);
          alvoDistalAng = p.lado * (16 + Math.cos(t * 30) * 12);
        } else if (p.par === 1) {
          alvoAng = p.lado * (-20 + Math.cos(t * 26 + (p.lado === 1 ? Math.PI : 0)) * 13);
          alvoDistalAng = p.lado * 12;
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = p.lado * 9;
        }
      } else if (disputaEsgrima) {
        // Esgrima de patas dianteiras (Leg-Fencing): toques alternados ágeis no par I, guarda no par II, passos IK atrás!
        if (p.par === 0) {
          alvoAng = p.lado * (-30 + Math.sin(t * 24 + (p.lado === 1 ? 0 : Math.PI * 0.85)) * 18);
          alvoDistalAng = p.lado * (-12 + Math.cos(t * 24 + (p.lado === 1 ? 0 : Math.PI * 0.85)) * 16);
        } else if (p.par === 1) {
          alvoAng = p.lado * (-17 + Math.sin(t * 16 + p.lado) * 7);
          alvoDistalAng = p.lado * -10;
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = p.lado * 6;
        }
      } else if (disputaAmeaca) {
        // Postura de avaliação/ameaça em círculo: 1º par erguido amplo enquanto patas traseiras caminham via IK!
        if (p.par === 0) {
          alvoAng = p.lado * (-28 + Math.sin(t * 13 + p.lado * 0.6) * 6);
          alvoDistalAng = p.lado * -15;
        } else if (p.par === 1) {
          alvoAng = p.lado * (-16 + Math.sin(t * 11) * 4);
          alvoDistalAng = p.lado * -8;
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = p.lado * 5;
        }
      } else if (mordendoPedaco) {
        // Puxando e segurando pedaço por pedaço da Lagarta / Lagartinho com os pares I e II; pares III e IV plantados via IK!
        if (p.par === 0) {
          alvoAng = p.lado * (-22 + pulsoMordida * 7.5);
          alvoDistalAng = p.lado * (14 - pulsoMordida * 8);
        } else if (p.par === 1) {
          alvoAng = p.lado * (-13 - pulsoMordida * 4.5);
          alvoDistalAng = p.lado * 10;
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = Math.sin(t * 3 + p.faseBase) * 1.8;
        }
      } else if (digestaoSuccao) {
        // Etapa 6 — Patas dianteiras apoiam suavemente a presa sob as quelíceras durante a sucção; pares III e IV firmes via IK
        if (p.par === 0) {
          alvoAng = p.lado * (-18 + Math.sin(t * 5.2) * 2.5);
          alvoDistalAng = p.lado * 12;
        } else if (p.par === 1) {
          alvoAng = p.lado * -10;
          alvoDistalAng = p.lado * 8;
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = Math.sin(t * 2.4 + p.faseBase) * 1.5;
        }
      } else if (emDefesa || armandoBoteGolias) {
        if (p.par === 0) {
          alvoAng = p.lado * (-22 + Math.sin(t * 34 + p.lado) * 4.5);
          alvoDistalAng = p.lado * -14;
        } else if (p.par === 1) {
          alvoAng = p.lado * (-14 + Math.sin(t * 30) * 3);
          alvoDistalAng = p.lado * -10;
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = p.lado * 7;
        }
      } else if (contendoPresa) {
        // Abraça firmemente a presa com o 1º par (e 2º par se parada); na Dança da Seda, pares II, III e IV caminham em círculo via IK!
        if (p.par === 0) {
          alvoAng = p.lado * (-24 + Math.sin(t * 18) * 3.5);
          alvoDistalAng = p.lado * 16;
        } else if (p.par === 1 && !dancaSeda) {
          alvoAng = p.lado * (-14 + Math.cos(t * 16) * 2.5);
          alvoDistalAng = p.lado * 12;
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = p.lado * 5;
        }
      } else if (emboscadaBracos) {
        // Aranha-Pavão: abre bem os pares I e II em "U" de emboscada enquanto os pares III e IV caminham via IK!
        if (p.par === 0) {
          alvoAng = p.lado * -22;
          alvoDistalAng = p.lado * 14;
        } else if (p.par === 1) {
          alvoAng = p.lado * -16;
          alvoDistalAng = p.lado * 10;
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = p.lado * 4;
        }
      } else if (arremessandoSeda) {
        // Aranha-Joro: movimenta rapidamente o 4º par traseiro arremessando seda!
        if (p.par === 3) {
          alvoAng = p.lado * (14 + Math.sin(t * 24 + (p.lado === 1 ? Math.PI : 0)) * 18);
          alvoDistalAng = p.lado * (-16 + Math.cos(t * 24 + (p.lado === 1 ? Math.PI : 0)) * 16);
        } else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = Math.sin(t * 4 + p.faseBase) * 3;
        }
      } else if (paralaxe) {
        // Papa-Moscas congelada na espreita: patas dianteiras alertas e pares traseiros plantados via IK!
        if (p.par === 0) alvoAng = p.lado * (-10 + Math.sin(t * 7.5) * 3.5);
        else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = Math.sin(t * 7.5) * 2.5;
        }
      } else if (cumprimentando) {
        // Cumprimento tátil: tamborilamento alternado com o 1º par de patas!
        if (p.par === 0) alvoAng = p.lado * (-14 + Math.sin(t * 16 + (p.lado === 1 ? Math.PI : 0)) * 12);
        else if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          alvoAng = Math.sin(t * 2 + p.faseBase) * 2;
        }
      } else if (vibrandoTeia) {
        const baseX = p.par === 0 ? 11 : p.par === 1 ? -14 : p.par === 2 ? 14 : -10;
        alvoAng = p.lado * (baseX + Math.sin(t * 32 + p.par) * 5);
      } else if (emPosturaX) {
        const baseX = p.par === 0 ? 11 : p.par === 1 ? -15 : p.par === 2 ? 15 : -10;
        alvoAng = p.lado * baseX + Math.sin(t * 1.5 + p.faseBase) * 1.4;
        if (beliscando && p.par === 0 && p.lado === 1) {
          alvoAng += Math.sin(t * 14) * 9.5;
        }
      } else if (agachando) {
        alvoAng = p.par >= 2 ? p.lado * -13 : p.lado * 7;
        alvoDistalAng = p.par <= 1 ? p.lado * 18 : p.lado * -18;
      } else if (noAr) {
        alvoAng = p.par <= 1 ? p.lado * -16 : p.lado * 12;
        alvoDistalAng = p.par <= 1 ? p.lado * -12 : p.lado * 12;
      } else if (andando || (ikP && ikP.passoT < 1)) {
        // Locomoção (inclusive giros no próprio eixo) 100% comandada pelo Solver de Cinemática Inversa!
        if (ikP) {
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        } else {
          const fatorPar = p.par === 0 || p.par === 3 ? 1.1 : 0.92;
          alvoAng = Math.sin(inst.fasePassada + p.faseBase) * amp * fatorPar;
          alvoDistalAng = -alvoAng * 0.42;
        }
      } else if (inst.estado.tipo === "ballooning") {
        alvoAng = Math.sin(t * 2.2 + p.faseBase) * 5;
        alvoDistalAng = Math.cos(t * 2.2 + p.faseBase) * 6;
      } else {
        if (inst.comportamentoAtual === "banho_completo") {
          // 4. Higiene completa pata-a-pata: puxa 0-esq → 0-dir → 1-esq → 1-dir até as quelíceras!
          const seq = [
            { par: 0, lado: -1 },
            { par: 0, lado: 1 },
            { par: 1, lado: -1 },
            { par: 1, lado: 1 }
          ];
          const atual = seq[Math.floor(inst.tempoComportamento / 0.72) % seq.length];
          if (p.par === atual.par && p.lado === atual.lado) {
            alvoAng = p.lado * (-25 + Math.sin(inst.tempoComportamento * 13) * 8);
            alvoDistalAng = p.lado * 24;
          } else if (ikP) {
            alvoAng = ikP.angFemurGraus;
            alvoDistalAng = ikP.angDistalGraus;
          }
        } else if (inst.comportamentoAtual === "soneca_espreguica") {
          // 5. Soneca encolhida (0-1.6s) → Espreguiçada par I (1.6-2.2s) → par IV (2.2-2.8s)
          const tm = inst.tempoComportamento;
          if (tm < 1.6) {
            alvoAng = p.par <= 1 ? p.lado * 11 : p.lado * -11;
            alvoDistalAng = p.par <= 1 ? p.lado * 16 : p.lado * -16;
          } else if (tm < 2.2) {
            alvoAng = p.par === 0 ? p.lado * -22 : 0;
            alvoDistalAng = p.par === 0 ? p.lado * -14 : 0;
          } else {
            alvoAng = p.par === 3 ? p.lado * 20 : 0;
            alvoDistalAng = p.par === 3 ? p.lado * 14 : 0;
          }
        } else if (inst.comportamentoAtual === "grooming" && p.par === 0) {
          const ladoAtivo = Math.floor(inst.tempoComportamento / 0.85) % 2 === 0 ? -1 : 1;
          alvoAng = p.lado === ladoAtivo
            ? p.lado * (-18 + Math.sin(inst.tempoComportamento * 16) * 7)
            : (ikP ? ikP.angFemurGraus : p.lado * -3);
          alvoDistalAng = p.lado === ladoAtivo ? p.lado * 22 : (ikP ? ikP.angDistalGraus : 0);
        } else if (inst.comportamentoAtual === "escovar_cerdas" && p.par === 3) {
          const ladoAtivo = Math.floor(inst.tempoComportamento / 1.05) % 2 === 0 ? -1 : 1;
          alvoAng = p.lado === ladoAtivo
            ? p.lado * (-16 + Math.sin(inst.tempoComportamento * 11) * 7.5)
            : (ikP ? ikP.angFemurGraus : p.lado * 2);
          alvoDistalAng = p.lado === ladoAtivo ? p.lado * -20 : (ikP ? ikP.angDistalGraus : 0);
        } else if (inst.comportamentoAtual === "probing" && p.par === 0) {
          alvoAng = Math.sin(inst.tempoComportamento * 4.2 + (p.lado === 1 ? Math.PI : 0)) * 12;
          alvoDistalAng = -alvoAng * 0.55;
        } else if (ikP) {
          // Em repouso, mantém as 8 patas plantadas calmamente na posição real sem qualquer tremor!
          alvoAng = ikP.angFemurGraus;
          alvoDistalAng = ikP.angDistalGraus;
        }
      }

      // Se uma postura especial definiu alvoAng mas não definiu alvoDistalAng, articula o joelho de forma orgânica!
      if (alvoDistalAng === 0 && Math.abs(alvoAng) > 1.5 && (!ikP || !andando)) {
        alvoDistalAng = -alvoAng * 0.38;
      }

      // Quando SpiderLeg + Vec2 IK está ativo, 100% da geometria das patas (inclusive
      // posturas especiais, grooming, soneca/espreguiçar, postura em X e beliscar teia)
      // já é resolvida suavemente nos vértices reais em AranhasCinematicaIK!
      // Portanto garantimos ZERO transform rígido duplicado nos grupos <g>.
      if (ikP) {
        if (p._angEscrito !== 0) {
          p._angEscrito = 0;
          p.angAtual = 0;
          p.el.removeAttribute("transform");
        }
        if (p.distalEl && p._angDistalEscrito !== 0) {
          p._angDistalEscrito = 0;
          p.angDistalAtual = 0;
          p.distalEl.removeAttribute("transform");
        }
        continue;
      }

      const pivOx = p.ox;
      const pivOy = p.oy;
      const pivKx = p.kx;
      const pivKy = p.ky;

      p.angAtual = lerp(p.angAtual, alvoAng, Math.min(1, dt * 18));
      if (Math.abs(p.angAtual) < 0.12) {
        if (p._angEscrito !== 0) {
          p._angEscrito = 0;
          p.el.removeAttribute("transform");
        }
      } else if (p._angEscrito == null || Math.abs(p.angAtual - p._angEscrito) >= 0.18) {
        p._angEscrito = p.angAtual;
        p.el.setAttribute("transform", `rotate(${p.angAtual.toFixed(2)}, ${pivOx.toFixed(1)}, ${pivOy.toFixed(1)})`);
      }

      if (p.distalEl) {
        p.angDistalAtual = lerp(p.angDistalAtual || 0, alvoDistalAng, Math.min(1, dt * 20));
        if (Math.abs(p.angDistalAtual) < 0.12) {
          if (p._angDistalEscrito !== 0) {
            p._angDistalEscrito = 0;
            p.distalEl.removeAttribute("transform");
          }
        } else if (p._angDistalEscrito == null || Math.abs(p.angDistalAtual - p._angDistalEscrito) >= 0.18) {
          p._angDistalEscrito = p.angDistalAtual;
          p.distalEl.setAttribute("transform", `rotate(${p.angDistalAtual.toFixed(2)}, ${pivKx.toFixed(1)}, ${pivKy.toFixed(1)})`);
        }
      }
    }
  }

  function desenharTeiaCantoDinamica(inst, st, dt = 0.016) {
    if (!inst.fioPath) return;
    const opSeda = Math.max(0, Math.min(1, st.progressoSeda));
    if (inst.fioSvg) inst.fioSvg.style.opacity = (0.48 * opSeda).toFixed(3);

    // Física elástica amortecida (estilo Verlet/mola) para vibração orgânica dos fios da teia
    if (st.webVibAmp == null) {
      st.webVibAmp = 0;
      st.webVibVel = 0;
    }
    if (st.vibracaoRestante > 0) {
      st.webVibVel += Math.sin(inst.tempoVida * 36) * 260 * dt;
    } else if (st.beliscoRestante > 0) {
      st.webVibVel += Math.sin(inst.tempoVida * 20) * 120 * dt;
    }
    const springK = 240;
    const damping = 7.5;
    st.webVibVel += (-springK * st.webVibAmp - damping * st.webVibVel) * dt;
    st.webVibAmp = Math.max(-12, Math.min(12, st.webVibAmp + st.webVibVel * dt));

    const dx = st.px - st.vx;
    const dy = st.py - st.vy;
    const dist = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / dist;
    const uy = dy / dist;
    const nx = -uy;
    const ny = ux;
    const vib = st.webVibAmp;

    let dTeia = `M ${st.vx.toFixed(1)} ${st.vy.toFixed(1)} Q ${((st.vx + st.x) * 0.5 + nx * vib).toFixed(1)} ${((st.vy + st.y) * 0.5 + ny * vib).toFixed(1)} ${st.x.toFixed(1)} ${st.y.toFixed(1)}`;
    if (st.teiaPropria) {
      const r = st.raioTeia;
      const sgnX = st.canto === "top-right" || st.canto === "bottom-right" ? -1 : 1;
      const sgnY = st.canto === "bottom-left" || st.canto === "bottom-right" ? -1 : 1;
      const angs = [0.06, 0.28, 0.52, 0.78, 1.05, 1.30, 1.51];
      // Fios radiais surgem progressivamente enquanto a aranha ancora a estrutura da casa (0 -> 0.48)
      const radiaisVisiveis = Math.max(1, Math.ceil(Math.min(1, opSeda / 0.48) * angs.length));
      for (let i = 0; i < radiaisVisiveis; i++) {
        const ang = angs[i];
        const fracR = i === radiaisVisiveis - 1 && opSeda < 0.48 ? Math.min(1, (opSeda / 0.48) * angs.length - i) : 1;
        const ex = st.vx + sgnX * Math.cos(ang) * r * fracR;
        const ey = st.vy + sgnY * Math.sin(ang) * r * fracR;
        const vibFio = vib * (0.45 + 0.55 * Math.sin(i * 1.1 + inst.tempoVida * 6));
        const mx = (st.vx + ex) * 0.5 + nx * vibFio * 0.45;
        const my = (st.vy + ey) * 0.5 + ny * vibFio * 0.45;
        dTeia += ` M ${st.vx.toFixed(1)} ${st.vy.toFixed(1)} Q ${mx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`;
      }
      // Espirais concêntricas tecidas progressivamente conforme a aranha percorre o canto (0.45 -> 1.0)
      const aneis = [0.20, 0.36, 0.52, 0.68, 0.84, 0.96];
      const progEspiral = Math.max(0, (opSeda - 0.42) / 0.58);
      const aneisVisiveis = Math.floor(progEspiral * aneis.length);
      for (let j = 0; j < aneisVisiveis; j++) {
        const f = aneis[j];
        const rr = r * f;
        const sag = 0.66 + vib * 0.008 * f;
        dTeia += ` M ${(st.vx + sgnX * rr).toFixed(1)} ${(st.vy + sgnY * 2).toFixed(1)} Q ${(st.vx + sgnX * rr * sag + nx * vib * 0.72 * f).toFixed(1)} ${(st.vy + sgnY * rr * sag + ny * vib * 0.72 * f).toFixed(1)} ${(st.vx + sgnX * 2).toFixed(1)} ${(st.vy + sgnY * rr).toFixed(1)}`;
      }
    }
    if (dTeia !== inst._lastTeiaD) {
      inst._lastTeiaD = dTeia;
      inst.fioPath.setAttribute("d", dTeia);
    }

    if (inst.estabPath) {
      const passos = Math.floor(opSeda * 7);
      let dZ = "";
      if (passos >= 2) {
        const ampZ = 4.6;
        const compZ = 34;
        const xIni = st.px - ux * (compZ * 0.5);
        const yIni = st.py - uy * (compZ * 0.5);
        dZ = `M ${xIni.toFixed(1)} ${yIni.toFixed(1)}`;
        for (let k = 1; k <= passos; k++) {
          const frac = k / 7;
          const lado = k % 2 === 0 ? -1 : 1;
          dZ += ` L ${(xIni + ux * (compZ * frac) + nx * (lado * ampZ + vib * 0.65)).toFixed(1)} ${(yIni + uy * (compZ * frac) + ny * (lado * ampZ + vib * 0.65)).toFixed(1)}`;
        }
      }
      if (dZ !== inst._lastEstabD) {
        inst._lastEstabD = dZ;
        inst.estabPath.setAttribute("d", dZ);
      }
    }
  }

  // Controlador unificado das 6 ações especiais ricas (Orvalho, Urticante, Tatear Cursor, Cortejo, Ecdise, Mãe com Ooteca)
  function atualizarAcaoEspecial(inst, dt, flags) {
    const ac = inst.acaoEspecial;
    const st = inst.estado;
    if (!ac) return false;
    ac.tempo += dt;

    // 0. CAÇADA NA TEIA DE CANTO PERSISTENTE: corre -> embala -> alimenta -> repousa -> devora a teia -> sai!
    if (ac.tipo === "cacar_na_teia_canto") {
      const web = ac.web;
      const pr = ac.presa;
      if (!web) {
        inst.acaoEspecial = null;
        return false;
      }
      if (ac.fase === "correndo_presa") {
        if (!pr || !presasAtivas.includes(pr)) {
          ac.fase = "devorando_teia";
          ac.tempo = 0;
          web.consumindo = true;
          return true;
        }
        const dx = pr.x - st.x;
        const dy = pr.y - st.y;
        const dist = Math.hypot(dx, dy);
        const vel = 168;
        st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        if (dist <= 16) {
          ac.fase = "embalando";
          ac.tempo = 0;
          ac.cx = pr.x;
          ac.cy = pr.y;
        } else {
          st.x += (dx / dist) * vel * dt;
          st.y += (dy / dist) * vel * dt;
          flags.andando = true;
        }
      } else if (ac.fase === "embalando") {
        // Gira rapidamente em volta da presa envolvendo-a em um casulo de seda branca!
        const durEmb = 1.95;
        const frac = Math.min(1, ac.tempo / durEmb);
        const angOrb = ac.tempo * 7.8;
        const rOrb = 12;
        st.x = ac.cx + Math.cos(angOrb) * rOrb;
        st.y = ac.cy + Math.sin(angOrb) * rOrb;
        st.anguloAlvo = (Math.atan2(ac.cy - st.y, ac.cx - st.x) * 180) / Math.PI + 90;
        flags.arremessandoSeda = true;
        flags.andando = true;
        if (pr) {
          pr.casuloProgresso = frac;
          if (Math.random() < dt * 4) criarRastroPonto(ac.cx, ac.cy, true);
        }
        web.webVibVel += Math.sin(ac.tempo * 30) * 110 * dt;
        if (ac.tempo >= durEmb) {
          ac.fase = "alimentando";
          ac.tempo = 0;
        }
      } else if (ac.fase === "alimentando") {
        // Alimenta-se da presa embalada (sucção rítmica enquanto a presa encolhe e some)
        const durAli = 2.8;
        const frac = Math.min(1, ac.tempo / durAli);
        flags.andando = false;
        flags.digestaoSuccao = true;
        flags.contendoPresa = true;
        st.x = lerp(st.x, ac.cx, Math.min(1, dt * 6));
        st.y = lerp(st.y, ac.cy, Math.min(1, dt * 6));
        if (pr) {
          pr._escalaConsumo = Math.max(0.15, 1 - frac * 0.85);
          if (pr.wrap) pr.wrap.style.opacity = Math.max(0, 1 - frac).toFixed(2);
        }
        if (ac.tempo >= durAli) {
          if (inst.brain) inst.brain.onPreyConsumed(0.95);
          if (pr) {
            criarBolusExoesqueleto(ac.cx, ac.cy);
            removerPresa(pr);
          }
          web.presaPresa = null;
          ac.presa = null;
          ac.fase = "repouso_pos_refeicao";
          ac.tempo = 0;
        }
      } else if (ac.fase === "repouso_pos_refeicao") {
        // Espera um pouco no centro da teia em postura "X" após comer
        const dx = web.px - st.x;
        const dy = web.py - st.y;
        const d = Math.hypot(dx, dy);
        if (d > 10) {
          st.x += (dx / d) * 85 * dt;
          st.y += (dy / d) * 85 * dt;
          st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
          flags.andando = true;
        } else {
          flags.andando = false;
          flags.emPosturaX = true;
          st.anguloAlvo = web.anguloRepouso;
        }
        if (ac.tempo >= 2.6) {
          ac.fase = "devorando_teia";
          ac.tempo = 0;
          web.consumindo = true;
        }
      } else if (ac.fase === "devorando_teia") {
        // Devora a própria teia em espiral reversa (reciclando a seda!) até sumir por completo
        const durDev = 3.6;
        const frac = Math.min(1, ac.tempo / durDev);
        const sgnX = web.canto === "top-right" || web.canto === "bottom-right" ? -1 : 1;
        const sgnY = web.canto === "bottom-left" || web.canto === "bottom-right" ? -1 : 1;
        const angCanto = 0.14 + Math.abs(Math.sin(frac * 3.0 * Math.PI)) * 1.28;
        const raioDev = web.raioTeia * (0.84 * (1 - frac) + 0.08);
        const proxX = web.vx + sgnX * Math.cos(angCanto) * raioDev;
        const proxY = web.vy + sgnY * Math.sin(angCanto) * raioDev;
        st.anguloAlvo = (Math.atan2(proxY - st.y, proxX - st.x) * 180) / Math.PI + 90;
        st.x = lerp(st.x, proxX, Math.min(1, dt * 8));
        st.y = lerp(st.y, proxY, Math.min(1, dt * 8));
        flags.andando = true;
        flags.digestaoSuccao = true;
        web.progressoSeda = Math.max(0, 1 - frac);
        web.webVibVel += Math.sin(ac.tempo * 22) * 75 * dt;
        if (ac.tempo >= durDev) {
          removerTeiaPersistente(web);
          ac.fase = "saindo";
          ac.tempo = 0;
          const ehDir = web.canto === "top-right" || web.canto === "bottom-right";
          const ehInf = web.canto === "bottom-left" || web.canto === "bottom-right";
          ac.exitX = ehDir ? web.vx + inst.tamPx * 1.6 : web.vx - inst.tamPx * 1.6;
          ac.exitY = ehInf ? web.vy + inst.tamPx * 1.6 : web.vy - inst.tamPx * 1.6;
        }
      } else {
        const dx = ac.exitX - st.x;
        const dy = ac.exitY - st.y;
        const d = Math.hypot(dx, dy);
        st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        if (d <= 12 || estaForaDaTela(st.x, st.y, inst.tamPx)) {
          inst.acaoEspecial = null;
          flags.terminado = true;
        } else {
          st.x += (dx / d) * 95 * dt;
          st.y += (dy / d) * 95 * dt;
          flags.andando = true;
        }
      }
      return true;
    }

    // 1. BEBER GOTA DE ORVALHO
    if (ac.tipo === "beber_orvalho") {
      if (ac.gotaEl && ac.gotaYAtual != null && ac.gotaYAtual < ac.gy) {
        ac.gotaYAtual = Math.min(ac.gy, ac.gotaYAtual + Math.max(95, (ac.gy - ac.gotaYAtual) * 2.6) * dt);
        ac.gotaEl.style.top = `${ac.gotaYAtual.toFixed(1)}px`;
      }
      if (ac.fase === "indo") {
        const dx = ac.gx - st.x;
        const dy = ac.gy - st.y;
        const dist = Math.hypot(dx, dy);
        const distBoca = inst.tamPx * 0.42;
        if (dist <= distBoca + 6 && (ac.gotaYAtual == null || ac.gotaYAtual >= ac.gy - 2)) {
          ac.fase = "bebendo";
          ac.tempo = 0;
        } else {
          const vel = Math.max(54, inst.especie.velocidadeBase * 1.25);
          st.x += (dx / dist) * vel * dt;
          st.y += (dy / dist) * vel * dt;
          st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        }
      } else if (ac.fase === "bebendo") {
        flags.andando = false;
        flags.bebendoAgua = true;
        st.anguloAlvo = (Math.atan2(ac.gy - st.y, ac.gx - st.x) * 180) / Math.PI + 90;
        const frac = Math.min(1, ac.tempo / 3.2);
        if (ac.gotaEl) {
          const sc = Math.max(0.1, 1 - frac * 0.9);
          ac.gotaEl.style.transform = `translate(-50%, -50%) scale(${sc.toFixed(3)})`;
          ac.gotaEl.style.opacity = (0.92 - frac * 0.72).toFixed(2);
        }
        if (frac >= 1) {
          if (ac.gotaEl && ac.gotaEl.parentNode) ac.gotaEl.parentNode.removeChild(ac.gotaEl);
          ac.gotaEl = null;
          ac.fase = "limpando";
          ac.tempo = 0;
        }
      } else {
        flags.andando = false;
        inst.comportamentoAtual = "grooming";
        if (ac.tempo >= 0.95) {
          if (inst.brain) inst.brain.onDewDrunk();
          const continuar = Boolean(ac.continuarExplorando);
          inst.acaoEspecial = null;
          if (!continuar) encaminharParaSaidaBorda(inst, 1.0);
          return false;
        }
      }
      return true;
    }

    // 2. NUVEM DE PELOS URTICANTES (Tarântula Golias)
    if (ac.tipo === "chute_urticante") {
      if (ac.fase === "entrando") {
        const dx = (ac.alvoX ?? vpW * 0.4) - st.x;
        const dy = (ac.alvoY ?? vpH * 0.5) - st.y;
        const dist = Math.hypot(dx, dy);
        const vel = inst.especie.velocidadeBase * 1.9;
        st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        if (dist <= 16 || ac.tempo >= 6.5) {
          ac.fase = "aviso";
          ac.tempo = 0;
        } else {
          st.x += (dx / dist) * vel * dt;
          st.y += (dy / dist) * vel * dt;
          flags.andando = true;
        }
        return true;
      }
      flags.andando = false;
      if (ac.fase === "aviso") {
        flags.emDefesa = true;
        if (ac.tempo >= 0.75) {
          ac.fase = "chutando";
          ac.tempo = 0;
        }
      } else {
        flags.chuteUrticante = true;
        if (!ac.particulasLancadas && ac.tempo >= 0.16) {
          ac.particulasLancadas = true;
          lancarParticulasUrticantes(st.x, st.y, st.angulo);
        }
        if (ac.tempo >= 0.72) {
          inst.acaoEspecial = null;
          acionarFuga(inst);
          return false;
        }
      }
      return true;
    }

    // 6. PAPA-MOSCAS CURIOSA TATEANDO CURSOR PARADO
    if (ac.tipo === "tatear_cursor") {
      if (ac.fase === "aproximando") {
        const dx = ac.cx - st.x;
        const dy = ac.cy - st.y;
        const dist = Math.hypot(dx, dy);
        st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        if (dist <= 30 || ac.tempo >= 3.0) {
          ac.fase = "tateando";
          ac.tempo = 0;
        } else {
          const vel = inst.especie.velocidadeBase * 0.52;
          st.x += (dx / dist) * vel * dt;
          st.y += (dy / dist) * vel * dt;
        }
      } else if (ac.fase === "tateando") {
        flags.andando = false;
        flags.tateandoCursor = true;
        st.anguloAlvo = (Math.atan2(ac.cy - st.y, ac.cx - st.x) * 180) / Math.PI + 90;
        if (ac.tempo >= 0.72) {
          ac.fase = "pulinho_tras";
          ac.tempo = 0;
          ac.origX = st.x;
          ac.origY = st.y;
          const dx = st.x - ac.cx;
          const dy = st.y - ac.cy;
          const d = Math.max(1, Math.hypot(dx, dy));
          ac.destX = st.x + (dx / d) * 56;
          ac.destY = st.y + (dy / d) * 56;
        }
      } else {
        flags.andando = false;
        flags.noAr = true;
        const frac = Math.min(1, ac.tempo / 0.36);
        const arco = Math.sin(frac * Math.PI);
        st.x = lerp(ac.origX, ac.destX, frac);
        st.y = lerp(ac.origY, ac.destY, frac) - arco * 12;
        flags.escalaX = 1 + arco * 0.16;
        flags.escalaY = 1 + arco * 0.2;
        flags.sombraExtra = arco * 8;
        if (frac >= 1) {
          inst.curiosidadeFeita = true;
          inst.acaoEspecial = null;
          encaminharParaSaidaBorda(inst, 1.0);
          return false;
        }
      }
      return true;
    }

    // 9.5 EVENTO: DISPUTA AGONÍSTICA REALISTA POR PRESA (Avaliação Sequencial em 5 Estágios — EXCETO GOLIAS)
    if (ac.tipo === "disputa_presa") {
      const disp = ac.disputa;
      const p = disp && disp.presa && presasAtivas.includes(disp.presa) ? disp.presa : null;
      const rival = ac.rival && ativas.includes(ac.rival) ? ac.rival : null;

      // Proteção contra anomalias: se a presa sumiu antes da captura, libera suavemente para a borda!
      if (!disp || !p || disp.presaRemovida) {
        inst.wrap.classList.remove("em-disputa-presa");
        inst.acaoEspecial = null;
        encaminharParaSaidaBorda(inst, 1.0);
        return false;
      }

      // Apenas a aranha "a" (ou a sobrevivente, se "a" já saiu da disputa) avança o relógio compartilhado da disputa
      const aAtivaNaDisputa =
        disp.a && ativas.includes(disp.a) && disp.a.acaoEspecial && disp.a.acaoEspecial.disputa === disp;
      const controlaRelogio = inst === disp.a || !aAtivaNaDisputa;
      if (controlaRelogio) {
        disp.tempoFase += dt;
      }

      // Mantém a presa encurralada dentro da arena enquanto ninguém capturou
      if (disp.fase !== "resolucao") {
        p.modo = "pousada";
        p.tempoPausa = 4;
        p.vibrandoPresa = true;
        p.lutaIntensidade = 0.65;
      }

      const cx = isFinite(disp.centroX) ? disp.centroX : p.x;
      const cy = isFinite(disp.centroY) ? disp.centroY : p.y;
      const raioOrb = disp.raioOrbita || 54;
      const raioEsg = disp.raioEsgrima || 38;
      const raioEng = disp.raioEngalf || 28;

      const angParaPresa = (Math.atan2(p.y - st.y, p.x - st.x) * 180) / Math.PI + 90;
      const angParaRival = rival ? (Math.atan2(rival.estado.y - st.y, rival.estado.x - st.x) * 180) / Math.PI + 90 : angParaPresa;

      // Se a rival fugiu/sumiu antes de resolver, esta aranha vence automaticamente por W.O.!
      if (!rival && !disp.resolvida) {
        disp.vencedora = inst;
        disp.perdedora = ac.rival;
        disp.fase = "resolucao";
        disp.tempoFase = 0;
        disp.resolvida = true;
      }

      if (disp.fase === "convergindo") {
        // ESTÁGIO 1: Aproximação natural e travada brusca fora do alcance de bote ao avistar a rival
        const cosE = Math.cos(disp.eixoRad);
        const sinE = Math.sin(disp.eixoRad);
        const raioIni = raioOrb + 12;
        const alvoX = cx + cosE * (ac.lado * raioIni);
        const alvoY = cy + sinE * (ac.lado * raioIni);
        const dx = alvoX - st.x;
        const dy = alvoY - st.y;
        const dist = Math.hypot(dx, dy);
        const vel = Math.max(92, inst.especie.velocidadeBase * 1.48);
        if (dist > 7) {
          st.x += (dx / dist) * Math.min(dist, vel * dt);
          st.y += (dy / dist) * Math.min(dist, vel * dt);
          st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
          flags.andando = true;
        } else {
          // Trava brusca encarando a rival com o 1º par em alerta!
          flags.andando = false;
          flags.disputaAmeaca = true;
          st.anguloAlvo = angParaRival;
          st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * 16));
        }

        const rivalChegou =
          !rival ||
          Math.hypot(cx + cosE * (-ac.lado * raioIni) - rival.estado.x, cy + sinE * (-ac.lado * raioIni) - rival.estado.y) <= 15;
        const presaChegou = Math.hypot(cx - p.x, cy - p.y) <= 36;
        if (controlaRelogio && ((dist <= 13 && rivalChegou && presaChegou) || disp.tempoFase >= 7.5)) {
          disp.fase = "avaliacao_ameaca";
          disp.tempoFase = 0;
          disp.ultimoPulsoAmeaca = -1;
          criarOndaVibracao(cx, cy, "solo");
        }
      } else if (disp.fase === "avaliacao_ameaca") {
        // ESTÁGIO 2: Avaliação Visual em Círculo (Circling) + Postura de Ameaça elevada + sinais sísmicos no solo!
        inst.wrap.classList.add("em-disputa-presa");
        if (controlaRelogio) {
          // Orbita suavemente ~55° ao redor da presa avaliando o porte da rival
          disp.eixoRad += disp.sentidoOrbita * 0.68 * dt;
          const pulsoIdx = disp.tempoFase >= 0.92 ? 1 : disp.tempoFase >= 0.34 ? 0 : -1;
          if (pulsoIdx > disp.ultimoPulsoAmeaca) {
            disp.ultimoPulsoAmeaca = pulsoIdx;
            const emissor = pulsoIdx === 0 ? disp.a : disp.b;
            if (emissor && emissor.estado) criarOndaVibracao(emissor.estado.x, emissor.estado.y, "solo");
          }
        }
        const cosE = Math.cos(disp.eixoRad);
        const sinE = Math.sin(disp.eixoRad);
        const respiroRad = Math.sin(disp.tempoFase * 5.2 + ac.lado) * 4;
        const raioAtual = raioOrb + respiroRad;
        const alvoX = cx + cosE * (ac.lado * raioAtual);
        const alvoY = cy + sinE * (ac.lado * raioAtual);
        st.x = lerp(st.x, alvoX, Math.min(1, dt * 8.5));
        st.y = lerp(st.y, alvoY, Math.min(1, dt * 8.5));
        st.anguloAlvo = angParaRival;
        st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * 15));
        // Patas traseiras dão passos reais durante o movimento circular; 1º par fica erguido em ameaça!
        flags.andando = true;
        flags.disputaAmeaca = true;
        flags.escalaX = inst.especie.id === "aranha_pavao" ? 1.09 : 1.05;
        flags.escalaY = 1.07;
        flags.sombraExtra = 4.2;

        if (controlaRelogio && disp.tempoFase >= 1.4) {
          disp.fase = "esgrima_patas";
          disp.tempoFase = 0;
          disp.ultimoImpacto = -1;
        }
      } else if (disp.fase === "esgrima_patas") {
        // ESTÁGIO 3: Esgrima de Patas Dianteiras (Leg-Fencing) — 3 assaltos rítmicos na distância exata de alcance!
        inst.wrap.classList.add("em-disputa-presa");
        if (controlaRelogio) {
          disp.eixoRad += disp.sentidoOrbita * 0.24 * dt;
        }
        const cosE = Math.cos(disp.eixoRad);
        const sinE = Math.sin(disp.eixoRad);
        const perpX = -sinE;
        const perpY = cosE;

        // 3 ciclos nítidos de 0.48s: avanço rápido (0..0.18s) para tocar patas + recuo elástico (0.18..0.48s)
        const cicloDur = 0.48;
        const faseCiclo = (disp.tempoFase % cicloDur) / cicloDur;
        const pulsoAvanco = faseCiclo < 0.36
          ? Math.sin((faseCiclo / 0.36) * Math.PI)
          : -0.22 * Math.sin(((faseCiclo - 0.36) / 0.64) * Math.PI);

        // Vencedora começa a ganhar leve vantagem de terreno ao longo dos 3 assaltos
        const prog = Math.min(1, disp.tempoFase / 1.45);
        const empurraoDominio = (inst === disp.vencedora ? -1 : 1) * prog * 6.5 * ac.lado;
        const distAlvo = raioEsg - pulsoAvanco * 7.5;
        const desvioLat = Math.sin(disp.tempoFase * 6.5) * 4.5 * ac.lado;

        const alvoX = cx + cosE * (ac.lado * distAlvo + empurraoDominio) + perpX * desvioLat;
        const alvoY = cy + sinE * (ac.lado * distAlvo + empurraoDominio) + perpY * desvioLat;
        st.x = lerp(st.x, alvoX, Math.min(1, dt * 15));
        st.y = lerp(st.y, alvoY, Math.min(1, dt * 15));
        st.anguloAlvo = angParaRival;
        st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * 17));
        flags.andando = true;
        flags.disputaEsgrima = true;
        flags.escalaX = 1.05;
        flags.escalaY = 1.07 + Math.max(0, pulsoAvanco) * 0.03;
        flags.sombraExtra = 3.8 + Math.max(0, pulsoAvanco) * 1.4;

        // Onda sutil exatamente no ponto médio de toque das patas dianteiras em cada assalto!
        const assaltoIdx = Math.floor((disp.tempoFase + 0.38) / cicloDur);
        if (controlaRelogio && assaltoIdx > disp.ultimoImpacto && faseCiclo >= 0.14 && faseCiclo <= 0.34) {
          disp.ultimoImpacto = assaltoIdx;
          const mx = rival ? (st.x + rival.estado.x) * 0.5 : cx;
          const my = rival ? (st.y + rival.estado.y) * 0.5 : cy;
          criarOndaVibracao(mx, my, "impacto");
        }

        if (controlaRelogio && disp.tempoFase >= 1.45) {
          disp.fase = "climax_embate";
          disp.tempoFase = 0;
          disp.ultimoImpacto = -1;
          disp.climaxOndaEmitida = false;
        }
      } else if (disp.fase === "climax_embate") {
        // ESTÁGIO 4: Clímax Decisivo — Bote de Intimidação Explosivo OU Engalfinhamento Giratório Curto!
        inst.wrap.classList.add("em-disputa-presa");
        const souVencedora = inst === disp.vencedora;

        if (disp.tipoClimax === "bote_intimidacao") {
          const cosE = Math.cos(disp.eixoRad);
          const sinE = Math.sin(disp.eixoRad);
          const tC = disp.tempoFase;

          if (tC < 0.24) {
            // 4A.1: Vencedora se agacha comprimindo como mola; perdedora tenta sustentar a guarda
            const distAlvo = souVencedora ? raioEsg + 7 : raioEsg + 2;
            const alvoX = cx + cosE * (ac.lado * distAlvo);
            const alvoY = cy + sinE * (ac.lado * distAlvo);
            st.x = lerp(st.x, alvoX, Math.min(1, dt * 12));
            st.y = lerp(st.y, alvoY, Math.min(1, dt * 12));
            st.anguloAlvo = angParaRival;
            if (souVencedora) {
              flags.andando = false;
              flags.agachando = true;
              flags.acumulandoPressao = true;
              flags.escalaX = 1.09;
              flags.escalaY = 0.87;
              flags.sombraExtra = 1.5;
            } else {
              flags.andando = false;
              flags.disputaAmeaca = true;
              flags.escalaX = 1.04;
              flags.escalaY = 1.05;
            }
          } else if (tC < 0.66) {
            // 4A.2: Vencedora dispara bote explosivo para frente; perdedora leva susto e salta para trás!
            const pBote = Math.min(1, (tC - 0.24) / 0.42);
            const arcoSalto = Math.sin(pBote * Math.PI);
            if (controlaRelogio && !disp.climaxOndaEmitida) {
              disp.climaxOndaEmitida = true;
              criarOndaVibracao(disp.vencedora.estado.x, disp.vencedora.estado.y, "impacto");
            }
            if (souVencedora) {
              const distV = lerp(raioEsg + 7, Math.max(12, raioEsg - 24), Math.min(1, pBote * 1.35));
              const alvoX = cx + cosE * (ac.lado * distV);
              const alvoY = cy + sinE * (ac.lado * distV);
              st.x = lerp(st.x, alvoX, Math.min(1, dt * 22));
              st.y = lerp(st.y, alvoY, Math.min(1, dt * 22));
              st.anguloAlvo = angParaRival;
              flags.andando = false;
              flags.noAr = arcoSalto > 0.22;
              flags.boteHidraulico = true;
              flags.escalaX = 1.06;
              flags.escalaY = 1.14;
              flags.sombraExtra = 3 + arcoSalto * 5.5;
            } else {
              // Perdedora recua bruscamente ao ver o bote!
              const distP = lerp(raioEsg + 2, raioOrb + 36, Math.min(1, pBote * 1.25));
              const alvoX = cx + cosE * (ac.lado * distP);
              const alvoY = cy + sinE * (ac.lado * distP);
              st.x = lerp(st.x, alvoX, Math.min(1, dt * 16));
              st.y = lerp(st.y, alvoY, Math.min(1, dt * 16));
              st.anguloAlvo = angParaRival;
              flags.andando = false;
              flags.noAr = arcoSalto > 0.25;
              flags.escalaX = 0.94;
              flags.escalaY = 1.05;
              flags.sombraExtra = 2 + arcoSalto * 3.5;
            }
          } else {
            // 4A.3: Vencedora aterrissa dominante; perdedora já desequilibrada pronta para fugir
            st.anguloAlvo = angParaRival;
            if (souVencedora) {
              flags.andando = false;
              flags.disputaAmeaca = true;
              flags.escalaX = 1.07;
              flags.escalaY = 1.07;
              flags.sombraExtra = 3.2;
            } else {
              flags.andando = true;
              flags.escalaX = 0.96;
              flags.escalaY = 1.02;
            }
          }
        } else {
          // 4B: Engalfinhamento Giratório Curto (trava de patas girando ~80° + empurrão decisivo)
          const tC = disp.tempoFase;
          if (tC < 0.56) {
            if (controlaRelogio) {
              disp.eixoRad += disp.sentidoOrbita * 2.55 * dt;
              const ondaIdx = tC >= 0.32 ? 1 : tC >= 0.08 ? 0 : -1;
              if (ondaIdx > disp.ultimoImpacto) {
                disp.ultimoImpacto = ondaIdx;
                const mx = rival ? (st.x + rival.estado.x) * 0.5 : cx;
                const my = rival ? (st.y + rival.estado.y) * 0.5 : cy;
                criarOndaVibracao(mx, my, "impacto");
              }
            }
            const cosE = Math.cos(disp.eixoRad);
            const sinE = Math.sin(disp.eixoRad);
            const pulsoTrava = Math.sin(tC * 28) * 2.5;
            const alvoX = cx + cosE * (ac.lado * (raioEng + pulsoTrava));
            const alvoY = cy + sinE * (ac.lado * (raioEng + pulsoTrava));
            st.x = lerp(st.x, alvoX, Math.min(1, dt * 18));
            st.y = lerp(st.y, alvoY, Math.min(1, dt * 18));
            st.anguloAlvo = angParaRival;
            st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * 20));
            flags.andando = true;
            flags.disputaCombate = true;
            flags.escalaX = 1.06;
            flags.escalaY = 1.08;
            flags.sombraExtra = 4.6;
          } else {
            // Empurrão final separando a perdedora para trás!
            const cosE = Math.cos(disp.eixoRad);
            const sinE = Math.sin(disp.eixoRad);
            const pEmp = Math.min(1, (tC - 0.56) / 0.39);
            if (controlaRelogio && !disp.climaxOndaEmitida) {
              disp.climaxOndaEmitida = true;
              const mx = rival ? (st.x + rival.estado.x) * 0.5 : cx;
              const my = rival ? (st.y + rival.estado.y) * 0.5 : cy;
              criarOndaVibracao(mx, my, "impacto");
            }
            if (souVencedora) {
              const distV = lerp(raioEng, raioEng + 8, pEmp);
              st.x = lerp(st.x, cx + cosE * (ac.lado * distV), Math.min(1, dt * 14));
              st.y = lerp(st.y, cy + sinE * (ac.lado * distV), Math.min(1, dt * 14));
              st.anguloAlvo = angParaRival;
              flags.andando = false;
              flags.disputaAmeaca = true;
              flags.escalaX = 1.07;
              flags.escalaY = 1.08;
              flags.sombraExtra = 3.5;
            } else {
              const distP = lerp(raioEng, raioOrb + 40, pEmp);
              st.x = lerp(st.x, cx + cosE * (ac.lado * distP), Math.min(1, dt * 16));
              st.y = lerp(st.y, cy + sinE * (ac.lado * distP), Math.min(1, dt * 16));
              st.anguloAlvo = angParaRival;
              flags.andando = false;
              flags.noAr = pEmp < 0.65;
              flags.escalaX = 0.93;
              flags.escalaY = 1.06;
              flags.sombraExtra = 2.5;
            }
          }
        }

        if (controlaRelogio && disp.tempoFase >= 0.95) {
          disp.fase = "resolucao";
          disp.tempoFase = 0;
          disp.resolvida = true;
        }
      } else {
        // ESTÁGIO 5: RESOLUÇÃO — Fuga fiel à espécie na perdedora + Checagem de vigilância e captura na vencedora!
        inst.wrap.classList.remove("em-disputa-presa");
        const cosE = Math.cos(disp.eixoRad);
        const sinE = Math.sin(disp.eixoRad);
        const perpX = -sinE;
        const perpY = cosE;

        if (inst === disp.perdedora) {
          if (disp.tempoFase < 0.30) {
            // Recuo elástico breve ainda olhando a vencedora + fio de segurança
            flags.andando = disp.tempoFase >= 0.14;
            flags.noAr = disp.tempoFase < 0.14;
            const recuoVel = 128 * (1 - disp.tempoFase * 1.4);
            st.x += cosE * ac.lado * Math.max(35, recuoVel) * dt;
            st.y += sinE * ac.lado * Math.max(35, recuoVel) * dt;
            st.anguloAlvo = angParaRival;
            flags.escalaX = 0.95;
            flags.escalaY = 1.04;
          } else if (inst.especie.id === "aranha_pavao" && disp.tempoFase < 0.60) {
            // Aranha-Pavão foge primeiro em arrancada lateral típica (Thomisidae) antes de disparar!
            if (!disp.sedaPerdedoraMarcada) {
              disp.sedaPerdedoraMarcada = true;
              criarRastroPonto(st.x, st.y, true);
            }
            const dirLatX = perpX * disp.sentidoOrbita * 0.8 + cosE * ac.lado * 0.6;
            const dirLatY = perpY * disp.sentidoOrbita * 0.8 + sinE * ac.lado * 0.6;
            const normL = Math.hypot(dirLatX, dirLatY) || 1;
            const velCar = 165;
            st.x += (dirLatX / normL) * velCar * dt;
            st.y += (dirLatY / normL) * velCar * dt;
            const angMov = (Math.atan2(dirLatY, dirLatX) * 180) / Math.PI + 90;
            st.anguloAlvo = angMov + 80 * disp.sentidoOrbita;
            flags.andando = true;
          } else {
            if (!disp.sedaPerdedoraMarcada) {
              disp.sedaPerdedoraMarcada = true;
              criarRastroPonto(st.x, st.y, true);
            }
            inst.acaoEspecial = null;
            disp.perdedoraFugiu = true;

            if (inst.especie.id === "filhote") {
              // Filhote escapa flutuando em fio de seda ao vento (ballooning real!)
              acionarFugaBallooning(inst, disp.vencedora);
              return false;
            }

            // Demais espécies fogem em alta velocidade para a borda oposta à vencedora
            inst.fugindo = true;
            const fuga = bordaMaisProxima(
              st.x + cosE * ac.lado * 210,
              st.y + sinE * ac.lado * 210,
              Math.max(76, inst.tamPx * 1.45)
            );
            inst.fugaAlvo = { x: fuga.x, y: fuga.y };
            if (inst.especie.id === "papa_moscas") {
              st.faseSalto = "no_ar";
              st.saltoT = 0;
            }
            return false;
          }
        } else {
          // VENCEDORA: checagem breve de vigilância acompanhando a fuga da rival -> bote decisivo na presa!
          const tempoVig = disp.desistiu ? 0.18 : 0.42;
          if (disp.tempoFase < tempoVig) {
            flags.andando = false;
            flags.paralaxe = true;
            flags.disputaAmeaca = disp.tempoFase < tempoVig * 0.55;
            st.anguloAlvo = rival ? angParaRival : angParaPresa;
            st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * 14));
          } else {
            const dxP = p.x - st.x;
            const dyP = p.y - st.y;
            const dP = Math.hypot(dxP, dyP);
            st.anguloAlvo = angParaPresa;
            st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * 18));
            if (dP <= 20 || disp.tempoFase >= tempoVig + 0.85) {
              p.emDisputa = false;
              p.disputaRef = null;
              p.cacador = inst;
              p.modo = "capturada";
              p.vibrandoPresa = true;
              p.lutaIntensidade = 0.85;
              inst.acaoEspecial = null;
              inst.caca = {
                presa: p,
                estilo: inst.especie.estiloCaca || "nandu_laco",
                fase: "contendo",
                tempoFase: 0,
                podeEscapar: false,
                fioSvg: null,
                fioPath: null,
                tapeteEl: null,
                alvoFuga: bordaMaisProxima(st.x, st.y, Math.max(78, inst.tamPx * 1.45))
              };
              criarRastroPonto(p.x, p.y, true);
              criarOndaVibracao(p.x, p.y, "impacto");
              return false;
            } else {
              const velBote = Math.max(145, inst.especie.velocidadeBase * 2.25);
              st.x += (dxP / dP) * Math.min(dP, velBote * dt);
              st.y += (dyP / dP) * Math.min(dP, velBote * dt);
              const saltoBote = inst.especie.id === "papa_moscas" && dP > 18 && dP < 82;
              flags.andando = !saltoBote;
              flags.noAr = saltoBote;
              if (saltoBote) {
                flags.boteHidraulico = true;
                flags.sombraExtra = 5;
              }
            }
          }
        }
      }
      return true;
    }

    // 10. RITUAL REALISTA DE CORTEJO E DANÇA DO LEQUE (EXCLUSIVO DA ARANHA-PAVÃO)
    if (ac.tipo === "danca_cortejo") {
      if (!inst.especie || inst.especie.id !== "aranha_pavao") {
        inst.acaoEspecial = null;
        return false;
      }
      const outra = ac.parceira && ativas.includes(ac.parceira) ? ac.parceira : null;
      const rit = ac.ritual;
      if (!outra || !rit || ac.tempo >= ac.duracao) {
        inst.acaoEspecial = null;
        encaminharParaSaidaBorda(inst, 1.0);
        return false;
      }

      // Fase de entrada pelas bordas externas até o palco central antes de iniciar o relógio do ritual!
      if (rit.chegandoPalco) {
        ac.tempo = 0;
        if (ac.papel === "macho") rit.tempoChegada = (rit.tempoChegada || 0) + dt;
        const alvoEntradaX = ac.papel === "macho" ? (rit.machoIniX ?? rit.femeaX) : rit.femeaX;
        const alvoEntradaY = ac.papel === "macho" ? (rit.machoIniY ?? rit.femeaY) : rit.femeaY;
        const dxCh = alvoEntradaX - st.x;
        const dyCh = alvoEntradaY - st.y;
        const distCh = Math.hypot(dxCh, dyCh);
        const velCh = Math.max(96, inst.especie.velocidadeBase * 1.45);
        if (distCh > 12) {
          st.x += (dxCh / distCh) * Math.min(distCh, velCh * dt);
          st.y += (dyCh / distCh) * Math.min(distCh, velCh * dt);
          st.anguloAlvo = (Math.atan2(dyCh, dxCh) * 180) / Math.PI + 90;
          flags.andando = true;
        } else {
          flags.andando = false;
          st.anguloAlvo = (Math.atan2(outra.estado.y - st.y, outra.estado.x - st.x) * 180) / Math.PI + 90;
        }
        const alvoOutraX = ac.papel === "macho" ? rit.femeaX : (rit.machoIniX ?? rit.femeaX);
        const alvoOutraY = ac.papel === "macho" ? rit.femeaY : (rit.machoIniY ?? rit.femeaY);
        const outraPronta = Math.hypot(alvoOutraX - outra.estado.x, alvoOutraY - outra.estado.y) <= 16;
        if ((distCh <= 16 && outraPronta) || (rit.tempoChegada || 0) >= 8.0) {
          rit.chegandoPalco = false;
        }
        return true;
      }

      const t = ac.tempo;
      const cosE = Math.cos(rit.eixoRad);
      const sinE = Math.sin(rit.eixoRad);
      // Vetor perpendicular ao eixo Fêmea -> Macho para o deslocamento lateral em arco (zigue-zague)
      const perpX = -sinE;
      const perpY = cosE;
      const angParaOutra = (Math.atan2(outra.estado.y - st.y, outra.estado.x - st.x) * 180) / Math.PI + 90;

      if (ac.papel === "macho") {
        // FASE 1 (0 -> 1.05s): Alinhamento rápido dos olhos frontais + congelamento avaliativo
        if (t < 1.05) {
          inst.wrap.classList.remove("exibindo-cortejo");
          flags.andando = false;
          flags.cortejoCongelar = true;
          const alvoX = rit.femeaX + cosE * rit.distIni;
          const alvoY = rit.femeaY + sinE * rit.distIni;
          st.x = lerp(st.x, alvoX, Math.min(1, dt * 7));
          st.y = lerp(st.y, alvoY, Math.min(1, dt * 7));
          st.anguloAlvo = angParaOutra;
          st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * 16));
        }
        // FASE 2 (1.05 -> 4.35s): Aproximação em Zigue-Zague (passos curtos laterais em arco, 1º par erguido + palpos)
        else if (t < 4.35) {
          inst.wrap.classList.remove("exibindo-cortejo");
          const p = (t - 1.05) / 3.3;
          const dist = lerp(rit.distIni, 58, p);
          // Onda em degraus suaves para imitar passinhos laterais curtos com micro-pausas nos vértices
          const onda = Math.sin(p * Math.PI * 5);
          const ampLateral = lerp(52, 30, p);
          const deslocLat = Math.sign(onda) * Math.pow(Math.abs(onda), 0.72) * ampLateral;
          const arcoRadial = (1 - Math.cos(onda * Math.PI * 0.5)) * 12;

          const alvoX = rit.femeaX + cosE * (dist + arcoRadial) + perpX * deslocLat;
          const alvoY = rit.femeaY + sinE * (dist + arcoRadial) + perpY * deslocLat;
          const movendo = Math.abs(Math.cos(p * Math.PI * 5)) > 0.28;
          flags.andando = movendo;
          flags.cortejoZigueZague = true;
          st.x = lerp(st.x, alvoX, Math.min(1, dt * 8.5));
          st.y = lerp(st.y, alvoY, Math.min(1, dt * 8.5));
          st.anguloAlvo = angParaOutra;

          // Sinais sísmicos sutis enquanto avança
          if (t - rit.ultimoTamborilamento >= 0.68) {
            rit.ultimoTamborilamento = t;
            criarOndaVibracao(st.x, st.y, "cortejo");
          }
        }
        // FASE 3 (4.35 -> 7.65s): Exibição Visual & Coreografia da Aranha-Pavão (leque aberto + 3º par + vibrações!)
        else if (t < 7.65) {
          inst.wrap.classList.add("exibindo-cortejo");
          const p = (t - 4.35) / 3.3;
          const ciclo = (t - 4.35) % 0.82;
          const avancando = ciclo < 0.24;
          const passoIdx = Math.floor((t - 4.35) / 0.82);
          const dist = lerp(58, 38, Math.min(1, (passoIdx + (avancando ? ciclo / 0.24 : 1)) / 4));
          const lado = passoIdx % 2 === 0 ? 1 : -1;
          const deslocLat = lado * (18 * (1 - p * 0.55));

          const alvoX = rit.femeaX + cosE * dist + perpX * deslocLat;
          const alvoY = rit.femeaY + sinE * dist + perpY * deslocLat;
          st.x = lerp(st.x, alvoX, Math.min(1, dt * (avancando ? 12 : 4)));
          st.y = lerp(st.y, alvoY, Math.min(1, dt * (avancando ? 12 : 4)));
          st.anguloAlvo = angParaOutra + (avancando ? 0 : lado * 9);
          flags.andando = avancando;
          flags.cortejoExibicao = true;
          flags.dancaPavao = true;

          // Trilha sonora invisível: tamborilamento rápido do abdômen no substrato!
          if (t - rit.ultimoTamborilamento >= 0.42) {
            rit.ultimoTamborilamento = t;
            criarOndaVibracao(st.x, st.y, "cortejo");
          }
        }
        // FASE 4 (7.65s+): OS 3 DESFECHOS REAIS!
        else {
          const td = t - 7.65;
          if (!rit.desfechoIniciado) {
            rit.desfechoIniciado = true;
            rit.machoSaltoOrigX = st.x;
            rit.machoSaltoOrigY = st.y;
          }

          if (rit.desfecho === "aceitacao") {
            inst.wrap.classList.remove("exibindo-cortejo");
            if (td < 0.85) {
              // Toca delicadamente as pernas dianteiras da fêmea receptiva
              flags.andando = td < 0.45;
              flags.cumprimentando = true;
              const alvoX = rit.femeaX + cosE * 24;
              const alvoY = rit.femeaY + sinE * 24;
              st.x = lerp(st.x, alvoX, Math.min(1, dt * 6));
              st.y = lerp(st.y, alvoY, Math.min(1, dt * 6));
              st.anguloAlvo = angParaOutra;
            } else if (td < 2.25) {
              // Sobe suavemente sobre o dorso da fêmea para transferência com os pedipalpos
              inst.wrap.style.zIndex = "4";
              flags.andando = false;
              flags.cortejoTransferencia = true;
              const alvoX = rit.femeaX + cosE * 5;
              const alvoY = rit.femeaY + sinE * 5;
              st.x = lerp(st.x, alvoX, Math.min(1, dt * 5));
              st.y = lerp(st.y, alvoY, Math.min(1, dt * 5));
              flags.escalaX = 1.04;
              flags.escalaY = 1.04;
              flags.sombraExtra = 3;
            } else {
              // Desce calmamente ao lado
              inst.wrap.style.zIndex = "";
              flags.andando = true;
              const alvoX = rit.femeaX + perpX * 42 + cosE * 22;
              const alvoY = rit.femeaY + perpY * 42 + sinE * 22;
              st.x = lerp(st.x, alvoX, Math.min(1, dt * 5));
              st.y = lerp(st.y, alvoY, Math.min(1, dt * 5));
              st.anguloAlvo = (Math.atan2(alvoY - st.y, alvoX - st.x) * 180) / Math.PI + 90;
            }
          } else if (rit.desfecho === "rejeicao_pacifica") {
            inst.wrap.classList.remove("exibindo-cortejo");
            // Recua um pouco quando a fêmea ergue as pernas em aviso e depois segue caminho
            flags.andando = td > 0.7;
            if (td < 0.7) {
              flags.cortejoCongelar = true;
              st.anguloAlvo = angParaOutra;
            } else {
              const alvoX = rit.machoSaltoOrigX + cosE * 46;
              const alvoY = rit.machoSaltoOrigY + sinE * 46;
              st.x = lerp(st.x, alvoX, Math.min(1, dt * 3.5));
              st.y = lerp(st.y, alvoY, Math.min(1, dt * 3.5));
              st.anguloAlvo = (Math.atan2(alvoY - st.y, alvoX - st.x) * 180) / Math.PI + 90;
            }
          } else {
            // ATAQUE: Fêmea avança -> Macho dá salto explosivo PARA TRÁS com fio de segurança!
            inst.wrap.classList.remove("exibindo-cortejo");
            if (td < 0.42) {
              flags.andando = false;
              flags.emDefesa = true;
              st.anguloAlvo = angParaOutra;
            } else if (td < 0.95) {
              if (!rit.ancoraFugaCriada) {
                rit.ancoraFugaCriada = true;
                criarRastroPonto(st.x, st.y, true);
                criarOndaVibracao(st.x, st.y, "impacto");
              }
              const sT = Math.min(1, (td - 0.42) / 0.53);
              const arco = Math.sin(sT * Math.PI);
              flags.noAr = true;
              flags.andando = false;
              flags.escalaX = 1 + arco * 0.2;
              flags.escalaY = 1 + arco * 0.24;
              flags.sombraExtra = 10 * arco;
              // Salto para trás mantendo frente voltada à fêmea!
              st.x = rit.machoSaltoOrigX + cosE * (145 * sT);
              st.y = rit.machoSaltoOrigY + sinE * (145 * sT);
              st.anguloAlvo = angParaOutra;
            } else {
              inst.acaoEspecial = null;
              acionarFuga(inst);
              return false;
            }
          }
        }
      } else {
        // PAPEL: FÊMEA — permanece quase imóvel durante o cortejo, girando apenas o corpo para acompanhar o macho!
        if (t < 7.65) {
          flags.andando = false;
          flags.paralaxe = t >= 1.05;
          st.x = lerp(st.x, rit.femeaX, Math.min(1, dt * 5));
          st.y = lerp(st.y, rit.femeaY, Math.min(1, dt * 5));
          st.anguloAlvo = angParaOutra;
        } else {
          const td = t - 7.65;
          if (rit.desfecho === "aceitacao") {
            // Abaixa ligeiramente o corpo e recolhe as pernas em postura passiva
            flags.andando = false;
            flags.femeaAceitando = true;
            flags.escalaX = 0.94;
            flags.escalaY = 0.94;
            if (td < 0.7) st.anguloAlvo = angParaOutra;
          } else if (rit.desfecho === "rejeicao_pacifica") {
            if (td < 0.85) {
              // Levanta as próprias pernas dianteiras em sinal de advertência!
              flags.andando = false;
              flags.emDefesa = true;
              st.anguloAlvo = angParaOutra;
            } else if (td < 1.5) {
              // Vira as costas e salta para longe!
              const sT = Math.min(1, (td - 0.85) / 0.65);
              const arco = Math.sin(sT * Math.PI);
              flags.noAr = true;
              flags.andando = false;
              flags.escalaX = 1 + arco * 0.18;
              flags.escalaY = 1 + arco * 0.22;
              flags.sombraExtra = 9 * arco;
              const destX = rit.femeaX - cosE * 115;
              const destY = rit.femeaY - sinE * 115;
              st.x = lerp(rit.femeaX, destX, sT);
              st.y = lerp(rit.femeaY, destY, sT);
              st.anguloAlvo = (Math.atan2(-sinE, -cosE) * 180) / Math.PI + 90;
            } else {
              flags.andando = true;
              st.x -= cosE * inst.especie.velocidadeBase * 1.15 * dt;
              st.y -= sinE * inst.especie.velocidadeBase * 1.15 * dt;
            }
          } else {
            // ATAQUE: Fêmea acumula tensão e avança rapidamente tentando predar o macho!
            if (td < 0.35) {
              flags.andando = false;
              flags.acumulandoPressao = true;
              st.anguloAlvo = angParaOutra;
            } else if (td < 0.72) {
              const sT = Math.min(1, (td - 0.35) / 0.37);
              const arco = Math.sin(sT * Math.PI);
              flags.noAr = true;
              flags.andando = false;
              flags.boteHidraulico = true;
              flags.escalaX = 1 + arco * 0.14;
              flags.escalaY = 1 + arco * 0.18;
              flags.sombraExtra = 7 * arco;
              st.x = rit.femeaX + cosE * (58 * sT);
              st.y = rit.femeaY + sinE * (58 * sT);
              st.anguloAlvo = angParaOutra;
            } else {
              flags.andando = false;
              flags.paralaxe = true;
            }
          }
        }
      }
      return true;
    }

    // 11. TROCA DE EXOESQUELETO / ECDISE (Lendário!)
    if (ac.tipo === "ecdise_muda") {
      if (ac.fase === "indo") {
        const dx = ac.alvoX - st.x;
        const dy = ac.alvoY - st.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 10) {
          ac.fase = "contraindo";
          ac.tempo = 0;
        } else {
          const vel = Math.max(54, inst.especie.velocidadeBase * 1.25);
          st.x += (dx / dist) * vel * dt;
          st.y += (dy / dist) * vel * dt;
          st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
        }
      } else if (ac.fase === "contraindo") {
        flags.andando = false;
        flags.ecdiseContraindo = true;
        const pulso = Math.sin(ac.tempo * 4.2);
        flags.escalaX = 1 + pulso * 0.05;
        flags.escalaY = 1 - pulso * 0.04;
        if (ac.tempo >= 2.1) {
          criarExuviaAranha(inst);
          inst.wrap.classList.add("recem-mudada");
          ac.fase = "saindo_casca";
          ac.tempo = 0;
          ac.origX = st.x;
          ac.origY = st.y;
        }
      } else if (ac.fase === "saindo_casca") {
        // Desliza lentamente para frente saindo de dentro da exúvia vazia!
        const rad = ((st.angulo - 90) * Math.PI) / 180;
        const frac = Math.min(1, ac.tempo / 1.3);
        const ease = 1 - Math.pow(1 - frac, 2);
        const avanco = inst.tamPx * 0.78;
        st.x = ac.origX + Math.cos(rad) * avanco * ease;
        st.y = ac.origY + Math.sin(rad) * avanco * ease;
        if (frac >= 1) {
          ac.fase = "espreguicando";
          ac.tempo = 0;
        }
      } else {
        flags.andando = false;
        flags.espreguicando = true;
        flags.escalaY = 1 + Math.sin(Math.min(1, ac.tempo / 1.1) * Math.PI) * 0.07;
        if (ac.tempo >= 1.15) {
          inst.acaoEspecial = null;
          encaminharParaSaidaBorda(inst, 1.0);
          return false;
        }
      }
      return true;
    }

    // 12. ÑANDUOBYETÉ MÃE COM OOTECA & FILHOTINHOS EM BALLOONING (Lendário!)
    if (ac.tipo === "mae_ooteca") {
      // Atualiza posição da ooteca esférica colada às fiandeiras (atrás do abdômen!)
      const atualizarOoteca = (escala = 1) => {
        if (!ac.ootecaEl) return;
        const radTras = ((st.angulo + 90) * Math.PI) / 180;
        const ox = st.x + Math.cos(radTras) * (inst.tamPx * 0.36);
        const oy = st.y + Math.sin(radTras) * (inst.tamPx * 0.36);
        ac.ootecaEl.style.transform = `translate3d(${(ox - 12).toFixed(1)}px, ${(oy - 12).toFixed(1)}px, 0) scale(${escala.toFixed(3)})`;
      };

      if (ac.fase === "caminhando") {
        atualizarOoteca(1);
        if (Math.abs(st.x - ac.pontoEclosaoX) < 28) {
          ac.fase = "eclodindo";
          ac.tempoEclosao = 0;
        }
        return false; // Continua a caminhada normal da curva Bézier
      } else if (ac.fase === "eclodindo") {
        flags.andando = false;
        ac.tempoEclosao += dt;
        const pulso = 1 + Math.sin(ac.tempoEclosao * 10) * 0.09;
        atualizarOoteca(pulso * (1 - ac.filhotesSoltos * 0.14));

        const desejados = Math.min(3, Math.floor(ac.tempoEclosao / 0.55) + 1);
        if (desejados > ac.filhotesSoltos) {
          ac.filhotesSoltos = desejados;
          const W = window.innerWidth || 1200;
          const filh = gerarAranha("filhote", "ballooning", true, { permitirOrigemInterna: true });
          if (filh) {
            filh.estado.x0 = st.x + rand(-10, 10);
            filh.estado.y0 = st.y + rand(-6, 6);
            filh.estado.x1 = st.x + (Math.random() < 0.5 ? -1 : 1) * rand(220, Math.max(320, W * 0.45));
            filh.estado.y1 = -60;
            filh.estado.x = filh.estado.x0;
            filh.estado.y = filh.estado.y0;
            filh.estado.duracao = rand(7.5, 11);
          }
          criarRastroPonto(st.x, st.y, true);
        }

        if (ac.tempoEclosao >= 2.2) {
          if (ac.ootecaEl && ac.ootecaEl.parentNode) ac.ootecaEl.parentNode.removeChild(ac.ootecaEl);
          ac.ootecaEl = null;
          ac.fase = "seguindo";
          inst.acaoEspecial = null;
          return false;
        }
        return true;
      }
      return false;
    }

    return false;
  }

  function atualizarInstancia(inst, dt) {
    const st = inst.estado;
    inst.tempoVida += dt;
    if (inst.cooldownInteracao > 0) inst.cooldownInteracao -= dt;
    if (inst.scrollAgachada > 0) inst.scrollAgachada = Math.max(0, inst.scrollAgachada - dt);
    if (Math.abs(inst.balancoScroll) > 0.05) inst.balancoScroll = lerp(inst.balancoScroll, 0, Math.min(1, dt * 4.5));

    const prevX = st.x;
    const prevY = st.y;
    const flags = {
      escalaX: 1,
      escalaY: 1,
      sombraExtra: 0,
      andando: true,
      noAr: false,
      segurada: false,
      agachando: false,
      emDefesa: false,
      emPosturaX: false,
      beliscando: false,
      vibrandoTeia: false,
      presasAbertas: false,
      armandoBoteGolias: false,
      contendoPresa: false,
      emboscadaBracos: false,
      arremessandoSeda: false,
      cumprimentando: false,
      camuflagemGalhinho: false,
      chuteUrticante: false,
      bebendoAgua: false,
      dancaCortejo: false,
      dancaPavao: false,
      cortejoExibicao: false,
      ecdiseContraindo: false,
      tateandoCursor: false,
      espreguicando: false,
      encolhida: false,
      terminado: false
    };

    // 0. Modo Aranha Pegada/Segurada pelo Usuário (tirada do chão, se debatendo no ar)
    if (inst._segurada && aranhaSegurada && aranhaSegurada.inst === inst) {
      const alvoX = aranhaSegurada.alvoX;
      const alvoY = aranhaSegurada.alvoY;
      const dxDrag = alvoX - st.x;
      const dyDrag = alvoY - st.y;
      const interp = Math.min(1, dt * 24);
      st.x = lerp(st.x, alvoX, interp);
      st.y = lerp(st.y, alvoY, interp);

      const velDrag = Math.hypot(dxDrag, dyDrag);
      if (velDrag > 2) {
        const angMov = (Math.atan2(dyDrag, dxDrag) * 180) / Math.PI + 90;
        const diffA = ((angMov - st.angulo + 540) % 360) - 180;
        st.angulo = (st.angulo + diffA * Math.min(1, dt * 8) + 360) % 360;
      } else {
        st.angulo = (st.angulo + Math.sin(inst.tempoVida * 14) * 45 * dt + 360) % 360;
      }

      inst._currentElevation = lerp(inst._currentElevation || 0, 3.2, Math.min(1, dt * 14));
      flags.segurada = true;
      flags.noAr = true;
      flags.andando = false;
      flags.sombraExtra = 20;
      inst._alturaZ = 20;

      const deslocDrag = Math.hypot(st.x - prevX, st.y - prevY);
      animarPatasEComportamentos(inst, dt, false, deslocDrag, true, false, flags);

      const bobAr = Number.isFinite(inst._bodyBobY) ? inst._bodyBobY : Math.cos(inst.tempoVida * 18) * 2.0;
      const swayAr = Number.isFinite(inst._bodySwayX) ? inst._bodySwayX : 0;
      const rollAr = Number.isFinite(inst._bodyRollDeg) ? inst._bodyRollDeg : 0;
      const elevScaleAr = 1 + (inst._currentElevation || 0) * 0.038;
      const meiaAr = inst.tamPx / 2;
      const txWrapAr = `translate3d(${(st.x - meiaAr + swayAr).toFixed(1)}px, ${(st.y - meiaAr + bobAr).toFixed(1)}px, 0) rotate(${(st.angulo + rollAr).toFixed(1)}deg) scale(${elevScaleAr.toFixed(3)}, ${elevScaleAr.toFixed(3)})`;
      if (txWrapAr !== inst._lastWrapTx) {
        inst._lastWrapTx = txWrapAr;
        inst.wrap.style.transform = txWrapAr;
      }
      if (!inst._elevadaAtiva) {
        inst._elevadaAtiva = true;
        inst.wrap.classList.add("aranha-elevada");
      }
      return;
    }

    if (inst._soltaNoChao > 0) {
      inst._soltaNoChao = Math.max(0, inst._soltaNoChao - dt);
      flags.sombraExtra = Math.max(flags.sombraExtra, (inst._soltaNoChao / 0.35) * 14);
    }

    // 0. Consciência e Memória Curta (curiosity / caution / energy) + Relevo Físico da UI + HotZone Dwell Limit
    if (inst._startleCooldown > 0) inst._startleCooldown = Math.max(0, inst._startleCooldown - dt);
    if (inst._stepClimbTimer > 0) inst._stepClimbTimer = Math.max(0, inst._stepClimbTimer - dt);
    if (inst._wallSlideTimer > 0) inst._wallSlideTimer = Math.max(0, inst._wallSlideTimer - dt);

    // Gatilho diferido de camuflagem para cenas que entram pelas bordas e só congelam dentro da tela!
    if (inst._gatilhoCamuflagem && !inst.camuflagemFeita) {
      const gc = inst._gatilhoCamuflagem;
      const dentroVisivel = st.x >= 90 && st.x <= vpW - 90 && st.y >= 90 && st.y <= vpH - 90;
      if (dentroVisivel && ((gc.daEsq && st.x >= gc.xAlvo) || (!gc.daEsq && st.x <= gc.xAlvo))) {
        inst.camuflagemRestante = gc.duracao || 3.4;
        inst.camuflagemFeita = true;
        inst._gatilhoCamuflagem = null;
      }
    }

    const temUIScanner = Boolean(habitatScanner) || (typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.getElevationAt === "function");
    const emHotZone = habitatScanner
      ? habitatScanner.isInsideHotZone(st.x, st.y)
      : temUIScanner
        ? AranhasCinematicaIK.isInsideHotZone(st.x, st.y)
        : false;
    if (temUIScanner) {
      const targetElev = habitatScanner ? habitatScanner.getElevationAt(st.x, st.y) : AranhasCinematicaIK.getElevationAt(st.x, st.y);
      if (targetElev !== inst._lastTargetElev) {
        inst._lastTargetElev = targetElev;
        // Breve desaceleração de 0.15s–0.25s simulando subir/descer o degrau físico do card ou botão!
        inst._stepClimbTimer = rand(0.15, 0.25);
      }
      inst._currentElevation = lerp(inst._currentElevation || 0, targetElev, Math.min(1, dt * 10));
    }

    if (habitatScanner && inst.microCtrl) {
      inst.microCtrl.updateSpatialMemory(dt, habitatScanner.getZoneIdAt(st.x, st.y));
    }

    // Regra "Passagem Livre, Sem Acampar" (HotZone Dwell Limit: 2.2s normal / 3.0s Golias -> LEAVE_HOTZONE)
    const limiteHotZone = inst.especie.id === "tarantula_golias" ? 3.0 : 2.2;
    if (emHotZone && !inst.caca && !inst.acaoEspecial && !inst.fugindo && st.tipo !== "repouso_teia_canto") {
      inst._hotZoneDwellTime = (inst._hotZoneDwellTime || 0) + dt;
      if (inst._hotZoneDwellTime >= limiteHotZone && !inst._exitingHotZone) {
        inst._exitingHotZone = habitatScanner
          ? habitatScanner.getEscapePointFromHotZone(st.x, st.y)
          : AranhasCinematicaIK.getNearestPerchPoint(st.x, st.y);
        st.pausaRestante = 0;
        if (inst._burst) inst._burst.fase = "andando";
      }
    } else if (!emHotZone) {
      inst._hotZoneDwellTime = Math.max(0, (inst._hotZoneDwellTime || 0) - dt * 2.5);
      if (inst._exitingHotZone) inst._exitingHotZone = null;
    }

    // Cérebro Biológico Utility AI (SpiderBrain: 6 drives + 5 status fisiológicos + Histerese + Softmax Top-K + DECIDE_PAUSE)
    let brainOut = null;
    if (inst.brain) {
      let menorPresaD = Infinity;
      for (let kp = 0; kp < presasAtivas.length; kp++) {
        const pr = presasAtivas[kp];
        const dp = Math.hypot(pr.x - st.x, pr.y - st.y);
        if (dp < menorPresaD) menorPresaD = dp;
      }
      let menorAranhaD = Infinity;
      let predadorD = Infinity;
      for (let ka = 0; ka < ativas.length; ka++) {
        const oa = ativas[ka];
        if (!oa || oa === inst) continue;
        const da = Math.hypot(oa.estado.x - st.x, oa.estado.y - st.y);
        if (da < menorAranhaD) menorAranhaD = da;
        if (oa.especie.id === "tarantula_golias" && da < predadorD) predadorD = da;
      }
      const agoraMs = typeof performance !== "undefined" ? performance.now() : Date.now();
      const clickRecente = agoraMs - ultimoCliqueBancada.ts < 1200;
      const distCliqueRec = clickRecente ? Math.hypot(ultimoCliqueBancada.x - st.x, ultimoCliqueBancada.y - st.y) : Infinity;
      const dCur = cursorAtual.ativo ? Math.hypot(cursorAtual.x - st.x, cursorAtual.y - st.y) : Infinity;
      const pertoParede = habitatScanner ? Boolean(habitatScanner.getNearestSolidWall(st.x, st.y, 40)) : false;
      const lumLocal = habitatScanner ? habitatScanner.getLuminanceAt(st.x, st.y) : 0.2;
      const gapDisp = habitatScanner ? Boolean(habitatScanner.findBestWebGapNear(st.x, st.y, 280)) : false;

      const prevAction = inst.brain.currentAction;
      brainOut = inst.brain.update(dt, {
        isMoving: (st.velEscalar || 0) > 0.12 && st.pausaRestante <= 0,
        isSprinting: Boolean(inst.fugindo || (st.velEscalar || 0) > 1.45),
        isClimbing: inst._stepClimbTimer > 0,
        isWeaving: st.tipo === "repouso_teia_canto" && st.fase === "reparando_teia",
        inHotZone: emHotZone,
        hotZoneDwellTime: inst._hotZoneDwellTime || 0,
        inWeb: st.tipo === "repouso_teia_canto" && st.fase === "aguardando_em_x",
        nearWallOrCorner: pertoParede,
        localLuminance: lumLocal,
        hasAvailableWebGap: gapDisp,
        cursorActive: cursorAtual.ativo,
        cursorSpeed: cursorAtual.speed || 0,
        cursorDist: dCur,
        recentClickDist: distCliqueRec,
        nearestPreyDist: menorPresaD,
        nearbySpider: menorAranhaD < 320,
        predatorDist: predadorD,
        suggestedHeadingDeg: st.anguloAlvo
      });

      // Sincroniza inst.mente para telemetria em tempo real no HUD de Debug
      if (inst.mente) {
        inst.mente.curiosity = inst.brain.drives.curiosity;
        inst.mente.caution = 100 - inst.brain.drives.safety;
        inst.mente.energy = inst.brain.drives.stamina;
      }

      // Dispara transições biológicas autônomas e Física de DOM quando livre em ambiente visível
      const livreAutonoma =
        !inst.caca &&
        !inst.acaoEspecial &&
        !inst.interacao &&
        !inst.fugindo &&
        !emHotZone &&
        Boolean(st.jaEntrouNaTela) &&
        !st.saindoParaBorda &&
        st.tipo !== "repouso_teia_canto" &&
        st.tipo !== "ballooning";

      if (livreAutonoma && brainOut.action !== prevAction) {
        const act = brainOut.action;
        if (act === "GROOM_SENSOR") {
          const gestoGroom = inst.microCtrl ? inst.microCtrl.nextParametricGesture("groom") : null;
          inst.comportamentoAtual = gestoGroom ? gestoGroom.ikKey : "grooming";
          st.pausaRestante = gestoGroom ? gestoGroom.duration : rand(1.1, 1.8);
          inst._pendingGroomFinish = true;
        } else if (act === "REST_NAP" && inst.brain.physiology.adrenaline <= 25) {
          inst.comportamentoAtual = "soneca_espreguica";
          st.pausaRestante = rand(1.9, 2.75);
        } else if (act === "PEACOCK_DANCE" && inst.especie.id === "aranha_pavao") {
          inst.comportamentoAtual = "danca_pavao";
          st.pausaRestante = rand(2.9, 4.1);
        } else if (act === "TENSION_BRIDGE" && domPhysics && habitatScanner) {
          const gap = habitatScanner.findBestWebGapNear(st.x, st.y, 280);
          if (gap) {
            domPhysics.startTensionBridge(inst.uid, inst.especie.id, gap);
            inst._uiTarget = { x: gap.center.x, y: gap.center.y, edge: null, kind: "web_gap" };
          }
        } else if (act === "SILK_VEIL_DRAPE" && domPhysics && habitatScanner) {
          const blk = habitatScanner.getBlockAt(st.x, st.y) || (habitatScanner.getNearestSolidWall(st.x, st.y, 72)?.wall?.block);
          if (blk) {
            domPhysics.startSilkVeilDrape(inst.uid, inst.especie.id, blk, () => {
              if (inst.brain) inst.brain.onWebBroken();
            });
          }
        } else if (act === "SEEK_DEW" && inst.brain.physiology.hydration < 35) {
          const gx = Math.max(54, Math.min(vpW - 54, st.x + rand(-95, 95)));
          const gy = Math.max(64, Math.min(vpH - 54, st.y + rand(-65, 65)));
          const gotaEl = criarGotaOrvalho(gx, Math.max(12, gy - 44));
          inst.acaoEspecial = {
            tipo: "beber_orvalho",
            fase: "indo",
            gotaEl,
            gx,
            gy,
            gotaYAtual: Math.max(12, gy - 44),
            tempo: 0,
            continuarExplorando: true
          };
        } else if (act === "MOLT_EVENT" && !inst._jaMudouExoesqueleto) {
          inst._jaMudouExoesqueleto = true;
          inst.acaoEspecial = {
            tipo: "ecdise_muda",
            fase: "indo",
            alvoX: Math.max(85, Math.min(vpW - 85, st.x)),
            alvoY: Math.max(85, Math.min(vpH - 85, st.y)),
            tempo: 0,
            exuviaCriada: false
          };
        }
      }
    } else if (inst.mente) {
      const m = inst.mente;
      if (m.memoriaMedo > 0) {
        m.memoriaMedo = Math.max(0, m.memoriaMedo - dt);
        m.caution = Math.max(25, m.caution - dt * 0.22);
      } else {
        const calmaMult = cursorAtual.paradoTempo >= 20 ? 2.4 : 1.0;
        m.caution = Math.max(12, m.caution - dt * 1.4 * calmaMult);
        m.curiosity = Math.min(95, m.curiosity + dt * (cursorAtual.paradoTempo >= 20 ? 1.8 : 0.45));
      }
      m.energy = Math.max(10, Math.min(100, m.energy + (flags.andando ? -dt * 1.1 : dt * 2.2)));
    }

    // Aranhas nunca entram por baixo de cards/contêineres (sempre caminham por cima)
    if (inst._exitingHotZone) {
      // Prioridade máxima de saída da HotZone: caminha com determinação (+30%) até o poleiro mais próximo!
      const pt = inst._exitingHotZone;
      const dx = pt.x - st.x;
      const dy = pt.y - st.y;
      const d = Math.hypot(dx, dy);
      st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      const angDiffHz = Math.abs(((st.anguloAlvo - st.angulo + 540) % 360) - 180);
      if (d <= 14) {
        inst._exitingHotZone = null;
        inst._hotZoneDwellTime = 0;
        if (pt.angleDeg != null) st.anguloAlvo = pt.angleDeg;
      } else if (angDiffHz <= 28) {
        const velExit = inst.especie.velocidadeBase * 1.32;
        st.x += (dx / d) * velExit * dt;
        st.y += (dy / d) * velExit * dt;
        flags.andando = true;
      } else {
        flags.andando = false;
      }
    } else if (inst._evadirFoco && inst._evadirFoco.tempo > 0) {
      inst._evadirFoco.tempo -= dt;
      flags.andando = true;
      st.anguloAlvo = inst._evadirFoco.angAlvo;
      const radEv = (((st.angulo || 0) - 90) * Math.PI) / 180;
      const velEv = Math.max(95, inst.especie.velocidadeBase * 1.55);
      st.x += Math.cos(radEv) * velEv * dt;
      st.y += Math.sin(radEv) * velEv * dt;
      if (inst._evadirFoco.tempo <= 0) inst._evadirFoco = null;
    } else if (inst._startle && inst._startle.tempo > 0) {
      inst._startle.tempo -= dt;
      if (inst._startle.tipo === "freeze") {
        flags.andando = false;
        st.velEscalar = lerp(st.velEscalar || 0, 0, Math.min(1, dt * 18));
      } else if (inst._startle.tipo === "recoil") {
        flags.andando = true;
        const radBack = (((st.angulo || 0) + 90) * Math.PI) / 180;
        const recuoVel = Math.max(48, inst.especie.velocidadeBase * 0.95);
        st.x += Math.cos(radBack) * recuoVel * dt;
        st.y += Math.sin(radBack) * recuoVel * dt;
        st.velEscalar = 0.6;
      } else if (inst._startle.tipo === "veer") {
        flags.andando = true;
        st.anguloAlvo = inst._startle.angAlvo;
        const angDiffS = Math.abs(((st.anguloAlvo - st.angulo + 540) % 360) - 180);
        if (angDiffS <= 28) {
          const radGo = (((st.angulo || 0) - 90) * Math.PI) / 180;
          const vVeer = inst.especie.velocidadeBase * 1.45;
          st.x += Math.cos(radGo) * vVeer * dt;
          st.y += Math.sin(radGo) * vVeer * dt;
        }
      }
      if (inst._startle.tempo <= 0) inst._startle = null;
    } else if (inst.camuflagemRestante > 0) {
      inst.camuflagemRestante -= dt;
      flags.andando = false;
      flags.camuflagemGalhinho = true;
      flags.escalaX = inst.especie.timidaCongela ? 0.93 : 0.88;
      flags.escalaY = inst.especie.timidaCongela ? 1.04 : 1.07;
      if (inst.especie.timidaCongela && cursorAtual.ativo && Math.hypot(cursorAtual.x - st.x, cursorAtual.y - st.y) < 95) {
        inst.camuflagemRestante = 0;
        acionarFuga(inst);
      }
    } else if (inst.defesaRestante > 0) {
      inst.defesaRestante -= dt;
      flags.andando = false;
      flags.emDefesa = true;
      const pulsoDef = Math.sin(Math.min(1, (1.35 - Math.max(0, inst.defesaRestante)) * 2.2) * Math.PI * 0.5);
      flags.escalaX = 1 + pulsoDef * 0.05;
      flags.escalaY = 1 + pulsoDef * 0.08;
      flags.sombraExtra = 6 * pulsoDef;
      if (inst.defesaRestante <= 0) {
        inst.defesaRestante = 0;
        acionarFuga(inst);
      }
    } else if (inst.atencaoClique && inst.atencaoClique.tempo > 0) {
      // 8. Reação à vibração de cliques na bancada!
      inst.atencaoClique.tempo -= dt;
      flags.andando = false;
      flags.paralaxe = true;
      st.anguloAlvo = (Math.atan2(inst.atencaoClique.y - st.y, inst.atencaoClique.x - st.x) * 180) / Math.PI + 90;
      if (inst.atencaoClique.tempo <= 0) inst.atencaoClique = null;
    } else if (inst.acaoEspecial && atualizarAcaoEspecial(inst, dt, flags)) {
      // Ação especial (orvalho, urticante, tatear cursor, cortejo, ecdise, mãe com ooteca) assumiu este frame
    } else if (inst.interacao) {
      // 0.5 Interações Etológicas Reais Aranha ↔ Aranha (por espécie & porte)
      const inter = inst.interacao;
      inter.tempo += dt;
      const outro = inter.outro && ativas.includes(inter.outro) ? inter.outro : null;
      const angParaOutro = outro
        ? (Math.atan2(outro.estado.y - st.y, outro.estado.x - st.x) * 180) / Math.PI + 90
        : st.anguloAlvo;
      const dxAfasta = outro ? st.x - outro.estado.x : Math.cos(((st.angulo - 90) * Math.PI) / 180);
      const dyAfasta = outro ? st.y - outro.estado.y : Math.sin(((st.angulo - 90) * Math.PI) / 180);
      const dAfasta = Math.max(1, Math.hypot(dxAfasta, dyAfasta));
      const ux = dxAfasta / dAfasta;
      const uy = dyAfasta / dAfasta;

      if (inter.tipo === "presenca_golias") {
        // Golias apenas vira pesadamente o cefalotórax com presença imponente
        flags.andando = false;
        flags.acumulandoPressao = true;
        st.anguloAlvo = angParaOutro;
      } else if (inter.tipo === "fuga_visual_salto") {
        // Papa-Moscas: preparação agachada carregando mola (0.28s) + salto balístico longo (215 px) e ultra-rápido (0.22s)!
        st.anguloAlvo = angParaOutro;
        if (inter.tempo < 0.28) {
          flags.andando = false;
          flags.agachando = true;
          flags.preparandoSalto = true;
          const pPrep = inter.tempo / 0.28;
          flags.escalaX = 1 + pPrep * 0.16;
          flags.escalaY = 1 - pPrep * 0.21;
          st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * 18));
        } else {
          if (!inter.saltoIniciado) {
            inter.saltoIniciado = true;
            inter.origX = st.x;
            inter.origY = st.y;
            criarRastroPonto(st.x, st.y, true);
            criarOndaVibracao(st.x, st.y, "solo");
          }
          const sT = Math.min(1, (inter.tempo - 0.28) / 0.22);
          const arco = Math.sin(sT * Math.PI);
          flags.andando = false;
          flags.noAr = true;
          flags.escalaX = 1 + arco * 0.14;
          flags.escalaY = 1 + arco * 0.34;
          flags.sombraExtra = 16 * arco;
          st.x = inter.origX + ux * (215 * sT);
          st.y = inter.origY + uy * (215 * sT) - arco * 16;
        }
      } else if (inter.tipo === "fuga_ballooning_panico") {
        // Filhote: leve sobressalto antes de decolar pelo vento em ballooning!
        flags.andando = false;
        flags.agachando = true;
        st.anguloAlvo = angParaOutro;
      } else if (inter.tipo === "camuflagem_depois_caranguejo") {
        // Aranha-Pavão: congela achatada (0.55s), depois corre de lado mantendo garras voltadas à gigante!
        st.anguloAlvo = angParaOutro;
        if (inter.tempo < 0.55) {
          flags.andando = false;
          flags.encolhida = true;
          flags.escalaX = 1.04;
          flags.escalaY = 0.88;
        } else {
          flags.andando = true;
          flags.emboscadaBracos = true;
          const perpX = -uy * (inter.ladoLateral || 1);
          const perpY = ux * (inter.ladoLateral || 1);
          const velLat = inst.especie.velocidadeBase * 1.95;
          st.x += (perpX * 0.78 + ux * 0.62) * velLat * dt;
          st.y += (perpY * 0.78 + uy * 0.62) * velLat * dt;
        }
      } else if (inter.tipo === "galhinho_depois_fuga") {
        // Aranha-Joro (FREEZE_SHY): imóvel na posição atual até a Golias passar
        flags.andando = false;
      } else if (inter.tipo === "danca_pavao_exibicao") {
        // Aranha-Pavão: PEACOCK_DANCE voltada para a outra aranha
        aplicarDancaPavao(inst, st, flags, dt, outro ? outro.estado : null, inter.duracao - inter.tempo);
      } else if (inter.tipo === "balanco_fuga_tecela") {
        // Aranha Tecelã: balanço defensivo rápido (web-bouncing) antes de fugir
        flags.andando = false;
        flags.vibrandoTeia = true;
        st.anguloAlvo = angParaOutro;
        const vib = Math.sin(inter.tempo * 38) * 3.5;
        st.x += -uy * vib * dt * 10;
        st.y += ux * vib * dt * 10;
      } else if (inter.tipo === "guarda_e_contorno_largo") {
        // Ñanduobyeté: recua de frente com patas dianteiras em guarda tátil!
        flags.andando = true;
        flags.disputaAmeaca = true;
        st.anguloAlvo = angParaOutro;
        st.x += ux * inst.especie.velocidadeBase * 0.95 * dt;
        st.y += uy * inst.especie.velocidadeBase * 0.95 * dt;
      } else if (inter.tipo === "intimidacao_porte") {
        // Aranha maior intimida a menor (predação intraguilda): foco + 1 passo tenso à frente!
        st.anguloAlvo = angParaOutro;
        if (inter.tempo < 0.42) {
          flags.andando = false;
          flags.acumulandoPressao = true;
        } else {
          flags.andando = true;
          flags.disputaAmeaca = true;
          st.x -= ux * inst.especie.velocidadeBase * 0.58 * dt;
          st.y -= uy * inst.especie.velocidadeBase * 0.58 * dt;
        }
      } else if (inter.tipo === "avaliacao_visual") {
        // Papa-Moscas avaliando outra espécie: paralaxe lateral + 2 passinhos cautelosos para trás
        st.anguloAlvo = angParaOutro;
        if (inter.tempo < 0.62) {
          flags.andando = false;
          flags.paralaxe = true;
        } else {
          flags.andando = true;
          flags.paralaxe = true;
          st.x += ux * inst.especie.velocidadeBase * 0.55 * dt;
          st.y += uy * inst.especie.velocidadeBase * 0.55 * dt;
        }
      } else if (inter.tipo === "guarda_cautela") {
        // Outra espécie fica imóvel em guarda com 1º par erguido enquanto a Papa-Moscas avalia e desvia
        flags.andando = false;
        flags.disputaAmeaca = true;
        st.anguloAlvo = angParaOutro;
      } else if (inter.tipo === "camuflagem_galhinho_passagem") {
        flags.andando = false;
      } else if (inter.tipo === "camuflagem_achatada_passagem") {
        flags.andando = false;
        flags.encolhida = true;
        flags.escalaX = 1.05;
        flags.escalaY = 0.88;
      } else if (inter.tipo === "inspecao_breve") {
        flags.andando = false;
        inst.comportamentoAtual = "probing";
        st.anguloAlvo = angParaOutro;
      } else if (inter.tipo === "advertencia_mutua") {
        // Encontro interespecífico de porte semelhante: advertência mútua + leve toque cauteloso + recuo
        st.anguloAlvo = angParaOutro;
        if (inter.tempo < 0.55) {
          flags.andando = false;
          flags.disputaAmeaca = true;
        } else if (inter.tempo < 0.82) {
          flags.andando = false;
          flags.cumprimentando = true;
        } else {
          flags.andando = true;
          flags.disputaAmeaca = true;
          st.x += ux * inst.especie.velocidadeBase * 0.7 * dt;
          st.y += uy * inst.especie.velocidadeBase * 0.7 * dt;
        }
      }

      if (inter.tempo >= inter.duracao) {
        const tipoFim = inter.tipo;
        const ladoFim = inter.ladoDesvio || inter.ladoContorno || inter.ladoLateral || (Math.random() < 0.5 ? 1 : -1);
        inst.interacao = null;

        if (tipoFim === "fuga_ballooning_panico") {
          acionarFugaBallooning(inst, outro);
        } else if (
          tipoFim === "fuga_visual_salto" ||
          tipoFim === "camuflagem_depois_caranguejo" ||
          tipoFim === "galhinho_depois_fuga" ||
          tipoFim === "balanco_fuga_tecela"
        ) {
          inst.fugindo = true;
          const fuga = bordaMaisProxima(st.x + ux * 200, st.y + uy * 200, Math.max(76, inst.tamPx * 1.45));
          inst.fugaAlvo = { x: fuga.x, y: fuga.y };
        } else if (
          tipoFim === "guarda_e_contorno_largo" ||
          tipoFim === "avaliacao_visual" ||
          tipoFim === "advertencia_mutua" ||
          tipoFim === "guarda_cautela" ||
          tipoFim === "danca_pavao_exibicao" ||
          tipoFim === "inspecao_breve"
        ) {
          desviarRotaAposEncontro(inst, outro, ladoFim, tipoFim === "guarda_e_contorno_largo" ? 1.55 : 1.05);
        }
      }
    } else if (inst.fugindo && inst.fugaAlvo) {
      const dx = inst.fugaAlvo.x - st.x;
      const dy = inst.fugaAlvo.y - st.y;
      const dist = Math.hypot(dx, dy);
      const multFuga = inst.especie.posturaDefensiva ? 1.85 : 2.75;
      st.velEscalar = lerp(st.velEscalar || 1, multFuga, dt * 8);
      const velFuga = inst.especie.velocidadeBase * st.velEscalar;
      if (estaForaDaTela(st.x, st.y, inst.tamPx)) {
        flags.terminado = true;
      } else if (dist <= velFuga * dt + 8) {
        // Evita travamento se a janela redimensionou: recalcula fuga bem para fora da borda
        const novaFuga = bordaMaisProxima(st.x, st.y, Math.max(96, inst.tamPx * 1.7));
        inst.fugaAlvo = { x: novaFuga.x, y: novaFuga.y };
      } else {
        st.x += (dx / dist) * velFuga * dt;
        st.y += (dy / dist) * velFuga * dt;
        st.anguloAlvo = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
      }
      if (st.faseSalto === "no_ar") {
        flags.noAr = true;
        flags.andando = false;
        st.saltoT += dt * 3.4;
        if (st.saltoT >= 1) {
          st.faseSalto = "andando";
        } else {
          const arco = Math.sin(st.saltoT * Math.PI);
          flags.escalaX = 1 + arco * 0.2;
          flags.escalaY = 1 + arco * 0.24;
          flags.sombraExtra = arco * 9;
        }
      }
    } else if (inst.caca && atualizarCaca(inst, dt, flags)) {
      // Caça ativa assumiu o controle deste frame
    } else if (st.tipo === "contorno_card") {
      // 9. Tigmotaxia: contorna as paredes sólidas de um card real com desvios orgânicos (limite reto 90–140 px)!
      if (st.pausaRestante > 0) {
        flags.andando = false;
        st.pausaRestante -= dt;
      } else {
        const alvo = st.rota[st.idxAtual];
        if (!alvo) {
          flags.terminado = true;
        } else {
          const dx = alvo.x - st.x;
          const dy = alvo.y - st.y;
          const dist = Math.hypot(dx, dy);
          const pertoQuina = dist < 42;
          const fatorQuina = pertoQuina ? Math.max(0.45, dist / 42) : 1.0;
          const velBase = inst.especie.velocidadeBase * ((inst.personalidade && inst.personalidade.agilidade) || 1.0);
          const vel = Math.max(24, velBase * 0.94 * fatorQuina);

          // Quebra qualquer aresta longa (> 90–140 px) com desvio orgânico (25°–55°) + tateio paramétrico!
          const emTrechoInterno = st.idxAtual >= 2 && st.idxAtual < st.rota.length - 1;
          if (emTrechoInterno && (inst._straightDist || 0) >= (inst._straightLimit || 115)) {
            inst._straightDist = 0;
            inst._straightLimit = rand(90, 140);
            const desvio = (Math.random() < 0.5 ? -1 : 1) * rand(26, 52);
            st._desvioContornoDeg = desvio;
            st._desvioContornoTimer = rand(0.45, 0.80);
            if (!emHotZone) {
              const gCont = inst.microCtrl ? inst.microCtrl.nextParametricGesture() : null;
              st.pausaRestante = gCont ? Math.min(0.85, gCont.duration * 0.65) : rand(0.32, 0.65);
              inst.comportamentoAtual = gCont ? gCont.ikKey : sortearComportamentoPausa(inst.especie, inst);
            }
          }

          if (st._desvioContornoTimer > 0) {
            st._desvioContornoTimer = Math.max(0, st._desvioContornoTimer - dt);
          } else {
            st._desvioContornoDeg = 0;
          }

          if (dist <= vel * dt + 6) {
            st.x = alvo.x;
            st.y = alvo.y;
            st.idxAtual += 1;
            if (!st.pausaFeita && st.idxAtual === 3 && !emHotZone) {
              st.pausaFeita = true;
              const gQuina = inst.microCtrl ? inst.microCtrl.nextParametricGesture() : null;
              st.pausaRestante = gQuina ? gQuina.duration : rand(1.1, 2.0);
              inst.comportamentoAtual = gQuina ? gQuina.ikKey : sortearComportamentoPausa(inst.especie, inst);
            } else if (st.idxAtual < st.rota.length && !emHotZone && Math.random() < 0.45) {
              const gProbe = inst.microCtrl ? inst.microCtrl.nextParametricGesture() : null;
              st.pausaRestante = rand(0.28, 0.60);
              inst.comportamentoAtual = gProbe ? gProbe.ikKey : "probing";
            }
            if (st.idxAtual >= st.rota.length) flags.terminado = true;
          } else {
            const wobble = inst.microCtrl ? inst.microCtrl.sampleWanderNoise(inst.tempoVida) * 14 : 0;
            const angBaseAresta = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
            st.anguloAlvo = angBaseAresta + (st._desvioContornoDeg || 0) + (emTrechoInterno ? wobble : 0);
            const angDiffCard = Math.abs(((st.anguloAlvo - st.angulo + 540) % 360) - 180);
            if (angDiffCard <= 25) {
              const radAvanco = (((st.angulo || 0) - 90) * Math.PI) / 180;
              st.x += Math.cos(radAvanco) * vel * dt;
              st.y += Math.sin(radAvanco) * vel * dt;
            } else {
              flags.andando = false;
            }
          }
        }
      }
    } else if (st.tipo === "repouso_teia_canto") {
      if (st.elAlvo) {
        // Revalida âncora DOM apenas a cada 0.38s (evita getBoundingClientRect + getComputedStyle a 60 FPS!)
        st.tempoRevalidaAncora = (st.tempoRevalidaAncora || 0) - dt;
        if (st.tempoRevalidaAncora <= 0) {
          st.tempoRevalidaAncora = 0.38;
          const viva = calcularAncoraElemento(st.elAlvo, st.canto, st.offsetX, st.offsetY);
          if (!viva) {
            if (st.fase !== "partindo") {
              st.fase = "partindo";
              st.t = 0;
              st.origemPartidaX = st.x;
              st.origemPartidaY = st.y;
            }
          } else {
            st.vx = viva.vx;
            st.vy = viva.vy;
            st.px = viva.px;
            st.py = viva.py;
          }
        }
      }

      if (st.cooldownVibracao > 0) st.cooldownVibracao -= dt;

      if (st.fase === "chegando") {
        st.t = Math.min(1, st.t + dt * 0.56);
        const ease = 1 - Math.pow(1 - st.t, 3);
        const xIniC = st.xEntradaCanto != null ? st.xEntradaCanto : st.vx;
        const yIniC = st.yEntradaCanto != null ? st.yEntradaCanto : st.vy;
        st.x = lerp(xIniC, st.px, ease);
        st.y = lerp(yIniC, st.py, ease);
        const dentroCanto = st.x >= 0 && st.x <= vpW && st.y >= 0 && st.y <= vpH;
        st.progressoSeda = dentroCanto ? Math.min(0.45, Math.max(0, (ease - 0.25) / 0.75) * 0.45) : 0;
        st.anguloAlvo = (Math.atan2(st.py - yIniC, st.px - xIniC) * 180) / Math.PI + 90;
        if (st.t >= 1) {
          st.fase = "reparando_teia";
          st.tempoFase = 0;
        }
      } else if (st.fase === "reparando_teia") {
        // Tecelagem viva em espiral no canto da tela (como se estivesse construindo sua casa no layout!)
        st.tempoFase += dt;
        const durTecer = Math.max(4.4, st.duracaoReparo * 1.7);
        const frac = Math.min(1, st.tempoFase / durTecer);
        const sgnX = st.canto === "top-right" || st.canto === "bottom-right" ? -1 : 1;
        const sgnY = st.canto === "bottom-left" || st.canto === "bottom-right" ? -1 : 1;
        const voltas = 3.0;
        // Vai e volta em arcos de 90° no canto expandindo do centro até a borda e voltando ao centro
        const faseArco = frac * voltas * Math.PI;
        const angCanto = 0.14 + Math.abs(Math.sin(faseArco)) * 1.28;
        const raioEsp = st.raioTeia * (0.24 + Math.sin(frac * Math.PI) * 0.64);
        const proxX = st.vx + sgnX * Math.cos(angCanto) * raioEsp;
        const proxY = st.vy + sgnY * Math.sin(angCanto) * raioEsp;
        st.anguloAlvo = (Math.atan2(proxY - st.y, proxX - st.x) * 180) / Math.PI + 90;
        st.x = lerp(st.x, proxX, Math.min(1, dt * 7.5));
        st.y = lerp(st.y, proxY, Math.min(1, dt * 7.5));
        st.progressoSeda = Math.min(1, 0.42 + frac * 0.58);
        if (Math.random() < dt * 1.8) {
          criarRastroPonto(st.x, st.y, true);
        }
        if (st.tempoFase >= durTecer) {
          st.fase = "aguardando_em_x";
          st.tempoFase = 0;
          st.progressoSeda = 1;
          // Registra a teia concluída como persistente para permanecer no canto mesmo quando a aranha sair!
          const webReg = registrarTeiaPersistente(inst, st);
          if (webReg) webReg.dona = inst;
        }
      } else if (st.fase === "aguardando_em_x") {
        flags.andando = false;
        flags.emPosturaX = true;
        st.tempoFase += dt;
        st.progressoSeda = 1;

        if (st.vibracaoRestante > 0) {
          st.vibracaoRestante -= dt;
          flags.vibrandoTeia = true;
          const osc = Math.sin(inst.tempoVida * 38) * 3.8;
          st.x = st.px + osc;
          st.y = st.py + osc * 0.65;
          flags.escalaX = 1 + Math.sin(inst.tempoVida * 38) * 0.04;
          flags.escalaY = 1 - Math.sin(inst.tempoVida * 38) * 0.04;
          st.anguloAlvo = st.anguloRepouso + Math.sin(inst.tempoVida * 30) * 6;
        } else {
          st.x = lerp(st.x, st.px, Math.min(1, dt * 8));
          st.y = lerp(st.y, st.py, Math.min(1, dt * 8));
          st.anguloAlvo = st.anguloRepouso + Math.sin(st.tempoFase * 0.9) * 3.2;

          st.proximoBelisco -= dt;
          if (st.proximoBelisco <= 0 && st.beliscoRestante <= 0) {
            st.beliscoRestante = 0.85;
            st.proximoBelisco = rand(2.6, 4.8);
          }
          if (st.beliscoRestante > 0) {
            st.beliscoRestante -= dt;
            flags.beliscando = true;
          }
        }

        if (st.tempoFase >= st.duracaoVigilia) {
          st.fase = "partindo";
          st.t = 0;
          st.origemPartidaX = st.x;
          st.origemPartidaY = st.y;
        }
      } else {
        const multPartida = inst.fugindo ? 2.1 : 0.85;
        st.t = Math.min(1, st.t + dt * multPartida);
        const ease = st.t * st.t;
        const ox = st.origemPartidaX != null ? st.origemPartidaX : st.px;
        const oy = st.origemPartidaY != null ? st.origemPartidaY : st.py;
        const ehDir = st.canto === "top-right" || st.canto === "bottom-right";
        const ehInf = st.canto === "bottom-left" || st.canto === "bottom-right";
        const destinoX = ehDir ? st.vx + inst.tamPx * 1.55 : st.vx - inst.tamPx * 1.55;
        const destinoY = ehInf ? st.vy + inst.tamPx * 1.55 : st.vy - inst.tamPx * 1.55;
        st.x = lerp(ox, destinoX, ease);
        st.y = lerp(oy, destinoY, ease);
        // Ao sair, a teia PERMANECE no canto esperando presas! (desvincula o SVG da instância)
        if (st._teiaPersistenteRef) {
          st._teiaPersistenteRef.dona = null;
          st.progressoSeda = 1;
          inst.fioSvg = null;
          inst.fioPath = null;
          inst.estabPath = null;
        } else {
          st.progressoSeda = Math.max(0, 1 - ease * 1.15);
        }
        st.anguloAlvo = (Math.atan2(destinoY - oy, destinoX - ox) * 180) / Math.PI + 90;
        if (st.t >= 1 || estaForaDaTela(st.x, st.y, inst.tamPx)) {
          if (estaForaDaTela(st.x, st.y, inst.tamPx)) {
            flags.terminado = true;
          } else {
            encaminharParaSaidaBorda(inst, inst.fugindo ? 1.55 : 1.05);
          }
        }
      }
    } else if (st.tipo === "rapel_fio") {
      st.balancoTempo += dt;
      const balanco = Math.sin(st.balancoTempo * 1.55) * (st.fase === "inspecionando" ? 11 : 4.5);
      // SILK_TUG_PENDULUM: inclina botão/tag de ancoragem em sincronia com o pêndulo de rapel (Ñanduobyeté e Filhote)
      if (
        domPhysics &&
        habitatScanner &&
        (inst.especie.id === "nandu" || inst.especie.id === "filhote") &&
        (!inst.brain || inst.brain.physiology.silkReserve > 25)
      ) {
        if (!inst._rappelAnchorEl) {
          const topHz = habitatScanner.getHotZoneAt(st.xBase, 34) || habitatScanner.getHotZoneAt(st.xBase, 72) || habitatScanner.getBlockAt(st.xBase, 42);
          if (topHz && topHz.el) inst._rappelAnchorEl = topHz.el;
        }
        if (inst._rappelAnchorEl) {
          domPhysics.updateSilkPendulum(inst.uid, inst._rappelAnchorEl, balanco, st.fase === "subindo");
        }
      }
      if (st.fase === "descendo") {
        const restante = Math.max(0, st.profundidade - st.y);
        const fatorFreio = Math.min(1, Math.max(0.18, restante / 75));
        st.velEscalar = lerp(st.velEscalar, 0.85 * fatorFreio, dt * 6);
        st.y += inst.especie.velocidadeBase * st.velEscalar * dt;
        st.x = st.xBase + balanco;
        st.anguloAlvo = 180 - balanco * 0.7;
        if (st.y >= st.profundidade - 1.5) {
          st.fase = "inspecionando";
          st.tempoFase = 0;
          inst.comportamentoAtual = sortearComportamentoPausa(inst.especie, inst);
        }
      } else if (st.fase === "inspecionando") {
        flags.andando = false;
        st.tempoFase += dt;
        st.x = st.xBase + balanco;
        st.anguloAlvo = 180 + Math.sin(st.tempoFase * 1.8) * 16;
        if (st.tempoFase >= st.duracaoInspecao) {
          st.fase = "subindo";
          st.velEscalar = 0.2;
        }
      } else {
        const alvoSubida = inst.fugindo ? 2.6 : 1.15;
        st.velEscalar = lerp(st.velEscalar, alvoSubida, dt * 5);
        st.y -= inst.especie.velocidadeBase * st.velEscalar * dt;
        st.x = st.xBase + balanco * 0.35;
        st.anguloAlvo = balanco * 0.5;
        if (st.y <= -inst.tamPx * 1.25) {
          if (domPhysics && inst._rappelAnchorEl) domPhysics.endSilkPendulum(inst.uid, false);
          flags.terminado = true;
        }
      }
    } else if (st.tipo === "espiadinha") {
      if (st.fase === "entrando") {
        st.t = Math.min(1, st.t + dt * 0.72);
        const ease = 1 - Math.pow(1 - st.t, 3);
        st.x = lerp(st.xFora, st.xEspia, ease);
        st.y = lerp(st.yFora, st.yEspia, ease);
        if (st.t >= 1) {
          st.fase = "espiando";
          st.tempoPausa = 0;
          inst.comportamentoAtual = inst.especie.curiosaCursor ? "curiosa" : "probing";
        }
      } else if (st.fase === "espiando") {
        flags.andando = false;
        st.tempoPausa += dt;
        st.anguloAlvo = st.anguloBase + Math.sin(st.tempoPausa * 2.1) * 10;
        if (st.tempoPausa >= st.duracaoPausa) {
          st.fase = "saindo";
          st.t = 0;
          st.origemSaidaX = st.x;
          st.origemSaidaY = st.y;
        }
      } else {
        const mult = inst.fugindo ? 2.5 : 0.95;
        st.t = Math.min(1, st.t + dt * mult);
        const ease = st.t * st.t;
        const oxS = st.origemSaidaX != null ? st.origemSaidaX : st.xEspia;
        const oyS = st.origemSaidaY != null ? st.origemSaidaY : st.yEspia;
        st.x = lerp(oxS, st.xFora, ease);
        st.y = lerp(oyS, st.yFora, ease);
        if (st.t >= 1 || estaForaDaTela(st.x, st.y, inst.tamPx)) {
          if (estaForaDaTela(st.x, st.y, inst.tamPx)) {
            flags.terminado = true;
          } else {
            encaminharParaSaidaBorda(inst, inst.fugindo ? 1.55 : 1.05);
          }
        }
      }
    } else if (st.tipo === "danca_pavao") {
      if (st.pausaRestante > 0) {
        flags.andando = false;
        st.velEscalar = lerp(st.velEscalar, 0, dt * 9);
        st.pausaRestante -= dt;
        if (inst.especie.dancaPavao && inst.comportamentoAtual === "danca_pavao" && !inst.fugindo) {
          const alvoC = cursorAtual.ativo && Math.hypot(cursorAtual.x - st.x, cursorAtual.y - st.y) <= 320 ? cursorAtual : null;
          aplicarDancaPavao(inst, st, flags, dt, alvoC, st.pausaRestante);
        }
      } else {
        st.tempoAtePausa -= dt;
        if (st.tempoAtePausa <= 0) {
          st.pausaRestante = inst.especie.dancaPavao ? rand(2.8, 4.2) : rand(1.1, 2.2);
          st.tempoAtePausa = rand(2.2, 4.0);
          inst.comportamentoAtual = sortearComportamentoPausa(inst.especie);
        } else {
          const pulso = 0.85 + Math.sin(inst.tempoVida * 3.1) * 0.18;
          st.velEscalar = lerp(st.velEscalar, pulso, dt * 5);
          st.anguloAlvo = st.dir > 0 ? 90 : -90;
          st.x += st.dir * inst.especie.velocidadeBase * st.velEscalar * dt;
          st.y = st.yBase + Math.sin(st.x * 0.035) * 3.5;
          if ((st.dir > 0 && st.x >= st.xFim) || (st.dir < 0 && st.x <= st.xFim)) {
            flags.terminado = true;
          }
        }
      }
    } else if (st.tipo === "ballooning") {
      flags.andando = false;
      st.t += dt / st.duracao;
      if (st.t >= 1) {
        flags.terminado = true;
      } else {
        st.x = lerp(st.x0, st.x1, st.t);
        st.y = lerp(st.y0, st.y1, st.t) + Math.sin(st.t * Math.PI * st.freqOnda) * st.ampOnda;
        st.anguloAlvo = Math.sin(st.t * Math.PI * st.freqOnda) * 16 + (st.x1 > st.x0 ? 22 : -22);
      }
    } else {
      if (st.pausaRestante > 0) {
        flags.andando = false;
        st.velEscalar = lerp(st.velEscalar, 0, dt * 10);
        st.pausaRestante -= dt;
        if (st.pausaRestante <= 0 && inst._pendingGroomFinish) {
          inst._pendingGroomFinish = false;
          if (inst.brain) inst.brain.onGroomCompleted();
        }

        if (inst.especie.curiosaCursor && cursorAtual.ativo) {
          const dCursor = Math.hypot(cursorAtual.x - st.x, cursorAtual.y - st.y);
          if (dCursor >= 100 && dCursor <= 310) {
            st.anguloAlvo = (Math.atan2(cursorAtual.y - st.y, cursorAtual.x - st.x) * 180) / Math.PI + 90;
          }
        }
        if (inst.especie.dancaPavao && inst.comportamentoAtual === "danca_pavao" && !inst.fugindo && st.pausaRestante > 0.6) {
          const alvoC = cursorAtual.ativo && Math.hypot(cursorAtual.x - st.x, cursorAtual.y - st.y) <= 320 ? cursorAtual : null;
          aplicarDancaPavao(inst, st, flags, dt, alvoC, st.pausaRestante);
        }
      } else if (brainOut && brainOut.inDecidePause && st.jaEntrouNaTela && !st.saindoParaBorda && !emHotZone) {
        // DECIDE_PAUSE (0.25s–0.65s): Pausa de Antecipação Cognitiva encarando o novo alvo com tateio prévio
        flags.andando = false;
        st.velEscalar = lerp(st.velEscalar, 0, dt * 14);
        if (inst._uiTarget) {
          st.anguloAlvo = (Math.atan2(inst._uiTarget.y - st.y, inst._uiTarget.x - st.x) * 180) / Math.PI + 90;
        }
        inst.comportamentoAtual = "probing";
      } else {
        // 1. Macro-Exploração com Saturação Espacial (visitedZones) + Wander Steering (90–140 px) + Turn-Before-Move
        const spCfg = typeof AranhasCinematicaIK !== "undefined" && AranhasCinematicaIK.SPECIES_CONFIG
          ? AranhasCinematicaIK.SPECIES_CONFIG[inst.especie.id]
          : null;
        const bCfg = (spCfg && spCfg.burstCfg) || { moveMin: 0.35, moveMax: 1.15, pauseMin: 0.45, pauseMax: 1.85, burstPower: 1.18, brakeSharpness: 11 };
        const ritmoP = (inst.personalidade && inst.personalidade.ritmo) || 1.0;
        const agilP = (inst.personalidade && inst.personalidade.agilidade) || 1.0;
        const ehSalticidae = inst.especie.id === "papa_moscas" || inst.especie.id === "aranha_pavao";
        const ehGolias = inst.especie.id === "tarantula_golias";

        const selecionarNovoDestinoUI = () => {
          if (habitatScanner && inst.microCtrl) {
            const excl = inst.microCtrl.getExcludedZoneIds();
            const actNow = inst.brain ? inst.brain.currentAction : "";
            return habitatScanner.getRandomHabitatWaypoint(excl, {
              preferGap: actNow === "MIGRATE_GAP" || actNow === "TENSION_BRIDGE",
              preferHigh: actNow === "HIGH_VANTAGE_HOP" || actNow === "STAGE_SEEK",
              preferDark: ehGolias || inst.especie.id === "aranha_joro"
            });
          }
          return typeof AranhasCinematicaIK !== "undefined" && AranhasCinematicaIK.getRandomUIWaypoint
            ? AranhasCinematicaIK.getRandomUIWaypoint(st.x, st.y, 220)
            : { x: vpW * 0.5, y: vpH * 0.5, edge: null, kind: "fallback" };
        };

        let alvoVel = 0.95;
        let freioLerp = bCfg.brakeSharpness || 10;
        let offsetSaltoY = 0;
        let recuoMolaPx = 0;
        let microRecuoAtivo = false;

        const padEntrada = Math.max(22, inst.tamPx * 0.32);
        if (!st.jaEntrouNaTela && st.x >= padEntrada && st.x <= vpW - padEntrada && st.y >= padEntrada && st.y <= vpH - padEntrada) {
          st.jaEntrouNaTela = true;
        }

        // Garante um Macro-objetivo não saturado na interface (evitando os últimos 3 cards visitados!)
        if (!st.rotaGuiada && !inst._uiTarget && !inst._edgeWalk && st.t < 0.85 && temUIScanner) {
          inst._uiTarget = selecionarNovoDestinoUI();
        }

        // Calcula direção orgânica combinando Macro-objetivo (uiTarget / EDGE_WALK / curva guiada) + Wander Steering suave
        let dirOrg = { targetAngleDeg: st.anguloAlvo, inOpenCenter: false, nearCorner: false };
        if (st.saindoParaBorda && st.p3) {
          dirOrg.targetAngleDeg = (Math.atan2(st.p3.y - st.y, st.p3.x - st.x) * 180) / Math.PI + 90;
        } else if (st.rotaGuiada && st.p0 && st.p1 && st.p2 && st.p3) {
          const alvoBez = pontoBezierCubica(Math.min(1, st.t + 0.16), st.p0, st.p1, st.p2, st.p3);
          dirOrg.targetAngleDeg = (Math.atan2(alvoBez.y - st.y, alvoBez.x - st.x) * 180) / Math.PI + 90;
        } else if (!st.jaEntrouNaTela) {
          const pEnt = inst._uiTarget || st.p1 || { x: vpW * 0.5, y: vpH * 0.5 };
          dirOrg.targetAngleDeg = (Math.atan2(pEnt.y - st.y, pEnt.x - st.x) * 180) / Math.PI + 90;
        } else if (st.t < 0.85 && typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.calcularDirecaoOrganica === "function") {
          dirOrg = AranhasCinematicaIK.calcularDirecaoOrganica(inst, dt, st.anguloAlvo, inst.tempoVida);
          if (inst._edgeWalk) {
            // EDGE_WALK: segmentos retos estritamente limitados a 90–135 px seguindo a moldura sólida do card!
            const ew = inst._edgeWalk;
            const dxE = ew.endX - st.x;
            const dyE = ew.endY - st.y;
            const distE = Math.hypot(dxE, dyE);
            if (distE < 18 || ew.tempo > 4.2) {
              inst._edgeWalk = null;
              inst._uiTarget = selecionarNovoDestinoUI();
              if (!emHotZone) {
                const gPausa = inst.microCtrl ? inst.microCtrl.nextParametricGesture() : null;
                st.pausaRestante = gPausa ? gPausa.duration : rand(0.8, 1.6);
                inst.comportamentoAtual = gPausa ? gPausa.ikKey : sortearComportamentoPausa(inst.especie, inst);
              }
            } else {
              ew.tempo += dt;
              dirOrg.targetAngleDeg = (Math.atan2(dyE, dxE) * 180) / Math.PI + 90;
            }
          } else if (inst._uiTarget) {
            const ut = inst._uiTarget;
            const dxU = ut.x - st.x;
            const dyU = ut.y - st.y;
            const distU = Math.hypot(dxU, dyU);
            if (distU < 36) {
              if (ut.blockId && inst.microCtrl) inst.microCtrl.markZoneVisited(ut.blockId);
              if (ut.edge && !emHotZone) {
                const e = ut.edge;
                const eLen = Math.max(1, Math.hypot(e.x2 - e.x1, e.y2 - e.y1));
                const uxE = (e.x2 - e.x1) / eLen;
                const uyE = (e.y2 - e.y1) / eLen;
                const stepLen = Math.min(eLen * 0.65, rand(90, 135));
                const dirSign = Math.hypot(e.x2 - st.x, e.y2 - st.y) > Math.hypot(e.x1 - st.x, e.y1 - st.y) ? 1 : -1;
                inst._edgeWalk = {
                  endX: Math.max(24, Math.min(vpW - 24, st.x + uxE * dirSign * stepLen)),
                  endY: Math.max(24, Math.min(vpH - 24, st.y + uyE * dirSign * stepLen)),
                  tempo: 0
                };
              } else {
                inst._uiTarget = selecionarNovoDestinoUI();
                if (!emHotZone) {
                  const gPausa = inst.microCtrl ? inst.microCtrl.nextParametricGesture() : null;
                  st.pausaRestante = gPausa ? gPausa.duration : rand(0.7, 1.4);
                  inst.comportamentoAtual = gPausa ? gPausa.ikKey : sortearComportamentoPausa(inst.especie, inst);
                }
              }
              if (inst._edgeWalk) inst._uiTarget = null;
            } else {
              const angMacro = (Math.atan2(dyU, dxU) * 180) / Math.PI + 90;
              dirOrg.targetAngleDeg = lerpAngulo(angMacro, dirOrg.targetAngleDeg, 0.36);
            }
          }
        } else if (st.p3) {
          dirOrg.targetAngleDeg = (Math.atan2(st.p3.y - st.y, st.p3.x - st.x) * 180) / Math.PI + 90;
        }

        // Ritmo Selvagem: Burst & Hesitate (nunca inicia pausa dentro de uma HotZone nem enquanto ainda está fora da borda!)
        if (st.faseSalto !== "agachando" && st.faseSalto !== "no_ar" && st.faseSalto !== "aterrissando" && inst._burst) {
          const b = inst._burst;
          b.tempo += dt;
          if (b.fase === "pausa_curta") {
            if (emHotZone || !st.jaEntrouNaTela || st.saindoParaBorda) {
              b.fase = "andando";
              b.tempo = 0;
              b.duracao = rand(bCfg.moveMin, bCfg.moveMax) / ritmoP;
            } else {
              flags.andando = false;
              alvoVel = 0;
              freioLerp = Math.max(14, bCfg.brakeSharpness * 1.35);

              // Micro-recuo cauteloso (5–10 px) no início de ~28% das hesitações
              if (b.recuoRestantePx > 0 && b.tempo < 0.35) {
                const passoRec = Math.min(b.recuoRestantePx, 28 * dt);
                b.recuoRestantePx -= passoRec;
                const radBack = (((st.angulo || 0) + 90) * Math.PI) / 180;
                st.x += Math.cos(radBack) * passoRec;
                st.y += Math.sin(radBack) * passoRec;
                microRecuoAtivo = true;
                flags.andando = true;
              }

              // Durante a hesitação, Salticidae olha em blocos para o cursor/lados; demais mudam rumo (20°–70°)
              if (ehSalticidae && cursorAtual.ativo) {
                const dC = Math.hypot(cursorAtual.x - st.x, cursorAtual.y - st.y);
                if (dC >= 85 && dC <= 320) {
                  const angC = (Math.atan2(cursorAtual.y - st.y, cursorAtual.x - st.x) * 180) / Math.PI + 90;
                  st.anguloAlvo = Math.round(angC / 16) * 16;
                }
              } else if (b.olharOffset && b.tempo > b.pausaDuracao * 0.45) {
                st.anguloAlvo = st.angulo + b.olharOffset;
                b.olharOffset = 0;
              }

              if (b.tempo >= b.pausaDuracao) {
                b.fase = "andando";
                b.tempo = 0;
                b.duracao = rand(bCfg.moveMin, bCfg.moveMax) / ritmoP;
              }
            }
          } else {
            const fracB = Math.min(1, b.tempo / Math.max(0.14, b.duracao));
            const easeRamp = 1 - Math.pow(1 - Math.min(1, fracB * 2.6), 3);
            const easeBrake = 1 - Math.pow(fracB, 2.4) * 0.38;
            const bonusCentro = dirOrg.inOpenCenter ? 1.32 : 1.0;
            // Desaceleração breve ao subir/descer degrau de relevo (0.15s–0.25s)
            const fatorDegrau = inst._stepClimbTimer > 0 ? 0.46 : 1.0;
            const adrMul = brainOut ? brainOut.adrenalineSpeedMul || 1.0 : 1.0;
            const stamMul = brainOut ? brainOut.staminaSpeedMul || 1.0 : 1.0;
            alvoVel = (bCfg.burstPower || 1.15) * easeRamp * easeBrake * agilP * bonusCentro * fatorDegrau * adrMul * stamMul;

            st.anguloAlvo = lerpAngulo(st.anguloAlvo, dirOrg.targetAngleDeg, Math.min(1, dt * (ehGolias ? 2.6 : 4.6)));

            const limiteRetoAtingido = st.jaEntrouNaTela && !st.saindoParaBorda && (inst._straightDist || 0) >= (inst._straightLimit || 115);
            const pararPorQuina = !emHotZone && dirOrg.nearCorner && b.tempo > 0.35 && Math.random() < dt * 2.2;

            if (limiteRetoAtingido) {
              inst._straightDist = 0;
              const radH = (((st.angulo || 0) - 90) * Math.PI) / 180;
              const seg = inst.microCtrl
                ? inst.microCtrl.nextWanderSegment(radH, st.x, st.y, vpW, vpH)
                : { straightLimitPx: rand(90, 140), deviationDeg: (Math.random() < 0.5 ? -1 : 1) * rand(25, 75), pauseSec: rand(0.35, 0.85) };
              inst._straightLimit = seg.straightLimitPx;
              const novoAng = st.angulo + seg.deviationDeg;
              const radNovo = ((novoAng - 90) * Math.PI) / 180;
              const probeDist = rand(95, 138);
              inst._edgeWalk = null;
              inst._uiTarget = {
                x: Math.max(padEntrada, Math.min(vpW - padEntrada, st.x + Math.cos(radNovo) * probeDist)),
                y: Math.max(padEntrada, Math.min(vpH - padEntrada, st.y + Math.sin(radNovo) * probeDist)),
                edge: null,
                kind: "wander_deviation"
              };
              if (!emHotZone) {
                const gSeg = inst.microCtrl ? inst.microCtrl.nextParametricGesture() : null;
                b.fase = "pausa_curta";
                b.tempo = 0;
                b.pausaDuracao = (gSeg ? Math.min(0.95, gSeg.duration * 0.72) : seg.pauseSec) / ritmoP;
                b.olharOffset = seg.deviationDeg;
                b.recuoRestantePx = Math.random() < 0.26 ? rand(5, 9) : 0;
                inst.comportamentoAtual = gSeg ? gSeg.ikKey : sortearComportamentoPausa(inst.especie, inst);
              } else {
                st.anguloAlvo = novoAng;
              }
            } else if (!emHotZone && st.jaEntrouNaTela && !st.saindoParaBorda && (b.tempo >= b.duracao || pararPorQuina) && st.t > 0.06 && st.t < 0.88) {
              const gCurta = inst.microCtrl ? inst.microCtrl.nextParametricGesture() : null;
              b.fase = "pausa_curta";
              b.tempo = 0;
              b.pausaDuracao = (gCurta ? gCurta.duration : rand(bCfg.pauseMin, bCfg.pauseMax)) / ritmoP;
              b.olharOffset = (Math.random() < 0.5 ? 1 : -1) * rand(25, ehSalticidae ? 56 : 75);
              b.recuoRestantePx = Math.random() < 0.28 ? rand(5, 10) : 0;
              inst.comportamentoAtual = gCurta ? gCurta.ikKey : sortearComportamentoPausa(inst.especie, inst);
            }
          }
        }

        // Papa-moscas: saltinhos ocasionais com preparação agachada + arco parabólico de altura z
        if (st.tipo === "saltinhos" || inst.especie.id === "papa_moscas") {
          if (st.jaEntrouNaTela && !st.saindoParaBorda && st.faseSalto === "andando" && st.t >= st.proximoSaltoT && st.t < 0.82 && (!inst._burst || inst._burst.fase === "andando")) {
            st.faseSalto = "agachando";
            st.saltoT = 0;
            st.ancoraSaltoCriada = false;
            st.proximoSaltoT = st.t + rand(0.14, 0.24);
          }

          if (st.faseSalto === "agachando") {
            flags.andando = false;
            flags.agachando = true;
            flags.preparandoSalto = true;
            alvoVel = 0;
            st.saltoT += dt * 2.35;
            const p = Math.min(1, st.saltoT);
            if (!st.ancoraSaltoCriada && p >= 0.25) {
              st.ancoraSaltoCriada = true;
              criarRastroPonto(st.x, st.y, true);
            }
            recuoMolaPx = Math.sin(p * Math.PI * 0.85) * 6.0;
            flags.escalaX = 1 + p * 0.16;
            flags.escalaY = 1 - p * 0.22;
            if (st.saltoT >= 1) {
              criarOndaVibracao(st.x, st.y, "solo");
              if (domPhysics && habitatScanner) {
                const hzTk = habitatScanner.getHotZoneAt(st.x, st.y) || habitatScanner.getBlockAt(st.x, st.y);
                if (hzTk && hzTk.el) domPhysics.triggerHopRecoil(hzTk.el, 0.9);
              }
              st.faseSalto = "no_ar";
              st.saltoT = 0;
            }
          } else if (st.faseSalto === "no_ar") {
            flags.andando = false;
            flags.noAr = true;
            alvoVel = 3.2;
            st.saltoT += dt * 4.65;
            const arco = Math.sin(Math.min(1, st.saltoT) * Math.PI);
            offsetSaltoY = -arco * 22;
            flags.escalaX = 1 + arco * 0.12;
            flags.escalaY = 1 + arco * 0.32;
            flags.sombraExtra = arco * 17;
            if (st.saltoT >= 1) {
              st.faseSalto = "aterrissando";
              st.saltoT = 0;
            }
          } else if (st.faseSalto === "aterrissando") {
            flags.andando = false;
            alvoVel = 0.08;
            st.saltoT += dt * 5.8;
            const bounce = Math.sin(Math.min(1, st.saltoT) * Math.PI);
            flags.escalaX = 1 + bounce * 0.11;
            flags.escalaY = 1 - bounce * 0.11;
            if (st.saltoT >= 1) {
              st.faseSalto = "andando";
              if (domPhysics && habitatScanner) {
                const hzLd = habitatScanner.getHotZoneAt(st.x, st.y) || habitatScanner.getBlockAt(st.x, st.y);
                if (hzLd && hzLd.el) domPhysics.triggerHopRecoil(hzLd.el, 1.0);
              }
              st.pausaRestante = rand(0.55, 1.15);
              inst.comportamentoAtual = sortearComportamentoPausa(inst.especie, inst);
            }
          }
        }

        // 2. REGRA DE "VIRAR ANTES DE ANDAR" (Turn-Before-Move):
        // Se a diferença angular ultrapassar 25°, reduz velocidade linear para quase zero e gira no próprio eixo primeiro!
        // (Desativada brevemente durante deslize em parede de card para evitar travamento em quinas)
        const angDiffMove = Math.abs(((st.anguloAlvo - st.angulo + 540) % 360) - 180);
        if (!flags.noAr && !flags.agachando && !microRecuoAtivo && !(inst._wallSlideTimer > 0) && angDiffMove > 25) {
          alvoVel = Math.min(alvoVel, 0.04);
          flags.andando = false;
        }

        st.velEscalar = lerp(st.velEscalar, alvoVel, Math.min(1, dt * (flags.noAr ? 24 : flags.agachando ? 18 : freioLerp)));

        // Avança tempo de vida da travessia (para sair organicamente ao concluir a visita)
        st.t += dt / (st.saindoParaBorda ? Math.max(1.5, st.duracao) : Math.max(9.0, st.duracao * 1.25));

        // Pausas de tato no meio do caminho para a Tarântula Golias (apenas depois de entrar na tela)
        if (st.jaEntrouNaTela && !st.saindoParaBorda && st.pausasTato && st.pausasTato.length > 0 && st.t >= st.pausasTato[0]) {
          st.pausasTato.shift();
          st.pausaRestante = rand(1.4, 2.3);
          inst.comportamentoAtual = "probing";
          st.anguloAlvo = st.angulo + (Math.random() < 0.5 ? 1 : -1) * rand(22, 48);
        }

        if (st.jaEntrouNaTela && !st.saindoParaBorda && !st.pausaFeita && st.faseSalto !== "no_ar" && st.faseSalto !== "agachando" && st.t >= st.pausaT) {
          st.pausaFeita = true;
          st.pausaRestante = ehGolias ? rand(1.5, 2.4) : rand(1.0, 2.1);
          inst.comportamentoAtual = ehGolias ? "probing" : sortearComportamentoPausa(inst.especie);
        }

        if (st.t >= 1 || (st.saindoParaBorda && estaForaDaTela(st.x, st.y, inst.tamPx))) {
          flags.terminado = true;
        } else if (!microRecuoAtivo && (st.velEscalar > 0.018 || flags.agachando || flags.noAr)) {
          // Deslocamento real ao longo do eixo atual do corpo (garante que nunca anda "de lado" nem em reta rígida!)
          const radFwd = (((st.angulo || 0) - 90) * Math.PI) / 180;
          const velPx = inst.especie.velocidadeBase * st.velEscalar;
          if (flags.agachando) {
            st.x -= Math.cos(radFwd) * recuoMolaPx * dt * 3.5;
            st.y -= Math.sin(radFwd) * recuoMolaPx * dt * 3.5;
          } else {
            st.x += Math.cos(radFwd) * velPx * dt;
            st.y += Math.sin(radFwd) * velPx * dt + offsetSaltoY * dt * 4.5;
          }
          // Mantém dentro da viewport apenas DEPOIS que a aranha já entrou pelas bordas (nunca puxa do lado de fora para dentro num frame!)
          if (st.jaEntrouNaTela && !st.saindoParaBorda && !st.rotaGuiada && st.t < 0.85) {
            // Obstáculos sólidos de Nível 1 (cards e sidebar): impede atravessar rasante como papel; exige escalada frontal!
            if (habitatScanner && !flags.noAr) {
              const actNow = inst.brain ? inst.brain.currentAction : "";
              const permiteEscalar =
                Boolean(inst._exitingHotZone) ||
                ((!inst.brain || inst.brain.drives.stamina >= 24) &&
                  actNow !== "PATROL_EDGE" &&
                  actNow !== "EDGE_AMBUSH");
              const resSolido = habitatScanner.resolveSolidObstacleStep(prevX, prevY, st.x, st.y, permiteEscalar);
              st.x = resSolido.x;
              st.y = resSolido.y;
              if (resSolido.climbedStep) {
                inst._stepClimbTimer = rand(0.16, 0.25);
              } else if (resSolido.deflected) {
                const tangDeg = (Math.atan2(resSolido.wallNormalX || 0, -(resSolido.wallNormalY || 1)) * 180) / Math.PI + 90;
                st.anguloAlvo = lerpAngulo(st.anguloAlvo, tangDeg, 0.72);
                inst._wallSlideTimer = 0.45;
              }
            }
            st.x = Math.max(padEntrada, Math.min(vpW - padEntrada, st.x));
            st.y = Math.max(padEntrada, Math.min(vpH - padEntrada, st.y));
          }
        }
      }
    }

    if (flags.terminado) {
      if (!estaForaDaTela(st.x, st.y, inst.tamPx)) {
        // Garantia absoluta: nenhuma aranha pode desaparecer no meio da tela NEM ficar presa em loop na borda!
        if (inst.caca && inst.caca.fase === "levando") {
          inst.caca.alvoFuga = bordaMaisProxima(st.x, st.y, Math.max(100, inst.tamPx * 1.75));
        } else {
          if (inst.caca) {
            if (inst.caca.presa && inst.caca.presa.modo !== "capturada") {
              inst.caca.presa.cacador = null;
              inst.caca.presa.modo = "escapando";
            }
            limparFioCaca(inst);
            inst.caca = null;
          }
          limparAcaoEspecial(inst);
          inst.interacao = null;
          encaminharParaSaidaBorda(inst, 1.2);
        }
        flags.terminado = false;
      } else {
        removerInstancia(inst);
        return;
      }
    }

    // Taxa de giro fiel à espécie (Golias gira devagar/imponente; Salticidae gira em blocos rápidos)
    const turnCfg = typeof AranhasCinematicaIK !== "undefined" && AranhasCinematicaIK.SPECIES_CONFIG
      ? AranhasCinematicaIK.SPECIES_CONFIG[inst.especie.id]
      : null;
    const turnRate = inst.fugindo
      ? Math.max(12, (turnCfg ? turnCfg.turnRateBase * 1.8 : 16))
      : (turnCfg ? turnCfg.turnRateBase : 8);
    st.angulo = lerpAngulo(st.angulo, st.anguloAlvo, Math.min(1, dt * turnRate));
    const desloc = Math.hypot(st.x - prevX, st.y - prevY);

    // Acumula distância em linha reta para garantir que NENHUMA aranha exceda 90–140 px retos sem desviar!
    const deltaGiroReto = Math.abs(((st.angulo - (inst._lastStraightHeading ?? st.angulo) + 540) % 360) - 180);
    if (deltaGiroReto > 22) {
      inst._straightDist = 0;
      inst._lastStraightHeading = st.angulo;
    } else if (flags.andando && !flags.noAr) {
      inst._straightDist = (inst._straightDist || 0) + desloc;
    }

    // SEISMIC_STEP (Tarântula Golias): onda sutil de 1px nos itens da barra lateral ao caminhar pesado por perto
    if (
      domPhysics &&
      habitatScanner &&
      inst.especie.id === "tarantula_golias" &&
      flags.andando &&
      desloc > 0.08 &&
      inst.tempoVida - (inst._lastSeismicStepTs || 0) >= 0.22
    ) {
      inst._lastSeismicStepTs = inst.tempoVida;
      const itensProx = habitatScanner.getSidebarItemsNear(st.x, st.y, 92);
      if (itensProx.length > 0) {
        domPhysics.triggerSeismicStep(itensProx);
      }
    }

    // Altura Z dinâmica (agachamento cola sombra no corpo; salto/rapel/ballooning afasta sombra)
    inst._alturaZ = flags.agachando || flags.encolhida
      ? -1.8
      : flags.sombraExtra > 0.1
        ? flags.sombraExtra
        : st.tipo === "ballooning"
          ? 16
          : st.tipo === "rapel_fio"
            ? 7
            : 0;

    // Watchdog anti-travamento global e de bordas: nenhuma aranha pode ficar presa parada indefinidamente!
    if (!isFinite(st.x) || !isFinite(st.y)) {
      removerInstancia(inst);
      return;
    }
    if (!isFinite(st.angulo)) st.angulo = Number.isFinite(st.anguloAlvo) ? st.anguloAlvo : 0;
    if (!isFinite(st.anguloAlvo)) st.anguloAlvo = st.angulo;

    const WAtual = vpW;
    const HAtual = vpH;
    const faixaBorda = Math.max(38, inst.tamPx * 0.72);
    const pertoDaBorda =
      st.x < faixaBorda || st.x > WAtual - faixaBorda || st.y < faixaBorda || st.y > HAtual - faixaBorda;
    const pausaIntencional =
      (st.tipo === "repouso_teia_canto" && st.fase === "aguardando_em_x" && st.tempoFase < st.duracaoVigilia) ||
      (st.tipo === "espiadinha" && st.fase === "espiando" && st.tempoPausa < st.duracaoPausa) ||
      (inst.caca && inst.caca.fase !== "levando" && (inst.caca.tempoTotal || 0) < 28) ||
      (st.pausaRestante > 0) ||
      (inst.camuflagemRestante > 0) ||
      Boolean(inst.acaoEspecial) ||
      Boolean(inst.interacao);

    if (desloc < 0.12 && !pausaIntencional && !flags.noAr) {
      inst.tempoImovelGlobal = (inst.tempoImovelGlobal || 0) + dt;
      if (inst.tempoImovelGlobal >= 2.8) {
        inst.tempoImovelGlobal = 0;
        inst._exitingHotZone = null;
        inst._uiTarget = null;
        inst._edgeWalk = null;
        inst._wallSlideTimer = 0.65;
        if (inst._burst) {
          inst._burst.fase = "andando";
          inst._burst.tempo = 0;
        }
        if (inst.brain && inst.brain.decidePause) {
          inst.brain.decidePause.active = false;
        }
        st.anguloAlvo = (st.angulo + (Math.random() < 0.5 ? 110 : -110) + 360) % 360;
        st.angulo = st.anguloAlvo;
        st.velEscalar = Math.max(st.velEscalar || 0, 0.75);
      }
    } else {
      inst.tempoImovelGlobal = 0;
    }

    const pausaIntencionalBorda = pausaIntencional;
    if (pertoDaBorda && desloc < 0.14 && !pausaIntencionalBorda) {
      inst.tempoImovelBorda = (inst.tempoImovelBorda || 0) + dt;
      if (inst.tempoImovelBorda >= 2.1) {
        inst.tempoImovelBorda = 0;
        if (estaForaDaTela(st.x, st.y, inst.tamPx)) {
          removerInstancia(inst);
          return;
        }
        if (inst.caca && inst.caca.fase === "levando") {
          inst.caca.alvoFuga = bordaMaisProxima(st.x, st.y, Math.max(105, inst.tamPx * 1.8));
        } else {
          if (inst.caca) {
            if (inst.caca.presa && inst.caca.presa.modo !== "capturada") {
              inst.caca.presa.cacador = null;
              inst.caca.presa.modo = "escapando";
            }
            limparFioCaca(inst);
            inst.caca = null;
          }
          limparAcaoEspecial(inst);
          inst.interacao = null;
          inst.camuflagemRestante = 0;
          inst.defesaRestante = 0;
          encaminharParaSaidaBorda(inst, 1.35);
        }
      }
    } else {
      inst.tempoImovelBorda = 0;
    }

    animarPatasEComportamentos(inst, dt, flags.andando, desloc, flags.noAr, flags.agachando, flags);

    if (inst.especie.rastroSeda && flags.andando && desloc > 0.18 && st.tipo !== "repouso_teia_canto") {
      inst.tempoUltimoRastro += dt;
      if (inst.tempoUltimoRastro >= 0.14) {
        inst.tempoUltimoRastro = 0;
        criarRastroPonto(st.x, st.y, false);
      }
    }

    if (inst.fioPath) {
      if (st.temTeiaCanto) {
        desenharTeiaCantoDinamica(inst, st, dt);
      } else if (st.temFio) {
        const yPonta = Math.max(0, st.y);
        const mx = (st.fioX + st.x) * 0.5;
        inst.fioPath.setAttribute(
          "d",
          `M ${st.fioX.toFixed(1)} 0 Q ${mx.toFixed(1)} ${(yPonta * 0.5).toFixed(1)} ${st.x.toFixed(1)} ${yPonta.toFixed(1)}`
        );
      } else if (st.temFioVento) {
        const dx = st.x1 > st.x0 ? -98 : 98;
        const dy = -92;
        const onda = Math.sin(inst.tempoVida * 2.8) * 18;
        inst.fioPath.setAttribute(
          "d",
          `M ${st.x.toFixed(1)} ${st.y.toFixed(1)} Q ${(st.x + dx * 0.5 + onda).toFixed(1)} ${(st.y + dy * 0.5).toFixed(1)} ${(st.x + dx).toFixed(1)} ${(st.y + dy).toFixed(1)}`
        );
      }
    }

    // Suspensão biomecânica real vinda do apoio tetrapode do IK (peso vertical + oscilação lateral/sway!)
    const angSeg = Number.isFinite(st.angulo) ? st.angulo : 0;
    const bobCorpo = Number.isFinite(inst._bodyBobY)
      ? inst._bodyBobY
      : (flags.andando && desloc > 0.05 ? Math.sin(inst.fasePassada * 2) * (inst.especie.id === "tarantula_golias" ? 1.1 : 0.55) : 0);
    const swayLat = Number.isFinite(inst._bodySwayX) ? inst._bodySwayX : 0;
    const radCorpo = (angSeg * Math.PI) / 180;
    const swayOffX = Math.cos(radCorpo) * swayLat;
    const swayOffY = Math.sin(radCorpo) * swayLat;
    const rollCorpo = Number.isFinite(inst._bodyRollDeg) ? inst._bodyRollDeg : 0;
    // Relevo visual: escala sutilmente maior quando apoiada em cards (1.035) ou botões (1.06)
    const elevVal = Number.isFinite(inst._currentElevation) ? inst._currentElevation : 0;
    const elevScale = 1 + elevVal * 0.03;
    const escX = Number.isFinite(flags.escalaX) ? flags.escalaX : 1;
    const escY = Number.isFinite(flags.escalaY) ? flags.escalaY : 1;
    const meia = inst.tamPx / 2;
    const txWrap = `translate3d(${(st.x - meia + swayOffX).toFixed(1)}px, ${(st.y - meia + bobCorpo + swayOffY).toFixed(1)}px, 0) rotate(${(angSeg + rollCorpo).toFixed(1)}deg) scale(${(escX * elevScale).toFixed(3)}, ${(escY * elevScale).toFixed(3)})`;
    if (txWrap !== inst._lastWrapTx) {
      inst._lastWrapTx = txWrap;
      inst.wrap.style.transform = txWrap;
    }

    // Classe CSS estática em vez de reescrever filter:drop-shadow() a cada frame (evita blur por software a 60 FPS!)
    const elevada = flags.sombraExtra > 2.2;
    if (elevada !== inst._elevadaAtiva) {
      inst._elevadaAtiva = elevada;
      inst.wrap.classList.toggle("aranha-elevada", elevada);
    }
  }

  function loopFrame(ts) {
    if (ativas.length === 0 && presasAtivas.length === 0) {
      if (typeof AranhasCinematicaIK !== "undefined") {
        AranhasCinematicaIK.renderizarFrame(camadaEl, ativas, presasAtivas, ts);
      }
      rafId = null;
      return;
    }
    if (!ultimoFrameTs) ultimoFrameTs = ts;
    const rawDt = Math.min(0.05, Math.max(0.001, (ts - ultimoFrameTs) / 1000));
    const speedMult =
      typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.obterConfiguracaoRuntime === "function"
        ? AranhasCinematicaIK.obterConfiguracaoRuntime().speedScale || 1.0
        : 1.0;
    const dt = rawDt * speedMult;
    ultimoFrameTs = ts;

    if (!document.hidden) {
      // 6. Rastreia cursor parado para despertar curiosidade da Papa-Moscas!
      if (cursorAtual.ativo) {
        const dMov = Math.hypot(cursorAtual.x - cursorAtual.ultimoMovX, cursorAtual.y - cursorAtual.ultimoMovY);
        if (dMov < 6) {
          cursorAtual.paradoTempo += dt;
          if (cursorAtual.paradoTempo >= 2.2) {
            for (let k = 0; k < ativas.length; k++) {
              const a = ativas[k];
              if (a.especie.id !== "papa_moscas" || a.curiosidadeFeita || a.fugindo || a.caca || a.acaoEspecial || a.interacao) continue;
              const dCur = Math.hypot(cursorAtual.x - a.estado.x, cursorAtual.y - a.estado.y);
              if (dCur >= 75 && dCur <= 265) {
                a.acaoEspecial = { tipo: "tatear_cursor", fase: "aproximando", cx: cursorAtual.x, cy: cursorAtual.y, tempo: 0 };
                break;
              }
            }
          }
        } else {
          cursorAtual.ultimoMovX = cursorAtual.x;
          cursorAtual.ultimoMovY = cursorAtual.y;
          cursorAtual.paradoTempo = 0;
        }
      }

      verificarEncontrosEntreAranhas();
      verificarOportunidadesDeCaca();
      atualizarTeiasPersistentes(dt);
      for (let i = ativas.length - 1; i >= 0; i--) {
        try {
          atualizarInstancia(ativas[i], dt);
        } catch (err) {
          if (ativas[i]) removerInstancia(ativas[i]);
        }
      }
      for (let i = presasAtivas.length - 1; i >= 0; i--) {
        atualizarPresa(presasAtivas[i], dt);
      }
      if (domPhysics) {
        domPhysics.update(dt, cursorAtual);
      }
      if (typeof AranhasCinematicaIK !== "undefined") {
        AranhasCinematicaIK.renderizarFrame(camadaEl, ativas, presasAtivas, ts);
      }
    }

    if (ativas.length > 0 || presasAtivas.length > 0) {
      rafId = requestAnimationFrame(loopFrame);
    } else {
      if (typeof AranhasCinematicaIK !== "undefined") {
        AranhasCinematicaIK.renderizarFrame(camadaEl, ativas, presasAtivas, ts);
      }
      rafId = null;
    }
  }

  let pausadoPorFerramentaCanvas = false;

  function iniciarLoop() {
    if (rafId || pausadoPorFerramentaCanvas) return;
    ultimoFrameTs = 0;
    rafId = requestAnimationFrame(loopFrame);
  }

  // ==========================================================================
  // 10. AGENDAMENTO, REAÇÃO AO PONTEIRO & API PÚBLICA
  // ==========================================================================

  function cancelarAgendamento() {
    if (timerProxima) {
      clearTimeout(timerProxima);
      timerProxima = null;
    }
  }

  function agendarProxima(primeiraVez = false) {
    cancelarAgendamento();
    if (modoAtual === "desligado" || animacoesReduzidasAtivas()) return;

    const faixa = INTERVALOS_MS[modoAtual] || INTERVALOS_MS.discreto;
    const espera = primeiraVez
      ? modoAtual === "raro"
        ? rand(42000, 88000)
        : rand(Math.min(14000, faixa[0] * 0.45), Math.min(28000, faixa[0] * 0.85))
      : rand(faixa[0], faixa[1]);

    timerProxima = setTimeout(() => {
      if (!document.hidden && modoAtual !== "desligado" && !animacoesReduzidasAtivas()) {
        dispararEventoNatural();
      }
      agendarProxima(false);
    }, espera);
  }

  function lerConfiguracoes() {
    if (typeof Configuracoes !== "undefined" && typeof Configuracoes.obter === "function") {
      const m = Configuracoes.obter("aranhasAtelie");
      modoAtual = m === "desligado" || m === "raro" || m === "vivo" || m === "discreto" ? m : "discreto";
      reagirCursor = Configuracoes.obter("aranhasReagirCursor") !== false;
    }
  }

  function aplicarConfiguracao() {
    lerConfiguracoes();
    if (modoAtual === "desligado" || animacoesReduzidasAtivas()) {
      cancelarAgendamento();
      cancelarAgendamentoTeia();
      limparTodas();
    } else {
      agendarProxima(false);
      agendarProximaTeia(true);
    }
  }

  function invocarAgora(especieId = null, movimento = null) {
    return gerarAranha(especieId, movimento, true);
  }

  function invocarCena(tipoCena) {
    switch (tipoCena) {
      case "caca_papa_mosca":
        return iniciarCenaCaca("papa_moscas", "mosca", true);
      case "caca_tecela_teia":
        return iniciarCenaCaca("tecela_canto", "mosquito", true);
      case "caca_pavao_mosca":
      case "caca_caranguejo_mosca":
        return iniciarCenaCaca("aranha_pavao", "mosca", true);
      case "caca_joro_mosquito":
      case "caca_renda_mosquito":
        return iniciarCenaCaca("aranha_joro", "mosquito", true);
      case "caca_nandu_mosca":
        return iniciarCenaCaca("nandu", "mosca", true);
      case "caca_filhote_mosquito":
        return iniciarCenaCaca("filhote", "mosquito", true);
      case "caca_golias_barata":
        return iniciarCenaCaca("tarantula_golias", "barata", true);
      case "caca_golias_lagartinho":
        return iniciarCenaCaca("tarantula_golias", "lagartinho", true);
      case "caca_golias_lagarta":
        return iniciarCenaCaca("tarantula_golias", "lagarta", true);
      case "encontro_aranhas":
        return iniciarEncontroAranhas(false, true);
      case "encontro_golias":
        return iniciarEncontroAranhas(true, true);
      case "disputa_presa":
        return iniciarCenaDisputaPresa(true);
      case "beber_orvalho":
        return iniciarCenaBeberOrvalho(null, true);
      case "nuvem_urticante":
        return iniciarCenaNuvemUrticante();
      case "camuflagem_galhinho":
        return iniciarCenaCamuflagemGalhinho();
      case "contorno_card":
        return { aranha: gerarAranha("nandu", "contorno_card", true), titulo: "Ñanduobyeté contornando borda de card" };
      case "danca_cortejo":
        return iniciarCenaDancaCortejo(true);
      case "ecdise_muda":
        return iniciarCenaEcdise(null, true);
      case "mae_ooteca":
        return iniciarCenaMaeOoteca(true);
      default:
        return iniciarCenaCaca("papa_moscas", "mosca", true);
    }
  }

  let ultimoCheckCursorTs = 0;

  function processarPonteiro(clientX, clientY) {
    const agora = performance.now();
    if (cursorAtual.ativo && cursorAtual.lastTs > 0) {
      const dtC = Math.max(0.008, (agora - cursorAtual.lastTs) / 1000);
      const vx = (clientX - cursorAtual.x) / dtC;
      const vy = (clientY - cursorAtual.y) / dtC;
      cursorAtual.vx = lerp(cursorAtual.vx || 0, vx, 0.45);
      cursorAtual.vy = lerp(cursorAtual.vy || 0, vy, 0.45);
      cursorAtual.speed = Math.hypot(cursorAtual.vx, cursorAtual.vy);
    }
    cursorAtual.x = clientX;
    cursorAtual.y = clientY;
    cursorAtual.lastTs = agora;
    cursorAtual.ativo = true;

    if (!reagirCursor || (ativas.length === 0 && presasAtivas.length === 0)) return;
    if (agora - ultimoCheckCursorTs < 55) return;
    ultimoCheckCursorTs = agora;

    const cursorRapido = cursorAtual.speed > 420;

    for (let i = 0; i < ativas.length; i++) {
      const inst = ativas[i];
      if (inst.fugindo || inst.defesaRestante > 0) continue;

      const dist = Math.hypot(clientX - inst.estado.x, clientY - inst.estado.y);
      if (inst.acaoEspecial) {
        if (inst.acaoEspecial.tipo === "chute_urticante") continue;
        if (inst.acaoEspecial.tipo === "tatear_cursor" && !(dist < 44 && cursorRapido)) continue;
      }
      if (inst.camuflagemRestante > 0 && dist >= 42) continue;
      const coragem = (inst.personalidade && inst.personalidade.coragem) || 1.0;
      const raioBase = inst.especie.posturaDefensiva ? 112 : 84;
      // Movimento brusco do cursor assusta a uma distância ligeiramente maior (estilo vídeo Itsy)
      const raioFuga = (raioBase * (cursorRapido ? 1.28 : 1.0)) / coragem;

      // Impulso físico elástico na teia de canto quando o cursor roça perto ou atravessa os fios!
      if (inst.estado.tipo === "repouso_teia_canto" && inst.estado.temTeiaCanto) {
        const distVertice = Math.hypot(clientX - inst.estado.vx, clientY - inst.estado.vy);
        if (distVertice <= (inst.estado.raioTeia || 120) + 28) {
          inst.estado.webVibVel = (inst.estado.webVibVel || 0) + Math.min(220, Math.max(65, cursorAtual.speed * 0.25)) * (Math.random() < 0.5 ? 1 : -1);
          if (inst.estado.fase === "aguardando_em_x" && dist >= 84 && inst.estado.cooldownVibracao <= 0) {
            inst.estado.vibracaoRestante = 0.72;
            inst.estado.cooldownVibracao = 2.2;
          }
        }
      }

      // Espécies curiosas (Papa-Moscas, Aranha-Pavão, Ñanduobyeté) acompanham cursor calmo com giro de alerta!
      if (
        !cursorRapido &&
        inst.especie.curiosaCursor &&
        dist >= raioFuga + 12 &&
        dist <= 285 &&
        inst._burst &&
        inst._burst.fase === "pausa_curta"
      ) {
        inst.estado.anguloAlvo = (Math.atan2(clientY - inst.estado.y, clientX - inst.estado.x) * 180) / Math.PI + 90;
      }

      // Habituação (mouse lento reduz caution e aumenta curiosity) vs Memória de Medo (mouse brusco)
      if (inst.mente && dist <= 260) {
        if (cursorRapido) {
          inst.mente.caution = Math.min(100, inst.mente.caution + 32);
          inst.mente.memoriaMedo = Math.max(inst.mente.memoriaMedo, 120); // lembra por ~2 min
        } else if (cursorAtual.speed < 140) {
          inst.mente.caution = Math.max(8, inst.mente.caution - 2.2);
          inst.mente.curiosity = Math.min(100, inst.mente.curiosity + 1.8);
        }
      }

      // Micro-sustos instintivos variados a média distância diante de movimentos bruscos do cursor!
      const raioStartle = inst.mente && inst.mente.caution > 65 ? 285 : 245;
      if (
        cursorRapido &&
        dist >= raioFuga &&
        dist <= raioStartle &&
        !inst._startle &&
        (!inst._startleCooldown || inst._startleCooldown <= 0)
      ) {
        inst._startleCooldown = rand(2.2, 4.0);
        if (inst.especie.timidaCongela) {
          // Aranha-Joro: FREEZE_SHY (2-5s completamente imóvel)
          inst._startle = { tipo: "freeze", tempo: rand(2.0, 5.0) };
        } else {
          const rStartle = Math.random();
          if (rStartle < 0.34) {
            inst._startle = { tipo: "freeze", tempo: rand(0.7, 1.6) };
          } else if (rStartle < 0.67) {
            inst.estado.anguloAlvo = (Math.atan2(clientY - inst.estado.y, clientX - inst.estado.x) * 180) / Math.PI + 90;
            inst._startle = { tipo: "recoil", tempo: rand(0.24, 0.40) };
          } else {
            const angLonge = (Math.atan2(inst.estado.y - clientY, inst.estado.x - clientX) * 180) / Math.PI + 90;
            inst._startle = { tipo: "veer", tempo: rand(0.45, 0.75), angAlvo: angLonge + rand(-35, 35) };
          }
        }
        continue;
      }

      if (dist < raioFuga) {
        acionarFuga(inst);
      }
    }
  }

  let aranhaSegurada = null;

  function soltarAranhaSegurada() {
    if (!aranhaSegurada) return;
    const inst = aranhaSegurada.inst;
    aranhaSegurada = null;
    if (document.body) document.body.style.cursor = "";
    if (!inst) return;
    inst._segurada = false;
    inst._soltaNoChao = 0.35;
    inst.estado.pausaRestante = 0;
    if (inst._burst) inst._burst.fase = "andando";
  }

  function init() {
    if (jaInicializado) return;
    jaInicializado = true;

    lerConfiguracoes();
    garantirCamada();

    window.addEventListener("pointermove", (e) => {
      if (aranhaSegurada && (e.pointerId === aranhaSegurada.pointerId || e.pointerType === "mouse")) {
        aranhaSegurada.alvoX = Math.max(20, Math.min(vpW - 20, e.clientX + aranhaSegurada.offsetX));
        aranhaSegurada.alvoY = Math.max(20, Math.min(vpH - 20, e.clientY + aranhaSegurada.offsetY));
        return;
      }
      if (e.pointerType !== "touch") processarPonteiro(e.clientX, e.clientY);
    }, { passive: true });

    window.addEventListener("touchstart", (e) => {
      const t = e.touches?.[0];
      if (t) processarPonteiro(t.clientX, t.clientY);
    }, { passive: true });

    // 8. Respeito ao Foco do Usuário + Atenção ao Clique na bancada!
    function liberarAreaDeFoco(elAlvo, clickX = null, clickY = null) {
      if (ativas.length === 0) return;
      let zona = null;
      if (elAlvo && typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.registrarZonaFocoUsuario === "function") {
        const ehInterativo = elAlvo.matches && elAlvo.matches("input, textarea, select, button, a, [contenteditable='true'], .btn-toque, .card-contador");
        if (ehInterativo) {
          zona = AranhasCinematicaIK.registrarZonaFocoUsuario(elAlvo, 4500);
        }
      }

      for (let i = 0; i < ativas.length; i++) {
        const a = ativas[i];
        if (a.fugindo) continue;
        const ax = a.estado.x;
        const ay = a.estado.y;

        // Se a aranha estiver sobre o elemento clicado/focado ou muito perto do clique (< 72 px), vai rápido para a borda!
        const sobreZona = zona && ax >= zona.left && ax <= zona.right && ay >= zona.top && ay <= zona.bottom;
        const distClique = clickX != null && clickY != null ? Math.hypot(clickX - ax, clickY - ay) : 9999;
        if (sobreZona || distClique < 72) {
          if (typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.getNearestPerchPoint === "function") {
            a._exitingHotZone = AranhasCinematicaIK.getNearestPerchPoint(ax, ay);
          } else {
            const refX = zona ? zona.cx : clickX;
            const refY = zona ? zona.cy : clickY;
            const angAfasta = (Math.atan2(ay - refY, ax - refX) * 180) / Math.PI + 90;
            a._evadirFoco = { tempo: 0.65, angAlvo: angAfasta + rand(-25, 25) };
          }
          a.estado.pausaRestante = 0;
          continue;
        }

        // Vibração de UI: aranhas a até 180px pausam e giram para olhar na direção do clique!
        if (reagirCursor && clickX != null && !a.caca && !a.acaoEspecial && !a.interacao && a.defesaRestante <= 0 && a.camuflagemRestante <= 0) {
          if (distClique >= 72 && distClique <= 180) {
            a.atencaoClique = { x: clickX, y: clickY, tempo: 0.95 };
          }
        }
      }
    }

    window.addEventListener("pointerdown", (e) => {
      if (e.target && e.target.closest && e.target.closest("#aranhas-debug-hud")) return;

      // Permite clicar e segurar diretamente em qualquer aranha para erguê-la do chão e movê-la!
      if ((e.button === 0 || e.pointerType === "touch") && ativas.length > 0 && !aranhaSegurada) {
        let maisProxima = null;
        let menorD = Infinity;
        for (let i = ativas.length - 1; i >= 0; i--) {
          const a = ativas[i];
          if (!a || !a.estado) continue;
          const raioPega = Math.max(24, a.tamPx * 0.42);
          const d = Math.hypot(e.clientX - a.estado.x, e.clientY - a.estado.y);
          if (d <= raioPega && d < menorD) {
            menorD = d;
            maisProxima = a;
          }
        }
        if (maisProxima) {
          maisProxima.camuflagemRestante = 0;
          maisProxima.defesaRestante = 0;
          maisProxima.estado.pausaRestante = 0;
          if (maisProxima.estado.tipo === "repouso_teia_canto" || maisProxima.estado.tipo === "rapel_fio") {
            maisProxima.estado.tipo = "livre";
            maisProxima.estado.temTeiaCanto = false;
            maisProxima.estado.temFio = false;
            if (maisProxima.fioPath) maisProxima.fioPath.setAttribute("d", "");
          }
          limparAcaoEspecial(maisProxima);
          maisProxima._segurada = true;
          maisProxima._soltaNoChao = 0;
          aranhaSegurada = {
            inst: maisProxima,
            pointerId: e.pointerId,
            offsetX: maisProxima.estado.x - e.clientX,
            offsetY: maisProxima.estado.y - e.clientY,
            alvoX: maisProxima.estado.x,
            alvoY: maisProxima.estado.y
          };
          if (document.body) document.body.style.cursor = "grabbing";
          e.preventDefault();
          e.stopPropagation();
          return;
        }
      }

      ultimoCliqueBancada = { x: e.clientX, y: e.clientY, ts: performance.now() };
      if (domPhysics) domPhysics.notifyUserClick(e.clientX, e.clientY, e.target);
      liberarAreaDeFoco(e.target, e.clientX, e.clientY);
    }, { passive: false, capture: true });

    window.addEventListener("pointerup", (e) => {
      if (aranhaSegurada && (e.pointerId === aranhaSegurada.pointerId || e.pointerType === "mouse")) {
        soltarAranhaSegurada();
      }
    }, { passive: true });

    window.addEventListener("pointercancel", soltarAranhaSegurada, { passive: true });
    window.addEventListener("blur", soltarAranhaSegurada, { passive: true });

    window.addEventListener("focusin", (e) => {
      if (e.target && e.target.closest && e.target.closest("#aranhas-debug-hud")) return;
      liberarAreaDeFoco(e.target, null, null);
    }, { passive: true });

    // Atualiza cache de dimensões da viewport apenas no resize
    window.addEventListener("resize", () => {
      vpW = window.innerWidth || 1200;
      vpH = window.innerHeight || 800;
      if (typeof AranhasCinematicaIK !== "undefined") {
        AranhasCinematicaIK.redimensionar(vpW, vpH);
      }
    }, { passive: true });

    const pausarCicloRender = () => {
      cancelarAgendamento();
      cancelarAgendamentoTeia();
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const retomarCicloRender = () => {
      if (pausadoPorFerramentaCanvas || document.hidden) return;
      ultimoFrameTs = 0;
      if (ativas.length > 0 || presasAtivas.length > 0) {
        iniciarLoop();
      }
      agendarProxima(false);
      agendarProximaTeia(true);
    };

    window.addEventListener("ponto-trama:ferramenta-alterada", (e) => {
      const f = e?.detail?.ferramenta;
      const ehCanvas = f === "lousa" || f === "editor-graficos";
      pausadoPorFerramentaCanvas = ehCanvas;
      if (ehCanvas) {
        pausarCicloRender();
      } else {
        retomarCicloRender();
      }
    });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pausarCicloRender();
      else retomarCicloRender();
    });
    window.addEventListener("pt:app-pause", pausarCicloRender);
    window.addEventListener("pagehide", pausarCicloRender);
    window.addEventListener("pt:app-resume", retomarCicloRender);

    window.addEventListener("ponto-trama:configuracoes-atualizadas", () => {
      aplicarConfiguracao();
    });

    if (modoAtual !== "desligado" && !animacoesReduzidasAtivas()) {
      agendarProxima(true);
      agendarProximaTeia(false);
    }
  }

  function invocarPresa(tipoPresa) {
    return gerarPresa(tipoPresa);
  }

  function forcarCenaRaridade(nivel) {
    if (nivel === "comum") {
      const sp = ["nandu", "papa_moscas", "tecela_canto", "aranha_joro", "aranha_pavao", "filhote"][Math.floor(Math.random() * 6)];
      return invocarAgora(sp);
    }
    if (nivel === "incomum") {
      const cenas = ["caca_nandu_mosca", "caca_papa_mosca", "caca_tecela_teia", "caca_joro_mosquito", "caca_pavao_mosca", "caca_filhote_mosquito"];
      return invocarCena(cenas[Math.floor(Math.random() * cenas.length)]);
    }
    if (nivel === "raro") {
      return Math.random() < 0.5 ? invocarCena("caca_golias_barata") : invocarCena("encontro_aranhas");
    }
    if (nivel === "lendario") {
      return Math.random() < 0.5 ? invocarCena("caca_golias_lagartinho") : invocarCena("caca_golias_lagarta");
    }
    return dispararEventoNatural();
  }

  function limparTeias(agendarCooldown = true) {
    const haviaTeias = teiasCantoPersistentes.length > 0 || ativas.some((a) => a.estado && a.estado.temTeiaCanto);
    while (teiasCantoPersistentes.length > 0) {
      removerTeiaPersistente(teiasCantoPersistentes[0], false);
    }
    for (let i = 0; i < ativas.length; i++) {
      const a = ativas[i];
      if (a.fioSvg) a.fioSvg.style.opacity = "0";
      if (a.estado && a.estado.temTeiaCanto) {
        a.estado.progressoSeda = 0;
        a.estado.temTeiaCanto = false;
      }
    }
    if (agendarCooldown && haviaTeias && contarTeiasAtivas() === 0) {
      marcarTeiaRetirada();
    }
  }

  function obterResumoEcossistema() {
    const porEspecie = {};
    for (let i = 0; i < ativas.length; i++) {
      const id = ativas[i].especie.id;
      porEspecie[id] = (porEspecie[id] || 0) + 1;
    }
    return {
      totalAranhas: ativas.length,
      totalPresas: presasAtivas.length,
      totalTeias: contarTeiasAtivas(),
      teiasPersistentes: teiasCantoPersistentes.length,
      porEspecie
    };
  }

  function obterTelemetriaCognitiva() {
    return {
      habitat: habitatScanner
        ? {
            blocks: habitatScanner.blocks.length,
            hotZones: habitatScanner.hotZones.length,
            webGaps: habitatScanner.webGaps.length
          }
        : null,
      aranhas: ativas.map((a) => ({
        uid: a.uid,
        especie: a.especie.id,
        x: Math.round(a.estado.x),
        y: Math.round(a.estado.y),
        elevation: Number((a._currentElevation || 0).toFixed(2)),
        straightDist: Math.round(a._straightDist || 0),
        straightLimit: Math.round(a._straightLimit || 0),
        hotZoneDwellTime: Number((a._hotZoneDwellTime || 0).toFixed(2)),
        exitingHotZone: Boolean(a._exitingHotZone),
        brain: a.brain ? a.brain.getTelemetrySnapshot() : null,
        recentActions: a.microCtrl ? a.microCtrl.actionHistory.map((h) => h.id) : [],
        recentMicros: a.microCtrl ? a.microCtrl.microHistory.map((h) => h.id) : [],
        visitedZones: a.microCtrl ? a.microCtrl.visitedZones.map((z) => z.zoneId) : []
      }))
    };
  }

  const api = {
    init,
    invocarAgora,
    invocarPresa,
    invocarCena,
    forcarCenaRaridade,
    limparTeias,
    obterResumoEcossistema,
    obterTelemetriaCognitiva,
    aplicarConfiguracao,
    limparTodas,
    ESPECIES: ESPECIES.map((e) => ({ id: e.id, nome: e.nome, raridade: e.raridade })),
    PRESAS: Object.values(PRESAS_CATALOGO).map((p) => ({ id: p.id, nome: p.nome }))
  };

  if (typeof window !== "undefined") {
    window.AranhasAtelie = api;
  }
  return api;
})();
