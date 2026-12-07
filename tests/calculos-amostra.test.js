const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function carregarCalculosAmostra() {
  const codigo = fs.readFileSync(
    path.join(__dirname, "../frontend/src/modules/calculos-amostra.js"),
    "utf-8"
  );
  const ctx = vm.createContext({});
  vm.runInContext(`${codigo}\nthis.CalculosAmostra = CalculosAmostra;`, ctx);
  return ctx.CalculosAmostra;
}

const CalculosAmostra = carregarCalculosAmostra();

test("calcularTensaoMat calcula pontos/carreiras por medida e adaptacao de receita", () => {
  const porMedida = CalculosAmostra.calcularTensaoMat({
    larguraAm: 10,
    alturaAm: 10,
    pontosAm: 20,
    carreirasAm: 24,
    modo: "medida",
    unidade: "cm",
    metaLarg: 45,
    metaAlt: 60
  });
  assert.equal(porMedida.pontosInt, 90);
  assert.equal(porMedida.carreirasInt, 144);

  const porReceita = CalculosAmostra.calcularTensaoMat({
    larguraAm: 10,
    alturaAm: 10,
    pontosAm: 22,
    carreirasAm: 24,
    modo: "receita",
    unidade: "cm",
    recPtsBase: 20,
    recCarrBase: 24,
    recTotalPts: 100,
    recTotalCarr: 50
  });
  assert.equal(porReceita.pontosInt, 110);
  assert.equal(porReceita.carreirasInt, 50);
  assert.equal(porReceita.diffPct, 10);
});

test("calcularEstimativaConsumoFio calcula gramas, metros, novelos e alerta de estoque", () => {
  const res = CalculosAmostra.calcularEstimativaConsumoFio({
    largAm: 10,
    altAm: 10,
    ptsPorUn: 2,
    carrPorUn: 2,
    pontosExato: 100,
    carreirasExato: 100,
    modoAvancadoAtivo: true,
    amostraBancoSelecionada: { nome: "Ponto Baixo", peso_g: 12, metros: 24 },
    unidadeAtual: "cm",
    modoAtual: "medida",
    metaLargura: 50,
    metaAltura: 50,
    fioSelecionado: { nome: "Amigurumi", cor_nome: "Cru", peso_novelo_g: 125, metragem_novelo_m: 254, quantidade: 2 },
    agulhaSelecionada: null,
    pontoSelecionadoId: "padrao:croche-ponto-baixo",
    pontosCustomLista: []
  });

  assert.equal(res.incompleto, false);
  assert.equal(res.gramas, 300);
  assert.equal(res.metros, 600);
  assert.equal(res.novelosArredondados, 3);
  assert.equal(res.statusEstoque.ok, false);
});

test("calcularEstimativaConsumoFio trata modo inativo e dimensoes zeradas sem erro", () => {
  assert.equal(
    CalculosAmostra.calcularEstimativaConsumoFio({ modoAvancadoAtivo: false, amostraBancoSelecionada: null }),
    null
  );
  const incompleto = CalculosAmostra.calcularEstimativaConsumoFio({
    largAm: 10,
    altAm: 10,
    modoAvancadoAtivo: true,
    unidadeAtual: "cm",
    modoAtual: "medida",
    metaLargura: 0,
    metaAltura: 40
  });
  assert.equal(incompleto.incompleto, true);
});

test("calcularDistribuicaoUniforme gera sequencia exata circular/plana e valida limites", () => {
  const circular = CalculosAmostra.calcularDistribuicaoUniforme({
    operacao: "aumentar",
    tecnica: "croche",
    tipo: "circular",
    atuais: 18,
    qtd: 6
  });
  assert.equal(circular.erro, null);
  assert.equal(circular.finais, 24);
  assert.match(circular.receita, /\*2 pb, 1 aum\* ×6/);

  const erroDim = CalculosAmostra.calcularDistribuicaoUniforme({
    operacao: "diminuir",
    tecnica: "croche",
    tipo: "circular",
    atuais: 10,
    qtd: 6
  });
  assert.ok(erroDim.erro);
});
