import gzip
import hashlib
import hmac
import http.client
import json
import os
import sys
import tempfile
import time
import unittest
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT_DIR / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import sync_wifi  # noqa: E402


class SyncWifiAvancadoTest(unittest.TestCase):
    def setUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.temp_dir = Path(self._tmpdir.name)
        self._orig_udp = os.environ.get("PONTO_TRAMA_UDP_PORT")
        self._orig_port = os.environ.get("PONTO_TRAMA_SYNC_PORT")
        os.environ["PONTO_TRAMA_UDP_PORT"] = "0"
        os.environ["PONTO_TRAMA_SYNC_PORT"] = "0"
        self.estado_db = {"fios": [], "itens_biblioteca": [], "banco_amostras": [], "projetos": []}
        self.tombstones_db = {"fios": [], "itens_biblioteca": [], "banco_amostras": [], "projetos": []}

    def tearDown(self) -> None:
        if self._orig_udp is None:
            os.environ.pop("PONTO_TRAMA_UDP_PORT", None)
        else:
            os.environ["PONTO_TRAMA_UDP_PORT"] = self._orig_udp
        if self._orig_port is None:
            os.environ.pop("PONTO_TRAMA_SYNC_PORT", None)
        else:
            os.environ["PONTO_TRAMA_SYNC_PORT"] = self._orig_port
        self._tmpdir.cleanup()

    def _criar_gerenciador(self) -> sync_wifi.GerenciadorSyncWifi:
        def exportar():
            return {k: [dict(i) for i in v] for k, v in self.estado_db.items()}

        def exportar_tomb():
            return {k: [dict(i) for i in v] for k, v in self.tombstones_db.items()}

        def aplicar(dados, tombstones=None):
            res = {}
            for col in sync_wifi.COLECOES_SYNC:
                self.estado_db[col] = [dict(i) for i in (dados.get(col) or [])]
                res[col] = len(self.estado_db[col])
            if isinstance(tombstones, dict):
                for col in sync_wifi.COLECOES_SYNC:
                    self.tombstones_db[col] = [dict(i) for i in (tombstones.get(col) or [])]
            return res

        return sync_wifi.GerenciadorSyncWifi(
            database_dir=self.temp_dir,
            exportar_fn=exportar,
            aplicar_fn=aplicar,
            exportar_tombstones_fn=exportar_tomb,
        )

    def test_merge_com_uuid_renomeacao_sem_duplicar_e_fk_integra(self) -> None:
        local_pkg = {
            "dados": {
                "fios": [
                    {"id": 10, "uuid": "fio-u1", "lamport_ts": 2, "nome": "Amigurumi", "marca": "Circulo", "cor_nome": "Cru", "quantidade": 3}
                ],
                "itens_biblioteca": [
                    {"id": 25, "uuid": "ag-u1", "lamport_ts": 2, "nome": "Clover 3.0mm", "categoria": "agulha"}
                ],
                "banco_amostras": [],
                "projetos": [
                    {
                        "id": 42,
                        "uuid": "proj-u1",
                        "lamport_ts": 2,
                        "nome": "Polvo",
                        "categoria": "amigurumi",
                        "agulha_id": 25,
                        "agulha_uuid": "ag-u1",
                        "materiais": {"agulha_id": 25, "agulha_uuid": "ag-u1", "fios": [{"fio_id": 10, "fio_uuid": "fio-u1"}]},
                    }
                ],
            }
        }
        remoto_pkg = {
            "dados": {
                "fios": [
                    {"id": 1, "uuid": "fio-u1", "lamport_ts": 5, "nome": "Amigurumi Soft", "marca": "Circulo", "cor_nome": "Branco", "quantidade": 2}
                ],
                "itens_biblioteca": [
                    {"id": 3, "uuid": "ag-u1", "lamport_ts": 2, "nome": "Clover 3.0mm", "categoria": "agulha"}
                ],
                "banco_amostras": [],
                "projetos": [
                    {
                        "id": 7,
                        "uuid": "proj-u1",
                        "lamport_ts": 6,
                        "nome": "Polvo Gigante",
                        "categoria": "amigurumi",
                        "agulha_id": 3,
                        "agulha_uuid": "ag-u1",
                        "materiais": {"agulha_id": 3, "agulha_uuid": "ag-u1", "fios": [{"fio_id": 1, "fio_uuid": "fio-u1"}]},
                    }
                ],
            }
        }
        mesclado, _ = sync_wifi.mesclar_pacotes(local_pkg, remoto_pkg)
        self.assertEqual(len(mesclado["dados"]["fios"]), 1)
        self.assertEqual(len(mesclado["dados"]["projetos"]), 1)
        self.assertEqual(mesclado["dados"]["fios"][0]["id"], 10)
        self.assertEqual(mesclado["dados"]["fios"][0]["nome"], "Amigurumi Soft")
        self.assertEqual(mesclado["dados"]["projetos"][0]["id"], 42)
        self.assertEqual(mesclado["dados"]["projetos"][0]["nome"], "Polvo Gigante")
        self.assertEqual(mesclado["dados"]["projetos"][0]["agulha_id"], 25)
        self.assertEqual(mesclado["dados"]["projetos"][0]["materiais"]["fios"][0]["fio_id"], 10)

    def test_tombstones_propagam_exclusao_sem_ressuscitar(self) -> None:
        local_pkg = {
            "dados": {
                "fios": [
                    {"id": 1, "uuid": "fio-del", "lamport_ts": 3, "nome": "Bella", "quantidade": 2},
                    {"id": 2, "uuid": "fio-vivo", "lamport_ts": 3, "nome": "Anne", "quantidade": 4},
                ],
                "itens_biblioteca": [],
                "banco_amostras": [],
                "projetos": [],
            }
        }
        remoto_pkg = {
            "dados": {
                "fios": [{"id": 2, "uuid": "fio-vivo", "lamport_ts": 3, "nome": "Anne", "quantidade": 4}],
                "itens_biblioteca": [],
                "banco_amostras": [],
                "projetos": [],
            },
            "tombstones": {
                "fios": [
                    {"uuid": "fio-del", "nome": "Bella", "lamport_ts": 7, "deleted_at": "2026-12-07T02:00:00+00:00"}
                ]
            },
        }
        mesclado, stats = sync_wifi.mesclar_pacotes(local_pkg, remoto_pkg)
        self.assertEqual([f["uuid"] for f in mesclado["dados"]["fios"]], ["fio-vivo"])
        self.assertEqual(len(mesclado["tombstones"]["fios"]), 1)
        self.assertEqual(mesclado["tombstones"]["fios"][0]["uuid"], "fio-del")
        self.assertEqual(stats["excluidos"], 1)

    def test_lamport_vence_relogio_atrasado_do_celular(self) -> None:
        local_pkg = {
            "dados": {
                "fios": [
                    {
                        "id": 1,
                        "uuid": "fio-clock",
                        "lamport_ts": 4,
                        "atualizado_em": "2026-12-07T23:59:59+00:00",
                        "nome": "Versao PC Antiga",
                        "quantidade": 1,
                    }
                ],
                "itens_biblioteca": [],
                "banco_amostras": [],
                "projetos": [],
            }
        }
        remoto_pkg = {
            "dados": {
                "fios": [
                    {
                        "id": 9,
                        "uuid": "fio-clock",
                        "lamport_ts": 9,
                        "atualizado_em": "2020-01-01T00:00:00+00:00",
                        "nome": "Versao Celular Nova",
                        "quantidade": 6,
                    }
                ],
                "itens_biblioteca": [],
                "banco_amostras": [],
                "projetos": [],
            }
        }
        mesclado, _ = sync_wifi.mesclar_pacotes(local_pkg, remoto_pkg)
        fio = mesclado["dados"]["fios"][0]
        self.assertEqual(fio["nome"], "Versao Celular Nova")
        self.assertEqual(fio["quantidade"], 6)
        self.assertEqual(fio["lamport_ts"], 9)

    def test_pncounter_lan_soma_carreiras_e_preserva_observacoes(self) -> None:
        local_pkg = {
            "dados": {
                "fios": [],
                "itens_biblioteca": [],
                "banco_amostras": [],
                "projetos": [
                    {
                        "id": 1,
                        "uuid": "proj-pn",
                        "lamport_ts": 12,
                        "nome": "Blusa Verão",
                        "observacoes": "Trocar para agulha 3.5mm no decote",
                        "contadores": [
                            {
                                "id": "1",
                                "nome": "Corpo",
                                "carreiras": 12,
                                "pn_counter": {"p": {"__base__": 10, "pc": 2}, "n": {}},
                            }
                        ],
                    }
                ],
            }
        }
        remoto_pkg = {
            "dados": {
                "fios": [],
                "itens_biblioteca": [],
                "banco_amostras": [],
                "projetos": [
                    {
                        "id": 1,
                        "uuid": "proj-pn",
                        "lamport_ts": 10,
                        "nome": "Blusa Verão",
                        "observacoes": "Observação antiga",
                        "contadores": [
                            {
                                "id": "1",
                                "nome": "Corpo",
                                "carreiras": 14,
                                "pn_counter": {"p": {"__base__": 10, "android": 5}, "n": {"android": 1}},
                            }
                        ],
                    }
                ],
            }
        }
        mesclado, _ = sync_wifi.mesclar_pacotes(local_pkg, remoto_pkg)
        proj = mesclado["dados"]["projetos"][0]
        self.assertEqual(proj["observacoes"], "Trocar para agulha 3.5mm no decote")
        self.assertEqual(proj["contadores"][0]["carreiras"], 16)
        self.assertEqual(proj["contadores"][0]["pn_counter"]["p"]["pc"], 2)
        self.assertEqual(proj["contadores"][0]["pn_counter"]["p"]["android"], 5)

    def test_filtro_ip_lan_ignora_docker_tun_e_prioriza_wifi(self) -> None:
        saida_simulada = "\n".join([
            "2: docker0    inet 172.17.0.1/16 brd 172.17.255.255 scope global docker0",
            "3: tun0    inet 10.8.0.2/24 scope global tun0",
            "4: veth9a1b2c    inet 172.18.0.2/16 scope global veth9a1b2c",
            "5: enp3s0    inet 192.168.10.20/24 brd 192.168.10.255 scope global enp3s0",
            "6: wlp2s0    inet 192.168.1.42/24 brd 192.168.1.255 scope global wlp2s0",
            "7: tailscale0    inet 100.64.0.9/32 scope global tailscale0",
        ])
        rotas_simuladas = "Iface\tDestination\tGateway\nwlp2s0\t00000000\t0101A8C0\n"
        candidatos = sync_wifi.listar_ips_lan_candidatos(
            saida_ip_addr=saida_simulada,
            conteudo_proc_route=rotas_simuladas,
        )
        ifaces = [c["interface"] for c in candidatos]
        self.assertEqual(ifaces, ["wlp2s0", "enp3s0"])
        ip, tem_lan = sync_wifi.detectar_ip_wifi_local(
            saida_ip_addr=saida_simulada,
            conteudo_proc_route=rotas_simuladas,
        )
        self.assertTrue(tem_lan)
        self.assertEqual(ip, "192.168.1.42")

    def test_gzip_bidirecional_limite_30mb_seguranca_ip_e_deltas_ao_vivo(self) -> None:
        mgr = self._criar_gerenciador()
        try:
            st = mgr.iniciar(direcao="mesclar")
            porta = st["porta"]
            token = mgr._token

            # 1. Upload comprimido com Gzip + cabeçalho X-Sync-Token + resposta comprimida Gzip (> 512 bytes)
            pacote_grande = {
                "dados": {
                    "fios": [
                        {"uuid": f"f-{i}", "lamport_ts": 1, "nome": f"Fio Teste {i} " + ("x" * 60), "quantidade": 2}
                        for i in range(15)
                    ],
                    "itens_biblioteca": [],
                    "banco_amostras": [],
                    "projetos": [],
                }
            }
            corpo_gz = gzip.compress(json.dumps(pacote_grande).encode("utf-8"))
            conn = http.client.HTTPConnection("127.0.0.1", porta, timeout=5)
            conn.request(
                "POST",
                "/sync/upload?direcao=mesclar&manter_ativo=1",
                body=corpo_gz,
                headers={
                    "Content-Type": "application/json",
                    "Content-Encoding": "gzip",
                    "Accept-Encoding": "gzip",
                    "X-Sync-Token": token,
                },
            )
            resp = conn.getresponse()
            raw_resp = resp.read()
            self.assertEqual(resp.status, 200)
            self.assertEqual(resp.getheader("Content-Encoding"), "gzip")
            dados_resp = json.loads(gzip.decompress(raw_resp).decode("utf-8"))
            self.assertTrue(dados_resp["ok"])
            self.assertTrue(dados_resp["ao_vivo"])
            rev_inicial = dados_resp["rev"]
            conn.close()

            # 2. Rejeição HTTP 413 acima de 30 MB
            conn413 = http.client.HTTPConnection("127.0.0.1", porta, timeout=5)
            conn413.putrequest("POST", "/sync/upload")
            conn413.putheader("Content-Type", "application/json")
            conn413.putheader("X-Sync-Token", token)
            conn413.putheader("Content-Length", str(sync_wifi.MAX_JSON_PAYLOAD_BYTES + 2048))
            conn413.endheaders()
            resp413 = conn413.getresponse()
            resp413.read()
            conn413.close()
            self.assertEqual(resp413.status, 413)

            # 3. Vinculação ao primeiro IP autenticado -> outro IP recebe HTTP 403
            ok_outro, st_outro, _ = mgr.validar_acesso_cliente(token, "192.168.0.99")
            self.assertFalse(ok_outro)
            self.assertEqual(st_outro, 403)

            # 4. Deltas incrementais ao vivo: /sync/live/estado?rev=N entrega somente deltas sem snapshot completo
            mgr.registrar_delta_local({
                "store": "fios",
                "entity_id": "f-0",
                "lamport_ts": 5,
                "patch_set": {"uuid": "f-0", "nome": "Fio Atualizado Delta", "quantidade": 9},
            })
            conn_d = http.client.HTTPConnection("127.0.0.1", porta, timeout=5)
            conn_d.request("GET", f"/sync/live/estado?rev={rev_inicial}", headers={"X-Sync-Token": token})
            resp_d = conn_d.getresponse()
            body_d = json.loads(resp_d.read().decode("utf-8"))
            conn_d.close()
            self.assertEqual(resp_d.status, 200)
            self.assertTrue(body_d["mudou"])
            self.assertEqual(body_d["modo"], "deltas")
            self.assertIsNone(body_d["pacote"])
            self.assertEqual(len(body_d["deltas"]), 1)
            self.assertEqual(body_d["deltas"][0]["entity_id"], "f-0")

            # 5. Rotação de 3 backups pré-sync
            mgr.salvar_backup_pre_sync("teste_1")
            mgr.salvar_backup_pre_sync("teste_2")
            mgr.salvar_backup_pre_sync("teste_3")
            mgr.salvar_backup_pre_sync("teste_4")
            info_rb = mgr.info_rollback()
            self.assertTrue(info_rb["disponivel"])
            self.assertEqual(info_rb["total_backups"], 3)
            self.assertEqual(info_rb["origem_acao"], "teste_4")

            # 6. Autenticação 1-toque HMAC-SHA256 para dispositivo pareado
            cfg = mgr._carregar_ou_criar_pair_config()
            ts_agora = int(time.time())
            sig = hmac.new(
                cfg["pair_secret"].encode("utf-8"),
                f"{cfg['instance_id']}:{ts_agora}".encode("utf-8"),
                hashlib.sha256,
            ).hexdigest()
            ok_pair, st_pair, _, extra_pair = mgr.autenticar_dispositivo_pareado(
                cfg["instance_id"], ts_agora, sig, client_ip="127.0.0.1"
            )
            self.assertTrue(ok_pair)
            self.assertEqual(st_pair, 200)
            self.assertEqual(extra_pair["token"], token)
        finally:
            mgr.encerrar()

    def test_recuperacao_com_uuids_diferentes_e_duplicatas_existentes_nao_duplica(self) -> None:
        local_pkg = {
            "dados": {
                "fios": [
                    {"id": 10, "uuid": "pc-u1", "nome": "Amigurumi", "marca": "Circulo", "cor_nome": "Cru", "quantidade": 2, "updatedAt": "2026-12-07T10:00:00Z"},
                    {"id": 11, "uuid": "pc-u1-dup", "nome": "Amigurumi", "marca": "Circulo", "cor_nome": "Cru", "quantidade": 1, "updatedAt": "2026-12-07T08:00:00Z"},
                ],
                "itens_biblioteca": [],
                "banco_amostras": [],
                "projetos": [
                    {"id": 4, "uuid": "pc-p1", "nome": "Manta", "categoria": "casa", "criado_em": "2026-12-01T10:00:00Z", "updatedAt": "2026-12-07T09:00:00Z"},
                ],
            }
        }
        remoto_pkg = {
            "dados": {
                "fios": [
                    {"id": 50, "uuid": "mob-u1", "nome": "Amigurumi", "marca": "Circulo", "cor_nome": "Cru", "quantidade": 5, "updatedAt": "2026-12-07T12:00:00Z"},
                ],
                "itens_biblioteca": [],
                "banco_amostras": [],
                "projetos": [
                    {"id": 99, "uuid": "mob-p1", "nome": "Manta", "categoria": "casa", "criado_em": "2026-12-07T11:00:00Z", "updatedAt": "2026-12-07T11:30:00Z", "observacoes": "Atualizado no celular"},
                ],
            }
        }
        mesclado, _ = sync_wifi.mesclar_pacotes(local_pkg, remoto_pkg)
        self.assertEqual(len(mesclado["dados"]["fios"]), 1)
        self.assertEqual(mesclado["dados"]["fios"][0]["id"], 10)
        self.assertEqual(mesclado["dados"]["fios"][0]["quantidade"], 5)
        self.assertEqual(len(mesclado["dados"]["projetos"]), 1)
        self.assertEqual(mesclado["dados"]["projetos"][0]["id"], 4)
        self.assertEqual(mesclado["dados"]["projetos"][0]["observacoes"], "Atualizado no celular")


if __name__ == "__main__":
    unittest.main()
