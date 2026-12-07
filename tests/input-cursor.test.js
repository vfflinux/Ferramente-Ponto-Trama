const test = require("node:test");
const assert = require("node:assert/strict");
const InputCursorPT = require("../frontend/src/core/input-cursor.js");

test("normalizarEventoPonteiro trata pen com pressão, tilt e botões laterais", () => {
  const ev = {
    pointerType: "pen",
    clientX: 120,
    clientY: 240,
    pressure: 0.68,
    tiltX: 18,
    tiltY: -12,
    twist: 45,
    button: 0,
    buttons: 2
  };
  const norm = InputCursorPT.normalizarEventoPonteiro(ev);
  assert.equal(norm.pointerType, "pen");
  assert.equal(norm.isPen, true);
  assert.equal(norm.isBarrelPrimary, true);
  assert.equal(norm.isEraserTip, false);
  assert.equal(norm.tiltX, 18);
  assert.equal(norm.tiltY, -12);
  assert.ok(norm.pressure > 0.65 && norm.pressure < 0.71);
});

test("resolverTipoPonteiro detecta caneta via ponte nativa GDK mesmo quando DOM envia mouse", () => {
  InputCursorPT.notificarDispositivoNativo("pen", { inProximity: true });
  const tipo = InputCursorPT.resolverTipoPonteiro({ pointerType: "mouse", pressure: 0, tiltX: 0, tiltY: 0 });
  assert.equal(tipo, "pen");
  InputCursorPT.notificarDispositivoNativo("mouse");
});

test("obterEventosCoalescidos usa getCoalescedEvents quando disponível e faz fallback seguro", () => {
  const amostras = [{ clientX: 1, clientY: 2 }, { clientX: 3, clientY: 4 }];
  const comCoalesced = { getCoalescedEvents: () => amostras };
  assert.deepEqual(InputCursorPT.obterEventosCoalescidos(comCoalesced), amostras);

  const semCoalesced = { clientX: 10, clientY: 20 };
  assert.deepEqual(InputCursorPT.obterEventosCoalescidos(semCoalesced), [semCoalesced]);
});

test("_gerarMarkupCursor gera borda dupla de alto contraste para brush, eraser e crosshair", () => {
  const brush = InputCursorPT._gerarMarkupCursor({ mode: "brush", sizePx: 24, color: "#ff0000" });
  assert.ok(brush.html.includes("rgba(4,8,20,0.92)"));
  assert.ok(brush.html.includes("#ffffff"));
  assert.equal(brush.offsetX, brush.width / 2);

  const eraser = InputCursorPT._gerarMarkupCursor({ mode: "eraser", sizePx: 30, dashed: true, active: true });
  assert.ok(eraser.html.includes("stroke-dasharray"));
  assert.ok(eraser.html.includes("#ff6b6b"));

  const cross = InputCursorPT._gerarMarkupCursor({ mode: "crosshair" });
  assert.ok(cross.html.includes("rgba(4,8,20,0.92)"));
  assert.ok(cross.html.includes("#facc15"));
});
