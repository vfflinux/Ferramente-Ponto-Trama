const test = require("node:test");
const assert = require("node:assert/strict");
const MesaDigitalizadoraPT = require("../frontend/src/core/mesa-digitalizadora.js");

test("aplicarCurvaPressao diferencia curvas suave, linear e firme", () => {
  const suave = MesaDigitalizadoraPT.aplicarCurvaPressao(0.5, "suave");
  const linear = MesaDigitalizadoraPT.aplicarCurvaPressao(0.5, "linear");
  const firme = MesaDigitalizadoraPT.aplicarCurvaPressao(0.5, "firme");

  assert.ok(suave > linear, `Esperado suave (${suave}) > linear (${linear})`);
  assert.ok(linear > firme, `Esperado linear (${linear}) > firme (${firme})`);
  assert.equal(linear, 0.5);
});

test("calcularPressaoPorVelocidade reduz espessura em movimentos rápidos e aumenta nos lentos", () => {
  const lento = MesaDigitalizadoraPT.calcularPressaoPorVelocidade(0.1, 0.55);
  const rapido = MesaDigitalizadoraPT.calcularPressaoPorVelocidade(2.4, 0.55);
  assert.ok(lento > rapido, `Esperado lento (${lento}) > rapido (${rapido})`);
  assert.ok(rapido >= 0.18 && lento <= 0.92);
});

test("criarSuavizador passa pontos diretos em 0% e atenua jitter em 80%", () => {
  const direto = MesaDigitalizadoraPT.criarSuavizador(0);
  direto.adicionar(0, 0, 0.5, 0);
  const pDireto = direto.adicionar(10, 10, 0.5, 8);
  assert.equal(pDireto.x, 10);
  assert.equal(pDireto.y, 10);

  const suave = MesaDigitalizadoraPT.criarSuavizador(80);
  suave.adicionar(0, 0, 0.5, 0);
  const pSuave = suave.adicionar(10, 0, 0.5, 16);
  assert.ok(pSuave.x > 0 && pSuave.x < 10, `Esperado suavização intermediária, veio ${pSuave.x}`);
});

test("normalizarComboTecla e resolverAcaoExpressKey detectam atalhos e teclas físicas da mesa", () => {
  MesaDigitalizadoraPT.restaurarPadroes();
  assert.equal(
    MesaDigitalizadoraPT.normalizarComboTecla({ key: "z", ctrlKey: true, shiftKey: false, altKey: false }),
    "Ctrl+Z"
  );
  assert.equal(
    MesaDigitalizadoraPT.normalizarComboTecla({ key: " ", code: "Space", ctrlKey: false }),
    "Space"
  );
  assert.equal(
    MesaDigitalizadoraPT.normalizarComboTecla({ key: "Control", ctrlKey: true }),
    ""
  );

  const matchUndo = MesaDigitalizadoraPT.resolverAcaoExpressKey({ key: "z", ctrlKey: true });
  assert.equal(matchUndo?.acao, "undo");

  MesaDigitalizadoraPT.salvarConfig({
    expressKeys: [{ id: "ek_custom", combo: "F13", acao: "cycle_color" }]
  });
  const matchF13 = MesaDigitalizadoraPT.resolverAcaoExpressKey({ key: "F13" });
  assert.equal(matchF13?.acao, "cycle_color");
  MesaDigitalizadoraPT.restaurarPadroes();
});

test("salvarConfig valida limites e preserva mapeamento de botões da caneta", () => {
  const cfg = MesaDigitalizadoraPT.salvarConfig({
    estabilizador: 140,
    curvaPressao: "firme",
    estiloCursor: "mira",
    botoesCaneta: { barrel1: "eraser_hold", barrel2: "brush_inc", eraserTip: "eraser_hold" }
  });
  assert.equal(cfg.estabilizador, 100);
  assert.equal(cfg.curvaPressao, "firme");
  assert.equal(cfg.estiloCursor, "mira");
  assert.equal(MesaDigitalizadoraPT.resolverAcaoBotaoCaneta("barrel1"), "eraser_hold");
  assert.equal(MesaDigitalizadoraPT.resolverAcaoBotaoCaneta("barrel2"), "brush_inc");
  MesaDigitalizadoraPT.restaurarPadroes();
});
