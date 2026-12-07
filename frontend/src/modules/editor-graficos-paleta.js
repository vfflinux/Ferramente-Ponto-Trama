// ==========================================================================
// PONTO & TRAMA — EDITOR DE GRÁFICOS: GESTÃO DE PALETA, CORES & EXPORTAÇÃO
// Extraído de editor-graficos.js para modularidade sem regressão.
// ==========================================================================

const EditorGraficosPaleta = (() => {
  const SIMBOLOS_PADRAO = ["", "●", "▲", "■", "★", "×", "◆", "✚", "○", "△", "□", "◇", "A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "M", "N", "P", "R", "S", "T", "V", "W", "X", "Z"];

  const CORES_TEXTO_MAPA = {
    branco: "#ffffff", cru: "#f5efe0", creme: "#fcf1d0", bege: "#d9c2a3",
    preto: "#1c1c1c", cinza: "#808080", chumbo: "#4a4a4a", prata: "#c0c0c0",
    vermelho: "#c83232", vinho: "#6e1d2b", bordo: "#7a1f32", rosa: "#e87ea1",
    pink: "#d93878", salmao: "#f28f79", coral: "#ef6c57", laranja: "#e67e22",
    amarelo: "#f1c40f", mostarda: "#cfa024", dourado: "#d4af37",
    verde: "#2e8b57", musgo: "#556b2f", menta: "#7fd4b8", oliva: "#6b7b38",
    azul: "#2b59c3", marinho: "#16264d", turquesa: "#2aa8b8", celeste: "#74b9ff",
    roxo: "#6c3483", lilas: "#b388eb", violeta: "#7d3c98",
    marrom: "#6e473b", caramelo: "#b0723b", cafe: "#4a2c2a", chocolate: "#5c3317"
  };


  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function escapeHtml(txt) {
    return typeof BancoDadosPT !== "undefined"
      ? BancoDadosPT.escapeHtml(txt)
      : String(txt ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function hexParaRgb(hex) {
    const clean = String(hex || "#ffffff").replace("#", "").trim();
    const full = clean.length === 3 ? clean.split("").map((c) => c + c).join("") : clean.padEnd(6, "0").slice(0, 6);
    const num = parseInt(full, 16);
    if (Number.isNaN(num)) return [255, 255, 255];
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
  }

  function rgbParaHex(r, g, b) {
    const h = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, "0");
    return `#${h(r)}${h(g)}${h(b)}`;
  }

  function corContrasteTexto(hex) {
    const [r, g, b] = hexParaRgb(hex);
    const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    return lum > 0.56 ? "#0e172a" : "#ffffff";
  }

  function distanciaPerceptualRgb(rgbA, rgbB) {
    const dr = rgbA[0] - rgbB[0];
    const dg = rgbA[1] - rgbB[1];
    const db = rgbA[2] - rgbB[2];
    const rMean = (rgbA[0] + rgbB[0]) / 2;
    return Math.sqrt((((512 + rMean) * dr * dr) >> 8) + 4 * dg * dg + (((767 - rMean) * db * db) >> 8));
  }

  function inferirHexFio(fio) {
    if (!fio) return null;
    const cod = String(fio.cor_codigo || "").trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(cod)) return cod.startsWith("#") ? cod.toLowerCase() : `#${cod.toLowerCase()}`;
    if (/^#?[0-9a-fA-F]{3}$/.test(cod)) {
      const c = cod.replace("#", "");
      return `#${c[0]}${c[0]}${c[1]}${c[1]}${c[2]}${c[2]}`.toLowerCase();
    }
    const nomeCor = `${fio.cor_nome || ""} ${fio.nome || ""}`.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    for (const [palavra, hex] of Object.entries(CORES_TEXTO_MAPA)) {
      if (nomeCor.includes(palavra)) return hex;
    }
    return null;
  }


  function criarControladorPaletaExport(deps) {
    let fiosInventarioCache = [];
    const {
      estado,
      mostrarToast,
      selecionarFerramenta,
      empilharHistorico,
      atualizarTudoAposEdicao,
      gerarBlocosCarreira,
      yParaCarreira
    } = deps;

    function obterFiosCache() {
      return fiosInventarioCache;
    }

    function sugerirFioMaisProximo(hexAlvo) {
      if (!fiosInventarioCache.length) return null;
      const rgbAlvo = hexParaRgb(hexAlvo);
      let melhor = null;
      let menorDist = Infinity;
      for (const fio of fiosInventarioCache) {
        const hexFio = inferirHexFio(fio);
        if (!hexFio) continue;
        const d = distanciaPerceptualRgb(rgbAlvo, hexParaRgb(hexFio));
        if (d < menorDist) {
          menorDist = d;
          melhor = { fio, hexFio, distancia: d };
        }
      }
      return melhor && melhor.distancia < 160 ? melhor : null;
    }

  async function carregarFiosInventario() {
    if (typeof BancoDadosPT === "undefined") return;
    try {
      fiosInventarioCache = (await BancoDadosPT.obterTodos("fios")) || [];
    } catch {
      fiosInventarioCache = [];
    }
  }

  function contarPontosPorCor() {
    const cont = new Int32Array(estado.paleta.length);
    for (let i = 0; i < estado.celulas.length; i++) {
      const idx = estado.celulas[i];
      if (idx < cont.length) cont[idx]++;
    }
    return cont;
  }

  function renderizarPaletaUI() {
    const lista = document.getElementById("graf-lista-paleta");
    const resumo = document.getElementById("graf-total-pontos-resumo");
    const dimBadge = document.getElementById("graf-dim-badge");
    if (dimBadge) dimBadge.textContent = `${estado.largura} × ${estado.altura}`;
    if (resumo) resumo.textContent = `${(estado.largura * estado.altura).toLocaleString("pt-BR")} pts`;
    if (!lista) return;

    const contagens = contarPontosPorCor();
    lista.innerHTML = "";
    const frag = document.createDocumentFragment();

    estado.paleta.forEach((cor, idx) => {
      const item = document.createElement("div");
      item.className = `graf-item-paleta${idx === estado.corAtivaIdx ? " ativa" : ""}`;
      const qtd = contagens[idx] || 0;

      // RN03: verifica se fio vinculado ainda existe; se foi removido, preserva nome/hex em cache
      const fioExiste = cor.fio_id ? fiosInventarioCache.some((f) => Number(f.id) === Number(cor.fio_id)) : false;
      let subLinha = idx === 0 ? "Cor de fundo" : cor.hex.toUpperCase();
      if (cor.fio_id) {
        const infoFio = [cor.fio_marca, cor.fio_cor_codigo ? `Cód. ${cor.fio_cor_codigo}` : ""].filter(Boolean).join(" · ");
        subLinha = fioExiste
          ? `🧶 ${infoFio || "Fio do estoque"}`
          : `🧶 ${infoFio || "Fio"} (em cache)`;
      }

      item.innerHTML = `
        <button type="button" class="graf-swatch-btn" style="background:${escapeHtml(cor.hex)};color:${corContrasteTexto(cor.hex)}" title="Selecionar cor ${escapeHtml(cor.nome)}">
          ${escapeHtml(cor.simbolo || "")}
        </button>
        <div class="graf-paleta-info">
          <strong>${escapeHtml(cor.nome)}</strong>
          <span>${escapeHtml(subLinha)}</span>
        </div>
        <span class="graf-paleta-qtd" title="Total de pontos desta cor">${qtd}</span>
        <button type="button" class="btn-graf-edit-cor" title="Editar cor, símbolo ou vincular fio">✎</button>
      `;

      item.addEventListener("click", (e) => {
        if (e.target.closest(".btn-graf-edit-cor")) return;
        estado.corAtivaIdx = idx;
        if (estado.ferramenta === "borracha" || estado.ferramenta === "pan" || estado.ferramenta === "contagotas") {
          selecionarFerramenta("pincel");
        }
        renderizarPaletaUI();
      });

      item.querySelector(".btn-graf-edit-cor")?.addEventListener("click", (e) => {
        e.stopPropagation();
        abrirModalEditarCor(idx);
      });

      frag.appendChild(item);
    });

    lista.appendChild(frag);
  }

  async function abrirModalEditarCor(idx = -1, focarFio = false) {
    await carregarFiosInventario();
    const modal = document.getElementById("modal-graf-editar-cor");
    const selFio = document.getElementById("select-graf-fio-inv");
    const inpIdx = document.getElementById("graf-cor-edit-idx");
    const inpPicker = document.getElementById("input-graf-cor-picker");
    const inpHex = document.getElementById("input-graf-cor-hex");
    const inpSim = document.getElementById("input-graf-cor-simbolo");
    const inpNome = document.getElementById("input-graf-cor-nome");
    const btnRem = document.getElementById("btn-graf-remover-cor");
    if (!modal || !selFio) return;

    selFio.innerHTML = `<option value="">Cor manual (sem vínculo de estoque)</option>`;
    fiosInventarioCache.forEach((f) => {
      const opt = document.createElement("option");
      opt.value = String(f.id);
      opt.textContent = `${f.nome} — ${f.cor_nome || "Sem cor"} (${f.marca || "Sem marca"})${f.cor_codigo ? ` [${f.cor_codigo}]` : ""}`;
      selFio.appendChild(opt);
    });

    const editando = idx >= 0 && idx < estado.paleta.length;
    inpIdx.value = editando ? String(idx) : "-1";
    const cor = editando
      ? estado.paleta[idx]
      : {
          hex: "#3b82f6",
          nome: `Cor ${estado.paleta.length}`,
          simbolo: SIMBOLOS_PADRAO[estado.paleta.length % SIMBOLOS_PADRAO.length] || "•",
          fio_id: null
        };

    inpPicker.value = cor.hex;
    inpHex.value = cor.hex;
    inpSim.value = cor.simbolo || "";
    inpNome.value = cor.nome || "";
    selFio.value = cor.fio_id ? String(cor.fio_id) : "";
    if (btnRem) btnRem.style.display = editando && idx > 0 ? "inline-flex" : "none";

    modal.style.display = "flex";
    if (focarFio) selFio.focus();
  }

  function salvarEdicaoCorModal() {
    const idx = parseInt(document.getElementById("graf-cor-edit-idx")?.value, 10);
    const hexRaw = (document.getElementById("input-graf-cor-hex")?.value || "#1b2e5a").trim();
    const hex = /^#[0-9a-fA-F]{6}$/.test(hexRaw) ? hexRaw.toLowerCase() : (document.getElementById("input-graf-cor-picker")?.value || "#1b2e5a");
    const nome = (document.getElementById("input-graf-cor-nome")?.value || "").trim() || hex.toUpperCase();
    const simbolo = (document.getElementById("input-graf-cor-simbolo")?.value || "").trim().slice(0, 2);
    const fioIdStr = document.getElementById("select-graf-fio-inv")?.value || "";
    const fio = fioIdStr ? fiosInventarioCache.find((f) => String(f.id) === fioIdStr) : null;

    empilharHistorico();
    const novoObj = {
      hex,
      nome,
      simbolo,
      fio_id: fio ? fio.id : null,
      fio_marca: fio ? fio.marca || "" : "",
      fio_cor_codigo: fio ? fio.cor_codigo || "" : ""
    };

    if (idx >= 0 && idx < estado.paleta.length) {
      estado.paleta[idx] = novoObj; // RF14: substituição global instantânea!
      estado.corAtivaIdx = idx;
      mostrarToast(`🎨 Cor "${nome}" atualizada em toda a grade!`);
    } else {
      if (estado.paleta.length >= 64) {
        mostrarToast("Limite de 64 cores atingido.");
        return;
      }
      estado.paleta.push(novoObj);
      estado.corAtivaIdx = estado.paleta.length - 1;
      mostrarToast(`✓ Cor "${nome}" adicionada à paleta!`);
    }

    document.getElementById("modal-graf-editar-cor").style.display = "none";
    atualizarTudoAposEdicao();
  }

  function removerCorAtualModal() {
    const idx = parseInt(document.getElementById("graf-cor-edit-idx")?.value, 10);
    if (!(idx > 0 && idx < estado.paleta.length)) return;
    empilharHistorico();
    for (let i = 0; i < estado.celulas.length; i++) {
      if (estado.celulas[i] === idx) estado.celulas[i] = 0;
      else if (estado.celulas[i] > idx) estado.celulas[i]--;
    }
    estado.paleta.splice(idx, 1);
    estado.corAtivaIdx = clamp(estado.corAtivaIdx, 0, estado.paleta.length - 1);
    document.getElementById("modal-graf-editar-cor").style.display = "none";
    atualizarTudoAposEdicao();
    mostrarToast("Cor removida da paleta (células retornaram ao fundo).");
  }


  function puxarProporcaoDaAmostra() {
    let pts = 0;
    let carr = 0;
    if (typeof CalculadoraAmostra !== "undefined" && typeof CalculadoraAmostra.obterDadosAmostraAtual === "function") {
      const am = CalculadoraAmostra.obterDadosAmostraAtual();
      if (am && am.pontos > 0 && am.carreiras > 0) {
        pts = am.pontos;
        carr = am.carreiras;
      }
    }
    if (!(pts > 0 && carr > 0) && typeof ProjetoContexto !== "undefined") {
      const p = ProjetoContexto.obterProjetoAtivo();
      if (p?.amostra?.pontos > 0 && p?.amostra?.carreiras > 0) {
        pts = Number(p.amostra.pontos);
        carr = Number(p.amostra.carreiras);
      }
    }
    if (!(pts > 0 && carr > 0)) {
      mostrarToast("Preencha pontos e carreiras na Calculadora de Amostra primeiro.");
      return;
    }
    const sel = document.getElementById("select-graf-proporcao");
    const box = document.getElementById("graf-box-prop-custom");
    const inpW = document.getElementById("input-graf-prop-w");
    const inpH = document.getElementById("input-graf-prop-h");
    if (sel) sel.value = "custom";
    if (box) box.style.display = "grid";
    if (inpW) inpW.value = pts;
    if (inpH) inpH.value = carr;
    mostrarToast(`📐 Proporção puxada da amostra (${pts} pts × ${carr} carr)!`);
  }

  function enviarReceitaParaAnotacoes() {
    const cabecalho = `=== ${estado.nome} (${estado.largura} pts × ${estado.altura} carr — ${estado.tipoTrabalho === "circular" ? "Circular" : "Plano"} · ${estado.perfilMao === "canhoto" ? "Canhoto" : "Destro"}) ===`;
    const linhas = [cabecalho];
    for (let c = 1; c <= estado.altura; c++) {
      const { sentido, blocos } = gerarBlocosCarreira(c);
      const seq = blocos.map((b) => `${b.qtd} ${(estado.paleta[b.corIdx] || estado.paleta[0]).nome}`).join(", ");
      linhas.push(`Carr ${c} (${sentido.texto}): ${seq}`);
    }
    const textoCompleto = linhas.join("\n");
    document.getElementById("modal-graf-exportar").style.display = "none";

    const btnRec = document.querySelector('.barraLateral .botaoFerramenta[data-ferramenta="receitas"]');
    if (btnRec) btnRec.click();
    setTimeout(() => {
      if (typeof LeitorReceitas !== "undefined" && typeof LeitorReceitas.definirTexto === "function") {
        const atual = (document.getElementById("input-receita-texto-global")?.value || "").trim();
        LeitorReceitas.definirTexto(atual ? `${atual}\n\n${textoCompleto}` : textoCompleto);
      }
      mostrarToast("📝 Receita carreira por carreira enviada para Receitas e Anotações!");
    }, 80);
  }

  function gerarCanvasExportacao({ incluirGrade, incluirNumeros, incluirSimbolos, incluirLegenda }) {
    const cellBase = estado.largura > 100 || estado.altura > 100 ? 14 : 24;
    const cw = Math.round(cellBase * estado.proporcaoCelula);
    const ch = cellBase;
    const padL = incluirNumeros ? 44 : 16;
    const padR = 20;
    const padT = 24;
    const padB = incluirNumeros ? 38 : 18;
    const gridW = estado.largura * cw;
    const gridH = estado.altura * ch;

    const contagens = contarPontosPorCor();
    const coresUsadas = estado.paleta.map((c, i) => ({ ...c, idx: i, qtd: contagens[i] })).filter((c) => c.qtd > 0);
    const alturaLegenda = incluirLegenda ? 44 + Math.ceil(coresUsadas.length / 2) * 28 : 0;

    const canvas = document.createElement("canvas");
    canvas.width = padL + gridW + padR;
    canvas.height = padT + gridH + padB + alturaLegenda;
    const ctx = canvas.getContext("2d");

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Células
    for (let y = 0; y < estado.altura; y++) {
      for (let x = 0; x < estado.largura; x++) {
        const idx = estado.celulas[y * estado.largura + x] || 0;
        const pal = estado.paleta[idx] || estado.paleta[0];
        ctx.fillStyle = pal.hex;
        ctx.fillRect(padL + x * cw, padT + y * ch, cw, ch);

        if (incluirSimbolos && pal.simbolo) {
          ctx.fillStyle = corContrasteTexto(pal.hex);
          ctx.font = `700 ${Math.max(8, Math.floor(Math.min(cw, ch) * 0.55))}px sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(pal.simbolo, padL + x * cw + cw / 2, padT + y * ch + ch / 2 + 0.5);
        }
      }
    }

    if (incluirGrade) {
      ctx.strokeStyle = "rgba(22, 38, 77, 0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= estado.largura; x++) {
        ctx.moveTo(padL + x * cw + 0.5, padT);
        ctx.lineTo(padL + x * cw + 0.5, padT + gridH);
      }
      for (let y = 0; y <= estado.altura; y++) {
        ctx.moveTo(padL, padT + y * ch + 0.5);
        ctx.lineTo(padL + gridW, padT + y * ch + 0.5);
      }
      ctx.stroke();

      if (estado.divisoriaCada > 0) {
        const p = estado.divisoriaCada;
        ctx.strokeStyle = "#16264d";
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        for (let x = 0; x <= estado.largura; x += p) {
          ctx.moveTo(padL + x * cw + 0.5, padT);
          ctx.lineTo(padL + x * cw + 0.5, padT + gridH);
        }
        for (let c = 0; c <= estado.altura; c += p) {
          const y = estado.altura - c;
          ctx.moveTo(padL, padT + y * ch + 0.5);
          ctx.lineTo(padL + gridW, padT + y * ch + 0.5);
        }
        ctx.stroke();
      }
    }

    ctx.strokeStyle = "#16264d";
    ctx.lineWidth = 1.8;
    ctx.strokeRect(padL, padT, gridW, gridH);

    if (incluirNumeros) {
      ctx.fillStyle = "#16264d";
      ctx.font = "700 10px sans-serif";
      const passoY = ch < 16 ? 5 : 1;
      const passoX = cw < 16 ? 5 : 1;
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let y = 0; y < estado.altura; y++) {
        const carr = yParaCarreira(y);
        if (carr === 1 || carr === estado.altura || carr % passoY === 0) {
          ctx.fillText(String(carr), padL - 6, padT + y * ch + ch / 2);
        }
      }
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      for (let x = 0; x < estado.largura; x++) {
        const col = x + 1;
        if (col === 1 || col === estado.largura || col % passoX === 0) {
          ctx.fillText(String(col), padL + x * cw + cw / 2, padT + gridH + 6);
        }
      }
    }

    if (incluirLegenda && coresUsadas.length > 0) {
      const yBase = padT + gridH + padB + 8;
      ctx.fillStyle = "#16264d";
      ctx.font = "800 12px sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`Legenda — ${estado.nome} (${estado.largura} × ${estado.altura})`, padL, yBase);
      const colW = Math.max(180, (canvas.width - padL - padR) / 2);
      coresUsadas.forEach((c, i) => {
        const lx = padL + (i % 2) * colW;
        const ly = yBase + 24 + Math.floor(i / 2) * 26;
        ctx.fillStyle = c.hex;
        ctx.fillRect(lx, ly, 16, 16);
        ctx.strokeStyle = "#16264d";
        ctx.lineWidth = 1;
        ctx.strokeRect(lx, ly, 16, 16);
        if (incluirSimbolos && c.simbolo) {
          ctx.fillStyle = corContrasteTexto(c.hex);
          ctx.font = "700 10px sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(c.simbolo, lx + 8, ly + 8);
        }
        ctx.fillStyle = "#16264d";
        ctx.font = "600 11px sans-serif";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        const extra = c.fio_marca ? ` (${c.fio_marca})` : "";
        ctx.fillText(`${c.nome}${extra} — ${c.qtd} pts`, lx + 22, ly + 8);
      });
    }

    return canvas;
  }

  function exportarPng() {
    const opts = {
      incluirGrade: Boolean(document.getElementById("chk-exp-grade")?.checked),
      incluirNumeros: Boolean(document.getElementById("chk-exp-numeros")?.checked),
      incluirSimbolos: Boolean(document.getElementById("chk-exp-simbolos")?.checked),
      incluirLegenda: Boolean(document.getElementById("chk-exp-legenda")?.checked)
    };
    const canvas = gerarCanvasExportacao(opts);
    const dataUrl = canvas.toDataURL("image/png");
    const slug = (estado.nome || "grafico").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "grafico";
    const nomeArq = `ponto-e-trama-${slug}.png`;

    if (window.PontoETramaAndroid && typeof window.PontoETramaAndroid.salvarArquivoBase64 === "function") {
      const base64 = dataUrl.split(",")[1] || "";
      window.PontoETramaAndroid.salvarArquivoBase64(nomeArq, "image/png", base64);
      mostrarToast("🖼️ Gráfico PNG pronto para salvar!");
      return;
    }

    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = nomeArq;
    document.body.appendChild(a);
    a.click();
    a.remove();
    mostrarToast("🖼️ Gráfico PNG exportado!");
  }

  function exportarPdf() {
    const opts = {
      incluirGrade: Boolean(document.getElementById("chk-exp-grade")?.checked),
      incluirNumeros: Boolean(document.getElementById("chk-exp-numeros")?.checked),
      incluirSimbolos: Boolean(document.getElementById("chk-exp-simbolos")?.checked),
      incluirLegenda: Boolean(document.getElementById("chk-exp-legenda")?.checked),
      incluirReceita: Boolean(document.getElementById("chk-exp-receita")?.checked)
    };

    const imgDataUrl = gerarCanvasExportacao({ ...opts, incluirLegenda: false }).toDataURL("image/png");
    const contagens = contarPontosPorCor();
    const legendaHtml = opts.incluirLegenda
      ? `<h2>Legenda de Fios &amp; Cores</h2>
         <table><thead><tr><th>Cor</th><th>Símbolo</th><th>Fio / Nome</th><th>Detalhes</th><th>Pontos</th></tr></thead><tbody>
         ${estado.paleta
           .map((c, i) => ({ ...c, qtd: contagens[i] }))
           .filter((c) => c.qtd > 0)
           .map(
             (c) => `<tr>
               <td><span class="sw" style="background:${escapeHtml(c.hex)}"></span> ${escapeHtml(c.hex.toUpperCase())}</td>
               <td style="text-align:center;font-weight:700">${escapeHtml(c.simbolo || "—")}</td>
               <td><strong>${escapeHtml(c.nome)}</strong></td>
               <td>${escapeHtml([c.fio_marca, c.fio_cor_codigo].filter(Boolean).join(" · ") || "Cor manual")}</td>
               <td style="text-align:right;font-weight:700">${c.qtd} pts</td>
             </tr>`
           )
           .join("")}
         </tbody></table>`
      : "";

    let receitaHtml = "";
    if (opts.incluirReceita) {
      const linhas = [];
      for (let carr = 1; carr <= estado.altura; carr++) {
        const { sentido, blocos } = gerarBlocosCarreira(carr);
        const seq = blocos.map((b) => `${b.qtd} ${escapeHtml((estado.paleta[b.corIdx] || estado.paleta[0]).nome)}`).join(", ");
        linhas.push(`<li><strong>Carreira ${carr} (${sentido.texto}):</strong> ${seq}</li>`);
      }
      receitaHtml = `<h2>Receita Escrita Carreira por Carreira (${estado.tipoTrabalho === "circular" ? "Circular" : "Plano Ida e Volta"} · ${estado.perfilMao === "canhoto" ? "Canhoto" : "Destro"})</h2>
        <ol class="rec">${linhas.join("")}</ol>`;
    }

    const docHtml = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
      <title>${escapeHtml(estado.nome)} — Ponto &amp; Trama</title>
      <style>
        body { font-family: system-ui, -apple-system, sans-serif; color: #16264d; padding: 24px; max-width: 820px; margin: 0 auto; }
        h1 { font-size: 20px; margin: 0 0 4px 0; border-bottom: 2px solid #233b72; padding-bottom: 6px; }
        h2 { font-size: 15px; margin: 20px 0 8px 0; color: #233b72; }
        .meta { font-size: 12px; color: #4c5d82; margin-bottom: 14px; }
        .grafico-img { max-width: 100%; height: auto; border: 1px solid #cbd5e1; border-radius: 6px; display: block; margin: 0 auto; }
        table { width: 100%; border-collapse: collapse; font-size: 12px; }
        th, td { border: 1px solid #d5dbe7; padding: 6px 8px; }
        th { background: #f2ebdc; text-align: left; }
        .sw { display: inline-block; width: 14px; height: 14px; border: 1px solid #333; vertical-align: middle; margin-right: 4px; }
        .rec { font-size: 12px; line-height: 1.65; columns: 2; column-gap: 24px; padding-left: 20px; }
        @media print { body { padding: 0; } .rec { columns: 2; } }
      </style></head><body>
      <h1>${escapeHtml(estado.nome)}</h1>
      <div class="meta">${estado.largura} pontos × ${estado.altura} carreiras · Gerado offline pelo Ponto &amp; Trama</div>
      <img class="grafico-img" src="${imgDataUrl}" alt="Gráfico" />
      ${legendaHtml}
      ${receitaHtml}
      </body></html>`;

    if (typeof window.PontoETramaAndroid !== "undefined") {
      // No Android offline, copia a receita escrita completa ou baixa PNG
      const linhasTxt = [];
      for (let c = 1; c <= estado.altura; c++) {
        const { sentido, blocos } = gerarBlocosCarreira(c);
        linhasTxt.push(`Carreira ${c} (${sentido.texto}): ${blocos.map((b) => `${b.qtd} ${(estado.paleta[b.corIdx] || estado.paleta[0]).nome}`).join(", ")}`);
      }
      navigator.clipboard?.writeText(`${estado.nome} (${estado.largura}x${estado.altura})\n` + linhasTxt.join("\n")).catch(() => {});
      mostrarToast("📋 Receita carreira por carreira copiada (e use Baixar PNG para a imagem)!");
      return;
    }

    const emDesktop = Boolean(window.__PONTO_TRAMA_DESKTOP__);
    if (!emDesktop) {
      const win = window.open("", "_blank", "width=840,height=920");
      if (win) {
        win.document.write(docHtml + `<script>window.onload=function(){window.print();};<\/script>`);
        win.document.close();
        return;
      }
    }

    const iframe = document.createElement("iframe");
    iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;";
    document.body.appendChild(iframe);
    iframe.contentDocument.open();
    iframe.contentDocument.write(docHtml);
    iframe.contentDocument.close();
    setTimeout(() => {
      try {
        iframe.contentWindow.focus();
        iframe.contentWindow.print();
      } finally {
        setTimeout(() => iframe.remove(), 1800);
      }
    }, 150);
  }



    return {
      obterFiosCache,
      sugerirFioMaisProximo,
      carregarFiosInventario,
      contarPontosPorCor,
      renderizarPaletaUI,
      abrirModalEditarCor,
      salvarEdicaoCorModal,
      removerCorAtualModal,
      puxarProporcaoDaAmostra,
      enviarReceitaParaAnotacoes,
      gerarCanvasExportacao,
      exportarPng,
      exportarPdf
    };
  }

  return {
    SIMBOLOS_PADRAO,
    CORES_TEXTO_MAPA,
    hexParaRgb,
    rgbParaHex,
    corContrasteTexto,
    distanciaPerceptualRgb,
    inferirHexFio,
    criarControladorPaletaExport
  };
})();
if (typeof window !== "undefined") {
  window.EditorGraficosPaleta = EditorGraficosPaleta;
}
