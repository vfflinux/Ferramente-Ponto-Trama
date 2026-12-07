const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function carregarEditorGraficos() {
  const ctx = vm.createContext({
    Uint8Array,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    console,
    setTimeout,
    clearTimeout,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    window: { addEventListener: () => {} }
  });
  const arquivos = [
    "../frontend/src/modules/editor-graficos-paleta.js",
    "../frontend/src/modules/editor-graficos-canvas.js",
    "../frontend/src/modules/editor-graficos.js"
  ];
  for (const rel of arquivos) {
    const abs = path.join(__dirname, rel);
    if (fs.existsSync(abs)) {
      vm.runInContext(fs.readFileSync(abs, "utf-8"), ctx);
    }
  }
  vm.runInContext("this.EditorGraficos = EditorGraficos;", ctx);
  return ctx.EditorGraficos;
}

const EditorGraficos = carregarEditorGraficos();

test("codificarCelulasRle e decodificarCelulasRle preservam grade 24x24 intacta", () => {
  const original = new Uint8Array(24 * 24);
  original.fill(0);
  original.fill(2, 10, 28);
  original[28] = 5;
  original.fill(3, 100, 145);

  const rle = EditorGraficos.codificarCelulasRle(original);
  assert.ok(rle.includes("0x10,2x18,5,0x71,3x45"));

  const restaurado = EditorGraficos.decodificarCelulasRle(rle, original.length);
  assert.deepEqual(Array.from(restaurado), Array.from(original));
});

test("codificarCelulasRle retorna vazio para entrada vazia ou nula", () => {
  assert.equal(EditorGraficos.codificarCelulasRle(new Uint8Array(0)), "");
  assert.equal(EditorGraficos.codificarCelulasRle(null), "");
});

test("decodificarCelulasRle trunca excessos e preenche faltas com zero", () => {
  const curto = EditorGraficos.decodificarCelulasRle("4x3", 6);
  assert.deepEqual(Array.from(curto), [4, 4, 4, 0, 0, 0]);

  const longo = EditorGraficos.decodificarCelulasRle("1x10,2x10", 5);
  assert.deepEqual(Array.from(longo), [1, 1, 1, 1, 1]);
});

test("decodificarCelulasRle lida com string invalida sem lancar excecao", () => {
  const invalido = EditorGraficos.decodificarCelulasRle(null, 4);
  assert.deepEqual(Array.from(invalido), [0, 0, 0, 0]);
});
