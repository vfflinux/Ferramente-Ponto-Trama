import http.client
import json
import sqlite3
import sys
import tempfile
import threading
import unittest
from http.server import ThreadingHTTPServer
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import server  # noqa: E402


class PontoTramaServerTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.temp_path = Path(self._tmpdir.name)
        self._orig_db_dir = server.DATABASE_DIR
        self._orig_db_path = server.DB_PATH

        server.DATABASE_DIR = self.temp_path
        server.DB_PATH = self.temp_path / "teste_ponto_trama.db"
        if getattr(server._THREAD_LOCAL, "conn", None) is not None:
            try:
                server._THREAD_LOCAL.conn.close()
            except sqlite3.Error:
                pass
            server._THREAD_LOCAL.conn = None
            server._THREAD_LOCAL.db_path = None

        server.inicializar_banco()

        self.httpd = ThreadingHTTPServer(("127.0.0.1", 0), server.PontoTramaHandler)
        self.httpd.daemon_threads = True
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=self.httpd.serve_forever, daemon=True)
        self.thread.start()

    def tearDown(self) -> None:
        server.CANAL_SSE.encerrar_todos()
        self.httpd.shutdown()
        self.httpd.server_close()
        if getattr(server._THREAD_LOCAL, "conn", None) is not None:
            try:
                server._THREAD_LOCAL.conn.close()
            except sqlite3.Error:
                pass
            server._THREAD_LOCAL.conn = None
            server._THREAD_LOCAL.db_path = None
        server.DATABASE_DIR = self._orig_db_dir
        server.DB_PATH = self._orig_db_path
        self._tmpdir.cleanup()

    def _req(self, method: str, path: str, body: dict | list | None = None, headers: dict | None = None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        hdrs = dict(headers or {})
        raw = None
        if body is not None:
            raw = json.dumps(body).encode("utf-8")
            hdrs.setdefault("Content-Type", "application/json")
        conn.request(method, path, body=raw, headers=hdrs)
        resp = conn.getresponse()
        data = resp.read().decode("utf-8")
        conn.close()
        return resp.status, json.loads(data) if data else {}

    def test_inicializar_banco_e_migracao_schema_antigo(self) -> None:
        antigo_db = self.temp_path / "legado.db"
        conn = sqlite3.connect(str(antigo_db))
        conn.execute(
            "CREATE TABLE projetos (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'na_fila');"
        )
        conn.execute(
            "CREATE TABLE fios (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, marca TEXT NOT NULL DEFAULT '', cor_nome TEXT NOT NULL DEFAULT '');"
        )
        conn.commit()
        conn.close()

        server.DB_PATH = antigo_db
        server.inicializar_banco()

        with server.conectar_banco() as c:
            cols_proj = {r["name"] for r in c.execute("PRAGMA table_info(projetos)").fetchall()}
            cols_fios = {r["name"] for r in c.execute("PRAGMA table_info(fios)").fetchall()}
        self.assertIn("dados_json", cols_proj)
        self.assertIn("uuid", cols_fios)
        self.assertIn("lamport_ts", cols_fios)

    def test_upsert_estrito_fios_por_uuid_sem_clonagem(self) -> None:
        uuid_fixo = "11111111-2222-4333-8444-555555555555"
        st1, salvo1 = self._req(
            "POST",
            "/api/fios",
            {"uuid": uuid_fixo, "nome": "Amigurumi", "marca": "Circulo", "cor_nome": "Cru", "quantidade": 3},
        )
        self.assertEqual(st1, 201)

        st2, salvo2 = self._req(
            "POST",
            "/api/fios",
            {"uuid": uuid_fixo, "nome": "Amigurumi", "marca": "Circulo", "cor_nome": "Cru", "quantidade": 5},
        )
        self.assertEqual(st2, 201)
        self.assertEqual(salvo1["id"], salvo2["id"])

        st_list, lista = self._req("GET", "/api/fios")
        self.assertEqual(st_list, 200)
        self.assertEqual(len(lista), 1)
        self.assertEqual(lista[0]["quantidade"], 5.0)

    def test_substituir_todas_colecoes_remapeia_fks(self) -> None:
        pacote = {
            "fios": [{"id": 77, "nome": "Bella", "marca": "Pingouin", "cor_nome": "Rosa", "quantidade": 2}],
            "itens_biblioteca": [{"id": 88, "nome": "Agulha Clover 3.0mm", "categoria": "agulha"}],
            "banco_amostras": [{"id": 99, "nome": "Ponto Baixo", "tecnica": "croche", "pontos": 20, "carreiras": 22}],
            "projetos": [
                {
                    "nome": "Polvo Amigurumi",
                    "categoria": "amigurumi",
                    "agulha_id": 88,
                    "amostra_id": 99,
                    "materiais": {"agulha_id": 88, "fios": [{"fio_id": 77, "quantidade": 1}]},
                }
            ],
        }
        resumo = server.substituir_todas_colecoes(pacote)
        self.assertEqual(resumo, {"fios": 1, "itens_biblioteca": 1, "banco_amostras": 1, "projetos": 1})

        exportado = server.exportar_todas_colecoes()
        novo_fio_id = exportado["fios"][0]["id"]
        nova_agulha_id = exportado["itens_biblioteca"][0]["id"]
        nova_amostra_id = exportado["banco_amostras"][0]["id"]
        proj = exportado["projetos"][0]

        self.assertEqual(proj["agulha_id"], nova_agulha_id)
        self.assertEqual(proj["amostra_id"], nova_amostra_id)
        self.assertEqual(proj["materiais"]["agulha_id"], nova_agulha_id)
        self.assertEqual(proj["materiais"]["fios"][0]["fio_id"], novo_fio_id)

    def test_hardening_413_host_origin_e_delete_confirm_clear(self) -> None:
        # 1. DELETE de coleção sem X-Confirm-Clear -> 400; com cabeçalho -> 200
        st_sem, _ = self._req("DELETE", "/api/fios")
        self.assertEqual(st_sem, 400)
        st_com, res_com = self._req("DELETE", "/api/fios", headers={"X-Confirm-Clear": "true"})
        self.assertEqual(st_com, 200)
        self.assertEqual(res_com.get("limpo"), "fios")

        # 2. Host ou Origin externo -> 403 Forbidden
        st_host, _ = self._req("GET", "/api/fios", headers={"Host": "evil.example.com"})
        self.assertEqual(st_host, 403)
        st_orig, _ = self._req("POST", "/api/fios", body={"nome": "X"}, headers={"Origin": "https://evil.com"})
        self.assertEqual(st_orig, 403)

        # 3. Payload > MAX_JSON_PAYLOAD_BYTES -> 413 sem ler corpo gigante
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn.putrequest("POST", "/api/fios")
        conn.putheader("Content-Type", "application/json")
        conn.putheader("Content-Length", str(server.MAX_JSON_PAYLOAD_BYTES + 1024))
        conn.endheaders()
        resp = conn.getresponse()
        resp.read()
        conn.close()
        self.assertEqual(resp.status, 413)

    def test_sync_delta_nao_trava_e_notifica_stream_sse(self) -> None:
        conn_sse = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        conn_sse.request("GET", "/api/sync/stream")
        resp_sse = conn_sse.getresponse()
        self.assertEqual(resp_sse.status, 200)
        primeira_linha = resp_sse.fp.readline().decode("utf-8")
        self.assertEqual(primeira_linha.strip(), ": connected")
        resp_sse.fp.readline()

        st_delta, res_delta = self._req(
            "POST",
            "/api/sync/delta",
            {"store": "fios", "entity_id": "abc", "patch_set": {"quantidade": 4}},
        )
        self.assertEqual(st_delta, 200)
        self.assertTrue(res_delta.get("ok"))

        linha_evento = resp_sse.fp.readline().decode("utf-8").strip()
        linha_dados = resp_sse.fp.readline().decode("utf-8").strip()
        conn_sse.close()
        self.assertEqual(linha_evento, "event: delta")
        self.assertIn('"entity_id":"abc"', linha_dados)

    def test_substituir_preserva_ids_originais_e_deduplica_lww(self) -> None:
        pacote = {
            "fios": [
                {"id": 77, "uuid": "u-fio-77", "nome": "Bella", "marca": "Pingouin", "cor_nome": "Rosa", "quantidade": 2, "updatedAt": "2026-12-07T10:00:00Z"},
                {"id": 78, "uuid": "u-fio-78", "nome": "Bella", "marca": "Pingouin", "cor_nome": "Rosa", "quantidade": 6, "updatedAt": "2026-12-07T12:00:00Z"},
            ],
            "itens_biblioteca": [
                {"id": 88, "uuid": "u-ag-88", "nome": "Clover 3.0mm", "categoria": "agulha", "updatedAt": "2026-12-07T10:00:00Z"}
            ],
            "banco_amostras": [],
            "projetos": [
                {"id": 99, "uuid": "u-proj-99", "nome": "Cachecol", "categoria": "vestuario", "updatedAt": "2026-12-07T10:00:00Z"}
            ],
        }
        server.substituir_todas_colecoes(pacote)
        exportado = server.exportar_todas_colecoes()
        self.assertEqual(len(exportado["fios"]), 1)
        self.assertEqual(exportado["fios"][0]["id"], 78)
        self.assertEqual(exportado["fios"][0]["quantidade"], 6.0)
        self.assertEqual(exportado["itens_biblioteca"][0]["id"], 88)
        self.assertEqual(exportado["projetos"][0]["id"], 99)


if __name__ == "__main__":
    unittest.main()
