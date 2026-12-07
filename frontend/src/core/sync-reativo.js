// ==========================================================================
// PONTO & TRAMA — SINCRONIZAÇÃO REATIVA BIDIRECIONAL & CRDTs
// - Despacha deltas compactos: { entity_id, store, version_vector, lamport_ts, patch_set }
// - PN-Counter (CRDT) para contagem de carreiras
// - LWW (Last-Write-Wins) ancorado em relógio de Lamport para escalares de fios
// - Atualiza stores reativas locais sem reload visual de tela
// ==========================================================================

const SyncReativo = (() => {
  const NODE_ID_KEY = "ponto_trama_sync_node_id";
  const LAMPORT_KEY = "ponto_trama_lamport_ts";
  let nodeId = "";
  let lamportClock = 0;
  const versionVector = {};
  let eventSource = null;
  let canal = null;

  function obterNodeId() {
    if (nodeId) return nodeId;
    try {
      nodeId = localStorage.getItem(NODE_ID_KEY) || "";
      if (!nodeId) {
        nodeId =
          typeof BancoDadosPT !== "undefined" && typeof BancoDadosPT.gerarUuid === "function"
            ? BancoDadosPT.gerarUuid()
            : `node-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        localStorage.setItem(NODE_ID_KEY, nodeId);
      }
    } catch {
      nodeId = `node-${Date.now().toString(36)}`;
    }
    return nodeId;
  }

  function tickLamport(remotoTs = 0) {
    if (lamportClock === 0) {
      try {
        lamportClock = parseInt(localStorage.getItem(LAMPORT_KEY) || "0", 10) || 0;
      } catch {
        lamportClock = 0;
      }
    }
    lamportClock = Math.max(lamportClock, Number(remotoTs) || 0) + 1;
    const id = obterNodeId();
    versionVector[id] = (versionVector[id] || 0) + 1;
    try {
      localStorage.setItem(LAMPORT_KEY, String(lamportClock));
    } catch {
      // ignora
    }
    return lamportClock;
  }

  // PN-Counter (CRDT) para contagem de carreiras por node_id
  const PNCounter = {
    criar(valorInicial = 0, chaveBase = "__base__") {
      const v = Math.max(0, parseInt(valorInicial, 10) || 0);
      return { p: v > 0 ? { [chaveBase]: v } : {}, n: {} };
    },
    garantir(pn, valorFallback = 0) {
      if (pn && typeof pn === "object" && (pn.p || pn.n)) {
        const pLimpo = {};
        const nLimpo = {};
        for (const [k, v] of Object.entries(pn.p || {})) {
          const iv = Math.max(0, parseInt(v, 10) || 0);
          if (iv > 0) pLimpo[k] = iv;
        }
        for (const [k, v] of Object.entries(pn.n || {})) {
          const iv = Math.max(0, parseInt(v, 10) || 0);
          if (iv > 0) nLimpo[k] = iv;
        }
        return { p: pLimpo, n: nLimpo };
      }
      return this.criar(valorFallback, "__base__");
    },
    incrementar(pn, delta = 1, valorFallback = 0) {
      const id = obterNodeId();
      const estado = this.garantir(pn, valorFallback);
      const d = parseInt(delta, 10) || 0;
      if (d > 0) {
        estado.p[id] = (estado.p[id] || 0) + d;
      } else if (d < 0) {
        estado.n[id] = (estado.n[id] || 0) + Math.abs(d);
      }
      return estado;
    },
    definirValor(pn, novoValor, valorAnteriorFallback = 0) {
      const estado = this.garantir(pn, valorAnteriorFallback);
      const alvo = Math.max(0, parseInt(novoValor, 10) || 0);
      const atual = this.valor(estado);
      const delta = alvo - atual;
      if (delta === 0) return estado;
      return this.incrementar(estado, delta, valorAnteriorFallback);
    },
    mesclar(a, b, fallbackA = 0, fallbackB = 0, priorizarB = true) {
      const temA = Boolean(a && typeof a === "object" && (a.p || a.n));
      const temB = Boolean(b && typeof b === "object" && (b.p || b.n));
      if (!temA && !temB) {
        return this.criar(priorizarB ? fallbackB : fallbackA, "__base__");
      }
      const estA = this.garantir(a, fallbackA);
      const estB = this.garantir(b, fallbackB);
      const res = { p: { ...estA.p }, n: { ...estA.n } };
      for (const [k, v] of Object.entries(estB.p)) {
        res.p[k] = Math.max(res.p[k] || 0, Number(v) || 0);
      }
      for (const [k, v] of Object.entries(estB.n)) {
        res.n[k] = Math.max(res.n[k] || 0, Number(v) || 0);
      }
      return res;
    },
    valor(pn) {
      if (!pn || typeof pn !== "object") return 0;
      const somaP = Object.values(pn.p || {}).reduce((acc, v) => acc + (Number(v) || 0), 0);
      const somaN = Object.values(pn.n || {}).reduce((acc, v) => acc + (Number(v) || 0), 0);
      return Math.max(0, somaP - somaN);
    }
  };

  // LWW (Last-Write-Wins) ancorado em relógio de Lamport para escalares de estoque de fios
  function resolverLWW(localReg, remotoPatch, remotoTs = 0, remotoNodeId = "") {
    const localTs = Number(localReg?.lamport_ts) || 0;
    const remTs = Number(remotoTs) || 0;
    if (remTs > localTs || (remTs === localTs && remotoNodeId > obterNodeId())) {
      return { ...localReg, ...remotoPatch, lamport_ts: remTs };
    }
    return localReg;
  }

  function despacharDelta(store, entityId, patchSet) {
    const ts = tickLamport();
    const delta = {
      entity_id: entityId,
      store,
      version_vector: { ...versionVector },
      lamport_ts: ts,
      node_id: obterNodeId(),
      patch_set: patchSet
    };

    try {
      if (canal) canal.postMessage(delta);
    } catch {
      // ignora
    }

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("pt:sync-delta", { detail: delta }));
      if (window.__PONTO_TRAMA_DESKTOP__ === true) {
        fetch("/api/sync/delta", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(delta),
          keepalive: true
        }).catch(() => {});
      }
    }
    return delta;
  }

  function aplicarDeltaRecebido(delta) {
    if (!delta || !delta.store || !delta.entity_id || !delta.patch_set) return;
    if (delta.node_id && delta.node_id === obterNodeId()) return;
    tickLamport(delta.lamport_ts);
    if (delta.version_vector && typeof delta.version_vector === "object") {
      for (const [k, v] of Object.entries(delta.version_vector)) {
        versionVector[k] = Math.max(versionVector[k] || 0, Number(v) || 0);
      }
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("pt:sync-delta-aplicado", { detail: delta }));
    }
  }

  function init() {
    obterNodeId();
    if (typeof BroadcastChannel !== "undefined") {
      try {
        canal = new BroadcastChannel("ponto_trama_sync_deltas");
        canal.onmessage = (e) => aplicarDeltaRecebido(e.data);
      } catch {
        canal = null;
      }
    }
    if (typeof window !== "undefined" && window.__PONTO_TRAMA_DESKTOP__ === true && typeof EventSource !== "undefined") {
      try {
        eventSource = new EventSource("/api/sync/stream");
        eventSource.addEventListener("delta", (e) => {
          try {
            aplicarDeltaRecebido(JSON.parse(e.data));
          } catch {
            // ignora
          }
        });
      } catch {
        eventSource = null;
      }
    }
  }

  return {
    init,
    PNCounter,
    resolverLWW,
    tickLamport,
    despacharDelta,
    aplicarDeltaRecebido,
    obterLamportAtual: () => {
      if (lamportClock === 0) {
        try {
          lamportClock = parseInt(localStorage.getItem(LAMPORT_KEY) || "0", 10) || 0;
        } catch {
          lamportClock = 0;
        }
      }
      return lamportClock;
    },
    obterVersionVector: () => ({ ...versionVector }),
    obterNodeId
  };
})();
if (typeof module !== "undefined" && module.exports) {
  module.exports = { SyncReativo };
}
