// ==========================================================================
// PONTO & TRAMA — CÁLCULOS PURAMENTE MATEMÁTICOS DA CALCULADORA DE AMOSTRA
// Extraído de calculadora-amostra.js para modularidade sem regressão.
// ==========================================================================

const CalculosAmostra = (() => {
  const CM_POR_POLEGADA = 2.54;

  const PONTOS_BASE_PADRAO = [
    { id: "padrao:croche-ponto-baixo", nome: "Ponto Baixo (Base Crochê)", tecnica: "croche", fatorConsumo: 1.0, padrao: true },
    { id: "padrao:trico-ponto-malha", nome: "Ponto Meia / Malha (Base Tricô)", tecnica: "trico", fatorConsumo: 0.78, padrao: true },
    { id: "padrao:trico-cordoes", nome: "Cordões de Tricô", tecnica: "trico", fatorConsumo: 0.84, padrao: true },
    { id: "padrao:trico-barra", nome: "Barra 1×1 / 2×2 (Sanfonado)", tecnica: "trico", fatorConsumo: 0.9, padrao: true },
    { id: "padrao:trico-tranca", nome: "Trança / Cabo", tecnica: "trico", fatorConsumo: 1.05, padrao: true },
    { id: "padrao:trico-rendado", nome: "Rendido / Rendado (Lace)", tecnica: "trico", fatorConsumo: 0.68, padrao: true },
    { id: "padrao:trico-jacquard", nome: "Jacquard / Fair Isle", tecnica: "trico", fatorConsumo: 1.15, padrao: true }
  ];

  function formatarDecimal(valor, casas = 2) {
    const n = Number(valor) || 0;
    return n.toLocaleString("pt-BR", {
      minimumFractionDigits: casas,
      maximumFractionDigits: casas
    });
  }

  function formatarMedidaLimpa(valor) {
    const n = Number(valor) || 0;
    return Number(n.toFixed(2)).toString();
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

  function baseReferenciaReceita(unidadeAtual) {
    return unidadeAtual === "cm" ? 10 : 4;
  }

  function obterObjetoPontoAtivo(pontoSelecionadoId, pontosCustomLista = []) {
    return (
      PONTOS_BASE_PADRAO.find((p) => p.id === pontoSelecionadoId) ||
      pontosCustomLista.find((p) => p.id === pontoSelecionadoId) ||
      PONTOS_BASE_PADRAO[0]
    );
  }

  function calcularEstimativaConsumoFio({
    largAm,
    altAm,
    ptsPorUn,
    carrPorUn,
    pontosExato,
    carreirasExato,
    modoAvancadoAtivo,
    amostraBancoSelecionada,
    unidadeAtual,
    modoAtual,
    metaLargura,
    metaAltura,
    fioSelecionado,
    agulhaSelecionada,
    pontoSelecionadoId,
    pontosCustomLista
  }) {
    const deveCalcular = modoAvancadoAtivo || Boolean(amostraBancoSelecionada);
    if (!deveCalcular) return null;

    const fatorCm = unidadeAtual === "pol" ? CM_POR_POLEGADA : 1;
    const largAmCm = largAm * fatorCm;
    const altAmCm = altAm * fatorCm;
    const areaAmostraCm2 = largAmCm * altAmCm;

    let largPecaCm = 0;
    let altPecaCm = 0;

    if (modoAtual === "medida") {
      largPecaCm = (metaLargura || 0) * fatorCm;
      altPecaCm = (metaAltura || 0) * fatorCm;
    } else {
      if (ptsPorUn > 0 && pontosExato > 0) largPecaCm = (pontosExato / ptsPorUn) * fatorCm;
      if (carrPorUn > 0 && carreirasExato > 0) altPecaCm = (carreirasExato / carrPorUn) * fatorCm;
    }

    const areaPecaCm2 = largPecaCm * altPecaCm;
    if (!(areaPecaCm2 > 0) || !(areaAmostraCm2 > 0)) {
      return { incompleto: true };
    }

    const pesoNovelo = Number(fioSelecionado?.peso_novelo_g) || 0;
    const metragemNovelo = Number(fioSelecionado?.metragem_novelo_m) || 0;
    const texFio =
      Number(fioSelecionado?.tex) ||
      (pesoNovelo > 0 && metragemNovelo > 0 ? (pesoNovelo / metragemNovelo) * 1000 : 500);

    let gramas = 0;
    let metros = 0;
    let origem = "Estimativa pelo Ponto Base";

    const temPesoReal = amostraBancoSelecionada && Number(amostraBancoSelecionada.peso_g) > 0;
    const temMetrosReal = amostraBancoSelecionada && Number(amostraBancoSelecionada.metros) > 0;

    if (temPesoReal || temMetrosReal) {
      const fatorArea = areaPecaCm2 / areaAmostraCm2;
      origem = `Amostra Real (${amostraBancoSelecionada.nome})`;
      if (temPesoReal) gramas = Number(amostraBancoSelecionada.peso_g) * fatorArea;
      if (temMetrosReal) metros = Number(amostraBancoSelecionada.metros) * fatorArea;

      if (!temMetrosReal && gramas > 0 && texFio > 0) {
        metros = (gramas * 1000) / texFio;
      } else if (!temPesoReal && metros > 0 && texFio > 0) {
        gramas = (metros * texFio) / 1000;
      }
    } else {
      const pontoInfo = obterObjetoPontoAtivo(pontoSelecionadoId, pontosCustomLista);
      const fatorPonto = Number(pontoInfo?.fatorConsumo) || 1.0;
      const agulhaMm =
        Number(agulhaSelecionada?.atributos?.espessura_mm) ||
        Number(amostraBancoSelecionada?.agulha_mm) ||
        4.0;

      const fatorAgulha = Math.pow(4.0 / Math.max(1.75, Math.min(12.0, agulhaMm)), 0.35);
      const metrosPor100cm2 = 12.0 * fatorPonto * fatorAgulha;

      metros = (areaPecaCm2 / 100) * metrosPor100cm2;
      gramas = (metros * texFio) / 1000;
      origem = `${pontoInfo.nome.split(" (")[0]} • ${agulhaMm}mm`;
    }

    let novelosExatos = 0;
    if (pesoNovelo > 0 && gramas > 0) {
      novelosExatos = gramas / pesoNovelo;
    } else if (metragemNovelo > 0 && metros > 0) {
      novelosExatos = metros / metragemNovelo;
    } else if (gramas > 0) {
      novelosExatos = gramas / 100;
    }

    const novelosArredondados = novelosExatos > 0 ? Math.ceil(novelosExatos) : 0;

    let statusEstoque = null;
    if (fioSelecionado && novelosExatos > 0) {
      const disponivel = Number(fioSelecionado.quantidade) || 0;
      if (disponivel >= novelosExatos) {
        statusEstoque = {
          ok: true,
          texto: `✅ Estoque suficiente: você tem ${formatarDecimal(disponivel, 1)} nov. de ${fioSelecionado.nome} (${fioSelecionado.cor_nome || ""}).`
        };
      } else {
        const falta = novelosExatos - disponivel;
        statusEstoque = {
          ok: false,
          texto: `⚠️ Estoque insuficiente: você tem ${formatarDecimal(disponivel, 1)} nov. (faltam ~${formatarDecimal(falta, 1)} nov. de ${fioSelecionado.nome}).`
        };
      }
    }

    return {
      incompleto: false,
      gramas,
      metros,
      novelosExatos,
      novelosArredondados,
      usaNoveloPadrao100g: !(pesoNovelo > 0 || metragemNovelo > 0),
      origem,
      statusEstoque
    };
  }

  function calcularDistribuicaoUniforme({ operacao, tecnica, tipo, atuais, qtd }) {
    const base = Math.max(0, parseInt(atuais, 10) || 0);
    const n = Math.max(0, parseInt(qtd, 10) || 0);

    if (base < 2 || n < 1) {
      return { erro: "Informe pelo menos 2 pontos atuais e 1 aumento/diminuição." };
    }

    const ptSimples = tecnica === "trico" ? "m" : "pb";
    const ptAcao = operacao === "diminuir" ? (tecnica === "trico" ? "2jm" : "dim") : "aum";
    const finais = operacao === "diminuir" ? base - n : base + n;

    if (operacao === "diminuir" && n > Math.floor(base / 2)) {
      return {
        erro: `Com ${base} pontos atuais, o máximo de diminuições (2 pts juntos) nesta carreira é ${Math.floor(base / 2)}.`
      };
    }

    const consumoPorAcao = operacao === "diminuir" ? 2 : tecnica === "croche" ? 1 : 0;
    if (operacao === "aumentar" && tecnica === "croche" && n > base) {
      return {
        erro: `Em crochê (2 pb no mesmo ponto), o máximo de aumentos em ${base} pontos é ${base} (dobra a carreira).`
      };
    }

    const simplesTotal = base - n * consumoPorAcao;
    let receita = "";
    let detalhe = "";

    if (tipo === "circular" || n === 1) {
      const q = Math.floor(simplesTotal / n);
      const r = simplesTotal % n;
      const qtdMenor = n - r;
      const qtdMaior = r;

      const partes = [];
      if (qtdMenor > 0) {
        partes.push(q > 0 ? `*${q} ${ptSimples}, 1 ${ptAcao}* ×${qtdMenor}` : `*1 ${ptAcao}* ×${qtdMenor}`);
      }
      if (qtdMaior > 0) {
        partes.push(`*${q + 1} ${ptSimples}, 1 ${ptAcao}* ×${qtdMaior}`);
      }
      receita = partes.join("; ");
      detalhe = `✓ Conferência: consome exatamente ${base} pts de base → termina com ${finais} pts (${tecnica === "trico" && operacao === "aumentar" ? "usando aumento intercalado M1/laç entre pontos" : operacao === "aumentar" ? "2 pontos no mesmo ponto de base" : "2 pontos fechados juntos"}).`;
    } else {
      const espacos = n + 1;
      const q = Math.floor(simplesTotal / espacos);
      const r = simplesTotal % espacos;
      const blocos = [];
      for (let i = 0; i < espacos; i++) {
        const inicioResto = Math.floor((espacos - r) / 2);
        const extra = i >= inicioResto && i < inicioResto + r ? 1 : 0;
        blocos.push(q + extra);
      }
      const bordaIni = blocos[0];
      const bordaFim = blocos[blocos.length - 1];
      const miolo = blocos.slice(1, -1);

      const cont = new Map();
      miolo.forEach((v) => cont.set(v, (cont.get(v) || 0) + 1));

      const seq = [];
      if (bordaIni > 0) seq.push(`${bordaIni} ${ptSimples}`);
      seq.push(`1 ${ptAcao}`);
      cont.forEach((vezes, pts) => {
        if (vezes === 1) {
          seq.push(pts > 0 ? `${pts} ${ptSimples}, 1 ${ptAcao}` : `1 ${ptAcao}`);
        } else {
          seq.push(pts > 0 ? `*${pts} ${ptSimples}, 1 ${ptAcao}* ×${vezes}` : `*1 ${ptAcao}* ×${vezes}`);
        }
      });
      if (bordaFim > 0) seq.push(`${bordaFim} ${ptSimples}`);

      receita = seq.join(", ");
      detalhe = `✓ Simetria plana (ida e volta): ${bordaIni} ${ptSimples} no início e ${bordaFim} ${ptSimples} no fim • ${base} pts de base → ${finais} pts finais.`;
    }

    return {
      erro: null,
      base,
      n,
      finais,
      receita,
      detalhe,
      resumo: `${base} → ${finais} pontos (${operacao === "diminuir" ? `−${n} diminuições` : `+${n} aumentos`})`
    };
  }

  function calcularTensaoMat({
    larguraAm,
    alturaAm,
    pontosAm,
    carreirasAm,
    modo = "medida",
    unidade = "cm",
    metaLarg = 0,
    metaAlt = 0,
    recPtsBase = 0,
    recCarrBase = 0,
    recTotalPts = 0,
    recTotalCarr = 0
  }) {
    const ptsPorUnidade = larguraAm > 0 && pontosAm > 0 ? pontosAm / larguraAm : 0;
    const carrPorUnidade = alturaAm > 0 && carreirasAm > 0 ? carreirasAm / alturaAm : 0;
    let pontosExato = 0;
    let carreirasExato = 0;
    let diffPct = 0;

    if (modo === "medida") {
      if (ptsPorUnidade > 0 && metaLarg > 0) pontosExato = ptsPorUnidade * metaLarg;
      if (carrPorUnidade > 0 && metaAlt > 0) carreirasExato = carrPorUnidade * metaAlt;
    } else {
      const baseRef = baseReferenciaReceita(unidade);
      if (ptsPorUnidade > 0 && recPtsBase > 0 && recTotalPts > 0) {
        const densidadeReceitaPts = recPtsBase / baseRef;
        const proporcaoPts = ptsPorUnidade / densidadeReceitaPts;
        pontosExato = recTotalPts * proporcaoPts;
        diffPct = Math.round((proporcaoPts - 1) * 100);
      }
      if (carrPorUnidade > 0 && recCarrBase > 0 && recTotalCarr > 0) {
        const densidadeReceitaCarr = recCarrBase / baseRef;
        carreirasExato = recTotalCarr * (carrPorUnidade / densidadeReceitaCarr);
      }
    }

    return {
      ptsPorUnidade,
      carrPorUnidade,
      pontosExato,
      carreirasExato,
      pontosInt: Math.round(pontosExato),
      carreirasInt: Math.round(carreirasExato),
      diffPct
    };
  }

  return {
    CM_POR_POLEGADA,
    PONTOS_BASE_PADRAO,
    formatarDecimal,
    formatarMedidaLimpa,
    escapeHtml,
    baseReferenciaReceita,
    obterObjetoPontoAtivo,
    calcularTensaoMat,
    calcularEstimativaConsumoFio,
    calcularDistribuicaoUniforme
  };
})();
