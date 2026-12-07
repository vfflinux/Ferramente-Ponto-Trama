// ==========================================================================
// PONTO & TRAMA — SISTEMA DE PRESAS VIVAS (CATÁLOGO SVG & IA DE SOBREVIVÊNCIA)
// Extraído de aranhas-atelie.js para modularidade sem regressão.
// ==========================================================================

const AranhasPresas = (() => {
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
  // 7. CINEMÁTICA E IA DE SOBREVIVÊNCIA DAS 5 PRESAS (ALERTA, EVASÃO, DEFESA, LUTA)
  // ==========================================================================

  function rand(min, max) { return min + Math.random() * (max - min); }
  function lerp(a, b, f) { return a + (b - a) * Math.max(0, Math.min(1, f)); }
  function lerpAngulo(atual, alvo, f) { const diff = ((alvo - atual + 540) % 360) - 180; return atual + diff * Math.max(0, Math.min(1, f)); }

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

  function atualizarAtracaoCuriosidadeTeia(presa, teiasCantoPersistentes) {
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

  function atualizarPresa(presa, dt, ctx) {
    const { ativas, teiasCantoPersistentes, criarOndaVibracao, estaForaDaTela, bordaMaisProxima, removerPresa } = ctx;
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
      const guiadaTeia = atualizarAtracaoCuriosidadeTeia(presa, teiasCantoPersistentes);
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
      const guiadaTeia = atualizarAtracaoCuriosidadeTeia(presa, teiasCantoPersistentes);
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

  return {
    PRESAS_CATALOGO,
    escolherPontoEvasao,
    animarAnatomiaPresa,
    atualizarPresa
  };
})();
if (typeof window !== "undefined") {
  window.AranhasPresas = AranhasPresas;
}
