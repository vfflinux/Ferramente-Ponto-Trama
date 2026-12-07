// ==========================================================================
// PONTO & TRAMA — GERENCIADOR DE PROJETOS: WORKSPACE COMPLETO DO PROJETO
// Extraído de gerenciador-projetos.js para modularidade sem regressão.
// ==========================================================================

const ProjetosWorkspace = (() => {
  function criarGerenciadorWorkspace(deps) {
    let projetoWorkspaceId = null;
    let contadorAtivoIdx = 0;
    let receitaModoEdicaoTexto = false;
    let cronometroRodando = false;
    let cronometroIntervalId = null;

    const {
      ctx,
      obterProjetoPorId,
      salvarProjeto,
      agendarSalvarWorkspace,
      aplicarFiltros,
      fecharTelinhaPasta,
      abrirDrawerForm,
      solicitarExclusao,
      executarRetirarProjeto,
      executarGuardarProjeto,
      verificarEOfertarBaixaEstoque,
      carregarDependenciasInventarios,
      fecharModalExclusao,
      fecharModalBaixaEstoque,
      calcularProgresso,
      formatarTempo,
      formatarDataBr,
      normalizarUrlSegura,
      abrirLinkExterno,
      formatarMoeda,
      escapeHtml,
      comprimirImagem,
      irParaFerramenta,
      mostrarToast
    } = deps;

    function obterWorkspaceId() {
      return projetoWorkspaceId;
    }

  function atualizarBotaoRetirarWorkspace(projeto) {
    const btn = document.getElementById("btn-ws-retirar");
    if (!btn || !projeto) return;
    const naBancada = ctx()?.obterProjetoAtivoId() !== null && Number(ctx()?.obterProjetoAtivoId()) === Number(projeto.id);
    btn.classList.toggle("ativo", naBancada);
    btn.title = naBancada
      ? "Guardar pasta de volta e deixar as ferramentas limpas"
      : "Colocar os arquivos deste projeto nas ferramentas";
    btn.innerHTML = naBancada
      ? `<span aria-hidden="true">📥</span><span>Guardar Pasta</span>`
      : `<span aria-hidden="true">📤</span><span>Retirar</span>`;
  }

  function abrirWorkspacePorId(id) {
    const p = obterProjetoPorId(id);
    if (!p) return;

    pararCronometro(false);
    projetoWorkspaceId = p.id;
    contadorAtivoIdx = 0;
    receitaModoEdicaoTexto = false;

    fecharTelinhaPasta();

    const dash = document.getElementById("projetos-visao-dashboard");
    const ws = document.getElementById("projetos-visao-workspace");
    if (dash) dash.style.display = "none";
    if (ws) ws.style.display = "flex";

    renderizarWorkspace(p);
  }

  function voltarParaDashboard() {
    pararCronometro(true);
    projetoWorkspaceId = null;
    const dash = document.getElementById("projetos-visao-dashboard");
    const ws = document.getElementById("projetos-visao-workspace");
    if (ws) ws.style.display = "none";
    if (dash) dash.style.display = "flex";
    aplicarFiltros(false);
  }

  function renderizarWorkspace(projeto) {
    if (!projeto) return;
    const metaStatus = ctx()?.METADADOS_STATUS[projeto.status] || { rotulo: "Na Fila", cor: "#7aa2f7" };
    const metaCat = ctx()?.METADADOS_CATEGORIA[projeto.categoria] || { rotulo: "Amigurumi", icone: "🧸" };

    document.getElementById("ws-nome-projeto").textContent = projeto.nome;
    document.getElementById("ws-categoria-badge").textContent = `${metaCat.icone} ${metaCat.rotulo}`;
    document.getElementById("ws-status-dot").style.backgroundColor = metaStatus.cor;
    document.getElementById("ws-status-texto").textContent = metaStatus.rotulo;

    const datas = [];
    if (projeto.cliente) datas.push(`👤 ${projeto.cliente}`);
    if (projeto.data_inicio) datas.push(`Início ${formatarDataBr(projeto.data_inicio)}`);
    if (projeto.prazo_estimado) datas.push(`Prazo ${formatarDataBr(projeto.prazo_estimado)}`);
    document.getElementById("ws-datas-resumo").textContent = datas.join(" • ");

    const wsLinkTut = document.getElementById("ws-link-tutorial");
    const linksTutWs = Array.isArray(projeto.links_tutoriais) ? projeto.links_tutoriais : [];
    const urlTutWs = normalizarUrlSegura(linksTutWs[0]?.url || projeto.link_tutorial);
    if (wsLinkTut) {
      if (urlTutWs) {
        wsLinkTut.href = urlTutWs;
        wsLinkTut.textContent = linksTutWs.length > 1 ? `🎬 Tutoriais (${linksTutWs.length}) ↗` : "🎬 Tutorial ↗";
        wsLinkTut.style.display = "inline-flex";
      } else {
        wsLinkTut.href = "#";
        wsLinkTut.style.display = "none";
      }
    }

    atualizarBotaoRetirarWorkspace(projeto);

    // Injeta botão "📄 Ficha / Orçamento PDF" no cabeçalho do Workspace
    const btnRet = document.getElementById("btn-ws-retirar");
    if (btnRet && !document.getElementById("btn-ws-ficha-pdf")) {
      const btnPdf = document.createElement("button");
      btnPdf.type = "button";
      btnPdf.id = "btn-ws-ficha-pdf";
      btnPdf.className = "btn-ws-acao-sec";
      btnPdf.title = "Gerar Ficha Técnica e Orçamento em PDF pronto para imprimir ou enviar no WhatsApp";
      btnPdf.innerHTML = "📄 Ficha PDF";
      btnPdf.addEventListener("click", () => {
        const p = obterProjetoPorId(projetoWorkspaceId);
        if (!p || typeof HistoricoAcoes === "undefined") return;
        const metaC = ctx()?.METADADOS_CATEGORIA[p.categoria] || { rotulo: "Artesanato" };
        const fiosLista = (p.materiais?.fios || []).map((f) => {
          const cor = f.cor || f.cor_nome || "";
          const un = f.unidade === "g" ? "g" : "nov.";
          const lote = f.lote ? ` • Lote ${f.lote}` : "";
          return `${f.nome || "Fio"}${cor ? ` — ${cor}` : ""}${lote} (${f.quantidade || 1} ${un})`;
        });
        const valorHora = (typeof Configuracoes !== "undefined" && Number(Configuracoes.obter("valorHora"))) || 25;
        const horas = (Number(p.tempo_gasto_seg) || 0) / 3600;
        const maoObra = Math.max(25, horas * valorHora);
        const rotuloTec = p.tecnica === "trico" ? "Tricô" : p.tecnica === "misto" ? "Crochê + Tricô" : "Crochê";
        const agPrimPdf = p.materiais?.agulha_mm || p.materiais?.agulha_nome || "";
        const agSecPdf = p.materiais?.agulha_secundaria_mm || p.materiais?.agulha_secundaria_nome || "";
        const agulhaPdf = agPrimPdf && agSecPdf ? `${agPrimPdf} + ${agSecPdf}` : agPrimPdf || agSecPdf || "—";
        HistoricoAcoes.gerarFichaOrcamentoPDF({
          nomePeca: p.nome,
          cliente: p.cliente || "Sob encomenda",
          categoria: `${rotuloTec} • ${metaC.rotulo}`,
          prazo: p.prazo_estimado ? formatarDataBr(p.prazo_estimado) : "A combinar",
          tempoFmt: formatarTempo(p.tempo_gasto_seg || 0),
          fios: fiosLista,
          agulha: agulhaPdf,
          custoMaoObra: maoObra,
          precoFinal: Number(p.precificacao?.preco_final) || maoObra * 1.35,
          observacoes: p.observacoes || "Peça 100% artesanal produzida sob medida.",
          fotoCapa: p.foto_capa || ""
        });
      });
      btnRet.parentNode.insertBefore(btnPdf, btnRet);
    }

    atualizarProgressoWorkspace(projeto, false);
    renderizarContadoresWorkspace(projeto);
    atualizarVisorCronometro(projeto);
    renderizarReceitaWorkspace(projeto);
    renderizarEtapasWorkspace(projeto);
    renderizarMateriaisWorkspace(projeto);
    renderizarGaleriaWorkspace(projeto);
  }

  function atualizarProgressoWorkspace(projeto, dispararCelebracaoSe100 = false) {
    const pct = calcularProgresso(projeto);
    const fill = document.getElementById("ws-progresso-fill");
    const txt = document.getElementById("ws-progresso-pct");
    const badgeFin = document.getElementById("ws-badge-finalizado");

    if (fill) {
      fill.style.width = `${pct}%`;
      fill.classList.toggle("completo", pct >= 100);
    }
    if (txt) txt.textContent = `${pct}%`;

    const finalizado = pct >= 100 || projeto.status === "concluido";
    if (badgeFin) badgeFin.style.display = finalizado ? "inline-flex" : "none";

    if (dispararCelebracaoSe100 && finalizado) {
      dispararConfetesSutis();
    }
  }

  function dispararConfetesSutis() {
    if (typeof Configuracoes !== "undefined" && Configuracoes.obter("confetes") === false) return;
    if (typeof Configuracoes !== "undefined" && Configuracoes.obter("reduzirAnimacoes") === true) return;
    const camada = document.getElementById("camada-confetes-projeto");
    if (!camada) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const cores = ["#fcf1d0", "#3dd68c", "#7aa2f7", "#f6c945", "#d8a8ff"];
    camada.innerHTML = "";
    for (let i = 0; i < 28; i++) {
      const p = document.createElement("span");
      p.className = "confete-particula";
      p.style.left = `${10 + Math.random() * 80}%`;
      p.style.backgroundColor = cores[i % cores.length];
      p.style.setProperty("--dx", `${(Math.random() - 0.5) * 160}px`);
      p.style.setProperty("--rot", `${260 + Math.random() * 380}deg`);
      p.style.setProperty("--dur", `${1.1 + Math.random() * 0.9}s`);
      p.style.animationDelay = `${Math.random() * 0.25}s`;
      camada.appendChild(p);
    }
    setTimeout(() => {
      camada.innerHTML = "";
    }, 2400);
  }

  // --- Contadores Integrados (RF07) ---
  function renderizarContadoresWorkspace(projeto) {
    if (!Array.isArray(projeto.contadores) || projeto.contadores.length === 0) {
      projeto.contadores = [{ id: "1", nome: "Carreiras", carreiras: 0, pontosPorCarreira: 0, meta: 0 }];
    }
    if (contadorAtivoIdx >= projeto.contadores.length) contadorAtivoIdx = 0;

    const tabs = document.getElementById("ws-tabs-contadores");
    if (tabs) {
      tabs.innerHTML = "";
      projeto.contadores.forEach((c, idx) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = `ws-tab-contador ${idx === contadorAtivoIdx ? "ativo" : ""}`;
        btn.textContent = `${c.nome || `Contador ${idx + 1}`} (${c.carreiras})`;
        btn.addEventListener("click", () => {
          contadorAtivoIdx = idx;
          renderizarContadoresWorkspace(projeto);
        });
        tabs.appendChild(btn);
      });
    }

    const atual = projeto.contadores[contadorAtivoIdx];
    const carrAtual = Math.max(0, parseInt(atual.carreiras, 10) || 0);
    const metaAtual = Math.max(0, parseInt(atual.meta, 10) || 0);
    const metaAtingida = metaAtual > 0 && carrAtual >= metaAtual;
    document.getElementById("ws-contador-nome").value = atual.nome || "";
    document.getElementById("ws-contador-numero").textContent = String(carrAtual);
    document.getElementById("ws-contador-pts-carr").value = atual.pontosPorCarreira || 0;
    document.getElementById("ws-contador-meta").value = metaAtual > 0 ? metaAtual : "";
    const totalPts = carrAtual * (atual.pontosPorCarreira || 0);
    document.getElementById("ws-contador-total-pts").textContent = `${totalPts.toLocaleString("pt-BR")} pts`;

    const wsCard = document.getElementById("ws-contador-principal");
    if (wsCard) {
      wsCard.classList.toggle("meta-atingida", metaAtingida);
      wsCard.classList.toggle("alarme-disparado", metaAtingida);
    }

    const btnRem = document.getElementById("btn-ws-remover-contador");
    if (btnRem) btnRem.style.display = projeto.contadores.length > 1 ? "inline-flex" : "none";
  }

  function alterarContadorWorkspace(delta, animar = true) {
    const p = obterProjetoPorId(projetoWorkspaceId);
    if (!p) return;
    const c = p.contadores[contadorAtivoIdx];
    if (!c) return;

    const carrAnterior = Math.max(0, parseInt(c.carreiras, 10) || 0);
    c.carreiras = Math.max(0, carrAnterior + delta);
    if (typeof SyncReativo !== "undefined" && SyncReativo.PNCounter) {
      c.pn_counter = SyncReativo.PNCounter.definirValor(c.pn_counter, c.carreiras, carrAnterior);
    }
    renderizarContadoresWorkspace(p);
    if (typeof Configuracoes !== "undefined") {
      Configuracoes.vibrar(delta > 0 ? 18 : 12);
    }

    if (animar) {
      const numEl = document.getElementById("ws-contador-numero");
      if (numEl) {
        numEl.classList.remove("animar-tick");
        void numEl.offsetWidth;
        numEl.classList.add("animar-tick");
      }
    }

    if (c.meta > 0 && c.carreiras === c.meta) {
      if (typeof Configuracoes !== "undefined") {
        Configuracoes.tocarSomAlarme(false);
        Configuracoes.vibrar([100, 60, 100]);
      }
      mostrarToast(`🔔 Meta atingida em "${c.nome}": ${c.meta} carreiras!`);
    }

    sincronizarContadoresDoWorkspace(p);
  }

  function sincronizarContadoresDoWorkspace(projeto) {
    agendarSalvarWorkspace(projeto);
    if (ctx() && Number(ctx().obterProjetoAtivoId()) === Number(projeto.id)) {
      if (typeof ContadorCarreiras !== "undefined" && typeof ContadorCarreiras.carregarDoProjeto === "function") {
        ContadorCarreiras.carregarDoProjeto(projeto);
      }
      if (
        typeof EditorGraficos !== "undefined" &&
        typeof EditorGraficos.definirCarreiraAtual === "function" &&
        Array.isArray(projeto.contadores) &&
        projeto.contadores[0]
      ) {
        const c = parseInt(projeto.contadores[0].carreiras, 10) || 1;
        if (c >= 1) EditorGraficos.definirCarreiraAtual(c, { sincronizarComContador: false });
      }
    }
  }

  // --- Cronômetro de Trabalho (RF04) ---
  function atualizarVisorCronometro(projeto) {
    const visor = document.getElementById("ws-cronometro-visor");
    const btn = document.getElementById("btn-ws-cronometro-toggle");
    const icone = document.getElementById("ws-crono-icone");
    const texto = document.getElementById("ws-crono-texto");

    if (visor) visor.textContent = formatarTempo(projeto?.tempo_gasto_seg || 0);
    if (btn) {
      btn.classList.toggle("rodando", cronometroRodando);
      btn.setAttribute("aria-pressed", cronometroRodando ? "true" : "false");
    }
    if (icone) icone.textContent = cronometroRodando ? "⏸" : "▶";
    if (texto) texto.textContent = cronometroRodando ? "Pausar" : "Iniciar";
  }

  function alternarCronometro() {
    const p = obterProjetoPorId(projetoWorkspaceId);
    if (!p) return;
    if (cronometroRodando) {
      pararCronometro(true);
    } else {
      cronometroRodando = true;
      atualizarVisorCronometro(p);
      cronometroIntervalId = setInterval(() => {
        const proj = obterProjetoPorId(projetoWorkspaceId);
        if (!proj) {
          pararCronometro(false);
          return;
        }
        proj.tempo_gasto_seg = (proj.tempo_gasto_seg || 0) + 1;
        atualizarVisorCronometro(proj);
        if (proj.tempo_gasto_seg % 5 === 0) {
          agendarSalvarWorkspace(proj);
        }
      }, 1000);
    }
  }

  function pararCronometro(salvarAgora = true) {
    if (cronometroIntervalId) {
      clearInterval(cronometroIntervalId);
      cronometroIntervalId = null;
    }
    const estavaRodando = cronometroRodando;
    cronometroRodando = false;
    const p = obterProjetoPorId(projetoWorkspaceId);
    if (p) {
      atualizarVisorCronometro(p);
      if (salvarAgora && estavaRodando) {
        salvarProjeto(p, { silencioso: true });
        if (ctx() && Number(ctx().obterProjetoAtivoId()) === Number(p.id)) {
          if (typeof CalculadoraPrecificacao !== "undefined" && typeof CalculadoraPrecificacao.carregarDoProjeto === "function") {
            CalculadoraPrecificacao.carregarDoProjeto(p);
          }
        }
      }
    }
  }

  // --- Receita & Marcador de Linha (RF06) ---
  function renderizarReceitaWorkspace(projeto) {
    const rec = projeto.receita || { modo: "texto", texto: "", linha_atual: 0, regua_pct: 18 };
    const modo = rec.modo === "arquivo" ? "arquivo" : "texto";

    document.querySelectorAll("[data-ws-rec-modo]").forEach((btn) => {
      btn.classList.toggle("ativo", btn.dataset.wsRecModo === modo);
    });

    const wrapTexto = document.getElementById("ws-receita-texto-wrap");
    const wrapArq = document.getElementById("ws-receita-arquivo-wrap");
    if (wrapTexto) wrapTexto.style.display = modo === "texto" ? "block" : "none";
    if (wrapArq) wrapArq.style.display = modo === "arquivo" ? "block" : "none";

    // Modo Texto
    const ta = document.getElementById("ws-receita-textarea");
    const lista = document.getElementById("ws-receita-linhas");
    const statusLinha = document.getElementById("ws-receita-status-linha");
    const btnEdit = document.getElementById("btn-ws-rec-editar-toggle");

    if (ta && ta.value !== (rec.texto || "")) ta.value = rec.texto || "";
    const linhas = (rec.texto || "").split("\n").filter((l) => l.trim() !== "");

    if (linhas.length === 0) {
      receitaModoEdicaoTexto = true;
    }

    if (ta) ta.style.display = receitaModoEdicaoTexto ? "block" : "none";
    if (btnEdit) btnEdit.textContent = receitaModoEdicaoTexto ? "✓ Concluir edição" : "✏️ Editar texto";

    if (lista) {
      lista.innerHTML = "";
      if (linhas.length === 0) {
        lista.innerHTML = `<p class="ws-vazio-mini">Escreva sua receita acima (uma carreira por linha) para marcar onde parou.</p>`;
        if (statusLinha) statusLinha.textContent = "Adicione os passos da receita para marcar a linha atual";
      } else {
        const atual = Math.max(0, Math.min(rec.linha_atual || 0, linhas.length - 1));
        rec.linha_atual = atual;
        if (statusLinha) statusLinha.textContent = `Linha atual marcada: ${atual + 1} de ${linhas.length}`;

        linhas.forEach((linhaTxt, idx) => {
          const btnLinha = document.createElement("button");
          btnLinha.type = "button";
          btnLinha.className = `linha-receita-item ${idx === atual ? "atual" : idx < atual ? "concluida" : ""}`;
          btnLinha.innerHTML = `<span class="linha-receita-num">${idx + 1}.</span><span>${escapeHtml(linhaTxt)}</span>`;
          btnLinha.addEventListener("click", () => {
            projeto.receita.linha_atual = idx;
            renderizarReceitaWorkspace(projeto);
            sincronizarReceitaDoWorkspace(projeto);
          });
          lista.appendChild(btnLinha);
        });
      }
    }

    // Modo Arquivo (PDF / Foto)
    const nomeArq = document.getElementById("ws-receita-arquivo-nome");
    const btnRemArq = document.getElementById("btn-ws-rec-rem-arquivo");
    const reguaWrap = document.getElementById("ws-regua-slider-wrap");
    const sliderRegua = document.getElementById("ws-regua-slider");
    const viewer = document.getElementById("ws-receita-viewer");

    if (nomeArq) nomeArq.textContent = rec.arquivo_nome || "Nenhum arquivo";
    if (btnRemArq) btnRemArq.style.display = rec.arquivo_url ? "inline-flex" : "none";
    if (reguaWrap) reguaWrap.style.display = rec.arquivo_url ? "flex" : "none";
    if (sliderRegua) sliderRegua.value = Math.round(rec.regua_pct || 18);

    if (viewer) {
      if (!rec.arquivo_url) {
        viewer.innerHTML = `<p class="ws-vazio-mini">Nenhum PDF ou imagem anexado a esta receita.</p>`;
      } else {
        const isPdf = (rec.arquivo_tipo || "").includes("pdf") || rec.arquivo_url.startsWith("data:application/pdf");
        const midia = isPdf
          ? `<iframe src="${rec.arquivo_url}" title="PDF da receita"></iframe>`
          : `<img src="${rec.arquivo_url}" alt="Receita do projeto" />`;
        viewer.innerHTML = `
          <div class="palco-arquivo-receita">
            ${midia}
            <div class="regua-marcadora-receita" id="ws-regua-linha-visual" style="top: ${rec.regua_pct || 18}%">
              <span class="etiqueta-regua">📍 Onde parei</span>
            </div>
          </div>
        `;
      }
    }
  }

  function sincronizarReceitaDoWorkspace(projeto) {
    agendarSalvarWorkspace(projeto);
    if (ctx() && Number(ctx().obterProjetoAtivoId()) === Number(projeto.id)) {
      if (typeof LeitorReceitas !== "undefined" && typeof LeitorReceitas.carregarDoProjeto === "function") {
        LeitorReceitas.carregarDoProjeto(projeto);
      }
    }
  }

  // --- Checklist de Etapas e Progresso (RF03) ---
  function renderizarEtapasWorkspace(projeto) {
    const modoManual = projeto.progresso_modo === "manual";
    document.querySelectorAll("[data-ws-prog-modo]").forEach((btn) => {
      btn.classList.toggle("ativo", btn.dataset.wsProgModo === (modoManual ? "manual" : "auto"));
    });

    const boxManual = document.getElementById("ws-progresso-manual-box");
    const sliderManual = document.getElementById("ws-slider-progresso-manual");
    const valManual = document.getElementById("ws-valor-prog-manual");
    if (boxManual) boxManual.style.display = modoManual ? "flex" : "none";
    if (sliderManual) sliderManual.value = projeto.progresso_manual || 0;
    if (valManual) valManual.textContent = `${projeto.progresso_manual || 0}%`;

    const lista = document.getElementById("ws-lista-etapas");
    const resumo = document.getElementById("ws-etapas-resumo");
    const etapas = projeto.etapas || [];
    const feitas = etapas.filter((e) => e.concluida).length;
    if (resumo) resumo.textContent = `${feitas} de ${etapas.length} partes concluídas`;

    if (!lista) return;
    lista.innerHTML = "";
    if (etapas.length === 0) {
      lista.innerHTML = `<li class="ws-vazio-mini">Adicione partes da peça abaixo (ex.: Frente, Costas, Mangas) para calcular o progresso automaticamente.</li>`;
      return;
    }

    etapas.forEach((etapa, idx) => {
      const li = document.createElement("li");
      li.className = `ws-etapa-item ${etapa.concluida ? "concluida" : ""}`;
      li.innerHTML = `
        <input type="checkbox" ${etapa.concluida ? "checked" : ""} aria-label="Marcar etapa ${escapeHtml(etapa.titulo)}" />
        <span class="ws-etapa-titulo">${escapeHtml(etapa.titulo)}</span>
        <button type="button" class="btn-ws-rem-etapa" title="Remover etapa" aria-label="Remover etapa">&times;</button>
      `;

      li.querySelector('input[type="checkbox"]')?.addEventListener("change", (e) => {
        const antesPct = calcularProgresso(projeto);
        etapa.concluida = e.target.checked;
        const depoisPct = calcularProgresso(projeto);
        if (depoisPct >= 100 && projeto.status !== "concluido") {
          projeto.status = "concluido";
          document.getElementById("ws-status-dot").style.backgroundColor = ctx().METADADOS_STATUS.concluido.cor;
          document.getElementById("ws-status-texto").textContent = ctx().METADADOS_STATUS.concluido.rotulo;
          mostrarToast("🎉 Parabéns! Todas as etapas concluídas — Peça Finalizada!");
          verificarEOfertarBaixaEstoque(projeto);
        }
        renderizarEtapasWorkspace(projeto);
        atualizarProgressoWorkspace(projeto, antesPct < 100 && depoisPct >= 100);
        agendarSalvarWorkspace(projeto);
      });

      li.querySelector(".btn-ws-rem-etapa")?.addEventListener("click", () => {
        projeto.etapas.splice(idx, 1);
        renderizarEtapasWorkspace(projeto);
        atualizarProgressoWorkspace(projeto, false);
        agendarSalvarWorkspace(projeto);
      });

      lista.appendChild(li);
    });
  }

  function renderizarTutoriaisWorkspace(projeto) {
    const lista = document.getElementById("ws-lista-tutoriais");
    if (!lista) return;
    const links = Array.isArray(projeto.links_tutoriais) ? projeto.links_tutoriais : [];
    lista.innerHTML = "";
    if (links.length === 0) {
      lista.innerHTML = `<p class="ws-vazio-mini">Nenhum tutorial salvo. Clique em "+ Adicionar link" para guardar vídeos ou receitas online.</p>`;
      return;
    }
    links.forEach((lk, idx) => {
      const urlSeg = normalizarUrlSegura(lk.url);
      if (!urlSeg) return;
      const item = document.createElement("div");
      item.className = "ws-tutorial-card";
      item.innerHTML = `
        <a href="${escapeHtml(urlSeg)}" target="_blank" rel="noopener noreferrer" class="ws-tutorial-link" title="${escapeHtml(urlSeg)}">
          <span class="ws-tutorial-titulo">🎬 ${escapeHtml(lk.titulo || "Tutorial")}</span>
          <span class="ws-tutorial-url">${escapeHtml(urlSeg.replace(/^https?:\/\//i, "").slice(0, 48))} ↗</span>
        </a>
        <button type="button" class="btn-ws-rem-etapa" title="Remover link" aria-label="Remover link">&times;</button>
      `;
      item.querySelector("a")?.addEventListener("click", (e) => {
        e.preventDefault();
        abrirLinkExterno(urlSeg);
      });
      item.querySelector("button")?.addEventListener("click", () => {
        projeto.links_tutoriais.splice(idx, 1);
        projeto.link_tutorial = projeto.links_tutoriais[0]?.url || "";
        renderizarWorkspace(projeto);
        agendarSalvarWorkspace(projeto);
      });
      lista.appendChild(item);
    });
  }

  // --- Ficha Técnica & Ferramentas Ligadas (RF05) ---
  function renderizarMateriaisWorkspace(projeto) {
    const agEl = document.getElementById("ws-agulha-resumo");
    if (agEl) {
      const mm = projeto.materiais?.agulha_mm;
      const nome = projeto.materiais?.agulha_nome;
      const prim = nome && mm && !nome.includes(mm) ? `${nome} (${mm})` : mm || nome || "";
      const mmSec = projeto.materiais?.agulha_secundaria_mm;
      const nomeSec = projeto.materiais?.agulha_secundaria_nome;
      const sec = nomeSec && mmSec && !nomeSec.includes(mmSec) ? `${nomeSec} (${mmSec})` : mmSec || nomeSec || "";
      agEl.textContent = prim && sec ? `${prim} • Sec.: ${sec}` : prim || sec || "Não informada";
    }

    renderizarTutoriaisWorkspace(projeto);

    const listaFios = document.getElementById("ws-lista-fios");
    if (listaFios) {
      const fios = projeto.materiais?.fios || [];
      listaFios.innerHTML = "";
      if (fios.length === 0) {
        listaFios.innerHTML = `<p class="ws-vazio-mini">Nenhum fio vinculado. Clique em "+ Fio" para puxar do estoque ou informar manualmente.</p>`;
      } else {
        fios.forEach((f, idx) => {
          const item = document.createElement("div");
          item.className = "ws-fio-card";
          const un = f.unidade === "g" ? "g" : "nov.";
          const detalhes = [
            f.marca ? f.marca : "",
            f.cor ? `Cor: ${f.cor}` : "",
            f.lote ? `Lote: ${f.lote}` : "",
            f.quantidade ? `${f.quantidade} ${un}` : ""
          ].filter(Boolean);
          const swatchHtml = f.cor_hex
            ? `<span class="fio-cor-bolinha" style="background:${escapeHtml(f.cor_hex)}" aria-hidden="true"></span>`
            : "";
          item.innerHTML = `
            <div class="ws-fio-card-info">
              ${swatchHtml}
              <div>
                <strong>${swatchHtml ? "" : "🧶 "}${escapeHtml(f.nome || "Fio")}</strong>
                <span>${escapeHtml(detalhes.join(" • ") || "Sem detalhes extras")}</span>
              </div>
            </div>
            <button type="button" class="btn-ws-rem-etapa" title="Remover fio">&times;</button>
          `;
          item.querySelector("button")?.addEventListener("click", () => {
            projeto.materiais.fios.splice(idx, 1);
            renderizarMateriaisWorkspace(projeto);
            agendarSalvarWorkspace(projeto);
          });
          listaFios.appendChild(item);
        });
      }
    }

    const am = projeto.amostra || {};
    const amResumo = document.getElementById("ws-resumo-amostra");
    if (amResumo) {
      amResumo.textContent =
        am.pontos && am.carreiras
          ? `${am.pontos} pts × ${am.carreiras} carr (${am.largura || 10}×${am.altura || 10}${am.unidade || "cm"})`
          : "Abrir na Calculadora de Amostra";
    }

    const prec = projeto.precificacao || {};
    const precResumo = document.getElementById("ws-resumo-precificacao");
    if (precResumo) {
      precResumo.textContent =
        prec.precoVenda > 0
          ? `Venda: ${formatarMoeda(prec.precoVenda)} (Custo ${formatarMoeda(prec.custoTotal)})`
          : "Calcular preço desta peça";
    }

    const graf = projeto.grafico || {};
    const grafResumo = document.getElementById("ws-resumo-grafico");
    if (grafResumo) {
      grafResumo.textContent =
        graf.largura && graf.altura
          ? `${graf.largura}×${graf.altura} • Carr ${graf.carreiraAtual || 1}/${graf.altura}`
          : "Desenhar ou importar gráfico";
    }

    const lousaResumo = document.getElementById("ws-resumo-lousa");
    if (lousaResumo) {
      const qtdLousa = Array.isArray(projeto.lousa?.nodes) ? projeto.lousa.nodes.length : 0;
      lousaResumo.textContent = qtdLousa > 0 ? `${qtdLousa} ${qtdLousa === 1 ? "elemento" : "elementos"} na lousa` : "Moodboard, diagramas e jacquard";
    }

    const aumResumo = document.getElementById("ws-resumo-aum-dim");
    if (aumResumo) {
      const ptsRef = projeto.contadores?.[0]?.pontosPorCarreira || 0;
      aumResumo.textContent = ptsRef >= 2 ? `Base atual: ${ptsRef} pts/carr` : "Distribuir aumentos/dim.";
    }
  }

  // --- Galeria de Progresso (RF09) ---
  function renderizarGaleriaWorkspace(projeto) {
    const grade = document.getElementById("ws-grade-galeria");
    if (!grade) return;
    const fotos = projeto.galeria || [];
    grade.innerHTML = "";
    if (fotos.length === 0) {
      grade.innerHTML = `<p class="ws-vazio-mini" style="grid-column:1/-1">Registre fotos intermediárias para acompanhar a evolução da sua peça.</p>`;
      return;
    }

    fotos.forEach((foto, idx) => {
      const card = document.createElement("div");
      card.className = "ws-foto-prog-card";
      card.innerHTML = `
        <img src="${foto.foto_url}" alt="${escapeHtml(foto.legenda || "Progresso")}" loading="lazy" />
        <span class="ws-foto-prog-data">${escapeHtml(formatarDataBr(foto.data) || "Hoje")}</span>
        <button type="button" class="btn-ws-rem-foto" title="Remover foto">&times;</button>
      `;

      card.addEventListener("click", (e) => {
        if (e.target.closest(".btn-ws-rem-foto")) return;
        abrirLightboxGaleria(foto, fotos, idx);
      });

      card.querySelector(".btn-ws-rem-foto")?.addEventListener("click", (e) => {
        e.stopPropagation();
        projeto.galeria.splice(idx, 1);
        renderizarGaleriaWorkspace(projeto);
        agendarSalvarWorkspace(projeto);
      });

      grade.appendChild(card);
    });
  }

  let lightboxListaFotos = [];
  let lightboxIndiceAtual = 0;
  const lightboxZoom = { escala: 1, x: 0, y: 0 };

  function resetarZoomLightbox() {
    lightboxZoom.escala = 1;
    lightboxZoom.x = 0;
    lightboxZoom.y = 0;
    const img = document.getElementById("lightbox-proj-img");
    if (img) {
      img.style.transform = "";
      img.style.transition = "";
    }
    const box = document.querySelector("#modal-lightbox-galeria .lightbox-proj-box");
    if (box) {
      box.style.transform = "";
      box.style.opacity = "";
    }
  }

  function aplicarTransformLightbox() {
    const img = document.getElementById("lightbox-proj-img");
    if (!img) return;
    if (lightboxZoom.escala <= 1.02) {
      lightboxZoom.escala = 1;
      lightboxZoom.x = 0;
      lightboxZoom.y = 0;
      img.style.transform = "";
    } else {
      img.style.transform = `translate3d(${Math.round(lightboxZoom.x)}px, ${Math.round(lightboxZoom.y)}px, 0) scale(${lightboxZoom.escala.toFixed(3)})`;
    }
  }

  function renderizarFotoLightboxAtual() {
    const foto = lightboxListaFotos[lightboxIndiceAtual];
    if (!foto) return;
    const img = document.getElementById("lightbox-proj-img");
    const dataEl = document.getElementById("lightbox-proj-data");
    const legEl = document.getElementById("lightbox-proj-legenda");
    resetarZoomLightbox();
    if (img) img.src = foto.foto_url;
    const contadorTxt =
      lightboxListaFotos.length > 1 ? ` (${lightboxIndiceAtual + 1}/${lightboxListaFotos.length})` : "";
    if (dataEl) dataEl.textContent = `${formatarDataBr(foto.data) || ""}${contadorTxt}`;
    if (legEl) legEl.textContent = foto.legenda || "Registro de progresso";
  }

  function abrirLightboxGaleria(foto, lista = null, indice = 0) {
    const modal = document.getElementById("modal-lightbox-galeria");
    const img = document.getElementById("lightbox-proj-img");
    if (!modal || !img) return;
    lightboxListaFotos = Array.isArray(lista) && lista.length > 0 ? lista : [foto];
    lightboxIndiceAtual = Math.max(0, Math.min(indice || 0, lightboxListaFotos.length - 1));
    renderizarFotoLightboxAtual();
    modal.style.display = "flex";
  }

  function vincularGestosTouchLightbox() {
    const modal = document.getElementById("modal-lightbox-galeria");
    const img = document.getElementById("lightbox-proj-img");
    const box = modal?.querySelector(".lightbox-proj-box");
    if (!modal || !img || img.dataset.touchLigado === "1") return;
    img.dataset.touchLigado = "1";
    img.style.touchAction = "none";

    const toques = new Map();
    let pinchIni = null;
    let dragIni = null;
    let ultimoToqueLb = 0;

    img.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "touch") return;
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      img.setPointerCapture?.(e.pointerId);

      if (toques.size === 2) {
        const [a, b] = Array.from(toques.values());
        pinchIni = {
          dist: Math.max(12, Math.hypot(b.x - a.x, b.y - a.y)),
          midX: (a.x + b.x) / 2,
          midY: (a.y + b.y) / 2,
          escala: lightboxZoom.escala,
          x: lightboxZoom.x,
          y: lightboxZoom.y
        };
        dragIni = null;
      } else if (toques.size === 1) {
        const agora = Date.now();
        if (agora - ultimoToqueLb < 300) {
          ultimoToqueLb = 0;
          if (lightboxZoom.escala > 1.1) resetarZoomLightbox();
          else {
            lightboxZoom.escala = 2.2;
            lightboxZoom.x = 0;
            lightboxZoom.y = 0;
            aplicarTransformLightbox();
          }
          if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(12);
          return;
        }
        ultimoToqueLb = agora;
        dragIni = { x: e.clientX, y: e.clientY, ox: lightboxZoom.x, oy: lightboxZoom.y };
      }
    });

    img.addEventListener("pointermove", (e) => {
      if (!toques.has(e.pointerId)) return;
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (toques.size === 2 && pinchIni) {
        e.preventDefault();
        const [a, b] = Array.from(toques.values());
        const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
        const midX = (a.x + b.x) / 2;
        const midY = (a.y + b.y) / 2;
        lightboxZoom.escala = Math.max(1, Math.min(4, pinchIni.escala * (dist / pinchIni.dist)));
        lightboxZoom.x = pinchIni.x + (midX - pinchIni.midX);
        lightboxZoom.y = pinchIni.y + (midY - pinchIni.midY);
        aplicarTransformLightbox();
      } else if (toques.size === 1 && dragIni) {
        const dx = e.clientX - dragIni.x;
        const dy = e.clientY - dragIni.y;
        if (lightboxZoom.escala > 1.05) {
          e.preventDefault();
          lightboxZoom.x = dragIni.ox + dx;
          lightboxZoom.y = dragIni.oy + dy;
          aplicarTransformLightbox();
        } else if (dy > 16 && Math.abs(dy) > Math.abs(dx) && box) {
          box.style.transform = `translateY(${Math.min(140, dy)}px)`;
          box.style.opacity = String(Math.max(0.35, 1 - dy / 280));
        }
      }
    });

    const aoSoltar = (e) => {
      if (!toques.has(e.pointerId)) return;
      const pos = toques.get(e.pointerId);
      toques.delete(e.pointerId);

      if (toques.size === 0 && dragIni && lightboxZoom.escala <= 1.05) {
        const dx = pos.x - dragIni.x;
        const dy = pos.y - dragIni.y;
        if (dy > 90 && Math.abs(dy) > Math.abs(dx)) {
          resetarZoomLightbox();
          modal.style.display = "none";
          if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(12);
        } else {
          if (box) {
            box.style.transform = "";
            box.style.opacity = "";
          }
          if (Math.abs(dx) >= 60 && Math.abs(dy) < 55 && lightboxListaFotos.length > 1) {
            if (dx < 0) lightboxIndiceAtual = (lightboxIndiceAtual + 1) % lightboxListaFotos.length;
            else lightboxIndiceAtual = (lightboxIndiceAtual - 1 + lightboxListaFotos.length) % lightboxListaFotos.length;
            renderizarFotoLightboxAtual();
            if (typeof Configuracoes !== "undefined") Configuracoes.vibrar(12);
          }
        }
      }

      if (toques.size < 2) pinchIni = null;
      if (toques.size === 0) dragIni = null;
    };

    img.addEventListener("pointerup", aoSoltar);
    img.addEventListener("pointercancel", aoSoltar);
  }



    function vincularEventosWorkspace() {
    // Workspace: Topo
    document.getElementById("btn-ws-voltar")?.addEventListener("click", voltarParaDashboard);
    document.getElementById("btn-ws-editar")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (p) abrirDrawerForm(p);
    });
    document.getElementById("btn-ws-excluir")?.addEventListener("click", () => {
      if (projetoWorkspaceId !== null) solicitarExclusao(projetoWorkspaceId);
    });
    document.getElementById("ws-link-tutorial")?.addEventListener("click", (e) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (p?.link_tutorial) {
        e.preventDefault();
        abrirLinkExterno(p.link_tutorial);
      }
    });
    document.getElementById("btn-ws-retirar")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      const naBancada = ctx()?.obterProjetoAtivoId() !== null && Number(ctx()?.obterProjetoAtivoId()) === Number(p.id);
      if (naBancada) {
        executarGuardarProjeto(false);
      } else {
        executarRetirarProjeto(p, false);
      }
    });

    // Dropdown Status no Workspace
    const btnSt = document.getElementById("btn-ws-status-toggle");
    const menuSt = document.getElementById("ws-menu-status");
    btnSt?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (!menuSt) return;
      const aberto = menuSt.style.display === "flex";
      menuSt.style.display = aberto ? "none" : "flex";
      btnSt.setAttribute("aria-expanded", aberto ? "false" : "true");
    });

    document.querySelectorAll("#ws-menu-status .opcao-status-ws").forEach((op) => {
      op.addEventListener("click", async () => {
        const p = obterProjetoPorId(projetoWorkspaceId);
        if (!p) return;
        const novoSt = op.dataset.status;
        const eraConcluido = p.status === "concluido";
        p.status = novoSt;
        if (menuSt) menuSt.style.display = "none";
        const meta = ctx()?.METADADOS_STATUS[novoSt];
        if (meta) {
          document.getElementById("ws-status-dot").style.backgroundColor = meta.cor;
          document.getElementById("ws-status-texto").textContent = meta.rotulo;
        }
        atualizarProgressoWorkspace(p, !eraConcluido && novoSt === "concluido");
        if (!eraConcluido && novoSt === "concluido") {
          mostrarToast("🎉 Peça Finalizada! Status alterado para Concluído.");
          verificarEOfertarBaixaEstoque(p);
        }
        await salvarProjeto(p, { silencioso: true });
      });
    });

    // Abas Mobile do Workspace
    document.querySelectorAll("#ws-abas-mobile .ws-aba-mob").forEach((btn) => {
      btn.addEventListener("click", () => {
        const alvo = btn.dataset.abaWs;
        document.querySelectorAll("#ws-abas-mobile .ws-aba-mob").forEach((b) => {
          b.classList.toggle("ativa", b === btn);
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        document.getElementById("ws-col-execucao")?.classList.toggle("ativa-mobile", alvo === "execucao");
        document.getElementById("ws-col-metadados")?.classList.toggle("ativa-mobile", alvo === "metadados");
      });
    });

    // Workspace: Contadores
    document.getElementById("btn-ws-cont-mais")?.addEventListener("click", () => alterarContadorWorkspace(1, true));
    document.getElementById("btn-ws-cont-menos")?.addEventListener("click", () => alterarContadorWorkspace(-1, true));
    document.getElementById("btn-ws-cont-zerar")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p || !p.contadores[contadorAtivoIdx]) return;
      const c = p.contadores[contadorAtivoIdx];
      const ant = Math.max(0, parseInt(c.carreiras, 10) || 0);
      c.carreiras = 0;
      if (typeof SyncReativo !== "undefined" && SyncReativo.PNCounter) {
        c.pn_counter = SyncReativo.PNCounter.definirValor(c.pn_counter, 0, ant);
      }
      renderizarContadoresWorkspace(p);
      sincronizarContadoresDoWorkspace(p);
    });
    document.getElementById("btn-ws-add-contador")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      const proxNum = p.contadores.length + 1;
      p.contadores.push({ id: String(Date.now()), nome: `Parte ${proxNum}`, carreiras: 0, pontosPorCarreira: 0, meta: 0 });
      contadorAtivoIdx = p.contadores.length - 1;
      renderizarContadoresWorkspace(p);
      sincronizarContadoresDoWorkspace(p);
    });
    document.getElementById("btn-ws-remover-contador")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p || p.contadores.length <= 1) return;
      p.contadores.splice(contadorAtivoIdx, 1);
      contadorAtivoIdx = Math.max(0, contadorAtivoIdx - 1);
      renderizarContadoresWorkspace(p);
      sincronizarContadoresDoWorkspace(p);
    });
    document.getElementById("ws-contador-nome")?.addEventListener("input", (e) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p || !p.contadores[contadorAtivoIdx]) return;
      p.contadores[contadorAtivoIdx].nome = e.target.value;
      const tab = document.querySelectorAll("#ws-tabs-contadores .ws-tab-contador")[contadorAtivoIdx];
      if (tab) tab.textContent = `${e.target.value || "Contador"} (${p.contadores[contadorAtivoIdx].carreiras})`;
      sincronizarContadoresDoWorkspace(p);
    });
    document.getElementById("ws-contador-pts-carr")?.addEventListener("input", (e) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p || !p.contadores[contadorAtivoIdx]) return;
      p.contadores[contadorAtivoIdx].pontosPorCarreira = Math.max(0, parseInt(e.target.value, 10) || 0);
      const total = p.contadores[contadorAtivoIdx].carreiras * p.contadores[contadorAtivoIdx].pontosPorCarreira;
      document.getElementById("ws-contador-total-pts").textContent = `${total.toLocaleString("pt-BR")} pts`;
      sincronizarContadoresDoWorkspace(p);
    });
    document.getElementById("ws-contador-meta")?.addEventListener("input", (e) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p || !p.contadores[contadorAtivoIdx]) return;
      const c = p.contadores[contadorAtivoIdx];
      c.meta = Math.max(0, parseInt(e.target.value, 10) || 0);
      const atingida = c.meta > 0 && (parseInt(c.carreiras, 10) || 0) >= c.meta;
      const wsCard = document.getElementById("ws-contador-principal");
      if (wsCard) {
        wsCard.classList.toggle("meta-atingida", atingida);
        wsCard.classList.toggle("alarme-disparado", atingida);
      }
      sincronizarContadoresDoWorkspace(p);
    });

    // Atalhos de Teclado para o Contador no Workspace (Espaço, ↑, ↓)
    document.addEventListener("keydown", (e) => {
      const secao = document.getElementById("secao-projetos");
      if (!secao || secao.style.display === "none") return;

      // Fecha modais com ESC em qualquer visão (grade de pastas ou workspace)
      if (e.key === "Escape") {
        fecharTelinhaPasta();
        fecharDrawerForm();
        fecharModalExclusao();
        fecharModalBaixaEstoque();
        const lb = document.getElementById("modal-lightbox-galeria");
        if (lb) lb.style.display = "none";
        return;
      }

      const ws = document.getElementById("projetos-visao-workspace");
      if (!ws || ws.style.display === "none") return;

      // Ignora atalho se estiver digitando em um campo ou com modal aberto
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (document.getElementById("modal-form-projeto")?.style.display === "flex") return;
      if (document.getElementById("modal-pasta-aberta")?.style.display === "flex") return;

      if (typeof Configuracoes !== "undefined" && Configuracoes.obter("atalhosTeclado") === false) return;
      if (e.code === "Space" || e.key === "ArrowUp") {
        e.preventDefault();
        alterarContadorWorkspace(1, true);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        alterarContadorWorkspace(-1, true);
      }
    });

    // Workspace: Cronômetro
    document.getElementById("btn-ws-cronometro-toggle")?.addEventListener("click", alternarCronometro);
    document.getElementById("btn-ws-crono-mais15")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      p.tempo_gasto_seg = (p.tempo_gasto_seg || 0) + 900;
      atualizarVisorCronometro(p);
      agendarSalvarWorkspace(p);
    });
    document.getElementById("btn-ws-crono-zerar")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      pararCronometro(false);
      p.tempo_gasto_seg = 0;
      atualizarVisorCronometro(p);
      agendarSalvarWorkspace(p);
    });

    // Workspace: Receita
    document.querySelectorAll("[data-ws-rec-modo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = obterProjetoPorId(projetoWorkspaceId);
        if (!p) return;
        p.receita.modo = btn.dataset.wsRecModo;
        renderizarReceitaWorkspace(p);
        sincronizarReceitaDoWorkspace(p);
      });
    });

    document.getElementById("btn-ws-rec-editar-toggle")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      receitaModoEdicaoTexto = !receitaModoEdicaoTexto;
      renderizarReceitaWorkspace(p);
      if (receitaModoEdicaoTexto) document.getElementById("ws-receita-textarea")?.focus();
    });

    document.getElementById("ws-receita-textarea")?.addEventListener("input", (e) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      p.receita.texto = e.target.value;
      sincronizarReceitaDoWorkspace(p);
    });

    document.getElementById("btn-ws-rec-linha-ant")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      p.receita.linha_atual = Math.max(0, (p.receita.linha_atual || 0) - 1);
      renderizarReceitaWorkspace(p);
      sincronizarReceitaDoWorkspace(p);
    });

    document.getElementById("btn-ws-rec-linha-prox")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      const total = (p.receita.texto || "").split("\n").filter((l) => l.trim() !== "").length;
      if (total <= 0) return;
      p.receita.linha_atual = Math.min(total - 1, (p.receita.linha_atual || 0) + 1);
      renderizarReceitaWorkspace(p);
      sincronizarReceitaDoWorkspace(p);
    });

    document.getElementById("ws-receita-arquivo-input")?.addEventListener("change", async (e) => {
      const arq = e.target.files?.[0];
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!arq || !p) return;
      try {
        let dataUrl = "";
        if (arq.type.startsWith("image/")) {
          dataUrl = await comprimirImagem(arq, 1200, 0.85);
        } else {
          dataUrl = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(r.result);
            r.onerror = rej;
            r.readAsDataURL(arq);
          });
        }
        p.receita.modo = "arquivo";
        p.receita.arquivo_nome = arq.name;
        p.receita.arquivo_tipo = arq.type || "";
        p.receita.arquivo_url = dataUrl;
        renderizarReceitaWorkspace(p);
        sincronizarReceitaDoWorkspace(p);
        mostrarToast("📖 Receita anexada à pasta!");
      } catch {
        mostrarToast("Não foi possível carregar este arquivo.");
      }
      e.target.value = "";
    });

    document.getElementById("btn-ws-rec-rem-arquivo")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      p.receita.arquivo_nome = "";
      p.receita.arquivo_tipo = "";
      p.receita.arquivo_url = "";
      renderizarReceitaWorkspace(p);
      sincronizarReceitaDoWorkspace(p);
    });

    document.getElementById("ws-regua-slider")?.addEventListener("input", (e) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      p.receita.regua_pct = Number(e.target.value) || 18;
      const linha = document.getElementById("ws-regua-linha-visual");
      if (linha) linha.style.top = `${p.receita.regua_pct}%`;
      sincronizarReceitaDoWorkspace(p);
    });

    // Workspace: Etapas e Progresso Manual
    document.querySelectorAll("[data-ws-prog-modo]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const p = obterProjetoPorId(projetoWorkspaceId);
        if (!p) return;
        p.progresso_modo = btn.dataset.wsProgModo === "manual" ? "manual" : "auto";
        renderizarEtapasWorkspace(p);
        atualizarProgressoWorkspace(p, false);
        agendarSalvarWorkspace(p);
      });
    });

    document.getElementById("ws-slider-progresso-manual")?.addEventListener("input", (e) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      const antes = calcularProgresso(p);
      p.progresso_manual = Number(e.target.value) || 0;
      document.getElementById("ws-valor-prog-manual").textContent = `${p.progresso_manual}%`;
      atualizarProgressoWorkspace(p, antes < 100 && p.progresso_manual >= 100);
      agendarSalvarWorkspace(p);
    });

    document.getElementById("ws-slider-progresso-manual")?.addEventListener("change", (e) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      const val = Number(e.target.value) || 0;
      if (val >= 100) {
        if (p.status !== "concluido") {
          p.status = "concluido";
          const meta = ctx()?.METADADOS_STATUS?.concluido;
          if (meta) {
            const dot = document.getElementById("ws-status-dot");
            const txt = document.getElementById("ws-status-texto");
            if (dot) dot.style.backgroundColor = meta.cor;
            if (txt) txt.textContent = meta.rotulo;
          }
          agendarSalvarWorkspace(p);
        }
        verificarEOfertarBaixaEstoque(p);
      }
    });

    document.getElementById("ws-form-nova-etapa")?.addEventListener("submit", (e) => {
      e.preventDefault();
      const p = obterProjetoPorId(projetoWorkspaceId);
      const inp = document.getElementById("ws-input-nova-etapa");
      const titulo = (inp?.value || "").trim();
      if (!p || !titulo) return;
      p.etapas.push({ id: `et-${Date.now()}`, titulo, concluida: false });
      inp.value = "";
      renderizarEtapasWorkspace(p);
      atualizarProgressoWorkspace(p, false);
      agendarSalvarWorkspace(p);
    });

    // Workspace: Links de Tutorial na Ficha Técnica
    const boxAddLink = document.getElementById("ws-add-link-box");
    document.getElementById("btn-ws-toggle-add-link")?.addEventListener("click", () => {
      if (boxAddLink) {
        const abrindo = boxAddLink.style.display !== "flex";
        boxAddLink.style.display = abrindo ? "flex" : "none";
        if (abrindo) document.getElementById("ws-link-url")?.focus();
      }
    });
    document.getElementById("btn-ws-cancelar-link")?.addEventListener("click", () => {
      if (boxAddLink) boxAddLink.style.display = "none";
    });
    document.getElementById("btn-ws-confirmar-link")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      const inpTit = document.getElementById("ws-link-titulo");
      const inpUrl = document.getElementById("ws-link-url");
      const urlSeg = normalizarUrlSegura(inpUrl?.value || "");
      if (!urlSeg) {
        mostrarToast("Informe uma URL válida começando com http:// ou https://.");
        inpUrl?.focus();
        return;
      }
      if (!Array.isArray(p.links_tutoriais)) p.links_tutoriais = [];
      p.links_tutoriais.push({
        titulo: (inpTit?.value || "").trim() || "Tutorial",
        url: urlSeg
      });
      p.link_tutorial = p.links_tutoriais[0]?.url || "";
      if (inpTit) inpTit.value = "";
      if (inpUrl) inpUrl.value = "";
      if (boxAddLink) boxAddLink.style.display = "none";
      renderizarWorkspace(p);
      agendarSalvarWorkspace(p);
    });

    // Workspace: Fios na Ficha Técnica
    const boxAddFio = document.getElementById("ws-add-fio-box");
    document.getElementById("btn-ws-toggle-add-fio")?.addEventListener("click", async () => {
      await carregarDependenciasInventarios();
      if (boxAddFio) boxAddFio.style.display = boxAddFio.style.display === "flex" ? "none" : "flex";
    });
    document.getElementById("btn-ws-cancelar-fio")?.addEventListener("click", () => {
      if (boxAddFio) boxAddFio.style.display = "none";
    });
    document.getElementById("ws-select-fio-estoque")?.addEventListener("change", (e) => {
      const f = deps.obterFiosCache().find((item) => String(item.id) === e.target.value);
      if (!f) return;
      document.getElementById("ws-fio-nome").value = f.nome || "";
      document.getElementById("ws-fio-cor").value = f.cor_nome || "";
      document.getElementById("ws-fio-lote").value = f.lote || "";
    });
    document.getElementById("btn-ws-confirmar-fio")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!p) return;
      const selId = document.getElementById("ws-select-fio-estoque")?.value || "";
      const fEst = selId ? deps.obterFiosCache().find((i) => String(i.id) === selId) : null;
      const nome = document.getElementById("ws-fio-nome").value.trim() || fEst?.nome || "";
      if (!nome) return;
      p.materiais.fios.push({
        id: `fio-${Date.now()}`,
        fio_id: fEst ? fEst.id : null,
        nome,
        marca: fEst?.marca || "",
        cor: document.getElementById("ws-fio-cor").value.trim() || fEst?.cor_nome || "",
        cor_hex: fEst?.cor_hex || "",
        lote: document.getElementById("ws-fio-lote").value.trim() || fEst?.lote || "",
        quantidade: parseFloat(document.getElementById("ws-fio-qtd").value) || 1,
        unidade: document.getElementById("ws-fio-unidade")?.value === "g" ? "g" : "novelos",
        preco_pago: Number(fEst?.preco_pago) || 0,
        peso_novelo_g: Number(fEst?.peso_novelo_g) || 0
      });
      document.getElementById("ws-fio-nome").value = "";
      document.getElementById("ws-fio-cor").value = "";
      document.getElementById("ws-fio-lote").value = "";
      document.getElementById("ws-fio-qtd").value = "1";
      const selUnWs = document.getElementById("ws-fio-unidade");
      if (selUnWs) selUnWs.value = "novelos";
      document.getElementById("ws-select-fio-estoque").value = "";
      if (boxAddFio) boxAddFio.style.display = "none";
      renderizarMateriaisWorkspace(p);
      agendarSalvarWorkspace(p);
    });

    // Workspace: Atalhos diretos para cada ferramenta (retira o projeto antes de navegar!)
    const abrirNaFerramenta = async (chave) => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (p && ctx()) {
        await ctx().retirarProjeto(p, { origem: `atalho-${chave}` });
      }
      irParaFerramenta(chave);
    };
    document.getElementById("btn-ws-ir-contadores")?.addEventListener("click", () => abrirNaFerramenta("contador-carreiras"));
    document.getElementById("btn-ws-contador-tela-toda")?.addEventListener("click", async () => {
      await abrirNaFerramenta("contador-carreiras");
      setTimeout(() => {
        if (typeof ContadorCarreiras !== "undefined" && typeof ContadorCarreiras.abrirTelaToda === "function") {
          ContadorCarreiras.abrirTelaToda();
        }
      }, 80);
    });
    document.getElementById("btn-ws-tempo-precificacao")?.addEventListener("click", () => abrirNaFerramenta("precificacao"));
    document.getElementById("btn-ws-ir-receitas")?.addEventListener("click", () => abrirNaFerramenta("receitas"));
    document.getElementById("btn-ws-traduzir-receita")?.addEventListener("click", async () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      const texto = p?.receita?.texto || "";
      const tec = p?.tecnica || "croche";
      await abrirNaFerramenta("receitas");
      setTimeout(() => {
        if (typeof TradutorReceitas !== "undefined" && typeof TradutorReceitas.abrirComTexto === "function") {
          TradutorReceitas.abrirComTexto(texto, tec);
        }
      }, 90);
    });
    document.getElementById("btn-ws-ir-agulhas")?.addEventListener("click", () => abrirNaFerramenta("agulhas"));
    document.getElementById("btn-ws-ir-amostra")?.addEventListener("click", () => abrirNaFerramenta("amostra"));
    document.getElementById("btn-ws-ir-precificacao")?.addEventListener("click", () => abrirNaFerramenta("precificacao"));
    document.getElementById("btn-ws-ir-grafico")?.addEventListener("click", () => abrirNaFerramenta("editor-graficos"));
    document.getElementById("btn-ws-ir-lousa")?.addEventListener("click", () => abrirNaFerramenta("lousa"));
    document.getElementById("btn-ws-ir-aum-dim")?.addEventListener("click", async () => {
      const p = obterProjetoPorId(projetoWorkspaceId);
      const ptsRef = p?.contadores?.[0]?.pontosPorCarreira || 0;
      const tec = p?.tecnica || "croche";
      await abrirNaFerramenta("amostra");
      setTimeout(() => {
        if (typeof CalculadoraAmostra !== "undefined" && typeof CalculadoraAmostra.abrirAumDimComContexto === "function") {
          CalculadoraAmostra.abrirAumDimComContexto({ pontosAtuais: ptsRef, tecnica: tec });
        }
      }, 90);
    });

    // Workspace: Upload Galeria de Progresso
    document.getElementById("ws-galeria-input")?.addEventListener("change", async (e) => {
      const arq = e.target.files?.[0];
      const p = obterProjetoPorId(projetoWorkspaceId);
      if (!arq || !p) return;
      try {
        const dataUrl = await comprimirImagem(arq, 820, 0.8);
        p.galeria.unshift({
          id: `foto-${Date.now()}`,
          foto_url: dataUrl,
          data: new Date().toISOString().slice(0, 10),
          legenda: `Progresso (${calcularProgresso(p)}%)`
        });
        renderizarGaleriaWorkspace(p);
        agendarSalvarWorkspace(p);
        mostrarToast("📸 Foto adicionada à galeria de progresso!");
      } catch {
        mostrarToast("Não foi possível carregar a imagem.");
      }
      e.target.value = "";
    });


      document.getElementById("btn-fechar-lightbox-proj")?.addEventListener("click", () => {
        resetarZoomLightbox();
        document.getElementById("modal-lightbox-galeria").style.display = "none";
      });
      document.getElementById("modal-lightbox-galeria")?.addEventListener("click", (e) => {
        if (e.target.id === "modal-lightbox-galeria") {
          resetarZoomLightbox();
          e.target.style.display = "none";
        }
      });
      vincularGestosTouchLightbox();

      document.addEventListener("click", (e) => {
        const menuStEl = document.getElementById("ws-menu-status");
        if (!e.target.closest("#ws-dropdown-status") && menuStEl) menuStEl.style.display = "none";
      });
    }

    return {
      obterWorkspaceId,
      abrirWorkspacePorId,
      voltarParaDashboard,
      renderizarWorkspace,
      atualizarBotaoRetirarWorkspace,
      pararCronometro,
      vincularEventosWorkspace
    };
  }

  return { criarGerenciadorWorkspace };
})();
if (typeof window !== "undefined") {
  window.ProjetosWorkspace = ProjetosWorkspace;
}
