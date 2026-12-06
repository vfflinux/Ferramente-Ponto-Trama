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
  let backupPendente = null;
  let wakeLockSentinela = null;
  let timerBadgeSalvo = null;
  let timerToast = null;

  // Estado da Sincronização via QR Code & Wi-Fi (App .deb <-> Site <-> Mobile)
  const STORAGE_ROLLBACK_LOCAL = "ponto_trama_backup_pre_sync_v1";
  let syncDirecaoSelecionada = "mesclar";
  let syncScanDirecao = "mesclar";
  let syncAbaAtiva = "exibir"; // 'escanear' | 'exibir'
  let syncPollTimer = null;
  let syncServidorAtivo = false;
  let syncConcluidoTratado = false;
  let syncUrlAtual = "";
  let syncPortaAtual = 0;
  let syncStreamCamera = null;
  let syncScanIntervalId = null;
  let syncScanEmAndamento = false;
  let syncCanvasAuxiliar = null;

  // Estado da Sincronização em Tempo Real (Live Sync após "Sincronizar Tudo")
  let syncAoVivoAtivo = false;
  let syncAoVivoPapel = ""; // "host" | "cliente"
  let syncAoVivoBaseOrigin = "";
  let syncAoVivoToken = "";
  let syncAoVivoRev = 0;
  let syncAoVivoPollTimer = null;
  let syncAoVivoDebounceTimer = null;
  let syncAplicandoRemoto = false;
  let syncPushEmVoo = false;
  let syncPushPendente = false;
  let ultimoExtrasFingerprint = "";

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

  // ==========================================================================
  // PARTE 3: BACKUP UNIFICADO + EXTRAS AVULSOS DAS FERRAMENTAS
  // ==========================================================================

  function coletarExtrasFerramentasLocais() {
    const lerJsonLS = (chave) => {
      try {
        const raw = localStorage.getItem(chave);
        return raw ? JSON.parse(raw) : null;
      } catch {
        return null;
      }
    };

    const extras = {};
    const cont = lerJsonLS("ponto_trama_contadores");
    if (Array.isArray(cont) && cont.length > 0) extras.contadores_avulsos = cont;

    const rec = lerJsonLS("ponto_trama_receita_avulsa");
    if (rec && typeof rec === "object" && (rec.texto || rec.arquivo_url)) extras.receita_avulsa = rec;

    const amSalvas = lerJsonLS("ponto_trama_amostras_salvas");
    if (Array.isArray(amSalvas) && amSalvas.length > 0) extras.amostras_salvas_calc = amSalvas;

    const ptsCustom = lerJsonLS("ponto_trama_pontos_custom_amostra");
    if (Array.isArray(ptsCustom) && ptsCustom.length > 0) extras.pontos_custom_amostra = ptsCustom;

    const lousaAv = lerJsonLS("ponto_trama_lousa_avulsa_v1");
    if (lousaAv && typeof lousaAv === "object" && Array.isArray(lousaAv.nodes) && lousaAv.nodes.length > 0) {
      extras.lousa_avulsa = lousaAv;
    }

    const grafAuto = lerJsonLS("ponto_trama_editor_graficos_autosave_v1");
    if (grafAuto && typeof grafAuto === "object") extras.editor_graficos_autosave = grafAuto;

    const simbCroche = lerJsonLS("ponto_trama_simbolos_croche_v1");
    if (simbCroche && typeof simbCroche === "object") extras.simbolos_croche = simbCroche;

    if (typeof ProjetoContexto !== "undefined" && typeof ProjetoContexto.obterProjetoAtivo === "function") {
      const pAtivo = ProjetoContexto.obterProjetoAtivo();
      if (pAtivo && pAtivo.nome) extras.projeto_ativo_nome = pAtivo.nome;
    }

    return Object.keys(extras).length > 0 ? extras : null;
  }

  function mesclarExtrasFerramentas(extrasLoc, extrasRem, priorizarRemoto = true) {
    const el = extrasLoc && typeof extrasLoc === "object" ? extrasLoc : {};
    const er = extrasRem && typeof extrasRem === "object" ? extrasRem : {};
    if (!Object.keys(el).length && !Object.keys(er).length) return null;

    const prim = priorizarRemoto ? er : el;
    const sec = priorizarRemoto ? el : er;
    const out = {};

    for (const chaveLista of ["pontos_custom_amostra", "amostras_salvas_calc"]) {
      const l1 = Array.isArray(prim[chaveLista]) ? prim[chaveLista] : [];
      const l2 = Array.isArray(sec[chaveLista]) ? sec[chaveLista] : [];
      const vistos = new Set();
      const unidos = [];
      for (const it of [...l1, ...l2]) {
        if (!it || typeof it !== "object") continue;
        const k = String(it.id || it.nome || "").trim().toLowerCase();
        if (k && !vistos.has(k)) {
          vistos.add(k);
          unidos.push({ ...it });
        }
      }
      if (unidos.length > 0) out[chaveLista] = unidos;
    }

    for (const k of ["contadores_avulsos", "receita_avulsa", "lousa_avulsa", "editor_graficos_autosave", "simbolos_croche", "projeto_ativo_nome"]) {
      const v1 = prim[k];
      const v2 = sec[k];
      const temV1 = v1 !== undefined && v1 !== null && v1 !== "" && !(Array.isArray(v1) && v1.length === 0);
      const escolhido = temV1 ? v1 : v2;
      if (escolhido !== undefined && escolhido !== null && escolhido !== "") {
        out[k] = escolhido;
      }
    }

    return Object.keys(out).length > 0 ? out : null;
  }

  async function aplicarExtrasFerramentasLocais(extras) {
    if (!extras || typeof extras !== "object") return;
    try {
      if (Array.isArray(extras.contadores_avulsos)) {
        localStorage.setItem("ponto_trama_contadores", JSON.stringify(extras.contadores_avulsos));
      }
      if (extras.receita_avulsa && typeof extras.receita_avulsa === "object") {
        localStorage.setItem("ponto_trama_receita_avulsa", JSON.stringify(extras.receita_avulsa));
      }
      if (Array.isArray(extras.amostras_salvas_calc)) {
        localStorage.setItem("ponto_trama_amostras_salvas", JSON.stringify(extras.amostras_salvas_calc));
      }
      if (Array.isArray(extras.pontos_custom_amostra)) {
        localStorage.setItem("ponto_trama_pontos_custom_amostra", JSON.stringify(extras.pontos_custom_amostra));
      }
      if (extras.lousa_avulsa && typeof extras.lousa_avulsa === "object") {
        localStorage.setItem("ponto_trama_lousa_avulsa_v1", JSON.stringify(extras.lousa_avulsa));
      }
      if (extras.editor_graficos_autosave && typeof extras.editor_graficos_autosave === "object") {
        localStorage.setItem("ponto_trama_editor_graficos_autosave_v1", JSON.stringify(extras.editor_graficos_autosave));
      }
      if (extras.simbolos_croche && typeof extras.simbolos_croche === "object") {
        localStorage.setItem("ponto_trama_simbolos_croche_v1", JSON.stringify(extras.simbolos_croche));
      }
    } catch {
      // ignora quota
    }

    if (extras.projeto_ativo_nome && typeof BancoDadosPT !== "undefined" && typeof ProjetoContexto !== "undefined") {
      try {
        const listaProj = await BancoDadosPT.obterTodos("projetos");
        const alvo = (listaProj || []).find(
          (p) => p && String(p.nome || "").trim().toLowerCase() === String(extras.projeto_ativo_nome).trim().toLowerCase()
        );
        if (alvo && typeof ProjetoContexto.retirarProjeto === "function") {
          await ProjetoContexto.retirarProjeto(alvo, { origem: "sync" });
        }
      } catch {
        // ignora
      }
    }
  }

  async function montarPacoteCompletoLocal() {
    const dados = typeof BancoDadosPT !== "undefined"
      ? await BancoDadosPT.exportarTudo()
      : { projetos: [], fios: [], itens_biblioteca: [], banco_amostras: [] };
    return {
      app: "Ponto & Trama",
      versao: "1.0.0",
      exportado_em: new Date().toISOString(),
      preferencias: { ...prefs },
      extras: coletarExtrasFerramentasLocais(),
      dados
    };
  }

  async function exportarBackupCompleto() {
    if (typeof BancoDadosPT === "undefined") return;
    const btn = document.getElementById("btn-cfg-exportar-tudo");
    try {
      const pacote = await montarPacoteCompletoLocal();
      const jsonTexto = JSON.stringify(pacote, null, 2);
      const dataStr = new Date().toISOString().slice(0, 10);
      const nomeArquivo = `ponto-e-trama-backup-${dataStr}.json`;

      if (typeof window !== "undefined" && window.PontoETramaAndroid && typeof window.PontoETramaAndroid.salvarArquivo === "function") {
        window.PontoETramaAndroid.salvarArquivo(nomeArquivo, jsonTexto);
      } else {
        const blob = new Blob([jsonTexto], { type: "application/json;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = nomeArquivo;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }

      if (btn) {
        const orig = btn.innerHTML;
        btn.innerHTML = "<span>✓ Backup gerado!</span>";
        setTimeout(() => {
          btn.innerHTML = orig;
        }, 1800);
      }
      mostrarToast("📥 Backup completo exportado com sucesso!");
    } catch (err) {
      console.error("Erro ao exportar backup:", err);
      mostrarToast("Não foi possível exportar o backup.");
    }
  }

  // ==========================================================================
  // PARTE 3B: VALIDAÇÃO DE SCHEMA (RNF03), MERGE POR updatedAt E ROLLBACK (RF06)
  // ==========================================================================

  function extrairTimestampMs(item) {
    if (!item || typeof item !== "object") return 0;
    const candidatos = [item.updatedAt, item.atualizado_em, item.updated_at, item.criado_em, item.createdAt];
    for (const val of candidatos) {
      if (!val) continue;
      if (typeof val === "number" && !Number.isNaN(val)) return val;
      const ms = Date.parse(String(val));
      if (!Number.isNaN(ms)) return ms;
    }
    return 0;
  }

  function validarSchemaBackupJson(json) {
    if (!json || typeof json !== "object" || Array.isArray(json)) {
      return { ok: false, erro: "O arquivo não contém um objeto JSON válido." };
    }
    const ehEnvelope = "dados" in json;
    if (ehEnvelope) {
      if (!json.dados || typeof json.dados !== "object" || Array.isArray(json.dados)) {
        return { ok: false, erro: "Campo obrigatório 'dados' ausente ou inválido." };
      }
      if (json.preferencias !== undefined && json.preferencias !== null && typeof json.preferencias !== "object") {
        return { ok: false, erro: "Campo 'preferencias' está corrompido." };
      }
    }
    const dados = ehEnvelope ? json.dados : json;
    const colecoes = ["projetos", "fios", "itens_biblioteca", "banco_amostras"];
    const temAlguma = colecoes.some((c) => c in dados);
    if (!temAlguma && !json.preferencias && !json.extras) {
      return { ok: false, erro: "Arquivo JSON não pertence ao formato do Ponto & Trama." };
    }

    const dadosNorm = {};
    for (const col of colecoes) {
      const lista = dados[col] === undefined || dados[col] === null ? [] : dados[col];
      if (!Array.isArray(lista)) {
        return { ok: false, erro: `A coleção '${col}' deve ser uma lista.` };
      }
      for (let i = 0; i < lista.length; i++) {
        const it = lista[i];
        if (!it || typeof it !== "object" || Array.isArray(it)) {
          return { ok: false, erro: `Registro #${i + 1} em '${col}' inválido.` };
        }
        if (typeof it.nome !== "string" || !it.nome.trim()) {
          return { ok: false, erro: `Registro #${i + 1} em '${col}' está sem nome obrigatório.` };
        }
        if (col === "projetos") {
          for (const k of ["contadores", "etapas", "galeria"]) {
            if (it[k] !== undefined && it[k] !== null && !Array.isArray(it[k])) {
              return { ok: false, erro: `Projeto '${it.nome}' possui '${k}' inválido.` };
            }
          }
          for (const k of ["receita", "materiais", "amostra", "precificacao", "grafico", "lousa"]) {
            if (it[k] !== undefined && it[k] !== null && typeof it[k] !== "object") {
              return { ok: false, erro: `Projeto '${it.nome}' possui '${k}' inválido.` };
            }
          }
        } else if (col === "fios") {
          if (it.quantidade !== undefined && it.quantidade !== null && (Number.isNaN(Number(it.quantidade)) || Number(it.quantidade) < 0)) {
            return { ok: false, erro: `Fio '${it.nome}' possui quantidade inválida.` };
          }
        } else if (col === "itens_biblioteca") {
          const cat = it.categoria || "agulha";
          if (!["agulha", "ferramenta", "aviamento"].includes(cat)) {
            return { ok: false, erro: `Item '${it.nome}' possui categoria inválida.` };
          }
        }
      }
      dadosNorm[col] = lista;
    }

    return {
      ok: true,
      pacote: {
        app: "Ponto & Trama",
        versao: String(json.versao || "1.0.0"),
        exportado_em: String(json.exportado_em || new Date().toISOString()),
        preferencias: json.preferencias && typeof json.preferencias === "object" ? json.preferencias : null,
        extras: json.extras && typeof json.extras === "object" ? json.extras : null,
        dados: dadosNorm
      }
    };
  }

  function chaveNaturalItem(col, item) {
    const nome = String(item.nome || "").trim().toLowerCase();
    if (col === "fios") {
      return `fio|${nome}|${String(item.marca || "").trim().toLowerCase()}|${String(item.cor_nome || "").trim().toLowerCase()}|${String(item.lote || "").trim().toLowerCase()}`;
    }
    if (col === "itens_biblioteca") {
      const mm = String(item.atributos?.espessura_mm || "").trim().toLowerCase();
      return `bib|${String(item.categoria || "agulha").toLowerCase()}|${nome}|${mm}`;
    }
    if (col === "banco_amostras") {
      return `am|${String(item.tecnica || "croche").toLowerCase()}|${nome}|${String(item.fio || "").trim().toLowerCase()}`;
    }
    const criado = String(item.criado_em || "").trim().slice(0, 19);
    return criado ? `proj|${nome}|${String(item.categoria || "").toLowerCase()}|${criado}` : `proj|${nome}|${String(item.categoria || "").toLowerCase()}`;
  }

  function mesclarProjetoDetalhado(vencedor, outro, locP, remP, tsLoc, tsRem) {
    const p = { ...vencedor };
    // Contadores
    const cLoc = Array.isArray(locP.contadores) ? locP.contadores : [];
    const cRem = Array.isArray(remP.contadores) ? remP.contadores : [];
    if (cLoc.length && cRem.length) {
      const prim = tsRem >= tsLoc ? cRem : cLoc;
      const sec = tsRem >= tsLoc ? cLoc : cRem;
      const resC = prim.map((c) => ({ ...c }));
      const chaves = new Set(resC.map((c) => String(c.id || c.nome || "").trim().toLowerCase()));
      for (const c of sec) {
        const k = String(c?.id || c?.nome || "").trim().toLowerCase();
        if (k && !chaves.has(k)) {
          chaves.add(k);
          resC.push({ ...c });
        }
      }
      p.contadores = resC;
    } else if (cRem.length || cLoc.length) {
      p.contadores = (cRem.length ? cRem : cLoc).map((c) => ({ ...c }));
    }

    // Etapas
    const eLoc = Array.isArray(locP.etapas) ? locP.etapas : [];
    const eRem = Array.isArray(remP.etapas) ? remP.etapas : [];
    if (eLoc.length && eRem.length) {
      const prim = tsRem >= tsLoc ? eRem : eLoc;
      const sec = tsRem >= tsLoc ? eLoc : eRem;
      const resE = prim.map((e) => ({ ...e }));
      const tit = new Set(resE.map((e) => String(e.titulo || e.id || "").trim().toLowerCase()));
      for (const e of sec) {
        const k = String(e?.titulo || e?.id || "").trim().toLowerCase();
        if (k && !tit.has(k)) {
          tit.add(k);
          resE.push({ ...e });
        }
      }
      p.etapas = resE;
    }

    // Galeria unificada
    const gLoc = Array.isArray(locP.galeria) ? locP.galeria : [];
    const gRem = Array.isArray(remP.galeria) ? remP.galeria : [];
    if (gLoc.length || gRem.length) {
      const vistos = new Set();
      const unida = [];
      for (const g of [...gLoc, ...gRem]) {
        if (!g || typeof g !== "object") continue;
        const u = String(g.url || g.src || g.dataUrl || "");
        const sig = String(g.id || "") || `${u.slice(0, 96)}|${u.length}`;
        if (!vistos.has(sig)) {
          vistos.add(sig);
          unida.push({ ...g });
        }
      }
      p.galeria = unida;
    }

    p.tempo_gasto_seg = Math.max(Number(p.tempo_gasto_seg) || 0, Number(locP.tempo_gasto_seg) || 0, Number(remP.tempo_gasto_seg) || 0);

    for (const sub of ["lousa", "grafico", "amostra", "precificacao"]) {
      const vSub = p[sub];
      const oSub = outro[sub];
      if ((!vSub || typeof vSub !== "object" || !Object.keys(vSub).length) && oSub && typeof oSub === "object" && Object.keys(oSub).length) {
        p[sub] = { ...oSub };
      }
    }
    const rV = p.receita && typeof p.receita === "object" ? p.receita : {};
    const rO = outro.receita && typeof outro.receita === "object" ? outro.receita : {};
    if (!(rV.texto || rV.arquivo_url) && (rO.texto || rO.arquivo_url)) {
      p.receita = { ...rO };
    }
    if (!p.foto_capa && outro.foto_capa) p.foto_capa = outro.foto_capa;
    return p;
  }

  function mesclarDadosComEstatisticas(dadosLocais, dadosRemotos) {
    const saida = {};
    const stats = { adicionados: 0, atualizados: 0, mantidos: 0, porColecao: {} };
    const mapLoc = { fios: new Map(), itens_biblioteca: new Map(), banco_amostras: new Map() };
    const mapRem = { fios: new Map(), itens_biblioteca: new Map(), banco_amostras: new Map() };

    for (const col of ["fios", "itens_biblioteca", "banco_amostras", "projetos"]) {
      const mapa = new Map();
      const ordem = [];
      let cAdd = 0, cUpd = 0, cKeep = 0;

      for (const it of dadosLocais[col] || []) {
        if (!it || typeof it !== "object") continue;
        const ch = chaveNaturalItem(col, it);
        const ts = extrairTimestampMs(it);
        const lid = it.id !== undefined && it.id !== null ? Number(it.id) : null;
        if (!mapa.has(ch)) {
          ordem.push(ch);
          mapa.set(ch, { item: { ...it, _venc: "loc" }, ts, lid, rid: null });
        } else if (ts >= mapa.get(ch).ts) {
          mapa.set(ch, { item: { ...it, _venc: "loc" }, ts, lid, rid: null });
        }
      }

      for (const it of dadosRemotos[col] || []) {
        if (!it || typeof it !== "object") continue;
        const ch = chaveNaturalItem(col, it);
        const tsRem = extrairTimestampMs(it);
        const rid = it.id !== undefined && it.id !== null ? Number(it.id) : null;
        if (!mapa.has(ch)) {
          ordem.push(ch);
          mapa.set(ch, { item: { ...it, _venc: "rem" }, ts: tsRem, lid: null, rid });
          stats.adicionados++;
          cAdd++;
        } else {
          const prev = mapa.get(ch);
          if (tsRem > prev.ts) {
            let venc = { ...it };
            if (col === "projetos") {
              venc = mesclarProjetoDetalhado(venc, prev.item, prev.item, it, prev.ts, tsRem);
            }
            venc._venc = "rem";
            mapa.set(ch, { item: venc, ts: tsRem, lid: prev.lid, rid });
            stats.atualizados++;
            cUpd++;
          } else {
            let vencLoc = { ...prev.item };
            if (col === "projetos") {
              vencLoc = mesclarProjetoDetalhado(vencLoc, it, prev.item, it, prev.ts, tsRem);
            }
            vencLoc._venc = "loc";
            mapa.set(ch, { item: vencLoc, ts: prev.ts, lid: prev.lid, rid });
            stats.mantidos++;
            cKeep++;
          }
        }
      }

      const listaCol = [];
      ordem.forEach((k, idx) => {
        const novoId = idx + 1;
        const { item, lid, rid } = mapa.get(k);
        const origem = item._venc || "loc";
        const limpo = { ...item };
        delete limpo._venc;
        limpo.id = novoId;

        if (col !== "projetos") {
          if (lid !== null && !Number.isNaN(lid)) mapLoc[col].set(lid, novoId);
          if (rid !== null && !Number.isNaN(rid)) mapRem[col].set(rid, novoId);
        } else {
          const mBib = origem === "rem" ? mapRem.itens_biblioteca : mapLoc.itens_biblioteca;
          const mAm = origem === "rem" ? mapRem.banco_amostras : mapLoc.banco_amostras;
          const mFi = origem === "rem" ? mapRem.fios : mapLoc.fios;
          if (limpo.agulha_id !== undefined && limpo.agulha_id !== null && mBib.has(Number(limpo.agulha_id))) {
            limpo.agulha_id = mBib.get(Number(limpo.agulha_id));
          }
          if (limpo.amostra_id !== undefined && limpo.amostra_id !== null && mAm.has(Number(limpo.amostra_id))) {
            limpo.amostra_id = mAm.get(Number(limpo.amostra_id));
          }
          if (limpo.materiais && typeof limpo.materiais === "object") {
            const mat = { ...limpo.materiais };
            if (mat.agulha_id !== undefined && mat.agulha_id !== null && mBib.has(Number(mat.agulha_id))) {
              mat.agulha_id = mBib.get(Number(mat.agulha_id));
            }
            if (Array.isArray(mat.fios)) {
              mat.fios = mat.fios.map((f) => {
                if (!f || typeof f !== "object") return f;
                const fc = { ...f };
                if (fc.fio_id !== undefined && fc.fio_id !== null && mFi.has(Number(fc.fio_id))) fc.fio_id = mFi.get(Number(fc.fio_id));
                if (fc.id !== undefined && fc.id !== null && mFi.has(Number(fc.id))) fc.id = mFi.get(Number(fc.id));
                return fc;
              });
            }
            limpo.materiais = mat;
          }
        }
        listaCol.push(limpo);
      });

      saida[col] = listaCol;
      stats.porColecao[col] = { novos: cAdd, atualizados: cUpd, mantidos: cKeep, total: listaCol.length };
    }

    return { dados: saida, stats };
  }

  function mesclarDadosPorData(dadosLocais, dadosRemotos) {
    return mesclarDadosComEstatisticas(dadosLocais, dadosRemotos).dados;
  }

  async function salvarBackupPreSyncLocal(origem = "importacao") {
    if (typeof BancoDadosPT === "undefined") return;
    try {
      const dados = await BancoDadosPT.exportarTudo();
      const snap = {
        app: "Ponto & Trama",
        versao: "1.0.0",
        tipo: "backup_pre_sync",
        origem_acao: origem,
        criado_em: new Date().toISOString(),
        preferencias: { ...prefs },
        extras: coletarExtrasFerramentasLocais(),
        dados
      };
      localStorage.setItem(STORAGE_ROLLBACK_LOCAL, JSON.stringify(snap));
    } catch {
      // ignora se exceder quota do localStorage
    }
  }

  function ehMobileOuApk() {
    if (typeof window === "undefined") return false;
    if (window.PontoETramaAndroid) return true;
    const ua = navigator.userAgent || "";
    return /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  }

  async function detectarServidorSyncDisponivel() {
    if (typeof window === "undefined") return false;
    if (window.PontoETramaAndroid || window.location.protocol === "file:") return false;
    if (window.__PONTO_TRAMA_DESKTOP__ === true) return true;
    if (typeof BancoDadosPT !== "undefined" && BancoDadosPT.obterModo() === "sqlite") return true;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const t = ctrl ? setTimeout(() => ctrl.abort(), 900) : null;
      const r = await fetch("/api/saude", { cache: "no-store", signal: ctrl ? ctrl.signal : undefined });
      if (t) clearTimeout(t);
      if (r.ok) {
        const j = await r.json().catch(() => null);
        return Boolean(j && j.ok);
      }
    } catch {
      // sem backend python servindo a página
    }
    return false;
  }

  function temBackendLocalSync() {
    if (typeof window === "undefined") return false;
    if (window.PontoETramaAndroid || window.location.protocol === "file:") return false;
    if (typeof BancoDadosPT !== "undefined" && BancoDadosPT.obterModo() === "sqlite") return true;
    return window.__PONTO_TRAMA_DESKTOP__ === true || window.location.hostname === "127.0.0.1" || window.location.hostname === "localhost";
  }

  async function atualizarEstadoRollbackUI() {
    const linha = document.getElementById("linha-cfg-rollback-sync");
    const txt = document.getElementById("texto-cfg-rollback-info");
    if (!linha || !txt) return;

    let info = null;
    if (temBackendLocalSync()) {
      try {
        const r = await fetch("/api/sync/rollback-info", { cache: "no-store" });
        if (r.ok) {
          const j = await r.json();
          if (j && j.disponivel) info = { origem: "servidor", ...j };
        }
      } catch {
        // fallback local
      }
    }

    if (!info) {
      try {
        const raw = localStorage.getItem(STORAGE_ROLLBACK_LOCAL);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.dados) {
            info = {
              origem: "local",
              criado_em: parsed.criado_em || "",
              contagem: {
                projetos: (parsed.dados.projetos || []).length,
                fios: (parsed.dados.fios || []).length,
                itens_biblioteca: (parsed.dados.itens_biblioteca || []).length,
                banco_amostras: (parsed.dados.banco_amostras || []).length
              }
            };
          }
        }
      } catch {
        info = null;
      }
    }

    if (!info) {
      linha.style.display = "none";
      return;
    }

    const dtStr = info.criado_em
      ? new Date(info.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
      : "recente";
    const c = info.contagem || {};
    txt.textContent = `backup_pre_sync.json (${dtStr}) — ${c.projetos || 0} proj., ${c.fios || 0} fios, ${c.itens_biblioteca || 0} acess., ${c.banco_amostras || 0} amostras`;
    linha.style.display = "flex";
  }

  async function executarRollbackSync() {
    if (temBackendLocalSync() && typeof BancoDadosPT !== "undefined" && BancoDadosPT.obterModo() === "sqlite") {
      try {
        const r = await fetch("/api/sync/rollback", { method: "POST" });
        const j = await r.json();
        if (r.ok && j.ok) {
          if (j.preferencias && typeof j.preferencias === "object") {
            prefs = { ...PADROES, ...j.preferencias };
            aplicarNoDOM(null);
            salvarPrefsStorage(true);
            preencherFormularioComPrefs();
          }
          if (j.extras && typeof j.extras === "object") {
            await aplicarExtrasFerramentasLocais(j.extras);
          }
          if (typeof BancoDadosPT !== "undefined") BancoDadosPT.invalidarCache();
          await atualizarDiagnosticoBanco();
          await recarregarModulosAposDados();
          mostrarToast("↩️ Sincronização desfeita! Dados restaurados de backup_pre_sync.json.");
          return;
        }
      } catch {
        // tenta rollback local
      }
    }

    try {
      const raw = localStorage.getItem(STORAGE_ROLLBACK_LOCAL);
      if (!raw) {
        mostrarToast("Nenhum backup pré-sincronização disponível.");
        return;
      }
      const parsed = JSON.parse(raw);
      const val = validarSchemaBackupJson(parsed);
      if (!val.ok) {
        mostrarToast(`Rollback inválido: ${val.erro}`);
        return;
      }
      await BancoDadosPT.importarTudo(val.pacote.dados, "substituir");
      if (val.pacote.preferencias) {
        prefs = { ...PADROES, ...val.pacote.preferencias };
        aplicarNoDOM(null);
        salvarPrefsStorage(true);
        preencherFormularioComPrefs();
      }
      if (val.pacote.extras) {
        await aplicarExtrasFerramentasLocais(val.pacote.extras);
      }
      await atualizarDiagnosticoBanco();
      await recarregarModulosAposDados();
      mostrarToast("↩️ Sincronização desfeita! Versão anterior restaurada.");
    } catch (err) {
      console.error("Erro no rollback:", err);
      mostrarToast("Não foi possível desfazer a sincronização.");
    }
  }

  // ==========================================================================
  // PARTE 3C: MODAL DE SINCRONIZAÇÃO VIA QR CODE & WI-FI (APP .DEB / SITE / MOBILE)
  // ==========================================================================

  function formatarContagemRegressiva(seg) {
    const s = Math.max(0, Math.floor(Number(seg) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
  }

  function atualizarBotoesDirecaoSync(dir) {
    syncDirecaoSelecionada = dir;
    document.querySelectorAll("#sync-direcao-grid .btn-sync-dir").forEach((b) => {
      const ativo = b.dataset.syncDir === dir;
      b.classList.toggle("ativo", ativo);
      b.setAttribute("aria-checked", ativo ? "true" : "false");
    });
  }

  function atualizarBotoesScanDirecao(dir) {
    syncScanDirecao = dir;
    document.querySelectorAll("#sync-scan-direcao-grid .btn-sync-dir").forEach((b) => {
      const ativo = b.dataset.scanDir === dir;
      b.classList.toggle("ativo", ativo);
      b.setAttribute("aria-checked", ativo ? "true" : "false");
    });
  }

  function setStatusScanner(tipo, msg) {
    const el = document.getElementById("sync-scan-status");
    if (!el) return;
    if (!msg) {
      el.style.display = "none";
      el.textContent = "";
      return;
    }
    el.className = `sync-scan-status ${tipo || "info"}`;
    el.textContent = msg;
    el.style.display = "block";
  }

  function exibirResumoPosSync(titulo, subtitulo, dadosOuStats) {
    const card = document.getElementById("sync-resumo-card");
    const tit = document.getElementById("sync-resumo-titulo");
    const sub = document.getElementById("sync-resumo-sub");
    const pills = document.getElementById("sync-resumo-pills");
    if (!card || !pills) return;

    if (tit) tit.textContent = titulo || "✅ Sincronização concluída!";
    if (sub) sub.textContent = subtitulo || "Projetos, bibliotecas e preferências sincronizados.";

    const p = Number(dadosOuStats?.projetos ?? dadosOuStats?.porColecao?.projetos?.total ?? 0);
    const f = Number(dadosOuStats?.fios ?? dadosOuStats?.porColecao?.fios?.total ?? 0);
    const b = Number(dadosOuStats?.itens_biblioteca ?? dadosOuStats?.porColecao?.itens_biblioteca?.total ?? 0);
    const a = Number(dadosOuStats?.banco_amostras ?? dadosOuStats?.porColecao?.banco_amostras?.total ?? 0);

    pills.innerHTML = `
      <span class="sync-resumo-pill">📂 ${p} projeto(s)</span>
      <span class="sync-resumo-pill">🧶 ${f} fio(s)</span>
      <span class="sync-resumo-pill">🪡 ${b} agulha(s)/acess.</span>
      <span class="sync-resumo-pill">📐 ${a} amostra(s)</span>
      <span class="sync-resumo-pill">⚙️ Ajustes &amp; Lousa</span>
    `;
    card.style.display = "flex";
  }

  function pararCameraScanner() {
    if (syncScanIntervalId) {
      clearInterval(syncScanIntervalId);
      syncScanIntervalId = null;
    }
    if (syncStreamCamera) {
      try {
        syncStreamCamera.getTracks().forEach((t) => t.stop());
      } catch {
        // ignora
      }
      syncStreamCamera = null;
    }
    const video = document.getElementById("sync-qr-video");
    if (video) {
      try {
        video.pause();
        video.srcObject = null;
      } catch {
        // ignora
      }
    }
    document.getElementById("sync-camera-box")?.classList.remove("camera-ativa");
    const barra = document.getElementById("sync-cam-barra-acoes");
    if (barra) barra.style.display = "none";
  }

  async function iniciarCameraScanner() {
    pararCameraScanner();
    setStatusScanner("info", "Solicitando acesso à câmera para ler o QR Code...");

    if (typeof window !== "undefined" && window.PontoETramaAndroid) {
      try {
        if (typeof window.PontoETramaAndroid.temPermissaoCamera === "function" && !window.PontoETramaAndroid.temPermissaoCamera()) {
          await new Promise((resolve) => {
            window.__aoPermissaoCameraNativa = (ok) => {
              window.__aoPermissaoCameraNativa = null;
              resolve(Boolean(ok));
            };
            window.PontoETramaAndroid.solicitarPermissaoCamera();
            setTimeout(() => resolve(false), 12000);
          });
        }
      } catch {
        // continua para getUserMedia
      }
    }

    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      setStatusScanner("erro", "Câmera indisponível neste navegador. Use '🖼️ Ler Foto do QR' ou cole o link abaixo.");
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: true });
      }

      syncStreamCamera = stream;
      const video = document.getElementById("sync-qr-video");
      if (!video) {
        pararCameraScanner();
        return;
      }
      video.srcObject = stream;
      await video.play().catch(() => {});

      document.getElementById("sync-camera-box")?.classList.add("camera-ativa");
      const barra = document.getElementById("sync-cam-barra-acoes");
      if (barra) barra.style.display = "flex";
      setStatusScanner("info", "Aponte a câmera para o QR Code do App Ubuntu (.deb) ou do Site...");

      if (!syncCanvasAuxiliar) syncCanvasAuxiliar = document.createElement("canvas");
      let lendoFrame = false;

      syncScanIntervalId = setInterval(async () => {
        if (lendoFrame || syncScanEmAndamento || !syncStreamCamera) return;
        if (video.readyState < 2) return;
        lendoFrame = true;
        try {
          if (typeof QRSyncPT !== "undefined" && typeof QRSyncPT.lerQrDeFonte === "function") {
            const textoLido = await QRSyncPT.lerQrDeFonte(video, syncCanvasAuxiliar);
            if (textoLido) {
              vibrar([40, 30, 60]);
              pararCameraScanner();
              await processarQrCodeLido(textoLido);
            }
          }
        } catch {
          // frame ignorado
        } finally {
          lendoFrame = false;
        }
      }, 240);
    } catch (err) {
      pararCameraScanner();
      if (
        typeof window !== "undefined" &&
        window.PontoETramaAndroid &&
        typeof window.PontoETramaAndroid.abrirScannerExternoSeDisponivel === "function" &&
        window.PontoETramaAndroid.abrirScannerExternoSeDisponivel()
      ) {
        setStatusScanner("info", "Abrindo leitor de QR Code do sistema...");
        return;
      }
      setStatusScanner(
        "erro",
        "Não foi possível acessar a câmera (verifique a permissão de câmera ou tire uma foto do QR Code em '🖼️ Ler Foto do QR')."
      );
    }
  }

  async function aplicarPacoteSincronizadoNoAparelho(pkg, modoAplicacao = "substituir", origemBackup = "qr_sync") {
    if (!pkg || typeof BancoDadosPT === "undefined") return { total: 0 };
    await salvarBackupPreSyncLocal(origemBackup);
    if (typeof HistoricoAcoes !== "undefined" && typeof HistoricoAcoes.salvarSnapshotAutomatico === "function") {
      await HistoricoAcoes.salvarSnapshotAutomatico("Antes de Sincronizar QR Code", true).catch(() => {});
    }

    let dadosParaGravar = pkg.dados;
    let statsMerge = null;
    if (modoAplicacao === "mesclar") {
      const atuais = await BancoDadosPT.exportarTudo();
      const resM = mesclarDadosComEstatisticas(atuais, pkg.dados);
      dadosParaGravar = resM.dados;
      statsMerge = resM.stats;
    }

    const resumo = await BancoDadosPT.importarTudo(dadosParaGravar, "substituir");

    if (pkg.preferencias && typeof pkg.preferencias === "object") {
      prefs = modoAplicacao === "mesclar" ? { ...PADROES, ...prefs, ...pkg.preferencias } : { ...PADROES, ...pkg.preferencias };
      aplicarNoDOM(null);
      salvarPrefsStorage(true);
      preencherFormularioComPrefs();
    }

    if (pkg.extras && typeof pkg.extras === "object") {
      const extrasFinal =
        modoAplicacao === "mesclar"
          ? mesclarExtrasFerramentas(coletarExtrasFerramentasLocais(), pkg.extras, true)
          : pkg.extras;
      await aplicarExtrasFerramentasLocais(extrasFinal);
    }

    await atualizarDiagnosticoBanco();
    await atualizarEstadoRollbackUI();
    await recarregarModulosAposDados();
    return { resumo, statsMerge };
  }

  async function processarQrCodeLido(textoQr) {
    if (syncScanEmAndamento || typeof QRSyncPT === "undefined") return;
    const interpretado = QRSyncPT.interpretarLinkOuQrSync(textoQr);
    if (!interpretado.ok) {
      setStatusScanner("erro", interpretado.erro || "QR Code inválido.");
      return;
    }

    syncScanEmAndamento = true;
    const cardRes = document.getElementById("sync-resumo-card");
    if (cardRes) cardRes.style.display = "none";

    try {
      // Caso A: QR Code com JSON direto embutido (offline sem Wi-Fi)
      if (interpretado.tipo === "json_direto") {
        setStatusScanner("info", "Validando dados do QR Code offline...");
        const val = validarSchemaBackupJson(interpretado.payload);
        if (!val.ok) {
          throw new Error(val.erro);
        }
        const modoImp = syncScanDirecao === "pc_para_celular" ? "substituir" : "mesclar";
        const { resumo, statsMerge } = await aplicarPacoteSincronizadoNoAparelho(val.pacote, modoImp, "qr_direto");
        const sub = statsMerge
          ? `${statsMerge.adicionados} novo(s), ${statsMerge.atualizados} atualizado(s), ${statsMerge.mantidos} mantido(s).`
          : "Dados do QR Code aplicados com sucesso.";
        setStatusScanner("ok", `✓ Sincronizado via QR Offline! ${sub}`);
        exibirResumoPosSync("✅ QR Code Offline Sincronizado!", sub, resumo);
        tocarSomAlarme(false);
        mostrarToast("✅ Sincronização por QR Code concluída!");
        return;
      }

      // Caso B: URL de Sincronização Wi-Fi LAN (App Ubuntu .deb ou Site)
      const { baseOrigin, token } = interpretado;
      const inpUrl = document.getElementById("input-sync-url-manual");
      if (inpUrl) inpUrl.value = interpretado.urlOriginal;

      setStatusScanner("info", `Conectando a ${interpretado.host}:${interpretado.porta} na rede Wi-Fi...`);

      // 1. Handshake opcional com /sync/info para avisar conexão e consultar direção sugerida
      try {
        const infoResp = await QRSyncPT.requisitarHttpLan(`${baseOrigin}/sync/info?token=${encodeURIComponent(token)}`, {
          method: "GET",
          timeoutMs: 6000
        });
        if (!infoResp.ok && infoResp.status === 401) {
          throw new Error("Este QR Code já foi utilizado ou expirou (5 min). Clique em '🔄 Novo QR Code' no PC/Site.");
        }
      } catch (errInfo) {
        if (String(errInfo.message || "").includes("expirou")) throw errInfo;
      }

      const direcaoEfetiva = syncScanDirecao || "mesclar";

      if (direcaoEfetiva === "pc_para_celular") {
        setStatusScanner("info", "Baixando projetos, bibliotecas e preferências do PC / Site...");
        const dl = await QRSyncPT.requisitarHttpLan(`${baseOrigin}/sync/download?token=${encodeURIComponent(token)}`, {
          method: "GET",
          timeoutMs: 22000
        });
        if (!dl.ok || !dl.json) {
          throw new Error(dl.json?.erro || "Falha ao receber pacote do PC / Site.");
        }
        const val = validarSchemaBackupJson(dl.json);
        if (!val.ok) throw new Error(val.erro);

        // No modo "Receber do PC", mescla/adiciona sem perder itens locais exclusivos ou atualiza versões novas
        const { resumo, statsMerge } = await aplicarPacoteSincronizadoNoAparelho(val.pacote, "mesclar", "qr_pc_para_celular");
        const msgDet = statsMerge
          ? `${statsMerge.adicionados} adicionado(s), ${statsMerge.atualizados} atualizado(s), ${statsMerge.mantidos} já atualizado(s)`
          : "Dados atualizados";
        setStatusScanner("ok", `✓ Recebido do PC/Site com sucesso (${msgDet})!`);
        exibirResumoPosSync("✅ Dados recebidos do PC / Site!", `Sincronização concluída (${msgDet}).`, resumo);
        tocarSomAlarme(false);
        vibrar([50, 40, 80]);
        mostrarToast("✅ Projetos e bibliotecas sincronizados do PC/Site!");
        return;
      }

      // Modos "mesclar" (bidirecional completo) ou "celular_para_pc"
      setStatusScanner(
        "info",
        direcaoEfetiva === "mesclar"
          ? "Sincronizando projetos, bibliotecas, amostras e ajustes nos dois aparelhos..."
          : "Enviando projetos, bibliotecas e ajustes deste aparelho para o PC / Site..."
      );

      const pacoteLocal = await montarPacoteCompletoLocal();
      const qsManter = direcaoEfetiva === "mesclar" ? "&manter_ativo=1" : "";
      const up = await QRSyncPT.requisitarHttpLan(
        `${baseOrigin}/sync/upload?token=${encodeURIComponent(token)}&direcao=${encodeURIComponent(direcaoEfetiva)}${qsManter}`,
        {
          method: "POST",
          body: pacoteLocal,
          timeoutMs: 25000
        }
      );

      if (!up.ok || !up.json || !up.json.ok) {
        throw new Error(up.json?.erro || "Falha ao sincronizar dados na rede Wi-Fi.");
      }

      if (direcaoEfetiva === "mesclar" && up.json.pacote_mesclado) {
        const valM = validarSchemaBackupJson(up.json.pacote_mesclado);
        if (!valM.ok) throw new Error(valM.erro);
        const execMerge = () => aplicarPacoteSincronizadoNoAparelho(valM.pacote, "substituir", "qr_merge_wifi");
        const { resumo } =
          typeof BancoDadosPT !== "undefined" && typeof BancoDadosPT.executarSemEventos === "function"
            ? await BancoDadosPT.executarSemEventos(execMerge)
            : await execMerge();
        const txtRes = up.json.resumo_texto || "ambos os aparelhos atualizados";
        if (up.json.ao_vivo) {
          ativarLiveSyncCliente(baseOrigin, token, Number(up.json.rev) || 1);
          setStatusScanner("ok", `✓ Ambos os aparelhos salvos e sincronizados em tempo real (${txtRes})!`);
          exibirResumoPosSync(
            "🔄 Sincronizado em Tempo Real!",
            `Dados salvos nos dois aparelhos (${txtRes}). Qualquer alteração aparecerá no outro aparelho automaticamente até você parar a sincronização.`,
            resumo
          );
          mostrarToast("🔄 Sincronização em tempo real ativada nos dois aparelhos!");
        } else {
          setStatusScanner("ok", `✓ Sincronização bidirecional concluída (${txtRes})!`);
          exibirResumoPosSync("✅ Ambos os aparelhos sincronizados!", `PC/Site e Mobile atualizados (${txtRes}).`, resumo);
          mostrarToast("✅ Sincronização completa via QR Code concluída!");
        }
        tocarSomAlarme(false);
        vibrar([50, 40, 80]);
      } else {
        const stEnvio = up.json.stats || pacoteLocal.dados;
        setStatusScanner("ok", `✓ ${up.json.mensagem || "Dados enviados para o PC / Site com sucesso!"}`);
        exibirResumoPosSync(
          "✅ Enviado para o PC / Site!",
          up.json.mensagem || "Projetos e bibliotecas atualizados no computador.",
          {
            projetos: pacoteLocal.dados.projetos.length,
            fios: pacoteLocal.dados.fios.length,
            itens_biblioteca: pacoteLocal.dados.itens_biblioteca.length,
            banco_amostras: pacoteLocal.dados.banco_amostras.length
          }
        );
        tocarSomAlarme(false);
        vibrar([50, 40, 80]);
        mostrarToast("✅ Dados enviados para o PC / Site!");
      }
    } catch (err) {
      console.error("Erro na sincronização QR:", err);
      setStatusScanner("erro", `⚠️ ${err.message || "Não foi possível sincronizar pelo QR Code."}`);
    } finally {
      syncScanEmAndamento = false;
    }
  }

  async function gerarQrDiretoOfflineCompacto() {
    const area = document.getElementById("sync-qr-direto-area");
    const box = document.getElementById("sync-qr-direto-box");
    const info = document.getElementById("sync-qr-direto-info");
    if (!area || !box || typeof QRSyncPT === "undefined") return;

    try {
      const completo = await montarPacoteCompletoLocal();
      // Remove fotos base64 pesadas na versão compacta para caber em QR Code offline quando possível
      const limparImgs = (lista, camposImg) =>
        (lista || []).map((item) => {
          const c = { ...item };
          camposImg.forEach((k) => {
            if (typeof c[k] === "string" && c[k].startsWith("data:")) c[k] = "";
          });
          if (Array.isArray(c.galeria)) c.galeria = [];
          if (c.receita && typeof c.receita === "object" && String(c.receita.arquivo_url || "").startsWith("data:")) {
            c.receita = { ...c.receita, arquivo_url: "" };
          }
          return c;
        });

      const mini = {
        pt_qr: 1,
        exportado_em: completo.exportado_em,
        dados: {
          projetos: limparImgs(completo.dados.projetos, ["foto_capa"]),
          fios: limparImgs(completo.dados.fios, ["imagem_url"]),
          itens_biblioteca: limparImgs(completo.dados.itens_biblioteca, ["foto_url"]),
          banco_amostras: limparImgs(completo.dados.banco_amostras, ["foto_url"])
        }
      };

      const str = JSON.stringify(mini);
      const svg = QRSyncPT.gerarQrSvg(str);
      box.innerHTML = svg;
      if (info) info.textContent = "Aponte a câmera de outro aparelho em '📷 Escanear QR Code'";
      area.style.display = "flex";
    } catch {
      mostrarToast("Seus projetos/bibliotecas têm muitos dados para um QR offline único — use o QR Wi-Fi do PC ou Exportar .json!");
    }
  }

  async function renderizarEstadoSyncPC(st) {
    if (!st) return;
    syncServidorAtivo = Boolean(st.ativo);
    syncUrlAtual = st.url || "";
    syncPortaAtual = Number(st.porta) || 0;

    if (st.direcao) atualizarBotoesDirecaoSync(st.direcao);

    const barra = document.getElementById("sync-status-barra");
    const txt = document.getElementById("sync-status-texto");
    const timerEl = document.getElementById("sync-timer-pill");
    const qrBox = document.getElementById("sync-qr-box");
    const urlEl = document.getElementById("sync-url-texto");
    const qrGrid = document.getElementById("sync-qr-grid");
    const diagBox = document.getElementById("sync-diagnostico-box");
    const cmdUfw = document.getElementById("sync-cmd-ufw");
    const btnRenovar = document.getElementById("btn-sync-renovar");

    if (barra) barra.className = `sync-status-barra ${st.status || "aguardando"}`;
    if (txt) txt.textContent = st.mensagem || "Aguardando leitura do QR Code no celular...";
    if (timerEl) {
      timerEl.textContent = st.ao_vivo ? "AO VIVO" : st.ativo ? formatarContagemRegressiva(st.expira_em_seg) : st.status === "concluido" ? "✓" : "Encerrado";
    }
    if (qrBox && st.qr_svg && qrBox.dataset.url !== st.url) {
      qrBox.innerHTML = st.qr_svg;
      qrBox.dataset.url = st.url || "";
    }
    if (urlEl) urlEl.textContent = st.url || "Servidor encerrado";
    if (qrGrid) qrGrid.style.opacity = st.ativo ? "1" : "0.55";
    if (cmdUfw && syncPortaAtual > 0) cmdUfw.textContent = `sudo ufw allow ${syncPortaAtual}/tcp`;
    if (diagBox) diagBox.style.display = st.mostrar_diagnostico_rede ? "block" : "none";
    if (btnRenovar) btnRenovar.style.display = syncAbaAtiva === "exibir" && (!st.ativo || st.status === "expirado" || st.status === "erro") ? "inline-flex" : "none";

    if (st.status === "ao_vivo") {
      if (!syncConcluidoTratado) {
        syncConcluidoTratado = true;
        syncAoVivoAtivo = true;
        syncAoVivoPapel = "host";
        syncAoVivoRev = Number(st.rev) || 1;
        await aplicarPacoteRemotoAoVivo(
          {
            dados: st.pacote_final_host?.dados || null,
            preferencias: st.preferencias_recebidas || st.pacote_final_host?.preferencias || null,
            extras: st.extras_recebidos || st.pacote_final_host?.extras || null
          },
          syncAoVivoRev,
          true
        );
        atualizarUISyncAoVivo();
        await atualizarEstadoRollbackUI();
        vibrar([40, 30, 60]);
        mostrarToast("🔄 Ambos os aparelhos salvos! Sincronização em tempo real ativada.");
      } else if (st.pacote_live && Number(st.rev) > syncAoVivoRev && !syncPushEmVoo) {
        await aplicarPacoteRemotoAoVivo(st.pacote_live, Number(st.rev), false);
      }
      return;
    }

    if (syncAoVivoAtivo && syncAoVivoPapel === "host" && !st.ativo) {
      pararSincronizacaoAoVivo(false, st.mensagem || "Sincronização em tempo real encerrada.");
      return;
    }

    if (st.status === "concluido" && !syncConcluidoTratado) {
      syncConcluidoTratado = true;
      pararPollingSync();

      // Se a sessão foi iniciada pelo Site (IndexedDB) via relay Python, aplica o pacote mesclado no IndexedDB do navegador
      if (st.pacote_final_host && typeof st.pacote_final_host === "object" && typeof BancoDadosPT !== "undefined") {
        await salvarBackupPreSyncLocal("sync_web_host");
        await BancoDadosPT.importarTudo(st.pacote_final_host.dados, "substituir");
      }

      if (st.preferencias_recebidas && typeof st.preferencias_recebidas === "object") {
        prefs = { ...PADROES, ...st.preferencias_recebidas };
        aplicarNoDOM(null);
        salvarPrefsStorage(true);
        preencherFormularioComPrefs();
      }
      if (typeof BancoDadosPT !== "undefined") BancoDadosPT.invalidarCache();
      if (st.extras_recebidos && typeof st.extras_recebidos === "object") {
        await aplicarExtrasFerramentasLocais(st.extras_recebidos);
      }
      await atualizarDiagnosticoBanco();
      await recarregarModulosAposDados();
      await atualizarEstadoRollbackUI();
      vibrar([40, 30, 60]);
      mostrarToast(`✅ ${st.mensagem || "Sincronização concluída!"}`);
    } else if (st.status === "expirado" && !st.ativo) {
      pararPollingSync();
    }
  }

  function atualizarUISyncAoVivo(subtexto = null) {
    const barra = document.getElementById("barra-sync-ao-vivo");
    const estadoEl = document.getElementById("barra-sync-ao-vivo-estado");
    const btnModalParar = document.getElementById("btn-sync-parar-ao-vivo");
    const btnModalFechar = document.getElementById("btn-sync-encerrar");
    if (barra) barra.style.display = syncAoVivoAtivo ? "flex" : "none";
    if (estadoEl && subtexto) estadoEl.textContent = subtexto;
    else if (estadoEl && syncAoVivoAtivo) {
      estadoEl.textContent = "Alterações aparecem nos dois aparelhos automaticamente";
    }
    if (btnModalParar) btnModalParar.style.display = syncAoVivoAtivo ? "inline-flex" : "none";
    if (btnModalFechar) btnModalFechar.textContent = syncAoVivoAtivo ? "Continuar em Segundo Plano" : "Fechar";
  }

  async function aplicarPacoteRemotoAoVivo(pacote, novoRev, ehHostInicial = false) {
    if (!pacote || typeof pacote !== "object") return;
    syncAplicandoRemoto = true;
    try {
      const aplicarInterno = async () => {
        if (typeof BancoDadosPT !== "undefined") {
          const modoBanco = BancoDadosPT.obterModo();
          if (syncAoVivoPapel === "host" && modoBanco === "sqlite") {
            BancoDadosPT.invalidarCache();
            await BancoDadosPT.precarregarTudo();
          } else if (pacote.dados && typeof pacote.dados === "object") {
            if (ehHostInicial) await salvarBackupPreSyncLocal("sync_web_host");
            await BancoDadosPT.importarTudo(pacote.dados, "substituir");
          }
        }
        if (pacote.preferencias && typeof pacote.preferencias === "object") {
          prefs = { ...PADROES, ...pacote.preferencias };
          aplicarNoDOM(null);
          salvarPrefsStorage(true);
          preencherFormularioComPrefs();
        }
        if (pacote.extras && typeof pacote.extras === "object") {
          await aplicarExtrasFerramentasLocais(pacote.extras);
        }
      };

      if (typeof BancoDadosPT !== "undefined" && typeof BancoDadosPT.executarSemEventos === "function") {
        await BancoDadosPT.executarSemEventos(aplicarInterno);
      } else {
        await aplicarInterno();
      }

      ultimoExtrasFingerprint = JSON.stringify(coletarExtrasFerramentasLocais() || null);
      syncAoVivoRev = Math.max(syncAoVivoRev, Number(novoRev) || syncAoVivoRev);
      await atualizarDiagnosticoBanco();
      await recarregarModulosAposDados();
      atualizarUISyncAoVivo("✓ Sincronizado em tempo real agora");
    } finally {
      syncAplicandoRemoto = false;
    }
  }

  function agendarPushAoVivo() {
    if (!syncAoVivoAtivo || syncAplicandoRemoto) return;
    if (syncAoVivoDebounceTimer) clearTimeout(syncAoVivoDebounceTimer);
    syncAoVivoDebounceTimer = setTimeout(() => {
      syncAoVivoDebounceTimer = null;
      enviarAlteracaoLocalAoVivo();
    }, 220);
  }

  async function enviarAlteracaoLocalAoVivo() {
    if (!syncAoVivoAtivo || syncAplicandoRemoto) return;
    if (syncPushEmVoo) {
      syncPushPendente = true;
      return;
    }
    syncPushEmVoo = true;
    try {
      ultimoExtrasFingerprint = JSON.stringify(coletarExtrasFerramentasLocais() || null);
      if (syncAoVivoPapel === "cliente") {
        const pacoteLocal = await montarPacoteCompletoLocal();
        const resp = await QRSyncPT.requisitarHttpLan(
          `${syncAoVivoBaseOrigin}/sync/live/atualizar?token=${encodeURIComponent(syncAoVivoToken)}`,
          {
            method: "POST",
            body: { pacote: pacoteLocal, base_rev: syncAoVivoRev },
            timeoutMs: 15000
          }
        );
        if (resp.status === 401) {
          pararSincronizacaoAoVivo(false, "Sincronização encerrada pelo outro aparelho.");
          return;
        }
        if (resp.ok && resp.json && resp.json.ok) {
          const revResp = Number(resp.json.rev) || syncAoVivoRev;
          if (revResp > syncAoVivoRev + 1 && resp.json.pacote) {
            await aplicarPacoteRemotoAoVivo(resp.json.pacote, revResp, false);
          } else {
            syncAoVivoRev = Math.max(syncAoVivoRev, revResp);
            atualizarUISyncAoVivo("✓ Alteração enviada em tempo real");
          }
        }
      } else if (syncAoVivoPapel === "host") {
        const ehWebIdb = typeof BancoDadosPT !== "undefined" && BancoDadosPT.obterModo() !== "sqlite";
        const corpo = ehWebIdb
          ? { pacote: await montarPacoteCompletoLocal() }
          : { preferencias: { ...prefs }, extras: coletarExtrasFerramentasLocais() };
        const resp = await fetch("/api/sync/live/push", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(corpo)
        });
        if (resp.status === 400) {
          pararSincronizacaoAoVivo(false, "Sincronização em tempo real encerrada.");
          return;
        }
        if (resp.ok) {
          const j = await resp.json();
          if (j && j.rev) syncAoVivoRev = Math.max(syncAoVivoRev, Number(j.rev));
          atualizarUISyncAoVivo("✓ Alteração enviada em tempo real");
        }
      }
    } catch {
      // ignora falha transitória na rede local
    } finally {
      syncPushEmVoo = false;
      if (syncPushPendente) {
        syncPushPendente = false;
        agendarPushAoVivo();
      }
    }
  }

  function ativarLiveSyncCliente(baseOrigin, token, revInicial) {
    if (syncAoVivoPollTimer) clearInterval(syncAoVivoPollTimer);
    syncAoVivoAtivo = true;
    syncAoVivoPapel = "cliente";
    syncAoVivoBaseOrigin = baseOrigin;
    syncAoVivoToken = token;
    syncAoVivoRev = Number(revInicial) || 1;
    ultimoExtrasFingerprint = JSON.stringify(coletarExtrasFerramentasLocais() || null);
    atualizarUISyncAoVivo();

    syncAoVivoPollTimer = setInterval(async () => {
      if (!syncAoVivoAtivo || syncAoVivoPapel !== "cliente") return;
      try {
        const fpAtual = JSON.stringify(coletarExtrasFerramentasLocais() || null);
        if (fpAtual !== ultimoExtrasFingerprint && !syncAplicandoRemoto) {
          ultimoExtrasFingerprint = fpAtual;
          agendarPushAoVivo();
        }
        const resp = await QRSyncPT.requisitarHttpLan(
          `${syncAoVivoBaseOrigin}/sync/live/estado?token=${encodeURIComponent(syncAoVivoToken)}&rev=${syncAoVivoRev}`,
          { method: "GET", timeoutMs: 8000 }
        );
        if (resp.status === 401 || (resp.json && resp.json.ativo === false)) {
          pararSincronizacaoAoVivo(false, "Sincronização encerrada pelo outro aparelho.");
          return;
        }
        if (resp.ok && resp.json && resp.json.mudou && resp.json.pacote && !syncPushEmVoo) {
          await aplicarPacoteRemotoAoVivo(resp.json.pacote, Number(resp.json.rev), false);
        }
      } catch {
        // ignora oscilação transitória de Wi-Fi
      }
    }, 850);
  }

  async function pararSincronizacaoAoVivo(notificarServidor = true, msgToast = null) {
    const papelAnterior = syncAoVivoPapel;
    const baseAnterior = syncAoVivoBaseOrigin;
    const tokenAnterior = syncAoVivoToken;

    syncAoVivoAtivo = false;
    syncAoVivoPapel = "";
    syncAoVivoBaseOrigin = "";
    syncAoVivoToken = "";
    syncAoVivoRev = 0;
    syncPushPendente = false;

    if (syncAoVivoPollTimer) {
      clearInterval(syncAoVivoPollTimer);
      syncAoVivoPollTimer = null;
    }
    if (syncAoVivoDebounceTimer) {
      clearTimeout(syncAoVivoDebounceTimer);
      syncAoVivoDebounceTimer = null;
    }
    pararPollingSync();
    syncServidorAtivo = false;
    atualizarUISyncAoVivo();

    if (notificarServidor) {
      try {
        if (papelAnterior === "host") {
          await fetch("/api/sync/encerrar", { method: "POST" });
        } else if (papelAnterior === "cliente" && baseAnterior && tokenAnterior && typeof QRSyncPT !== "undefined") {
          await QRSyncPT.requisitarHttpLan(
            `${baseAnterior}/sync/live/encerrar?token=${encodeURIComponent(tokenAnterior)}`,
            { method: "POST", timeoutMs: 5000 }
          );
        }
      } catch {
        // ignora erro ao encerrar
      }
    }

    const txtBarra = document.getElementById("sync-status-texto");
    const barra = document.getElementById("sync-status-barra");
    const timerEl = document.getElementById("sync-timer-pill");
    if (txtBarra) txtBarra.textContent = "Sincronização encerrada. Todas as informações foram salvas nos dois aparelhos.";
    if (barra) barra.className = "sync-status-barra";
    if (timerEl) timerEl.textContent = "Encerrado";

    mostrarToast(msgToast || "⏹ Sincronização parada. Todas as informações permanecem salvas nos dois aparelhos.");
  }

  function pararPollingSync() {
    if (syncPollTimer) {
      clearInterval(syncPollTimer);
      syncPollTimer = null;
    }
  }

  function iniciarPollingSync() {
    pararPollingSync();
    syncPollTimer = setInterval(async () => {
      try {
        if (syncAoVivoAtivo && syncAoVivoPapel === "host" && !syncAplicandoRemoto) {
          const fpAtual = JSON.stringify(coletarExtrasFerramentasLocais() || null);
          if (fpAtual !== ultimoExtrasFingerprint) {
            ultimoExtrasFingerprint = fpAtual;
            agendarPushAoVivo();
          }
        }
        const qsRev = syncAoVivoAtivo && syncAoVivoPapel === "host" ? `?rev=${syncAoVivoRev}` : "";
        const resp = await fetch(`/api/sync/status${qsRev}`, { cache: "no-store" });
        if (!resp.ok) return;
        const st = await resp.json();
        await renderizarEstadoSyncPC(st);
      } catch {
        // ignora falha transitória
      }
    }, 850);
  }

  async function iniciarSessaoSyncWifi() {
    syncConcluidoTratado = false;
    const qrBox = document.getElementById("sync-qr-box");
    const pMob = document.getElementById("sync-painel-mobile");
    const statusBarra = document.getElementById("sync-status-barra");
    const qrGrid = document.getElementById("sync-qr-grid");
    const dirBloco = document.querySelector("#sync-painel-pc > .sync-direcao-bloco");

    if (qrBox) {
      qrBox.innerHTML = `<span style="font-size:12px;color:#16264d">Gerando QR...</span>`;
      qrBox.dataset.url = "";
    }

    const servidorOk = await detectarServidorSyncDisponivel();
    if (!servidorOk) {
      if (dirBloco) dirBloco.style.display = "none";
      if (statusBarra) statusBarra.style.display = "none";
      if (qrGrid) qrGrid.style.display = "none";
      if (pMob) pMob.style.display = "block";
      return;
    }

    if (dirBloco) dirBloco.style.display = "";
    if (statusBarra) statusBarra.style.display = "flex";
    if (qrGrid) qrGrid.style.display = "grid";
    if (pMob) pMob.style.display = "none";

    try {
      const modoBanco = typeof BancoDadosPT !== "undefined" ? BancoDadosPT.obterModo() : "indexeddb";
      const ehWebIdb = modoBanco !== "sqlite";
      const pacoteCli = ehWebIdb ? await montarPacoteCompletoLocal() : null;

      const resp = await fetch("/api/sync/iniciar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          direcao: syncDirecaoSelecionada,
          preferencias: { ...prefs },
          extras: coletarExtrasFerramentasLocais(),
          origem_sessao: ehWebIdb ? "web_idb" : "sqlite",
          pacote_cliente: pacoteCli
        })
      });
      if (!resp.ok) throw new Error("Servidor de sincronização indisponível.");
      const st = await resp.json();
      await renderizarEstadoSyncPC(st);
      iniciarPollingSync();
    } catch (err) {
      console.error("Erro ao iniciar Sync Wi-Fi:", err);
      if (dirBloco) dirBloco.style.display = "none";
      if (statusBarra) statusBarra.style.display = "none";
      if (qrGrid) qrGrid.style.display = "none";
      if (pMob) pMob.style.display = "block";
    }
  }

  async function alternarAbaModalSync(aba, autoIniciarCamera = false) {
    syncAbaAtiva = aba === "escanear" ? "escanear" : "exibir";
    const btnScan = document.getElementById("aba-sync-escanear");
    const btnExibir = document.getElementById("aba-sync-exibir");
    const pScanner = document.getElementById("sync-painel-scanner");
    const pPc = document.getElementById("sync-painel-pc");
    const btnRenovar = document.getElementById("btn-sync-renovar");

    if (btnScan) {
      btnScan.classList.toggle("ativo", syncAbaAtiva === "escanear");
      btnScan.setAttribute("aria-selected", syncAbaAtiva === "escanear" ? "true" : "false");
    }
    if (btnExibir) {
      btnExibir.classList.toggle("ativo", syncAbaAtiva === "exibir");
      btnExibir.setAttribute("aria-selected", syncAbaAtiva === "exibir" ? "true" : "false");
    }

    if (syncAbaAtiva === "escanear") {
      if (!syncAoVivoAtivo) pararPollingSync();
      if (pPc) pPc.style.display = "none";
      if (pScanner) pScanner.style.display = "flex";
      if (btnRenovar) btnRenovar.style.display = "none";
      if (autoIniciarCamera) {
        await iniciarCameraScanner();
      }
    } else {
      pararCameraScanner();
      if (pScanner) pScanner.style.display = "none";
      if (pPc) pPc.style.display = "flex";
      if (syncAoVivoAtivo && syncAoVivoPapel === "host") {
        atualizarUISyncAoVivo();
      } else {
        await iniciarSessaoSyncWifi();
      }
    }
  }

  async function abrirModalSyncWifi(modoInicial = null) {
    const modal = document.getElementById("modal-cfg-sync-wifi");
    if (!modal) return;
    modal.style.display = "flex";
    setStatusScanner("", "");
    atualizarUISyncAoVivo();

    let abaAlvo = modoInicial;
    if (syncAoVivoAtivo) {
      abaAlvo = syncAoVivoPapel === "cliente" ? "escanear" : "exibir";
    } else if (abaAlvo !== "escanear" && abaAlvo !== "exibir") {
      abaAlvo = ehMobileOuApk() ? "escanear" : "exibir";
    }
    await alternarAbaModalSync(abaAlvo, modoInicial === "escanear" && !syncAoVivoAtivo);
  }

  async function fecharModalSyncWifi() {
    pararCameraScanner();
    fecharModal("modal-cfg-sync-wifi");
    if (syncAoVivoAtivo) {
      atualizarUISyncAoVivo();
      return;
    }
    pararPollingSync();
    if (syncServidorAtivo) {
      syncServidorAtivo = false;
      try {
        await fetch("/api/sync/encerrar", { method: "POST" });
      } catch {
        // ignora
      }
    }
    await atualizarEstadoRollbackUI();
  }

  function prepararImportacaoArquivo(arquivo) {
    if (!arquivo) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const json = JSON.parse(String(reader.result || "{}"));
        const validacao = validarSchemaBackupJson(json);
        if (!validacao.ok) {
          mostrarToast(`⚠️ Backup rejeitado: ${validacao.erro}`);
          return;
        }
        const pkg = validacao.pacote;
        const proj = pkg.dados.projetos;
        const fios = pkg.dados.fios;
        const bib = pkg.dados.itens_biblioteca;
        const am = pkg.dados.banco_amostras;

        if (proj.length + fios.length + bib.length + am.length === 0 && !pkg.preferencias && !pkg.extras) {
          mostrarToast("Arquivo JSON sem dados reconhecidos do Ponto & Trama.");
          return;
        }

        backupPendente = {
          preferencias: pkg.preferencias,
          extras: pkg.extras,
          dados: pkg.dados
        };

        const badges = document.getElementById("badges-import-cfg");
        if (badges) {
          badges.innerHTML = `
            <span class="badge-imp-item">📂 ${proj.length} projetos</span>
            <span class="badge-imp-item">🧶 ${fios.length} fios</span>
            <span class="badge-imp-item">🪡 ${bib.length} agulhas/acess.</span>
            <span class="badge-imp-item">📐 ${am.length} amostras</span>
          `;
        }
        const modal = document.getElementById("modal-cfg-importar");
        if (modal) modal.style.display = "flex";
      } catch {
        mostrarToast("Arquivo inválido. Selecione um backup .json do Ponto & Trama.");
      }
    };
    reader.readAsText(arquivo);
  }

  async function executarImportacao(modo) {
    if (!backupPendente || typeof BancoDadosPT === "undefined") return;
    try {
      // RF06: Salva backup pré-sync automático antes de sobrescrever/mesclar
      await salvarBackupPreSyncLocal(`import_${modo}`);

      let dadosAplicar = backupPendente.dados;
      let modoDb = modo;
      if (modo === "mesclar") {
        const atuais = await BancoDadosPT.exportarTudo();
        dadosAplicar = mesclarDadosPorData(atuais, backupPendente.dados);
        modoDb = "substituir";
      }

      const resumo = await BancoDadosPT.importarTudo(dadosAplicar, modoDb);
      if (backupPendente.preferencias && typeof backupPendente.preferencias === "object") {
        prefs = modo === "mesclar" ? { ...PADROES, ...prefs, ...backupPendente.preferencias } : { ...PADROES, ...backupPendente.preferencias };
        aplicarNoDOM(null);
        salvarPrefsStorage(true);
        preencherFormularioComPrefs();
      }
      if (backupPendente.extras && typeof backupPendente.extras === "object") {
        const extFinal = modo === "mesclar" ? mesclarExtrasFerramentas(coletarExtrasFerramentasLocais(), backupPendente.extras, true) : backupPendente.extras;
        await aplicarExtrasFerramentasLocais(extFinal);
      }
      fecharModal("modal-cfg-importar");
      backupPendente = null;
      await atualizarDiagnosticoBanco();
      await atualizarEstadoRollbackUI();
      await recarregarModulosAposDados();
      const total = resumo.projetos + resumo.fios + resumo.itens_biblioteca + resumo.banco_amostras;
      mostrarToast(`✓ Backup restaurado (${total} registros)! Rollback salvo automaticamente.`);
    } catch (err) {
      console.error("Erro na importação:", err);
      mostrarToast("Erro ao restaurar backup.");
    }
  }

  async function recarregarModulosAposDados() {
    const tarefas = [];
    if (typeof GerenciadorProjetos !== "undefined" && typeof GerenciadorProjetos.recarregar === "function") {
      tarefas.push(Promise.resolve(GerenciadorProjetos.recarregar()).catch(() => {}));
    }
    if (typeof InventarioFios !== "undefined" && typeof InventarioFios.recarregar === "function") {
      tarefas.push(Promise.resolve(InventarioFios.recarregar()).catch(() => {}));
    }
    if (typeof InventarioAgulhas !== "undefined" && typeof InventarioAgulhas.recarregar === "function") {
      tarefas.push(Promise.resolve(InventarioAgulhas.recarregar()).catch(() => {}));
    }
    if (typeof BancoAmostras !== "undefined" && typeof BancoAmostras.recarregar === "function") {
      tarefas.push(Promise.resolve(BancoAmostras.recarregar()).catch(() => {}));
    }
    if (typeof Home !== "undefined" && typeof Home.atualizarPainel === "function") {
      tarefas.push(Promise.resolve(Home.atualizarPainel()).catch(() => {}));
    }
    await Promise.all(tarefas);
    if (typeof ProjetoContexto !== "undefined" && typeof ProjetoContexto.restaurarProjetoAtivoInicial === "function") {
      await ProjetoContexto.restaurarProjetoAtivoInicial().catch(() => {});
    }
    window.dispatchEvent(new CustomEvent("ponto-trama:fios-atualizados", { detail: { origem: "configuracoes" } }));
    window.dispatchEvent(new CustomEvent("ponto-trama:biblioteca-atualizada", { detail: { origem: "configuracoes" } }));
    window.dispatchEvent(new CustomEvent("ponto-trama:banco-amostras-atualizado", { detail: { origem: "configuracoes" } }));
  }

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
    document.getElementById("btn-cfg-abrir-sync-wifi")?.addEventListener("click", () => abrirModalSyncWifi(null));
    document.getElementById("btn-cfg-desfazer-sync")?.addEventListener("click", executarRollbackSync);
    document.getElementById("btn-fechar-sync-wifi")?.addEventListener("click", fecharModalSyncWifi);
    document.getElementById("btn-sync-encerrar")?.addEventListener("click", fecharModalSyncWifi);
    document.getElementById("btn-sync-renovar")?.addEventListener("click", iniciarSessaoSyncWifi);
    document.getElementById("modal-cfg-sync-wifi")?.addEventListener("click", (e) => {
      if (e.target.id === "modal-cfg-sync-wifi") fecharModalSyncWifi();
    });

    // Abas Escanear QR vs Exibir QR
    document.querySelectorAll("#sync-modos-abas .btn-sync-aba").forEach((btn) => {
      btn.addEventListener("click", () => {
        const aba = btn.dataset.syncAba || "exibir";
        alternarAbaModalSync(aba, false);
      });
    });

    // Controles do Scanner de QR Code (Câmera + Foto + URL Manual + Scanner Externo Android)
    document.querySelectorAll("#sync-scan-direcao-grid .btn-sync-dir").forEach((btn) => {
      btn.addEventListener("click", () => {
        atualizarBotoesScanDirecao(btn.dataset.scanDir || "mesclar");
      });
    });

    document.getElementById("btn-sync-iniciar-camera")?.addEventListener("click", iniciarCameraScanner);
    document.getElementById("btn-sync-parar-camera")?.addEventListener("click", () => {
      pararCameraScanner();
      setStatusScanner("", "");
    });

    document.getElementById("input-sync-ler-imagem-qr")?.addEventListener("change", async (e) => {
      const arq = e.target.files?.[0];
      e.target.value = "";
      if (!arq || typeof QRSyncPT === "undefined") return;
      pararCameraScanner();
      setStatusScanner("info", "Lendo QR Code da imagem selecionada...");
      try {
        const lido = await QRSyncPT.lerQrDeArquivoImagem(arq);
        if (!lido) {
          setStatusScanner("erro", "Nenhum QR Code nítido encontrado na imagem. Tente aproximar mais do código.");
          return;
        }
        await processarQrCodeLido(lido);
      } catch (err) {
        setStatusScanner("erro", err.message || "Falha ao ler imagem do QR Code.");
      }
    });

    const dispararSyncUrlManual = () => {
      const val = (document.getElementById("input-sync-url-manual")?.value || "").trim();
      if (!val) {
        setStatusScanner("erro", "Cole o link do QR Code ou toque em '📷 Abrir Câmera e Escanear'.");
        return;
      }
      pararCameraScanner();
      processarQrCodeLido(val);
    };
    document.getElementById("btn-sync-conectar-manual")?.addEventListener("click", dispararSyncUrlManual);
    document.getElementById("input-sync-url-manual")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        dispararSyncUrlManual();
      }
    });

    document.getElementById("btn-sync-ir-escanear")?.addEventListener("click", () => alternarAbaModalSync("escanear", true));
    document.getElementById("btn-sync-gerar-qr-direto")?.addEventListener("click", gerarQrDiretoOfflineCompacto);
    document.getElementById("btn-sync-parar-ao-vivo")?.addEventListener("click", () => pararSincronizacaoAoVivo(true));
    document.getElementById("btn-barra-parar-sync-ao-vivo")?.addEventListener("click", () => pararSincronizacaoAoVivo(true));

    window.addEventListener("pt:dados-mutados", () => {
      if (syncAoVivoAtivo && !syncAplicandoRemoto) {
        agendarPushAoVivo();
      }
    });

    if (typeof window !== "undefined") {
      window.__aoQrEscanearExterno = (ev) => {
        if (ev && ev.texto) {
          processarQrCodeLido(String(ev.texto));
        }
      };
    }

    document.querySelectorAll("#sync-direcao-grid .btn-sync-dir").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const novaDir = btn.dataset.syncDir || "mesclar";
        atualizarBotoesDirecaoSync(novaDir);
        if (syncServidorAtivo) {
          try {
            const resp = await fetch("/api/sync/direcao", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ direcao: novaDir })
            });
            if (resp.ok) await renderizarEstadoSyncPC(await resp.json());
          } catch {
            // ignora
          }
        }
      });
    });

    document.getElementById("btn-sync-copiar-url")?.addEventListener("click", () => {
      if (!syncUrlAtual) return;
      navigator.clipboard?.writeText(syncUrlAtual).then(() => mostrarToast("📋 Link de sincronização copiado!")).catch(() => {});
    });

    document.getElementById("btn-sync-copiar-ufw")?.addEventListener("click", () => {
      const cmd = document.getElementById("sync-cmd-ufw")?.textContent || "";
      if (!cmd) return;
      navigator.clipboard?.writeText(cmd).then(() => mostrarToast("📋 Comando UFW copiado!")).catch(() => {});
    });

    document.getElementById("btn-sync-mob-exportar")?.addEventListener("click", exportarBackupCompleto);
    document.getElementById("btn-sync-mob-importar")?.addEventListener("click", () => fecharModal("modal-cfg-sync-wifi"));

    document.getElementById("btn-cfg-exportar-tudo")?.addEventListener("click", exportarBackupCompleto);
    document.getElementById("input-cfg-importar-tudo")?.addEventListener("change", (e) => {
      const arq = e.target.files?.[0];
      if (arq) prepararImportacaoArquivo(arq);
      e.target.value = "";
    });

    // Modal Importar
    document.getElementById("btn-fechar-import-cfg")?.addEventListener("click", () => fecharModal("modal-cfg-importar"));
    document.getElementById("btn-cancelar-import-cfg")?.addEventListener("click", () => fecharModal("modal-cfg-importar"));
    document.getElementById("btn-import-mesclar-cfg")?.addEventListener("click", () => executarImportacao("mesclar"));
    document.getElementById("btn-import-substituir-cfg")?.addEventListener("click", () => executarImportacao("substituir"));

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

    // Encerra servidor temporário ao fechar a aba/janela do navegador (RNF04)
    window.addEventListener("beforeunload", () => {
      if (syncServidorAtivo && temBackendLocalSync() && navigator.sendBeacon) {
        navigator.sendBeacon("/api/sync/encerrar", "{}");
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
