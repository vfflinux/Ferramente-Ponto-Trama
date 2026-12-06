// ==========================================================================
// PONTO & TRAMA — MÓDULO DE ATALHOS & REMAPPING (src/modules/settings/shortcuts)
// - Remapeamento global e contextual de atalhos de teclado
// - Detecção automática de conflitos de teclas
// - Persistência JSON local (localStorage) com Factory Reset
// ==========================================================================

const AtalhosConfig = (() => {
  const STORAGE_KEY = "ponto_trama_atalhos_json";

  const ATALHOS_PADRAO = {
    "global.salvar": { contexto: "global", combo: "Ctrl+S", descricao: "Salvar projeto ativo" },
    "global.desfazer": { contexto: "global", combo: "Ctrl+Z", descricao: "Desfazer última ação" },
    "global.refazer": { contexto: "global", combo: "Ctrl+Y", descricao: "Refazer ação" },
    "lousa.pincel": { contexto: "lousa", combo: "P", descricao: "Selecionar Pincel" },
    "lousa.borracha": { contexto: "lousa", combo: "E", descricao: "Selecionar Borracha" },
    "lousa.pan": { contexto: "lousa", combo: "Space", descricao: "Mover viewport (Pan)" },
    "lousa.limpar": { contexto: "lousa", combo: "Ctrl+Shift+Delete", descricao: "Limpar Tudo na Lousa" },
    "grafico.pincel": { contexto: "editor-graficos", combo: "B", descricao: "Pincel no Editor Gráfico" },
    "grafico.borracha": { contexto: "editor-graficos", combo: "E", descricao: "Borracha no Editor Gráfico" },
    "contador.mais": { contexto: "contador-carreiras", combo: "ArrowUp", descricao: "Incrementar carreira" },
    "contador.menos": { contexto: "contador-carreiras", combo: "ArrowDown", descricao: "Decrementar carreira" }
  };

  let mapaAtual = {};

  function clonarPadrao() {
    const out = {};
    for (const [k, v] of Object.entries(ATALHOS_PADRAO)) {
      out[k] = { ...v };
    }
    return out;
  }

  function normalizarCombo(combo) {
    return String(combo || "")
      .split("+")
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => (s.length === 1 ? s.toUpperCase() : s.charAt(0).toUpperCase() + s.slice(1)))
      .join("+");
  }

  function carregar() {
    const base = clonarPadrao();
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          for (const [acao, cfg] of Object.entries(parsed)) {
            if (base[acao] && cfg && cfg.combo) {
              base[acao].combo = normalizarCombo(cfg.combo);
            }
          }
        }
      }
    } catch {
      // ignora erro de JSON/storage
    }
    mapaAtual = base;
    return mapaAtual;
  }

  function persistir() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(mapaAtual));
    } catch {
      // ignora
    }
    if (typeof window !== "undefined" && window.__PONTO_TRAMA_DESKTOP__ === true) {
      try {
        fetch("/api/preferencias", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ atalhos_teclado: mapaAtual })
        }).catch(() => {});
      } catch {
        // ignora
      }
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("pt:atalhos-atualizados", { detail: obterTodos() }));
    }
  }

  function detectarConflito(acaoAlvo, novoCombo) {
    const norm = normalizarCombo(novoCombo);
    const alvo = mapaAtual[acaoAlvo];
    if (!alvo || !norm) return null;
    for (const [acao, cfg] of Object.entries(mapaAtual)) {
      if (acao === acaoAlvo) continue;
      const mesmoContexto = cfg.contexto === alvo.contexto || cfg.contexto === "global" || alvo.contexto === "global";
      if (mesmoContexto && normalizarCombo(cfg.combo) === norm) {
        return { acao, descricao: cfg.descricao, contexto: cfg.contexto, combo: norm };
      }
    }
    return null;
  }

  function remapear(acao, novoCombo, forcar = false) {
    if (!mapaAtual[acao]) return { ok: false, motivo: "acao_desconhecida" };
    const norm = normalizarCombo(novoCombo);
    if (!norm) return { ok: false, motivo: "combo_invalido" };
    const conflito = detectarConflito(acao, norm);
    if (conflito && !forcar) {
      return { ok: false, motivo: "conflito", conflito };
    }
    mapaAtual[acao].combo = norm;
    persistir();
    return { ok: true, acao, combo: norm };
  }

  function resetarPadrao() {
    mapaAtual = clonarPadrao();
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignora
    }
    persistir();
    return obterTodos();
  }

  function obterTodos() {
    if (Object.keys(mapaAtual).length === 0) carregar();
    return JSON.parse(JSON.stringify(mapaAtual));
  }

  function eventoParaCombo(e) {
    const partes = [];
    if (e.ctrlKey || e.metaKey) partes.push("Ctrl");
    if (e.altKey) partes.push("Alt");
    if (e.shiftKey) partes.push("Shift");
    const key = e.key === " " ? "Space" : e.key;
    if (key && !["Control", "Alt", "Shift", "Meta"].includes(key)) {
      partes.push(key.length === 1 ? key.toUpperCase() : key);
    }
    return partes.join("+");
  }

  carregar();

  return {
    ATALHOS_PADRAO,
    carregar,
    obterTodos,
    detectarConflito,
    remapear,
    resetarPadrao,
    eventoParaCombo
  };
})();
