const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function carregarPrecificacao() {
  const codigo = fs.readFileSync(
    path.join(__dirname, "../frontend/src/modules/calculadora-precificacao.js"),
    "utf-8"
  );
  const ctx = vm.createContext({
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    parseFloat,
    parseInt,
    isNaN,
    console,
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { getElementById: () => null, querySelectorAll: () => [] },
    window: { addEventListener: () => {} }
  });
  vm.runInContext(`${codigo}\nthis.CalculadoraPrecificacao = CalculadoraPrecificacao;`, ctx);
  return ctx.CalculadoraPrecificacao;
}

const CalculadoraPrecificacao = carregarPrecificacao();

test("calcularValoresPuros soma material por novelo/gramas, mao de obra, acessorios e margem", () => {
  const res = CalculadoraPrecificacao.calcularValoresPuros({
    linhas: [
      { nome: "Barroco", valor: 24, qtd: 2, unidade: "un" },
      { nome: "Amigurumi", valor: 20, qtd: 50, unidade: "g", peso_novelo_g: 100 }
    ],
    horasGastas: 4,
    valorHora: 15,
    valorAcessorios: 12,
    margemLucro: 50
  });

  assert.equal(res.subtotalLinhas, 58);
  assert.equal(res.subtotalMaoObra, 60);
  assert.equal(res.subtotalAcessorios, 12);
  assert.equal(res.custoTotal, 130);
  assert.equal(res.precoVenda, 195);
  assert.equal(res.lucroReal, 65);
});

test("calcularValoresPuros trata entradas vazias ou negativas sem NaN", () => {
  const res = CalculadoraPrecificacao.calcularValoresPuros({
    linhas: [{ nome: "Invalido", valor: -10, qtd: 3, unidade: "un" }],
    horasGastas: -2,
    valorHora: 20,
    valorAcessorios: -5,
    margemLucro: -30
  });

  assert.equal(res.subtotalLinhas, 0);
  assert.equal(res.custoTotal, 0);
  assert.equal(res.precoVenda, 0);
  assert.equal(res.lucroReal, 0);
});

test("calcularValoresPuros em gramas sem peso do novelo usa multiplicacao direta", () => {
  const res = CalculadoraPrecificacao.calcularValoresPuros({
    linhas: [{ nome: "Fio Avulso", valor: 0.25, qtd: 80, unidade: "g" }],
    horasGastas: 0,
    valorHora: 0,
    valorAcessorios: 0,
    margemLucro: 20
  });

  assert.equal(res.subtotalLinhas, 20);
  assert.equal(res.precoVenda, 24);
});
