// ==========================================================================
// PONTO & TRAMA - FERRAMENTA: GERENCIADOR DE PROJETOS
// - Cards em estilo Pasta / Fichário com abas, folhinhas e barra de progresso
// - Animação de abertura da pasta (arquivos saindo formando telinha de dossiê)
// - Botão "Retirar" que distribui todas as informações para as ferramentas
// - Workspace completo em 2 colunas (Execução + Metadados) / Abas no mobile
// - Contadores integrados (+1/-1, atalhos Espaço/↑/↓), Cronômetro Play/Pause,
//   Receita com marcador de linha / PDF+régua, Checklist de Etapas, Ficha
//   Técnica ligada aos inventários, Galeria de Progresso e Confetes sutis.
// ==========================================================================

const GerenciadorProjetos = (() => {
  const STORE_PROJETOS = "projetos";
  const STORE_FIOS = "fios";
  const STORE_BIBLIOTECA = "itens_biblioteca";
  const STORE_AMOSTRAS = "banco_amostras";

  const ETAPAS_SUGERIDAS = {
    amigurumi: ["Cabeça", "Corpo", "Braços e Pernas", "Detalhes / Olhos", "Costura e Acabamento"],
    vestuario: ["Amostra e Medidas", "Frente", "Costas", "Mangas", "Acabamento e Bloqueio"],
    sueter_blusa: ["Amostra e Tensão", "Barra Inferior", "Corpo (Frente e Costas)", "Mangas", "Gola, Arremates e Bloqueio"],
    colete: ["Amostra e Tensão", "Barra", "Corpo até Cavas", "Decote e Ombros", "Acabamento de Cavas e Bloqueio"],
    cachecol_gola: ["Amostra e Montagem", "Corpo do Ponto", "Arremate Final", "Franjas / Acabamento e Bloqueio"],
    touca_gorro: ["Barra Sanfonada", "Corpo do Gorro", "Diminuições da Coroa", "Arremate e Pompom"],
    meia: ["Barra / Punho", "Cano", "Calcanhar", "Pé", "Ponta e Costura Kitchener"],
    manta_xale: ["Amostra e Montagem", "Corpo Principal", "Borda / Barrado", "Arremates e Bloqueio"],
    decoracao: ["Base / Centro", "Corpo da Peça", "Bico / Barrado", "Arremates e Bloqueio"],
    acessorios: ["Base", "Corpo / Laterais", "Alça / Fecho", "Forro e Acabamento"]
  };

  let jaInicializado = false;
  let projetosCache = [];
  let projetosFiltrados = [];
  let fiosCache = [];
  let agulhasCache = [];
  let amostrasCache = [];

  // Filtros do Dashboard
  let filtroStatusAtivo = "todos";
  let filtroCategoriaAtivo = "";
  let filtroFioAtivo = "";

  // Estado de UI
  let projetoPastaAbertaId = null;
  let fotoCapaFormBase64 = "";
  let fiosFormTemp = [];
  let linksFormTemp = [];
  let projetoParaExcluirId = null;
  let projetoPendenteBaixa = null;
  let itensPendentesBaixa = [];

  let timerToast = null;
  let timerAutoSalvarWs = null;
  let precisaAtualizarPainel = false;

  function ctx() {
    return typeof ProjetoContexto !== "undefined" ? ProjetoContexto : null;
  }

  function normalizar(p) {
    return ctx() ? ctx().normalizarProjeto(p) : p;
  }

  function calcularProgresso(p) {
    return ctx() ? ctx().calcularProgresso(p) : 0;
  }

  function formatarTempo(seg) {
    return ctx() ? ctx().formatarTempo(seg) : "00:00:00";
  }

  function escapeHtml(texto) {
    return typeof BancoDadosPT !== "undefined" ? BancoDadosPT.escapeHtml(texto) : String(texto ?? "");
  }

  function formatarDataBr(iso) {
    if (!iso) return "";
    const partes = String(iso).slice(0, 10).split("-");
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : iso;
  }

  function normalizarUrlSegura(urlBruta) {
    const raw = String(urlBruta || "").trim();
    if (!raw) return "";
    if (/^(javascript|data|vbscript):/i.test(raw)) return "";
    if (/^https?:\/\//i.test(raw)) return raw;
    return `https://${raw}`;
  }

  function abrirLinkExterno(urlBruta) {
    const url = normalizarUrlSegura(urlBruta);
    if (!url) return;
    if (window.PontoETramaAndroid && typeof window.PontoETramaAndroid.abrirUrlExterna === "function") {
      try {
        window.PontoETramaAndroid.abrirUrlExterna(url);
        return;
      } catch {
        // fallback para abertura padrão
      }
    }
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function formatarMoeda(v) {
    return typeof Configuracoes !== "undefined" && typeof Configuracoes.formatarMoeda === "function"
      ? Configuracoes.formatarMoeda(v)
      : (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  }

  function mostrarToast(msg) {
    const el = document.getElementById("toast-projetos");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("visivel");
    if (timerToast) clearTimeout(timerToast);
    timerToast = setTimeout(() => el.classList.remove("visivel"), 2800);
  }

  function comprimirImagem(arquivo, maxDim = 760, qualidade = 0.8) {
    return typeof BancoDadosPT !== "undefined"
      ? BancoDadosPT.comprimirImagem(arquivo, maxDim, qualidade)
      : Promise.reject(new Error("Compressor indisponível"));
  }

  function obterProjetoPorId(id) {
    if (id === null || id === undefined) return null;
    return projetosCache.find((p) => Number(p.id) === Number(id)) || null;
  }

  function irParaFerramenta(chave) {
    const btn = document.querySelector(`.barraLateral .botaoFerramenta[data-ferramenta="${chave}"]`);
    if (btn && typeof BarraLateral !== "undefined" && typeof BarraLateral.alternarFerramenta === "function") {
      BarraLateral.alternarFerramenta(btn);
    }
  }

  // ==========================================================================
  // PARTE 1: CARREGAMENTO E PERSISTÊNCIA
  // ==========================================================================

  async function carregarDependenciasInventarios() {
    if (typeof BancoDadosPT === "undefined") return;
    const [fios, bib, amostras] = await Promise.all([
      BancoDadosPT.obterTodos(STORE_FIOS),
      BancoDadosPT.obterTodos(STORE_BIBLIOTECA),
      BancoDadosPT.obterTodos(STORE_AMOSTRAS)
    ]);
    fiosCache = fios || [];
    agulhasCache = (bib || []).filter((i) => i.categoria === "agulha");
    amostrasCache = amostras || [];
    popularSelectsInventarios();
  }

  async function carregarProjetos(mostrarSkeleton = false) {
    const skel = document.getElementById("projetos-skeleton");
    const grade = document.getElementById("grade-projetos");
    if (mostrarSkeleton && skel && grade) {
      skel.style.display = "grid";
      grade.style.display = "none";
    }

    if (typeof BancoDadosPT !== "undefined") {
      const lista = await BancoDadosPT.obterTodos(STORE_PROJETOS);
      projetosCache = (lista || []).map(normalizar);
    } else {
      projetosCache = [];
    }

    if (skel) skel.style.display = "none";
    atualizarFiltroFiosDisponiveis();
    atualizarContadoresChips();
    aplicarFiltros(false);
  }

  async function salvarProjeto(projeto, opcoes = {}) {
    const norm = normalizar(projeto);
    const temProjetoAtivo = ctx() && Number(ctx().obterProjetoAtivoId()) === Number(norm.id);
    if (temProjetoAtivo && typeof ctx().consolidarSnapshotProjeto === "function") {
      const consolidado = ctx().consolidarSnapshotProjeto(norm);
      if (consolidado) Object.assign(norm, consolidado);
    }
    norm.atualizado_em = new Date().toISOString();
    let salvo = norm;
    if (typeof BancoDadosPT !== "undefined") {
      salvo = normalizar(await BancoDadosPT.salvar(STORE_PROJETOS, norm));
    }

    const idx = projetosCache.findIndex((p) => Number(p.id) === Number(salvo.id));
    if (idx !== -1) projetosCache[idx] = salvo;
    else projetosCache.unshift(salvo);

    if (ctx()) {
      if (opcoes.resetWorkspace && temProjetoAtivo && typeof ctx().guardarProjeto === "function") {
        await ctx().guardarProjeto({ origem: opcoes.origem || "salvar-projeto-reset" });
      } else {
        ctx().sincronizarExterno(salvo);
      }
    }

    atualizarFiltroFiosDisponiveis();
    atualizarContadoresChips();

    if (!opcoes.silencioso) {
      aplicarFiltros(false);
    }
    return salvo;
  }

  function agendarSalvarWorkspace(projeto) {
    if (!projeto) return;
    if (ctx() && ctx().obterProjetoAtivoId() !== null && Number(ctx().obterProjetoAtivoId()) === Number(projeto.id)) {
      ctx().sincronizarExterno(projeto);
      ctx().atualizarBarraGlobal(true);
    }
    if (timerAutoSalvarWs) clearTimeout(timerAutoSalvarWs);
    timerAutoSalvarWs = setTimeout(async () => {
      await salvarProjeto(projeto, { silencioso: true });
      if (ctx() && Number(ctx().obterProjetoAtivoId()) === Number(projeto.id)) {
        ctx().atualizarBarraGlobal(false);
      }
    }, 220);
  }

  function popularSelectsInventarios() {
    // Selects de agulhas no Drawer Criar/Editar (principal + secundária)
    [
      { id: "proj-agulha-select", vazio: "Selecionar agulha cadastrada..." },
      { id: "proj-agulha-sec-select", vazio: "Nenhuma agulha secundária" }
    ].forEach(({ id, vazio }) => {
      const selAg = document.getElementById(id);
      if (!selAg) return;
      const atual = selAg.value;
      selAg.innerHTML = `<option value="">${vazio}</option>`;
      agulhasCache.forEach((a) => {
        const opt = document.createElement("option");
        opt.value = String(a.id);
        const mm = a.atributos?.espessura_mm ? `${a.atributos.espessura_mm}mm` : "";
        opt.textContent = `${a.nome}${mm ? ` (${mm})` : ""}`;
        if (String(a.id) === atual) opt.selected = true;
        selAg.appendChild(opt);
      });
    });

    // Selects de fios (Drawer + Workspace)
    ["proj-fio-principal-select", "ws-select-fio-estoque"].forEach((id) => {
      const sel = document.getElementById(id);
      if (!sel) return;
      const atual = sel.value;
      sel.innerHTML = '<option value="">Selecionar fio do estoque...</option>';
      fiosCache.forEach((f) => {
        const opt = document.createElement("option");
        opt.value = String(f.id);
        opt.textContent = `${f.nome} - ${f.cor_nome || "Sem cor"} (${f.marca || "Marca"})${f.lote ? ` • Lote ${f.lote}` : ""}`;
        if (String(f.id) === atual) opt.selected = true;
        sel.appendChild(opt);
      });
    });

    // Select de Amostras do Banco de Amostras
    const selAm = document.getElementById("proj-amostra-select");
    if (selAm) {
      const atual = selAm.value;
      selAm.innerHTML = '<option value="">Nenhum modelo vinculado</option>';
      amostrasCache.forEach((am) => {
        const opt = document.createElement("option");
        opt.value = String(am.id);
        opt.textContent = `${am.nome} (${am.pontos}×${am.carreiras} • ${am.agulha_mm}mm)`;
        if (String(am.id) === atual) opt.selected = true;
        selAm.appendChild(opt);
      });
    }
  }

  // ==========================================================================
  // PARTE 2: FILTROS, CONTADORES DE CHIPS E RENDERIZAÇÃO DAS PASTAS
  // ==========================================================================

  function atualizarFiltroFiosDisponiveis() {
    const sel = document.getElementById("filtro-fio-projetos");
    if (!sel) return;
    const valorAtual = sel.value;
    const nomesFios = new Set();
    projetosCache.forEach((p) => {
      (p.materiais?.fios || []).forEach((f) => {
        if (f.nome) nomesFios.add(f.nome.trim());
      });
    });

    sel.innerHTML = '<option value="">Todos os fios</option>';
    Array.from(nomesFios)
      .sort((a, b) => a.localeCompare(b, "pt-BR"))
      .forEach((nome) => {
        const opt = document.createElement("option");
        opt.value = nome;
        opt.textContent = `🧶 ${nome}`;
        if (nome === valorAtual) opt.selected = true;
        sel.appendChild(opt);
      });
  }

  function atualizarContadoresChips() {
    const ativos = projetosCache.filter((p) => !p.arquivado);
    const contagens = {
      todos: ativos.length,
      em_andamento: ativos.filter((p) => p.status === "em_andamento").length,
      na_fila: ativos.filter((p) => p.status === "na_fila").length,
      pausado: ativos.filter((p) => p.status === "pausado").length,
      concluido: ativos.filter((p) => p.status === "concluido").length,
      arquivados: projetosCache.filter((p) => p.arquivado).length
    };
    Object.entries(contagens).forEach(([chave, qtd]) => {
      const el = document.querySelector(`#chips-status-projetos .badge-cont-chip[data-cont="${chave}"]`);
      if (el) el.textContent = String(qtd);
    });
  }

  function aplicarFiltros(animarFade = true) {
    const termo = (document.getElementById("busca-projetos")?.value || "").trim().toLowerCase();
    filtroCategoriaAtivo = document.getElementById("filtro-categoria-projetos")?.value || "";
    filtroFioAtivo = document.getElementById("filtro-fio-projetos")?.value || "";

    const temFiltro = Boolean(termo || filtroCategoriaAtivo || filtroFioAtivo || filtroStatusAtivo !== "todos");
    const btnLimpar = document.getElementById("btn-limpar-filtros-projetos");
    if (btnLimpar) btnLimpar.style.display = temFiltro ? "inline-flex" : "none";

    projetosFiltrados = projetosCache
      .filter((p) => {
        if (filtroStatusAtivo === "arquivados") {
          if (!p.arquivado) return false;
        } else {
          if (p.arquivado) return false;
          if (filtroStatusAtivo !== "todos" && p.status !== filtroStatusAtivo) return false;
        }

        if (filtroCategoriaAtivo && p.categoria !== filtroCategoriaAtivo) return false;

        if (filtroFioAtivo) {
          const usaFio = (p.materiais?.fios || []).some(
            (f) => (f.nome || "").trim().toLowerCase() === filtroFioAtivo.toLowerCase()
          );
          if (!usaFio) return false;
        }

        if (termo) {
          const fiosTexto = (p.materiais?.fios || [])
            .map((f) => `${f.nome || ""} ${f.marca || ""} ${f.cor || ""} ${f.lote || ""}`)
            .join(" ");
          const buscaAlvo = [
            p.nome,
            p.cliente,
            p.categoria,
            p.link_tutorial,
            p.materiais?.agulha_mm,
            p.materiais?.agulha_nome,
            fiosTexto,
            p.observacoes
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          if (!buscaAlvo.includes(termo)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const ativoId = ctx()?.obterProjetoAtivoId();
        if (ativoId !== null) {
          const aAtivo = Number(a.id) === Number(ativoId);
          const bAtivo = Number(b.id) === Number(ativoId);
          if (aAtivo !== bAtivo) return aAtivo ? -1 : 1;
        }
        return new Date(b.atualizado_em || 0) - new Date(a.atualizado_em || 0);
      });

    const grade = document.getElementById("grade-projetos");
    if (animarFade && grade) {
      grade.classList.add("filtrando");
      setTimeout(() => {
        renderizarGradePastas(temFiltro);
        grade.classList.remove("filtrando");
      }, 95);
    } else {
      renderizarGradePastas(temFiltro);
    }
  }

  function limparFiltros() {
    const busca = document.getElementById("busca-projetos");
    const cat = document.getElementById("filtro-categoria-projetos");
    const fio = document.getElementById("filtro-fio-projetos");
    if (busca) busca.value = "";
    if (cat) cat.value = "";
    if (fio) fio.value = "";
    filtroStatusAtivo = "todos";
    document.querySelectorAll("#chips-status-projetos .chip-status-proj").forEach((c) => {
      c.classList.toggle("ativo", c.dataset.status === "todos");
    });
    aplicarFiltros(true);
  }

  function renderizarGradePastas(temFiltro = false) {
    const grade = document.getElementById("grade-projetos");
    const vazio = document.getElementById("estado-vazio-projetos");
    const tituloVazio = document.getElementById("titulo-vazio-proj");
    const textoVazio = document.getElementById("texto-vazio-proj");
    if (!grade || !vazio) return;

    grade.innerHTML = "";

    if (projetosFiltrados.length === 0) {
      grade.style.display = "none";
      vazio.style.display = "flex";
      if (temFiltro && projetosCache.length > 0) {
        if (tituloVazio) tituloVazio.textContent = "Nenhuma pasta encontrada";
        if (textoVazio) textoVazio.textContent = "Tente outro filtro ou clique em Limpar para ver todos os seus projetos.";
      } else {
        if (tituloVazio) tituloVazio.textContent = "Sua estante de projetos está vazia";
        if (textoVazio) {
          textoVazio.textContent =
            "Crie seu primeiro fichário de crochê ou tricô. Todas as ferramentas do Ponto & Trama se conectam à pasta e salvam automaticamente!";
        }
      }
      return;
    }

    vazio.style.display = "none";
    grade.style.display = "grid";

    const frag = document.createDocumentFragment();
    projetosFiltrados.forEach((projeto, idx) => {
      frag.appendChild(criarCardPastaProjeto(projeto, idx));
    });
    grade.appendChild(frag);
  }

  function criarCardPastaProjeto(projeto, idx) {
    const metaStatus = ctx()?.METADADOS_STATUS[projeto.status] || { rotulo: "Na Fila", cor: "#7aa2f7" };
    const metaCat = ctx()?.METADADOS_CATEGORIA[projeto.categoria] || { rotulo: "Amigurumi", icone: "🧸" };
    const progresso = calcularProgresso(projeto);
    const ativoId = ctx()?.obterProjetoAtivoId();
    const naBancada = ativoId !== null && Number(ativoId) === Number(projeto.id);

    const fiosLista = projeto.materiais?.fios || [];
    const fioPrincipal = fiosLista[0];
    const textoFio = fioPrincipal
      ? `🧶 ${fioPrincipal.nome}${fioPrincipal.cor ? ` (${fioPrincipal.cor})` : ""}${fiosLista.length > 1 ? ` +${fiosLista.length - 1}` : ""}`
      : "Fio não vinculado";
    const agPrim = projeto.materiais?.agulha_mm || projeto.materiais?.agulha_nome || "";
    const agSec = projeto.materiais?.agulha_secundaria_mm || projeto.materiais?.agulha_secundaria_nome || "";
    const textoAgulha = agPrim && agSec ? `🪡 ${agPrim} + ${agSec}` : agPrim ? `🪡 ${agPrim}` : agSec ? `🪡 ${agSec}` : "";

    const carrPrincipal = projeto.contadores?.[0]?.carreiras || 0;
    const etapasFeitas = (projeto.etapas || []).filter((e) => e.concluida).length;
    const etapasTotal = (projeto.etapas || []).length;
    const linksTut = Array.isArray(projeto.links_tutoriais) ? projeto.links_tutoriais : [];
    const urlTutorial = normalizarUrlSegura(linksTut[0]?.url || projeto.link_tutorial);
    const rotuloTutPill = linksTut.length > 1 ? `🎬 Tutoriais (${linksTut.length}) ↗` : "🎬 Tutorial ↗";

    const card = document.createElement("article");
    card.className = `card-pasta-projeto ${naBancada ? "projeto-na-bancada" : ""}`;
    card.style.setProperty("--delay-stagger", `${Math.min(idx, 8) * 30}ms`);
    card.dataset.id = projeto.id;

    const midiaHtml = projeto.foto_capa
      ? `<img src="${projeto.foto_capa}" alt="${escapeHtml(projeto.nome)}" class="pasta-capa-img" loading="lazy" decoding="async" />`
      : `<div class="pasta-capa-placeholder"><span class="icone-cat-grande">${metaCat.icone}</span><span>${escapeHtml(metaCat.rotulo)}</span></div>`;

    card.innerHTML = `
      <div class="pasta-aba-topo">
        <span>${naBancada ? "📂 NA BANCADA" : `${metaCat.icone} ${escapeHtml(metaCat.rotulo)}`}</span>
      </div>
      <div class="pasta-folhas-internas" aria-hidden="true">
        <span class="pasta-folha-espia f1"></span>
        <span class="pasta-folha-espia f2"></span>
        <span class="pasta-folha-espia f3"></span>
      </div>
      <div class="pasta-corpo">
        <div class="pasta-midia">
          ${midiaHtml}
          <span class="pasta-badge-status">
            <span class="dot-status" style="background:${metaStatus.cor}"></span>
            <span>${escapeHtml(metaStatus.rotulo)}</span>
          </span>
          <div class="pasta-acoes-topo-dir">
            <button type="button" class="btn-pasta-excluir-rapido" title="Excluir projeto" aria-label="Excluir projeto ${escapeHtml(projeto.nome)}">🗑️</button>
            <div class="pasta-menu-wrap">
              <button type="button" class="btn-pasta-menu" title="Mais ações do projeto" aria-label="Mais ações">⋯</button>
              <div class="dropdown-pasta-card" role="menu">
                <button type="button" class="item-dropdown-pasta acao-abrir-ws" role="menuitem">⚡ Abrir Workspace</button>
                <button type="button" class="item-dropdown-pasta acao-retirar" role="menuitem">${naBancada ? "📥 Guardar Pasta" : "📤 Retirar p/ Ferramentas"}</button>
                ${urlTutorial ? `<button type="button" class="item-dropdown-pasta acao-tutorial" role="menuitem">🎬 Abrir Tutorial ↗</button>` : ""}
                <button type="button" class="item-dropdown-pasta acao-editar" role="menuitem">✏️ Editar Pasta</button>
                <button type="button" class="item-dropdown-pasta acao-duplicar" role="menuitem">📄 Duplicar</button>
                <button type="button" class="item-dropdown-pasta acao-arquivar" role="menuitem">📦 ${projeto.arquivado ? "Desarquivar" : "Arquivar"}</button>
                <button type="button" class="item-dropdown-pasta perigo acao-excluir" role="menuitem">🗑️ Excluir Projeto</button>
              </div>
            </div>
          </div>
        </div>

        <div class="pasta-info">
          <h3 class="pasta-titulo">${escapeHtml(projeto.nome)}</h3>
          <div class="pasta-meta-linha">
            <span>${escapeHtml(textoFio)}</span>
            ${textoAgulha ? `<span>• ${escapeHtml(textoAgulha)}</span>` : ""}
          </div>
          <div class="pasta-fichas-badges">
            <span class="mini-pill-ficha" title="Carreiras no contador principal">🔢 ${carrPrincipal} carr</span>
            ${urlTutorial ? `<a href="${escapeHtml(urlTutorial)}" target="_blank" rel="noopener noreferrer" class="mini-pill-ficha mini-pill-tutorial acao-link-tutorial" title="Abrir tutorial do projeto">${rotuloTutPill}</a>` : ""}
            ${projeto.grafico && projeto.grafico.largura ? `<span class="mini-pill-ficha" title="Gráfico / Pixel Art salvo">🎨 ${projeto.grafico.largura}×${projeto.grafico.altura}</span>` : ""}
            ${etapasTotal > 0 ? `<span class="mini-pill-ficha" title="Etapas concluídas">✅ ${etapasFeitas}/${etapasTotal}</span>` : ""}
            ${projeto.tempo_gasto_seg > 0 ? `<span class="mini-pill-ficha" title="Tempo registrado">⏱️ ${formatarTempo(projeto.tempo_gasto_seg)}</span>` : ""}
            ${projeto.prazo_estimado ? `<span class="mini-pill-ficha" title="Prazo estimado">📅 ${escapeHtml(formatarDataBr(projeto.prazo_estimado))}</span>` : ""}
          </div>
          <div class="pasta-rodape-prog">
            <span>Progresso</span>
            <span>${progresso}%</span>
          </div>
        </div>

        <div class="pasta-progresso-base">
          <div class="pasta-progresso-fill ${progresso >= 100 ? "completo" : ""}" style="width: ${progresso}%"></div>
        </div>
      </div>
    `;

    // Clique na pasta dispara a animação de abrir a pasta e tirar os arquivos de dentro!
    card.addEventListener("click", (e) => {
      if (e.target.closest(".pasta-acoes-topo-dir") || e.target.closest(".acao-link-tutorial")) return;
      abrirTelinhaPasta(projeto.id);
    });

    card.querySelector(".btn-pasta-excluir-rapido")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fecharTodosDropdownsPasta();
      solicitarExclusao(projeto.id);
    });

    card.querySelector(".acao-link-tutorial")?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      abrirLinkExterno(urlTutorial);
    });

    card.querySelector(".acao-tutorial")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fecharTodosDropdownsPasta();
      abrirLinkExterno(urlTutorial);
    });

    // Menu (...)
    const btnMenu = card.querySelector(".btn-pasta-menu");
    const dropdown = card.querySelector(".dropdown-pasta-card");
    btnMenu?.addEventListener("click", (e) => {
      e.stopPropagation();
      const estavaAberto = dropdown?.classList.contains("aberto");
      fecharTodosDropdownsPasta();
      if (!estavaAberto) dropdown?.classList.add("aberto");
    });

    card.querySelector(".acao-abrir-ws")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fecharTodosDropdownsPasta();
      abrirWorkspacePorId(projeto.id);
    });

    card.querySelector(".acao-retirar")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fecharTodosDropdownsPasta();
      const estaNaBancada = ctx()?.obterProjetoAtivoId() !== null && Number(ctx()?.obterProjetoAtivoId()) === Number(projeto.id);
      if (estaNaBancada) {
        executarGuardarProjeto();
      } else {
        executarRetirarProjeto(projeto);
      }
    });

    card.querySelector(".acao-editar")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fecharTodosDropdownsPasta();
      abrirDrawerForm(projeto);
    });

    card.querySelector(".acao-duplicar")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fecharTodosDropdownsPasta();
      duplicarProjeto(projeto.id);
    });

    card.querySelector(".acao-arquivar")?.addEventListener("click", async (e) => {
      e.stopPropagation();
      fecharTodosDropdownsPasta();
      projeto.arquivado = !projeto.arquivado;
      await salvarProjeto(projeto);
      mostrarToast(projeto.arquivado ? "📦 Pasta arquivada." : "📂 Pasta restaurada do arquivo.");
    });

    card.querySelector(".acao-excluir")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fecharTodosDropdownsPasta();
      solicitarExclusao(projeto.id);
    });

    return card;
  }

  function fecharTodosDropdownsPasta() {
    document.querySelectorAll(".dropdown-pasta-card.aberto").forEach((d) => d.classList.remove("aberto"));
  }

  // ==========================================================================
  // PARTE 3: ANIMAÇÃO DE ABRIR A PASTA (ARQUIVOS SAINDO) + BOTÃO "RETIRAR"
  // ==========================================================================

  function abrirTelinhaPasta(id) {
    const p = obterProjetoPorId(id);
    if (!p) return;
    projetoPastaAbertaId = p.id;

    const modal = document.getElementById("modal-pasta-aberta");
    const palco = document.getElementById("palco-pasta-aberta");
    if (!modal || !palco) return;

    palco.classList.remove("animando-retirar");

    const metaStatus = ctx()?.METADADOS_STATUS[p.status] || { rotulo: "Na Fila", cor: "#7aa2f7" };
    const metaCat = ctx()?.METADADOS_CATEGORIA[p.categoria] || { rotulo: "Amigurumi", icone: "🧸" };
    const progresso = calcularProgresso(p);
    const naBancada = ctx()?.obterProjetoAtivoId() !== null && Number(ctx()?.obterProjetoAtivoId()) === Number(p.id);

    const thumb = document.getElementById("dossie-capa-thumb");
    if (thumb) {
      thumb.innerHTML = p.foto_capa
        ? `<img src="${p.foto_capa}" alt="${escapeHtml(p.nome)}" />`
        : `<span>${metaCat.icone}</span>`;
    }

    document.getElementById("dossie-categoria").textContent = `${metaCat.icone} ${metaCat.rotulo}`;
    document.getElementById("dossie-status-dot").style.backgroundColor = metaStatus.cor;
    document.getElementById("dossie-status-texto").textContent = metaStatus.rotulo;
    document.getElementById("dossie-ativo-pill").style.display = naBancada ? "inline-flex" : "none";
    const dossieLinkTut = document.getElementById("dossie-link-tutorial");
    const linksTutDossie = Array.isArray(p.links_tutoriais) ? p.links_tutoriais : [];
    const urlTutDossie = normalizarUrlSegura(linksTutDossie[0]?.url || p.link_tutorial);
    if (dossieLinkTut) {
      if (urlTutDossie) {
        dossieLinkTut.href = urlTutDossie;
        dossieLinkTut.textContent = linksTutDossie.length > 1 ? `🎬 Tutoriais (${linksTutDossie.length}) ↗` : "🎬 Tutorial ↗";
        dossieLinkTut.style.display = "inline-flex";
      } else {
        dossieLinkTut.href = "#";
        dossieLinkTut.style.display = "none";
      }
    }
    document.getElementById("pasta-aberta-titulo").textContent = p.nome;
    document.getElementById("bolso-pasta-etiqueta").textContent = `PASTA • ${metaCat.rotulo.toUpperCase()}`;

    const partesSub = [];
    if (p.cliente) partesSub.push(`Cliente: ${p.cliente}`);
    if (p.data_inicio) partesSub.push(`Início: ${formatarDataBr(p.data_inicio)}`);
    if (p.prazo_estimado) partesSub.push(`Prazo: ${formatarDataBr(p.prazo_estimado)}`);
    document.getElementById("dossie-subinfo").textContent =
      partesSub.length > 0 ? partesSub.join(" • ") : "Clique em Retirar para distribuir todas as fichas nas ferramentas";

    document.getElementById("dossie-progresso-fill").style.width = `${progresso}%`;
    document.getElementById("dossie-progresso-pct").textContent = `${progresso}%`;

    // Preenche cada ficha / arquivo que saiu de dentro da pasta
    const conts = p.contadores || [];
    const totalCarr = conts.reduce((acc, c) => acc + (Number(c.carreiras) || 0), 0);
    document.getElementById("dossie-ficha-contadores").innerHTML =
      conts.length > 0
        ? `<strong>${conts.length} contador(es)</strong><br>${escapeHtml(conts[0].nome)}: ${conts[0].carreiras} carr (Total: ${totalCarr})`
        : "Pronto para iniciar contagem";

    const linhasRec = (p.receita?.texto || "").split("\n").filter((l) => l.trim() !== "");
    const tutExtra = urlTutDossie ? `<br><span style="color:#9ec0ff">🎬 Tutorial vinculado</span>` : "";
    if (p.receita?.arquivo_nome) {
      document.getElementById("dossie-ficha-receita").innerHTML = `<strong>📎 ${escapeHtml(p.receita.arquivo_nome)}</strong><br>Régua salva em ${Math.round(p.receita.regua_pct || 18)}%${tutExtra}`;
    } else if (linhasRec.length > 0) {
      const idxL = Math.min(p.receita.linha_atual || 0, linhasRec.length - 1);
      document.getElementById("dossie-ficha-receita").innerHTML = `<strong>Linha ${idxL + 1} de ${linhasRec.length}</strong><br>${escapeHtml(linhasRec[idxL].slice(0, 62))}${tutExtra}`;
    } else if (urlTutDossie) {
      document.getElementById("dossie-ficha-receita").innerHTML = `<strong>🎬 Tutorial salvo</strong><br>${escapeHtml(p.link_tutorial.slice(0, 52))}`;
    } else {
      document.getElementById("dossie-ficha-receita").textContent = "Nenhuma receita ou anotação registrada ainda";
    }

    const fios = p.materiais?.fios || [];
    const agPrimD = p.materiais?.agulha_mm || p.materiais?.agulha_nome || "";
    const agSecD = p.materiais?.agulha_secundaria_mm || p.materiais?.agulha_secundaria_nome || "";
    const agTxt = agPrimD && agSecD ? `${agPrimD} + ${agSecD}` : agPrimD || agSecD || "Não informada";
    const nomesFiosResumo = fios
      .slice(0, 2)
      .map((f) => `${escapeHtml(f.nome)}${f.cor ? ` (${escapeHtml(f.cor)})` : ""}`)
      .join(", ");
    const extrasFios = fios.length > 2 ? ` +${fios.length - 2}` : "";
    document.getElementById("dossie-ficha-materiais").innerHTML =
      fios.length > 0
        ? `<strong>${fios.length} fio(s)</strong> • Agulha ${escapeHtml(agTxt)}<br>${nomesFiosResumo}${extrasFios}`
        : `Agulha: <strong>${escapeHtml(agTxt)}</strong><br>Sem fios vinculados`;

    const feitas = (p.etapas || []).filter((e) => e.concluida).length;
    const totalEt = (p.etapas || []).length;
    document.getElementById("dossie-ficha-etapas").innerHTML =
      totalEt > 0
        ? `<strong>${feitas} de ${totalEt} etapas</strong> concluídas<br>Progresso: ${progresso}%`
        : `Sem checklist cadastrado<br>Progresso: ${progresso}%`;

    const am = p.amostra || {};
    document.getElementById("dossie-ficha-amostra").innerHTML =
      am.pontos && am.carreiras
        ? `<strong>${am.pontos} pts × ${am.carreiras} carr</strong><br>${am.largura || 10}×${am.altura || 10} ${am.unidade || "cm"}`
        : "Sem tensão registrada ainda";

    const prec = p.precificacao || {};
    document.getElementById("dossie-ficha-precificacao").innerHTML = `<strong>⏱️ ${formatarTempo(p.tempo_gasto_seg)}</strong><br>${
      prec.precoVenda > 0 ? `Venda sugerida: ${formatarMoeda(prec.precoVenda)}` : "Pronto para precificar"
    }`;

    const grafEl = document.getElementById("dossie-ficha-grafico");
    if (grafEl) {
      const g = p.grafico || {};
      const nCores = Array.isArray(g.paleta) ? g.paleta.length : 0;
      grafEl.innerHTML =
        g.largura && g.altura
          ? `<strong>${g.largura} × ${g.altura}</strong> (${nCores} cores)<br>Carreira ativa: ${g.carreiraAtual || 1}/${g.altura}`
          : "Nenhum gráfico vinculado ainda";
    }

    // Reinicia animação dos arquivos saindo da pasta
    const telinha = document.getElementById("telinha-dossie-pasta");
    if (telinha) {
      telinha.style.animation = "none";
      void telinha.offsetWidth;
      telinha.style.animation = "";
    }
    palco.querySelectorAll(".ficha-arquivo").forEach((f) => {
      f.style.animation = "none";
      void f.offsetWidth;
      f.style.animation = "";
    });

    modal.style.display = "flex";
  }

  function fecharTelinhaPasta() {
    const modal = document.getElementById("modal-pasta-aberta");
    if (modal) modal.style.display = "none";
    projetoPastaAbertaId = null;
  }

  // Botão "Retirar": anima as fichas saindo para fora e distribui para TODAS as ferramentas
  async function executarRetirarProjeto(projeto, comAnimacaoModal = false) {
    if (!projeto) return;
    if (comAnimacaoModal) {
      const palco = document.getElementById("palco-pasta-aberta");
      if (palco) palco.classList.add("animando-retirar");
      await new Promise((r) => setTimeout(r, 420));
      fecharTelinhaPasta();
    }

    if (ctx()) {
      await ctx().retirarProjeto(projeto, { origem: "botao-retirar" });
    }

    aplicarFiltros(false);
    if (obterWorkspaceId() && Number(obterWorkspaceId()) === Number(projeto.id)) {
      atualizarBotaoRetirarWorkspace(projeto);
    }
    mostrarToast(`📤 "${projeto.nome}" retirado! Dados distribuídos para todas as ferramentas.`);
  }

  // ==========================================================================

  async function executarGuardarProjeto(comAnimacao = false) {
    if (!ctx() || typeof ctx().guardarProjeto !== "function") return;
    const ativoAntes = ctx().obterProjetoAtivo();
    const nome = ativoAntes?.nome || "Projeto";
    if (comAnimacao) {
      fecharTelinhaPasta();
    }
    const salvo = await ctx().guardarProjeto({ origem: "gerenciador-guardar" });
    if (salvo) {
      const norm = normalizar(salvo);
      const idx = projetosCache.findIndex((p) => Number(p.id) === Number(norm.id));
      if (idx !== -1) projetosCache[idx] = norm;
    }
    aplicarFiltros(false);
    const wsId = obterWorkspaceId();
    if (wsId) {
      const p = obterProjetoPorId(wsId);
      if (p) renderizarWorkspace(p);
    }
    mostrarToast(`📥 "${nome}" guardado! Alterações salvas e ferramentas limpas.`);
  }

  const workspaceMgr = ProjetosWorkspace.criarGerenciadorWorkspace({
    ctx,
    obterProjetoPorId,
    salvarProjeto,
    agendarSalvarWorkspace,
    aplicarFiltros,
    fecharTelinhaPasta,
    abrirDrawerForm: (...a) => abrirDrawerForm(...a),
    solicitarExclusao: (...a) => solicitarExclusao(...a),
    executarRetirarProjeto,
    executarGuardarProjeto,
    verificarEOfertarBaixaEstoque: (...a) => verificarEOfertarBaixaEstoque(...a),
    carregarDependenciasInventarios,
    fecharModalExclusao: (...a) => fecharModalExclusao(...a),
    fecharModalBaixaEstoque: (...a) => fecharModalBaixaEstoque(...a),
    obterFiosCache: () => fiosCache,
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
  });

  const {
    obterWorkspaceId,
    abrirWorkspacePorId,
    voltarParaDashboard,
    renderizarWorkspace,
    atualizarBotaoRetirarWorkspace,
    vincularEventosWorkspace
  } = workspaceMgr;
  // PARTE 5: DRAWER CRIAR / EDITAR PROJETO (ACCORDIONS) + EXCLUSÃO
  // ==========================================================================

  function atualizarPreviewCapaForm(dataUrl) {
    const ph = document.getElementById("upload-capa-placeholder");
    const prev = document.getElementById("upload-capa-preview");
    const img = document.getElementById("upload-capa-img");
    const inp = document.getElementById("proj-capa-input");
    if (dataUrl) {
      if (img) img.src = dataUrl;
      if (prev) prev.style.display = "block";
      if (ph) ph.style.display = "none";
    } else {
      if (img) img.src = "";
      if (prev) prev.style.display = "none";
      if (ph) ph.style.display = "flex";
      if (inp) inp.value = "";
    }
  }

  function renderizarLinksFormTemp() {
    const lista = document.getElementById("proj-links-tutoriais-lista");
    if (!lista) return;
    lista.innerHTML = "";
    if (linksFormTemp.length === 0) {
      lista.innerHTML = `<p class="proj-lista-vazia-hint">Nenhum link adicionado. Clique em "+ Adicionar link" para salvar vídeos, blogs ou receitas.</p>`;
      return;
    }
    linksFormTemp.forEach((lk, idx) => {
      const row = document.createElement("div");
      row.className = "proj-link-row";
      row.innerHTML = `
        <input type="text" class="input-proj proj-link-titulo-inp" placeholder="Rótulo (ex.: Parte 1)" value="${escapeHtml(lk.titulo || "")}" />
        <input type="url" class="input-proj proj-link-url-inp" placeholder="https://youtube.com/..." value="${escapeHtml(lk.url || "")}" inputmode="url" autocomplete="off" />
        <div class="proj-link-row-acoes">
          <button type="button" class="btn-proj-link-icone btn-abrir-lk" title="Abrir link" aria-label="Abrir link">↗</button>
          <button type="button" class="btn-proj-link-icone perigo btn-rem-lk" title="Remover link" aria-label="Remover link">&times;</button>
        </div>
      `;
      row.querySelector(".proj-link-titulo-inp")?.addEventListener("input", (e) => {
        linksFormTemp[idx].titulo = e.target.value;
      });
      row.querySelector(".proj-link-url-inp")?.addEventListener("input", (e) => {
        linksFormTemp[idx].url = e.target.value;
      });
      row.querySelector(".btn-abrir-lk")?.addEventListener("click", () => {
        const u = normalizarUrlSegura(linksFormTemp[idx].url);
        if (u) abrirLinkExterno(u);
        else mostrarToast("Informe uma URL válida (http:// ou https://).");
      });
      row.querySelector(".btn-rem-lk")?.addEventListener("click", () => {
        linksFormTemp.splice(idx, 1);
        renderizarLinksFormTemp();
      });
      lista.appendChild(row);
    });
  }

  function renderizarFiosFormTemp() {
    const lista = document.getElementById("proj-fios-form-lista");
    if (!lista) return;
    lista.innerHTML = "";
    if (fiosFormTemp.length === 0) {
      lista.innerHTML = `<p class="proj-lista-vazia-hint">Nenhum fio adicionado ainda. Selecione do estoque ou informe um fio avulso abaixo.</p>`;
      return;
    }
    fiosFormTemp.forEach((f, idx) => {
      const card = document.createElement("div");
      card.className = "proj-fio-form-item";
      const un = f.unidade === "g" ? "g" : "nov.";
      const detalhes = [f.marca, f.cor ? `Cor: ${f.cor}` : "", f.lote ? `Lote: ${f.lote}` : "", f.quantidade ? `${f.quantidade} ${un}` : ""]
        .filter(Boolean)
        .join(" • ");
      const swatch = f.cor_hex
        ? `<span class="fio-cor-bolinha" style="background:${escapeHtml(f.cor_hex)}" aria-hidden="true"></span>`
        : `<span class="fio-cor-bolinha sem-cor" aria-hidden="true">🧶</span>`;
      card.innerHTML = `
        <div class="proj-fio-form-info">
          ${swatch}
          <div>
            <strong>${escapeHtml(f.nome || "Fio")}</strong>
            <span>${escapeHtml(detalhes || "Fio vinculado")}</span>
          </div>
        </div>
        <button type="button" class="btn-proj-link-icone perigo" title="Remover fio" aria-label="Remover fio">&times;</button>
      `;
      card.querySelector("button")?.addEventListener("click", () => {
        fiosFormTemp.splice(idx, 1);
        renderizarFiosFormTemp();
      });
      lista.appendChild(card);
    });
  }

  function adicionarFioFormTemp(silencioso = false) {
    const sel = document.getElementById("proj-fio-principal-select");
    const inpNome = document.getElementById("proj-fio-avulso-nome");
    const inpCor = document.getElementById("proj-fio-avulso-cor");
    const inpLote = document.getElementById("proj-fio-avulso-lote");
    const inpQtd = document.getElementById("proj-fio-avulso-qtd");
    const selUn = document.getElementById("proj-fio-avulso-unidade");

    const fioIdStr = sel?.value || "";
    const fioObj = fioIdStr ? fiosCache.find((f) => String(f.id) === fioIdStr) : null;
    const nome = (inpNome?.value || "").trim() || fioObj?.nome || "";
    if (!nome) {
      if (!silencioso) mostrarToast("Selecione um fio do estoque ou informe o nome do fio.");
      return false;
    }
    const qtd = parseFloat(inpQtd?.value);
    const unidade = selUn?.value === "g" ? "g" : "novelos";
    fiosFormTemp.push({
      id: `fio-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      fio_id: fioObj ? fioObj.id : null,
      nome,
      marca: fioObj?.marca || "",
      cor: (inpCor?.value || "").trim() || fioObj?.cor_nome || "",
      cor_hex: fioObj?.cor_hex || "",
      lote: (inpLote?.value || "").trim() || fioObj?.lote || "",
      quantidade: qtd > 0 ? qtd : 1,
      unidade,
      preco_pago: Number(fioObj?.preco_pago) || 0,
      peso_novelo_g: Number(fioObj?.peso_novelo_g) || 0
    });
    if (sel) sel.value = "";
    if (inpNome) inpNome.value = "";
    if (inpCor) inpCor.value = "";
    if (inpLote) inpLote.value = "";
    if (inpQtd) inpQtd.value = "1";
    if (selUn) selUn.value = "novelos";
    renderizarFiosFormTemp();
    return true;
  }

  async function abrirDrawerForm(dados = null) {
    await carregarDependenciasInventarios();
    const modal = document.getElementById("modal-form-projeto");
    const form = document.getElementById("form-projeto");
    const erro = document.getElementById("aviso-erro-proj");
    const titulo = document.getElementById("titulo-form-projeto");
    const accOpc = document.getElementById("accordion-materiais-prazos");
    if (!modal || !form) return;

    form.reset();
    if (erro) erro.style.display = "none";

    const edicao = Boolean(dados && dados.id);
    if (titulo) titulo.textContent = edicao ? "Editar Pasta do Projeto" : "Novo Projeto";
    const btnExcluirDrawer = document.getElementById("btn-excluir-form-projeto");
    if (btnExcluirDrawer) btnExcluirDrawer.style.display = edicao ? "inline-flex" : "none";

    document.getElementById("proj-id").value = edicao ? dados.id : "";
    document.getElementById("proj-nome").value = dados?.nome || "";
    const tecPadrao =
      typeof Configuracoes !== "undefined" && typeof Configuracoes.obterTecnicaEfetiva === "function"
        ? Configuracoes.obterTecnicaEfetiva()
        : "croche";
    const tecInicial = dados?.tecnica || tecPadrao;
    const catPadrao = tecInicial === "trico" ? "sueter_blusa" : "amigurumi";
    const selTec = document.getElementById("proj-tecnica");
    if (selTec) selTec.value = tecInicial;
    document.getElementById("proj-categoria").value = dados?.categoria || catPadrao;
    document.getElementById("proj-status").value = dados?.status || "em_andamento";

    // Links de tutorial (com migração automática do legado link_tutorial)
    const linksIniciais = Array.isArray(dados?.links_tutoriais) && dados.links_tutoriais.length > 0
      ? dados.links_tutoriais.map((l) => ({ titulo: l.titulo || "", url: l.url || "" }))
      : dados?.link_tutorial
        ? [{ titulo: "Tutorial", url: dados.link_tutorial }]
        : [];
    linksFormTemp = linksIniciais;
    renderizarLinksFormTemp();

    document.getElementById("proj-data-inicio").value = dados?.data_inicio || new Date().toISOString().slice(0, 10);
    document.getElementById("proj-prazo").value = dados?.prazo_estimado || "";
    document.getElementById("proj-cliente").value = dados?.cliente || "";
    document.getElementById("proj-agulha-select").value = dados?.materiais?.agulha_id ? String(dados.materiais.agulha_id) : "";
    document.getElementById("proj-agulha-mm").value = dados?.materiais?.agulha_mm || "";
    const selAgSec = document.getElementById("proj-agulha-sec-select");
    const inpAgSec = document.getElementById("proj-agulha-sec-mm");
    if (selAgSec) selAgSec.value = dados?.materiais?.agulha_secundaria_id ? String(dados.materiais.agulha_secundaria_id) : "";
    if (inpAgSec) inpAgSec.value = dados?.materiais?.agulha_secundaria_mm || "";

    fiosFormTemp = Array.isArray(dados?.materiais?.fios) ? dados.materiais.fios.map((f) => ({ ...f })) : [];
    renderizarFiosFormTemp();

    document.getElementById("proj-amostra-select").value = dados?.amostra_id ? String(dados.amostra_id) : "";
    document.getElementById("proj-etapas-iniciais").value = (dados?.etapas || []).map((e) => e.titulo).join("\n");
    document.getElementById("proj-observacoes").value = dados?.observacoes || "";

    fotoCapaFormBase64 = dados?.foto_capa || "";
    atualizarPreviewCapaForm(fotoCapaFormBase64);

    if (accOpc) accOpc.open = edicao;
    modal.style.display = "flex";
    setTimeout(() => document.getElementById("proj-nome")?.focus(), 80);
  }

  function fecharDrawerForm() {
    const modal = document.getElementById("modal-form-projeto");
    if (modal) modal.style.display = "none";
    fotoCapaFormBase64 = "";
  }

  async function submitFormProjeto(e) {
    e.preventDefault();
    const erro = document.getElementById("aviso-erro-proj");
    if (erro) erro.style.display = "none";

    const idVal = document.getElementById("proj-id").value;
    const nome = document.getElementById("proj-nome").value.trim();
    if (!nome) {
      if (erro) {
        erro.textContent = "Informe o nome do projeto para criar a pasta.";
        erro.style.display = "block";
      }
      document.getElementById("proj-nome")?.focus();
      return;
    }

    const existente = idVal ? obterProjetoPorId(idVal) : null;
    const tecnica = document.getElementById("proj-tecnica")?.value || "croche";
    const categoria = document.getElementById("proj-categoria").value || (tecnica === "trico" ? "sueter_blusa" : "amigurumi");
    const status = document.getElementById("proj-status").value || "em_andamento";

    // Valida múltiplos links de tutorial
    const linksTutoriaisValidos = [];
    for (const lk of linksFormTemp) {
      const urlBruta = String(lk.url || "").trim();
      if (!urlBruta) continue;
      const urlSeg = normalizarUrlSegura(urlBruta);
      if (!urlSeg) {
        if (erro) {
          erro.textContent = `Link de tutorial inválido: "${urlBruta}". Use http:// ou https://.`;
          erro.style.display = "block";
        }
        return;
      }
      linksTutoriaisValidos.push({
        titulo: String(lk.titulo || "").trim() || "Tutorial",
        url: urlSeg
      });
    }
    const linkTutorial = linksTutoriaisValidos[0]?.url || "";

    const dataInicio = document.getElementById("proj-data-inicio").value || "";
    const prazo = document.getElementById("proj-prazo").value || "";
    const cliente = document.getElementById("proj-cliente").value.trim();
    const observacoes = document.getElementById("proj-observacoes").value.trim();

    // Agulha principal e secundária
    const agIdStr = document.getElementById("proj-agulha-select").value;
    const agObj = agIdStr ? agulhasCache.find((a) => String(a.id) === agIdStr) : null;
    const agMmDigitado = document.getElementById("proj-agulha-mm").value.trim();
    const agMmFinal = agMmDigitado || (agObj?.atributos?.espessura_mm ? `${agObj.atributos.espessura_mm}mm` : "");

    const agSecIdStr = document.getElementById("proj-agulha-sec-select")?.value || "";
    const agSecObj = agSecIdStr ? agulhasCache.find((a) => String(a.id) === agSecIdStr) : null;
    const agSecMmDigitado = (document.getElementById("proj-agulha-sec-mm")?.value || "").trim();
    const agSecMmFinal = agSecMmDigitado || (agSecObj?.atributos?.espessura_mm ? `${agSecObj.atributos.espessura_mm}mm` : "");

    // Se o usuário selecionou/preencheu um fio no formulário sem clicar "+ Adicionar fio", inclui automaticamente
    adicionarFioFormTemp(true);
    const fiosLista = fiosFormTemp.map((f) => ({ ...f }));

    // Amostra vinculada do Banco de Amostras
    const amIdStr = document.getElementById("proj-amostra-select").value;
    const amObj = amIdStr ? amostrasCache.find((a) => String(a.id) === amIdStr) : null;
    let dadosAmostra = existente ? { ...(existente.amostra || {}) } : { tecnica };
    if (amObj) {
      dadosAmostra = {
        ...dadosAmostra,
        amostra_banco_id: amObj.id,
        tecnica: amObj.tecnica || tecnica,
        largura: amObj.largura_cm || 10,
        altura: amObj.altura_cm || 10,
        pontos: amObj.pontos,
        carreiras: amObj.carreiras,
        unidade: "cm"
      };
    }

    // Etapas (preserva concluídas pelo título ao editar)
    const linhasEtapas = document
      .getElementById("proj-etapas-iniciais")
      .value.split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
    const mapaFeitas = new Map((existente?.etapas || []).map((et) => [et.titulo.toLowerCase(), et.concluida]));
    const etapasFinais = linhasEtapas.map((tit, i) => ({
      id: `et-${Date.now()}-${i}`,
      titulo: tit,
      concluida: Boolean(mapaFeitas.get(tit.toLowerCase()))
    }));

    const registroBase = {
      ...(existente || {}),
      nome,
      tecnica,
      categoria,
      status,
      foto_capa: fotoCapaFormBase64 || "",
      links_tutoriais: linksTutoriaisValidos,
      link_tutorial: linkTutorial,
      data_inicio: dataInicio,
      prazo_estimado: prazo,
      cliente,
      observacoes,
      agulha_id: agObj ? Number(agObj.id) : null,
      amostra_id: amObj ? Number(amObj.id) : null,
      etapas: etapasFinais,
      materiais: {
        fios: fiosLista,
        agulha_id: agObj ? Number(agObj.id) : null,
        agulha_mm: agMmFinal,
        agulha_nome: agObj ? agObj.nome : agMmFinal ? `Agulha ${agMmFinal}` : "",
        agulha_secundaria_id: agSecObj ? Number(agSecObj.id) : null,
        agulha_secundaria_mm: agSecMmFinal,
        agulha_secundaria_nome: agSecObj ? agSecObj.nome : agSecMmFinal ? `Agulha ${agSecMmFinal}` : "",
        baixa_estoque_realizada: Boolean(existente?.materiais?.baixa_estoque_realizada)
      },
      amostra: dadosAmostra
    };
    if (existente?.id !== undefined) {
      registroBase.id = existente.id;
    } else {
      delete registroBase.id;
    }

    const registro = normalizar(registroBase);

    let salvo;
    try {
      salvo = await salvarProjeto(registro);
    } catch (err) {
      console.error("Erro ao salvar pasta do projeto:", err);
      const detalhe = err && err.message ? ` (${err.message})` : "";
      if (erro) {
        erro.textContent = `Não foi possível salvar a pasta do projeto${detalhe}.`;
        erro.style.display = "block";
      }
      mostrarToast("Erro ao salvar pasta do projeto.");
      return;
    }

    fecharDrawerForm();

    // Regra principal do usuário: ao criar um novo projeto, todas as ferramentas
    // já ficam ligadas a esse projeto e salvam as informações nele!
    const autoVincular = typeof Configuracoes === "undefined" || Configuracoes.obter("autoVincularProjeto") !== false;
    if (!existente && ctx() && autoVincular) {
      try {
        await ctx().retirarProjeto(salvo, { origem: "criacao" });
      } catch (errSync) {
        console.warn("Aviso ao vincular ferramentas após criação:", errSync);
      }
      aplicarFiltros(false);
      mostrarToast(`📂 "${salvo.nome}" criado e ligado a todas as ferramentas!`);
      abrirTelinhaPasta(salvo.id);
    } else {
      mostrarToast("✓ Pasta do projeto atualizada!");
      if (obterWorkspaceId() && Number(obterWorkspaceId()) === Number(salvo.id)) {
        renderizarWorkspace(salvo);
      }
      if (existente && existente.status !== "concluido" && salvo.status === "concluido") {
        verificarEOfertarBaixaEstoque(salvo);
      }
    }
  }

  async function duplicarProjeto(id) {
    const orig = obterProjetoPorId(id);
    if (!orig) return;
    const baseCopia = {
      ...orig,
      nome: `${orig.nome} (Cópia)`,
      status: "na_fila",
      arquivado: false,
      tempo_gasto_seg: 0,
      etapas: (orig.etapas || []).map((e, i) => ({ ...e, id: `et-${Date.now()}-${i}`, concluida: false })),
      criado_em: new Date().toISOString()
    };
    delete baseCopia.id;
    const copia = normalizar(baseCopia);
    await salvarProjeto(copia);
    mostrarToast(`📄 Projeto duplicado: "${copia.nome}"`);
  }

  function solicitarExclusao(id) {
    const p = obterProjetoPorId(id);
    if (!p) return;
    projetoParaExcluirId = p.id;
    const txt = document.getElementById("texto-excluir-proj");
    if (txt) {
      txt.innerHTML = `Deseja excluir permanentemente a pasta <strong>${escapeHtml(p.nome)}</strong>? Esta ação não pode ser desfeita.`;
    }
    const modal = document.getElementById("modal-excluir-projeto");
    if (modal) modal.style.display = "flex";
  }

  function fecharModalExclusao() {
    const modal = document.getElementById("modal-excluir-projeto");
    if (modal) modal.style.display = "none";
    projetoParaExcluirId = null;
  }

  async function confirmarExclusao() {
    if (projetoParaExcluirId === null) return;
    const id = projetoParaExcluirId;
    const copiaRemovida = obterProjetoPorId(id) ? JSON.parse(JSON.stringify(obterProjetoPorId(id))) : null;
    if (typeof HistoricoAcoes !== "undefined") {
      await HistoricoAcoes.salvarSnapshotAutomatico(`Antes de remover projeto "${copiaRemovida?.nome || id}"`, false);
    }
    if (typeof BancoDadosPT !== "undefined") {
      await BancoDadosPT.excluir(STORE_PROJETOS, id);
    }
    projetosCache = projetosCache.filter((p) => Number(p.id) !== Number(id));
    if (ctx()) ctx().sincronizarExterno(null, id);

    if (obterWorkspaceId() && Number(obterWorkspaceId()) === Number(id)) {
      voltarParaDashboard();
    }
    fecharModalExclusao();
    atualizarFiltroFiosDisponiveis();
    atualizarContadoresChips();
    aplicarFiltros(false);
    if (copiaRemovida && typeof HistoricoAcoes !== "undefined") {
      HistoricoAcoes.registrar({
        titulo: `Projeto "${copiaRemovida.nome}" removido`,
        desfazer: async () => {
          const restaurado = await BancoDadosPT.salvar(STORE_PROJETOS, copiaRemovida);
          projetosCache.unshift(normalizar(restaurado || copiaRemovida));
          atualizarFiltroFiosDisponiveis();
          atualizarContadoresChips();
          aplicarFiltros(false);
        }
      });
    } else {
      mostrarToast("Pasta removida.");
    }
  }

  // ==========================================================================
  // PARTE 5B: BAIXA AUTOMÁTICA NO ESTOQUE AO CONCLUIR PROJETO
  // ==========================================================================
  function arredondar1(v) {
    return Math.round((Number(v) || 0) * 10) / 10;
  }

  async function coletarItensParaBaixa(projeto) {
    if (!projeto || typeof BancoDadosPT === "undefined") return [];
    const [fiosEst, bibEst] = await Promise.all([
      BancoDadosPT.obterTodos(STORE_FIOS).catch(() => []),
      BancoDadosPT.obterTodos(STORE_BIBLIOTECA).catch(() => [])
    ]);

    const mapaFios = new Map();
    const adicionarFio = (fioEst, qtdUsada, unidade = "un") => {
      if (!fioEst) return;
      const atual = Number(fioEst.quantidade) || 0;
      if (atual <= 0) return;

      let novelosDescontar = 0;
      let etiquetaDesconto = "";
      if (unidade === "g") {
        const pesoUn = Number(fioEst.peso_novelo_g) || 100;
        novelosDescontar = arredondar1(qtdUsada / pesoUn);
        if (novelosDescontar <= 0) novelosDescontar = 0.1;
        etiquetaDesconto = `−${qtdUsada}g (~${novelosDescontar} nov.)`;
      } else {
        novelosDescontar = arredondar1(qtdUsada);
        if (novelosDescontar <= 0) return;
        etiquetaDesconto = `−${novelosDescontar} nov.`;
      }

      const prev = mapaFios.get(fioEst.id);
      if (prev) {
        prev.deducao = arredondar1(prev.deducao + novelosDescontar);
        prev.restante = Math.max(0, arredondar1(prev.atual - prev.deducao));
        prev.etiqueta = `−${prev.deducao} nov.`;
      } else {
        const restante = Math.max(0, arredondar1(atual - novelosDescontar));
        mapaFios.set(fioEst.id, {
          chave: `fio-${fioEst.id}`,
          tipo: "fio",
          id: fioEst.id,
          registro: fioEst,
          icone: "🧶",
          nome: fioEst.cor_nome ? `${fioEst.nome} — ${fioEst.cor_nome}` : fioEst.nome,
          atual,
          deducao: novelosDescontar,
          restante,
          unidade: "nov.",
          etiqueta: etiquetaDesconto
        });
      }
    };

    const linhasPrec = Array.isArray(projeto.precificacao?.linhas) ? projeto.precificacao.linhas : [];
    const fiosUsadosPrec = new Set();
    linhasPrec.forEach((l) => {
      if (!l || !l.fio_id) return;
      const qtd = parseFloat(l.qtd);
      if (!(qtd > 0)) return;
      const fEst = fiosEst.find((f) => Number(f.id) === Number(l.fio_id));
      if (fEst) {
        fiosUsadosPrec.add(Number(fEst.id));
        adicionarFio(fEst, qtd, l.unidade === "g" ? "g" : "un");
      }
    });

    (projeto.materiais?.fios || []).forEach((f) => {
      const qtd = Number(f.quantidade) || 1;
      let fEst = f.fio_id ? fiosEst.find((item) => Number(item.id) === Number(f.fio_id)) : null;
      if (!fEst && f.nome) {
        const alvoNome = f.nome.trim().toLowerCase();
        fEst = fiosEst.find((item) => (item.nome || "").trim().toLowerCase() === alvoNome);
      }
      if (fEst && !fiosUsadosPrec.has(Number(fEst.id))) {
        adicionarFio(fEst, qtd, f.unidade === "g" ? "g" : "un");
      }
    });

    const itens = Array.from(mapaFios.values());

    // Aviamentos vinculados na precificação do projeto
    const avList = Array.isArray(projeto.precificacao?.aviamentos) ? projeto.precificacao.aviamentos : [];
    avList.forEach((av) => {
      const qtd = Number(av.quantidade) || 0;
      if (!av.id || qtd <= 0) return;
      const itemBib = bibEst.find((b) => Number(b.id) === Number(av.id) && b.categoria === "aviamento");
      if (!itemBib) return;
      const atual = Number(itemBib.atributos?.quantidade_atual) || 0;
      if (atual <= 0) return;
      const un = itemBib.atributos?.unidade || av.unidade || "un";
      const restante = Math.max(0, arredondar1(atual - qtd));
      itens.push({
        chave: `av-${itemBib.id}`,
        tipo: "aviamento",
        id: itemBib.id,
        registro: itemBib,
        icone: "🎀",
        nome: itemBib.nome,
        atual,
        deducao: qtd,
        restante,
        unidade: un,
        etiqueta: `−${qtd} ${un}`
      });
    });

    return itens;
  }

  function fecharModalBaixaEstoque() {
    const modal = document.getElementById("modal-baixa-estoque-proj");
    if (modal) modal.style.display = "none";
    projetoPendenteBaixa = null;
    itensPendentesBaixa = [];
  }

  async function verificarEOfertarBaixaEstoque(projeto) {
    if (!projeto || projeto.materiais?.baixa_estoque_realizada) return;
    const itens = await coletarItensParaBaixa(projeto);
    if (!itens.length) return;

    projetoPendenteBaixa = projeto;
    itensPendentesBaixa = itens;

    const listaEl = document.getElementById("lista-itens-baixa-estoque");
    const modal = document.getElementById("modal-baixa-estoque-proj");
    if (!listaEl || !modal) return;

    listaEl.innerHTML = itens
      .map(
        (it, idx) => `
          <label class="item-baixa-estoque">
            <input type="checkbox" data-baixa-idx="${idx}" checked />
            <div class="item-baixa-info">
              <strong>${it.icone} ${escapeHtml(it.nome)}</strong>
              <span>Estoque: ${it.atual} ${escapeHtml(it.unidade)} → ${it.restante} ${escapeHtml(it.unidade)}</span>
            </div>
            <span class="item-baixa-badge">${escapeHtml(it.etiqueta)}</span>
          </label>
        `
      )
      .join("");

    modal.style.display = "flex";
  }

  async function executarBaixaEstoque() {
    if (!projetoPendenteBaixa || !itensPendentesBaixa.length) {
      fecharModalBaixaEstoque();
      return;
    }

    const listaEl = document.getElementById("lista-itens-baixa-estoque");
    const marcados = listaEl
      ? Array.from(listaEl.querySelectorAll('input[type="checkbox"]:checked'))
          .map((chk) => Number(chk.dataset.baixaIdx))
          .filter((idx) => !Number.isNaN(idx) && itensPendentesBaixa[idx])
      : [];

    if (!marcados.length) {
      fecharModalBaixaEstoque();
      return;
    }

    if (typeof HistoricoAcoes !== "undefined") {
      await HistoricoAcoes.salvarSnapshotAutomatico(`Antes da baixa de estoque (${projetoPendenteBaixa?.nome || "Projeto"})`, true);
    }

    let totalFios = 0;
    let totalAv = 0;

    for (const idx of marcados) {
      const it = itensPendentesBaixa[idx];
      try {
        if (it.tipo === "fio") {
          const fioAtualizado = {
            ...it.registro,
            quantidade: it.restante,
            atualizado_em: new Date().toISOString()
          };
          await BancoDadosPT.salvar(STORE_FIOS, fioAtualizado);
          totalFios++;
        } else if (it.tipo === "aviamento") {
          if (typeof InventarioAgulhas !== "undefined" && typeof InventarioAgulhas.darBaixaAviamento === "function") {
            await InventarioAgulhas.darBaixaAviamento(it.id, it.deducao);
          } else {
            const bibAtualizado = {
              ...it.registro,
              atributos: {
                ...(it.registro.atributos || {}),
                quantidade_atual: it.restante
              },
              atualizado_em: new Date().toISOString()
            };
            await BancoDadosPT.salvar(STORE_BIBLIOTECA, bibAtualizado);
          }
          totalAv++;
        }
      } catch (err) {
        console.warn("Falha ao dar baixa no item do estoque:", it.nome, err);
      }
    }

    const proj = obterProjetoPorId(projetoPendenteBaixa.id) || projetoPendenteBaixa;
    proj.materiais = proj.materiais || {};
    proj.materiais.baixa_estoque_realizada = true;
    await salvarProjeto(proj, { silencioso: true });

    if (totalFios > 0) {
      if (typeof InventarioFios !== "undefined" && typeof InventarioFios.recarregar === "function") {
        await InventarioFios.recarregar();
      }
      window.dispatchEvent(new CustomEvent("ponto-trama:fios-atualizados"));
    }
    if (totalAv > 0) {
      if (typeof InventarioAgulhas !== "undefined" && typeof InventarioAgulhas.recarregar === "function") {
        await InventarioAgulhas.recarregar();
      }
      window.dispatchEvent(new CustomEvent("ponto-trama:biblioteca-atualizada"));
    }

    await carregarDependenciasInventarios();
    fecharModalBaixaEstoque();

    const partes = [];
    if (totalFios > 0) partes.push(`${totalFios} fio(s)`);
    if (totalAv > 0) partes.push(`${totalAv} aviamento(s)`);
    mostrarToast(`✓ Estoque atualizado: baixa realizada em ${partes.join(" e ")}!`);
  }

  // ==========================================================================
  // PARTE 6: EVENTOS E INICIALIZAÇÃO
  // ==========================================================================

  function vincularEventos() {
    // Botões Novo Projeto
    document.getElementById("btn-novo-projeto-header")?.addEventListener("click", () => abrirDrawerForm(null));
    document.getElementById("btn-vazio-novo-projeto")?.addEventListener("click", () => abrirDrawerForm(null));

    // Evento vindo da Home ("+ Novo projeto")
    window.addEventListener("ponto-trama:novo-projeto", () => {
      voltarParaDashboard();
      abrirDrawerForm(null);
    });

    // Busca e Filtros
    const busca = document.getElementById("busca-projetos");
    if (busca) {
      const deb = typeof BancoDadosPT !== "undefined" ? BancoDadosPT.debounce(() => aplicarFiltros(false), 80) : () => aplicarFiltros(false);
      busca.addEventListener("input", deb);
    }
    document.getElementById("filtro-categoria-projetos")?.addEventListener("change", () => aplicarFiltros(true));
    document.getElementById("filtro-fio-projetos")?.addEventListener("change", () => aplicarFiltros(true));
    document.getElementById("btn-limpar-filtros-projetos")?.addEventListener("click", limparFiltros);

    document.querySelectorAll("#chips-status-projetos .chip-status-proj").forEach((chip) => {
      chip.addEventListener("click", () => {
        filtroStatusAtivo = chip.dataset.status || "todos";
        document.querySelectorAll("#chips-status-projetos .chip-status-proj").forEach((c) => {
          c.classList.toggle("ativo", c === chip);
        });
        aplicarFiltros(true);
      });
    });

    // Overlay Telinha da Pasta Aberta
    document.getElementById("btn-fechar-pasta-aberta")?.addEventListener("click", fecharTelinhaPasta);
    document.getElementById("modal-pasta-aberta")?.addEventListener("click", (e) => {
      if (e.target.id === "modal-pasta-aberta") fecharTelinhaPasta();
    });
    document.getElementById("btn-dossie-editar")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoPastaAbertaId);
      fecharTelinhaPasta();
      if (p) abrirDrawerForm(p);
    });
    document.getElementById("btn-dossie-excluir")?.addEventListener("click", () => {
      const id = projetoPastaAbertaId;
      fecharTelinhaPasta();
      if (id !== null) solicitarExclusao(id);
    });
    document.getElementById("dossie-link-tutorial")?.addEventListener("click", (e) => {
      const p = obterProjetoPorId(projetoPastaAbertaId);
      if (p?.link_tutorial) {
        e.preventDefault();
        abrirLinkExterno(p.link_tutorial);
      }
    });
    document.getElementById("btn-dossie-abrir-workspace")?.addEventListener("click", () => {
      if (projetoPastaAbertaId !== null) abrirWorkspacePorId(projetoPastaAbertaId);
    });
    document.getElementById("btn-dossie-retirar")?.addEventListener("click", () => {
      const p = obterProjetoPorId(projetoPastaAbertaId);
      if (p) executarRetirarProjeto(p, true);
    });


    vincularEventosWorkspace();

    document.getElementById("btn-fechar-form-projeto")?.addEventListener("click", fecharDrawerForm);
    document.getElementById("btn-cancelar-form-projeto")?.addEventListener("click", fecharDrawerForm);
    document.getElementById("btn-excluir-form-projeto")?.addEventListener("click", () => {
      const idVal = document.getElementById("proj-id")?.value;
      if (!idVal) return;
      fecharDrawerForm();
      solicitarExclusao(Number(idVal));
    });
    document.getElementById("modal-form-projeto")?.addEventListener("click", (e) => {
      if (e.target.id === "modal-form-projeto") fecharDrawerForm();
    });
    document.getElementById("form-projeto")?.addEventListener("submit", submitFormProjeto);

    document.getElementById("proj-agulha-select")?.addEventListener("change", (e) => {
      const ag = agulhasCache.find((a) => String(a.id) === e.target.value);
      if (ag?.atributos?.espessura_mm) {
        document.getElementById("proj-agulha-mm").value = `${ag.atributos.espessura_mm}mm`;
      }
    });
    document.getElementById("proj-agulha-sec-select")?.addEventListener("change", (e) => {
      const ag = agulhasCache.find((a) => String(a.id) === e.target.value);
      if (ag?.atributos?.espessura_mm) {
        const inp = document.getElementById("proj-agulha-sec-mm");
        if (inp) inp.value = `${ag.atributos.espessura_mm}mm`;
      }
    });
    document.getElementById("proj-fio-principal-select")?.addEventListener("change", (e) => {
      const f = fiosCache.find((item) => String(item.id) === e.target.value);
      if (!f) return;
      const n = document.getElementById("proj-fio-avulso-nome");
      const c = document.getElementById("proj-fio-avulso-cor");
      const l = document.getElementById("proj-fio-avulso-lote");
      if (n) n.value = f.nome || "";
      if (c) c.value = f.cor_nome || "";
      if (l) l.value = f.lote || "";
    });
    document.getElementById("btn-proj-add-fio")?.addEventListener("click", () => adicionarFioFormTemp(false));
    document.getElementById("btn-proj-add-link")?.addEventListener("click", () => {
      linksFormTemp.push({ titulo: "", url: "" });
      renderizarLinksFormTemp();
      const inputs = document.querySelectorAll("#proj-links-tutoriais-lista .proj-link-url-inp");
      inputs[inputs.length - 1]?.focus();
    });

    document.getElementById("btn-sugerir-etapas-cat")?.addEventListener("click", () => {
      const cat = document.getElementById("proj-categoria")?.value || "amigurumi";
      const lista = ETAPAS_SUGERIDAS[cat] || ETAPAS_SUGERIDAS.amigurumi;
      document.getElementById("proj-etapas-iniciais").value = lista.join("\n");
    });

    document.getElementById("proj-capa-input")?.addEventListener("change", async (e) => {
      const arq = e.target.files?.[0];
      if (!arq) return;
      try {
        fotoCapaFormBase64 = await comprimirImagem(arq, 780, 0.82);
        atualizarPreviewCapaForm(fotoCapaFormBase64);
      } catch {
        mostrarToast("Selecione uma imagem válida (PNG, JPG ou WEBP).");
      }
      e.target.value = "";
    });
    document.getElementById("btn-remover-capa-proj")?.addEventListener("click", (e) => {
      e.stopPropagation();
      fotoCapaFormBase64 = "";
      atualizarPreviewCapaForm("");
    });

    // Modais de Exclusão, Baixa de Estoque & Lightbox
    document.getElementById("btn-cancelar-exclusao-proj")?.addEventListener("click", fecharModalExclusao);
    document.getElementById("btn-confirmar-exclusao-proj")?.addEventListener("click", confirmarExclusao);
    document.getElementById("modal-excluir-projeto")?.addEventListener("click", (e) => {
      if (e.target.id === "modal-excluir-projeto") fecharModalExclusao();
    });

    document.getElementById("btn-cancelar-baixa-estoque")?.addEventListener("click", fecharModalBaixaEstoque);
    document.getElementById("btn-confirmar-baixa-estoque")?.addEventListener("click", executarBaixaEstoque);
    document.getElementById("modal-baixa-estoque-proj")?.addEventListener("click", (e) => {
      if (e.target.id === "modal-baixa-estoque-proj") fecharModalBaixaEstoque();
    });


    // Fecha dropdowns abertos ao clicar fora
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".pasta-menu-wrap")) fecharTodosDropdownsPasta();
    });
    window.addEventListener("ponto-trama:projeto-atualizado", (e) => {
      const proj = e.detail?.projeto;
      if (!proj) return;
      const norm = normalizar(proj);
      const idx = projetosCache.findIndex((p) => Number(p.id) === Number(norm.id));
      if (idx !== -1) projetosCache[idx] = norm;

      const secProj = document.getElementById("secao-projetos");
      const visivel = secProj && secProj.style.display !== "none";
      if (!visivel) {
        precisaAtualizarPainel = true;
        return;
      }

      if (obterWorkspaceId() && Number(obterWorkspaceId()) === Number(norm.id)) {
        renderizarWorkspace(norm);
      } else {
        aplicarFiltros(false);
      }
    });

    window.addEventListener("ponto-trama:ferramenta-alterada", (e) => {
      if (e.detail?.ferramenta === "projetos" && precisaAtualizarPainel) {
        precisaAtualizarPainel = false;
        if (obterWorkspaceId()) {
          const p = obterProjetoPorId(obterWorkspaceId());
          if (p) renderizarWorkspace(p);
        } else {
          aplicarFiltros(false);
        }
      }
    });

    window.addEventListener("ponto-trama:projeto-ativo-mudou", () => {
      const secProj = document.getElementById("secao-projetos");
      const visivel = secProj && secProj.style.display !== "none";
      if (!visivel) {
        precisaAtualizarPainel = true;
        return;
      }
      aplicarFiltros(false);
      if (obterWorkspaceId()) {
        const p = obterProjetoPorId(obterWorkspaceId());
        if (p) atualizarBotaoRetirarWorkspace(p);
      }
    });
  }

  async function init() {
    if (jaInicializado) return;
    jaInicializado = true;
    vincularEventos();
    await carregarDependenciasInventarios();
    await carregarProjetos(true);
  }

  return {
    init,
    abrirModalNovoProjeto: () => abrirDrawerForm(null),
    abrirWorkspacePorId,
    abrirTelinhaPasta,
    recarregar: () => carregarProjetos(false)
  };
})();
