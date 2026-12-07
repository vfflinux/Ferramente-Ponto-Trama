// ==========================================================================
// PONTO & TRAMA — INVENTÁRIO DE FIOS: PRATELEIRA PANTONE & SIMULADOR DE CORES
// Extraído de inventario-fios.js para modularidade sem regressão.
// ==========================================================================

const FiosCoresSimulador = (() => {
  function escapeHtml(texto) {
    if (texto === null || texto === undefined) return "";
    return String(texto)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  const FAMILIAS_CORES = [
    {
      id: "",
      rotulo: "Todas as cores",
      curto: "Todas",
      cor: "conic-gradient(#e74c3c, #f39c12, #f1c40f, #2ecc71, #3498db, #9b59b6, #e74c3c)"
    },
    { id: "branco", rotulo: "Branco & Cru", curto: "Branco", cor: "#f5efe0" },
    { id: "bege", rotulo: "Bege & Terrosos", curto: "Bege", cor: "#c89f74" },
    { id: "amarelo", rotulo: "Amarelo & Laranja", curto: "Amarelo", cor: "#f0a52b" },
    { id: "rosa", rotulo: "Rosa & Coral", curto: "Rosa", cor: "#e57fa1" },
    { id: "vermelho", rotulo: "Vermelho & Vinho", curto: "Vermelho", cor: "#c43440" },
    { id: "roxo", rotulo: "Lilás & Roxo", curto: "Roxo", cor: "#8a63b8" },
    { id: "azul", rotulo: "Azul & Turquesa", curto: "Azul", cor: "#3b82c4" },
    { id: "verde", rotulo: "Verde", curto: "Verde", cor: "#4f9a65" },
    { id: "escuros", rotulo: "Cinza & Escuros", curto: "Escuros", cor: "#343a46" }
  ];

  const SUGESTOES_CORES_RAPIDAS = [
    { hex: "#F7F3E9", nome: "Off-White" },
    { hex: "#E5D5B8", nome: "Cru / Areia" },
    { hex: "#C89B73", nome: "Bege / Caramelo" },
    { hex: "#6F4A33", nome: "Marrom" },
    { hex: "#EAB64D", nome: "Mostarda" },
    { hex: "#DC7A54", nome: "Terracota" },
    { hex: "#C93B46", nome: "Vermelho" },
    { hex: "#F0B6CA", nome: "Rosa Bebê" },
    { hex: "#A378C8", nome: "Lavanda" },
    { hex: "#4377A3", nome: "Azul Jeans" },
    { hex: "#548B66", nome: "Verde Musgo" },
    { hex: "#252932", nome: "Preto" }
  ];

  const DICIONARIO_CORES_PT = [
    ["off-white", "#F5F0E6"],
    ["off white", "#F5F0E6"],
    ["rosa bebe", "#F3BDD0"],
    ["rosa claro", "#F4C2D2"],
    ["rosa antigo", "#C78796"],
    ["rosa chiclete", "#EB5E95"],
    ["azul marinho", "#1F355E"],
    ["azul bebe", "#9BC9EC"],
    ["azul claro", "#93C5EB"],
    ["azul petroleo", "#215D6E"],
    ["azul royal", "#2558B3"],
    ["azul jeans", "#4A6FA5"],
    ["azul turquesa", "#38B2AC"],
    ["verde agua", "#87D3BC"],
    ["verde musgo", "#5C7448"],
    ["verde oliva", "#6E7A3D"],
    ["verde militar", "#556343"],
    ["verde bandeira", "#1E8449"],
    ["verde menta", "#95DEC4"],
    ["verde esmeralda", "#1D835C"],
    ["verde claro", "#89C98E"],
    ["cinza claro", "#C5CCD4"],
    ["cinza escuro", "#4A525C"],
    ["amarelo bebe", "#F9E79F"],
    ["amarelo canario", "#F4D03F"],
    ["branco", "#F8F9FA"],
    ["neve", "#F6F8FA"],
    ["chantilly", "#F5EFE6"],
    ["cru", "#EAE0CC"],
    ["natural", "#E7DCC6"],
    ["creme", "#F0E4C8"],
    ["baunilha", "#F3E5AB"],
    ["marfim", "#F2E9D8"],
    ["areia", "#D9C3A3"],
    ["palha", "#DFC99B"],
    ["linho", "#D5C3AA"],
    ["bege", "#C9A882"],
    ["amendoa", "#C8A682"],
    ["avela", "#A67C52"],
    ["castanha", "#9E6E46"],
    ["caramelo", "#B97542"],
    ["canela", "#A8643B"],
    ["terracota", "#C75E3C"],
    ["ferrugem", "#AE4C2E"],
    ["tijolo", "#B54A35"],
    ["marrom", "#613E2C"],
    ["chocolate", "#523222"],
    ["cacau", "#5C3A29"],
    ["cafe", "#4B2E20"],
    ["amarelo", "#F1C443"],
    ["mostarda", "#D49B27"],
    ["ocre", "#C68C28"],
    ["dourado", "#D4AF37"],
    ["ouro", "#DAB23B"],
    ["laranja", "#EB7A34"],
    ["tangerina", "#F28538"],
    ["abobora", "#DF6C2C"],
    ["pessego", "#F5B092"],
    ["salmao", "#F0947E"],
    ["coral", "#E86A58"],
    ["malva", "#BA7E8E"],
    ["blush", "#EABCC8"],
    ["quartzo", "#DFB1BE"],
    ["rose", "#D48C9C"],
    ["pink", "#E04084"],
    ["magenta", "#C83278"],
    ["fucsia", "#CC2E7C"],
    ["rosa", "#E47EA2"],
    ["vermelho", "#C93037"],
    ["carmim", "#A92030"],
    ["rubi", "#B02338"],
    ["cereja", "#B82940"],
    ["vinho", "#722436"],
    ["marsala", "#7C2E3C"],
    ["bordo", "#6D1F2E"],
    ["ameixa", "#662C4E"],
    ["lilas", "#B497D6"],
    ["lavanda", "#A88FD1"],
    ["violeta", "#7E4EB8"],
    ["roxo", "#6C3FA0"],
    ["uva", "#6A2F7C"],
    ["berinjela", "#4E264F"],
    ["marinho", "#1F355E"],
    ["indigo", "#2D437A"],
    ["petroleo", "#215D6E"],
    ["turquesa", "#38B2AC"],
    ["tiffany", "#5EC8C1"],
    ["aqua", "#68D3CC"],
    ["celeste", "#8EC4EA"],
    ["jeans", "#4A6FA5"],
    ["azul", "#2F70B8"],
    ["menta", "#8CD9BC"],
    ["pistache", "#A9C878"],
    ["musgo", "#5B7548"],
    ["oliva", "#6E7A3D"],
    ["esmeralda", "#20865F"],
    ["verde", "#368F5E"],
    ["prata", "#BEC5CE"],
    ["gelo", "#D9E0E6"],
    ["cinza", "#7A828C"],
    ["chumbo", "#525962"],
    ["grafite", "#404650"],
    ["preto", "#23272F"],
    ["ebano", "#20232A"]
  ];

  function normalizarTextoCor(texto) {
    return String(texto || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function normalizarHex(valor) {
    if (!valor) return null;
    let limpo = String(valor).trim();
    if (!limpo.startsWith("#")) limpo = `#${limpo}`;
    if (/^#[0-9a-fA-F]{3}$/.test(limpo)) {
      limpo = `#${limpo[1]}${limpo[1]}${limpo[2]}${limpo[2]}${limpo[3]}${limpo[3]}`;
    }
    if (/^#[0-9a-fA-F]{6}$/.test(limpo)) {
      return limpo.toUpperCase();
    }
    return null;
  }

  function inferirCorHexDoNome(corNome) {
    const norm = normalizarTextoCor(corNome);
    if (!norm) return "#BFA893";
    for (let i = 0; i < DICIONARIO_CORES_PT.length; i++) {
      const [chave, hex] = DICIONARIO_CORES_PT[i];
      if (norm.includes(chave)) return hex;
    }
    // Fallback determinístico suave para nomes exóticos ou fantasia
    let hash = 0;
    for (let i = 0; i < norm.length; i++) {
      hash = (hash * 31 + norm.charCodeAt(i)) % 360;
    }
    return hslParaHex(hash, 46, 56);
  }

  function obterCorRealFio(fio) {
    const salvo = normalizarHex(fio?.cor_hex);
    if (salvo) return salvo;
    return inferirCorHexDoNome(fio?.cor_nome || fio?.nome || "");
  }

  function hexParaRgb(hex) {
    const norm = normalizarHex(hex) || "#888888";
    return {
      r: parseInt(norm.slice(1, 3), 16),
      g: parseInt(norm.slice(3, 5), 16),
      b: parseInt(norm.slice(5, 7), 16)
    };
  }

  function hslParaHex(h, s, l) {
    const sN = s / 100;
    const lN = l / 100;
    const k = (n) => (n + h / 30) % 12;
    const a = sN * Math.min(lN, 1 - lN);
    const f = (n) => lN - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const toHex = (x) =>
      Math.round(255 * x)
        .toString(16)
        .padStart(2, "0")
        .toUpperCase();
    return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`;
  }

  function hexParaHsl(hex) {
    const { r: r255, g: g255, b: b255 } = hexParaRgb(hex);
    const r = r255 / 255;
    const g = g255 / 255;
    const b = b255 / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0;
    let s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r:
          h = (g - b) / d + (g < b ? 6 : 0);
          break;
        case g:
          h = (b - r) / d + 2;
          break;
        case b:
          h = (r - g) / d + 4;
          break;
      }
      h *= 60;
    }

    return { h: Math.round(h), s: Math.round(s * 100), l: Math.round(l * 100) };
  }

  // RN03: Classificação automática na família cromática da Prateleira
  function classificarFamiliaCor(hex) {
    const { h, s, l } = hexParaHsl(hex);
    if (l >= 91 || (l >= 84 && s <= 32)) return "branco";
    if (l <= 24 && s <= 28) return "escuros";
    if (s <= 13 && l < 84) return "escuros";
    if (h >= 16 && h <= 46 && (s <= 58 || l <= 44)) return "bege";
    if (h >= 342 || h < 14) {
      return l >= 60 ? "rosa" : "vermelho";
    }
    if (h >= 14 && h < 58) {
      if (h < 24 && l >= 62) return "rosa";
      return "amarelo";
    }
    if (h >= 58 && h < 168) return "verde";
    if (h >= 168 && h < 252) return "azul";
    if (h >= 252 && h < 312) return "roxo";
    return "rosa";
  }

  // Contraste WCAG automático sobre a faixa Pantone
  function obterCorTextoContraste(hex) {
    const { r, g, b } = hexParaRgb(hex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.62 ? "#161B2E" : "#FCF9F0";
  }

  // Extrai a cor dominante da região central da imagem enviada
  function extrairCorDominanteDaImagem(dataUrl) {
    return new Promise((resolve) => {
      if (!dataUrl) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          const size = 48;
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          // Recorta os 60% centrais para focar no novelo e ignorar a mesa/fundo
          const sx = img.width * 0.2;
          const sy = img.height * 0.2;
          const sw = img.width * 0.6;
          const sh = img.height * 0.6;
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, size, size);
          const pixels = ctx.getImageData(0, 0, size, size).data;

          let rSum = 0, gSum = 0, bSum = 0, count = 0;
          let rAll = 0, gAll = 0, bAll = 0, countAll = 0;

          for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] < 128) continue;
            const r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
            rAll += r; gAll += g; bAll += b; countAll++;
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            // Prioriza pixels que não são branco estourado nem preto absoluto
            if (!(max > 246 && min > 240) && !(max < 15)) {
              rSum += r; gSum += g; bSum += b; count++;
            }
          }

          const usar = count > 20 ? { r: rSum / count, g: gSum / count, b: bSum / count }
            : countAll > 0 ? { r: rAll / countAll, g: gAll / countAll, b: bAll / countAll }
              : null;

          if (!usar) {
            resolve(null);
            return;
          }
          const toHex = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0").toUpperCase();
          resolve(`#${toHex(usar.r)}${toHex(usar.g)}${toHex(usar.b)}`);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }


  function criarControladorPantoneSimulador(deps) {
    let modoVisualizacao = "pantone";
    let idsSimulador = [];
    let modoSimulador = "listras";
    let espessuraListra = "media";
    const { formatarQuantidade } = deps;

    function estaSelecionadoSimulador(id) {
      return idsSimulador.some((sid) => Number(sid) === Number(id));
    }

    function removerDoSimulador(id) {
      idsSimulador = idsSimulador.filter((sid) => Number(sid) !== Number(id));
    }

  function aplicarModoVisualizacao(modo) {
    modoVisualizacao = modo === "compacto" ? "compacto" : "pantone";
    const grade = document.getElementById("grade-cards-fios");
    if (grade) {
      grade.classList.toggle("modo-compacto", modoVisualizacao === "compacto");
    }
    const btnPantone = document.getElementById("btn-modo-pantone");
    const btnCompacto = document.getElementById("btn-modo-compacto");
    if (btnPantone) {
      btnPantone.classList.toggle("ativo", modoVisualizacao === "pantone");
      btnPantone.setAttribute("aria-pressed", String(modoVisualizacao === "pantone"));
    }
    if (btnCompacto) {
      btnCompacto.classList.toggle("ativo", modoVisualizacao === "compacto");
      btnCompacto.setAttribute("aria-pressed", String(modoVisualizacao === "compacto"));
    }
    try {
      localStorage.setItem("ponto_trama_fios_modo_vis", modoVisualizacao);
    } catch {
      // ignora
    }
  }

  // RF03: Renderiza a barra de bolinhas da Paleta Cromática com contadores ao vivo
  function renderizarPaletaCromatica() {
    const container = document.getElementById("paleta-cromatica-bolinhas");
    const rotuloAtivo = document.getElementById("paleta-cromatica-ativo-texto");
    if (!container) return;

    const contagens = { "": deps.getFiosCache().length };
    deps.getFiosCache().forEach((f) => {
      const fam = classificarFamiliaCor(obterCorRealFio(f));
      contagens[fam] = (contagens[fam] || 0) + 1;
    });

    container.innerHTML = "";
    FAMILIAS_CORES.forEach((fam) => {
      const qtd = contagens[fam.id] || 0;
      const ativa = deps.getFiltroFamiliaCor() === fam.id;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `btn-bolinha-cor${ativa ? " ativa" : ""}${qtd === 0 && fam.id !== "" ? " vazia" : ""}`;
      btn.dataset.familia = fam.id;
      btn.setAttribute("aria-pressed", String(ativa));
      btn.setAttribute("aria-label", `${fam.rotulo} (${qtd})`);
      btn.title = `${fam.rotulo} (${qtd} ${qtd === 1 ? "fio" : "fios"})`;

      btn.innerHTML = `
        <span class="bolinha-cor-amostra" style="background: ${fam.cor};"></span>
        <span class="bolinha-cor-nome">${escapeHtml(fam.curto)}</span>
        ${qtd > 0 ? `<span class="bolinha-cor-qtd">${qtd}</span>` : ""}
      `;

      btn.addEventListener("click", () => {
        deps.setFiltroFamiliaCor(deps.getFiltroFamiliaCor() === fam.id && fam.id !== "" ? "" : fam.id);
        deps.aplicarFiltros(false);
      });
      container.appendChild(btn);
    });

    if (rotuloAtivo) {
      const atual = FAMILIAS_CORES.find((f) => f.id === deps.getFiltroFamiliaCor()) || FAMILIAS_CORES[0];
      const qtdAtual = contagens[atual.id] || 0;
      rotuloAtivo.textContent =
        atual.id === "" ? `Todas as cores (${qtdAtual})` : `${atual.rotulo} (${qtdAtual})`;
    }
  }

  function obterFiosSelecionadosSimulador() {
    return idsSimulador
      .map((id) => deps.getFiosCache().find((f) => Number(f.id) === Number(id)))
      .filter(Boolean);
  }

  function alternarSelecaoSimulador(id) {
    const numId = Number(id);
    const idx = idsSimulador.findIndex((sid) => Number(sid) === numId);

    if (idx !== -1) {
      idsSimulador.splice(idx, 1);
    } else {
      if (idsSimulador.length >= 5) {
        alert("Você já selecionou o máximo de 5 fios para combinar. Remova um para adicionar outro.");
        return;
      }
      idsSimulador.push(numId);
    }

    sincronizarBotoesSelecaoCards();
    atualizarDockSimulador();

    const modalSim = document.getElementById("modal-simulador-cores");
    if (modalSim && modalSim.style.display === "flex") {
      renderizarSimulador();
    }
  }

  function sincronizarBotoesSelecaoCards() {
    const setIds = new Set(idsSimulador.map(Number));
    document.querySelectorAll(".card-fio[data-id]").forEach((card) => {
      const id = Number(card.dataset.id);
      const sel = setIds.has(id);
      card.classList.toggle("selecionado-paleta", sel);
      const btn = card.querySelector(".btn-selecionar-simulador");
      if (btn) {
        btn.classList.toggle("ativo", sel);
        btn.setAttribute("aria-pressed", String(sel));
        btn.title = sel ? "Remover da paleta de combinação" : "Adicionar ao Simulador de Cores";
        btn.innerHTML = `<span>${sel ? "✓ Na paleta" : "🎨 Combinar"}</span>`;
      }
    });
  }

  function atualizarDockSimulador() {
    // Limpa IDs que já não existem no cache
    const validos = new Set(deps.getFiosCache().map((f) => Number(f.id)));
    idsSimulador = idsSimulador.filter((id) => validos.has(Number(id)));

    const selecionados = obterFiosSelecionadosSimulador();
    const qtd = selecionados.length;

    const badgeTopo = document.getElementById("badge-qtd-simulador");
    if (badgeTopo) {
      badgeTopo.textContent = String(qtd);
      badgeTopo.style.display = qtd > 0 ? "inline-flex" : "none";
    }

    const dock = document.getElementById("dock-simulador-cores");
    const contEl = document.getElementById("dock-sim-contador");
    const bolinhasEl = document.getElementById("dock-sim-bolinhas");
    const btnAbrir = document.getElementById("btn-dock-abrir-sim");

    if (!dock) return;
    if (qtd === 0) {
      dock.style.display = "none";
      return;
    }

    dock.style.display = "flex";
    if (contEl) contEl.textContent = String(qtd);
    if (btnAbrir) {
      btnAbrir.disabled = false;
      btnAbrir.innerHTML =
        qtd >= 2 ? "<span>🎨 Abrir Simulador</span>" : "<span>🎨 Escolher +1 no Simulador</span>";
    }

    if (bolinhasEl) {
      bolinhasEl.innerHTML = "";
      selecionados.forEach((fio) => {
        const cor = obterCorRealFio(fio);
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "dock-sim-bolinha";
        chip.style.backgroundColor = cor;
        chip.title = `${fio.nome} - ${fio.cor_nome} (clique para remover)`;
        chip.setAttribute("aria-label", `Remover ${fio.nome} ${fio.cor_nome}`);
        chip.innerHTML = `<span class="dock-bolinha-x" aria-hidden="true">×</span>`;
        chip.addEventListener("click", () => alternarSelecaoSimulador(fio.id));
        bolinhasEl.appendChild(chip);
      });
    }
  }

  function abrirSimuladorCores() {
    const modal = document.getElementById("modal-simulador-cores");
    if (!modal) return;

    // Se o usuário ainda não escolheu 2 fios mas há estoque, pré-seleciona uma amostra agradável
    if (idsSimulador.length < 2 && deps.getFiosCache().length >= 2) {
      sugerirHarmoniaEstoque(false);
    }

    modal.style.display = "flex";
    renderizarSimulador();
  }

  function fecharSimuladorCores() {
    const modal = document.getElementById("modal-simulador-cores");
    if (modal) modal.style.display = "none";
  }

  // Sugere automaticamente 3 ou 4 fios harmoniosos do próprio estoque (baseado em matiz HSL)
  function sugerirHarmoniaEstoque(renderizarDepois = true) {
    if (deps.getFiosCache().length < 2) {
      if (renderizarDepois) renderizarSimulador();
      return;
    }

    const candidatos = deps.getFiosCache().filter((f) => (Number(f.quantidade) || 0) > 0);
    const pool = candidatos.length >= 2 ? candidatos : deps.getFiosCache();
    const enriquecidos = pool.map((f) => {
      const hex = obterCorRealFio(f);
      return { fio: f, hex, hsl: hexParaHsl(hex) };
    });

    // Escolhe um fio âncora diferente do primeiro atual quando possível
    const basePool =
      idsSimulador.length > 0 && enriquecidos.length > 2
        ? enriquecidos.filter((x) => Number(x.fio.id) !== Number(idsSimulador[0]))
        : enriquecidos;
    const base = basePool[Math.floor(Math.random() * basePool.length)] || enriquecidos[0];

    const restantes = enriquecidos
      .filter((x) => Number(x.fio.id) !== Number(base.fio.id))
      .map((x) => {
        const diffH = Math.min(Math.abs(x.hsl.h - base.hsl.h), 360 - Math.abs(x.hsl.h - base.hsl.h));
        const diffL = Math.abs(x.hsl.l - base.hsl.l);
        const neutro = x.hsl.s <= 20 || x.hsl.l >= 85;
        // Pontua bem cores análogas (20–55°), complementares (145–180°) ou neutros contrastantes
        let score = 0;
        if (neutro && diffL >= 20) score += 28;
        if (diffH >= 20 && diffH <= 60) score += 32;
        if (diffH >= 145 && diffH <= 180) score += 30;
        if (diffL >= 18) score += 16;
        // Bônus leve por TEX compatível
        if (base.fio.tex && x.fio.tex && Math.abs(Number(base.fio.tex) - Number(x.fio.tex)) <= 120) {
          score += 14;
        }
        return { ...x, score: score + Math.random() * 8 };
      })
      .sort((a, b) => b.score - a.score);

    const alvoQtd = Math.min(4, Math.max(2, Math.min(3, pool.length)));
    const escolhidos = [base, ...restantes.slice(0, alvoQtd - 1)];
    idsSimulador = escolhidos.map((x) => Number(x.fio.id));

    sincronizarBotoesSelecaoCards();
    atualizarDockSimulador();
    if (renderizarDepois) renderizarSimulador();
  }

  function girarCoresSimulador() {
    if (idsSimulador.length < 2) return;
    const primeiro = idsSimulador.shift();
    idsSimulador.push(primeiro);
    atualizarDockSimulador();
    renderizarSimulador();
  }

  function inverterCoresSimulador() {
    if (idsSimulador.length < 2) return;
    idsSimulador.reverse();
    atualizarDockSimulador();
    renderizarSimulador();
  }

  function moverCorSimulador(index, direcao) {
    const destino = index + direcao;
    if (destino < 0 || destino >= idsSimulador.length) return;
    const temp = idsSimulador[index];
    idsSimulador[index] = idsSimulador[destino];
    idsSimulador[destino] = temp;
    atualizarDockSimulador();
    renderizarSimulador();
  }

  // Gera um SVG artesanal de Granny Square (Quadradinho da Vovó) com voltas concêntricas
  function gerarSvgGrannySquare(fios) {
    const n = fios.length;
    const totalVoltas = Math.max(4, n);
    const coresVoltas = [];
    for (let i = 0; i < totalVoltas; i++) {
      coresVoltas.push(obterCorRealFio(fios[i % n]));
    }

    const tamanho = 320;
    const centro = tamanho / 2;
    const camadas = [];

    // Desenha de fora para dentro (camada externa = última cor; miolo = primeira cor)
    const margemExt = 16;
    const passo = (centro - margemExt - 24) / totalVoltas;

    for (let v = totalVoltas - 1; v >= 0; v--) {
      const cor = coresVoltas[v];
      const contraste = obterCorTextoContraste(cor);
      const meiaLargura = 24 + (v + 1) * passo;
      const x = centro - meiaLargura;
      const y = centro - meiaLargura;
      const w = meiaLargura * 2;
      const rx = v === 0 ? 18 : 14;
      const blocosPorLado = v + 2;

      camadas.push(`
        <rect
          x="${x.toFixed(1)}" y="${y.toFixed(1)}"
          width="${w.toFixed(1)}" height="${w.toFixed(1)}"
          rx="${rx}" ry="${rx}"
          fill="${cor}"
          stroke="rgba(12, 16, 30, 0.28)"
          stroke-width="2"
        />
      `);

      // Pontos estilizados (clusters de 3 pontos altos) ao longo da borda da carreira
      const espacamento = (w - 22) / blocosPorLado;
      const offsetBorda = Math.max(5.5, passo * 0.48);
      for (let b = 0; b < blocosPorLado; b++) {
        const pos = x + 11 + espacamento * (b + 0.5);
        const rPonto = Math.min(4.2, Math.max(2.3, passo * 0.16));
        const op = contraste === "#161B2E" ? "0.18" : "0.24";
        // Topo e base
        camadas.push(
          `<circle cx="${pos.toFixed(1)}" cy="${(y + offsetBorda).toFixed(1)}" r="${rPonto.toFixed(1)}" fill="${contraste}" opacity="${op}" />`,
          `<circle cx="${pos.toFixed(1)}" cy="${(y + w - offsetBorda).toFixed(1)}" r="${rPonto.toFixed(1)}" fill="${contraste}" opacity="${op}" />`,
          // Esquerda e direita
          `<circle cx="${(x + offsetBorda).toFixed(1)}" cy="${pos.toFixed(1)}" r="${rPonto.toFixed(1)}" fill="${contraste}" opacity="${op}" />`,
          `<circle cx="${(x + w - offsetBorda).toFixed(1)}" cy="${pos.toFixed(1)}" r="${rPonto.toFixed(1)}" fill="${contraste}" opacity="${op}" />`
        );
      }
    }

    // Miolo mágico central
    const corMiolo = coresVoltas[0];
    const contrasteMiolo = obterCorTextoContraste(corMiolo);
    camadas.push(`
      <circle cx="${centro}" cy="${centro}" r="16" fill="${corMiolo}" stroke="${contrasteMiolo}" stroke-opacity="0.35" stroke-width="2" stroke-dasharray="4 3" />
      <circle cx="${centro}" cy="${centro}" r="5" fill="${contrasteMiolo}" opacity="0.28" />
    `);

    return `
      <svg viewBox="0 0 ${tamanho} ${tamanho}" class="granny-square-svg" role="img" aria-label="Pré-visualização em Quadradinho da Vovó (Granny Square)">
        ${camadas.join("")}
      </svg>
    `;
  }

  function renderizarSimulador() {
    const selecionados = obterFiosSelecionadosSimulador();
    const palco = document.getElementById("simulador-preview-palco");
    const listaSel = document.getElementById("simulador-lista-selecionados");
    const gradeEst = document.getElementById("simulador-grade-estoque");
    const qtdAtualEl = document.getElementById("sim-qtd-atual");
    const alertaTex = document.getElementById("simulador-alerta-tex");
    const espessuraWrap = document.getElementById("sim-espessura-wrap");

    if (qtdAtualEl) qtdAtualEl.textContent = String(selecionados.length);
    if (espessuraWrap) {
      espessuraWrap.style.display = modoSimulador === "listras" ? "flex" : "none";
    }

    // Atualiza estado das abas de modo
    document.querySelectorAll(".btn-sim-modo[data-sim-modo]").forEach((btn) => {
      const ativo = btn.dataset.simModo === modoSimulador;
      btn.classList.toggle("ativo", ativo);
      btn.setAttribute("aria-selected", String(ativo));
    });

    // Alerta inteligente de diferença de TEX
    if (alertaTex) {
      const texVals = selecionados.map((f) => Number(f.tex)).filter((t) => t > 0);
      if (texVals.length >= 2) {
        const minT = Math.min(...texVals);
        const maxT = Math.max(...texVals);
        if (maxT - minT >= 200) {
          alertaTex.style.display = "flex";
          alertaTex.textContent = `⚠️ Diferença de espessura (TEX) entre os fios escolhidos: de ${minT} até ${maxT}. Considere trabalhar com fio duplo nos mais finos.`;
        } else {
          alertaTex.style.display = "none";
        }
      } else {
        alertaTex.style.display = "none";
      }
    }

    // Renderização do Palco de Preview
    if (palco) {
      const svgPaletaVazia = `
        <span class="svg-vazio-artesanal compacto" aria-hidden="true">
          <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="22" cy="36" r="11"></circle>
            <circle cx="42" cy="36" r="11"></circle>
            <circle cx="32" cy="21" r="10"></circle>
            <path d="M14 48c9 5 27 5 36 0" stroke-dasharray="3 3"></path>
          </svg>
        </span>
      `;
      if (deps.getFiosCache().length < 2) {
        palco.innerHTML = `
          <div class="sim-palco-vazio">
            ${svgPaletaVazia}
            <p>Cadastre pelo menos <strong>2 fios</strong> no seu inventário para testar combinações de cores.</p>
          </div>
        `;
      } else if (selecionados.length < 2) {
        palco.innerHTML = `
          <div class="sim-palco-vazio">
            ${svgPaletaVazia}
            <p>Selecione pelo menos <strong>2 fios</strong> abaixo (até 5) ou clique em <strong>✨ Harmonia</strong> para gerar uma paleta automática.</p>
          </div>
        `;
      } else if (modoSimulador === "listras") {
        const repeticoes = espessuraListra === "fina" ? 3 : espessuraListra === "larga" ? 1 : 2;
        const faixasHtml = [];
        for (let r = 0; r < repeticoes; r++) {
          selecionados.forEach((f) => {
            const hex = obterCorRealFio(f);
            const txt = obterCorTextoContraste(hex);
            faixasHtml.push(`
              <div class="sim-listra-faixa esp-${espessuraListra}" style="background-color: ${hex}; color: ${txt};" title="${escapeHtml(f.nome)} — ${escapeHtml(f.cor_nome)}">
                <span class="sim-listra-trama" aria-hidden="true"></span>
                ${r === 0 ? `<span class="sim-listra-rotulo">${escapeHtml(f.cor_nome || f.nome)}</span>` : ""}
              </div>
            `);
          });
        }
        palco.innerHTML = `<div class="sim-preview-listras">${faixasHtml.join("")}</div>`;
      } else if (modoSimulador === "granny") {
        const legendaVoltas = selecionados
          .map((f, i) => {
            const hex = obterCorRealFio(f);
            const papel = i === 0 ? "Miolo (1ª volta)" : i === selecionados.length - 1 ? `Borda (${i + 1}ª volta)` : `${i + 1}ª volta`;
            return `
              <div class="sim-granny-legenda-item">
                <span class="sim-legenda-bolinha" style="background-color: ${hex};"></span>
                <div>
                  <strong>${papel}</strong>
                  <span>${escapeHtml(f.nome)} — ${escapeHtml(f.cor_nome)}</span>
                </div>
              </div>
            `;
          })
          .join("");

        palco.innerHTML = `
          <div class="sim-preview-granny">
            <div class="sim-granny-quadro">
              ${gerarSvgGrannySquare(selecionados)}
            </div>
            <div class="sim-granny-legenda">
              ${legendaVoltas}
            </div>
          </div>
        `;
      } else {
        // Modo Pantone / Coolors (colunas verticais lado a lado)
        const colunasHtml = selecionados
          .map((f) => {
            const hex = obterCorRealFio(f);
            const txt = obterCorTextoContraste(hex);
            const qtd = Number(f.quantidade) || 0;
            return `
              <div class="sim-pantone-coluna" style="background-color: ${hex}; color: ${txt};">
                <div class="sim-pantone-topo">
                  <span class="sim-pantone-hex">${escapeHtml(f.cor_codigo ? `#${f.cor_codigo}` : hex)}</span>
                  ${qtd <= 0 ? `<span class="sim-pantone-alerta-qtd">Zerado</span>` : ""}
                </div>
                <div class="sim-pantone-base">
                  <strong class="sim-pantone-cor-nome">${escapeHtml(f.cor_nome || "Cor")}</strong>
                  <span class="sim-pantone-fio-nome">${escapeHtml(f.nome || "")}</span>
                  <span class="sim-pantone-meta">${f.tex ? `TEX ${f.tex} • ` : ""}${formatarQuantidade(qtd)} nov.</span>
                </div>
              </div>
            `;
          })
          .join("");
        palco.innerHTML = `<div class="sim-preview-pantone">${colunasHtml}</div>`;
      }
    }

    // Lista de fios selecionados (com reordenação ← → e remover)
    if (listaSel) {
      if (selecionados.length === 0) {
        listaSel.innerHTML = `<span class="sim-hint-vazio">Nenhum fio selecionado ainda.</span>`;
      } else {
        listaSel.innerHTML = "";
        selecionados.forEach((f, idx) => {
          const cor = obterCorRealFio(f);
          const chip = document.createElement("div");
          chip.className = "sim-chip-selecionado";
          chip.innerHTML = `
            <span class="sim-chip-bolinha" style="background-color: ${cor};"></span>
            <div class="sim-chip-textos">
              <strong>${escapeHtml(f.cor_nome || "Cor")}</strong>
              <span>${escapeHtml(f.nome || "")}</span>
            </div>
            <div class="sim-chip-controles">
              <button type="button" class="btn-sim-mover" data-dir="-1" title="Mover para esquerda" ${idx === 0 ? "disabled" : ""}>‹</button>
              <button type="button" class="btn-sim-mover" data-dir="1" title="Mover para direita" ${idx === selecionados.length - 1 ? "disabled" : ""}>›</button>
              <button type="button" class="btn-sim-remover" title="Remover da paleta">×</button>
            </div>
          `;
          chip.querySelectorAll(".btn-sim-mover").forEach((b) => {
            b.addEventListener("click", () => moverCorSimulador(idx, Number(b.dataset.dir)));
          });
          chip.querySelector(".btn-sim-remover")?.addEventListener("click", () => alternarSelecaoSimulador(f.id));
          listaSel.appendChild(chip);
        });
      }
    }

    // Grade rápida do estoque para adicionar/remover
    if (gradeEst) {
      const setSel = new Set(idsSimulador.map(Number));
      gradeEst.innerHTML = "";
      if (deps.getFiosCache().length === 0) {
        gradeEst.innerHTML = `<span class="sim-hint-vazio">Seu inventário está vazio.</span>`;
      } else {
        deps.getFiosCache().forEach((f) => {
          const cor = obterCorRealFio(f);
          const ativo = setSel.has(Number(f.id));
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `sim-item-estoque${ativo ? " ativo" : ""}`;
          btn.setAttribute("aria-pressed", String(ativo));
          btn.innerHTML = `
            <span class="sim-est-swatch" style="background-color: ${cor};"></span>
            <div class="sim-est-info">
              <strong>${escapeHtml(f.cor_nome || "Cor")}</strong>
              <span>${escapeHtml(f.nome || "")} • ${formatarQuantidade(f.quantidade)} nov.</span>
            </div>
            <span class="sim-est-check">${ativo ? "✓" : "+"}</span>
          `;
          btn.addEventListener("click", () => alternarSelecaoSimulador(f.id));
          gradeEst.appendChild(btn);
        });
      }
    }
  }

  function copiarListaSimulador() {
    const selecionados = obterFiosSelecionadosSimulador();
    if (selecionados.length === 0) return;

    const linhas = [
      "🎨 Combinação de Fios — Ponto & Trama",
      ...selecionados.map((f, i) => {
        const hex = obterCorRealFio(f);
        const cod = f.cor_codigo ? ` (Cód. ${f.cor_codigo})` : "";
        const tex = f.tex ? ` | TEX ${f.tex}` : "";
        const lote = f.lote ? ` | Lote ${f.lote}` : "";
        return `${i + 1}. ${f.nome} (${f.marca}) — ${f.cor_nome}${cod} [${hex}]${tex}${lote} — Estoque: ${formatarQuantidade(f.quantidade)} nov.`;
      })
    ];

    const texto = linhas.join("\n");
    const btn = document.getElementById("btn-sim-copiar-lista");
    navigator.clipboard
      .writeText(texto)
      .then(() => {
        if (btn) {
          const orig = btn.textContent;
          btn.textContent = "✓ Lista Copiada!";
          setTimeout(() => {
            btn.textContent = orig;
          }, 2000);
        }
      })
      .catch(() => {
        alert(texto);
      });
  }

  // Exporta a combinação atual (Listras, Granny Square ou Pantone) como imagem PNG
  function exportarPaletaPNG() {
    const selecionados = obterFiosSelecionadosSimulador();
    if (selecionados.length < 2) {
      alert("Selecione pelo menos 2 fios para exportar a imagem da combinação.");
      return;
    }

    const W = 1080;
    const H = 740;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    // Fundo creme elegante
    ctx.fillStyle = "#111C42";
    ctx.fillRect(0, 0, W, H);

    // Título
    ctx.fillStyle = "#FCF1D0";
    ctx.font = "bold 28px sans-serif";
    ctx.fillText("Ponto & Trama — Combinação de Cores", 48, 56);
    ctx.fillStyle = "rgba(252, 241, 208, 0.72)";
    ctx.font = "16px sans-serif";
    const subModo =
      modoSimulador === "granny"
        ? "Prévia em Granny Square (Quadradinho da Vovó)"
        : modoSimulador === "pantone"
          ? "Paleta Pantone / Amostras lado a lado"
          : "Prévia em Listras";
    ctx.fillText(subModo, 48, 84);

    // Área do Preview (y: 108 até 540)
    const px = 48;
    const py = 108;
    const pw = W - 96;
    const ph = 420;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 18);
    ctx.clip();

    if (modoSimulador === "pantone") {
      const colW = pw / selecionados.length;
      selecionados.forEach((f, idx) => {
        const hex = obterCorRealFio(f);
        const txt = obterCorTextoContraste(hex);
        const cx = px + idx * colW;
        ctx.fillStyle = hex;
        ctx.fillRect(cx, py, colW + 1, ph);
        ctx.fillStyle = txt;
        ctx.font = "bold 20px sans-serif";
        ctx.fillText(f.cor_nome || "Cor", cx + 18, py + ph - 52);
        ctx.font = "15px monospace";
        ctx.fillText(f.cor_codigo ? `#${f.cor_codigo}` : hex, cx + 18, py + ph - 24);
      });
    } else if (modoSimulador === "granny") {
      ctx.fillStyle = "#0A1230";
      ctx.fillRect(px, py, pw, ph);
      const totalVoltas = Math.max(4, selecionados.length);
      const cx = px + pw / 2;
      const cy = py + ph / 2;
      const maxMeia = 186;
      const passo = (maxMeia - 26) / totalVoltas;
      for (let v = totalVoltas - 1; v >= 0; v--) {
        const cor = obterCorRealFio(selecionados[v % selecionados.length]);
        const meia = 26 + (v + 1) * passo;
        ctx.fillStyle = cor;
        ctx.beginPath();
        ctx.roundRect(cx - meia, cy - meia, meia * 2, meia * 2, 16);
        ctx.fill();
        ctx.strokeStyle = "rgba(10, 14, 30, 0.28)";
        ctx.lineWidth = 3;
        ctx.stroke();
      }
    } else {
      const reps = espessuraListra === "fina" ? 3 : espessuraListra === "larga" ? 1 : 2;
      const totalFaixas = selecionados.length * reps;
      const fh = ph / totalFaixas;
      let idxFaixa = 0;
      for (let r = 0; r < reps; r++) {
        selecionados.forEach((f) => {
          const hex = obterCorRealFio(f);
          ctx.fillStyle = hex;
          ctx.fillRect(px, py + idxFaixa * fh, pw, fh + 1);
          idxFaixa++;
        });
      }
    }
    ctx.restore();

    // Legenda inferior dos fios
    const ly = 562;
    const itemW = pw / selecionados.length;
    selecionados.forEach((f, idx) => {
      const hex = obterCorRealFio(f);
      const ix = px + idx * itemW;

      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.arc(ix + 16, ly + 22, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.4)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#FCF1D0";
      ctx.font = "bold 16px sans-serif";
      const corCurta = (f.cor_nome || "Cor").slice(0, 18);
      ctx.fillText(corCurta, ix + 38, ly + 19);

      ctx.fillStyle = "rgba(252, 241, 208, 0.72)";
      ctx.font = "13px sans-serif";
      const linhaCurta = `${f.nome || ""} ${f.cor_codigo ? `#${f.cor_codigo}` : ""}`.trim().slice(0, 22);
      ctx.fillText(linhaCurta, ix + 38, ly + 40);

      ctx.fillStyle = "rgba(252, 241, 208, 0.55)";
      ctx.font = "12px monospace";
      ctx.fillText(`${hex} • ${formatarQuantidade(f.quantidade)} nov.`, ix + 38, ly + 60);
    });

    const dataUrl = canvas.toDataURL("image/png");
    const nomeArquivo = `ponto-e-trama-paleta-${new Date().toISOString().slice(0, 10)}.png`;
    if (
      typeof window !== "undefined" &&
      window.PontoETramaAndroid &&
      typeof window.PontoETramaAndroid.salvarArquivoBase64 === "function"
    ) {
      const base64 = dataUrl.split(",")[1] || "";
      window.PontoETramaAndroid.salvarArquivoBase64(nomeArquivo, "image/png", base64);
      return;
    }
    const link = document.createElement("a");
    link.href = dataUrl;
    link.download = nomeArquivo;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }


    function vincularEventosPantoneSimulador() {
      document.getElementById("btn-modo-pantone")?.addEventListener("click", () => aplicarModoVisualizacao("pantone"));
      document.getElementById("btn-modo-compacto")?.addEventListener("click", () => aplicarModoVisualizacao("compacto"));

      document.getElementById("btn-abrir-simulador-cores")?.addEventListener("click", abrirSimuladorCores);
      document.getElementById("btn-dock-abrir-sim")?.addEventListener("click", abrirSimuladorCores);
      document.getElementById("btn-dock-limpar-sim")?.addEventListener("click", () => {
        idsSimulador = [];
        sincronizarBotoesSelecaoCards();
        atualizarDockSimulador();
      });

      document.getElementById("btn-fechar-simulador-cores")?.addEventListener("click", fecharSimuladorCores);
      const modalSim = document.getElementById("modal-simulador-cores");
      if (modalSim) {
        modalSim.addEventListener("click", (e) => {
          if (e.target === modalSim) fecharSimuladorCores();
        });
      }

      document.querySelectorAll(".btn-sim-modo[data-sim-modo]").forEach((btn) => {
        btn.addEventListener("click", () => {
          modoSimulador = btn.dataset.simModo || "listras";
          renderizarSimulador();
        });
      });

      document.getElementById("sim-espessura-listra")?.addEventListener("change", (e) => {
        espessuraListra = e.target.value || "media";
        renderizarSimulador();
      });

      document.getElementById("btn-sim-harmonia")?.addEventListener("click", () => sugerirHarmoniaEstoque(true));
      document.getElementById("btn-sim-embaralhar")?.addEventListener("click", girarCoresSimulador);
      document.getElementById("btn-sim-inverter")?.addEventListener("click", inverterCoresSimulador);
      document.getElementById("btn-sim-limpar-todos")?.addEventListener("click", () => {
        idsSimulador = [];
        sincronizarBotoesSelecaoCards();
        atualizarDockSimulador();
        renderizarSimulador();
      });
      document.getElementById("btn-sim-copiar-lista")?.addEventListener("click", copiarListaSimulador);
      document.getElementById("btn-sim-baixar-png")?.addEventListener("click", exportarPaletaPNG);
    }

    return {
      estaSelecionadoSimulador,
      removerDoSimulador,
      aplicarModoVisualizacao,
      renderizarPaletaCromatica,
      alternarSelecaoSimulador,
      sincronizarBotoesSelecaoCards,
      atualizarDockSimulador,
      abrirSimuladorCores,
      fecharSimuladorCores,
      vincularEventosPantoneSimulador
    };
  }

  return {
    FAMILIAS_CORES,
    SUGESTOES_CORES_RAPIDAS,
    normalizarHex,
    inferirCorHexDoNome,
    obterCorRealFio,
    classificarFamiliaCor,
    obterCorTextoContraste,
    extrairCorDominanteDaImagem,
    criarControladorPantoneSimulador
  };
})();
if (typeof window !== "undefined") {
  window.FiosCoresSimulador = FiosCoresSimulador;
}
