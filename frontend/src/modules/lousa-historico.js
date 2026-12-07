// ==========================================================================
// PONTO & TRAMA — A LOUSA: HISTÓRICO UNDO/REDO & PERSISTÊNCIA LOCAL/PROJETO
// Extraído de lousa.js para modularidade sem regressão.
// ==========================================================================

const LousaHistorico = (() => {
  const STORAGE_AVULSA = "ponto_trama_lousa_avulsa_v1";
  const MAX_HISTORY = 80;

  function criarGerenciador(deps) {
    let undoStack = [];
    let redoStack = [];
    let saveTimer = null;

    function atualizarBotoesHistorico() {
      const btnU = document.getElementById("lousa-btn-undo");
      const btnR = document.getElementById("lousa-btn-redo");
      if (btnU) btnU.disabled = undoStack.length === 0;
      if (btnR) btnR.disabled = redoStack.length === 0;
    }

    function registrarHistorico() {
      const state = deps.getState();
      undoStack.push(
        JSON.stringify({
          nodes: state.nodes,
          grid: state.grid,
          guides: state.guides
        })
      );
      if (undoStack.length > MAX_HISTORY) undoStack.shift();
      redoStack = [];
      atualizarBotoesHistorico();
      agendarSalvamento();
    }

    function registrarSnapshotBruto(snapJson) {
      if (!snapJson) return;
      undoStack.push(snapJson);
      if (undoStack.length > MAX_HISTORY) undoStack.shift();
      redoStack = [];
      atualizarBotoesHistorico();
    }

    function removerUltimoUndoSeExistir() {
      if (undoStack.length > 0) {
        undoStack.pop();
        atualizarBotoesHistorico();
      }
    }

    function desfazer() {
      if (undoStack.length === 0) return;
      const state = deps.getState();
      redoStack.push(JSON.stringify({ nodes: state.nodes, grid: state.grid, guides: state.guides }));
      const prev = JSON.parse(undoStack.pop());
      state.nodes = prev.nodes || [];
      if (prev.grid) state.grid = prev.grid;
      if (prev.guides) state.guides = prev.guides;
      deps.selectedIds.clear();
      atualizarBotoesHistorico();
      deps.atualizarInspetor();
      agendarSalvamento();
      deps.solicitarRender();
    }

    function refazer() {
      if (redoStack.length === 0) return;
      const state = deps.getState();
      undoStack.push(JSON.stringify({ nodes: state.nodes, grid: state.grid, guides: state.guides }));
      const next = JSON.parse(redoStack.pop());
      state.nodes = next.nodes || [];
      if (next.grid) state.grid = next.grid;
      if (next.guides) state.guides = next.guides;
      deps.selectedIds.clear();
      atualizarBotoesHistorico();
      deps.atualizarInspetor();
      agendarSalvamento();
      deps.solicitarRender();
    }

    function agendarSalvamento() {
      const stEl = document.getElementById("lousa-status-salvo");
      if (stEl) stEl.textContent = "Salvando...";
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => salvarAgora(), 450);
    }

    function salvarAgora() {
      const snap = deps.cloneJson(deps.getState());
      const proj = deps.obterProjetoAtivoSafe();
      if (proj && typeof ProjetoContexto !== "undefined" && typeof ProjetoContexto.atualizarSecaoAtiva === "function") {
        ProjetoContexto.atualizarSecaoAtiva("lousa", snap, { origem: "lousa" });
      } else {
        try {
          localStorage.setItem(STORAGE_AVULSA, JSON.stringify(snap));
        } catch {
          // armazenamento cheio
        }
      }
      const stEl = document.getElementById("lousa-status-salvo");
      if (stEl) stEl.textContent = "Salvo";
    }

    function carregarEstado(dados) {
      const padrao = deps.criarEstadoPadrao();
      let novo;
      if (dados && typeof dados === "object" && Array.isArray(dados.nodes)) {
        novo = {
          ...padrao,
          ...dados,
          camera: { ...padrao.camera, ...(dados.camera || {}) },
          grid: {
            ...padrao.grid,
            ...(dados.grid || {}),
            gauge: { ...padrao.grid.gauge, ...((dados.grid && dados.grid.gauge) || {}) }
          },
          guides: {
            h: { ...padrao.guides.h, ...((dados.guides && dados.guides.h) || {}) },
            v: { ...padrao.guides.v, ...((dados.guides && dados.guides.v) || {}) }
          },
          nodes: dados.nodes
        };
      } else {
        novo = padrao;
      }
      deps.setState(novo);
      undoStack = [];
      redoStack = [];
      deps.selectedIds.clear();
      deps.sincronizarControlesTopo();
      atualizarBotoesHistorico();
      deps.atualizarBadgeProjeto();
      deps.atualizarInspetor();
      deps.solicitarRender();
    }

    function flushParaProjeto() {
      const tinhaSavePendente = Boolean(saveTimer);
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      const state = deps.getState();
      const proj = deps.obterProjetoAtivoSafe();
      const temConteudoLousa =
        (Array.isArray(state.nodes) && state.nodes.length > 0) ||
        Boolean(proj && proj.lousa && Object.keys(proj.lousa).length > 0);
      if (
        proj &&
        (tinhaSavePendente || temConteudoLousa) &&
        typeof ProjetoContexto !== "undefined" &&
        typeof ProjetoContexto.atualizarSecaoAtiva === "function"
      ) {
        ProjetoContexto.atualizarSecaoAtiva("lousa", deps.cloneJson(state), { origem: "lousa", imediato: true });
      }
    }

    function executarLimpezaTotalLousa() {
      const state = deps.getState();
      if (!Array.isArray(state.nodes) || state.nodes.length === 0) {
        deps.mostrarToast("A Lousa já está vazia");
        return;
      }
      registrarHistorico();
      const { canvas, ctx } = deps.getCanvasCtx();
      if (ctx && canvas) {
        ctx.save();
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      state.nodes.length = 0;
      deps.selectedIds.clear();
      atualizarBotoesHistorico();
      deps.atualizarInspetor();
      agendarSalvamento();
      deps.solicitarRender();
      deps.mostrarToast("Lousa limpa.", {
        duracao: 5000,
        acaoLabel: "↩ Desfazer",
        onAcao: () => desfazer()
      });
    }

    function limparDoProjeto() {
      if (saveTimer) {
        clearTimeout(saveTimer);
        saveTimer = null;
      }
      try {
        localStorage.removeItem(STORAGE_AVULSA);
      } catch {
        // ignora
      }
      carregarEstado(deps.criarEstadoPadrao());
    }

    function carregarDoProjetoOuLocal() {
      const proj = deps.obterProjetoAtivoSafe();
      if (proj && proj.lousa && Array.isArray(proj.lousa.nodes)) {
        carregarEstado(proj.lousa);
        return;
      }
      if (proj && (!proj.lousa || !Array.isArray(proj.lousa.nodes))) {
        carregarEstado(deps.criarEstadoPadrao());
        return;
      }
      try {
        const raw = localStorage.getItem(STORAGE_AVULSA);
        carregarEstado(raw ? JSON.parse(raw) : deps.criarEstadoPadrao());
      } catch {
        carregarEstado(deps.criarEstadoPadrao());
      }
    }

    return {
      atualizarBotoesHistorico,
      registrarHistorico,
      registrarSnapshotBruto,
      removerUltimoUndoSeExistir,
      desfazer,
      refazer,
      agendarSalvamento,
      salvarAgora,
      carregarEstado,
      flushParaProjeto,
      executarLimpezaTotalLousa,
      limparDoProjeto,
      carregarDoProjetoOuLocal
    };
  }

  return { STORAGE_AVULSA, MAX_HISTORY, criarGerenciador };
})();
if (typeof window !== "undefined") {
  window.LousaHistorico = LousaHistorico;
}
