const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

const { SyncReativo } = require(path.resolve(__dirname, "../frontend/src/core/sync-reativo.js"));

test("PNCounter soma incrementos e decrementos concorrentes por node_id de forma comutativa", () => {
  const base = SyncReativo.PNCounter.criar(10);
  const pc = SyncReativo.PNCounter.garantir(base, 10);
  pc.p.node_pc = 3;

  const mobile = SyncReativo.PNCounter.garantir(base, 10);
  mobile.p.node_android = 5;
  mobile.n.node_android = 1;

  const mergeAB = SyncReativo.PNCounter.mesclar(pc, mobile, 13, 14, true);
  const mergeBA = SyncReativo.PNCounter.mesclar(mobile, pc, 14, 13, false);

  assert.equal(SyncReativo.PNCounter.valor(mergeAB), 17);
  assert.equal(SyncReativo.PNCounter.valor(mergeBA), 17);
  assert.deepEqual(mergeAB, mergeBA);
});

test("PNCounter definirValor aplica zerar sem ressuscitar valor antigo no merge", () => {
  const estadoInicial = { p: { __base__: 10, node_pc: 4 }, n: {} };
  const zeradoNoCelular = SyncReativo.PNCounter.definirValor(estadoInicial, 0, 14);
  assert.equal(SyncReativo.PNCounter.valor(zeradoNoCelular), 0);

  const pcSomouMaisUm = { p: { __base__: 10, node_pc: 5 }, n: {} };
  const mesclado = SyncReativo.PNCounter.mesclar(pcSomouMaisUm, zeradoNoCelular);
  assert.equal(SyncReativo.PNCounter.valor(mesclado), 1);
});

test("resolverLWW prioriza lamport_ts maior mesmo contra registro local existente", () => {
  const localReg = { uuid: "fio-1", nome: "Antigo", quantidade: 2, lamport_ts: 4 };
  const vencedor = SyncReativo.resolverLWW(localReg, { nome: "Atualizado", quantidade: 7 }, 9, "node_b");
  assert.equal(vencedor.nome, "Atualizado");
  assert.equal(vencedor.quantidade, 7);
  assert.equal(vencedor.lamport_ts, 9);

  const mantido = SyncReativo.resolverLWW(vencedor, { nome: "Velho", quantidade: 1 }, 5, "node_c");
  assert.equal(mantido.nome, "Atualizado");
  assert.equal(mantido.lamport_ts, 9);
});

test("despacharDelta e aplicarDeltaRecebido avancam relogio de Lamport e version vector", () => {
  const d1 = SyncReativo.despacharDelta("projetos", "proj-u1", { uuid: "proj-u1", nome: "Manta" });
  assert.equal(d1.store, "projetos");
  assert.equal(d1.entity_id, "proj-u1");
  assert.ok(d1.lamport_ts >= 1);

  SyncReativo.aplicarDeltaRecebido({
    store: "projetos",
    entity_id: "proj-u1",
    node_id: "peer-remoto-xyz",
    lamport_ts: d1.lamport_ts + 25,
    version_vector: { "peer-remoto-xyz": 8 },
    patch_set: { uuid: "proj-u1", nome: "Manta Atualizada" }
  });

  const vv = SyncReativo.obterVersionVector();
  assert.equal(vv["peer-remoto-xyz"], 8);
  assert.ok(SyncReativo.obterLamportAtual() > d1.lamport_ts + 25);
});
