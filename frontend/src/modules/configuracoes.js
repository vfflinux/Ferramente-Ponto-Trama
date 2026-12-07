// ==========================================================================
// PONTO & TRAMA - FERRAMENTA: CONFIGURAÇÕES
// - Perfil do Ateliê, Temas (Clássico / Noite / Claro), Escala de Fonte,
//   Redução de Animações, Estado Inicial da Barra Lateral
// - Padrões das Ferramentas (Som offline via Web Audio API, Vibração,
//   Wake Lock, Atalhos, Valor/Hora, Margem, Moeda, Unidade, Projetos)
// - Diagnóstico do Banco (SQLite / IndexedDB), Backup Completo (.json) com
//   Mesclar ou Substituir, Restauração de Padrões e Limpeza Seletiva Segura
// ==========================================================================

const Configuracoes = (() => {
  const STORAGE_KEY = "ponto_trama_configuracoes_v1";

  const PADROES = {
    nomeAtelie: "Ponto & Trama",
    assinaturaOrcamento: "",
    tecnicaPrincipal: "croche", // 'croche' | 'trico' | 'ambos'
    tema: "classico", // 'classico' | 'noite' | 'claro' | 'linho' | 'salvia' | 'ameixa' | 'mel' | 'floresta' | 'lavanda' | 'ardosia' | 'botanico' | 'safira'
    contraste: "escuro", // 'escuro' | 'claro'
    tamanhoFonte: "padrao", // 'compacto' | 'padrao' | 'grande'
    reduzirAnimacoes: false,
    aranhasAtelie: "discreto", // 'desligado' | 'raro' | 'discreto' | 'vivo'
    aranhasReagirCursor: true,
    sidebarInicial: "expandido", // 'expandido' | 'recolhido'
    ferramentasBarraLateral: [
      "projetos",
      "contador-carreiras",
      "receitas",
      "precificacao",
      "fios"
    ],
    somAlarme: true,
    alertaVisual: true,
    vibracao: true,
    manterTelaAcesa: false,
    atalhosTeclado: true,
    valorHoraPadrao: "",
    margemPadrao: 30,
    moeda: "BRL", // 'BRL' | 'USD' | 'EUR'
    unidadeMedida: "cm", // 'cm' | 'pol'
    autoVincularProjeto: true,
    autoAgulhaUso: true,
    confetes: true
  };

  let prefs = carregarPrefsStorage();
  let jaInicializado = false;
  let secaoAtiva = "todas";
  let wakeLockSentinela = null;
  let timerBadgeSalvo = null;
  let timerToast = null;


  function carregarPrefsStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...PADROES };
      const parsed = JSON.parse(raw);
      const mesclado = { ...PADROES, ...(parsed && typeof parsed === "object" ? parsed : {}) };
      if (parsed && typeof parsed === "object" && !("contraste" in parsed)) {
        if (parsed.tema === "claro" || parsed.tema === "linho" || parsed.tema === "salvia") {
          mesclado.contraste = "claro";
        }
      }
      return mesclado;
    } catch {
      return { ...PADROES };
    }
  }

  function espelharPrefsSqlite(payload) {
    if (typeof window === "undefined" || window.__PONTO_TRAMA_DESKTOP__ !== true) return;
    try {
      fetch("/api/preferencias", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }).catch(() => {});
    } catch {
      // ignora
    }
  }

  function salvarPrefsStorage(notificar = true) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignora erro de quota
    }

    espelharPrefsSqlite({ preferencias_app: prefs });

    if (notificar) {
      mostrarBadgeSalvo();
      window.dispatchEvent(new CustomEvent("ponto-trama:configuracoes-atualizadas", { detail: { ...prefs } }));
      if (!syncAplicandoRemoto && typeof agendarPushAoVivo === "function") {
        agendarPushAoVivo();
      }
    }
  }

  function obter(chave) {
    if (!chave) return { ...prefs };
    return chave in prefs ? prefs[chave] : PADROES[chave];
  }

  function atualizar(chave, valor) {
    prefs[chave] = valor;
    aplicarNoDOM(chave);
    salvarPrefsStorage(true);
  }

  // ==========================================================================
  // PARTE 1: APLICAÇÃO IMEDIATA NO DOM (TEMA, FONTE, ANIMAÇÕES, WAKE LOCK, SOM)
  // ==========================================================================

  function obterTecnicaEfetiva() {
    return prefs.tecnicaPrincipal === "trico" ? "trico" : "croche";
  }

  function obterSimboloMoeda() {
    if (prefs.moeda === "USD") return "$";
    if (prefs.moeda === "EUR") return "€";
    return "R$";
  }

  function aplicarNoDOM(chaveAlterada = null) {
    const root = document.documentElement;
    if (!root) return;

    if (!chaveAlterada || chaveAlterada === "nomeAtelie") {
      const nome = (prefs.nomeAtelie || "").trim();
      document.title = nome && nome !== "Ponto & Trama" ? `${nome} — Ponto & Trama` : "Ponto & Trama";
    }

    if (!chaveAlterada || chaveAlterada === "tecnicaPrincipal") {
      const isTrico = prefs.tecnicaPrincipal === "trico";
      const inpProjNome = document.getElementById("proj-nome");
      if (inpProjNome) {
        inpProjNome.placeholder = isTrico
          ? "Ex.: Suéter Tricô, Cachecol, Blusa Raglan..."
          : prefs.tecnicaPrincipal === "ambos"
            ? "Ex.: Blusa Tricô, Ursinho Amigurumi, Bolsa..."
            : "Ex.: Ursinho Amigurumi, Blusa Verão, Bolsa...";
      }
      const taRecGlobal = document.getElementById("input-receita-texto-global");
      const taRecWs = document.getElementById("ws-receita-textarea");
      const phRec = isTrico
        ? "Ex:\nMontar 60 pontos na agulha\nCarr 1-6: barra 2x2 (2m, 2t)\nCarr 7: 60 pontos em meia\nCarr 8: 60 pontos em tricô..."
        : "Ex:\nCarr 1: 6 pb no anel mágico (6)\nCarr 2: 6 aum (12)\nCarr 3: (1 pb, 1 aum) x6 (18)\nCarr 4-8: 18 pb...";
      if (taRecGlobal) taRecGlobal.placeholder = phRec;
      if (taRecWs) taRecWs.placeholder = phRec;
    }

    if (!chaveAlterada || chaveAlterada === "tema" || chaveAlterada === "contraste") {
      if (chaveAlterada === "tema" || chaveAlterada === "contraste") {
        root.classList.add("transicao-tema");
        setTimeout(() => root.classList.remove("transicao-tema"), 260);
      }
      const temasValidos = new Set([
        "classico",
        "noite",
        "claro",
        "linho",
        "salvia",
        "ameixa",
        "mel",
        "floresta",
        "lavanda",
        "ardosia",
        "botanico",
        "safira"
      ]);
      const temaEfetivo = temasValidos.has(prefs.tema) ? prefs.tema : "classico";
      const contrasteEfetivo = prefs.contraste === "claro" ? "claro" : "escuro";
      const ehBaseClara = contrasteEfetivo === "claro";
      const ehBaseEscuraCustom = !ehBaseClara && temaEfetivo !== "classico" && temaEfetivo !== "noite";

      if (temaEfetivo === "classico") root.removeAttribute("data-tema");
      else root.setAttribute("data-tema", temaEfetivo);

      root.setAttribute("data-contraste", contrasteEfetivo);

      if (ehBaseClara) root.setAttribute("data-tema-base", "claro");
      else if (ehBaseEscuraCustom) root.setAttribute("data-tema-base", "escuro-custom");
      else root.removeAttribute("data-tema-base");

      const CORES_BARRA_TEMA = {
        classico: "#010736",
        noite: "#050812",
        claro: "#1b2e5a",
        linho: "#6e3222",
        salvia: "#243b32",
        ameixa: "#2b063d",
        mel: "#331b00",
        floresta: "#051711",
        lavanda: "#4b2a4d",
        ardosia: "#232930",
        botanico: "#184a0a",
        safira: "#082c66"
      };
      const corBarra = ehBaseClara && temaEfetivo === "lavanda"
        ? "#744577"
        : ehBaseClara && temaEfetivo === "ardosia"
          ? "#303841"
          : ehBaseClara && temaEfetivo === "botanico"
            ? "#2a7c13"
            : ehBaseClara && temaEfetivo === "safira"
              ? "#0d47a1"
              : CORES_BARRA_TEMA[temaEfetivo] || "#010736";
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute("content", corBarra);

      if (typeof window !== "undefined" && window.PontoETramaAndroid && typeof window.PontoETramaAndroid.atualizarTema === "function") {
        window.PontoETramaAndroid.atualizarTema(corBarra);
      }
    }

    if (!chaveAlterada || chaveAlterada === "tamanhoFonte") {
      if (prefs.tamanhoFonte === "padrao") root.removeAttribute("data-fonte");
      else root.setAttribute("data-fonte", prefs.tamanhoFonte);
    }

    if (!chaveAlterada || chaveAlterada === "reduzirAnimacoes") {
      if (prefs.reduzirAnimacoes) root.setAttribute("data-reduzir-animacoes", "true");
      else root.removeAttribute("data-reduzir-animacoes");
    }

    if (!chaveAlterada || chaveAlterada === "manterTelaAcesa") {
      gerenciarWakeLock(Boolean(prefs.manterTelaAcesa));
    }

    if (!chaveAlterada || chaveAlterada === "ferramentasBarraLateral") {
      if (typeof BarraLateral !== "undefined" && typeof BarraLateral.aplicarFerramentasVisiveis === "function") {
        BarraLateral.aplicarFerramentasVisiveis(prefs.ferramentasBarraLateral);
      }
      if (jaInicializado) {
        renderizarListaFerramentasSidebar();
      }
    }
  }

  function aplicarPreferenciasIniciais() {
    prefs = carregarPrefsStorage();
    aplicarNoDOM(null);

    const chkMenu = document.getElementById("opcao-menu");
    if (chkMenu && window.innerWidth > 768) {
      chkMenu.checked = prefs.sidebarInicial === "recolhido";
    }

    // Desktop Ubuntu: hidrata/espelha preferências críticas no SQLite (imune à troca de porta 18420 -> 18421+)
    if (typeof window !== "undefined" && window.__PONTO_TRAMA_DESKTOP__ === true) {
      fetch("/api/preferencias")
        .then((r) => (r.ok ? r.json() : null))
        .then((resp) => {
          const mapa = resp && resp.preferencias && typeof resp.preferencias === "object" ? resp.preferencias : {};
          const rawLocal = localStorage.getItem(STORAGE_KEY);
          if (mapa.preferencias_app && typeof mapa.preferencias_app === "object" && !rawLocal) {
            prefs = { ...PADROES, ...mapa.preferencias_app };
            try {
              localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
            } catch {}
            aplicarNoDOM(null);
            if (chkMenu && window.innerWidth > 768) {
              chkMenu.checked = prefs.sidebarInicial === "recolhido";
            }
          } else if (rawLocal && !mapa.preferencias_app) {
            espelharPrefsSqlite({ preferencias_app: prefs });
          }
          if (mapa.atalhos_teclado && typeof mapa.atalhos_teclado === "object" && !localStorage.getItem("ponto_trama_atalhos_v1")) {
            try {
              localStorage.setItem("ponto_trama_atalhos_v1", JSON.stringify(mapa.atalhos_teclado));
              if (window.AtalhosPT && typeof window.AtalhosPT.recarregar === "function") {
                window.AtalhosPT.recarregar();
              }
            } catch {}
          }
        })
        .catch(() => {});
    }
  }

  async function gerenciarWakeLock(ativar) {
    if (typeof window !== "undefined" && window.PontoETramaAndroid && typeof window.PontoETramaAndroid.manterTelaAcesa === "function") {
      try {
        window.PontoETramaAndroid.manterTelaAcesa(Boolean(ativar));
      } catch {
        // ignora
      }
    }
    if (typeof navigator === "undefined" || !("wakeLock" in navigator)) return;
    try {
      if (ativar && !wakeLockSentinela) {
        wakeLockSentinela = await navigator.wakeLock.request("screen");
        wakeLockSentinela.addEventListener("release", () => {
          wakeLockSentinela = null;
        });
      } else if (!ativar && wakeLockSentinela) {
        await wakeLockSentinela.release();
        wakeLockSentinela = null;
      }
    } catch {
      // ignora quando a aba não está visível ou o runtime não suporta WakeLock
    }
  }

  // Som suave offline via Web Audio API (sem arquivos externos)
  function tocarSomAlarme(forcar = false) {
    if (!forcar && !prefs.somAlarme) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      if (ctx.state === "suspended" && typeof ctx.resume === "function") {
        ctx.resume().catch(() => {});
      }
      const agora = ctx.currentTime;
      const notas = [587.33, 880]; // Ré5 -> Lá5 (acorde agradável)
      notas.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const ganho = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, agora + i * 0.16);
        ganho.gain.setValueAtTime(0.001, agora + i * 0.16);
        ganho.gain.exponentialRampToValueAtTime(0.18, agora + i * 0.16 + 0.03);
        ganho.gain.exponentialRampToValueAtTime(0.001, agora + i * 0.16 + 0.32);
        osc.connect(ganho);
        ganho.connect(ctx.destination);
        osc.start(agora + i * 0.16);
        osc.stop(agora + i * 0.16 + 0.34);
      });
      setTimeout(() => {
        ctx.close().catch(() => {});
      }, 900);
    } catch {
      // ignora se áudio estiver bloqueado
    }
  }

  function vibrar(padrao = 20) {
    if (!prefs.vibracao) return;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(padrao);
      }
    } catch {
      // ignora
    }
  }

  function formatarMoeda(valor) {
    const moeda = prefs.moeda || "BRL";
    const locale = moeda === "USD" ? "en-US" : moeda === "EUR" ? "de-DE" : "pt-BR";
    return (Number(valor) || 0).toLocaleString(locale, {
      style: "currency",
      currency: moeda
    });
  }

  // ==========================================================================
  // PARTE 2: FEEDBACK VISUAL, BUSCA E DIAGNÓSTICO DO BANCO
  // ==========================================================================

  function mostrarBadgeSalvo() {
    const badge = document.getElementById("badge-salvo-config");
    if (!badge) return;
    badge.classList.add("visivel");
    if (timerBadgeSalvo) clearTimeout(timerBadgeSalvo);
    timerBadgeSalvo = setTimeout(() => badge.classList.remove("visivel"), 1700);
  }

  function mostrarToast(msg) {
    const el = document.getElementById("toast-configuracoes");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("visivel");
    if (timerToast) clearTimeout(timerToast);
    timerToast = setTimeout(() => el.classList.remove("visivel"), 2800);
  }

  function detectarAmbienteTexto() {
    if (window.__PONTO_TRAMA_DESKTOP__ === true) return "App Desktop Ubuntu (GTK + SQLite)";
    const ua = navigator.userAgent || "";
    if (/Android/i.test(ua)) return "App Android / Mobile";
    return "Web (Navegador Local)";
  }

  function formatarBytes(bytes) {
    if (!bytes || bytes < 1024) return `${bytes || 0} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  async function atualizarDiagnosticoBanco() {
    const modoEl = document.getElementById("cfg-diag-modo");
    const tamEl = document.getElementById("cfg-diag-tamanho");
    const ambEl = document.getElementById("cfg-sobre-ambiente");

    if (ambEl) ambEl.textContent = detectarAmbienteTexto();
    if (typeof BancoDadosPT === "undefined") return;

    try {
      const dados = await BancoDadosPT.exportarTudo();
      const modo = BancoDadosPT.obterModo();

      if (modoEl) {
        modoEl.textContent =
          modo === "sqlite"
            ? "🗄️ SQLite Relacional (SQL Local)"
            : "🌐 IndexedDB / Armazenamento Local";
      }

      const setTxt = (id, n) => {
        const el = document.getElementById(id);
        if (el) el.textContent = String(n);
      };
      setTxt("cfg-cont-projetos", dados.projetos.length);
      setTxt("cfg-cont-fios", dados.fios.length);
      setTxt("cfg-cont-biblioteca", dados.itens_biblioteca.length);
      setTxt("cfg-cont-amostras", dados.banco_amostras.length);

      if (tamEl) {
        const bytes = new Blob([JSON.stringify(dados)]).size;
        tamEl.textContent = formatarBytes(bytes);
      }
    } catch {
      if (modoEl) modoEl.textContent = "Armazenamento Local";
    }
  }

  function preencherFormularioComPrefs() {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val ?? "";
    };
    const setChk = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = Boolean(val);
    };

    setVal("cfg-nome-atelie", prefs.nomeAtelie);
    setVal("cfg-assinatura-orcamento", prefs.assinaturaOrcamento);
    setVal("cfg-valor-hora-padrao", prefs.valorHoraPadrao);
    setVal("cfg-margem-padrao", prefs.margemPadrao);
    setVal("cfg-moeda", prefs.moeda);

    setChk("cfg-reduzir-animacoes", prefs.reduzirAnimacoes);
    setChk("cfg-aranhas-reagir-cursor", prefs.aranhasReagirCursor !== false);
    setChk("cfg-som-alarme", prefs.somAlarme);
    setChk("cfg-alerta-visual", prefs.alertaVisual);
    setChk("cfg-vibracao", prefs.vibracao);
    setChk("cfg-manter-tela-acesa", prefs.manterTelaAcesa);
    setChk("cfg-atalhos-teclado", prefs.atalhosTeclado);
    setChk("cfg-auto-vincular-projeto", prefs.autoVincularProjeto);
    setChk("cfg-auto-agulha-uso", prefs.autoAgulhaUso);
    setChk("cfg-confetes", prefs.confetes);

    const ativarSegmented = (containerId, val) => {
      document.querySelectorAll(`#${containerId} .btn-seg-cfg`).forEach((btn) => {
        btn.classList.toggle("ativo", btn.dataset.valor === val);
      });
    };
    const DESCRICOES_MODO_ARANHAS = {
      desligado: "Desligado — Nenhuma aranha ou presa aparece na tela (0% de uso em segundo plano).",
      raro: "Raro — Aparições bem espaçadas (a cada 1m35s–3m15s, máx. 1 na tela), quase sempre pelas bordas/teias, caçadas raríssimas (~4,6%) e Tarântula Golias lendária.",
      discreto: "Discreto (Padrão) — Ritmo calmo (a cada 38s–78s, máx. 1 na tela), passeios suaves com caçadas ocasionais (~8,4%) e Tarântula Golias lendária.",
      vivo: "Ateliê Vivo — Mais frequente (a cada 14s–30s, até 2 na tela), encontros entre aranhas, caçadas mais ativas (~13,4%) e maior chance de eventos raros."
    };

    const atualizarDescAranhas = (modo) => {
      const el = document.getElementById("cfg-desc-modo-aranhas");
      if (!el) return;
      const chave = DESCRICOES_MODO_ARANHAS[modo] ? modo : "discreto";
      el.textContent = DESCRICOES_MODO_ARANHAS[chave];
      el.dataset.modo = chave;
    };

    ativarSegmented("cfg-tecnica-principal", prefs.tecnicaPrincipal);
    ativarSegmented("cfg-contraste-tema", prefs.contraste === "claro" ? "claro" : "escuro");
    ativarSegmented("cfg-tamanho-fonte", prefs.tamanhoFonte);
    ativarSegmented("cfg-aranhas-atelie", prefs.aranhasAtelie || "discreto");
    atualizarDescAranhas(prefs.aranhasAtelie || "discreto");
    ativarSegmented("cfg-sidebar-inicial", prefs.sidebarInicial);
    ativarSegmented("cfg-unidade-medida", prefs.unidadeMedida);

    document.querySelectorAll("#cfg-grade-temas .card-tema-cfg").forEach((card) => {
      const ativo = card.dataset.temaVal === prefs.tema;
      card.classList.toggle("ativo", ativo);
      card.setAttribute("aria-checked", ativo ? "true" : "false");
    });

    renderizarListaFerramentasSidebar();
  }

  function renderizarListaFerramentasSidebar() {
    const grade = document.getElementById("cfg-lista-ferramentas-sidebar");
    const resumo = document.getElementById("cfg-resumo-sidebar-ferramentas");
    if (!grade || typeof BarraLateral === "undefined" || typeof BarraLateral.obterListaCatalogoFerramentas !== "function") {
      return;
    }

    const catalogo = BarraLateral.obterListaCatalogoFerramentas();
    const selecionadas = new Set(
      Array.isArray(prefs.ferramentasBarraLateral)
        ? prefs.ferramentasBarraLateral
        : PADROES.ferramentasBarraLateral
    );

    grade.innerHTML = "";
    catalogo.forEach((item) => {
      const marcada = selecionadas.has(item.chave);
      const label = document.createElement("label");
      label.className = `item-ferramenta-sidebar-cfg${marcada ? " ativa" : ""}`;
      label.innerHTML = `
        <span class="info-item-ferramenta-sidebar">
          <span class="icone-item-ferramenta-sidebar">${item.svgHtml}</span>
          <span class="nome-item-ferramenta-sidebar">${item.nome}</span>
        </span>
        <span class="switch-cfg compacto">
          <input type="checkbox" class="chk-ferramenta-sidebar-cfg" value="${item.chave}" ${marcada ? "checked" : ""} />
          <span class="trilha-switch"></span>
        </span>
      `;
      const chk = label.querySelector("input");
      chk?.addEventListener("change", () => {
        const atualLista = Array.isArray(prefs.ferramentasBarraLateral)
          ? [...prefs.ferramentasBarraLateral]
          : [...PADROES.ferramentasBarraLateral];
        let novaLista;
        if (chk.checked) {
          novaLista = atualLista.includes(item.chave) ? atualLista : [...atualLista, item.chave];
        } else {
          novaLista = atualLista.filter((k) => k !== item.chave);
        }
        atualizar("ferramentasBarraLateral", novaLista);
      });
      grade.appendChild(label);
    });

    const totalVis = catalogo.filter((c) => selecionadas.has(c.chave)).length;
    atualizarResumoFerramentasSidebar(catalogo.length, totalVis);
  }

  function atualizarResumoFerramentasSidebar(total, naBarra) {
    const resumo = document.getElementById("cfg-resumo-sidebar-ferramentas");
    if (!resumo) return;
    const noPopup = Math.max(0, total - naBarra);
    resumo.textContent =
      noPopup === 0
        ? `${naBarra} na barra • Todas visíveis`
        : `${naBarra} na barra • ${noPopup} em Ferramentas`;
  }

  function aplicarFiltroNavegacaoEBusca() {
    const termo = (document.getElementById("busca-configuracoes")?.value || "").trim().toLowerCase();
    const blocos = document.querySelectorAll("#painel-configuracoes .bloco-config");
    let visiveis = 0;

    blocos.forEach((bloco) => {
      const cat = bloco.dataset.categoriaCfg;
      if (!termo && secaoAtiva !== "todas" && cat !== secaoAtiva) {
        bloco.style.display = "none";
        return;
      }

      if (!termo) {
        bloco.style.display = "flex";
        bloco.querySelectorAll("[data-busca]").forEach((el) => {
          el.style.display = "";
        });
        visiveis++;
        return;
      }

      let algumMatch = false;
      bloco.querySelectorAll("[data-busca]").forEach((el) => {
        const alvo = `${el.dataset.busca || ""} ${el.textContent || ""}`.toLowerCase();
        const bate = alvo.includes(termo);
        el.style.display = bate ? "" : "none";
        if (bate) algumMatch = true;
      });

      bloco.style.display = algumMatch ? "flex" : "none";
      if (algumMatch) visiveis++;
    });

    const vazio = document.getElementById("vazio-busca-cfg");
    if (vazio) vazio.style.display = visiveis === 0 ? "flex" : "none";
  }


  function aplicarPreferenciasRecebidas(novasPrefs, mesclar = false) {
    if (!novasPrefs || typeof novasPrefs !== "object") return;
    prefs = mesclar ? { ...PADROES, ...prefs, ...novasPrefs } : { ...PADROES, ...novasPrefs };
    aplicarNoDOM(null);
    salvarPrefsStorage(true);
    preencherFormularioComPrefs();
  }

  const syncBackupMgr = ConfiguracoesSyncBackup.criarGerenciadorSyncBackup({
    getPrefs: () => prefs,
    aplicarPreferenciasRecebidas,
    mostrarToast,
    tocarSomAlarme,
    vibrar,
    atualizarDiagnosticoBanco,
    fecharModal: (...a) => fecharModal(...a)
  });

  const {
    coletarExtrasFerramentasLocais,
    exportarBackupCompleto,
    atualizarEstadoRollbackUI,
    executarRollbackSync,
    iniciarCameraScanner,
    processarQrCodeLido,
    abrirModalSyncWifi,
    fecharModalSyncWifi,
    recarregarModulosAposDados,
    vincularEventosSyncBackup
  } = syncBackupMgr;
  function restaurarPadroesFabrica() {
    prefs = { ...PADROES };
    aplicarNoDOM(null);
    if (window.innerWidth > 768) {
      const chk = document.getElementById("opcao-menu");
      if (chk) chk.checked = false;
    }
    salvarPrefsStorage(true);
    preencherFormularioComPrefs();
    fecharModal("modal-cfg-padroes");
    mostrarToast("✓ Preferências restauradas para o padrão.");
  }

  function atualizarEstadoBotaoLimpar() {
    const texto = (document.getElementById("input-confirmar-limpar-cfg")?.value || "").trim().toUpperCase();
    const marcados = document.querySelectorAll(".chk-limpar-col:checked").length;
    const btn = document.getElementById("btn-confirmar-limpar-cfg");
    if (btn) btn.disabled = !(texto === "LIMPAR" && marcados > 0);
  }

  async function executarLimpezaDados() {
    if (typeof BancoDadosPT === "undefined") return;
    const selecionados = Array.from(document.querySelectorAll(".chk-limpar-col:checked")).map((c) => c.value);
    if (selecionados.length === 0) return;

    for (const col of selecionados) {
      await BancoDadosPT.limparColecao(col);
      if (col === "projetos" && typeof ProjetoContexto !== "undefined") {
        ProjetoContexto.guardarProjeto();
      }
    }

    fecharModal("modal-cfg-limpar");
    await atualizarDiagnosticoBanco();
    await recarregarModulosAposDados();
    mostrarToast("🗑️ Dados selecionados removidos com sucesso.");
  }

  function fecharModal(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = "none";
  }

  // ==========================================================================
  // PARTE 4: EVENTOS E INICIALIZAÇÃO
  // ==========================================================================

  function vincularEventos() {
    // Navegação de abas internas
    document.querySelectorAll("#lista-abas-config .aba-config").forEach((btn) => {
      btn.addEventListener("click", () => {
        secaoAtiva = btn.dataset.secCfg || "todas";
        document.querySelectorAll("#lista-abas-config .aba-config").forEach((b) => {
          b.classList.toggle("ativa", b === btn);
          b.setAttribute("aria-selected", b === btn ? "true" : "false");
        });
        const busca = document.getElementById("busca-configuracoes");
        if (busca && busca.value) busca.value = "";
        aplicarFiltroNavegacaoEBusca();
      });
    });

    // Busca instantânea
    const buscaInput = document.getElementById("busca-configuracoes");
    if (buscaInput) {
      const deb =
        typeof BancoDadosPT !== "undefined"
          ? BancoDadosPT.debounce(aplicarFiltroNavegacaoEBusca, 80)
          : aplicarFiltroNavegacaoEBusca;
      buscaInput.addEventListener("input", deb);
    }

    // Inputs de texto/número/select
    const ligarInput = (id, chave, parser = (v) => v) => {
      document.getElementById(id)?.addEventListener("input", (e) => {
        atualizar(chave, parser(e.target.value));
      });
    };
    ligarInput("cfg-nome-atelie", "nomeAtelie", (v) => v.trim());
    ligarInput("cfg-assinatura-orcamento", "assinaturaOrcamento", (v) => v.trim());
    ligarInput("cfg-valor-hora-padrao", "valorHoraPadrao", (v) => (v === "" ? "" : Math.max(0, parseFloat(v) || 0)));
    ligarInput("cfg-margem-padrao", "margemPadrao", (v) => Math.max(0, Math.min(500, parseFloat(v) || 0)));
    document.getElementById("cfg-moeda")?.addEventListener("change", (e) => atualizar("moeda", e.target.value));

    // Switches booleanos
    const ligarSwitch = (id, chave) => {
      document.getElementById(id)?.addEventListener("change", (e) => {
        atualizar(chave, Boolean(e.target.checked));
      });
    };
    ligarSwitch("cfg-reduzir-animacoes", "reduzirAnimacoes");
    ligarSwitch("cfg-aranhas-reagir-cursor", "aranhasReagirCursor");
    ligarSwitch("cfg-som-alarme", "somAlarme");
    ligarSwitch("cfg-alerta-visual", "alertaVisual");
    ligarSwitch("cfg-vibracao", "vibracao");
    ligarSwitch("cfg-manter-tela-acesa", "manterTelaAcesa");
    ligarSwitch("cfg-atalhos-teclado", "atalhosTeclado");
    ligarSwitch("cfg-auto-vincular-projeto", "autoVincularProjeto");
    ligarSwitch("cfg-auto-agulha-uso", "autoAgulhaUso");
    ligarSwitch("cfg-confetes", "confetes");

    // Segmented controls
    const ligarSegmented = (containerId, chave) => {
      document.querySelectorAll(`#${containerId} .btn-seg-cfg`).forEach((btn) => {
        btn.addEventListener("click", () => {
          document.querySelectorAll(`#${containerId} .btn-seg-cfg`).forEach((b) => b.classList.toggle("ativo", b === btn));
          atualizar(chave, btn.dataset.valor);
          if (chave === "aranhasAtelie") {
            const descEl = document.getElementById("cfg-desc-modo-aranhas");
            const mapasDesc = {
              desligado: "Desligado — Nenhuma aranha ou presa aparece na tela (0% de uso em segundo plano).",
              raro: "Raro — Aparições bem espaçadas (a cada 1m35s–3m15s, máx. 1 na tela), quase sempre pelas bordas/teias, caçadas raríssimas (~4,6%) e Tarântula Golias lendária.",
              discreto: "Discreto (Padrão) — Ritmo calmo (a cada 38s–78s, máx. 1 na tela), passeios suaves com caçadas ocasionais (~8,4%) e Tarântula Golias lendária.",
              vivo: "Ateliê Vivo — Mais frequente (a cada 14s–30s, até 2 na tela), encontros entre aranhas, caçadas mais ativas (~13,4%) e maior chance de eventos raros."
            };
            const m = mapasDesc[btn.dataset.valor] ? btn.dataset.valor : "discreto";
            if (descEl) {
              descEl.textContent = mapasDesc[m];
              descEl.dataset.modo = m;
            }
          }
          if (chave === "sidebarInicial" && window.innerWidth > 768) {
            const chk = document.getElementById("opcao-menu");
            if (chk) chk.checked = btn.dataset.valor === "recolhido";
          }
        });
      });
    };
    ligarSegmented("cfg-tecnica-principal", "tecnicaPrincipal");
    ligarSegmented("cfg-contraste-tema", "contraste");
    ligarSegmented("cfg-tamanho-fonte", "tamanhoFonte");
    ligarSegmented("cfg-aranhas-atelie", "aranhasAtelie");
    ligarSegmented("cfg-sidebar-inicial", "sidebarInicial");
    ligarSegmented("cfg-unidade-medida", "unidadeMedida");

    document.getElementById("btn-cfg-chamar-aranha")?.addEventListener("click", () => {
      if (typeof AranhasAtelie === "undefined") return;
      const val = document.getElementById("cfg-especie-aranha-teste")?.value || "";
      if (val.startsWith("cena:") && typeof AranhasAtelie.invocarCena === "function") {
        const cena = AranhasAtelie.invocarCena(val.slice(5));
        if (cena && cena.titulo) {
          mostrarToast(`🕷️ ${cena.titulo}`);
        }
      } else if (typeof AranhasAtelie.invocarAgora === "function") {
        const inst = AranhasAtelie.invocarAgora(val || null);
        if (inst && inst.especie) {
          mostrarToast(`🕷️ ${inst.especie.nome} apareceu no ateliê!`);
        }
      }
    });

    // Controles em tempo real do Motor Vetorial (Vec2) & Cinemática Inversa (IK)
    document.querySelectorAll("#cfg-aranhas-steering-mode .btn-seg-cfg").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#cfg-aranhas-steering-mode .btn-seg-cfg").forEach((b) => b.classList.toggle("ativo", b === btn));
        const modo = btn.dataset.ikMode || "autonomous";
        if (typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.definirModoComportamento === "function") {
          AranhasCinematicaIK.definirModoComportamento(modo);
        }
      });
    });

    document.getElementById("cfg-aranhas-ik-speed")?.addEventListener("input", (e) => {
      const v = parseFloat(e.target.value) || 1.0;
      const lbl = document.getElementById("cfg-aranhas-ik-speed-val");
      if (lbl) lbl.textContent = `${v.toFixed(1)}x`;
      if (typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.definirEscalaVelocidade === "function") {
        AranhasCinematicaIK.definirEscalaVelocidade(v);
      }
    });

    document.getElementById("cfg-aranhas-ik-reach")?.addEventListener("input", (e) => {
      const v = parseFloat(e.target.value) || 1.0;
      const lbl = document.getElementById("cfg-aranhas-ik-reach-val");
      if (lbl) lbl.textContent = `${v.toFixed(2)}x`;
      if (typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.definirEscalaAlcance === "function") {
        AranhasCinematicaIK.definirEscalaAlcance(v);
      }
    });

    document.getElementById("cfg-aranhas-ik-debug")?.addEventListener("change", (e) => {
      const ativo = Boolean(e.target.checked);
      const leg = document.getElementById("cfg-aranhas-ik-legenda");
      if (leg) leg.style.display = ativo ? "inline-flex" : "none";
      if (typeof AranhasCinematicaIK !== "undefined" && typeof AranhasCinematicaIK.definirMostrarDebug === "function") {
        AranhasCinematicaIK.definirMostrarDebug(ativo);
      }
    });

    // ========================================================================
    // MODO ADMINISTRADOR — Validação com hash SHA-256 iterado (sem senha em texto)
    // ========================================================================
    const ADMIN_SALT = "PT::Nanduobyete::Adm::v1::";
    const ADMIN_DIGEST = "f2f206d92b13166633705ffa7fd5d1e49b34674b8c6bbbafee42fe7cf6e78c37";
    const ADMIN_ESPECIES = [
      "nandu",
      "papa_moscas",
      "tecela_canto",
      "aranha_joro",
      "aranha_pavao",
      "filhote",
      "tarantula_golias"
    ];
    let adminDesbloqueado = false;
    let adminTimerResumo = null;

    const SHA256_K = new Uint32Array([
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ]);

    function sha256Bytes(bytes) {
      const bitLen = bytes.length * 8;
      const padLen = ((bytes.length + 9 + 63) >> 6) << 6;
      const buf = new Uint8Array(padLen);
      buf.set(bytes);
      buf[bytes.length] = 0x80;
      const view = new DataView(buf.buffer);
      view.setUint32(padLen - 8, Math.floor(bitLen / 0x100000000), false);
      view.setUint32(padLen - 4, bitLen >>> 0, false);

      let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
      let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
      const w = new Uint32Array(64);

      for (let off = 0; off < padLen; off += 64) {
        for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
        for (let i = 16; i < 64; i++) {
          const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
          const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
        }
        let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
        for (let i = 0; i < 64; i++) {
          const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
          const ch = (e & f) ^ (~e & g);
          const t1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
          const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
          const maj = (a & b) ^ (a & c) ^ (b & c);
          const t2 = (S0 + maj) >>> 0;
          h = g; g = f; f = e; e = (d + t1) >>> 0;
          d = c; c = b; b = a; a = (t1 + t2) >>> 0;
        }
        h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
        h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
      }
      const out = new Uint8Array(32);
      const ov = new DataView(out.buffer);
      ov.setUint32(0, h0, false); ov.setUint32(4, h1, false); ov.setUint32(8, h2, false); ov.setUint32(12, h3, false);
      ov.setUint32(16, h4, false); ov.setUint32(20, h5, false); ov.setUint32(24, h6, false); ov.setUint32(28, h7, false);
      return out;
    }

    function verificarCodigoAdmin(codigo) {
      const texto = ADMIN_SALT + String(codigo || "").trim();
      let data = typeof TextEncoder !== "undefined"
        ? new TextEncoder().encode(texto)
        : Uint8Array.from(unescape(encodeURIComponent(texto)), (ch) => ch.charCodeAt(0));
      for (let i = 0; i < 1024; i++) {
        data = sha256Bytes(data);
      }
      let hex = "";
      for (let i = 0; i < data.length; i++) {
        hex += data[i].toString(16).padStart(2, "0");
      }
      if (hex.length !== ADMIN_DIGEST.length) return false;
      let diff = 0;
      for (let i = 0; i < hex.length; i++) {
        diff |= hex.charCodeAt(i) ^ ADMIN_DIGEST.charCodeAt(i);
      }
      return diff === 0;
    }

    function atualizarResumoAdmin() {
      if (!adminDesbloqueado) return;
      if (typeof AranhasAtelie === "undefined" || typeof AranhasAtelie.obterResumoEcossistema !== "function") return;
      const res = AranhasAtelie.obterResumoEcossistema();
      const resumoEl = document.getElementById("cfg-admin-eco-resumo");
      if (resumoEl) {
        resumoEl.textContent = `${res.totalAranhas} aranhas · ${res.totalPresas} presas`;
      }
      document.querySelectorAll("[data-admin-sp-cnt]").forEach((el) => {
        const sp = el.getAttribute("data-admin-sp-cnt");
        el.textContent = String(res.porEspecie[sp] || 0);
      });
    }

    function atualizarBotaoHudAdmin() {
      const btn = document.getElementById("btn-admin-toggle-hud");
      if (!btn) return;
      const ativo = typeof AranhasDebugHud !== "undefined" && typeof AranhasDebugHud.estaAtivo === "function" && AranhasDebugHud.estaAtivo();
      btn.textContent = ativo ? "Ocultar HUD Flutuante" : "Mostrar HUD Flutuante";
    }

    function definirEstadoAdmin(desbloqueado) {
      adminDesbloqueado = Boolean(desbloqueado);
      const boxBloq = document.getElementById("cfg-admin-bloqueado");
      const painel = document.getElementById("cfg-admin-painel-aranhas");
      const inp = document.getElementById("cfg-admin-codigo");
      const status = document.getElementById("cfg-admin-status");
      if (boxBloq) boxBloq.hidden = adminDesbloqueado;
      if (painel) painel.hidden = !adminDesbloqueado;
      if (inp) inp.value = "";
      if (status) {
        status.textContent = "";
        status.classList.remove("ok");
      }
      if (adminTimerResumo) {
        clearInterval(adminTimerResumo);
        adminTimerResumo = null;
      }
      if (adminDesbloqueado) {
        atualizarResumoAdmin();
        atualizarBotaoHudAdmin();
        adminTimerResumo = setInterval(atualizarResumoAdmin, 1000);
        painel?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      } else if (typeof AranhasDebugHud !== "undefined" && typeof AranhasDebugHud.destruir === "function") {
        AranhasDebugHud.destruir();
      }
    }

    function tentarEntrarAdmin() {
      const inp = document.getElementById("cfg-admin-codigo");
      const status = document.getElementById("cfg-admin-status");
      const codigo = (inp?.value || "").trim();
      if (!codigo) {
        if (status) {
          status.textContent = "Informe o código de acesso.";
          status.classList.remove("ok");
        }
        return;
      }
      if (verificarCodigoAdmin(codigo)) {
        definirEstadoAdmin(true);
        mostrarToast("🔓 Modo Administrador ativado.");
      } else {
        if (inp) inp.value = "";
        if (status) {
          status.textContent = "Código de acesso inválido.";
          status.classList.remove("ok");
        }
      }
    }

    document.getElementById("btn-cfg-admin-entrar")?.addEventListener("click", tentarEntrarAdmin);
    document.getElementById("cfg-admin-codigo")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        tentarEntrarAdmin();
      }
    });
    document.getElementById("btn-cfg-admin-sair")?.addEventListener("click", () => {
      definirEstadoAdmin(false);
      mostrarToast("🔒 Modo Administrador bloqueado.");
    });

    document.getElementById("btn-admin-toggle-hud")?.addEventListener("click", () => {
      if (!adminDesbloqueado || typeof AranhasDebugHud === "undefined") return;
      if (AranhasDebugHud.estaAtivo && AranhasDebugHud.estaAtivo()) {
        AranhasDebugHud.destruir();
      } else {
        AranhasDebugHud.init();
      }
      atualizarBotaoHudAdmin();
    });

    document.querySelectorAll("[data-admin-spawn-sp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!adminDesbloqueado || typeof AranhasAtelie === "undefined") return;
        const sp = btn.getAttribute("data-admin-spawn-sp");
        if (typeof AranhasAtelie.invocarAgora === "function") {
          AranhasAtelie.invocarAgora(sp);
          setTimeout(atualizarResumoAdmin, 60);
        }
      });
    });

    document.getElementById("btn-admin-todas7")?.addEventListener("click", () => {
      if (!adminDesbloqueado || typeof AranhasAtelie === "undefined") return;
      ADMIN_ESPECIES.forEach((sp) => AranhasAtelie.invocarAgora?.(sp));
      setTimeout(atualizarResumoAdmin, 80);
      mostrarToast("🕷️ Todas as 7 espécies invocadas!");
    });

    document.querySelectorAll("[data-admin-spawn-pr]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!adminDesbloqueado || typeof AranhasAtelie === "undefined") return;
        const pr = btn.getAttribute("data-admin-spawn-pr");
        if (typeof AranhasAtelie.invocarPresa === "function") {
          AranhasAtelie.invocarPresa(pr);
          setTimeout(atualizarResumoAdmin, 60);
        }
      });
    });

    document.querySelectorAll("[data-admin-cena]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!adminDesbloqueado || typeof AranhasAtelie === "undefined") return;
        const rar = btn.getAttribute("data-admin-cena");
        if (typeof AranhasAtelie.forcarCenaRaridade === "function") {
          AranhasAtelie.forcarCenaRaridade(rar);
          setTimeout(atualizarResumoAdmin, 60);
        }
      });
    });

    document.getElementById("btn-admin-limpar-teias")?.addEventListener("click", () => {
      if (!adminDesbloqueado || typeof AranhasAtelie === "undefined") return;
      AranhasAtelie.limparTeias?.();
      mostrarToast("🧹 Teias removidas.");
    });

    document.getElementById("btn-admin-limpar-tudo")?.addEventListener("click", () => {
      if (!adminDesbloqueado || typeof AranhasAtelie === "undefined") return;
      AranhasAtelie.limparTodas?.();
      setTimeout(atualizarResumoAdmin, 60);
      mostrarToast("🗑️ Ecossistema limpo.");
    });

    // Cards de Tema
    document.querySelectorAll("#cfg-grade-temas .card-tema-cfg").forEach((card) => {
      card.addEventListener("click", () => {
        const val = card.dataset.temaVal || "classico";
        document.querySelectorAll("#cfg-grade-temas .card-tema-cfg").forEach((c) => {
          const ativo = c === card;
          c.classList.toggle("ativo", ativo);
          c.setAttribute("aria-checked", ativo ? "true" : "false");
        });
        atualizar("tema", val);
      });
    });

    // Testar Som
    document.getElementById("btn-cfg-testar-som")?.addEventListener("click", () => {
      tocarSomAlarme(true);
      vibrar([60, 40, 60]);
      const sino = document.getElementById("icone-sino-cfg");
      if (sino) {
        sino.classList.remove("tocando");
        void sino.offsetWidth;
        sino.classList.add("tocando");
      }
    });

    // Diagnóstico, Sincronização Wi-Fi & Backup
    document.getElementById("btn-cfg-sidebar-enxuto")?.addEventListener("click", () => {
      atualizar("ferramentasBarraLateral", [...PADROES.ferramentasBarraLateral]);
      renderizarListaFerramentasSidebar();
      mostrarToast("✨ Barra lateral ajustada para o padrão enxuto.");
    });

    document.getElementById("btn-cfg-sidebar-todas")?.addEventListener("click", () => {
      const todas =
        typeof BarraLateral !== "undefined" && Array.isArray(BarraLateral.FERRAMENTAS_PERSONALIZAVEIS)
          ? [...BarraLateral.FERRAMENTAS_PERSONALIZAVEIS]
          : [...PADROES.ferramentasBarraLateral];
      atualizar("ferramentasBarraLateral", todas);
      renderizarListaFerramentasSidebar();
      mostrarToast("📋 Todas as ferramentas exibidas na barra lateral.");
    });

    document.getElementById("btn-cfg-atualizar-diag")?.addEventListener("click", () => {
      atualizarDiagnosticoBanco();
      atualizarEstadoRollbackUI();
      mostrarToast("↻ Contagem de registros atualizada.");
    });
    document.getElementById("btn-cfg-escanear-qr-direto")?.addEventListener("click", () => abrirModalSyncWifi("escanear"));
    vincularEventosSyncBackup();

    // Modal Restaurar Padrões
    document.getElementById("btn-cfg-restaurar-padroes")?.addEventListener("click", () => {
      const m = document.getElementById("modal-cfg-padroes");
      if (m) m.style.display = "flex";
    });
    document.getElementById("btn-fechar-padroes-cfg")?.addEventListener("click", () => fecharModal("modal-cfg-padroes"));
    document.getElementById("btn-cancelar-padroes-cfg")?.addEventListener("click", () => fecharModal("modal-cfg-padroes"));
    document.getElementById("btn-confirmar-padroes-cfg")?.addEventListener("click", restaurarPadroesFabrica);

    // Modal Limpar Dados
    document.getElementById("btn-cfg-abrir-limpar-dados")?.addEventListener("click", () => {
      const inp = document.getElementById("input-confirmar-limpar-cfg");
      if (inp) inp.value = "";
      document.querySelectorAll(".chk-limpar-col").forEach((c) => {
        c.checked = false;
      });
      atualizarEstadoBotaoLimpar();
      const m = document.getElementById("modal-cfg-limpar");
      if (m) m.style.display = "flex";
    });
    document.getElementById("btn-fechar-limpar-cfg")?.addEventListener("click", () => fecharModal("modal-cfg-limpar"));
    document.getElementById("btn-cancelar-limpar-cfg")?.addEventListener("click", () => fecharModal("modal-cfg-limpar"));
    document.getElementById("input-confirmar-limpar-cfg")?.addEventListener("input", atualizarEstadoBotaoLimpar);
    document.querySelectorAll(".chk-limpar-col").forEach((c) => c.addEventListener("change", atualizarEstadoBotaoLimpar));
    document.getElementById("btn-confirmar-limpar-cfg")?.addEventListener("click", executarLimpezaDados);

    // Fechar modais ao clicar no overlay ou ESC
    ["modal-cfg-importar", "modal-cfg-padroes", "modal-cfg-limpar"].forEach((id) => {
      document.getElementById(id)?.addEventListener("click", (e) => {
        if (e.target.id === id) fecharModal(id);
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        const modalSync = document.getElementById("modal-cfg-sync-wifi");
        if (modalSync && modalSync.style.display === "flex") fecharModalSyncWifi();
        fecharModal("modal-cfg-importar");
        fecharModal("modal-cfg-padroes");
        fecharModal("modal-cfg-limpar");
      }
    });


    // Reativa Wake Lock automaticamente ao voltar para a aba/app
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && prefs.manterTelaAcesa) {
        gerenciarWakeLock(true);
      }
    });

    // Atualiza diagnóstico sempre que a aba Configurações for aberta
    window.addEventListener("ponto-trama:ferramenta-alterada", (e) => {
      if (e.detail?.ferramenta === "configuracoes") {
        atualizarDiagnosticoBanco();
        atualizarEstadoRollbackUI();
      }
    });
  }

  function init() {
    if (jaInicializado) {
      atualizarDiagnosticoBanco();
      atualizarEstadoRollbackUI();
      return;
    }
    jaInicializado = true;
    preencherFormularioComPrefs();
    vincularEventos();
    atualizarDiagnosticoBanco();
    atualizarEstadoRollbackUI();
  }

  return {
    init,
    aplicarPreferenciasIniciais,
    abrirModalSyncWifi,
    obter,
    obterTecnicaEfetiva,
    obterSimboloMoeda,
    atualizar,
    tocarSomAlarme,
    vibrar,
    formatarMoeda
  };
})();
