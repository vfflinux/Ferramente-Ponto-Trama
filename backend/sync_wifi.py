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

import html
import json
import secrets
import socket
import subprocess
import threading
import time
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable
from urllib.parse import parse_qs, urlparse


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

def detectar_ip_wifi_local() -> tuple[str, bool]:
    """
    Descobre o IP LAN da rede Wi-Fi atual (ex.: 192.168.x.x).
    Retorna (ip, tem_rede_lan).
    """
    # 1. Rota padrão via socket UDP (não envia nenhum pacote de rede!)
    for alvo in (("192.168.255.255", 1), ("10.255.255.255", 1), ("172.16.0.1", 1), ("8.8.8.8", 80)):
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        try:
            sock.settimeout(0.2)
            sock.connect(alvo)
            ip = sock.getsockname()[0]
            if ip and not ip.startswith("127."):
                return ip, True
        except OSError:
            continue
        finally:
            sock.close()

    # 2. Fallback via `hostname -I` no Ubuntu/Linux
    try:
        out = subprocess.check_output(["hostname", "-I"], timeout=1.0, text=True).strip()
        for tok in out.split():
            if "." in tok and not tok.startswith("127.") and not tok.startswith("169.254."):
                return tok, True
    except Exception:
        pass

    return "127.0.0.1", False


# ============================================================================
# 3. VALIDAÇÃO DE INTEGRIDADE / SCHEMA (RNF03) & MERGE POR updatedAt (RF03)
# ============================================================================

COLECOES_SYNC = ("fios", "itens_biblioteca", "banco_amostras", "projetos")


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
    if not tem_alguma_colecao and prefs is None and extras is None:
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

    return True, "", {
        "app": "Ponto & Trama",
        "versao": str(pacote.get("versao") or obter_versao_projeto()),
        "exportado_em": str(pacote.get("exportado_em") or datetime.now(timezone.utc).isoformat()),
        "preferencias": prefs,
        "extras": extras,
        "dados": dados_norm,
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
    criado = str(item.get("criado_em") or "").strip()[:19]
    return f"proj|{nome}|{cat}|{criado}" if criado else f"proj|{nome}|{cat}"


def _mesclar_contadores_projeto(local_p: dict, remoto_p: dict, ts_local: float, ts_remoto: float) -> list[dict]:
    """Mescla contadores de um projeto preservando a versão mais recente por contador/projeto."""
    c_loc = local_p.get("contadores") if isinstance(local_p.get("contadores"), list) else []
    c_rem = remoto_p.get("contadores") if isinstance(remoto_p.get("contadores"), list) else []
    if not c_loc:
        return [dict(c) for c in c_rem if isinstance(c, dict)]
    if not c_rem:
        return [dict(c) for c in c_loc if isinstance(c, dict)]

    # Se um projeto tem timestamp mais recente, parte dele e preserva contadores extras do outro
    prim, sec = (c_rem, c_loc) if ts_remoto >= ts_local else (c_loc, c_rem)
    resultado = [dict(c) for c in prim if isinstance(c, dict)]
    chaves_prim = {
        str(c.get("id") or c.get("nome") or "").strip().lower()
        for c in resultado
    }
    for c in sec:
        if not isinstance(c, dict):
            continue
        ch = str(c.get("id") or c.get("nome") or "").strip().lower()
        if ch and ch not in chaves_prim:
            resultado.append(dict(c))
            chaves_prim.add(ch)
    return resultado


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

    # União inteligente de listas de itens customizados (pontos custom e amostras salvas da calculadora)
    for chave_lista, campo_id in (("pontos_custom_amostra", "nome"), ("amostras_salvas_calc", "nome")):
        l1 = prim.get(chave_lista) if isinstance(prim.get(chave_lista), list) else []
        l2 = sec.get(chave_lista) if isinstance(sec.get(chave_lista), list) else []
        vistos: set[str] = set()
        unidos: list[dict] = []
        for it in (*l1, *l2):
            if not isinstance(it, dict):
                continue
            k = str(it.get("id") or it.get(campo_id) or "").strip().lower()
            if k and k not in vistos:
                vistos.add(k)
                unidos.append(dict(it))
        if unidos:
            out[chave_lista] = unidos

    # Estado avulso das ferramentas: prioriza o pacote mais recente se tiver conteúdo real, senão mantém o outro
    for chave_estado in ("contadores_avulsos", "receita_avulsa", "lousa_avulsa", "editor_graficos_autosave", "simbolos_croche", "projeto_ativo_nome"):
        v1 = prim.get(chave_estado)
        v2 = sec.get(chave_estado)
        escolhido = v1 if v1 not in (None, "", [], {}) else v2
        if escolhido not in (None, "", [], {}):
            out[chave_estado] = escolhido

    return out or None


def mesclar_pacotes(local_pkg: dict, remoto_pkg: dict) -> tuple[dict, dict]:
    """
    RF03 (Merge): Compara datas de modificação (updatedAt / atualizado_em) de cada
    projeto/contador/fio/item/amostra e mantém sempre a versão mais recente,
    recalculando referências de FKs (agulha_id, amostra_id, fios) para manter vínculos íntegros.
    Retorna (pacote_mesclado, estatisticas).
    """
    dados_loc = local_pkg.get("dados") or {}
    dados_rem = remoto_pkg.get("dados") or {}
    dados_out: dict[str, list[dict]] = {}
    por_colecao: dict[str, dict[str, int]] = {}
    stats: dict[str, Any] = {
        "mantidos_pc": 0,
        "atualizados_do_celular": 0,
        "adicionados_do_celular": 0,
        "total_final": 0,
    }

    # Mapas de ID antigo (loc/rem) -> novo ID sequencial limpo para remapear FKs de projetos
    map_id_loc: dict[str, dict[int, int]] = {"fios": {}, "itens_biblioteca": {}, "banco_amostras": {}}
    map_id_rem: dict[str, dict[int, int]] = {"fios": {}, "itens_biblioteca": {}, "banco_amostras": {}}

    for col in COLECOES_SYNC:
        mapa: dict[str, tuple[dict, float, int | None, int | None]] = {}
        ordem: list[str] = []
        c_adicionados = 0
        c_atualizados = 0
        c_mantidos = 0

        for item in dados_loc.get(col) or []:
            if not isinstance(item, dict):
                continue
            chave = _chave_natural_item(col, item)
            ts = extrair_timestamp_ms(item)
            id_loc = item.get("id") if isinstance(item.get("id"), int) else None
            if chave not in mapa:
                ordem.append(chave)
                mapa[chave] = (dict(item), ts, id_loc, None)
            elif ts >= mapa[chave][1]:
                mapa[chave] = (dict(item), ts, id_loc, mapa[chave][3])

        for item in dados_rem.get(col) or []:
            if not isinstance(item, dict):
                continue
            chave = _chave_natural_item(col, item)
            ts_rem = extrair_timestamp_ms(item)
            id_rem = item.get("id") if isinstance(item.get("id"), int) else None
            if chave not in mapa:
                ordem.append(chave)
                mapa[chave] = (dict(item), ts_rem, None, id_rem)
                stats["adicionados_do_celular"] += 1
                c_adicionados += 1
            else:
                item_loc, ts_loc, old_loc_id, _ = mapa[chave]
                if ts_rem > ts_loc:
                    vencedor = dict(item)
                    if col == "projetos":
                        vencedor = _enriquecer_projeto_mesclado(vencedor, item_loc, ts_loc, ts_rem, item_loc, item)
                    vencedor["_origem_vencedor"] = "rem"
                    mapa[chave] = (vencedor, ts_rem, old_loc_id, id_rem)
                    stats["atualizados_do_celular"] += 1
                    c_atualizados += 1
                else:
                    vencedor_loc = dict(item_loc)
                    if col == "projetos":
                        vencedor_loc = _enriquecer_projeto_mesclado(vencedor_loc, item, ts_loc, ts_rem, item_loc, item)
                    vencedor_loc["_origem_vencedor"] = "loc"
                    mapa[chave] = (vencedor_loc, ts_loc, old_loc_id, id_rem)
                    stats["mantidos_pc"] += 1
                    c_mantidos += 1

        lista_col: list[dict] = []
        for idx_novo, k in enumerate(ordem, start=1):
            reg, _, lid, rid = mapa[k]
            reg_limpo = dict(reg)
            origem_venc = reg_limpo.pop("_origem_vencedor", "rem" if (lid is None and rid is not None) else "loc")
            reg_limpo["id"] = idx_novo
            if col in map_id_loc:
                if lid is not None:
                    map_id_loc[col][lid] = idx_novo
                if rid is not None:
                    map_id_rem[col][rid] = idx_novo
            elif col == "projetos":
                mapa_bib = map_id_rem["itens_biblioteca"] if origem_venc == "rem" else map_id_loc["itens_biblioteca"]
                mapa_am = map_id_rem["banco_amostras"] if origem_venc == "rem" else map_id_loc["banco_amostras"]
                mapa_fi = map_id_rem["fios"] if origem_venc == "rem" else map_id_loc["fios"]
                if isinstance(reg_limpo.get("agulha_id"), int):
                    reg_limpo["agulha_id"] = mapa_bib.get(reg_limpo["agulha_id"], reg_limpo["agulha_id"])
                if isinstance(reg_limpo.get("amostra_id"), int):
                    reg_limpo["amostra_id"] = mapa_am.get(reg_limpo["amostra_id"], reg_limpo["amostra_id"])
                if isinstance(reg_limpo.get("materiais"), dict):
                    mat = dict(reg_limpo["materiais"])
                    if isinstance(mat.get("agulha_id"), int):
                        mat["agulha_id"] = mapa_bib.get(mat["agulha_id"], mat["agulha_id"])
                    if isinstance(mat.get("fios"), list):
                        fios_novos = []
                        for f in mat["fios"]:
                            if isinstance(f, dict):
                                fc = dict(f)
                                for kf in ("fio_id", "id"):
                                    if isinstance(fc.get(kf), int) and fc[kf] in mapa_fi:
                                        fc[kf] = mapa_fi[fc[kf]]
                                fios_novos.append(fc)
                        mat["fios"] = fios_novos
                    reg_limpo["materiais"] = mat

            lista_col.append(reg_limpo)

        dados_out[col] = lista_col
        stats["total_final"] += len(lista_col)
        por_colecao[col] = {
            "novos": c_adicionados,
            "atualizados": c_atualizados,
            "mantidos": c_mantidos,
            "total": len(lista_col),
        }

    stats["por_colecao"] = por_colecao

    # Preferências e extras: usa o pacote com exportado_em mais recente como prioridade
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
        aplicar_fn: Callable[[dict], dict],
    ) -> None:
        self.database_dir = database_dir
        self.exportar_fn = exportar_fn
        self.aplicar_fn = aplicar_fn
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

    def _obter_dados_host(self) -> dict:
        if self._origem_sessao == "web_idb" and isinstance(self._pacote_cliente_web, dict):
            dados_w = self._pacote_cliente_web.get("dados")
            if isinstance(dados_w, dict):
                return dados_w
        return self.exportar_fn()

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
        }

    def _reagendar_timer_expiracao(self, segundos: int) -> None:
        if self._timer_expirar:
            self._timer_expirar.cancel()
            self._timer_expirar = None
        self._expira_em = time.time() + segundos
        self._timer_expirar = threading.Timer(segundos, self._ao_expirar)
        self._timer_expirar.daemon = True
        self._timer_expirar.start()

    def iniciar(
        self,
        direcao: str = "mesclar",
        preferencias_pc: dict | None = None,
        extras_pc: dict | None = None,
        pacote_cliente: dict | None = None,
        origem_sessao: str = "sqlite",
    ) -> dict:
        with self._lock:
            self._encerrar_interno(resetar_status=False)

            if direcao not in ("pc_para_celular", "celular_para_pc", "mesclar"):
                direcao = "mesclar"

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
                        "Access-Control-Allow-Headers": "Content-Type",
                    }

                def do_OPTIONS(self) -> None:
                    self.send_response(HTTPStatus.NO_CONTENT)
                    for k, v in self._cors_headers().items():
                        self.send_header(k, v)
                    self.end_headers()

                def _enviar(self, corpo: bytes, content_type: str, status: int = HTTPStatus.OK, extra_headers: dict[str, str] | None = None) -> None:
                    self.send_response(status)
                    self.send_header("Content-Type", content_type)
                    self.send_header("Content-Length", str(len(corpo)))
                    self.send_header("Cache-Control", "no-store")
                    for k, v in self._cors_headers().items():
                        self.send_header(k, v)
                    if extra_headers:
                        for k, v in extra_headers.items():
                            self.send_header(k, v)
                    self.end_headers()
                    self.wfile.write(corpo)

                def _enviar_json(self, obj: dict, status: int = HTTPStatus.OK) -> None:
                    self._enviar(
                        json.dumps(obj, ensure_ascii=False).encode("utf-8"),
                        "application/json; charset=utf-8",
                        status=status,
                    )

                def _validar_token(self) -> bool:
                    qs = parse_qs(urlparse(self.path).query)
                    tok = (qs.get("token") or [""])[0]
                    return gerenciador.validar_token(tok)

                def do_GET(self) -> None:
                    parsed = urlparse(self.path)
                    if not self._validar_token():
                        if (
                            parsed.path.startswith("/sync/info")
                            or parsed.path.startswith("/sync/download")
                            or parsed.path.startswith("/sync/live/")
                        ):
                            self._enviar_json({"ok": False, "erro": "Sessão expirada ou token inválido. Gere um novo QR Code."}, HTTPStatus.UNAUTHORIZED)
                        else:
                            self._enviar(
                                b"<!doctype html><meta charset='utf-8'><body style='font-family:sans-serif;background:#0d1c42;color:#fcf1d0;padding:32px;text-align:center'><h2>Sessao expirada ou token invalido</h2><p>Gere um novo QR Code no Ponto &amp; Trama.</p></body>",
                                "text/html; charset=utf-8",
                                status=HTTPStatus.UNAUTHORIZED,
                            )
                        return

                    if parsed.path == "/sync/info":
                        gerenciador.registrar_conexao_celular()
                        dados_host = gerenciador._obter_dados_host()
                        resumo = {col: len(dados_host.get(col) or []) for col in COLECOES_SYNC}
                        self._enviar_json({
                            "ok": True,
                            "app": "Ponto & Trama",
                            "versao": obter_versao_projeto(),
                            "direcao": gerenciador._direcao,
                            "origem_sessao": gerenciador._origem_sessao,
                            "resumo": resumo,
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
                    if not self._validar_token():
                        self._enviar_json({"ok": False, "erro": "Token inválido ou expirado."}, HTTPStatus.UNAUTHORIZED)
                        return

                    tamanho = int(self.headers.get("Content-Length", "0") or 0)
                    if tamanho > 50 * 1024 * 1024:
                        self._enviar_json({"ok": False, "erro": "Arquivo muito grande (máx. 50 MB)."}, HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
                        return
                    bruto = self.rfile.read(tamanho) if tamanho > 0 else b"{}"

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
                        if not isinstance(body, dict) or not isinstance(body.get("pacote"), dict):
                            self._enviar_json({"ok": False, "erro": "Pacote ausente."}, HTTPStatus.BAD_REQUEST)
                            return
                        try:
                            base_rev = int(body.get("base_rev") or 0)
                        except (TypeError, ValueError):
                            base_rev = 0
                        ok, msg, extra = gerenciador.processar_atualizacao_live(body["pacote"], base_rev, autor="celular")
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

            servidor = ThreadingHTTPServer(("0.0.0.0", 0), SyncWifiHandler)
            porta = servidor.server_address[1]
            url = f"http://{ip}:{porta}/sync?token={token}"
            qr_svg = gerar_qr_svg(url)

            self._servidor = servidor
            self._thread = threading.Thread(target=servidor.serve_forever, daemon=True, name="PontoTramaSyncWifi")
            self._thread.start()

            agora = time.time()
            self._ativo = True
            self._token = token
            self._ip = ip
            self._tem_lan = tem_lan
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

            self._timer_expirar = threading.Timer(self.TTL_SEGUNDOS, self._ao_expirar)
            self._timer_expirar.daemon = True
            self._timer_expirar.start()

            return self.obter_status()

    def validar_token(self, token_recebido: str) -> bool:
        with self._lock:
            if not self._ativo or not self._token:
                return False
            if time.time() > self._expira_em:
                self._status = "expirado"
                self._mensagem = "Sessão expirada após 5 minutos. Inicie novamente se precisar."
                self._encerrar_interno(resetar_status=False)
                return False
            return secrets.compare_digest(self._token, token_recebido or "")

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
            }

    def salvar_backup_pre_sync(self, origem_acao: str) -> Path:
        """RF06: Salva backup_pre_sync.json antes de qualquer sobrescrita no PC."""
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
        }
        self.database_dir.mkdir(parents=True, exist_ok=True)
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
                    }
                )
                pkg_final, stats = mesclar_pacotes(pkg_local, pkg_remoto)
                if self._origem_sessao == "sqlite":
                    resumo_db = self.aplicar_fn(pkg_final["dados"])
                    pkg_final = {**pkg_final, "dados": self.exportar_fn()}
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
                resumo_db = self.aplicar_fn(pkg_remoto["dados"])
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

    def ativar_modo_ao_vivo(self, mensagem: str) -> dict:
        with self._lock:
            self._ao_vivo = True
            self._status = "ao_vivo"
            self._mensagem = mensagem
            self._rev = max(1, self._rev + 1)
            self._ultimo_autor = "inicial"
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
            return {
                "ok": True,
                "ativo": True,
                "ao_vivo": True,
                "rev": self._rev,
                "autor": self._ultimo_autor,
                "mudou": mudou,
                "pacote": self._montar_pacote_atual_host() if mudou else None,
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
                self.aplicar_fn(pkg_final["dados"])
                pkg_final = {**pkg_final, "dados": self.exportar_fn()}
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

        srv = self._servidor
        self._servidor = None
        self._thread = None
        self._ativo = False
        self._token = ""
        self._ao_vivo = False
        self._rev = 0
        self._ultimo_autor = ""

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
        if not self.backup_path.exists():
            return {"disponivel": False}
        try:
            raw = json.loads(self.backup_path.read_text(encoding="utf-8"))
            dados = raw.get("dados") or {}
            return {
                "disponivel": True,
                "arquivo": self.backup_path.name,
                "criado_em": raw.get("criado_em") or "",
                "origem_acao": raw.get("origem_acao") or "",
                "contagem": {col: len(dados.get(col) or []) for col in COLECOES_SYNC},
            }
        except Exception:
            return {"disponivel": False}

    def executar_rollback(self) -> tuple[bool, str, dict | None]:
        """RF06: Restaura backup_pre_sync.json no SQLite."""
        with self._lock:
            if not self.backup_path.exists():
                return False, "Nenhum backup pré-sincronização encontrado.", None
            try:
                raw = json.loads(self.backup_path.read_text(encoding="utf-8"))
                ok, erro, pkg = validar_pacote_json(raw)
                if not ok or pkg is None:
                    return False, f"Backup de rollback inválido: {erro}", None
                resumo = self.aplicar_fn(pkg["dados"])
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
                "porta": self._porta,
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
                "pacote_live": self._montar_pacote_atual_host() if incluir_live else None,
                "rollback": self.info_rollback(),
            }
