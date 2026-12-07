#!/usr/bin/env python3
"""
Ponto & Trama — Sincronização Local via Wi-Fi (PC Ubuntu <-> Celular)
100% offline, biblioteca padrão Python (zero dependências externas / zero CDNs).

Cobre:
  - RF01: Servidor HTTP temporário escutando no IP LAN Wi-Fi atual em porta livre
  - RF02: Geração de QR Code SVG 100% offline (ISO/IEC 18004) + URL manual
  - RF03: Direções PC -> Celular, Celular -> PC e Mesclar (Merge por updatedAt/atualizado_em)
  - RF04: Página mobile responsiva embutida direto no navegador do celular
  - RF05: Status em tempo real (aguardando, conectado, transferindo, concluido)
  - RF06: Backup automático pré-sincronização (backup_pre_sync.json) + Rollback
  - RNF01: Token aleatório de sessão com expiração de 5 min e uso único
  - RNF02: 100% offline (QR Code + HTML/CSS/JS mobile embutidos)
  - RNF03: Validação estrita de integridade/schema do JSON antes de gravar
  - RNF04: Encerramento limpo automático ao concluir, expirar ou fechar
  - RNF05: Diagnóstico de rede/firewall (UFW) em caso de demora na conexão
"""

from __future__ import annotations

import gzip
import hashlib
import hmac
import html
import io
import json
import os
import secrets
import socket
import subprocess
import threading
import time
import uuid
from collections import deque
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, urlparse

MAX_JSON_PAYLOAD_BYTES = 30 * 1024 * 1024  # Limite unificado de 30 MB (server.py + sync_wifi.py)
MAX_BACKUPS_PRE_SYNC = 3
PORTA_SYNC_PADRAO = 18421
PORTA_UDP_DISCOVERY = 18422
MAX_BUFFER_DELTAS = 256

# Descoberta / pareamento 1-toque automático via UDP (Fase 3)
PORTA_DESCOBERTA_UDP = int(os.environ.get("PONTO_TRAMA_UDP_PORT", "18422") or 18422)
PROTO_DESCOBERTA = 1
INTERVALO_ANUNCIO_UDP = 1.2  # segundos entre anúncios broadcast
NOME_ARQUIVO_PAREAMENTO = "pareamento_sync.json"


def obter_versao_projeto() -> str:
    """Lê dinamicamente a versão única na raiz do projeto (VERSION)."""
    try:
        v_path = Path(__file__).resolve().parent.parent / "VERSION"
        if v_path.exists():
            v = v_path.read_text(encoding="utf-8").strip()
            if v:
                return v
    except OSError:
        pass
    return "1.1.0"

# ============================================================================
from qr_offline import gerar_qr_svg  # noqa: E402
from sync_mobile_ui import renderizar_pagina_mobile as _renderizar_pagina_mobile  # noqa: E402

# ============================================================================
# 2. DETECÇÃO DO IP DA REDE WI-FI / LAN ATUAL (RF01)
# ============================================================================

_PREFIXOS_IFACE_VIRTUAL = (
    "lo",
    "docker",
    "br-",
    "veth",
    "virbr",
    "tun",
    "tap",
    "wg",
    "tailscale",
    "zt",
    "vboxnet",
    "vmnet",
    "lxc",
    "cni",
    "flannel",
    "calico",
    "podman",
)


def eh_interface_virtual(nome_iface: str) -> bool:
    """Retorna True se a interface de rede for virtual, container, ponte ou túnel VPN."""
    limpo = str(nome_iface or "").strip().lower().split("@")[0]
    if not limpo:
        return True
    return limpo.startswith(_PREFIXOS_IFACE_VIRTUAL)


def _eh_ipv4_lan_valido(ip: str) -> bool:
    s = str(ip or "").strip()
    partes = s.split(".")
    if len(partes) != 4:
        return False
    try:
        o = [int(p) for p in partes]
    except ValueError:
        return False
    if any(x < 0 or x > 255 for x in o):
        return False
    if o[0] in (0, 127, 255):
        return False
    if o[0] == 169 and o[1] == 254:
        return False
    return True


def _extrair_ifaces_rota_padrao(conteudo_proc_route: str | None = None) -> set[str]:
    ifaces: set[str] = set()
    texto = conteudo_proc_route
    if texto is None:
        try:
            p_route = Path("/proc/net/route")
            if p_route.exists():
                texto = p_route.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            texto = ""
    for linha in (texto or "").splitlines()[1:]:
        cols = linha.split()
        if len(cols) >= 2 and cols[1] == "00000000":
            iface = cols[0].strip().split("@")[0]
            if not eh_interface_virtual(iface):
                ifaces.add(iface)
    return ifaces


def _classificar_interface_rede(iface: str, ifaces_padrao: set[str]) -> tuple[int, str]:
    base = iface.lower().split("@")[0]
    tem_wireless_sys = False
    try:
        tem_wireless_sys = Path(f"/sys/class/net/{base}/wireless").exists()
    except OSError:
        tem_wireless_sys = False

    if base.startswith(("wl", "wlan", "wlp", "wlo", "wifi")) or tem_wireless_sys:
        score, tipo = 10, "wifi"
    elif base.startswith(("en", "eth", "eno", "enp", "ens")):
        score, tipo = 20, "ethernet"
    else:
        score, tipo = 30, "lan"

    if base in ifaces_padrao or iface in ifaces_padrao:
        score -= 5
    return score, tipo


def listar_ips_lan_candidatos(
    saida_ip_addr: str | None = None,
    conteudo_proc_route: str | None = None,
) -> list[dict[str, Any]]:
    """
    Lista IPs IPv4 de interfaces físicas do Linux ignorando interfaces virtuais (docker*, tun*, etc.)
    e priorizando Wi-Fi (wl*) seguido de Ethernet (en*, eth*).
    """
    ifaces_padrao = _extrair_ifaces_rota_padrao(conteudo_proc_route)
    saida = saida_ip_addr
    if saida is None:
        try:
            saida = subprocess.check_output(
                ["ip", "-o", "-4", "addr", "show", "up", "scope", "global"],
                timeout=1.2,
                text=True,
                stderr=subprocess.DEVNULL,
            )
        except Exception:
            saida = ""

    brutos: list[tuple[int, str, str, str]] = []
    for linha in (saida or "").splitlines():
        partes = linha.split()
        if len(partes) < 4 or "inet" not in partes:
            continue
        iface_raw = partes[1].rstrip(":").split("@")[0]
        if eh_interface_virtual(iface_raw):
            continue
        try:
            idx_inet = partes.index("inet")
            cidr = partes[idx_inet + 1]
        except (ValueError, IndexError):
            continue
        ip_str = cidr.split("/")[0].strip()
        if not _eh_ipv4_lan_valido(ip_str):
            continue
        prio, tipo = _classificar_interface_rede(iface_raw, ifaces_padrao)
        brutos.append((prio, iface_raw, ip_str, tipo))

    brutos.sort(key=lambda t: (t[0], t[1], t[2]))
    vistos: set[str] = set()
    candidatos: list[dict[str, Any]] = []
    for _, iface, ip_str, tipo in brutos:
        if ip_str in vistos:
            continue
        vistos.add(ip_str)
        candidatos.append({
            "ip": ip_str,
            "interface": iface,
            "tipo": tipo,
            "rota_padrao": iface in ifaces_padrao,
        })

    if candidatos or saida_ip_addr is not None:
        return candidatos

    # Fallback quando utilitário `ip` não está instalado no ambiente
    for alvo in (("192.168.255.255", 1), ("10.255.255.255", 1), ("172.16.0.1", 1)):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.settimeout(0.2)
            sock.connect(alvo)
            ip_udp = sock.getsockname()[0]
            if _eh_ipv4_lan_valido(ip_udp) and ip_udp not in vistos:
                vistos.add(ip_udp)
                candidatos.append({"ip": ip_udp, "interface": "lan", "tipo": "lan", "rota_padrao": True})
        except OSError:
            continue
        finally:
            sock.close()

    if not candidatos:
        try:
            out = subprocess.check_output(["hostname", "-I"], timeout=1.0, text=True).strip()
            for tok in out.split():
                if _eh_ipv4_lan_valido(tok) and tok not in vistos:
                    vistos.add(tok)
                    candidatos.append({"ip": tok, "interface": "host", "tipo": "lan", "rota_padrao": False})
        except Exception:
            pass

    return candidatos


def detectar_ip_wifi_local(
    saida_ip_addr: str | None = None,
    conteudo_proc_route: str | None = None,
) -> tuple[str, bool]:
    """
    Descobre o melhor IP LAN físico atual (priorizando Wi-Fi `wl*` e ignorando `docker*`/`tun*`).
    Retorna (ip, tem_rede_lan).
    """
    candidatos = listar_ips_lan_candidatos(saida_ip_addr=saida_ip_addr, conteudo_proc_route=conteudo_proc_route)
    if candidatos:
        return str(candidatos[0]["ip"]), True
    return "127.0.0.1", False


class _SyncThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


# ============================================================================
# 2b. DESCOBERTA / PAREAMENTO 1-TOQUE VIA UDP (Fase 3)
# ============================================================================
def _enderecos_broadcast(ip_local: str) -> list[str]:
    """Monta lista de endereços de broadcast globais e de sub-rede a partir do IP local."""
    alvos = {"255.255.255.255"}
    partes = str(ip_local or "").strip().split(".")
    if len(partes) == 4:
        try:
            [int(p) for p in partes]
            alvos.add(f"{partes[0]}.{partes[1]}.{partes[2]}.255")
        except ValueError:
            pass
    return sorted(alvos)


class _AnunciadorUdp:
    """Anuncia a instância de sincronização aberta na LAN via UDP broadcast (100% offline)."""

    def __init__(self) -> None:
        self._thread: threading.Thread | None = None
        self._parar = threading.Event()
        self.ativo = False
        self._payload: bytes = b""

    def iniciar(self, ip: str, porta_http: int, instancia: str, versao: str) -> None:
        self.parar()
        payload = {
            "app": "Ponto & Trama",
            "mv": "anuncio",
            "proto": PROTO_DESCOBERTA,
            "instancia": instancia,
            "porta": int(porta_http),
            "ip": str(ip or ""),
            "versao": str(versao or ""),
        }
        self._payload = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        alvos = _enderecos_broadcast(ip)
        self._parar.clear()
        self.ativo = True
        self._thread = threading.Thread(
            target=self._laco, args=(alvos,), daemon=True, name="PontoTramaUdpAnuncio"
        )
        self._thread.start()

    def _laco(self, alvos: list[str]) -> None:
        sock = None
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.settimeout(0.5)
        except OSError:
            self.ativo = False
            return
        try:
            while not self._parar.is_set():
                for alvo in alvos:
                    try:
                        sock.sendto(self._payload, (alvo, PORTA_DESCOBERTA_UDP))
                    except OSError:
                        continue
                self._parar.wait(INTERVALO_ANUNCIO_UDP)
        finally:
            try:
                sock.close()
            except OSError:
                pass

    def parar(self) -> None:
        self._parar.set()
        self.ativo = False
        th = self._thread
        if th is not None and th.is_alive():
            th.join(timeout=1.0)
        self._thread = None


def descobrir_instancias_udp(timeout: float = 2.0) -> list[dict[str, Any]]:
    """
    Escuta anúncios broadcast de instâncias Ponto & Trama abertas na mesma LAN.
    Retorna lista de dicts únicos por instância: {instancia, ip, porta, versao}.
    """
    achados: dict[str, dict[str, Any]] = {}
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        if hasattr(socket, "SO_REUSEPORT"):
            try:
                sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEPORT, 1)
            except OSError:
                pass
        sock.bind(("", PORTA_DESCOBERTA_UDP))
        sock.settimeout(0.4)
        limite = time.time() + max(0.2, float(timeout))
        while time.time() < limite:
            try:
                dados, addr = sock.recvfrom(2048)
            except socket.timeout:
                continue
            except OSError:
                break
            try:
                msg = json.loads(dados.decode("utf-8"))
            except (ValueError, UnicodeDecodeError):
                continue
            if not isinstance(msg, dict) or msg.get("app") != "Ponto & Trama" or msg.get("mv") != "anuncio":
                continue
            inst = str(msg.get("instancia") or "").strip()
            if not inst or inst in achados:
                continue
            achados[inst] = {
                "instancia": inst,
                "ip": str(msg.get("ip") or addr[0] or ""),
                "porta": int(msg.get("porta") or 0),
                "versao": str(msg.get("versao") or ""),
                "origem": addr[0],
            }
    except OSError:
        return []
    finally:
        try:
            sock.close()
        except OSError:
            pass
    return list(achados.values())


# ============================================================================
# 3. VALIDAÇÃO DE INTEGRIDADE / SCHEMA (RNF03) & MERGE POR updatedAt (RF03)
# ============================================================================

COLECOES_SYNC = ("fios", "itens_biblioteca", "banco_amostras", "projetos")


def extrair_lamport_ts(item: dict) -> int:
    """Extrai o relógio lógico de Lamport inteiro não-negativo de um registro."""
    if not isinstance(item, dict):
        return 0
    try:
        return max(0, int(item.get("lamport_ts") or 0))
    except (TypeError, ValueError):
        return 0


def eh_tombstone_item(item: dict) -> bool:
    """Indica se um registro representa uma exclusão lógica (tombstone)."""
    if not isinstance(item, dict):
        return False
    deleted_at = str(item.get("deleted_at") or "").strip()
    if deleted_at:
        return True
    return bool(item.get("excluido"))


def comparar_versao_item(item_rem: dict, item_loc: dict) -> int:
    """
    Compara dois registros priorizando `lamport_ts` sobre o relógio físico do sistema.
    Retorna >0 se `item_rem` vence, <0 se `item_loc` vence, 0 em empate absoluto.
    """
    l_rem = extrair_lamport_ts(item_rem)
    l_loc = extrair_lamport_ts(item_loc)
    if l_rem > 0 or l_loc > 0:
        if l_rem != l_loc:
            return 1 if l_rem > l_loc else -1

    ts_rem = extrair_timestamp_ms(item_rem)
    ts_loc = extrair_timestamp_ms(item_loc)
    if ts_rem != ts_loc:
        return 1 if ts_rem > ts_loc else -1

    tomb_rem = eh_tombstone_item(item_rem)
    tomb_loc = eh_tombstone_item(item_loc)
    if tomb_rem != tomb_loc:
        return 1 if tomb_rem else -1

    node_rem = str(item_rem.get("node_id") or "")
    node_loc = str(item_loc.get("node_id") or "")
    if node_rem != node_loc:
        return 1 if node_rem > node_loc else -1
    return 0


def garantir_pn_counter(pn_raw: Any, valor_fallback: int = 0) -> dict[str, dict[str, int]]:
    """Normaliza estrutura CRDT PNCounter `{ 'p': {node: int}, 'n': {node: int} }`."""
    if isinstance(pn_raw, dict) and (isinstance(pn_raw.get("p"), dict) or isinstance(pn_raw.get("n"), dict)):
        p_map: dict[str, int] = {}
        n_map: dict[str, int] = {}
        for k, v in (pn_raw.get("p") or {}).items():
            try:
                iv = max(0, int(v or 0))
                if iv > 0:
                    p_map[str(k)] = iv
            except (TypeError, ValueError):
                pass
        for k, v in (pn_raw.get("n") or {}).items():
            try:
                iv = max(0, int(v or 0))
                if iv > 0:
                    n_map[str(k)] = iv
            except (TypeError, ValueError):
                pass
        return {"p": p_map, "n": n_map}
    v_init = max(0, int(valor_fallback or 0))
    return {"p": {"__base__": v_init} if v_init > 0 else {}, "n": {}}


def valor_pn_counter(pn: Any) -> int:
    if not isinstance(pn, dict):
        return 0
    soma_p = sum(max(0, int(v or 0)) for v in (pn.get("p") or {}).values() if isinstance(v, (int, float, str)))
    soma_n = sum(max(0, int(v or 0)) for v in (pn.get("n") or {}).values() if isinstance(v, (int, float, str)))
    return max(0, soma_p - soma_n)


def mesclar_pn_counter(
    pn_a: Any,
    pn_b: Any,
    fallback_a: int = 0,
    fallback_b: int = 0,
    b_mais_recente: bool = True,
) -> dict[str, dict[str, int]]:
    """Soma comutativamente incrementos e decrementos por node_id (CRDT PN-Counter)."""
    tem_a = isinstance(pn_a, dict) and ("p" in pn_a or "n" in pn_a)
    tem_b = isinstance(pn_b, dict) and ("p" in pn_b or "n" in pn_b)
    if not tem_a and not tem_b:
        v_venc = max(0, int(fallback_b if b_mais_recente else fallback_a))
        return garantir_pn_counter(None, v_venc)

    est_a = garantir_pn_counter(pn_a, fallback_a)
    est_b = garantir_pn_counter(pn_b, fallback_b)
    p_out: dict[str, int] = dict(est_a["p"])
    n_out: dict[str, int] = dict(est_a["n"])
    for k, v in est_b["p"].items():
        p_out[k] = max(p_out.get(k, 0), v)
    for k, v in est_b["n"].items():
        n_out[k] = max(n_out.get(k, 0), v)
    return {"p": p_out, "n": n_out}


def extrair_timestamp_ms(item: dict) -> float:
    """Extrai timestamp em milissegundos aceitando updatedAt, atualizado_em ou criado_em."""
    if not isinstance(item, dict):
        return 0.0
    for chave in ("updatedAt", "atualizado_em", "updated_at", "criado_em", "createdAt"):
        val = item.get(chave)
        if not val:
            continue
        if isinstance(val, (int, float)):
            return float(val)
        if isinstance(val, str):
            s = val.strip()
            if not s:
                continue
            try:
                if s.endswith("Z"):
                    s = s[:-1] + "+00:00"
                dt = datetime.fromisoformat(s)
                if dt.tzinfo is None:
                    dt = dt.replace(tzinfo=timezone.utc)
                return dt.timestamp() * 1000.0
            except ValueError:
                continue
    return 0.0


def validar_pacote_json(pacote: Any) -> tuple[bool, str, dict | None]:
    """
    RNF03 — Valida integridade e schema do JSON antes de qualquer gravação.
    Retorna (ok, mensagem_erro, pacote_normalizado).
    """
    if not isinstance(pacote, dict):
        return False, "O arquivo não contém um objeto JSON válido.", None

    # Aceita pacote completo ({ app, versao, preferencias, extras, dados }) ou objeto direto de coleções
    eh_envelope = "dados" in pacote
    tombstones_raw = pacote.get("tombstones") if isinstance(pacote.get("tombstones"), dict) else None
    if eh_envelope:
        if not isinstance(pacote.get("dados"), dict):
            return False, "Campo obrigatório 'dados' ausente ou inválido no backup.", None
        versao = pacote.get("versao")
        if versao is not None and not isinstance(versao, (str, int, float)):
            return False, "Campo 'versao' inválido no arquivo de backup.", None
        dados = pacote["dados"]
        prefs = pacote.get("preferencias")
        if prefs is not None and not isinstance(prefs, dict):
            return False, "Campo 'preferencias' está corrompido.", None
        extras = pacote.get("extras")
        if extras is not None and not isinstance(extras, dict):
            extras = None
    else:
        dados = pacote
        prefs = pacote.get("preferencias") if isinstance(pacote.get("preferencias"), dict) else None
        extras = pacote.get("extras") if isinstance(pacote.get("extras"), dict) else None

    tem_alguma_colecao = any(col in dados for col in COLECOES_SYNC)
    if not tem_alguma_colecao and prefs is None and extras is None and tombstones_raw is None:
        return False, "Arquivo JSON não pertence ao formato do Ponto & Trama (nenhuma coleção reconhecida).", None

    dados_norm: dict[str, list[dict]] = {}
    for col in COLECOES_SYNC:
        bruto = dados.get(col, [])
        if bruto is None:
            bruto = []
        if not isinstance(bruto, list):
            return False, f"A coleção '{col}' deve ser uma lista.", None

        lista_limpa: list[dict] = []
        for idx, item in enumerate(bruto):
            if not isinstance(item, dict):
                return False, f"Registro #{idx + 1} em '{col}' não é um objeto válido.", None

            # Registros tombstone exigem apenas identificação mínima (uuid ou nome)
            if eh_tombstone_item(item):
                if not str(item.get("uuid") or item.get("nome") or "").strip():
                    return False, f"Tombstone #{idx + 1} em '{col}' sem identificador válido.", None
                lista_limpa.append(item)
                continue

            if col == "projetos":
                nome = item.get("nome")
                if not isinstance(nome, str) or not nome.strip():
                    return False, f"Projeto #{idx + 1} está sem nome obrigatório.", None
                for campo_lista in ("contadores", "etapas", "galeria"):
                    if campo_lista in item and item[campo_lista] is not None and not isinstance(item[campo_lista], list):
                        return False, f"Projeto '{nome}' possui '{campo_lista}' em formato inválido.", None
                for campo_dict in ("receita", "materiais", "amostra", "precificacao", "grafico", "lousa"):
                    if campo_dict in item and item[campo_dict] is not None and not isinstance(item[campo_dict], dict):
                        return False, f"Projeto '{nome}' possui '{campo_dict}' em formato inválido.", None
                if isinstance(item.get("contadores"), list):
                    for c_idx, c in enumerate(item["contadores"]):
                        if not isinstance(c, dict):
                            return False, f"Contador #{c_idx + 1} do projeto '{nome}' é inválido.", None

            elif col == "fios":
                nome = item.get("nome")
                if not isinstance(nome, str) or not nome.strip():
                    return False, f"Fio #{idx + 1} no estoque está sem nome obrigatório.", None
                qtd = item.get("quantidade", 0)
                if qtd is not None:
                    try:
                        if float(qtd) < 0:
                            return False, f"Fio '{nome}' possui quantidade negativa.", None
                    except (TypeError, ValueError):
                        return False, f"Fio '{nome}' possui quantidade inválida.", None

            elif col == "itens_biblioteca":
                nome = item.get("nome")
                if not isinstance(nome, str) or not nome.strip():
                    return False, f"Item #{idx + 1} em Agulhas/Acessórios está sem nome obrigatório.", None
                cat = item.get("categoria", "agulha")
                if cat not in ("agulha", "ferramenta", "aviamento"):
                    return False, f"Item '{nome}' possui categoria inválida ('{cat}').", None
                if "atributos" in item and item["atributos"] is not None and not isinstance(item["atributos"], dict):
                    return False, f"Item '{nome}' possui atributos corrompidos.", None

            elif col == "banco_amostras":
                nome = item.get("nome")
                if not isinstance(nome, str) or not nome.strip():
                    return False, f"Amostra #{idx + 1} está sem nome obrigatório.", None
                for campo_num in ("pontos", "carreiras"):
                    val = item.get(campo_num)
                    if val is not None:
                        try:
                            if float(val) <= 0:
                                return False, f"Amostra '{nome}' possui '{campo_num}' inválido.", None
                        except (TypeError, ValueError):
                            return False, f"Amostra '{nome}' possui '{campo_num}' não numérico.", None

            lista_limpa.append(item)
        dados_norm[col] = lista_limpa

    tombstones_norm: dict[str, list[dict]] = {}
    if isinstance(tombstones_raw, dict):
        for col in COLECOES_SYNC:
            t_list = tombstones_raw.get(col)
            if isinstance(t_list, list):
                tombstones_norm[col] = [
                    dict(t) for t in t_list
                    if isinstance(t, dict) and str(t.get("uuid") or t.get("nome") or "").strip()
                ]

    return True, "", {
        "app": "Ponto & Trama",
        "versao": str(pacote.get("versao") or obter_versao_projeto()),
        "exportado_em": str(pacote.get("exportado_em") or datetime.now(timezone.utc).isoformat()),
        "preferencias": prefs,
        "extras": extras,
        "dados": dados_norm,
        "tombstones": tombstones_norm,
    }


def _chave_natural_item(colecao: str, item: dict) -> str:
    """Gera chave de correspondência estável para mesclar registros entre dispositivos."""
    nome = str(item.get("nome") or "").strip().lower()
    if colecao == "fios":
        marca = str(item.get("marca") or "").strip().lower()
        cor = str(item.get("cor_nome") or "").strip().lower()
        lote = str(item.get("lote") or "").strip().lower()
        return f"fio|{nome}|{marca}|{cor}|{lote}"
    if colecao == "itens_biblioteca":
        cat = str(item.get("categoria") or "agulha").strip().lower()
        mm = str((item.get("atributos") or {}).get("espessura_mm") or "").strip().lower()
        return f"bib|{cat}|{nome}|{mm}"
    if colecao == "banco_amostras":
        tec = str(item.get("tecnica") or "croche").strip().lower()
        fio = str(item.get("fio") or "").strip().lower()
        return f"am|{tec}|{nome}|{fio}"
    # projetos
    cat = str(item.get("categoria") or "").strip().lower()
    return f"proj|{nome}|{cat}"


def _chave_contador(c: dict) -> str:
    return str(c.get("id") or c.get("nome") or "").strip().lower()


def _mesclar_lista_contadores_pncounter(
    c_loc: list[dict],
    c_rem: list[dict],
    rem_mais_recente: bool,
) -> list[dict]:
    """Mescla lista de contadores somando incrementos/decrementos por node_id via PNCounter."""
    loc_validos = [dict(c) for c in c_loc if isinstance(c, dict)]
    rem_validos = [dict(c) for c in c_rem if isinstance(c, dict)]
    if not loc_validos:
        out_only_rem = []
        for c in rem_validos:
            pn = garantir_pn_counter(c.get("pn_counter"), int(c.get("carreiras") or 0))
            c["pn_counter"] = pn
            c["carreiras"] = valor_pn_counter(pn)
            out_only_rem.append(c)
        return out_only_rem
    if not rem_validos:
        out_only_loc = []
        for c in loc_validos:
            pn = garantir_pn_counter(c.get("pn_counter"), int(c.get("carreiras") or 0))
            c["pn_counter"] = pn
            c["carreiras"] = valor_pn_counter(pn)
            out_only_loc.append(c)
        return out_only_loc

    mapa_loc = {_chave_contador(c): c for c in loc_validos if _chave_contador(c)}
    mapa_rem = {_chave_contador(c): c for c in rem_validos if _chave_contador(c)}
    prim_lista = rem_validos if rem_mais_recente else loc_validos
    sec_lista = loc_validos if rem_mais_recente else rem_validos

    ordem_chaves: list[str] = []
    for c in (*prim_lista, *sec_lista):
        ch = _chave_contador(c)
        if ch and ch not in ordem_chaves:
            ordem_chaves.append(ch)

    resultado: list[dict] = []
    for ch in ordem_chaves:
        cl = mapa_loc.get(ch)
        cr = mapa_rem.get(ch)
        if cl and cr:
            base = dict(cr if rem_mais_recente else cl)
            pn_unido = mesclar_pn_counter(
                cl.get("pn_counter"),
                cr.get("pn_counter"),
                fallback_a=int(cl.get("carreiras") or 0),
                fallback_b=int(cr.get("carreiras") or 0),
                b_mais_recente=rem_mais_recente,
            )
            base["pn_counter"] = pn_unido
            base["carreiras"] = valor_pn_counter(pn_unido)
            resultado.append(base)
        else:
            unico = dict(cr or cl or {})
            pn = garantir_pn_counter(unico.get("pn_counter"), int(unico.get("carreiras") or 0))
            unico["pn_counter"] = pn
            unico["carreiras"] = valor_pn_counter(pn)
            resultado.append(unico)
    return resultado


def _mesclar_contadores_projeto(local_p: dict, remoto_p: dict, ts_local: float, ts_remoto: float) -> list[dict]:
    """Mescla contadores de um projeto via CRDT PNCounter por node_id."""
    c_loc = local_p.get("contadores") if isinstance(local_p.get("contadores"), list) else []
    c_rem = remoto_p.get("contadores") if isinstance(remoto_p.get("contadores"), list) else []
    rem_mais_recente = comparar_versao_item(remoto_p, local_p) >= 0 if (extrair_lamport_ts(local_p) or extrair_lamport_ts(remoto_p)) else (ts_remoto >= ts_local)
    return _mesclar_lista_contadores_pncounter(c_loc, c_rem, rem_mais_recente)


def _mesclar_etapas_projeto(local_p: dict, remoto_p: dict, ts_local: float, ts_remoto: float) -> list[dict]:
    """Mescla checklist de etapas preservando etapas extras e priorizando status mais recente."""
    e_loc = local_p.get("etapas") if isinstance(local_p.get("etapas"), list) else []
    e_rem = remoto_p.get("etapas") if isinstance(remoto_p.get("etapas"), list) else []
    if not e_loc:
        return [dict(e) for e in e_rem if isinstance(e, dict)]
    if not e_rem:
        return [dict(e) for e in e_loc if isinstance(e, dict)]

    prim, sec = (e_rem, e_loc) if ts_remoto >= ts_local else (e_loc, e_rem)
    resultado = [dict(e) for e in prim if isinstance(e, dict)]
    titulos = {str(e.get("titulo") or e.get("id") or "").strip().lower() for e in resultado}
    for e in sec:
        if not isinstance(e, dict):
            continue
        t = str(e.get("titulo") or e.get("id") or "").strip().lower()
        if t and t not in titulos:
            resultado.append(dict(e))
            titulos.add(t)
    return resultado


def _mesclar_galeria_projeto(local_p: dict, remoto_p: dict) -> list[dict]:
    """Une fotos da galeria de progresso sem duplicar imagens."""
    g_loc = local_p.get("galeria") if isinstance(local_p.get("galeria"), list) else []
    g_rem = remoto_p.get("galeria") if isinstance(remoto_p.get("galeria"), list) else []
    if not g_loc:
        return [dict(g) for g in g_rem if isinstance(g, dict)]
    if not g_rem:
        return [dict(g) for g in g_loc if isinstance(g, dict)]

    resultado: list[dict] = []
    chaves: set[str] = set()
    for g in (*g_loc, *g_rem):
        if not isinstance(g, dict):
            continue
        url = str(g.get("url") or g.get("src") or g.get("dataUrl") or "")
        assinatura = str(g.get("id") or "") or (url[:96] + f"|{len(url)}")
        if assinatura not in chaves:
            chaves.add(assinatura)
            resultado.append(dict(g))
    return resultado


def _enriquecer_projeto_mesclado(vencedor: dict, outro: dict, ts_loc: float, ts_rem: float, local_p: dict, remoto_p: dict) -> dict:
    """Preserva contadores, etapas, galeria, lousa, gráfico, receita e tempo tecido ao mesclar projeto."""
    proj = dict(vencedor)
    proj["contadores"] = _mesclar_contadores_projeto(local_p, remoto_p, ts_loc, ts_rem)
    proj["etapas"] = _mesclar_etapas_projeto(local_p, remoto_p, ts_loc, ts_rem)
    proj["galeria"] = _mesclar_galeria_projeto(local_p, remoto_p)
    t_loc = int(local_p.get("tempo_gasto_seg") or 0)
    t_rem = int(remoto_p.get("tempo_gasto_seg") or 0)
    proj["tempo_gasto_seg"] = max(int(proj.get("tempo_gasto_seg") or 0), t_loc, t_rem)

    # Se algum sub-dicionário (lousa, grafico, receita, amostra, precificacao) estiver vazio no vencedor mas existir no outro, preserva
    for sub in ("lousa", "grafico", "amostra", "precificacao"):
        v_sub = proj.get(sub)
        o_sub = outro.get(sub)
        if (not isinstance(v_sub, dict) or not v_sub) and isinstance(o_sub, dict) and o_sub:
            proj[sub] = dict(o_sub)
    rec_v = proj.get("receita") if isinstance(proj.get("receita"), dict) else {}
    rec_o = outro.get("receita") if isinstance(outro.get("receita"), dict) else {}
    if not (rec_v.get("texto") or rec_v.get("arquivo_url")) and (rec_o.get("texto") or rec_o.get("arquivo_url")):
        proj["receita"] = dict(rec_o)
    if not proj.get("foto_capa") and outro.get("foto_capa"):
        proj["foto_capa"] = outro["foto_capa"]
    return proj


def _mesclar_extras(extras_loc: dict | None, extras_rem: dict | None, rem_mais_recente: bool) -> dict | None:
    """Mescla dados avulsos das ferramentas (contadores, receita, amostras da calculadora, pontos custom, lousa, gráficos)."""
    el = extras_loc if isinstance(extras_loc, dict) else {}
    er = extras_rem if isinstance(extras_rem, dict) else {}
    if not el and not er:
        return None

    prim, sec = (er, el) if rem_mais_recente else (el, er)
    out: dict[str, Any] = {}

    # União idempotente (Map por id/nome com LWW) de listas de itens customizados
    for chave_lista, campo_id in (("pontos_custom_amostra", "nome"), ("amostras_salvas_calc", "nome")):
        l1 = prim.get(chave_lista) if isinstance(prim.get(chave_lista), list) else []
        l2 = sec.get(chave_lista) if isinstance(sec.get(chave_lista), list) else []
        mapa_extras: dict[str, dict] = {}
        for it in (*l2, *l1):
            if not isinstance(it, dict):
                continue
            k = str(it.get("id") or it.get(campo_id) or "").strip().lower()
            if not k:
                continue
            if k not in mapa_extras or extrair_timestamp_ms(it) >= extrair_timestamp_ms(mapa_extras[k]):
                mapa_extras[k] = dict(it)
        if mapa_extras:
            out[chave_lista] = list(mapa_extras.values())

    # Contadores avulsos: merge comutativo PNCounter por node_id
    ca_loc = el.get("contadores_avulsos") if isinstance(el.get("contadores_avulsos"), list) else []
    ca_rem = er.get("contadores_avulsos") if isinstance(er.get("contadores_avulsos"), list) else []
    if ca_loc or ca_rem:
        out["contadores_avulsos"] = _mesclar_lista_contadores_pncounter(ca_loc, ca_rem, rem_mais_recente)

    # Estado avulso das ferramentas: prioriza o pacote mais recente se tiver conteúdo real, senão mantém o outro
    for chave_estado in ("receita_avulsa", "lousa_avulsa", "editor_graficos_autosave", "simbolos_croche", "projeto_ativo_nome"):
        v1 = prim.get(chave_estado)
        v2 = sec.get(chave_estado)
        escolhido = v1 if v1 not in (None, "", [], {}) else v2
        if escolhido not in (None, "", [], {}):
            out[chave_estado] = escolhido

    return out or None


def _resolver_fk_projeto(
    proj: dict,
    origem_venc: str,
    uuid_para_id: dict[str, dict[str, int]],
    id_para_uuid: dict[str, dict[int, str]],
    map_id_loc: dict[str, dict[int, int]],
    map_id_rem: dict[str, dict[int, int]],
    uuids_excluidos: dict[str, set[str]],
    ids_loc_excluidos: dict[str, set[int]],
    ids_rem_excluidos: dict[str, set[int]],
) -> dict:
    """Resolve agulha_id, amostra_id e materiais.fios priorizando UUID com fallback para ID numérico."""
    reg_limpo = dict(proj)
    mapa_bib = map_id_rem["itens_biblioteca"] if origem_venc == "rem" else map_id_loc["itens_biblioteca"]
    mapa_am = map_id_rem["banco_amostras"] if origem_venc == "rem" else map_id_loc["banco_amostras"]
    mapa_fi = map_id_rem["fios"] if origem_venc == "rem" else map_id_loc["fios"]
    excl_bib_id = ids_rem_excluidos["itens_biblioteca"] if origem_venc == "rem" else ids_loc_excluidos["itens_biblioteca"]
    excl_am_id = ids_rem_excluidos["banco_amostras"] if origem_venc == "rem" else ids_loc_excluidos["banco_amostras"]
    excl_fi_id = ids_rem_excluidos["fios"] if origem_venc == "rem" else ids_loc_excluidos["fios"]

    def _mapear_vinculo(col_alvo: str, id_atual: Any, uuid_atual: Any, mapa_num: dict[int, int], excl_ids: set[int]) -> tuple[int | None, str]:
        u_str = str(uuid_atual or "").strip()
        if u_str:
            if u_str in uuids_excluidos[col_alvo]:
                return None, ""
            if u_str in uuid_para_id[col_alvo]:
                nid = uuid_para_id[col_alvo][u_str]
                return nid, u_str
        if id_atual not in ("", None):
            try:
                iid = int(id_atual)
                if iid in excl_ids:
                    return None, ""
                nid = mapa_num.get(iid, iid)
                return nid, id_para_uuid[col_alvo].get(nid, u_str)
            except (TypeError, ValueError):
                pass
        return None, ""

    ag_id, ag_uuid = _mapear_vinculo(
        "itens_biblioteca", reg_limpo.get("agulha_id"), reg_limpo.get("agulha_uuid"), mapa_bib, excl_bib_id
    )
    reg_limpo["agulha_id"] = ag_id
    if ag_uuid:
        reg_limpo["agulha_uuid"] = ag_uuid
    else:
        reg_limpo.pop("agulha_uuid", None)

    am_id, am_uuid = _mapear_vinculo(
        "banco_amostras", reg_limpo.get("amostra_id"), reg_limpo.get("amostra_uuid"), mapa_am, excl_am_id
    )
    reg_limpo["amostra_id"] = am_id
    if am_uuid:
        reg_limpo["amostra_uuid"] = am_uuid
    else:
        reg_limpo.pop("amostra_uuid", None)

    if isinstance(reg_limpo.get("materiais"), dict):
        mat = dict(reg_limpo["materiais"])
        m_ag_id, m_ag_uuid = _mapear_vinculo(
            "itens_biblioteca", mat.get("agulha_id"), mat.get("agulha_uuid") or ag_uuid, mapa_bib, excl_bib_id
        )
        mat["agulha_id"] = m_ag_id
        if m_ag_uuid:
            mat["agulha_uuid"] = m_ag_uuid
        else:
            mat.pop("agulha_uuid", None)

        if mat.get("agulha_secundaria_id") not in ("", None) or mat.get("agulha_secundaria_uuid"):
            ms_id, ms_uuid = _mapear_vinculo(
                "itens_biblioteca",
                mat.get("agulha_id_sec") if "agulha_id_sec" in mat else mat.get("agulha_secundaria_id"),
                mat.get("agulha_secundaria_uuid"),
                mapa_bib,
                excl_bib_id,
            )
            mat["agulha_secundaria_id"] = ms_id
            if ms_uuid:
                mat["agulha_secundaria_uuid"] = ms_uuid
            else:
                mat.pop("agulha_secundaria_uuid", None)

        if isinstance(mat.get("fios"), list):
            fios_novos = []
            for f in mat["fios"]:
                if isinstance(f, dict):
                    fc = dict(f)
                    raw_fid = fc.get("fio_id") if fc.get("fio_id") not in ("", None) else fc.get("id")
                    raw_fuuid = fc.get("fio_uuid") or fc.get("uuid")
                    nf_id, nf_uuid = _mapear_vinculo("fios", raw_fid, raw_fuuid, mapa_fi, excl_fi_id)
                    if nf_id is not None:
                        if "fio_id" in fc or "id" not in fc:
                            fc["fio_id"] = nf_id
                        if "id" in fc:
                            fc["id"] = nf_id
                        if nf_uuid:
                            fc["fio_uuid"] = nf_uuid
                        fios_novos.append(fc)
                    elif raw_fid in ("", None) and not raw_fuuid:
                        fios_novos.append(fc)
            mat["fios"] = fios_novos
        reg_limpo["materiais"] = mat

    return reg_limpo


def mesclar_pacotes(local_pkg: dict, remoto_pkg: dict) -> tuple[dict, dict]:
    """
    RF03 (Merge): Casa registros prioritariamente por UUID (fallback para chave natural),
    compara por relógio de Lamport (desempate por timestamp), respeita tombstones (`deleted_at`),
    preserva IDs existentes sem renumeração cega e garante integridade de vínculos FK via UUID.
    Retorna (pacote_mesclado, estatisticas).
    """
    dados_loc = local_pkg.get("dados") or {}
    dados_rem = remoto_pkg.get("dados") or {}
    tomb_loc_pkg = local_pkg.get("tombstones") if isinstance(local_pkg.get("tombstones"), dict) else {}
    tomb_rem_pkg = remoto_pkg.get("tombstones") if isinstance(remoto_pkg.get("tombstones"), dict) else {}

    dados_out: dict[str, list[dict]] = {}
    tombstones_out: dict[str, list[dict]] = {}
    por_colecao: dict[str, dict[str, int]] = {}
    stats: dict[str, Any] = {
        "mantidos_pc": 0,
        "atualizados_do_celular": 0,
        "adicionados_do_celular": 0,
        "excluidos": 0,
        "total_final": 0,
    }

    map_id_loc: dict[str, dict[int, int]] = {"fios": {}, "itens_biblioteca": {}, "banco_amostras": {}}
    map_id_rem: dict[str, dict[int, int]] = {"fios": {}, "itens_biblioteca": {}, "banco_amostras": {}}
    uuid_para_id: dict[str, dict[str, int]] = {"fios": {}, "itens_biblioteca": {}, "banco_amostras": {}}
    id_para_uuid: dict[str, dict[int, str]] = {"fios": {}, "itens_biblioteca": {}, "banco_amostras": {}}
    uuids_excluidos: dict[str, set[str]] = {"fios": set(), "itens_biblioteca": set(), "banco_amostras": set(), "projetos": set()}
    ids_loc_excluidos: dict[str, set[int]] = {"fios": set(), "itens_biblioteca": set(), "banco_amostras": set(), "projetos": set()}
    ids_rem_excluidos: dict[str, set[int]] = {"fios": set(), "itens_biblioteca": set(), "banco_amostras": set(), "projetos": set()}

    for col in COLECOES_SYNC:
        # Entrada do mapa: { "item": dict, "lid": int|None, "rid": int|None }
        mapa: dict[str, dict[str, Any]] = {}
        indice_natural: dict[str, str] = {}
        indice_id: dict[int, str] = {}
        ordem: list[str] = []
        c_adicionados = 0
        c_atualizados = 0
        c_mantidos = 0
        c_excluidos = 0

        def _extrair_int_id(it: dict) -> int | None:
            val = it.get("id")
            if isinstance(val, int) and val > 0:
                return val
            if isinstance(val, str) and val.strip().isdigit():
                iv = int(val.strip())
                return iv if iv > 0 else None
            return None

        itens_loc_todos = [*(dados_loc.get(col) or []), *(tomb_loc_pkg.get(col) or [])]
        for item in itens_loc_todos:
            if not isinstance(item, dict):
                continue
            u_loc = str(item.get("uuid") or "").strip()
            nat_loc = _chave_natural_item(col, item) if str(item.get("nome") or "").strip() else ""
            id_loc = _extrair_int_id(item)
            eh_tomb_loc = eh_tombstone_item(item)

            chave: str | None = None
            if u_loc and f"uuid|{u_loc}" in mapa:
                chave = f"uuid|{u_loc}"
            elif nat_loc and not eh_tomb_loc and nat_loc in indice_natural:
                chave = indice_natural[nat_loc]
            elif id_loc is not None and not eh_tomb_loc and id_loc in indice_id:
                cand_id = indice_id[id_loc]
                u_ex_id = str(mapa[cand_id]["item"].get("uuid") or "").strip()
                if not u_loc or not u_ex_id or u_loc == u_ex_id:
                    chave = cand_id

            if chave is None:
                chave = f"uuid|{u_loc}" if u_loc else (f"id|{id_loc}" if id_loc is not None else f"nat|{nat_loc or uuid.uuid4()}")
                ordem.append(chave)
                copia_loc = dict(item)
                copia_loc["_origem_vencedor"] = "loc"
                mapa[chave] = {"item": copia_loc, "lid": id_loc, "rid": None}
                if nat_loc and not eh_tomb_loc:
                    indice_natural[nat_loc] = chave
                if id_loc is not None and not eh_tomb_loc:
                    indice_id[id_loc] = chave
            else:
                atual = mapa[chave]["item"]
                if comparar_versao_item(item, atual) >= 0:
                    copia_loc = dict(item)
                    if atual.get("uuid"):
                        copia_loc["uuid"] = atual["uuid"]
                    elif u_loc:
                        copia_loc["uuid"] = u_loc
                    copia_loc["_origem_vencedor"] = "loc"
                    mapa[chave]["item"] = copia_loc
                    if mapa[chave]["lid"] is None and id_loc is not None:
                        mapa[chave]["lid"] = id_loc

        itens_rem_todos = [*(dados_rem.get(col) or []), *(tomb_rem_pkg.get(col) or [])]
        for item in itens_rem_todos:
            if not isinstance(item, dict):
                continue
            u_rem = str(item.get("uuid") or "").strip()
            nat_rem = _chave_natural_item(col, item) if str(item.get("nome") or "").strip() else ""
            id_rem = _extrair_int_id(item)
            eh_tomb_rem = eh_tombstone_item(item)

            chave_encontrada: str | None = None
            if u_rem and f"uuid|{u_rem}" in mapa:
                chave_encontrada = f"uuid|{u_rem}"
            elif nat_rem and not eh_tomb_rem and nat_rem in indice_natural:
                chave_encontrada = indice_natural[nat_rem]
            elif id_rem is not None and not eh_tomb_rem and id_rem in indice_id:
                cand = indice_id[id_rem]
                u_existente = str(mapa[cand]["item"].get("uuid") or "").strip()
                if not u_rem or not u_existente or u_rem == u_existente:
                    chave_encontrada = cand

            if chave_encontrada is None:
                nova_chave = f"uuid|{u_rem}" if u_rem else (f"id|{id_rem}" if id_rem is not None else f"nat|{nat_rem or uuid.uuid4()}")
                ordem.append(nova_chave)
                copia_rem = dict(item)
                copia_rem["_origem_vencedor"] = "rem"
                mapa[nova_chave] = {"item": copia_rem, "lid": None, "rid": id_rem}
                if nat_rem and not eh_tomb_rem:
                    indice_natural[nat_rem] = nova_chave
                if id_rem is not None and not eh_tomb_rem and id_rem not in indice_id:
                    indice_id[id_rem] = nova_chave
                if eh_tomb_rem:
                    c_excluidos += 1
                else:
                    stats["adicionados_do_celular"] += 1
                    c_adicionados += 1
            else:
                entrada = mapa[chave_encontrada]
                item_loc = entrada["item"]
                old_loc_id = entrada["lid"]
                ts_loc = extrair_timestamp_ms(item_loc)
                ts_rem = extrair_timestamp_ms(item)
                uuid_comum = str(item_loc.get("uuid") or "").strip() or u_rem
                lamport_max = max(extrair_lamport_ts(item_loc), extrair_lamport_ts(item))

                cmp = comparar_versao_item(item, item_loc)
                if cmp > 0:
                    vencedor = dict(item)
                    if not eh_tombstone_item(vencedor) and not eh_tombstone_item(item_loc) and col == "projetos":
                        vencedor = _enriquecer_projeto_mesclado(vencedor, item_loc, ts_loc, ts_rem, item_loc, item)
                    if uuid_comum:
                        vencedor["uuid"] = uuid_comum
                    if lamport_max > 0:
                        vencedor["lamport_ts"] = lamport_max
                    vencedor["_origem_vencedor"] = "rem"
                    entrada["item"] = vencedor
                    entrada["rid"] = id_rem
                    if eh_tombstone_item(vencedor):
                        c_excluidos += 1
                    else:
                        stats["atualizados_do_celular"] += 1
                        c_atualizados += 1
                else:
                    vencedor_loc = dict(item_loc)
                    if not eh_tombstone_item(vencedor_loc) and not eh_tombstone_item(item) and col == "projetos":
                        vencedor_loc = _enriquecer_projeto_mesclado(vencedor_loc, item, ts_loc, ts_rem, item_loc, item)
                    if uuid_comum:
                        vencedor_loc["uuid"] = uuid_comum
                    if lamport_max > 0:
                        vencedor_loc["lamport_ts"] = lamport_max
                    vencedor_loc["_origem_vencedor"] = "loc"
                    entrada["item"] = vencedor_loc
                    entrada["rid"] = id_rem
                    if eh_tombstone_item(vencedor_loc):
                        c_excluidos += 1
                    else:
                        stats["mantidos_pc"] += 1
                        c_mantidos += 1

        # Preserva IDs locais existentes primeiro para evitar colisões com novos registros remotos
        ids_usados: set[int] = set()
        for k in ordem:
            ent = mapa[k]
            if not eh_tombstone_item(ent["item"]) and ent["lid"] is not None:
                ids_usados.add(ent["lid"])
        prox_id_livre = (max(ids_usados) + 1) if ids_usados else 1

        lista_col: list[dict] = []
        lista_tomb_col: list[dict] = []

        for k in ordem:
            ent = mapa[k]
            reg = ent["item"]
            lid = ent["lid"]
            rid = ent["rid"]
            reg_limpo = dict(reg)
            origem_venc = reg_limpo.pop("_origem_vencedor", "rem" if (lid is None and rid is not None) else "loc")
            u_final = str(reg_limpo.get("uuid") or "").strip() or str(uuid.uuid4())
            reg_limpo["uuid"] = u_final
            reg_limpo["lamport_ts"] = extrair_lamport_ts(reg_limpo)

            if eh_tombstone_item(reg_limpo):
                del_ts = str(reg_limpo.get("deleted_at") or "").strip() or datetime.now(timezone.utc).isoformat()
                reg_limpo["deleted_at"] = del_ts
                reg_limpo.pop("excluido", None)
                uuids_excluidos[col].add(u_final)
                if lid is not None:
                    ids_loc_excluidos[col].add(lid)
                if rid is not None:
                    ids_rem_excluidos[col].add(rid)
                lista_tomb_col.append(reg_limpo)
                stats["excluidos"] += 1
                continue

            reg_limpo["deleted_at"] = ""
            reg_limpo.pop("excluido", None)
            ts_sync = reg_limpo.get("updatedAt") or reg_limpo.get("atualizado_em") or reg_limpo.get("criado_em") or datetime.now(timezone.utc).isoformat()
            reg_limpo["atualizado_em"] = reg_limpo.get("atualizado_em") or ts_sync
            reg_limpo["updatedAt"] = reg_limpo.get("updatedAt") or ts_sync

            if lid is not None:
                id_final = lid
            elif rid is not None and rid not in ids_usados:
                id_final = rid
                ids_usados.add(id_final)
                prox_id_livre = max(prox_id_livre, id_final + 1)
            else:
                while prox_id_livre in ids_usados:
                    prox_id_livre += 1
                id_final = prox_id_livre
                ids_usados.add(id_final)
                prox_id_livre += 1

            reg_limpo["id"] = id_final

            if col in map_id_loc:
                uuid_para_id[col][u_final] = id_final
                id_para_uuid[col][id_final] = u_final
                if lid is not None:
                    map_id_loc[col][lid] = id_final
                if rid is not None:
                    map_id_rem[col][rid] = id_final
            elif col == "projetos":
                reg_limpo = _resolver_fk_projeto(
                    reg_limpo,
                    origem_venc,
                    uuid_para_id,
                    id_para_uuid,
                    map_id_loc,
                    map_id_rem,
                    uuids_excluidos,
                    ids_loc_excluidos,
                    ids_rem_excluidos,
                )

            lista_col.append(reg_limpo)

        dados_out[col] = lista_col
        if lista_tomb_col:
            tombstones_out[col] = lista_tomb_col
        stats["total_final"] += len(lista_col)
        por_colecao[col] = {
            "novos": c_adicionados,
            "atualizados": c_atualizados,
            "mantidos": c_mantidos,
            "excluidos": c_excluidos,
            "total": len(lista_col),
        }

    stats["por_colecao"] = por_colecao

    ts_pkg_loc = extrair_timestamp_ms({"updatedAt": local_pkg.get("exportado_em")})
    ts_pkg_rem = extrair_timestamp_ms({"updatedAt": remoto_pkg.get("exportado_em")})
    rem_mais_recente = ts_pkg_rem >= ts_pkg_loc
    prefs_loc = local_pkg.get("preferencias") if isinstance(local_pkg.get("preferencias"), dict) else {}
    prefs_rem = remoto_pkg.get("preferencias") if isinstance(remoto_pkg.get("preferencias"), dict) else {}
    if prefs_rem and rem_mais_recente:
        prefs_final = {**prefs_loc, **prefs_rem}
    else:
        prefs_final = {**prefs_rem, **prefs_loc} if (prefs_loc or prefs_rem) else None

    extras_final = _mesclar_extras(local_pkg.get("extras"), remoto_pkg.get("extras"), rem_mais_recente)

    pacote_mesclado = {
        "app": "Ponto & Trama",
        "versao": obter_versao_projeto(),
        "exportado_em": datetime.now(timezone.utc).isoformat(),
        "preferencias": prefs_final,
        "extras": extras_final,
        "dados": dados_out,
        "tombstones": tombstones_out,
    }
    return pacote_mesclado, stats



# 5. GERENCIADOR DA SESSÃO & SERVIDOR TEMPORÁRIO WI-FI (RF01, RF05, RNF01/04)
# ============================================================================

class GerenciadorSyncWifi:
    TTL_SEGUNDOS = 300  # 5 minutos (RNF01)
    TTL_AO_VIVO_SEGUNDOS = 3600  # 1 hora de sessão ao vivo (renovada a cada atividade)

    def __init__(
        self,
        database_dir: Path,
        exportar_fn: Callable[[], dict],
        aplicar_fn: Callable[..., dict],
        exportar_tombstones_fn: Callable[[], dict] | None = None,
        aplicar_delta_fn: Callable[[dict], dict | None] | None = None,
    ) -> None:
        self.database_dir = database_dir
        self.exportar_fn = exportar_fn
        self.aplicar_fn = aplicar_fn
        self.exportar_tombstones_fn = exportar_tombstones_fn
        self.aplicar_delta_fn = aplicar_delta_fn
        self.backup_path = database_dir / "backup_pre_sync.json"

        self._lock = threading.RLock()
        self._servidor: ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None
        self._timer_expirar: threading.Timer | None = None
        self._timer_fechar: threading.Timer | None = None

        self._ativo = False
        self._token = ""
        self._ao_vivo = False
        self._rev = 0
        self._ultimo_autor = ""
        self._ip = ""
        self._tem_lan = False
        self._porta = 0
        self._url = ""
        self._qr_svg = ""
        self._direcao = "mesclar"  # pc_para_celular | celular_para_pc | mesclar
        self._preferencias_pc: dict = {}
        self._extras_pc: dict | None = None
        self._pacote_cliente_web: dict | None = None
        self._origem_sessao: str = "sqlite"  # sqlite | web_idb
        self._status = "inativo"  # inativo | aguardando | conectado | transferindo | concluido | erro | expirado
        self._mensagem = ""
        self._iniciado_em = 0.0
        self._expira_em = 0.0
        self._ultima_stats: dict = {}
        self._preferencias_recebidas: dict | None = None
        self._extras_recebidos: dict | None = None
        self._pacote_final_para_host: dict | None = None
        self._ao_vivo = False
        self._rev = 0
        self._ultimo_autor = ""
        self._ips_candidatos: list[dict[str, Any]] = []
        self._ip_cliente_vinculado = ""
        self._deltas_buffer: deque[dict[str, Any]] = deque(maxlen=MAX_BUFFER_DELTAS)
        self._snapshot_min_rev = 0
        self._udp_socket: socket.socket | None = None
        self._udp_stop_event = threading.Event()
        self._udp_thread: threading.Thread | None = None
        self._pair_config: dict[str, str] | None = None
        self._udp = _AnunciadorUdp()
        self._instancia = ""
        self._segredo_pareamento = ""

    def _carregar_ou_criar_pair_config(self) -> dict[str, str]:
        if isinstance(self._pair_config, dict) and self._pair_config.get("instance_id") and self._pair_config.get("pair_secret"):
            return self._pair_config
        cfg_path = self.database_dir / "sync_pair_config.json"
        if cfg_path.exists():
            try:
                raw = json.loads(cfg_path.read_text(encoding="utf-8"))
                if isinstance(raw, dict) and raw.get("instance_id") and raw.get("pair_secret"):
                    self._pair_config = {
                        "instance_id": str(raw["instance_id"]),
                        "nome_host": str(raw.get("nome_host") or socket.gethostname() or "Ponto & Trama PC"),
                        "pair_secret": str(raw["pair_secret"]),
                    }
                    return self._pair_config
            except Exception:
                pass

        novo = {
            "instance_id": uuid.uuid4().hex[:16],
            "nome_host": socket.gethostname() or "Ponto & Trama PC",
            "pair_secret": secrets.token_urlsafe(24),
        }
        try:
            self.database_dir.mkdir(parents=True, exist_ok=True)
            cfg_path.write_text(json.dumps(novo, ensure_ascii=False, indent=2), encoding="utf-8")
            try:
                os.chmod(cfg_path, 0o600)
            except OSError:
                pass
        except OSError:
            pass
        self._pair_config = novo
        return novo

    def _montar_anuncio_udp(self) -> bytes:
        cfg = self._carregar_ou_criar_pair_config()
        payload = {
            "pt_announce": 1,
            "instance_id": cfg["instance_id"],
            "nome_host": cfg["nome_host"],
            "ip": self._ip,
            "porta": self._porta,
            "versao": obter_versao_projeto(),
        }
        return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")

    def _iniciar_descoberta_udp(self) -> None:
        self._parar_descoberta_udp()
        try:
            porta_udp = int(os.environ.get("PONTO_TRAMA_UDP_PORT", str(PORTA_UDP_DISCOVERY)) or PORTA_UDP_DISCOVERY)
        except ValueError:
            porta_udp = PORTA_UDP_DISCOVERY
        if porta_udp <= 0:
            return
        try:
            sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_BROADCAST, 1)
            sock.bind(("0.0.0.0", porta_udp))
            sock.settimeout(0.6)
        except OSError:
            return

        self._udp_socket = sock
        self._udp_stop_event.clear()

        def _loop_udp() -> None:
            ultimo_broadcast = 0.0
            while not self._udp_stop_event.is_set() and self._ativo:
                agora_u = time.time()
                if self._status == "aguardando" and (agora_u - ultimo_broadcast) >= 2.5:
                    ultimo_broadcast = agora_u
                    try:
                        sock.sendto(self._montar_anuncio_udp(), ("255.255.255.255", porta_udp))
                    except OSError:
                        pass
                try:
                    dados_pkt, addr = sock.recvfrom(1024)
                except socket.timeout:
                    continue
                except OSError:
                    break
                try:
                    msg = json.loads(dados_pkt.decode("utf-8", errors="ignore"))
                    if isinstance(msg, dict) and msg.get("pt_discover"):
                        alvo_id = str(msg.get("instance_id") or "").strip()
                        cfg = self._carregar_ou_criar_pair_config()
                        if not alvo_id or alvo_id == cfg["instance_id"]:
                            sock.sendto(self._montar_anuncio_udp(), addr)
                except Exception:
                    continue

        self._udp_thread = threading.Thread(target=_loop_udp, daemon=True, name="PontoTramaUdpDiscovery")
        self._udp_thread.start()

    def _parar_descoberta_udp(self) -> None:
        self._udp_stop_event.set()
        sock = self._udp_socket
        self._udp_socket = None
        self._udp_thread = None
        if sock is not None:
            try:
                sock.close()
            except OSError:
                pass

    def autenticar_dispositivo_pareado(
        self,
        instance_id: str,
        timestamp_seg: int,
        assinatura_hex: str,
        client_ip: str = "",
    ) -> tuple[bool, int, str, dict]:
        with self._lock:
            if not self._ativo or not self._token:
                return False, HTTPStatus.UNAUTHORIZED, "Nenhuma sessão de sincronização aberta no computador.", {}
            cfg = self._carregar_ou_criar_pair_config()
            if not secrets.compare_digest(cfg["instance_id"], str(instance_id or "").strip()):
                return False, HTTPStatus.UNAUTHORIZED, "Dispositivo pareado não corresponde a este computador.", {}
            agora = int(time.time())
            if abs(agora - int(timestamp_seg or 0)) > 120:
                return False, HTTPStatus.UNAUTHORIZED, "Solicitação de reconexão expirada. Verifique o relógio e tente novamente.", {}
            msg = f"{cfg['instance_id']}:{int(timestamp_seg)}".encode("utf-8")
            esperado = hmac.new(cfg["pair_secret"].encode("utf-8"), msg, hashlib.sha256).hexdigest()
            if not hmac.compare_digest(esperado, str(assinatura_hex or "").strip().lower()):
                return False, HTTPStatus.UNAUTHORIZED, "Chave de pareamento inválida. Escaneie um novo QR Code.", {}

            ip_limpo = str(client_ip or "").strip()
            if ip_limpo:
                if not self._ip_cliente_vinculado:
                    self._ip_cliente_vinculado = ip_limpo
                elif self._ip_cliente_vinculado != ip_limpo:
                    return False, HTTPStatus.FORBIDDEN, "Sessão vinculada a outro dispositivo na rede local.", {}

            self.registrar_conexao_celular()
            self._reagendar_timer_expiracao(self.TTL_AO_VIVO_SEGUNDOS if self._ao_vivo else self.TTL_SEGUNDOS)
            return True, HTTPStatus.OK, "Reconectado em 1 toque!", {
                "token": self._token,
                "direcao": self._direcao,
                "ip": self._ip,
                "porta": self._porta,
                "instance_id": cfg["instance_id"],
                "nome_host": cfg["nome_host"],
            }

    def _obter_dados_host(self) -> dict:
        if self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict):
            dados_w = self._pacote_cliente_web.get("dados")
            if isinstance(dados_w, dict):
                return dados_w
        return self.exportar_fn()

    def _obter_tombstones_host(self) -> dict:
        if self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict):
            tb = self._pacote_cliente_web.get("tombstones")
            return dict(tb) if isinstance(tb, dict) else {}
        if callable(self.exportar_tombstones_fn):
            return self.exportar_tombstones_fn()
        return {}

    def _aplicar_no_banco_host(self, dados: dict, tombstones: dict | None = None) -> dict:
        try:
            return self.aplicar_fn(dados, tombstones)
        except TypeError:
            return self.aplicar_fn(dados)

    def _montar_pacote_atual_host(self) -> dict:
        if self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict):
            pkg = dict(self._pacote_cliente_web)
            if not pkg.get("preferencias") and self._preferencias_pc:
                pkg["preferencias"] = self._preferencias_pc
            if not pkg.get("extras") and self._extras_pc:
                pkg["extras"] = self._extras_pc
            return pkg
        return {
            "app": "Ponto & Trama",
            "versao": obter_versao_projeto(),
            "exportado_em": datetime.now(timezone.utc).isoformat(),
            "preferencias": self._preferencias_pc or None,
            "extras": self._extras_pc,
            "dados": self.exportar_fn(),
            "tombstones": self._obter_tombstones_host(),
        }

    def _reagendar_timer_expiracao(self, segundos: int) -> None:
        if self._timer_expirar:
            self._timer_expirar.cancel()
            self._timer_expirar = None
        self._expira_em = time.time() + segundos
        self._timer_expirar = threading.Timer(segundos, self._ao_expirar)
        self._timer_expirar.daemon = True
        self._timer_expirar.start()

    def _carregar_ou_criar_pareamento(self) -> tuple[str, str]:
        """Carrega (ou cria) a identidade persistente desta instância e o segredo de pareamento 1-toque."""
        if self._instancia and self._segredo_pareamento:
            return self._instancia, self._segredo_pareamento
        arq = self.database_dir / NOME_ARQUIVO_PAREAMENTO
        instancia = ""
        segredo = ""
        try:
            if arq.exists():
                bruto = json.loads(arq.read_text(encoding="utf-8"))
                instancia = str(bruto.get("instancia") or "").strip()
                segredo = str(bruto.get("segredo") or "").strip()
        except (OSError, ValueError):
            pass
        if not instancia:
            instancia = str(uuid.uuid4())
        if not segredo:
            segredo = secrets.token_urlsafe(24)
        try:
            self.database_dir.mkdir(parents=True, exist_ok=True)
            arq.write_text(
                json.dumps(
                    {"instancia": instancia, "segredo": segredo, "criado_em": datetime.now(timezone.utc).isoformat()},
                    ensure_ascii=False,
                ),
                encoding="utf-8",
            )
        except OSError:
            pass
        self._instancia = instancia
        self._segredo_pareamento = segredo
        return instancia, segredo

    def iniciar(
        self,
        direcao: str = "mesclar",
        preferencias_pc: dict | None = None,
        extras_pc: dict | None = None,
        pacote_cliente: dict | None = None,
        origem_sessao: str = "sqlite",
        ip_preferido: str | None = None,
    ) -> dict:
        with self._lock:
            self._encerrar_interno(resetar_status=False)

            if direcao not in ("pc_para_celular", "celular_para_pc", "mesclar"):
                direcao = "mesclar"

            candidatos = listar_ips_lan_candidatos()
            if ip_preferido and any(c.get("ip") == ip_preferido for c in candidatos):
                ip = str(ip_preferido)
                tem_lan = True
            elif candidatos:
                ip = str(candidatos[0]["ip"])
                tem_lan = True
            else:
                ip, tem_lan = detectar_ip_wifi_local()
            token = secrets.token_urlsafe(18)

            gerenciador = self

            class SyncWifiHandler(BaseHTTPRequestHandler):
                protocol_version = "HTTP/1.1"

                def log_message(self, fmt: str, *args) -> None:
                    return

                def _cors_headers(self) -> dict[str, str]:
                    return {
                        "Access-Control-Allow-Origin": "*",
                        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
                        "Access-Control-Allow-Headers": "Content-Type, X-Sync-Token, Content-Encoding, Accept-Encoding",
                    }

                def _aceita_gzip(self) -> bool:
                    return "gzip" in (self.headers.get("Accept-Encoding") or "").lower()

                def do_OPTIONS(self) -> None:
                    self.send_response(HTTPStatus.NO_CONTENT)
                    for k, v in self._cors_headers().items():
                        self.send_header(k, v)
                    self.end_headers()

                def _enviar(self, corpo: bytes, content_type: str, status: int = HTTPStatus.OK, extra_headers: dict[str, str] | None = None) -> None:
                    eh_compressivel = content_type.startswith(("application/json", "text/"))
                    usar_gzip = eh_compressivel and len(corpo) > 512 and self._aceita_gzip()
                    dados_envio = gzip.compress(corpo, compresslevel=5) if usar_gzip else corpo
                    self.send_response(status)
                    self.send_header("Content-Type", content_type)
                    if usar_gzip:
                        self.send_header("Content-Encoding", "gzip")
                        self.send_header("Vary", "Accept-Encoding")
                    self.send_header("Content-Length", str(len(dados_envio)))
                    self.send_header("Cache-Control", "no-store")
                    for k, v in self._cors_headers().items():
                        self.send_header(k, v)
                    if extra_headers:
                        for k, v in extra_headers.items():
                            self.send_header(k, v)
                    self.end_headers()
                    self.wfile.write(dados_envio)

                def _enviar_json(self, obj: dict, status: int = HTTPStatus.OK) -> None:
                    self._enviar(
                        json.dumps(obj, ensure_ascii=False, separators=(",", ":")).encode("utf-8"),
                        "application/json; charset=utf-8",
                        status=status,
                    )

                def _ler_corpo_requisicao(self) -> tuple[bytes | None, int, str]:
                    tamanho = int(self.headers.get("Content-Length", "0") or 0)
                    if tamanho > MAX_JSON_PAYLOAD_BYTES:
                        return None, HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Arquivo muito grande (máx. 30 MB)."
                    if tamanho <= 0:
                        return b"{}", HTTPStatus.OK, ""
                    bruto = self.rfile.read(tamanho)
                    codificacao = (self.headers.get("Content-Encoding") or "").strip().lower()
                    if codificacao == "gzip":
                        try:
                            with gzip.GzipFile(fileobj=io.BytesIO(bruto)) as gz:
                                descomprimido = gz.read(MAX_JSON_PAYLOAD_BYTES + 1)
                            if len(descomprimido) > MAX_JSON_PAYLOAD_BYTES:
                                return None, HTTPStatus.REQUEST_ENTITY_TOO_LARGE, "Payload descomprimido excede o limite de 30 MB."
                            return descomprimido, HTTPStatus.OK, ""
                        except Exception:
                            return None, HTTPStatus.BAD_REQUEST, "Corpo Gzip inválido ou corrompido."
                    return bruto, HTTPStatus.OK, ""

                def _extrair_token(self) -> str:
                    hdr_tok = (self.headers.get("X-Sync-Token") or "").strip()
                    if hdr_tok:
                        return hdr_tok
                    qs = parse_qs(urlparse(self.path).query)
                    return (qs.get("token") or [""])[0].strip()

                def _validar_acesso(self, vincular_ip: bool = True) -> tuple[bool, int, str]:
                    tok = self._extrair_token()
                    ip_cli = self.client_address[0] if self.client_address else ""
                    return gerenciador.validar_acesso_cliente(tok, ip_cli if vincular_ip else "")

                def do_GET(self) -> None:
                    parsed = urlparse(self.path)
                    ok_acesso, status_acesso, msg_acesso = self._validar_acesso(vincular_ip=True)
                    if not ok_acesso:
                        if (
                            parsed.path.startswith("/sync/info")
                            or parsed.path.startswith("/sync/download")
                            or parsed.path.startswith("/sync/live/")
                        ):
                            self._enviar_json({"ok": False, "erro": msg_acesso}, status_acesso)
                        else:
                            msg_html = html.escape(msg_acesso or "Sessão expirada ou token inválido")
                            self._enviar(
                                f"<!doctype html><meta charset='utf-8'><body style='font-family:sans-serif;background:#0d1c42;color:#fcf1d0;padding:32px;text-align:center'><h2>{msg_html}</h2><p>Gere um novo QR Code no Ponto &amp; Trama.</p></body>".encode("utf-8"),
                                "text/html; charset=utf-8",
                                status=status_acesso,
                            )
                        return

                    if parsed.path == "/sync/info":
                        gerenciador.registrar_conexao_celular()
                        dados_host = gerenciador._obter_dados_host()
                        resumo = {col: len(dados_host.get(col) or []) for col in COLECOES_SYNC}
                        pair_cfg = gerenciador._carregar_ou_criar_pair_config()
                        self._enviar_json({
                            "ok": True,
                            "app": "Ponto & Trama",
                            "versao": obter_versao_projeto(),
                            "direcao": gerenciador._direcao,
                            "origem_sessao": gerenciador._origem_sessao,
                            "resumo": resumo,
                            "pareamento": {
                                "instance_id": pair_cfg["instance_id"],
                                "nome_host": pair_cfg["nome_host"],
                                "porta_sync": gerenciador._porta,
                                "pair_key": pair_cfg["pair_secret"],
                            },
                        })
                        return

                    if parsed.path in ("/", "/sync"):
                        gerenciador.registrar_conexao_celular()
                        dados_pc = gerenciador._obter_dados_host()
                        resumo = {col: len(dados_pc.get(col) or []) for col in COLECOES_SYNC}
                        pagina = _renderizar_pagina_mobile(gerenciador._token, gerenciador._direcao, resumo)
                        self._enviar(pagina, "text/html; charset=utf-8")
                        return

                    if parsed.path == "/sync/download":
                        pacote = gerenciador.preparar_download_pc()
                        corpo = json.dumps(pacote, ensure_ascii=False, indent=2).encode("utf-8")
                        self._enviar(
                            corpo,
                            "application/json; charset=utf-8",
                            extra_headers={"Content-Disposition": 'attachment; filename="ponto-e-trama-pc.json"'},
                        )
                        gerenciador.concluir_e_agendar_fechamento("Dados enviados para o celular com sucesso!")
                        return

                    if parsed.path == "/sync/live/estado":
                        qs = parse_qs(urlparse(self.path).query)
                        try:
                            client_rev = int((qs.get("rev") or ["0"])[0])
                        except (TypeError, ValueError):
                            client_rev = 0
                        self._enviar_json(gerenciador.obter_estado_live(client_rev))
                        return

                    self._enviar_json({"erro": "Rota não encontrada"}, HTTPStatus.NOT_FOUND)

                def do_POST(self) -> None:
                    parsed = urlparse(self.path)
                    if parsed.path == "/sync/pareado/autenticar":
                        bruto_p, st_p, erro_p = self._ler_corpo_requisicao()
                        if bruto_p is None:
                            self._enviar_json({"ok": False, "erro": erro_p}, st_p)
                            return
                        try:
                            body_p = json.loads(bruto_p.decode("utf-8"))
                        except json.JSONDecodeError:
                            self._enviar_json({"ok": False, "erro": "JSON inválido."}, HTTPStatus.BAD_REQUEST)
                            return
                        ip_cli = self.client_address[0] if self.client_address else ""
                        ok_p, status_p, msg_p, extra_p = gerenciador.autenticar_dispositivo_pareado(
                            str(body_p.get("instance_id") or ""),
                            int(body_p.get("timestamp") or 0),
                            str(body_p.get("assinatura") or ""),
                            client_ip=ip_cli,
                        )
                        if not ok_p:
                            self._enviar_json({"ok": False, "erro": msg_p}, status_p)
                            return
                        self._enviar_json({"ok": True, "mensagem": msg_p, **extra_p})
                        return

                    ok_acesso, status_acesso, msg_acesso = self._validar_acesso(vincular_ip=True)
                    if not ok_acesso:
                        self._enviar_json({"ok": False, "erro": msg_acesso}, status_acesso)
                        return

                    bruto, st_leitura, erro_leitura = self._ler_corpo_requisicao()
                    if bruto is None:
                        self._enviar_json({"ok": False, "erro": erro_leitura}, st_leitura)
                        return

                    if parsed.path == "/sync/direcao":
                        try:
                            payload = json.loads(bruto.decode("utf-8"))
                            nova_dir = str(payload.get("direcao") or "")
                            gerenciador.alterar_direcao(nova_dir)
                            self._enviar_json({"ok": True, "direcao": gerenciador._direcao})
                        except Exception:
                            self._enviar_json({"ok": False, "erro": "Requisição inválida."}, HTTPStatus.BAD_REQUEST)
                        return

                    if parsed.path == "/sync/upload":
                        qs = parse_qs(urlparse(self.path).query)
                        dir_req = (qs.get("direcao") or [gerenciador._direcao])[0]
                        manter_ativo = (qs.get("manter_ativo") or ["0"])[0] == "1"
                        try:
                            payload = json.loads(bruto.decode("utf-8"))
                        except json.JSONDecodeError:
                            self._enviar_json({"ok": False, "erro": "Arquivo JSON corrompido ou malformado."}, HTTPStatus.BAD_REQUEST)
                            return

                        ok, msg, extra = gerenciador.processar_upload_celular(payload, dir_req)
                        if not ok:
                            self._enviar_json({"ok": False, "erro": msg}, HTTPStatus.BAD_REQUEST)
                            return
                        if dir_req == "mesclar" and manter_ativo:
                            info_live = gerenciador.ativar_modo_ao_vivo(msg)
                            extra = {**extra, **info_live}
                            self._enviar_json({"ok": True, "mensagem": msg, **extra})
                        else:
                            self._enviar_json({"ok": True, "mensagem": msg, **extra})
                            gerenciador.concluir_e_agendar_fechamento(msg)
                        return

                    if parsed.path == "/sync/live/atualizar":
                        try:
                            body = json.loads(bruto.decode("utf-8"))
                        except json.JSONDecodeError:
                            self._enviar_json({"ok": False, "erro": "JSON inválido."}, HTTPStatus.BAD_REQUEST)
                            return
                        if not isinstance(body, dict):
                            self._enviar_json({"ok": False, "erro": "Corpo inválido."}, HTTPStatus.BAD_REQUEST)
                            return
                        try:
                            base_rev = int(body.get("base_rev") or 0)
                        except (TypeError, ValueError):
                            base_rev = 0

                        if isinstance(body.get("deltas"), list):
                            ok, msg, extra = gerenciador.processar_deltas_live(
                                body["deltas"],
                                base_rev,
                                autor="celular",
                                preferencias=body.get("preferencias") if isinstance(body.get("preferencias"), dict) else None,
                                extras=body.get("extras") if isinstance(body.get("extras"), dict) else None,
                            )
                        elif isinstance(body.get("pacote"), dict):
                            ok, msg, extra = gerenciador.processar_atualizacao_live(body["pacote"], base_rev, autor="celular")
                        else:
                            self._enviar_json({"ok": False, "erro": "Informe 'deltas' ou 'pacote'."}, HTTPStatus.BAD_REQUEST)
                            return
                        if not ok:
                            self._enviar_json({"ok": False, "erro": msg}, HTTPStatus.BAD_REQUEST)
                            return
                        self._enviar_json({"ok": True, "mensagem": msg, **extra})
                        return

                    if parsed.path == "/sync/live/encerrar":
                        gerenciador.encerrar()
                        self._enviar_json({"ok": True, "mensagem": "Sincronização em tempo real encerrada."})
                        return

                    if parsed.path == "/sync/live/estado":
                        qs = parse_qs(urlparse(self.path).query)
                        try:
                            client_rev = int((qs.get("rev") or ["0"])[0])
                        except (TypeError, ValueError):
                            client_rev = 0
                        self._enviar_json(gerenciador.obter_estado_live(client_rev))
                        return

                    self._enviar_json({"erro": "Rota não encontrada"}, HTTPStatus.NOT_FOUND)

            try:
                porta_pref = int(os.environ.get("PONTO_TRAMA_SYNC_PORT", str(PORTA_SYNC_PADRAO)) or PORTA_SYNC_PADRAO)
            except ValueError:
                porta_pref = PORTA_SYNC_PADRAO

            servidor: ThreadingHTTPServer | None = None
            if porta_pref > 0:
                try:
                    servidor = _SyncThreadingHTTPServer(("0.0.0.0", porta_pref), SyncWifiHandler)
                except OSError:
                    servidor = None
            if servidor is None:
                servidor = _SyncThreadingHTTPServer(("0.0.0.0", 0), SyncWifiHandler)

            porta = servidor.server_address[1]
            instancia_pare, segredo_pare = self._carregar_ou_criar_pareamento()
            url = f"http://{ip}:{porta}/sync?token={token}&inst={instancia_pare}&segredo={segredo_pare}"
            qr_svg = gerar_qr_svg(url)

            self._servidor = servidor
            self._thread = threading.Thread(target=servidor.serve_forever, daemon=True, name="PontoTramaSyncWifi")
            self._thread.start()
            try:
                self._udp.iniciar(ip, porta, instancia_pare, obter_versao_projeto())
            except Exception:
                pass

            agora = time.time()
            self._ativo = True
            self._token = token
            self._ip = ip
            self._tem_lan = tem_lan
            self._ips_candidatos = candidatos
            self._ip_cliente_vinculado = ""
            self._porta = porta
            self._url = url
            self._qr_svg = qr_svg
            self._direcao = direcao
            self._origem_sessao = "web_idb" if origem_sessao == "web_idb" else "sqlite"
            self._preferencias_pc = dict(preferencias_pc) if isinstance(preferencias_pc, dict) else {}
            self._extras_pc = dict(extras_pc) if isinstance(extras_pc, dict) else None
            self._pacote_cliente_web = None
            if isinstance(pacote_cliente, dict):
                ok_cli, _, pkg_cli_norm = validar_pacote_json(pacote_cliente)
                if ok_cli and pkg_cli_norm is not None:
                    self._pacote_cliente_web = pkg_cli_norm
            self._status = "aguardando"
            self._mensagem = (
                "Escaneie o QR Code no app Ponto & Trama do celular para sincronizar..."
                if tem_lan
                else "Nenhuma rede Wi-Fi detectada (escutando apenas em 127.0.0.1). Conecte o dispositivo ao Wi-Fi."
            )
            self._iniciado_em = agora
            self._expira_em = agora + self.TTL_SEGUNDOS
            self._ultima_stats = {}
            self._preferencias_recebidas = None
            self._extras_recebidos = None
            self._pacote_final_para_host = None
            self._ao_vivo = False
            self._rev = 0
            self._ultimo_autor = ""
            self._deltas_buffer.clear()
            self._snapshot_min_rev = 0

            self._timer_expirar = threading.Timer(self.TTL_SEGUNDOS, self._ao_expirar)
            self._timer_expirar.daemon = True
            self._timer_expirar.start()
            self._iniciar_descoberta_udp()

            return self.obter_status()

    def selecionar_ip(self, novo_ip: str) -> dict:
        with self._lock:
            ip_limpo = str(novo_ip or "").strip()
            if self._ativo and ip_limpo and _eh_ipv4_lan_valido(ip_limpo):
                self._ip = ip_limpo
                self._tem_lan = True
                self._url = f"http://{self._ip}:{self._porta}/sync?token={self._token}"
                self._qr_svg = gerar_qr_svg(self._url)
            return self.obter_status()

    def validar_token(self, token_recebido: str) -> bool:
        ok, _, _ = self.validar_acesso_cliente(token_recebido, "")
        return ok

    def validar_acesso_cliente(self, token_recebido: str, client_ip: str = "") -> tuple[bool, int, str]:
        with self._lock:
            if not self._ativo or not self._token:
                return False, HTTPStatus.UNAUTHORIZED, "Sessão expirada ou token inválido. Gere um novo QR Code."
            if time.time() > self._expira_em:
                self._status = "expirado"
                self._mensagem = "Sessão expirada após inatividade. Inicie novamente se precisar."
                self._encerrar_interno(resetar_status=False)
                return False, HTTPStatus.UNAUTHORIZED, "Sessão expirada. Gere um novo QR Code."
            token_limpo = token_recebido or ""
            token_ok = secrets.compare_digest(self._token, token_limpo)
            segredo_ok = bool(self._segredo_pareamento) and secrets.compare_digest(self._segredo_pareamento, token_limpo)
            if not token_ok and not segredo_ok:
                return False, HTTPStatus.UNAUTHORIZED, "Token inválido ou expirado."

            ip_limpo = str(client_ip or "").strip()
            if ip_limpo:
                if not self._ip_cliente_vinculado:
                    self._ip_cliente_vinculado = ip_limpo
                elif self._ip_cliente_vinculado != ip_limpo:
                    return (
                        False,
                        HTTPStatus.FORBIDDEN,
                        "Sessão vinculada a outro dispositivo na rede local.",
                    )
            return True, HTTPStatus.OK, ""

    def alterar_direcao(self, nova_direcao: str) -> dict:
        with self._lock:
            if nova_direcao in ("pc_para_celular", "celular_para_pc", "mesclar"):
                self._direcao = nova_direcao
            return self.obter_status()

    def registrar_conexao_celular(self) -> None:
        with self._lock:
            if self._status == "aguardando":
                self._status = "conectado"
                self._mensagem = "Celular conectado! Sincronizando na rede local..."

    def preparar_download_pc(self) -> dict:
        with self._lock:
            self._status = "transferindo"
            self._mensagem = "Enviando projetos, bibliotecas e ajustes para o celular..."
            dados = self._obter_dados_host()
            prefs = (
                self._pacote_cliente_web.get("preferencias")
                if self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict) and self._pacote_cliente_web.get("preferencias")
                else (self._preferencias_pc or None)
            )
            extras = (
                self._pacote_cliente_web.get("extras")
                if self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict) and self._pacote_cliente_web.get("extras")
                else self._extras_pc
            )
            return {
                "app": "Ponto & Trama",
                "versao": obter_versao_projeto(),
                "exportado_em": datetime.now(timezone.utc).isoformat(),
                "preferencias": prefs,
                "extras": extras,
                "dados": dados,
                "tombstones": self._obter_tombstones_host(),
            }

    def _caminho_slot_backup(self, indice: int = 0) -> Path:
        if indice <= 0:
            return self.database_dir / "backup_pre_sync.json"
        return self.database_dir / f"backup_pre_sync.{indice}.json"

    def salvar_backup_pre_sync(self, origem_acao: str) -> Path:
        """RF06: Salva backup_pre_sync.json com rotação automática dos últimos 3 backups."""
        dados_atuais = self._obter_dados_host()
        pacote = {
            "app": "Ponto & Trama",
            "versao": obter_versao_projeto(),
            "tipo": "backup_pre_sync",
            "origem_acao": origem_acao,
            "criado_em": datetime.now(timezone.utc).isoformat(),
            "preferencias": self._preferencias_pc or None,
            "extras": self._extras_pc,
            "dados": dados_atuais,
            "tombstones": self._obter_tombstones_host(),
        }
        self.database_dir.mkdir(parents=True, exist_ok=True)
        self.backup_path = self._caminho_slot_backup(0)
        for slot in range(MAX_BACKUPS_PRE_SYNC - 1, 0, -1):
            origem_slot = self._caminho_slot_backup(slot - 1)
            destino_slot = self._caminho_slot_backup(slot)
            if origem_slot.exists():
                try:
                    os.replace(origem_slot, destino_slot)
                except OSError:
                    pass
        self.backup_path.write_text(json.dumps(pacote, ensure_ascii=False, indent=2), encoding="utf-8")
        return self.backup_path

    def processar_upload_celular(self, payload: Any, direcao_req: str) -> tuple[bool, str, dict]:
        with self._lock:
            self._status = "transferindo"
            self._mensagem = "Validando e sincronizando projetos, bibliotecas e preferências..."

            ok, erro, pkg_remoto = validar_pacote_json(payload)
            if not ok or pkg_remoto is None:
                self._status = "erro"
                self._mensagem = f"Arquivo rejeitado na validação: {erro}"
                return False, erro, {}

            if direcao_req not in ("celular_para_pc", "mesclar"):
                direcao_req = self._direcao if self._direcao in ("celular_para_pc", "mesclar") else "mesclar"

            # RF06: Backup automático antes de sobrescrever qualquer dado no PC
            if self._origem_sessao == "sqlite":
                self.salvar_backup_pre_sync(direcao_req)

            if direcao_req == "mesclar":
                pkg_local = (
                    self._pacote_cliente_web
                    if (self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict))
                    else {
                        "app": "Ponto & Trama",
                        "versao": obter_versao_projeto(),
                        "exportado_em": datetime.now(timezone.utc).isoformat(),
                        "preferencias": self._preferencias_pc or None,
                        "extras": self._extras_pc,
                        "dados": self.exportar_fn(),
                        "tombstones": self._obter_tombstones_host(),
                    }
                )
                pkg_final, stats = mesclar_pacotes(pkg_local, pkg_remoto)
                if self._origem_sessao == "sqlite":
                    resumo_db = self._aplicar_no_banco_host(pkg_final["dados"], pkg_final.get("tombstones"))
                    pkg_final = {**pkg_final, "dados": self.exportar_fn(), "tombstones": self._obter_tombstones_host()}
                    self._pacote_final_para_host = None
                else:
                    resumo_db = {col: len(pkg_final["dados"].get(col) or []) for col in COLECOES_SYNC}
                    self._pacote_cliente_web = pkg_final
                    self._pacote_final_para_host = pkg_final
                self._preferencias_pc = dict(pkg_final.get("preferencias") or {})
                self._extras_pc = dict(pkg_final["extras"]) if isinstance(pkg_final.get("extras"), dict) else None
                self._preferencias_recebidas = pkg_final.get("preferencias")
                self._extras_recebidos = pkg_final.get("extras")
                self._ultima_stats = {**stats, **resumo_db}
                resumo_txt = (
                    f"{stats['adicionados_do_celular']} adicionado(s), "
                    f"{stats['atualizados_do_celular']} atualizado(s), "
                    f"{stats['mantidos_pc']} mantido(s)"
                )
                return True, f"Sincronização completa ({resumo_txt})!", {
                    "resumo_texto": resumo_txt,
                    "stats": self._ultima_stats,
                    "pacote_mesclado": pkg_final,
                }

            # celular_para_pc
            if self._origem_sessao == "sqlite":
                resumo_db = self._aplicar_no_banco_host(pkg_remoto["dados"], pkg_remoto.get("tombstones"))
                self._pacote_final_para_host = None
            else:
                resumo_db = {col: len(pkg_remoto["dados"].get(col) or []) for col in COLECOES_SYNC}
                self._pacote_final_para_host = pkg_remoto
            self._preferencias_recebidas = pkg_remoto.get("preferencias")
            self._extras_recebidos = pkg_remoto.get("extras")
            total = sum(resumo_db.values())
            self._ultima_stats = {"total_importado": total, **resumo_db}
            return True, f"Sincronizado com {total} registro(s) do celular!", {
                "resumo_texto": f"{total} registro(s) sincronizado(s)",
                "stats": self._ultima_stats,
            }

    def _aplicar_delta_em_pacote_memoria(self, pkg: dict, delta: dict) -> None:
        store = str(delta.get("store") or "")
        patch = delta.get("patch_set")
        if store not in COLECOES_SYNC or not isinstance(patch, dict):
            return
        dados = pkg.setdefault("dados", {})
        tomb = pkg.setdefault("tombstones", {})
        lista = list(dados.get(store) or [])
        lista_tomb = list(tomb.get(store) or [])
        u_alvo = str(patch.get("uuid") or delta.get("entity_id") or "").strip()
        lamport_novo = max(0, int(delta.get("lamport_ts") or patch.get("lamport_ts") or 0))

        if eh_tombstone_item(patch) or patch.get("_acao") == "excluir":
            dados[store] = [it for it in lista if str(it.get("uuid") or it.get("id") or "") != u_alvo]
            if u_alvo:
                lista_tomb = [t for t in lista_tomb if str(t.get("uuid") or "") != u_alvo]
                lista_tomb.append({
                    "uuid": u_alvo,
                    "nome": str(patch.get("nome") or store),
                    "lamport_ts": lamport_novo,
                    "deleted_at": str(patch.get("deleted_at") or datetime.now(timezone.utc).isoformat()),
                })
                tomb[store] = lista_tomb
            return

        idx_match = next(
            (i for i, it in enumerate(lista) if str(it.get("uuid") or it.get("id") or "") == u_alvo),
            -1,
        )
        limpo = {k: v for k, v in patch.items() if k != "_acao"}
        if u_alvo:
            limpo["uuid"] = u_alvo
        if lamport_novo > 0:
            limpo["lamport_ts"] = lamport_novo
        limpo["deleted_at"] = ""
        if idx_match >= 0:
            atual = lista[idx_match]
            combinado = {**atual, **limpo}
            if store == "projetos":
                combinado["contadores"] = _mesclar_contadores_projeto(atual, limpo, 0, 1)
            lista[idx_match] = combinado
        else:
            lista.insert(0, limpo)
        dados[store] = lista
        if u_alvo and lista_tomb:
            tomb[store] = [t for t in lista_tomb if str(t.get("uuid") or "") != u_alvo]

    def _obter_deltas_desde(self, client_rev: int) -> list[dict] | None:
        if client_rev >= self._rev:
            return []
        if client_rev < self._snapshot_min_rev:
            return None
        if not self._deltas_buffer:
            return None
        menor_rev_no_buffer = int(self._deltas_buffer[0]["rev"])
        if client_rev < menor_rev_no_buffer - 1:
            return None
        return [dict(item["delta"], rev=item["rev"], autor=item["autor"]) for item in self._deltas_buffer if int(item["rev"]) > client_rev]

    def registrar_delta_local(self, delta: dict) -> dict | None:
        """Registra um delta emitido pelo PC no buffer circular quando a sessão ao vivo LAN estiver ativa."""
        if not isinstance(delta, dict) or not delta.get("store") or not isinstance(delta.get("patch_set"), dict):
            return None
        with self._lock:
            if not self._ativo or not self._ao_vivo:
                return None
            if self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict):
                self._aplicar_delta_em_pacote_memoria(self._pacote_cliente_web, delta)
            self._rev += 1
            self._ultimo_autor = "pc"
            entrada = {"rev": self._rev, "autor": "pc", "delta": dict(delta)}
            self._deltas_buffer.append(entrada)
            self._mensagem = "Sincronizado em tempo real (deltas enviados ao celular)."
            self._reagendar_timer_expiracao(self.TTL_AO_VIVO_SEGUNDOS)
            return entrada

    def processar_deltas_live(
        self,
        deltas: list[dict],
        base_rev: int,
        autor: str = "celular",
        preferencias: dict | None = None,
        extras: dict | None = None,
    ) -> tuple[bool, str, dict]:
        with self._lock:
            if not self._ativo or not self._ao_vivo:
                return False, "Sincronização em tempo real não está ativa.", {}

            deltas_pendentes_para_cliente = self._obter_deltas_desde(base_rev)
            aplicados = 0
            for d in deltas:
                if not isinstance(d, dict) or d.get("store") not in COLECOES_SYNC or not isinstance(d.get("patch_set"), dict):
                    continue
                delta_norm = dict(d)
                if self._origem_sessao == "sqlite" and callable(self.aplicar_delta_fn):
                    res_ap = self.aplicar_delta_fn(delta_norm)
                    if isinstance(res_ap, dict):
                        delta_norm = res_ap
                elif self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict):
                    self._aplicar_delta_em_pacote_memoria(self._pacote_cliente_web, delta_norm)

                self._rev += 1
                self._ultimo_autor = autor
                self._deltas_buffer.append({"rev": self._rev, "autor": autor, "delta": delta_norm})
                aplicados += 1

            if isinstance(preferencias, dict):
                self._preferencias_pc = {**self._preferencias_pc, **preferencias}
                self._preferencias_recebidas = dict(self._preferencias_pc)
            if isinstance(extras, dict):
                self._extras_pc = _mesclar_extras(self._extras_pc, extras, True)
                self._extras_recebidos = self._extras_pc

            self._mensagem = "Sincronizado em tempo real (deltas sincronizados)."
            self._reagendar_timer_expiracao(self.TTL_AO_VIVO_SEGUNDOS)

            if deltas_pendentes_para_cliente is None:
                return True, f"{aplicados} delta(s) aplicado(s)", {
                    "rev": self._rev,
                    "modo": "snapshot",
                    "deltas": [],
                    "pacote": self._montar_pacote_atual_host(),
                }
            return True, f"{aplicados} delta(s) aplicado(s)", {
                "rev": self._rev,
                "modo": "deltas",
                "deltas": deltas_pendentes_para_cliente,
                "pacote": None,
            }

    def ativar_modo_ao_vivo(self, mensagem: str) -> dict:
        with self._lock:
            self._ao_vivo = True
            self._status = "ao_vivo"
            self._mensagem = mensagem
            self._rev = max(1, self._rev + 1)
            self._ultimo_autor = "inicial"
            self._deltas_buffer.clear()
            self._snapshot_min_rev = self._rev
            self._reagendar_timer_expiracao(self.TTL_AO_VIVO_SEGUNDOS)
            return {
                "ao_vivo": True,
                "rev": self._rev,
                "expira_em_seg": self.TTL_AO_VIVO_SEGUNDOS,
            }

    def obter_estado_live(self, client_rev: int) -> dict:
        with self._lock:
            if not self._ativo or not self._ao_vivo:
                return {"ok": False, "ativo": False, "ao_vivo": False, "erro": "Sessão ao vivo encerrada."}
            self._reagendar_timer_expiracao(self.TTL_AO_VIVO_SEGUNDOS)
            mudou = self._rev > client_rev
            if not mudou:
                return {
                    "ok": True,
                    "ativo": True,
                    "ao_vivo": True,
                    "rev": self._rev,
                    "autor": self._ultimo_autor,
                    "mudou": False,
                    "modo": "deltas",
                    "deltas": [],
                    "pacote": None,
                }
            deltas_desde = self._obter_deltas_desde(client_rev)
            if deltas_desde is not None:
                return {
                    "ok": True,
                    "ativo": True,
                    "ao_vivo": True,
                    "rev": self._rev,
                    "autor": self._ultimo_autor,
                    "mudou": True,
                    "modo": "deltas",
                    "deltas": deltas_desde,
                    "pacote": None,
                }
            return {
                "ok": True,
                "ativo": True,
                "ao_vivo": True,
                "rev": self._rev,
                "autor": self._ultimo_autor,
                "mudou": True,
                "modo": "snapshot",
                "deltas": [],
                "pacote": self._montar_pacote_atual_host(),
            }

    def processar_atualizacao_live(self, payload: Any, base_rev: int, autor: str = "celular") -> tuple[bool, str, dict]:
        with self._lock:
            if not self._ativo or not self._ao_vivo:
                return False, "Sincronização em tempo real não está ativa.", {}
            ok, erro, pkg_remoto = validar_pacote_json(payload)
            if not ok or pkg_remoto is None:
                return False, erro, {}

            if base_rev >= self._rev:
                pkg_final = pkg_remoto
            else:
                pkg_local = self._montar_pacote_atual_host()
                pkg_final, _ = mesclar_pacotes(pkg_local, pkg_remoto)

            if self._origem_sessao == "sqlite":
                self._aplicar_no_banco_host(pkg_final["dados"], pkg_final.get("tombstones"))
                pkg_final = {**pkg_final, "dados": self.exportar_fn(), "tombstones": self._obter_tombstones_host()}
                self._pacote_final_para_host = None
            else:
                self._pacote_cliente_web = pkg_final
                self._pacote_final_para_host = pkg_final

            self._preferencias_pc = dict(pkg_final.get("preferencias") or {})
            self._extras_pc = dict(pkg_final["extras"]) if isinstance(pkg_final.get("extras"), dict) else None
            self._preferencias_recebidas = pkg_final.get("preferencias")
            self._extras_recebidos = pkg_final.get("extras")

            self._rev += 1
            self._ultimo_autor = autor
            self._deltas_buffer.clear()
            self._snapshot_min_rev = self._rev
            self._mensagem = "Sincronizado em tempo real (alterações sincronizadas nos dois aparelhos)."
            self._reagendar_timer_expiracao(self.TTL_AO_VIVO_SEGUNDOS)
            return True, "Atualizado em tempo real", {
                "rev": self._rev,
                "pacote": pkg_final,
            }

    def push_host_live(self, payload: dict | None = None) -> tuple[bool, str, dict]:
        with self._lock:
            if not self._ativo or not self._ao_vivo:
                return False, "Sessão ao vivo não está ativa.", {}
            if isinstance(payload, dict):
                if self._origem_sessao == "web_idb" and isinstance(payload.get("pacote"), dict):
                    ok, erro, pkg_norm = validar_pacote_json(payload["pacote"])
                    if not ok or pkg_norm is None:
                        return False, erro, {}
                    self._pacote_cliente_web = pkg_norm
                    self._preferencias_pc = dict(pkg_norm.get("preferencias") or {})
                    self._extras_pc = dict(pkg_norm["extras"]) if isinstance(pkg_norm.get("extras"), dict) else None
                else:
                    if isinstance(payload.get("preferencias"), dict):
                        self._preferencias_pc = dict(payload["preferencias"])
                    if "extras" in payload:
                        self._extras_pc = dict(payload["extras"]) if isinstance(payload["extras"], dict) else None

            self._rev += 1
            self._ultimo_autor = "pc"
            self._deltas_buffer.clear()
            self._snapshot_min_rev = self._rev
            self._mensagem = "Sincronizado em tempo real (alterações enviadas ao outro aparelho)."
            self._reagendar_timer_expiracao(self.TTL_AO_VIVO_SEGUNDOS)
            return True, "Alteração enviada em tempo real", {"rev": self._rev}

    def concluir_e_agendar_fechamento(self, mensagem: str) -> None:
        with self._lock:
            self._status = "concluido"
            self._mensagem = mensagem
            # RNF01 + RNF04: invalida token de uso único e encerra servidor após entregar resposta HTTP
            self._token = ""
            if self._timer_fechar:
                self._timer_fechar.cancel()
            self._timer_fechar = threading.Timer(1.5, lambda: self._encerrar_interno(resetar_status=False))
            self._timer_fechar.daemon = True
            self._timer_fechar.start()

    def _ao_expirar(self) -> None:
        with self._lock:
            if self._ativo and self._status in ("aguardando", "conectado", "ao_vivo"):
                if time.time() < self._expira_em:
                    return
                self._status = "expirado"
                self._mensagem = "Sessão de sincronização expirada por inatividade. Inicie novamente se precisar."
                self._encerrar_interno(resetar_status=False)

    def encerrar(self) -> dict:
        with self._lock:
            self._encerrar_interno(resetar_status=True)
            return self.obter_status()

    def _encerrar_interno(self, resetar_status: bool = True) -> None:
        if self._timer_expirar:
            self._timer_expirar.cancel()
            self._timer_expirar = None
        if self._timer_fechar:
            self._timer_fechar.cancel()
            self._timer_fechar = None

        self._parar_descoberta_udp()
        srv = self._servidor
        self._servidor = None
        self._thread = None
        self._ativo = False
        self._token = ""
        self._ao_vivo = False
        self._rev = 0
        self._ultimo_autor = ""
        self._ip_cliente_vinculado = ""
        self._deltas_buffer.clear()
        self._snapshot_min_rev = 0
        try:
            self._udp.parar()
        except Exception:
            pass

        if srv is not None:
            def _desligar(s: ThreadingHTTPServer) -> None:
                try:
                    s.shutdown()
                    s.server_close()
                except Exception:
                    pass
            threading.Thread(target=_desligar, args=(srv,), daemon=True).start()

        if resetar_status:
            self._status = "inativo"
            self._mensagem = "Servidor de sincronização encerrado."
            self._url = ""
            self._qr_svg = ""
            self._porta = 0

    def info_rollback(self) -> dict:
        self.backup_path = self._caminho_slot_backup(0)
        historico: list[dict] = []
        for idx in range(MAX_BACKUPS_PRE_SYNC):
            arq = self._caminho_slot_backup(idx)
            if not arq.exists():
                continue
            try:
                raw = json.loads(arq.read_text(encoding="utf-8"))
                dados = raw.get("dados") or {}
                historico.append({
                    "indice": idx,
                    "arquivo": arq.name,
                    "criado_em": raw.get("criado_em") or "",
                    "origem_acao": raw.get("origem_acao") or "",
                    "contagem": {col: len(dados.get(col) or []) for col in COLECOES_SYNC},
                })
            except Exception:
                continue

        if not historico:
            return {"disponivel": False, "historico": []}

        mais_recente = historico[0]
        return {
            "disponivel": True,
            "arquivo": mais_recente["arquivo"],
            "criado_em": mais_recente["criado_em"],
            "origem_acao": mais_recente["origem_acao"],
            "contagem": mais_recente["contagem"],
            "total_backups": len(historico),
            "historico": historico,
        }

    def executar_rollback(self, indice: int = 0) -> tuple[bool, str, dict | None]:
        """RF06: Restaura backup_pre_sync.json (ou slot específico 0..2) no SQLite."""
        with self._lock:
            self.backup_path = self._caminho_slot_backup(0)
            alvo = self._caminho_slot_backup(max(0, min(MAX_BACKUPS_PRE_SYNC - 1, int(indice or 0))))
            if not alvo.exists():
                return False, "Nenhum backup pré-sincronização encontrado.", None
            try:
                raw = json.loads(alvo.read_text(encoding="utf-8"))
                ok, erro, pkg = validar_pacote_json(raw)
                if not ok or pkg is None:
                    return False, f"Backup de rollback inválido: {erro}", None
                resumo = self._aplicar_no_banco_host(pkg["dados"], pkg.get("tombstones"))
                # Se restaurou o slot 0 e há slots mais antigos, rotaciona a fila para permitir múltiplos undos
                if alvo == self.backup_path:
                    try:
                        alvo.unlink(missing_ok=True)
                    except OSError:
                        pass
                    for slot in range(1, MAX_BACKUPS_PRE_SYNC):
                        prox = self._caminho_slot_backup(slot)
                        ant = self._caminho_slot_backup(slot - 1)
                        if prox.exists():
                            try:
                                os.replace(prox, ant)
                            except OSError:
                                pass
                return True, "Sincronização desfeita! Dados restaurados para o estado anterior.", {
                    "resumo": resumo,
                    "preferencias": pkg.get("preferencias"),
                    "extras": pkg.get("extras"),
                }
            except Exception as exc:
                return False, f"Erro ao restaurar rollback: {exc}", None

    def obter_status(self, rev_conhecida: int | None = None) -> dict:
        with self._lock:
            agora = time.time()
            restante = max(0, int(round(self._expira_em - agora))) if self._ativo else 0
            segundos_esperando = int(agora - self._iniciado_em) if (self._ativo and self._status == "aguardando") else 0
            incluir_live = self._ao_vivo and rev_conhecida is not None and self._rev > rev_conhecida
            deltas_live = self._obter_deltas_desde(rev_conhecida) if (incluir_live and rev_conhecida is not None) else None
            precisa_snapshot_live = incluir_live and deltas_live is None
            status_pronto = self._status in ("concluido", "ao_vivo")
            return {
                "ativo": self._ativo,
                "ao_vivo": self._ao_vivo,
                "rev": self._rev,
                "ultimo_autor": self._ultimo_autor,
                "status": self._status,
                "mensagem": self._mensagem,
                "ip": self._ip,
                "tem_lan": self._tem_lan,
                "ips_candidatos": list(self._ips_candidatos) if self._ips_candidatos else listar_ips_lan_candidatos(),
                "porta": self._porta,
                "porta_preferencial": PORTA_SYNC_PADRAO,
                "instancia": self._instancia,
                "porta_udp": PORTA_DESCOBERTA_UDP,
                "udp_ativo": bool(getattr(self._udp, "ativo", False)),
                "url": self._url,
                "qr_svg": self._qr_svg if self._ativo else "",
                "direcao": self._direcao,
                "origem_sessao": self._origem_sessao,
                "expira_em_seg": restante,
                "segundos_esperando": segundos_esperando,
                "mostrar_diagnostico_rede": (self._status == "aguardando" and segundos_esperando >= 10) or (self._ativo and not self._tem_lan),
                "stats": self._ultima_stats,
                "preferencias_recebidas": self._preferencias_recebidas if status_pronto else None,
                "extras_recebidos": self._extras_recebidos if status_pronto else None,
                "pacote_final_host": self._pacote_final_para_host if status_pronto else None,
                "deltas_live": deltas_live if incluir_live else None,
                "pacote_live": self._montar_pacote_atual_host() if precisa_snapshot_live else None,
                "rollback": self.info_rollback(),
            }
