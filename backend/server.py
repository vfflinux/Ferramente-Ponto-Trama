#!/usr/bin/env python3
"""
Ponto & Trama — Servidor Local + Banco de Dados SQL (SQLite)
100% local/offline, sem dependências externas (apenas biblioteca padrão do Python).

Uso:
    python3 backend/server.py
Acesse no navegador:
    http://127.0.0.1:8080/
"""

from __future__ import annotations

import gzip
import json
import mimetypes
import os
import queue
import sqlite3
import sys
import threading
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))
import sync_wifi  # noqa: E402
ROOT_DIR = BASE_DIR.parent
FRONTEND_DIR = ROOT_DIR / "frontend"
FRONTEND_RESOLVED = FRONTEND_DIR.resolve()
SCHEMA_PATH = BASE_DIR / "database" / "schema.sql"

_THREAD_LOCAL = threading.local()
_CACHE_ESTATICOS: dict[str, tuple[int, str, str, bytes, bytes | None]] = {}
_TIPOS_COMPRESSIVEIS = ("text/", "application/javascript", "application/json", "image/svg+xml")


def resolver_diretorio_dados() -> Path:
    """Usa `backend/database/` no modo desenvolvimento; se instalado em `/opt` (somente leitura), usa `~/.local/share/ponto-e-trama/`."""
    env_dir = os.environ.get("PONTO_TRAMA_DATA_DIR")
    if env_dir:
        p = Path(env_dir).expanduser()
        p.mkdir(parents=True, exist_ok=True)
        return p

    dev_dir = BASE_DIR / "database"
    try:
        dev_dir.mkdir(parents=True, exist_ok=True)
        if os.access(dev_dir, os.W_OK):
            return dev_dir
    except OSError:
        pass

    user_dir = Path.home() / ".local" / "share" / "ponto-e-trama"
    user_dir.mkdir(parents=True, exist_ok=True)
    return user_dir


DATABASE_DIR = resolver_diretorio_dados()
DB_PATH = DATABASE_DIR / "ponto_e_trama.db"

HOST = os.environ.get("PONTO_TRAMA_HOST", "127.0.0.1")
PORT = int(os.environ.get("PONTO_TRAMA_PORT", "8080"))

COLECOES_PERMITIDAS = {"fios", "itens_biblioteca", "banco_amostras", "projetos"}
DESKTOP_MINI_TOPO_HOOK = None
MAX_JSON_PAYLOAD_BYTES = 20 * 1024 * 1024


class PayloadTooLargeError(Exception):
    """Lançada quando Content-Length excede MAX_JSON_PAYLOAD_BYTES (HTTP 413)."""


class _CanalEventosSSE:
    """Canal pub/sub thread-safe para streaming de deltas SSE (/api/sync/stream)."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._clientes: set[queue.Queue[dict | None]] = set()
        self.encerrado = threading.Event()

    def inscrever(self) -> queue.Queue[dict | None]:
        fila: queue.Queue[dict | None] = queue.Queue(maxsize=256)
        with self._lock:
            self.encerrado.clear()
            self._clientes.add(fila)
        return fila

    def remover(self, fila: queue.Queue[dict | None]) -> None:
        with self._lock:
            self._clientes.discard(fila)

    def publicar(self, delta: dict) -> None:
        with self._lock:
            clientes = list(self._clientes)
        for fila in clientes:
            try:
                fila.put_nowait(delta)
            except queue.Full:
                try:
                    fila.get_nowait()
                    fila.put_nowait(delta)
                except queue.Empty:
                    pass

    def encerrar_todos(self) -> None:
        self.encerrado.set()
        with self._lock:
            clientes = list(self._clientes)
            self._clientes.clear()
        for fila in clientes:
            try:
                fila.put_nowait(None)
            except queue.Full:
                pass


CANAL_SSE = _CanalEventosSSE()


def agora_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def conectar_banco() -> sqlite3.Connection:
    """Mantém conexão SQLite persistente por thread (elimina overhead de abrir + PRAGMAs por requisição)."""
    db_str = str(DB_PATH)
    conn: sqlite3.Connection | None = getattr(_THREAD_LOCAL, "conn", None)
    conn_path: str | None = getattr(_THREAD_LOCAL, "db_path", None)
    if conn is not None and conn_path == db_str:
        return conn
    if conn is not None:
        try:
            conn.close()
        except sqlite3.Error:
            pass
    conn = sqlite3.connect(db_str, timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA temp_store = MEMORY;")
    conn.execute("PRAGMA cache_size = -8000;")
    _THREAD_LOCAL.conn = conn
    _THREAD_LOCAL.db_path = db_str
    return conn


def inicializar_banco() -> None:
    DATABASE_DIR.mkdir(parents=True, exist_ok=True)
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    with conectar_banco() as conn:
        # Migração segura ANTES do schema.sql para bancos SQLite antigos que já possuem `projetos`
        cols_existentes = {
            row["name"] for row in conn.execute("PRAGMA table_info(projetos)").fetchall()
        }
        if cols_existentes:
            colunas_migracao = [
                ("categoria", "TEXT NOT NULL DEFAULT 'amigurumi'"),
                ("foto_capa", "TEXT DEFAULT ''"),
                ("link_tutorial", "TEXT DEFAULT ''"),
                ("data_inicio", "TEXT DEFAULT ''"),
                ("prazo_estimado", "TEXT DEFAULT ''"),
                ("progresso_modo", "TEXT NOT NULL DEFAULT 'auto'"),
                ("progresso_manual", "INTEGER NOT NULL DEFAULT 0"),
                ("tempo_gasto_seg", "INTEGER NOT NULL DEFAULT 0"),
                ("arquivado", "INTEGER NOT NULL DEFAULT 0"),
                ("dados_json", "TEXT NOT NULL DEFAULT '{}'"),
            ]
            for nome_col, definicao in colunas_migracao:
                if nome_col not in cols_existentes:
                    conn.execute(f"ALTER TABLE projetos ADD COLUMN {nome_col} {definicao}")
            conn.commit()
        cols_fios = {
            row["name"] for row in conn.execute("PRAGMA table_info(fios)").fetchall()
        }
        if cols_fios:
            if "cor_hex" not in cols_fios:
                conn.execute("ALTER TABLE fios ADD COLUMN cor_hex TEXT DEFAULT ''")
            if "uuid" not in cols_fios:
                conn.execute("ALTER TABLE fios ADD COLUMN uuid TEXT")
            if "lamport_ts" not in cols_fios:
                conn.execute("ALTER TABLE fios ADD COLUMN lamport_ts INTEGER NOT NULL DEFAULT 0")
            if "agulha_croche" not in cols_fios:
                conn.execute("ALTER TABLE fios ADD COLUMN agulha_croche TEXT DEFAULT ''")
            if "agulha_trico" not in cols_fios:
                conn.execute("ALTER TABLE fios ADD COLUMN agulha_trico TEXT DEFAULT ''")
            conn.commit()
        conn.executescript(schema_sql)
        conn.commit()


# ---------------------------------------------------------------------------
# Serialização / Desserialização limpa entre SQLite e o Front-End
# ---------------------------------------------------------------------------
def _normalizar_links_tutoriais(links_raw, link_legado: str = "") -> list[dict]:
    lista: list[dict] = []
    if isinstance(links_raw, list):
        for item in links_raw:
            if not isinstance(item, dict):
                continue
            url = str(item.get("url") or "").strip()
            if not url:
                continue
            titulo = str(item.get("titulo") or "").strip() or "Tutorial"
            lista.append({"titulo": titulo, "url": url})
    legado = str(link_legado or "").strip()
    if not lista and legado:
        lista.append({"titulo": "Tutorial", "url": legado})
    return lista


def linha_para_dict(colecao: str, row: sqlite3.Row) -> dict:
    d = dict(row)
    if colecao == "itens_biblioteca":
        bruto = d.pop("atributos_json", "{}") or "{}"
        try:
            d["atributos"] = json.loads(bruto)
        except json.JSONDecodeError:
            d["atributos"] = {}
    elif colecao == "banco_amostras":
        d["favorito"] = bool(d.get("favorito", 0))
    elif colecao == "projetos":
        d["arquivado"] = bool(d.get("arquivado", 0))
        d["progresso_manual"] = int(d.get("progresso_manual") or 0)
        d["tempo_gasto_seg"] = int(d.get("tempo_gasto_seg") or 0)
        bruto = d.pop("dados_json", "{}") or "{}"
        try:
            extras = json.loads(bruto)
            if not isinstance(extras, dict):
                extras = {}
        except json.JSONDecodeError:
            extras = {}
        d["tecnica"] = extras.get("tecnica") if extras.get("tecnica") in ("croche", "trico", "misto") else "croche"
        link_legado = str(d.get("link_tutorial") or extras.get("link_tutorial") or "").strip()
        links_tut = _normalizar_links_tutoriais(extras.get("links_tutoriais"), link_legado)
        d["links_tutoriais"] = links_tut
        d["link_tutorial"] = links_tut[0]["url"] if links_tut else ""
        d["etapas"] = extras.get("etapas") if isinstance(extras.get("etapas"), list) else []
        d["materiais"] = extras.get("materiais") if isinstance(extras.get("materiais"), dict) else {"fios": [], "agulha_id": d.get("agulha_id"), "agulha_mm": "", "agulha_nome": ""}
        d["contadores"] = extras.get("contadores") if isinstance(extras.get("contadores"), list) else []
        d["receita"] = extras.get("receita") if isinstance(extras.get("receita"), dict) else {"modo": "texto", "texto": "", "linha_atual": 0, "arquivo_nome": "", "arquivo_tipo": "", "arquivo_url": "", "regua_pct": 18}
        d["galeria"] = extras.get("galeria") if isinstance(extras.get("galeria"), list) else []
        d["amostra"] = extras.get("amostra") if isinstance(extras.get("amostra"), dict) else {}
        d["precificacao"] = extras.get("precificacao") if isinstance(extras.get("precificacao"), dict) else {}
        d["grafico"] = extras.get("grafico") if isinstance(extras.get("grafico"), dict) else {}
        d["lousa"] = extras.get("lousa") if isinstance(extras.get("lousa"), dict) else {}
    return d


def listar_colecao(conn: sqlite3.Connection, colecao: str) -> list[dict]:
    rows = conn.execute(f"SELECT * FROM {colecao} ORDER BY id DESC").fetchall()
    return [linha_para_dict(colecao, r) for r in rows]


def exportar_todas_colecoes() -> dict:
    with conectar_banco() as conn:
        return {
            "fios": listar_colecao(conn, "fios"),
            "itens_biblioteca": listar_colecao(conn, "itens_biblioteca"),
            "banco_amostras": listar_colecao(conn, "banco_amostras"),
            "projetos": listar_colecao(conn, "projetos"),
        }


def substituir_todas_colecoes(dados: dict) -> dict:
    """Substitui ou atualiza atomicamente todas as coleções no SQLite preservando IDs existentes e remapeando FKs."""
    resumo = {"fios": 0, "itens_biblioteca": 0, "banco_amostras": 0, "projetos": 0}
    mapa_fios: dict[int, int] = {}
    mapa_bib: dict[int, int] = {}
    mapa_amostras: dict[int, int] = {}

    with conectar_banco() as conn:
        for col in ("fios", "itens_biblioteca", "banco_amostras"):
            itens = dados.get(col) if isinstance(dados.get(col), list) else []
            ids_mantidos: set[int] = set()
            for item in itens:
                if isinstance(item, dict):
                    old_id = item.get("id")
                    salvo = inserir_ou_atualizar(conn, col, dict(item), None)
                    novo_id = salvo.get("id")
                    if novo_id not in ("", None):
                        ids_mantidos.add(int(novo_id))
                    if old_id not in ("", None) and novo_id not in ("", None):
                        try:
                            oid = int(old_id)
                            nid = int(novo_id)
                            if col == "fios":
                                mapa_fios[oid] = nid
                            elif col == "itens_biblioteca":
                                mapa_bib[oid] = nid
                            elif col == "banco_amostras":
                                mapa_amostras[oid] = nid
                        except (TypeError, ValueError):
                            pass
                    resumo[col] += 1
            if ids_mantidos:
                ph = ", ".join("?" for _ in ids_mantidos)
                conn.execute(f"DELETE FROM {col} WHERE id NOT IN ({ph})", tuple(ids_mantidos))
            else:
                conn.execute(f"DELETE FROM {col}")

        projetos = dados.get("projetos") if isinstance(dados.get("projetos"), list) else []
        ids_proj_mantidos: set[int] = set()
        for item in projetos:
            if not isinstance(item, dict):
                continue
            copia = dict(item)
            if copia.get("agulha_id") not in ("", None):
                try:
                    aid = int(copia["agulha_id"])
                    copia["agulha_id"] = mapa_bib.get(aid, aid)
                except (TypeError, ValueError):
                    pass
            if copia.get("amostra_id") not in ("", None):
                try:
                    amid = int(copia["amostra_id"])
                    copia["amostra_id"] = mapa_amostras.get(amid, amid)
                except (TypeError, ValueError):
                    pass
            mat = copia.get("materiais")
            if isinstance(mat, dict):
                mat_copia = dict(mat)
                if mat_copia.get("agulha_id") not in ("", None):
                    try:
                        maid = int(mat_copia["agulha_id"])
                        mat_copia["agulha_id"] = mapa_bib.get(maid, maid)
                    except (TypeError, ValueError):
                        pass
                if mat_copia.get("agulha_secundaria_id") not in ("", None):
                    try:
                        msid = int(mat_copia["agulha_secundaria_id"])
                        mat_copia["agulha_secundaria_id"] = mapa_bib.get(msid, msid)
                    except (TypeError, ValueError):
                        pass
                fios_mat = mat_copia.get("fios")
                if isinstance(fios_mat, list):
                    novos_fios = []
                    for f in fios_mat:
                        if isinstance(f, dict):
                            fc = dict(f)
                            for k_fio in ("fio_id", "id"):
                                if fc.get(k_fio) not in ("", None):
                                    try:
                                        fid = int(fc[k_fio])
                                        if fid in mapa_fios:
                                            fc[k_fio] = mapa_fios[fid]
                                    except (TypeError, ValueError):
                                        pass
                            novos_fios.append(fc)
                    mat_copia["fios"] = novos_fios
                copia["materiais"] = mat_copia

            salvo_p = inserir_ou_atualizar(conn, "projetos", copia, None)
            if salvo_p.get("id") not in ("", None):
                ids_proj_mantidos.add(int(salvo_p["id"]))
            resumo["projetos"] += 1

        if ids_proj_mantidos:
            ph_p = ", ".join("?" for _ in ids_proj_mantidos)
            conn.execute(f"DELETE FROM projetos WHERE id NOT IN ({ph_p})", tuple(ids_proj_mantidos))
        else:
            conn.execute("DELETE FROM projetos")

        conn.commit()
    return resumo


SYNC_MANAGER = sync_wifi.GerenciadorSyncWifi(
    database_dir=DATABASE_DIR,
    exportar_fn=exportar_todas_colecoes,
    aplicar_fn=substituir_todas_colecoes,
)


def inserir_ou_atualizar(conn: sqlite3.Connection, colecao: str, dados: dict, id_url: int | None = None) -> dict:
    agora = agora_iso()
    item_id = id_url if id_url is not None else dados.get("id")
    if item_id in ("", None):
        item_id = None
    else:
        item_id = int(item_id)

    if colecao == "fios":
        import uuid as _uuid_mod
        fio_uuid = str(dados.get("uuid") or "").strip() or None
        if not fio_uuid and item_id is not None:
            row_u = conn.execute("SELECT uuid FROM fios WHERE id = ?", (item_id,)).fetchone()
            if row_u and row_u["uuid"]:
                fio_uuid = row_u["uuid"]
        if not fio_uuid:
            fio_uuid = str(_uuid_mod.uuid4())
        lamport_ts = int(dados.get("lamport_ts") or 0)
        if item_id is None and fio_uuid:
            row_by_uuid = conn.execute("SELECT id FROM fios WHERE uuid = ?", (fio_uuid,)).fetchone()
            if row_by_uuid:
                item_id = int(row_by_uuid["id"])
        colunas = [
            "uuid", "lamport_ts",
            "nome", "marca", "cor_nome", "cor_codigo", "cor_hex", "lote", "imagem_url",
            "tex", "composicao", "peso_novelo_g", "metragem_novelo_m",
            "agulha", "agulha_croche", "agulha_trico",
            "quantidade", "peso_restante_g", "preco_pago", "localizacao", "observacoes",
            "atualizado_em",
        ]
        valores = [
            fio_uuid,
            lamport_ts,
            str(dados.get("nome") or "").strip(),
            str(dados.get("marca") or "").strip(),
            str(dados.get("cor_nome") or "").strip(),
            str(dados.get("cor_codigo") or "").strip(),
            str(dados.get("cor_hex") or "").strip(),
            str(dados.get("lote") or "").strip(),
            dados.get("imagem_url") or "",
            dados.get("tex"),
            str(dados.get("composicao") or "").strip(),
            dados.get("peso_novelo_g"),
            dados.get("metragem_novelo_m"),
            str(dados.get("agulha") or "").strip(),
            str(dados.get("agulha_croche") or "").strip(),
            str(dados.get("agulha_trico") or "").strip(),
            max(0.0, float(dados.get("quantidade") or 0)),
            dados.get("peso_restante_g"),
            dados.get("preco_pago"),
            str(dados.get("localizacao") or "").strip(),
            str(dados.get("observacoes") or "").strip(),
            dados.get("atualizado_em") or agora,
        ]
    elif colecao == "itens_biblioteca":
        categoria = str(dados.get("categoria") or "agulha").strip()
        if categoria not in ("agulha", "ferramenta", "aviamento"):
            categoria = "agulha"
        atributos = dados.get("atributos")
        if not isinstance(atributos, dict):
            atributos = {}
        colunas = ["nome", "categoria", "foto_url", "observacoes", "atributos_json", "atualizado_em"]
        valores = [
            str(dados.get("nome") or "").strip(),
            categoria,
            dados.get("foto_url") or "",
            str(dados.get("observacoes") or "").strip(),
            json.dumps(atributos, ensure_ascii=False),
            dados.get("atualizado_em") or agora,
        ]
    elif colecao == "banco_amostras":
        tecnica = str(dados.get("tecnica") or "croche").strip()
        if tecnica not in ("croche", "trico"):
            tecnica = "croche"
        tensao = str(dados.get("tensao") or "medio").strip()
        if tensao not in ("apertado", "medio", "solto"):
            tensao = "medio"
        colunas = [
            "nome", "tecnica", "categoria", "tensao", "fio", "agulha_mm",
            "largura_cm", "altura_cm", "pontos", "carreiras", "peso_g", "metros",
            "foto_url", "link_referencia", "anotacoes", "favorito", "atualizado_em",
        ]
        valores = [
            str(dados.get("nome") or "").strip(),
            tecnica,
            str(dados.get("categoria") or "basico").strip(),
            tensao,
            str(dados.get("fio") or "").strip(),
            float(dados.get("agulha_mm") or 4.0),
            max(0.1, float(dados.get("largura_cm") or 10.0)),
            max(0.1, float(dados.get("altura_cm") or 10.0)),
            max(1, int(round(float(dados.get("pontos") or 1)))),
            max(1, int(round(float(dados.get("carreiras") or 1)))),
            dados.get("peso_g"),
            dados.get("metros"),
            dados.get("foto_url") or "",
            str(dados.get("link_referencia") or "").strip(),
            str(dados.get("anotacoes") or "").strip(),
            1 if dados.get("favorito") else 0,
            dados.get("atualizado_em") or agora,
        ]
    elif colecao == "projetos":
        status_val = str(dados.get("status") or "na_fila").strip()
        if status_val not in ("na_fila", "em_andamento", "pausado", "concluido"):
            status_val = "na_fila"
        categoria_val = str(dados.get("categoria") or "amigurumi").strip()
        progresso_modo = str(dados.get("progresso_modo") or "auto").strip()
        if progresso_modo not in ("auto", "manual"):
            progresso_modo = "auto"

        agulha_id = dados.get("agulha_id")
        if agulha_id in ("", None):
            agulha_id = None
        else:
            try:
                agulha_id = int(agulha_id)
                if not conn.execute("SELECT 1 FROM itens_biblioteca WHERE id = ?", (agulha_id,)).fetchone():
                    agulha_id = None
            except (TypeError, ValueError):
                agulha_id = None

        amostra_id = dados.get("amostra_id")
        if amostra_id in ("", None):
            amostra_id = None
        else:
            try:
                amostra_id = int(amostra_id)
                if not conn.execute("SELECT 1 FROM banco_amostras WHERE id = ?", (amostra_id,)).fetchone():
                    amostra_id = None
            except (TypeError, ValueError):
                amostra_id = None

        links_tut = _normalizar_links_tutoriais(
            dados.get("links_tutoriais"), str(dados.get("link_tutorial") or "").strip()
        )
        link_tutorial = links_tut[0]["url"] if links_tut else ""
        tecnica_raw = str(dados.get("tecnica") or "").strip()
        tecnica_proj = tecnica_raw if tecnica_raw in ("croche", "trico", "misto") else "croche"
        extras_obj = {
            "tecnica": tecnica_proj,
            "link_tutorial": link_tutorial,
            "links_tutoriais": links_tut,
            "etapas": dados.get("etapas") if isinstance(dados.get("etapas"), list) else [],
            "materiais": dados.get("materiais") if isinstance(dados.get("materiais"), dict) else {"fios": [], "agulha_id": agulha_id, "agulha_mm": "", "agulha_nome": ""},
            "contadores": dados.get("contadores") if isinstance(dados.get("contadores"), list) else [],
            "receita": dados.get("receita") if isinstance(dados.get("receita"), dict) else {},
            "galeria": dados.get("galeria") if isinstance(dados.get("galeria"), list) else [],
            "amostra": dados.get("amostra") if isinstance(dados.get("amostra"), dict) else {},
            "precificacao": dados.get("precificacao") if isinstance(dados.get("precificacao"), dict) else {},
            "grafico": dados.get("grafico") if isinstance(dados.get("grafico"), dict) else {},
            "lousa": dados.get("lousa") if isinstance(dados.get("lousa"), dict) else {},
        }

        prazo = str(dados.get("prazo_estimado") or dados.get("data_entrega") or "").strip()
        colunas = [
            "nome", "categoria", "cliente", "status", "foto_capa", "link_tutorial",
            "data_inicio", "prazo_estimado", "data_entrega",
            "progresso_modo", "progresso_manual", "tempo_gasto_seg", "arquivado",
            "agulha_id", "amostra_id", "observacoes", "dados_json", "atualizado_em",
        ]
        valores = [
            str(dados.get("nome") or "").strip(),
            categoria_val,
            str(dados.get("cliente") or "").strip(),
            status_val,
            dados.get("foto_capa") or "",
            link_tutorial,
            str(dados.get("data_inicio") or "").strip(),
            prazo,
            prazo,
            progresso_modo,
            max(0, min(100, int(round(float(dados.get("progresso_manual") or 0))))),
            max(0, int(round(float(dados.get("tempo_gasto_seg") or 0)))),
            1 if dados.get("arquivado") else 0,
            agulha_id,
            amostra_id,
            str(dados.get("observacoes") or "").strip(),
            json.dumps(extras_obj, ensure_ascii=False),
            dados.get("atualizado_em") or agora,
        ]
    else:
        raise ValueError(f"Coleção desconhecida: {colecao}")

    if item_id is not None:
        existe = conn.execute(f"SELECT id FROM {colecao} WHERE id = ?", (item_id,)).fetchone()
        if not existe:
            # Se o ID veio de uma referência antiga pré-sincronização/substituição,
            # localiza o registro correspondente pela chave natural para não clonar!
            if colecao == "projetos":
                nome_alvo = str(dados.get("nome") or "").strip()
                cat_alvo = str(dados.get("categoria") or "").strip()
                criado_alvo = str(dados.get("criado_em") or "").strip()[:19]
                if nome_alvo and criado_alvo:
                    existe = conn.execute(
                        "SELECT id FROM projetos WHERE lower(trim(nome)) = lower(trim(?)) AND substr(criado_em, 1, 19) = ? ORDER BY id DESC LIMIT 1",
                        (nome_alvo, criado_alvo),
                    ).fetchone()
                if not existe and nome_alvo and cat_alvo:
                    existe = conn.execute(
                        "SELECT id FROM projetos WHERE lower(trim(nome)) = lower(trim(?)) AND lower(trim(categoria)) = lower(trim(?)) ORDER BY id DESC LIMIT 1",
                        (nome_alvo, cat_alvo),
                    ).fetchone()
            elif colecao == "fios":
                nome_alvo = str(dados.get("nome") or "").strip()
                marca_alvo = str(dados.get("marca") or "").strip()
                cor_alvo = str(dados.get("cor_nome") or "").strip()
                lote_alvo = str(dados.get("lote") or "").strip()
                if nome_alvo:
                    existe = conn.execute(
                        "SELECT id FROM fios WHERE lower(trim(nome)) = lower(trim(?)) AND lower(trim(marca)) = lower(trim(?)) AND lower(trim(cor_nome)) = lower(trim(?)) AND lower(trim(lote)) = lower(trim(?)) ORDER BY id DESC LIMIT 1",
                        (nome_alvo, marca_alvo, cor_alvo, lote_alvo),
                    ).fetchone()
            elif colecao == "itens_biblioteca":
                nome_alvo = str(dados.get("nome") or "").strip()
                cat_alvo = str(dados.get("categoria") or "agulha").strip()
                if nome_alvo:
                    existe = conn.execute(
                        "SELECT id FROM itens_biblioteca WHERE lower(trim(nome)) = lower(trim(?)) AND lower(trim(categoria)) = lower(trim(?)) ORDER BY id DESC LIMIT 1",
                        (nome_alvo, cat_alvo),
                    ).fetchone()
            elif colecao == "banco_amostras":
                nome_alvo = str(dados.get("nome") or "").strip()
                tec_alvo = str(dados.get("tecnica") or "croche").strip()
                fio_alvo = str(dados.get("fio") or "").strip()
                if nome_alvo:
                    existe = conn.execute(
                        "SELECT id FROM banco_amostras WHERE lower(trim(nome)) = lower(trim(?)) AND lower(trim(tecnica)) = lower(trim(?)) AND lower(trim(fio)) = lower(trim(?)) ORDER BY id DESC LIMIT 1",
                        (nome_alvo, tec_alvo, fio_alvo),
                    ).fetchone()

        if existe:
            alvo_id = int(existe["id"])
            sets = ", ".join(f"{c} = ?" for c in colunas)
            conn.execute(f"UPDATE {colecao} SET {sets} WHERE id = ?", (*valores, alvo_id))
            row = conn.execute(f"SELECT * FROM {colecao} WHERE id = ?", (alvo_id,)).fetchone()
            return linha_para_dict(colecao, row)

    criado_em = dados.get("criado_em") or agora
    colunas_ins = [*colunas, "criado_em"]
    valores_ins = [*valores, criado_em]
    placeholders = ", ".join("?" for _ in colunas_ins)
    cols_sql = ", ".join(colunas_ins)
    cur = conn.execute(f"INSERT INTO {colecao} ({cols_sql}) VALUES ({placeholders})", valores_ins)
    novo_id = cur.lastrowid
    row = conn.execute(f"SELECT * FROM {colecao} WHERE id = ?", (novo_id,)).fetchone()
    return linha_para_dict(colecao, row)


class PontoTramaHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt: str, *args) -> None:
        # Evita overhead de I/O em cada arquivo estático; loga apenas API/erros ou modo verbose
        if os.environ.get("PONTO_TRAMA_VERBOSE") == "1" or self.path.startswith("/api/"):
            sys.stdout.write(f"[Ponto&Trama] {self.command} {self.path} -> {args[1] if len(args) > 1 else ''}\n")

    def _aceita_gzip(self) -> bool:
        return "gzip" in (self.headers.get("Accept-Encoding") or "").lower()

    def enviar_json(self, payload, status: int = HTTPStatus.OK) -> None:
        corpo = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        usar_gzip = len(corpo) > 512 and self._aceita_gzip()
        dados_envio = gzip.compress(corpo, compresslevel=5) if usar_gzip else corpo
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        if usar_gzip:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(dados_envio)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(dados_envio)

    def _validar_origem_local_api(self) -> bool:
        host_raw = (self.headers.get("Host") or "").strip().lower()
        if not host_raw:
            self.enviar_json({"erro": "Cabeçalho Host ausente"}, HTTPStatus.FORBIDDEN)
            return False
        host_sem_porta = host_raw.split(":")[0]
        if host_sem_porta not in ("127.0.0.1", "localhost"):
            self.enviar_json({"erro": "Host não autorizado"}, HTTPStatus.FORBIDDEN)
            return False

        origin = (self.headers.get("Origin") or "").strip().lower()
        if origin:
            parsed_origin = urlparse(origin)
            if parsed_origin.scheme != "http" or parsed_origin.hostname not in ("127.0.0.1", "localhost"):
                self.enviar_json({"erro": "Origin não autorizada"}, HTTPStatus.FORBIDDEN)
                return False
        return True

    def ler_json_corpo(self) -> dict | list:
        tamanho = int(self.headers.get("Content-Length", "0") or 0)
        if tamanho > MAX_JSON_PAYLOAD_BYTES:
            raise PayloadTooLargeError(f"Payload excede o limite de {MAX_JSON_PAYLOAD_BYTES} bytes")
        if tamanho <= 0:
            return {}
        bruto = self.rfile.read(tamanho)
        return json.loads(bruto.decode("utf-8"))

    def servir_arquivo_estatico(self, caminho_url: str) -> None:
        rel = unquote(caminho_url).lstrip("/")
        if not rel:
            rel = "index.html"

        alvo = (FRONTEND_DIR / rel).resolve()
        try:
            alvo.relative_to(FRONTEND_RESOLVED)
        except ValueError:
            self.send_error(HTTPStatus.FORBIDDEN, "Acesso negado")
            return

        if alvo.is_dir():
            alvo = alvo / "index.html"

        try:
            stat = alvo.stat()
        except OSError:
            self.send_error(HTTPStatus.NOT_FOUND, "Arquivo não encontrado")
            return

        chave = str(alvo)
        mtime = stat.st_mtime_ns
        cached = _CACHE_ESTATICOS.get(chave)
        if cached and cached[0] == mtime:
            _, mime, etag, bruto, comprimido = cached
        else:
            mime, _ = mimetypes.guess_type(chave)
            if not mime:
                mime = "application/octet-stream"
            eh_texto = mime.startswith(_TIPOS_COMPRESSIVEIS)
            if mime.startswith("text/") or mime in ("application/javascript", "application/json"):
                mime = f"{mime}; charset=utf-8"
            bruto = alvo.read_bytes()
            comprimido = gzip.compress(bruto, compresslevel=6) if eh_texto and len(bruto) > 512 else None
            etag = f'W/"{mtime:x}-{len(bruto):x}"'
            _CACHE_ESTATICOS[chave] = (mtime, mime, etag, bruto, comprimido)

        eh_asset_estatico = rel.startswith("assets/") or rel.startswith("data/")
        cache_header = "public, max-age=86400" if eh_asset_estatico else "no-cache"

        if self.headers.get("If-None-Match") == etag:
            self.send_response(HTTPStatus.NOT_MODIFIED)
            self.send_header("ETag", etag)
            self.send_header("Cache-Control", cache_header)
            self.end_headers()
            return

        usar_gzip = comprimido is not None and self._aceita_gzip()
        dados_envio = comprimido if usar_gzip else bruto
        self.send_response(HTTPStatus.OK)
        self.send_header("Content-Type", mime)
        self.send_header("ETag", etag)
        if usar_gzip:
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(dados_envio)))
        self.send_header("Cache-Control", cache_header)
        self.end_headers()
        self.wfile.write(dados_envio)

    def parsear_rota_api(self) -> tuple[str | None, int | None]:
        path = urlparse(self.path).path.rstrip("/")
        partes = [p for p in path.split("/") if p]
        # Esperado: ['api', '<rota>'] ou ['api', '<colecao>', '<id>']
        if len(partes) < 2 or partes[0] != "api":
            return None, None
        rota = partes[1]
        item_id = None
        if len(partes) >= 3:
            try:
                item_id = int(partes[2])
            except ValueError:
                item_id = -1
        return rota, item_id

    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if not parsed.path.startswith("/api/"):
            self.servir_arquivo_estatico(parsed.path)
            return
        if not self._validar_origem_local_api():
            return

        rota, item_id = self.parsear_rota_api()
        path_limpo = parsed.path.rstrip("/")
        try:
            if path_limpo == "/api/sync/stream":
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-cache")
                self.send_header("Connection", "keep-alive")
                self.end_headers()
                fila_cliente = CANAL_SSE.inscrever()
                try:
                    self.wfile.write(b": connected\n\n")
                    self.wfile.flush()
                    while not CANAL_SSE.encerrado.is_set():
                        try:
                            evento = fila_cliente.get(timeout=15.0)
                        except queue.Empty:
                            self.wfile.write(b": keep-alive\n\n")
                            self.wfile.flush()
                            continue
                        if evento is None or CANAL_SSE.encerrado.is_set():
                            break
                        dados_sse = json.dumps(evento, ensure_ascii=False, separators=(",", ":"))
                        bloco = f"event: delta\ndata: {dados_sse}\n\n".encode("utf-8")
                        self.wfile.write(bloco)
                        self.wfile.flush()
                except (BrokenPipeError, ConnectionResetError, OSError):
                    pass
                finally:
                    CANAL_SSE.remover(fila_cliente)
                return

            if path_limpo == "/api/sync/status":
                qs = parse_qs(parsed.query)
                rev_param = qs.get("rev", [None])[0]
                try:
                    rev_conhecida = int(rev_param) if rev_param is not None else None
                except (TypeError, ValueError):
                    rev_conhecida = None
                self.enviar_json(SYNC_MANAGER.obter_status(rev_conhecida=rev_conhecida))
                return

            if path_limpo == "/api/sync/rollback-info":
                self.enviar_json(SYNC_MANAGER.info_rollback())
                return

            if rota == "saude":
                self.enviar_json({"ok": True, "banco": "sqlite", "arquivo": str(DB_PATH.name)})
                return

            if path_limpo == "/api/preferencias":
                with conectar_banco() as conn:
                    rows = conn.execute("SELECT chave, valor_json FROM preferencias").fetchall()
                    dados_prefs = {}
                    for r in rows:
                        try:
                            dados_prefs[r["chave"]] = json.loads(r["valor_json"])
                        except json.JSONDecodeError:
                            dados_prefs[r["chave"]] = r["valor_json"]
                    self.enviar_json({"ok": True, "preferencias": dados_prefs})
                return

            if rota == "tudo":
                with conectar_banco() as conn:
                    self.enviar_json({
                        "fios": listar_colecao(conn, "fios"),
                        "itens_biblioteca": listar_colecao(conn, "itens_biblioteca"),
                        "banco_amostras": listar_colecao(conn, "banco_amostras"),
                        "projetos": listar_colecao(conn, "projetos"),
                    })
                return

            if rota in COLECOES_PERMITIDAS:
                with conectar_banco() as conn:
                    if item_id is not None:
                        if item_id < 0:
                            self.enviar_json({"erro": "ID inválido"}, HTTPStatus.BAD_REQUEST)
                            return
                        row = conn.execute(f"SELECT * FROM {rota} WHERE id = ?", (item_id,)).fetchone()
                        if not row:
                            self.enviar_json({"erro": "Registro não encontrado"}, HTTPStatus.NOT_FOUND)
                            return
                        self.enviar_json(linha_para_dict(rota, row))
                    else:
                        self.enviar_json(listar_colecao(conn, rota))
                return

            self.enviar_json({"erro": "Endpoint não encontrado"}, HTTPStatus.NOT_FOUND)
        except Exception as exc:
            self.enviar_json({"erro": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_POST(self) -> None:
        if not self._validar_origem_local_api():
            return
        rota, _ = self.parsear_rota_api()
        path_limpo = urlparse(self.path).path.rstrip("/")
        try:
            corpo = self.ler_json_corpo()

            # Endpoint Desktop Ubuntu: Mini-Janela Sempre no Topo (GTK3 keep_above + resize)
            if path_limpo == "/api/desktop/mini-topo":
                ativo = bool(corpo.get("ativo")) if isinstance(corpo, dict) else False
                if callable(DESKTOP_MINI_TOPO_HOOK):
                    DESKTOP_MINI_TOPO_HOOK(ativo)
                self.enviar_json({"ok": True, "ativo": ativo})
                return

            # Preferências persistidas no SQLite (imunes à troca de porta local)
            if path_limpo == "/api/preferencias":
                if not isinstance(corpo, dict):
                    self.enviar_json({"erro": "JSON inválido"}, HTTPStatus.BAD_REQUEST)
                    return
                agora = agora_iso()
                with conectar_banco() as conn:
                    if "chave" in corpo and "valor" in corpo and len(corpo) <= 2:
                        itens_pref = {str(corpo["chave"]): corpo["valor"]}
                    else:
                        itens_pref = {str(k): v for k, v in corpo.items()}
                    for chave, valor in itens_pref.items():
                        conn.execute(
                            "INSERT INTO preferencias (chave, valor_json, atualizado_em) VALUES (?, ?, ?) "
                            "ON CONFLICT(chave) DO UPDATE SET valor_json = excluded.valor_json, atualizado_em = excluded.atualizado_em",
                            (chave, json.dumps(valor, ensure_ascii=False), agora),
                        )
                    conn.commit()
                self.enviar_json({"ok": True})
                return

            # Endpoints de Sincronização Wi-Fi Local (RF01-RF06, RNF01-RNF05)
            if path_limpo == "/api/sync/iniciar":
                direcao = corpo.get("direcao", "mesclar") if isinstance(corpo, dict) else "mesclar"
                prefs_pc = corpo.get("preferencias") if isinstance(corpo, dict) else None
                extras_pc = corpo.get("extras") if isinstance(corpo, dict) else None
                pacote_cliente = corpo.get("pacote_cliente") if isinstance(corpo, dict) else None
                origem_sessao = corpo.get("origem_sessao", "sqlite") if isinstance(corpo, dict) else "sqlite"
                status_sync = SYNC_MANAGER.iniciar(
                    direcao=str(direcao),
                    preferencias_pc=prefs_pc,
                    extras_pc=extras_pc,
                    pacote_cliente=pacote_cliente,
                    origem_sessao=str(origem_sessao or "sqlite"),
                )
                self.enviar_json(status_sync)
                return

            if path_limpo == "/api/sync/substituir":
                if not isinstance(corpo, dict):
                    self.enviar_json({"erro": "JSON inválido"}, HTTPStatus.BAD_REQUEST)
                    return
                dados_novos = corpo.get("dados") if isinstance(corpo.get("dados"), dict) else corpo
                resumo_sub = substituir_todas_colecoes(dados_novos)
                with conectar_banco() as conn:
                    self.enviar_json({
                        "ok": True,
                        "resumo": resumo_sub,
                        "fios": listar_colecao(conn, "fios"),
                        "itens_biblioteca": listar_colecao(conn, "itens_biblioteca"),
                        "banco_amostras": listar_colecao(conn, "banco_amostras"),
                        "projetos": listar_colecao(conn, "projetos"),
                    })
                return

            if path_limpo == "/api/sync/direcao":
                direcao = corpo.get("direcao", "mesclar") if isinstance(corpo, dict) else "mesclar"
                self.enviar_json(SYNC_MANAGER.alterar_direcao(str(direcao)))
                return

            if path_limpo == "/api/sync/encerrar":
                self.enviar_json(SYNC_MANAGER.encerrar())
                return

            if path_limpo == "/api/sync/delta":
                delta_obj = corpo if isinstance(corpo, dict) else {}
                if delta_obj:
                    CANAL_SSE.publicar(delta_obj)
                self.enviar_json({"ok": True, "delta": delta_obj})
                return

            if path_limpo == "/api/sync/live/push":
                ok_push, msg_push, extra_push = SYNC_MANAGER.push_host_live(corpo if isinstance(corpo, dict) else None)
                if not ok_push:
                    self.enviar_json({"ok": False, "erro": msg_push}, HTTPStatus.BAD_REQUEST)
                    return
                self.enviar_json({"ok": True, "mensagem": msg_push, **(extra_push or {})})
                return

            if path_limpo == "/api/sync/rollback":
                ok, msg, extra = SYNC_MANAGER.executar_rollback()
                if not ok:
                    self.enviar_json({"ok": False, "erro": msg}, HTTPStatus.BAD_REQUEST)
                    return
                self.enviar_json({"ok": True, "mensagem": msg, **(extra or {})})
                return

            # Importação inicial em lote (migração automática do IndexedDB -> SQLite)
            if rota == "sincronizar-inicial" and isinstance(corpo, dict):
                inseridos = {}
                with conectar_banco() as conn:
                    for col in ("fios", "itens_biblioteca", "banco_amostras", "projetos"):
                        itens = corpo.get(col)
                        if not isinstance(itens, list) or not itens:
                            inseridos[col] = 0
                            continue
                        total_atual = conn.execute(f"SELECT COUNT(*) FROM {col}").fetchone()[0]
                        if total_atual > 0:
                            inseridos[col] = 0
                            continue
                        count = 0
                        for item in itens:
                            if isinstance(item, dict):
                                copia = dict(item)
                                copia.pop("id", None)
                                inserir_ou_atualizar(conn, col, copia, None)
                                count += 1
                        inseridos[col] = count
                    conn.commit()
                    self.enviar_json({
                        "ok": True,
                        "migrados": inseridos,
                        "fios": listar_colecao(conn, "fios"),
                        "itens_biblioteca": listar_colecao(conn, "itens_biblioteca"),
                        "banco_amostras": listar_colecao(conn, "banco_amostras"),
                        "projetos": listar_colecao(conn, "projetos"),
                    })
                return

            if rota in COLECOES_PERMITIDAS:
                with conectar_banco() as conn:
                    if isinstance(corpo, list):
                        salvos = [inserir_ou_atualizar(conn, rota, item, None) for item in corpo if isinstance(item, dict)]
                        conn.commit()
                        self.enviar_json(salvos, HTTPStatus.CREATED)
                    elif isinstance(corpo, dict):
                        salvo = inserir_ou_atualizar(conn, rota, corpo, None)
                        conn.commit()
                        self.enviar_json(salvo, HTTPStatus.CREATED)
                    else:
                        self.enviar_json({"erro": "JSON inválido"}, HTTPStatus.BAD_REQUEST)
                return

            self.enviar_json({"erro": "Endpoint não encontrado"}, HTTPStatus.NOT_FOUND)
        except PayloadTooLargeError as exc:
            self.enviar_json({"erro": str(exc)}, HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
        except Exception as exc:
            self.enviar_json({"erro": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_PUT(self) -> None:
        if not self._validar_origem_local_api():
            return
        rota, item_id = self.parsear_rota_api()
        if rota not in COLECOES_PERMITIDAS or item_id is None or item_id < 0:
            self.enviar_json({"erro": "Coleção ou ID inválido"}, HTTPStatus.BAD_REQUEST)
            return
        try:
            corpo = self.ler_json_corpo()
            if not isinstance(corpo, dict):
                self.enviar_json({"erro": "JSON inválido"}, HTTPStatus.BAD_REQUEST)
                return
            with conectar_banco() as conn:
                salvo = inserir_ou_atualizar(conn, rota, corpo, item_id)
                conn.commit()
            self.enviar_json(salvo)
        except PayloadTooLargeError as exc:
            self.enviar_json({"erro": str(exc)}, HTTPStatus.REQUEST_ENTITY_TOO_LARGE)
        except Exception as exc:
            self.enviar_json({"erro": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)

    def do_DELETE(self) -> None:
        if not self._validar_origem_local_api():
            return
        rota, item_id = self.parsear_rota_api()
        if rota not in COLECOES_PERMITIDAS:
            self.enviar_json({"erro": "Coleção inválida"}, HTTPStatus.BAD_REQUEST)
            return
        if item_id is not None and item_id < 0:
            self.enviar_json({"erro": "ID inválido"}, HTTPStatus.BAD_REQUEST)
            return
        if item_id is None:
            confirmacao = (self.headers.get("X-Confirm-Clear") or "").strip().lower()
            if confirmacao != "true":
                self.enviar_json(
                    {"erro": "Cabeçalho X-Confirm-Clear: true obrigatório para limpar coleção"},
                    HTTPStatus.BAD_REQUEST,
                )
                return
        try:
            with conectar_banco() as conn:
                if item_id is None:
                    conn.execute(f"DELETE FROM {rota}")
                    conn.commit()
                    self.enviar_json({"ok": True, "limpo": rota})
                else:
                    conn.execute(f"DELETE FROM {rota} WHERE id = ?", (item_id,))
                    conn.commit()
                    self.enviar_json({"ok": True, "id": item_id})
        except Exception as exc:
            self.enviar_json({"erro": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)


def main() -> None:
    inicializar_banco()
    servidor = ThreadingHTTPServer((HOST, PORT), PontoTramaHandler)
    print(f"🧶 Ponto & Trama rodando localmente em: http://{HOST}:{PORT}/")
    print(f"🗄️  Banco SQL (SQLite): {DB_PATH}")
    print("   Pressione Ctrl+C para encerrar.")
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        print("\nServidor encerrado.")
    finally:
        CANAL_SSE.encerrar_todos()
        SYNC_MANAGER.encerrar()
        servidor.server_close()


if __name__ == "__main__":
    main()
