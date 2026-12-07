// ==========================================================================
// PONTO & TRAMA - GERENCIADOR ÚNICO DO BANCO DE DADOS
// 100% local/offline (nunca acessa a internet).
//
// - App Desktop Ubuntu (`./PontoETrama`):
//     Usa o banco relacional SQL (SQLite em `backend/database/ponto_e_trama.db`)
//     com cache em memória RAM e migração única opcional.
//
// - Versão Web (navegador direto / hospedagem estática):
//     Mais simples, sem servidor SQL — grava e lê direto no IndexedDB local
//     do navegador com cache em RAM instantâneo (zero requisições `/api/`).
// ==========================================================================

const BancoDadosPT = (() => {
  const DB_NOME = "PontoETramaDB";
  const DB_VERSAO = 5;
  const STORES = {
    FIOS: "fios",
    BIBLIOTECA: "itens_biblioteca",
    AMOSTRAS: "banco_amostras",
    PROJETOS: "projetos",
  };
  const STORE_TOMBSTONES = "sync_tombstones";
  const STORE_BACKUPS_PRE_SYNC = "backups_pre_sync";
  const MAX_BACKUPS_PRE_SYNC = 3;

  let modoAtual = null; // "sqlite" (App Desktop) | "indexeddb" (Web)
  let promessaModo = null;

  let dbInstancia = null;
  let promessaConexao = null;

  const cacheStores = new Map();
  const leiturasEmVoo = new Map();
  let promessaPreload = null;
  let eventosMutacaoSuprimidos = 0;

  function emitirMutacao(storeName, acao) {
    if (eventosMutacaoSuprimidos > 0 || typeof window === "undefined") return;
    try {
      window.dispatchEvent(
        new CustomEvent("pt:dados-mutados", { detail: { storeName, acao } }),
      );
    } catch {
      // ignora em ambiente sem CustomEvent
    }
  }

  async function executarSemEventos(fn) {
    eventosMutacaoSuprimidos++;
    try {
      return await fn();
    } finally {
      eventosMutacaoSuprimidos = Math.max(0, eventosMutacaoSuprimidos - 1);
    }
  }

  // Fallback local ultraleve em localStorage (usado automaticamente se IndexedDB
  // estiver bloqueado por outra aba, restrito em file:// ou sem a store esperada)
  function chaveFallbackLS(storeName) {
    return `ponto_trama_fallback_${storeName}`;
  }

  function lsLerStore(storeName) {
    try {
      const raw = localStorage.getItem(chaveFallbackLS(storeName));
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function lsGravarStore(storeName, lista) {
    try {
      localStorage.setItem(chaveFallbackLS(storeName), JSON.stringify(lista));
      return true;
    } catch {
      return false;
    }
  }

  function lsSalvarRegistro(storeName, payload, temId) {
    const lista = lsLerStore(storeName);
    const copia = { ...payload };
    if (temId) {
      copia.id = Number(copia.id);
      const idx = lista.findIndex((item) => Number(item.id) === copia.id);
      if (idx !== -1) lista[idx] = copia;
      else lista.unshift(copia);
    } else {
      const maxId = lista.reduce(
        (acc, item) => Math.max(acc, Number(item.id) || 0),
        0,
      );
      copia.id = maxId + 1;
      lista.unshift(copia);
    }
    lsGravarStore(storeName, lista);
    return copia;
  }

  function lsExcluirRegistro(storeName, id) {
    const lista = lsLerStore(storeName).filter(
      (item) =>
        String(item.id) !== String(id) && Number(item.id) !== Number(id),
    );
    lsGravarStore(storeName, lista);
    return true;
  }

  // Ativa o backend SQLite somente no App Desktop Ubuntu (ou se forçado via ?banco=sql)
  function deveUsarSqliteDesktop() {
    if (typeof window === "undefined") return false;
    if (window.__PONTO_TRAMA_DESKTOP__ === true) return true;
    try {
      const params = new URLSearchParams(window.location.search || "");
      return (
        params.get("ambiente") === "desktop" || params.get("banco") === "sql"
      );
    } catch {
      return false;
    }
  }

  async function fetchLocalJson(caminho, opcoes = {}) {
    const controller =
      typeof AbortController !== "undefined" ? new AbortController() : null;
    const timeoutId = controller
      ? setTimeout(() => controller.abort(), opcoes.timeoutMs || 2500)
      : null;
    try {
      const headers = { ...(opcoes.headers || {}) };
      if (opcoes.body && !headers["Content-Type"]) {
        headers["Content-Type"] = "application/json";
      }
      const resp = await fetch(caminho, {
        method: opcoes.method || "GET",
        headers: Object.keys(headers).length > 0 ? headers : undefined,
        body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
        cache: "no-store",
        signal: controller ? controller.signal : undefined,
      });
      if (!resp.ok) {
        let detalhe = "";
        try {
          detalhe = await resp.text();
        } catch {
          // ignora
        }
        throw new Error(
          `HTTP ${resp.status}${detalhe ? `: ${detalhe.slice(0, 140)}` : ""}`,
        );
      }
      return await resp.json();
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  }

  // ==========================================================================
  // INDEXEDDB (FALLBACK LOCAL + LEITURA PARA MIGRAÇÃO AUTOMÁTICA -> SQLITE)
  // ==========================================================================

  function criarStoresSeNecessario(db, tx = null) {
    const garantirIndiceUuid = (storeName) => {
      if (!tx) return;
      try {
        const st = tx.objectStore(storeName);
        if (st && !st.indexNames.contains("uuid")) {
          st.createIndex("uuid", "uuid", { unique: false });
        }
      } catch {
        // ignora se transação não for versionchange
      }
    };

    if (!db.objectStoreNames.contains(STORES.FIOS)) {
      const fiosStore = db.createObjectStore(STORES.FIOS, {
        keyPath: "id",
        autoIncrement: true,
      });
      fiosStore.createIndex("nome", "nome", { unique: false });
      fiosStore.createIndex("marca", "marca", { unique: false });
      fiosStore.createIndex("cor_nome", "cor_nome", { unique: false });
      fiosStore.createIndex("lote", "lote", { unique: false });
      fiosStore.createIndex("uuid", "uuid", { unique: false });
    } else {
      garantirIndiceUuid(STORES.FIOS);
    }

    if (!db.objectStoreNames.contains(STORES.BIBLIOTECA)) {
      const bibStore = db.createObjectStore(STORES.BIBLIOTECA, {
        keyPath: "id",
        autoIncrement: true,
      });
      bibStore.createIndex("nome", "nome", { unique: false });
      bibStore.createIndex("categoria", "categoria", { unique: false });
      bibStore.createIndex("uuid", "uuid", { unique: false });
    } else {
      garantirIndiceUuid(STORES.BIBLIOTECA);
    }

    if (!db.objectStoreNames.contains(STORES.AMOSTRAS)) {
      const amStore = db.createObjectStore(STORES.AMOSTRAS, {
        keyPath: "id",
        autoIncrement: true,
      });
      amStore.createIndex("nome", "nome", { unique: false });
      amStore.createIndex("categoria", "categoria", { unique: false });
      amStore.createIndex("favorito", "favorito", { unique: false });
      amStore.createIndex("uuid", "uuid", { unique: false });
    } else {
      garantirIndiceUuid(STORES.AMOSTRAS);
    }

    if (!db.objectStoreNames.contains(STORES.PROJETOS)) {
      const projStore = db.createObjectStore(STORES.PROJETOS, {
        keyPath: "id",
        autoIncrement: true,
      });
      projStore.createIndex("nome", "nome", { unique: false });
      projStore.createIndex("status", "status", { unique: false });
      projStore.createIndex("categoria", "categoria", { unique: false });
      projStore.createIndex("uuid", "uuid", { unique: false });
    } else {
      garantirIndiceUuid(STORES.PROJETOS);
    }

    if (!db.objectStoreNames.contains(STORE_TOMBSTONES)) {
      const tombStore = db.createObjectStore(STORE_TOMBSTONES, {
        keyPath: "chave",
      });
      tombStore.createIndex("store", "store", { unique: false });
    }

    if (!db.objectStoreNames.contains(STORE_BACKUPS_PRE_SYNC)) {
      db.createObjectStore(STORE_BACKUPS_PRE_SYNC, {
        keyPath: "id",
        autoIncrement: true,
      });
    }
  }

  function abrir(versaoForcada = null) {
    if (dbInstancia && !versaoForcada) return Promise.resolve(dbInstancia);
    if (promessaConexao && !versaoForcada) return promessaConexao;

    const versaoAlvo = versaoForcada || DB_VERSAO;
    if (versaoForcada && dbInstancia) {
      try {
        dbInstancia.close();
      } catch {
        // ignora
      }
      dbInstancia = null;
      promessaConexao = null;
    }

    promessaConexao = new Promise((resolve, reject) => {
      if (typeof indexedDB === "undefined") {
        promessaConexao = null;
        reject(new Error("IndexedDB não disponível."));
        return;
      }

      let finalizado = false;
      const finalizarOk = (db) => {
        if (finalizado) return;
        finalizado = true;
        clearTimeout(timerBloqueio);
        dbInstancia = db;
        dbInstancia.onversionchange = () => {
          try {
            dbInstancia.close();
          } catch {
            // ignora
          }
          dbInstancia = null;
          promessaConexao = null;
        };
        dbInstancia.onclose = () => {
          dbInstancia = null;
          promessaConexao = null;
        };
        resolve(dbInstancia);
      };

      const finalizarErro = (err) => {
        if (finalizado) return;
        finalizado = true;
        clearTimeout(timerBloqueio);
        promessaConexao = null;
        reject(err);
      };

      const timerBloqueio = setTimeout(() => {
        if (!finalizado) {
          finalizarErro(new Error("IndexedDB bloqueado por outra aba."));
        }
      }, 2200);

      let request;
      try {
        request = indexedDB.open(DB_NOME, versaoAlvo);
      } catch (err) {
        finalizarErro(err);
        return;
      }

      request.onupgradeneeded = (event) =>
        criarStoresSeNecessario(event.target.result, event.target.transaction);
      request.onblocked = () => {
        finalizarErro(new Error("IndexedDB bloqueado por outra aba aberta."));
      };
      request.onsuccess = (event) => finalizarOk(event.target.result);
      request.onerror = (event) => finalizarErro(event.target.error);
    });

    return promessaConexao;
  }

  async function garantirStoreIndexedDB(storeName) {
    let db = await abrir();
    if (!db.objectStoreNames.contains(storeName)) {
      const novaVersao = Math.max(DB_VERSAO, (db.version || 1) + 1);
      db = await abrir(novaVersao);
    }
    if (!db.objectStoreNames.contains(storeName)) {
      throw new Error(`Store "${storeName}" indisponível no IndexedDB.`);
    }
    return db;
  }

  async function lerTudoIndexedDB() {
    try {
      const db = await abrir();
      const nomes = [
        STORES.FIOS,
        STORES.BIBLIOTECA,
        STORES.AMOSTRAS,
        STORES.PROJETOS,
      ].filter((s) => db.objectStoreNames.contains(s));
      const resultado = {
        fios: [],
        itens_biblioteca: [],
        banco_amostras: [],
        projetos: [],
      };
      if (nomes.length === 0) return resultado;

      await new Promise((resolve) => {
        const tx = db.transaction(nomes, "readonly");
        nomes.forEach((storeName) => {
          const req = tx.objectStore(storeName).getAll();
          req.onsuccess = () => {
            resultado[storeName] = req.result || [];
          };
        });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
        tx.onabort = () => resolve();
      });
      return resultado;
    } catch {
      return {
        fios: [],
        itens_biblioteca: [],
        banco_amostras: [],
        projetos: [],
      };
    }
  }

  // ==========================================================================
  // DETECÇÃO DE MODO (SQLite Local vs IndexedDB) + MIGRAÇÃO AUTOMÁTICA ÚNICA
  // ==========================================================================

  function extrairTimestampItem(item) {
    if (!item || typeof item !== "object") return 0;
    const candidatos = [
      item.updatedAt,
      item.atualizado_em,
      item.updated_at,
      item.criado_em,
      item.createdAt,
    ];
    for (const val of candidatos) {
      if (!val) continue;
      if (typeof val === "number" && !Number.isNaN(val)) return val;
      const ms = Date.parse(String(val));
      if (!Number.isNaN(ms)) return ms;
    }
    return 0;
  }

  function ehItemMaisRecente(candidato, atual) {
    const lCand = Math.max(0, Number(candidato?.lamport_ts) || 0);
    const lAtual = Math.max(0, Number(atual?.lamport_ts) || 0);
    if ((lCand > 0 || lAtual > 0) && lCand !== lAtual) {
      return lCand > lAtual;
    }
    const tsCand = extrairTimestampItem(candidato);
    const tsAtual = extrairTimestampItem(atual);
    if (tsCand !== tsAtual) return tsCand > tsAtual;
    return false;
  }

  function chaveDeduplicacaoConteudo(storeName, item) {
    if (!item || typeof item !== "object") return "";
    const nome = String(item.nome || "").trim().toLowerCase();
    if (!nome) return "";
    if (storeName === STORES.FIOS) {
      return `fio|${nome}|${String(item.marca || "").trim().toLowerCase()}|${String(item.cor_nome || "").trim().toLowerCase()}|${String(item.lote || "").trim().toLowerCase()}`;
    }
    if (storeName === STORES.BIBLIOTECA) {
      const mm = String(item.atributos?.espessura_mm || "").trim().toLowerCase();
      return `bib|${String(item.categoria || "agulha").trim().toLowerCase()}|${nome}|${mm}`;
    }
    if (storeName === STORES.AMOSTRAS) {
      return `am|${String(item.tecnica || "croche").trim().toLowerCase()}|${nome}|${String(item.fio || "").trim().toLowerCase()}`;
    }
    return `proj|${nome}|${String(item.categoria || "").trim().toLowerCase()}`;
  }

  function deduplicarColecao(storeName, lista) {
    const porId = new Map();
    const uuidParaChaveId = new Map();
    const removidos = [];
    let semIdSeq = 0;

    for (const item of Array.isArray(lista) ? lista : []) {
      if (!item || typeof item !== "object" || item.deleted_at) continue;
      const idValido =
        item.id !== undefined &&
        item.id !== null &&
        item.id !== "" &&
        !Number.isNaN(Number(item.id)) &&
        Number(item.id) > 0;
      const u = String(item.uuid || "").trim();
      let chave = idValido ? `id:${Number(item.id)}` : u ? `uuid:${u}` : `tmp:${++semIdSeq}`;
      if (u && uuidParaChaveId.has(u)) {
        chave = uuidParaChaveId.get(u);
      }

      if (!porId.has(chave)) {
        porId.set(chave, item);
        if (u) uuidParaChaveId.set(u, chave);
      } else {
        const atual = porId.get(chave);
        if (ehItemMaisRecente(item, atual)) {
          removidos.push(atual);
          const vencedor = { ...item };
          if (atual.id !== undefined && atual.id !== null && !idValido) vencedor.id = atual.id;
          if (!vencedor.uuid && atual.uuid) vencedor.uuid = atual.uuid;
          porId.set(chave, vencedor);
        } else {
          removidos.push(item);
        }
      }
    }

    const porConteudo = new Map();
    const itens = [];
    for (const item of porId.values()) {
      const chNat = chaveDeduplicacaoConteudo(storeName, item);
      if (!chNat) {
        itens.push(item);
        continue;
      }
      if (!porConteudo.has(chNat)) {
        porConteudo.set(chNat, itens.length);
        itens.push(item);
      } else {
        const idx = porConteudo.get(chNat);
        const atual = itens[idx];
        if (ehItemMaisRecente(item, atual)) {
          removidos.push(atual);
          const vencedor = { ...item };
          if (!vencedor.uuid && atual.uuid) vencedor.uuid = atual.uuid;
          itens[idx] = vencedor;
        } else {
          removidos.push(item);
        }
      }
    }
    return { itens, removidos };
  }

  function mesclarListasPorId(storeName, listaBase, listaNova) {
    const mapa = new Map();
    const uuidParaChave = new Map();
    let seq = 0;

    const inserir = (item) => {
      if (!item || typeof item !== "object" || item.deleted_at) return;
      const idValido =
        item.id !== undefined &&
        item.id !== null &&
        item.id !== "" &&
        !Number.isNaN(Number(item.id)) &&
        Number(item.id) > 0;
      const u = String(item.uuid || "").trim();
      let chave = idValido ? `id:${Number(item.id)}` : u ? `uuid:${u}` : `tmp:${++seq}`;
      if (u && uuidParaChave.has(u)) {
        chave = uuidParaChave.get(u);
      }
      if (!mapa.has(chave)) {
        mapa.set(chave, item);
        if (u) uuidParaChave.set(u, chave);
      } else {
        const atual = mapa.get(chave);
        if (ehItemMaisRecente(item, atual)) {
          const venc = { ...item };
          if (!idValido && atual.id !== undefined && atual.id !== null) venc.id = atual.id;
          if (!venc.uuid && atual.uuid) venc.uuid = atual.uuid;
          mapa.set(chave, venc);
        }
      }
    };

    for (const it of Array.isArray(listaBase) ? listaBase : []) inserir(it);
    for (const it of Array.isArray(listaNova) ? listaNova : []) inserir(it);
    return deduplicarColecao(storeName, Array.from(mapa.values())).itens;
  }

  async function detectarModoEPrecarregar() {
    if (modoAtual) return modoAtual;
    if (promessaModo) return promessaModo;

    promessaModo = (async () => {
      if (deveUsarSqliteDesktop()) {
        try {
          const dadosSql = await fetchLocalJson("/api/tudo", {
            timeoutMs: 1800,
          });
          if (dadosSql && Array.isArray(dadosSql.fios)) {
            modoAtual = "sqlite";

            // Se alguma tabela SQLite estiver vazia, verifica se há dados antigos no IndexedDB para migrar 1 vez
            const jaMigrou =
              localStorage.getItem("ponto_trama_migrado_sqlite_v1") === "true";
            const sqlVazio =
              dadosSql.fios.length === 0 &&
              dadosSql.itens_biblioteca.length === 0 &&
              dadosSql.banco_amostras.length === 0 &&
              (dadosSql.projetos || []).length === 0;

            if (!jaMigrou && sqlVazio && typeof indexedDB !== "undefined") {
              const idbDados = await lerTudoIndexedDB();
              const temAlgoIdb =
                idbDados.fios.length > 0 ||
                idbDados.itens_biblioteca.length > 0 ||
                idbDados.banco_amostras.length > 0 ||
                idbDados.projetos.length > 0;

              if (temAlgoIdb) {
                try {
                  const resMig = await fetchLocalJson(
                    "/api/sincronizar-inicial",
                    {
                      method: "POST",
                      body: idbDados,
                      timeoutMs: 5000,
                    },
                  );
                  if (resMig && resMig.ok) {
                    cacheStores.set(STORES.FIOS, resMig.fios || []);
                    cacheStores.set(
                      STORES.BIBLIOTECA,
                      resMig.itens_biblioteca || [],
                    );
                    cacheStores.set(
                      STORES.AMOSTRAS,
                      resMig.banco_amostras || [],
                    );
                    cacheStores.set(STORES.PROJETOS, resMig.projetos || []);
                    localStorage.setItem(
                      "ponto_trama_migrado_sqlite_v1",
                      "true",
                    );
                    return modoAtual;
                  }
                } catch {
                  // continua com dadosSql
                }
              }
              localStorage.setItem("ponto_trama_migrado_sqlite_v1", "true");
            }

            cacheStores.set(STORES.FIOS, dadosSql.fios || []);
            cacheStores.set(STORES.BIBLIOTECA, dadosSql.itens_biblioteca || []);
            cacheStores.set(STORES.AMOSTRAS, dadosSql.banco_amostras || []);
            cacheStores.set(STORES.PROJETOS, dadosSql.projetos || []);
            return modoAtual;
          }
        } catch {
          // Servidor Python local não está rodando nesta porta -> cai silenciosamente no IndexedDB
        }
      }

      modoAtual = "indexeddb";
      const dadosIdb = await lerTudoIndexedDB();

      // Preenche UUID automaticamente em registros legados e limpa duplicatas existentes no carregamento
      const backfillTarefas = [];
      for (const storeName of [STORES.FIOS, STORES.BIBLIOTECA, STORES.AMOSTRAS, STORES.PROJETOS]) {
        const ls = lsLerStore(storeName);
        const combinada = mesclarListasPorId(storeName, dadosIdb[storeName] || [], ls);
        const dedupIdb = deduplicarColecao(storeName, dadosIdb[storeName] || []);
        const idsRemover = dedupIdb.removidos
          .map((r) => Number(r?.id))
          .filter((idNum) => !Number.isNaN(idNum) && idNum > 0);
        const itensSemUuid = [];
        const listaNormalizada = combinada.map((item) => {
          if (item && (!String(item.uuid || "").trim() || !item.updatedAt)) {
            const agoraIso = item.atualizado_em || item.criado_em || new Date().toISOString();
            const atualizado = {
              ...item,
              uuid: String(item.uuid || "").trim() || gerarUuid(),
              lamport_ts: Number(item.lamport_ts) || 0,
              deleted_at: "",
              atualizado_em: item.atualizado_em || agoraIso,
              updatedAt: item.updatedAt || agoraIso,
            };
            itensSemUuid.push(atualizado);
            return atualizado;
          }
          return item;
        });
        cacheStores.set(storeName, listaNormalizada);
        if (ls.length > 0 && idsRemover.length > 0) {
          lsGravarStore(storeName, listaNormalizada);
        }
        if (itensSemUuid.length > 0 || idsRemover.length > 0) {
          backfillTarefas.push(
            garantirStoreIndexedDB(storeName)
              .then(
                (db) =>
                  new Promise((resolve) => {
                    const tx = db.transaction(storeName, "readwrite");
                    const st = tx.objectStore(storeName);
                    idsRemover.forEach((idRem) => st.delete(idRem));
                    itensSemUuid.forEach((it) => {
                      if (it.id !== undefined) st.put(it);
                    });
                    tx.oncomplete = () => resolve();
                    tx.onerror = () => resolve();
                  }),
              )
              .catch(() => {}),
          );
        }
      }
      if (backfillTarefas.length > 0) {
        await Promise.all(backfillTarefas);
      }
      return modoAtual;
    })();

    try {
      return await promessaModo;
    } finally {
      promessaModo = null;
    }
  }

  function precarregarTudo() {
    if (promessaPreload) return promessaPreload;
    promessaPreload = detectarModoEPrecarregar().finally(() => {
      promessaPreload = null;
    });
    return promessaPreload;
  }

  // ==========================================================================
  // OPERAÇÕES UNIFICADAS (obterTodos, salvar, salvarEmLote, excluir)
  // ==========================================================================

  async function obterTodos(storeName, forcarDisco = false) {
    if (!modoAtual) {
      await detectarModoEPrecarregar();
    }

    if (!forcarDisco && cacheStores.has(storeName)) {
      return [...cacheStores.get(storeName)];
    }

    if (!forcarDisco && leiturasEmVoo.has(storeName)) {
      return leiturasEmVoo
        .get(storeName)
        .then((lista) => (Array.isArray(lista) ? [...lista] : []));
    }

    const p = (async () => {
      try {
        let dados = [];
        if (modoAtual === "sqlite") {
          dados = await fetchLocalJson(`/api/${storeName}`);
          if (!Array.isArray(dados)) dados = [];
        } else {
          const db = await garantirStoreIndexedDB(storeName);
          dados = await new Promise((resolve) => {
            const tx = db.transaction(storeName, "readonly");
            const req = tx.objectStore(storeName).getAll();
            req.onsuccess = () => resolve(req.result || []);
            req.onerror = () => resolve([]);
          });
          const ls = lsLerStore(storeName);
          dados = mesclarListasPorId(storeName, dados, ls);
        }
        cacheStores.set(storeName, [...dados]);
        return [...dados];
      } catch {
        const ls = lsLerStore(storeName);
        if (ls.length > 0) {
          cacheStores.set(storeName, [...ls]);
          return [...ls];
        }
        return [...(cacheStores.get(storeName) || [])];
      } finally {
        leiturasEmVoo.delete(storeName);
      }
    })();

    leiturasEmVoo.set(storeName, p);
    return p;
  }

  function gerarUuid() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === "x" ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function anexarUuidsRelacionadosProjeto(payload) {
    if (!payload || typeof payload !== "object") return;
    const buscarUuidCache = (storeName, idNum) => {
      if (idNum === null || idNum === undefined || idNum === "") return "";
      const lista = cacheStores.get(storeName);
      if (!Array.isArray(lista)) return "";
      const achado = lista.find((it) => it && Number(it.id) === Number(idNum));
      return achado && achado.uuid ? String(achado.uuid) : "";
    };
    if (payload.agulha_id && !payload.agulha_uuid) {
      const u = buscarUuidCache(STORES.BIBLIOTECA, payload.agulha_id);
      if (u) payload.agulha_uuid = u;
    }
    if (payload.amostra_id && !payload.amostra_uuid) {
      const u = buscarUuidCache(STORES.AMOSTRAS, payload.amostra_id);
      if (u) payload.amostra_uuid = u;
    }
    if (payload.materiais && typeof payload.materiais === "object") {
      const mat = { ...payload.materiais };
      if (mat.agulha_id && !mat.agulha_uuid) {
        const u = buscarUuidCache(STORES.BIBLIOTECA, mat.agulha_id);
        if (u) mat.agulha_uuid = u;
      }
      if (mat.agulha_secundaria_id && !mat.agulha_secundaria_uuid) {
        const u = buscarUuidCache(STORES.BIBLIOTECA, mat.agulha_secundaria_id);
        if (u) mat.agulha_secundaria_uuid = u;
      }
      if (Array.isArray(mat.fios)) {
        mat.fios = mat.fios.map((f) => {
          if (!f || typeof f !== "object") return f;
          const fc = { ...f };
          const fid = fc.fio_id ?? fc.id;
          if (fid !== undefined && fid !== null && !fc.fio_uuid) {
            const fu = buscarUuidCache(STORES.FIOS, fid);
            if (fu) fc.fio_uuid = fu;
          }
          return fc;
        });
      }
      payload.materiais = mat;
    }
  }

  async function removerTombstoneLocal(storeName, uuidStr) {
    if (!uuidStr || modoAtual === "sqlite") return;
    try {
      const db = await garantirStoreIndexedDB(STORE_TOMBSTONES);
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_TOMBSTONES, "readwrite");
        tx.objectStore(STORE_TOMBSTONES).delete(`${storeName}:${uuidStr}`);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignora se IndexedDB indisponível
    }
  }

  async function registrarTombstoneLocal(storeName, itemAntigo, tsForcado = 0, deletedAtForcado = "") {
    if (!itemAntigo || modoAtual === "sqlite") return null;
    const uuidStr = String(itemAntigo.uuid || "").trim() || gerarUuid();
    const deletedAt = deletedAtForcado || new Date().toISOString();
    const lamportTs =
      tsForcado > 0
        ? tsForcado
        : typeof SyncReativo !== "undefined" && typeof SyncReativo.tickLamport === "function"
          ? SyncReativo.tickLamport(Number(itemAntigo.lamport_ts) || 0)
          : (Number(itemAntigo.lamport_ts) || 0) + 1;
    const regTomb = {
      chave: `${storeName}:${uuidStr}`,
      store: storeName,
      uuid: uuidStr,
      nome: String(itemAntigo.nome || storeName),
      categoria: itemAntigo.categoria || "",
      lamport_ts: lamportTs,
      deleted_at: deletedAt,
      atualizado_em: deletedAt,
    };
    try {
      const db = await garantirStoreIndexedDB(STORE_TOMBSTONES);
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_TOMBSTONES, "readwrite");
        tx.objectStore(STORE_TOMBSTONES).put(regTomb);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      try {
        const chLs = "ponto_trama_fallback_tombstones";
        const arr = JSON.parse(localStorage.getItem(chLs) || "[]");
        const filtrados = Array.isArray(arr) ? arr.filter((t) => t.chave !== regTomb.chave) : [];
        filtrados.unshift(regTomb);
        localStorage.setItem(chLs, JSON.stringify(filtrados.slice(0, 500)));
      } catch {
        // ignora
      }
    }
    return regTomb;
  }

  async function salvar(storeName, registro) {
    if (!modoAtual) await detectarModoEPrecarregar();

    const payload = { ...registro };
    let temId =
      payload.id !== undefined &&
      payload.id !== null &&
      payload.id !== "" &&
      !Number.isNaN(Number(payload.id));

    // Preserva UUID existente no cache se o registro já tinha ID local
    if (!String(payload.uuid || "").trim() && temId && cacheStores.has(storeName)) {
      const existentePorId = cacheStores
        .get(storeName)
        .find((item) => item && Number(item.id) === Number(payload.id));
      if (existentePorId && existentePorId.uuid) {
        payload.uuid = existentePorId.uuid;
      }
    }
    payload.uuid = String(payload.uuid || "").trim() || gerarUuid();
    payload.deleted_at = "";

    if (eventosMutacaoSuprimidos === 0) {
      const agoraIso = new Date().toISOString();
      payload.atualizado_em = agoraIso;
      payload.updatedAt = agoraIso;
      if (typeof SyncReativo !== "undefined" && typeof SyncReativo.tickLamport === "function") {
        payload.lamport_ts = SyncReativo.tickLamport(Number(payload.lamport_ts) || 0);
      } else {
        payload.lamport_ts = (Number(payload.lamport_ts) || 0) + 1;
      }
    } else {
      const tsPreservado = payload.updatedAt || payload.atualizado_em || payload.criado_em || new Date().toISOString();
      payload.atualizado_em = payload.atualizado_em || tsPreservado;
      payload.updatedAt = payload.updatedAt || tsPreservado;
      payload.lamport_ts = Number(payload.lamport_ts) || 0;
      if (payload.lamport_ts > 0 && typeof SyncReativo !== "undefined" && typeof SyncReativo.tickLamport === "function") {
        SyncReativo.tickLamport(payload.lamport_ts - 1);
      }
    }

    if (storeName === STORES.PROJETOS) {
      anexarUuidsRelacionadosProjeto(payload);
    }

    if (temId) {
      payload.id = Number(payload.id);
    } else {
      delete payload.id;
      // Upsert estrito por UUID imutável em todas as coleções: se já existir no cache, força UPDATE
      if (payload.uuid && cacheStores.has(storeName)) {
        const existente = cacheStores
          .get(storeName)
          .find((item) => item && item.uuid === payload.uuid);
        if (existente && existente.id !== undefined) {
          payload.id = Number(existente.id);
          temId = true;
        }
      }
    }

    let salvo;
    if (modoAtual === "sqlite") {
      try {
        const rota = temId
          ? `/api/${storeName}/${encodeURIComponent(payload.id)}`
          : `/api/${storeName}`;
        salvo = await fetchLocalJson(rota, {
          method: temId ? "PUT" : "POST",
          body: payload,
          timeoutMs: 5000,
        });
      } catch (errSql) {
        console.warn(
          `[BancoDadosPT] Falha SQLite em ${storeName}, usando fallback local:`,
          errSql,
        );
        salvo = lsSalvarRegistro(storeName, payload, temId);
      }
    } else {
      try {
        const db = await garantirStoreIndexedDB(storeName);
        salvo = await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, "readwrite");
          const store = tx.objectStore(storeName);
          const req = temId ? store.put(payload) : store.add(payload);
          req.onsuccess = () => {
            if (!temId) payload.id = req.result;
            resolve(payload);
          };
          req.onerror = () => reject(req.error);
        });
      } catch (errIdb) {
        console.warn(
          `[BancoDadosPT] IndexedDB indisponível em ${storeName}, salvando em localStorage:`,
          errIdb,
        );
        salvo = lsSalvarRegistro(storeName, payload, temId);
      }
    }

    if (cacheStores.has(storeName)) {
      const lista = cacheStores.get(storeName);
      const idx = lista.findIndex(
        (item) => Number(item.id) === Number(salvo.id),
      );
      if (idx !== -1) lista[idx] = salvo;
      else lista.unshift(salvo);
    }
    await removerTombstoneLocal(storeName, salvo.uuid);
    emitirMutacao(storeName, "salvar");
    if (eventosMutacaoSuprimidos === 0 && typeof SyncReativo !== "undefined" && typeof SyncReativo.despacharDelta === "function") {
      SyncReativo.despacharDelta(storeName, salvo.uuid || salvo.id, salvo);
    }
    return salvo;
  }

  async function salvarEmLote(storeName, itens) {
    if (!Array.isArray(itens) || itens.length === 0) return [];
    if (!modoAtual) await detectarModoEPrecarregar();

    const itensComUuid = itens.map((item) => {
      const copia = { ...item };
      copia.uuid = String(copia.uuid || "").trim() || gerarUuid();
      copia.deleted_at = "";
      const agoraIso = new Date().toISOString();
      if (eventosMutacaoSuprimidos === 0) {
        copia.atualizado_em = agoraIso;
        copia.updatedAt = agoraIso;
        copia.lamport_ts =
          typeof SyncReativo !== "undefined" && typeof SyncReativo.tickLamport === "function"
            ? SyncReativo.tickLamport(Number(copia.lamport_ts) || 0)
            : (Number(copia.lamport_ts) || 0) + 1;
      } else {
        const tsPres = copia.updatedAt || copia.atualizado_em || copia.criado_em || agoraIso;
        copia.atualizado_em = copia.atualizado_em || tsPres;
        copia.updatedAt = copia.updatedAt || tsPres;
        copia.lamport_ts = Number(copia.lamport_ts) || 0;
      }
      return copia;
    });

    if (modoAtual === "sqlite") {
      await fetchLocalJson(`/api/${storeName}`, {
        method: "POST",
        body: itensComUuid,
        timeoutMs: 8000,
      });
    } else {
      const db = await garantirStoreIndexedDB(storeName);
      const tx = db.transaction(storeName, "readwrite");
      const store = tx.objectStore(storeName);
      itensComUuid.forEach((item) => {
        const copia = { ...item };
        const temIdValido =
          copia.id !== undefined &&
          copia.id !== null &&
          copia.id !== "" &&
          !Number.isNaN(Number(copia.id)) &&
          Number(copia.id) > 0;
        if (temIdValido) {
          copia.id = Number(copia.id);
          store.put(copia);
        } else {
          delete copia.id;
          store.add(copia);
        }
      });
      await new Promise((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    }

    invalidarCache(storeName);
    const todos = await obterTodos(storeName, true);
    emitirMutacao(storeName, "salvarEmLote");
    return todos;
  }

  async function excluir(storeName, id) {
    if (!modoAtual) await detectarModoEPrecarregar();

    let itemExistente = null;
    if (cacheStores.has(storeName)) {
      itemExistente =
        cacheStores
          .get(storeName)
          .find((it) => it && (String(it.id) === String(id) || Number(it.id) === Number(id))) || null;
    }

    let infoDelSql = null;
    if (modoAtual === "sqlite") {
      try {
        infoDelSql = await fetchLocalJson(`/api/${storeName}/${encodeURIComponent(id)}`, {
          method: "DELETE",
          timeoutMs: 4000,
        });
      } catch {
        // tenta também limpar fallback local
      }
      lsExcluirRegistro(storeName, id);
    } else {
      if (!itemExistente) {
        try {
          const listaAtual = await obterTodos(storeName, true);
          itemExistente =
            listaAtual.find((it) => it && (String(it.id) === String(id) || Number(it.id) === Number(id))) || null;
        } catch {
          // ignora
        }
      }
      if (itemExistente && eventosMutacaoSuprimidos === 0) {
        infoDelSql = await registrarTombstoneLocal(storeName, itemExistente);
      }
      try {
        const db = await garantirStoreIndexedDB(storeName);
        await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, "readwrite");
          const store = tx.objectStore(storeName);
          const idNum = Number(id);
          if (!isNaN(idNum)) store.delete(idNum);
          store.delete(String(id));
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        // ignora se estiver no fallback
      }
      lsExcluirRegistro(storeName, id);
    }

    if (cacheStores.has(storeName)) {
      const lista = cacheStores.get(storeName);
      cacheStores.set(
        storeName,
        lista.filter(
          (item) =>
            String(item.id) !== String(id) && Number(item.id) !== Number(id),
        ),
      );
    }
    emitirMutacao(storeName, "excluir");
    if (eventosMutacaoSuprimidos === 0 && typeof SyncReativo !== "undefined" && typeof SyncReativo.despacharDelta === "function") {
      const uDel = infoDelSql?.uuid || itemExistente?.uuid || String(id);
      const delTs = infoDelSql?.deleted_at || new Date().toISOString();
      SyncReativo.despacharDelta(storeName, uDel, {
        uuid: uDel,
        nome: itemExistente?.nome || storeName,
        deleted_at: delTs,
        _acao: "excluir",
      });
    }
    return true;
  }

  function invalidarCache(storeName = null) {
    if (storeName) cacheStores.delete(storeName);
    else cacheStores.clear();
  }

  async function limparColecao(storeName) {
    if (!modoAtual) await detectarModoEPrecarregar();

    if (modoAtual === "sqlite") {
      try {
        await fetchLocalJson(`/api/${storeName}`, {
          method: "DELETE",
          headers: { "X-Confirm-Clear": "true" },
          timeoutMs: 5000,
        });
      } catch {
        // tenta também limpar fallback local
      }
    } else {
      try {
        const db = await garantirStoreIndexedDB(storeName);
        await new Promise((resolve, reject) => {
          const tx = db.transaction(storeName, "readwrite");
          tx.objectStore(storeName).clear();
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        });
      } catch {
        // ignora se estiver no fallback
      }
    }

    lsGravarStore(storeName, []);
    cacheStores.set(storeName, []);
    emitirMutacao(storeName, "limparColecao");
    return true;
  }

  async function exportarTudo() {
    if (!modoAtual) await detectarModoEPrecarregar();
    const [projetos, fios, itens_biblioteca, banco_amostras] =
      await Promise.all([
        obterTodos(STORES.PROJETOS, true),
        obterTodos(STORES.FIOS, true),
        obterTodos(STORES.BIBLIOTECA, true),
        obterTodos(STORES.AMOSTRAS, true),
      ]);
    return { projetos, fios, itens_biblioteca, banco_amostras };
  }

  async function exportarTombstones() {
    if (!modoAtual) await detectarModoEPrecarregar();
    const vazio = { fios: [], itens_biblioteca: [], banco_amostras: [], projetos: [] };
    if (modoAtual === "sqlite") return vazio;
    try {
      const db = await garantirStoreIndexedDB(STORE_TOMBSTONES);
      const lista = await new Promise((resolve) => {
        const tx = db.transaction(STORE_TOMBSTONES, "readonly");
        const req = tx.objectStore(STORE_TOMBSTONES).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      const agrupado = { fios: [], itens_biblioteca: [], banco_amostras: [], projetos: [] };
      for (const tb of lista) {
        if (tb && agrupado[tb.store]) {
          agrupado[tb.store].push({
            uuid: tb.uuid,
            nome: tb.nome || tb.store,
            categoria: tb.categoria || "",
            lamport_ts: Number(tb.lamport_ts) || 0,
            deleted_at: tb.deleted_at || new Date().toISOString(),
          });
        }
      }
      return agrupado;
    } catch {
      try {
        const raw = JSON.parse(localStorage.getItem("ponto_trama_fallback_tombstones") || "[]");
        const agrupado = { fios: [], itens_biblioteca: [], banco_amostras: [], projetos: [] };
        if (Array.isArray(raw)) {
          raw.forEach((tb) => {
            if (tb && agrupado[tb.store]) agrupado[tb.store].push(tb);
          });
        }
        return agrupado;
      } catch {
        return vazio;
      }
    }
  }

  async function importarTombstones(tombstones) {
    if (!tombstones || typeof tombstones !== "object" || modoAtual === "sqlite") return;
    try {
      const db = await garantirStoreIndexedDB(STORE_TOMBSTONES);
      await new Promise((resolve) => {
        const tx = db.transaction(STORE_TOMBSTONES, "readwrite");
        const st = tx.objectStore(STORE_TOMBSTONES);
        for (const col of [STORES.FIOS, STORES.BIBLIOTECA, STORES.AMOSTRAS, STORES.PROJETOS]) {
          const arr = Array.isArray(tombstones[col]) ? tombstones[col] : [];
          for (const tb of arr) {
            const u = String(tb?.uuid || "").trim();
            if (!u) continue;
            st.put({
              chave: `${col}:${u}`,
              store: col,
              uuid: u,
              nome: String(tb.nome || col),
              categoria: tb.categoria || "",
              lamport_ts: Number(tb.lamport_ts) || 0,
              deleted_at: String(tb.deleted_at || new Date().toISOString()),
            });
          }
        }
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } catch {
      // ignora fallback
    }
  }

  async function salvarBackupPreSync(pacote) {
    if (!pacote || typeof pacote !== "object") return false;
    const registro = {
      ...pacote,
      criado_em: pacote.criado_em || new Date().toISOString(),
    };
    delete registro.id;
    try {
      const db = await garantirStoreIndexedDB(STORE_BACKUPS_PRE_SYNC);
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_BACKUPS_PRE_SYNC, "readwrite");
        const st = tx.objectStore(STORE_BACKUPS_PRE_SYNC);
        st.add(registro);
        const reqAll = st.getAll();
        reqAll.onsuccess = () => {
          const todos = Array.isArray(reqAll.result) ? reqAll.result : [];
          todos.sort((a, b) => Number(b.id) - Number(a.id));
          if (todos.length > MAX_BACKUPS_PRE_SYNC) {
            todos.slice(MAX_BACKUPS_PRE_SYNC).forEach((excedente) => {
              if (excedente && excedente.id !== undefined) st.delete(excedente.id);
            });
          }
        };
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return true;
    } catch {
      try {
        localStorage.setItem("ponto_trama_backup_pre_sync_v1", JSON.stringify(registro));
        return true;
      } catch {
        return false;
      }
    }
  }

  async function listarBackupsPreSync() {
    try {
      const db = await garantirStoreIndexedDB(STORE_BACKUPS_PRE_SYNC);
      const todos = await new Promise((resolve) => {
        const tx = db.transaction(STORE_BACKUPS_PRE_SYNC, "readonly");
        const req = tx.objectStore(STORE_BACKUPS_PRE_SYNC).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => resolve([]);
      });
      todos.sort((a, b) => Number(b.id) - Number(a.id));
      return todos.slice(0, MAX_BACKUPS_PRE_SYNC).map((b, indice) => ({
        id: b.id,
        indice,
        criado_em: b.criado_em || "",
        origem_acao: b.origem_acao || "",
        contagem: {
          projetos: (b.dados?.projetos || []).length,
          fios: (b.dados?.fios || []).length,
          itens_biblioteca: (b.dados?.itens_biblioteca || []).length,
          banco_amostras: (b.dados?.banco_amostras || []).length,
        },
      }));
    } catch {
      return [];
    }
  }

  async function consumirBackupPreSync(indice = 0) {
    try {
      const db = await garantirStoreIndexedDB(STORE_BACKUPS_PRE_SYNC);
      return await new Promise((resolve) => {
        const tx = db.transaction(STORE_BACKUPS_PRE_SYNC, "readwrite");
        const st = tx.objectStore(STORE_BACKUPS_PRE_SYNC);
        const req = st.getAll();
        let escolhido = null;
        req.onsuccess = () => {
          const todos = Array.isArray(req.result) ? req.result : [];
          todos.sort((a, b) => Number(b.id) - Number(a.id));
          const idxLimpo = Math.max(0, Math.min(todos.length - 1, Number(indice) || 0));
          escolhido = todos[idxLimpo] || null;
          if (escolhido && escolhido.id !== undefined) {
            st.delete(escolhido.id);
          }
        };
        tx.oncomplete = () => resolve(escolhido);
        tx.onerror = () => resolve(null);
      });
    } catch {
      return null;
    }
  }

  async function importarTudo(dados, modo = "mesclar", opcoes = {}) {
    if (!dados || typeof dados !== "object") return { total: 0 };
    if (!modoAtual) await detectarModoEPrecarregar();
    const tombstones = opcoes && typeof opcoes.tombstones === "object" ? opcoes.tombstones : null;
    const resumo = await executarSemEventos(async () => {
      const resumoInterno = {
        projetos: 0,
        fios: 0,
        itens_biblioteca: 0,
        banco_amostras: 0,
      };

      if (modo === "substituir" && modoAtual === "sqlite") {
        try {
          const resSql = await fetchLocalJson("/api/sync/substituir", {
            method: "POST",
            body: { dados, tombstones },
            timeoutMs: 15000,
          });
          if (resSql && resSql.ok && resSql.resumo) {
            cacheStores.set(STORES.FIOS, resSql.fios || []);
            cacheStores.set(STORES.BIBLIOTECA, resSql.itens_biblioteca || []);
            cacheStores.set(STORES.AMOSTRAS, resSql.banco_amostras || []);
            cacheStores.set(STORES.PROJETOS, resSql.projetos || []);
            return resSql.resumo;
          }
        } catch {
          // fallback para importação item a item abaixo
        }
      }

      if (modo === "substituir") {
        await limparColecao(STORES.PROJETOS);
        await limparColecao(STORES.AMOSTRAS);
        await limparColecao(STORES.BIBLIOTECA);
        await limparColecao(STORES.FIOS);
      }

      if (tombstones) {
        await importarTombstones(tombstones);
      }

      const mapaIds = {
        fios: new Map(),
        itens_biblioteca: new Map(),
        banco_amostras: new Map(),
      };
      const mapaUuids = {
        fios: new Map(),
        itens_biblioteca: new Map(),
        banco_amostras: new Map(),
      };

      for (const col of [STORES.FIOS, STORES.BIBLIOTECA, STORES.AMOSTRAS]) {
        const recebidos = Array.isArray(dados[col]) ? dados[col] : [];
        const existentes = modo === "mesclar" ? await obterTodos(col) : [];
        const lista =
          modo === "mesclar"
            ? mesclarListasPorId(col, existentes, recebidos)
            : deduplicarColecao(col, recebidos).itens;
        for (const item of lista) {
          if (!item || typeof item !== "object" || item.deleted_at) continue;
          const oldId =
            item.id !== undefined && item.id !== null && item.id !== "" && !Number.isNaN(Number(item.id)) && Number(item.id) > 0
              ? Number(item.id)
              : null;
          const copia = { ...item };
          if (oldId !== null) copia.id = oldId;
          else delete copia.id;
          const salvo = await salvar(col, copia);
          if (salvo && salvo.id !== undefined) {
            const novoIdNum = Number(salvo.id);
            if (oldId !== null && !Number.isNaN(oldId)) {
              mapaIds[col].set(oldId, novoIdNum);
            }
            if (salvo.uuid) {
              mapaUuids[col].set(String(salvo.uuid), novoIdNum);
            }
          }
          resumoInterno[col]++;
        }
      }

      const resolverFk = (colAlvo, valId, valUuid) => {
        const u = String(valUuid || "").trim();
        if (u && mapaUuids[colAlvo].has(u)) {
          return mapaUuids[colAlvo].get(u);
        }
        if (valId !== undefined && valId !== null && valId !== "") {
          const n = Number(valId);
          if (mapaIds[colAlvo].has(n)) return mapaIds[colAlvo].get(n);
          return n;
        }
        return null;
      };

      const projRecebidos = Array.isArray(dados[STORES.PROJETOS])
        ? dados[STORES.PROJETOS]
        : [];
      const projExistentes = modo === "mesclar" ? await obterTodos(STORES.PROJETOS) : [];
      const listaProj =
        modo === "mesclar"
          ? mesclarListasPorId(STORES.PROJETOS, projExistentes, projRecebidos)
          : deduplicarColecao(STORES.PROJETOS, projRecebidos).itens;
      for (const item of listaProj) {
        if (!item || typeof item !== "object" || item.deleted_at) continue;
        const oldId =
          item.id !== undefined && item.id !== null && item.id !== "" && !Number.isNaN(Number(item.id)) && Number(item.id) > 0
            ? Number(item.id)
            : null;
        const copia = { ...item };
        if (oldId !== null) copia.id = oldId;
        else delete copia.id;

        if (copia.agulha_uuid || (copia.agulha_id !== undefined && copia.agulha_id !== null && copia.agulha_id !== "")) {
          copia.agulha_id = resolverFk("itens_biblioteca", copia.agulha_id, copia.agulha_uuid);
        }
        if (copia.amostra_uuid || (copia.amostra_id !== undefined && copia.amostra_id !== null && copia.amostra_id !== "")) {
          copia.amostra_id = resolverFk("banco_amostras", copia.amostra_id, copia.amostra_uuid);
        }
        if (copia.materiais && typeof copia.materiais === "object") {
          const mat = { ...copia.materiais };
          if (mat.agulha_uuid || (mat.agulha_id !== undefined && mat.agulha_id !== null && mat.agulha_id !== "")) {
            mat.agulha_id = resolverFk("itens_biblioteca", mat.agulha_id, mat.agulha_uuid || copia.agulha_uuid);
          }
          if (mat.agulha_secundaria_uuid || (mat.agulha_secundaria_id !== undefined && mat.agulha_secundaria_id !== null && mat.agulha_secundaria_id !== "")) {
            mat.agulha_secundaria_id = resolverFk("itens_biblioteca", mat.agulha_secundaria_id, mat.agulha_secundaria_uuid);
          }
          if (Array.isArray(mat.fios)) {
            mat.fios = mat.fios.map((f) => {
              if (!f || typeof f !== "object") return f;
              const fc = { ...f };
              const rawId = fc.fio_id ?? fc.id;
              const rawUuid = fc.fio_uuid || fc.uuid;
              const novoFid = resolverFk("fios", rawId, rawUuid);
              if (novoFid !== null) {
                if (fc.fio_id !== undefined || fc.id === undefined) fc.fio_id = novoFid;
                if (fc.id !== undefined) fc.id = novoFid;
              }
              return fc;
            });
          }
          copia.materiais = mat;
        }

        await salvar(STORES.PROJETOS, copia);
        resumoInterno[STORES.PROJETOS]++;
      }

      invalidarCache();
      await detectarModoEPrecarregar();
      return resumoInterno;
    });
    emitirMutacao("*", "importarTudo");
    return resumo;
  }

  function escapeHtml(texto) {
    if (texto === null || texto === undefined) return "";
    return String(texto)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function comprimirImagem(arquivo, maxDim = 760, qualidade = 0.8) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const img = new Image();
        img.onload = () => {
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          canvas.getContext("2d").drawImage(img, 0, 0, width, height);
          let out = canvas.toDataURL("image/webp", qualidade);
          if (!out.startsWith("data:image/webp"))
            out = canvas.toDataURL("image/jpeg", qualidade);
          resolve(out);
        };
        img.onerror = () => reject(new Error("Imagem inválida"));
        img.src = ev.target.result;
      };
      reader.onerror = () => reject(new Error("Erro ao ler arquivo"));
      reader.readAsDataURL(arquivo);
    });
  }

  function debounce(fn, esperaMs = 90) {
    let timer = null;
    return function (...args) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        fn.apply(this, args);
      }, esperaMs);
    };
  }

  async function substituirColecao(storeName, itens) {
    if (!modoAtual) await detectarModoEPrecarregar();
    return executarSemEventos(async () => {
      await limparColecao(storeName);
      if (Array.isArray(itens) && itens.length > 0) {
        await salvarEmLote(storeName, itens);
      }
      return obterTodos(storeName, true);
    });
  }

  return {
    DB_NOME,
    DB_VERSAO,
    STORES,
    obterModo: () => modoAtual || "detectando",
    abrir,
    precarregarTudo,
    obterTodos,
    listar: obterTodos,
    salvar,
    salvarEmLote,
    substituirColecao,
    excluir,
    gerarUuid,
    limparColecao,
    exportarTudo,
    exportarTombstones,
    importarTombstones,
    salvarBackupPreSync,
    listarBackupsPreSync,
    consumirBackupPreSync,
    importarTudo,
    deduplicarColecao,
    mesclarListasPorId,
    executarSemEventos,
    invalidarCache,
    escapeHtml,
    comprimirImagem,
    debounce,
  };
})();
