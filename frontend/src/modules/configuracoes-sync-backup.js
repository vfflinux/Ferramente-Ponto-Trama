// ==========================================================================
// PONTO & TRAMA — CONFIGURAÇÕES: FLUXO DE QR SYNC WI-FI, BACKUP & ROLLBACK
// Extraído de configuracoes.js para modularidade sem regressão.
// ==========================================================================

const ConfiguracoesSyncBackup = (() => {
  function criarGerenciadorSyncBackup(deps) {
    let backupPendente = null;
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


    const {
      mostrarToast,
      tocarSomAlarme,
      vibrar,
      atualizarDiagnosticoBanco,
      fecharModal
    } = deps;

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
      versao: "1.1.0",
      exportado_em: new Date().toISOString(),
      preferencias: { ...deps.getPrefs() },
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
        versao: "1.1.0",
        tipo: "backup_pre_sync",
        origem_acao: origem,
        criado_em: new Date().toISOString(),
        preferencias: { ...deps.getPrefs() },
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
            deps.aplicarPreferenciasRecebidas(j.preferencias, false);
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
        deps.aplicarPreferenciasRecebidas(val.pacote.preferencias, false);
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
      deps.aplicarPreferenciasRecebidas(pkg.preferencias, modoAplicacao === "mesclar");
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
        deps.aplicarPreferenciasRecebidas(st.preferencias_recebidas, false);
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
          deps.aplicarPreferenciasRecebidas(pacote.preferencias, false);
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
          : { preferencias: { ...deps.getPrefs() }, extras: coletarExtrasFerramentasLocais() };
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
          preferencias: { ...deps.getPrefs() },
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
        deps.aplicarPreferenciasRecebidas(backupPendente.preferencias, modo === "mesclar");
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



    function vincularEventosSyncBackup() {
      document.getElementById("btn-cfg-escanear-qr-direto")?.addEventListener("click", () => abrirModalSyncWifi("escanear"));
      document.getElementById("btn-cfg-abrir-sync-wifi")?.addEventListener("click", () => abrirModalSyncWifi(null));
      document.getElementById("btn-cfg-desfazer-sync")?.addEventListener("click", executarRollbackSync);
      document.getElementById("btn-fechar-sync-wifi")?.addEventListener("click", fecharModalSyncWifi);
      document.getElementById("btn-sync-encerrar")?.addEventListener("click", fecharModalSyncWifi);
      document.getElementById("btn-sync-renovar")?.addEventListener("click", iniciarSessaoSyncWifi);
      document.getElementById("modal-cfg-sync-wifi")?.addEventListener("click", (e) => {
        if (e.target.id === "modal-cfg-sync-wifi") fecharModalSyncWifi();
      });

      document.querySelectorAll("#sync-modos-abas .btn-sync-aba").forEach((btn) => {
        btn.addEventListener("click", () => {
          const aba = btn.dataset.syncAba || "exibir";
          alternarAbaModalSync(aba, false);
        });
      });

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

      document.getElementById("btn-fechar-import-cfg")?.addEventListener("click", () => fecharModal("modal-cfg-importar"));
      document.getElementById("btn-cancelar-import-cfg")?.addEventListener("click", () => fecharModal("modal-cfg-importar"));
      document.getElementById("btn-import-mesclar-cfg")?.addEventListener("click", () => executarImportacao("mesclar"));
      document.getElementById("btn-import-substituir-cfg")?.addEventListener("click", () => executarImportacao("substituir"));

      window.addEventListener("beforeunload", () => {
        if (syncServidorAtivo && temBackendLocalSync() && navigator.sendBeacon) {
          navigator.sendBeacon("/api/sync/encerrar", "{}");
        }
      });
    }

    return {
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
    };
  }

  return { criarGerenciadorSyncBackup };
})();
if (typeof window !== "undefined") {
  window.ConfiguracoesSyncBackup = ConfiguracoesSyncBackup;
}
