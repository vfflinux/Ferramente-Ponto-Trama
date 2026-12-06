// ==========================================================================
// PONTO & TRAMA — EXPORTAÇÃO E PERSISTÊNCIA DA CALCULADORA DE AMOSTRA
// Extraído de calculadora-amostra.js para modularidade sem regressão.
// ==========================================================================

const AmostraExportacao = (() => {
  function gerarTextoResumoResultado({
    modoAtual,
    unidadeAtual,
    larguraAmostra,
    alturaAmostra,
    pontosAmostra,
    carreirasAmostra,
    metaLargura,
    metaAltura,
    receitaTotalPontos,
    receitaTotalCarreiras,
    ultimoResultado
  }) {
    const fmt = typeof CalculosAmostra !== "undefined"
      ? CalculosAmostra.formatarMedidaLimpa
      : (v) => String(Number((Number(v) || 0).toFixed(2)));

    const largAm = fmt(larguraAmostra || 0);
    const altAm = fmt(alturaAmostra || 0);
    const ptsAm = pontosAmostra || 0;
    const carrAm = carreirasAmostra || 0;

    const linhas = [
      modoAtual === "medida"
        ? "🧶 Calculadora de Amostra - Ponto & Trama"
        : "🧶 Adaptação de Receita - Ponto & Trama",
      `Amostra: ${ptsAm} pts × ${carrAm || "—"} carr em ${largAm} × ${altAm} ${unidadeAtual}`
    ];

    if (modoAtual === "medida") {
      const metaL = fmt(metaLargura || 0);
      const metaA = fmt(metaAltura || 0);
      linhas.push(`Meta da peça: ${metaL} × ${metaA} ${unidadeAtual}`);
      linhas.push(`Resultado: ${ultimoResultado.pontosInt} pontos iniciais × ${ultimoResultado.carreirasInt} carreiras`);
    } else {
      const recPts = receitaTotalPontos || 0;
      const recCarr = receitaTotalCarreiras || 0;
      linhas.push(`Receita original: ${recPts} pts${recCarr > 0 ? ` × ${recCarr} carr` : ""}`);
      linhas.push(`Adaptado: ${ultimoResultado.pontosInt} pontos × ${ultimoResultado.carreirasInt} carreiras`);
    }

    if (ultimoResultado.consumo && !ultimoResultado.consumo.incompleto) {
      const c = ultimoResultado.consumo;
      linhas.push(
        `Consumo estimado (${c.origem}): ~${Math.round(c.gramas)}g / ~${Math.round(c.metros)}m (${c.novelosArredondados} novelo(s))`
      );
    }

    return linhas.join("\n");
  }

  function copiarTextoParaClipboard(texto, onSucesso) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(texto).then(onSucesso).catch(onSucesso);
    } else {
      const ta = document.createElement("textarea");
      ta.value = texto;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        // ignora
      }
      ta.remove();
      onSucesso();
    }
  }

  function carregarAmostrasStorage(storageKey) {
    try {
      const bruto = localStorage.getItem(storageKey);
      const parsed = bruto ? JSON.parse(bruto) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  function persistirAmostrasStorage(storageKey, lista) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(lista));
    } catch {
      // ignora erro de quota
    }
  }

  return {
    gerarTextoResumoResultado,
    copiarTextoParaClipboard,
    carregarAmostrasStorage,
    persistirAmostrasStorage
  };
})();
