const test = require("node:test");
const assert = require("node:assert/strict");
const LousaPinceis = require("../frontend/src/modules/lousa-pinceis.js");

test("catálogo de canetas e texturas contém todos os 6 perfis e 4 texturas", () => {
  const idsCanetas = LousaPinceis.PEN_PRESETS.map((p) => p.id);
  assert.deepEqual(idsCanetas, [
    "fineliner",
    "pencil",
    "highlighter",
    "calligraphy",
    "watercolor",
    "chalk"
  ]);
  assert.deepEqual(
    LousaPinceis.STROKE_TEXTURES.map((t) => t.id),
    ["smooth", "graphite", "rough_paper", "charcoal"]
  );
  assert.deepEqual(
    LousaPinceis.BG_TEXTURES.map((b) => b.id),
    ["liso", "algodao", "kraft", "linho"]
  );
});

test("lápis grafite varia largura e opacidade pela pressão, enquanto fineliner mantém opacidade constante", () => {
  const pencil = LousaPinceis.obterPreset("pencil");
  const fineliner = LousaPinceis.obterPreset("fineliner");

  const wLeve = LousaPinceis.calcularLarguraComPreset(6, 0.15, pencil, true);
  const wForte = LousaPinceis.calcularLarguraComPreset(6, 0.95, pencil, true);
  assert.ok(wForte > wLeve * 1.8, `Esperado lápis forte (${wForte}) bem maior que leve (${wLeve})`);

  const aLeve = LousaPinceis.calcularOpacidadeComPreset(0.9, 0.15, pencil, false);
  const aForte = LousaPinceis.calcularOpacidadeComPreset(0.9, 0.95, pencil, false);
  assert.ok(aForte > aLeve * 1.8, `Esperado opacidade lápis forte (${aForte}) > leve (${aLeve})`);

  const aFineLeve = LousaPinceis.calcularOpacidadeComPreset(1, 0.15, fineliner, false);
  const aFineForte = LousaPinceis.calcularOpacidadeComPreset(1, 0.95, fineliner, false);
  assert.equal(aFineLeve, 1);
  assert.equal(aFineForte, 1);
});

test("caneta caligráfica varia largura conforme o ângulo do traço em relação à pena", () => {
  const cal = LousaPinceis.obterPreset("calligraphy");
  const nibRad = (cal.nibAngleDeg * Math.PI) / 180;
  // Movimento paralelo à pena -> traço fino
  const fino = LousaPinceis.calcularLarguraCaligrafica(12, Math.cos(nibRad), Math.sin(nibRad), 0.7, cal, true);
  // Movimento perpendicular à pena -> traço largo
  const largo = LousaPinceis.calcularLarguraCaligrafica(12, -Math.sin(nibRad), Math.cos(nibRad), 0.7, cal, true);
  assert.ok(largo > fino * 3, `Esperado caligráfica perpendicular (${largo}) >> paralela (${fino})`);
});

test("resolverPenTypeDeNode mantém retrocompatibilidade com traços salvos anteriormente", () => {
  assert.equal(LousaPinceis.resolverPenTypeDeNode({ opacity: 0.38, pressureSensitive: false }), "highlighter");
  assert.equal(LousaPinceis.resolverPenTypeDeNode({ opacity: 1, pressureSensitive: true }), "fineliner");
  assert.equal(LousaPinceis.resolverPenTypeDeNode({ penType: "watercolor", opacity: 0.5 }), "watercolor");
});
