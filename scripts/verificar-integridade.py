#!/usr/bin/env python3
"""
Ponto & Trama — Verificador Automatizado de Integridade Pré-Build
Valida:
1. Compilação Python de backend/server.py e desktop/app.py
2. Existência de todos os assets referenciados em frontend/index.html e frontend/sw.js
3. Balanceamento léxico e presença dos módulos principais
"""

from __future__ import annotations

import py_compile
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FRONTEND = ROOT / "frontend"


def verificar_python() -> None:
    for rel in (
        "backend/server.py",
        "backend/sync_wifi.py",
        "backend/qr_offline.py",
        "backend/sync_mobile_ui.py",
        "desktop/app.py",
        "desktop/instalador-gui.py",
    ):
        p = ROOT / rel
        if p.exists():
            py_compile.compile(str(p), doraise=True)


def verificar_referencias_html_sw() -> None:
    html = (FRONTEND / "index.html").read_text(encoding="utf-8")
    refs = re.findall(r'(?:href|src)="([^"#?]+)', html)
    for ref in refs:
        if ref.startswith(("http:", "https:", "data:")):
            continue
        alvo = FRONTEND / ref
        assert alvo.exists(), f"Asset referenciado em index.html não existe: {ref}"

    sw = (FRONTEND / "sw.js").read_text(encoding="utf-8")
    for m in re.findall(r'"\.\/([^"]+)"', sw):
        alvo = FRONTEND / m
        assert alvo.exists(), f"Asset referenciado em sw.js não existe: {m}"


def verificar_modulos() -> None:
    obrigatorios = {
        "frontend/src/core/aranhas-cinematica-ik.js": ["AranhasCinematicaIK", "atualizarBiomecanicaAranha", "renderizarFrame"],
        "frontend/src/world/UIScanner.js": ["UIScanner", "resolveSolidObstacleStep", "getEscapePointFromHotZone", "webGaps"],
        "frontend/src/world/DOMPhysicsBridge.js": ["DOMPhysicsBridge", "startTensionBridge", "triggerHeavyShove", "triggerHopRecoil", "startSilkVeilDrape", "updateCourtshipStage", "triggerThreatShockwave"],
        "frontend/src/ai/MicroActionController.js": ["MicroActionController", "getActionPenalty", "nextParametricGesture", "nextWanderSegment"],
        "frontend/src/ai/SpiderBrain.js": ["SpiderBrain", "SPECIES_ECOLOGY", "LEAVE_HOTZONE", "decidePause"],
        "frontend/src/core/aranhas-atelie.js": ["AranhasAtelie", "AranhasCinematicaIK", "SpiderBrain", "MicroActionController", "DOMPhysicsBridge", "avaliacao_ameaca", "esgrima_patas"],
        "frontend/src/core/historico-acoes.js": ["HistoricoAcoes", "gerarFichaOrcamentoPDF", "alternarMiniJanelaTopo", "abrirModalSnapshots"],
        "frontend/src/core/input-cursor.js": ["InputCursorPT", "normalizarEventoPonteiro", "obterEventosCoalescidos", "definirContextoCanvas", "notificarDispositivoNativo"],
        "frontend/src/modules/contador-carreiras.js": ["calcularTextoRitmoETA", "btn-contador-mini-topo"],
        "frontend/src/modules/leitor-receitas.js": ["abrirModalConferenciaEstoque", "btn-conferir-estoque-receita"],
        "frontend/src/modules/home.js": ["home-bancada-receita-preview", "btn-home-hero-ficha-pdf", "btn-home-sync-qr"],
        "frontend/src/modules/projetos-workspace.js": ["ProjetosWorkspace", "btn-ws-ficha-pdf", "renderizarWorkspace"],
        "frontend/src/modules/gerenciador-projetos.js": ["GerenciadorProjetos", "salvarSnapshotAutomatico"],
        "frontend/src/core/qr-sync.js": ["QRSyncPT", "gerarQrSvg", "lerQrDeFonte", "requisitarHttpLan", "interpretarLinkOuQrSync"],
        "frontend/src/modules/configuracoes-sync-backup.js": ["ConfiguracoesSyncBackup", "abrirModalSyncWifi", "processarQrCodeLido", "iniciarCameraScanner", "coletarExtrasFerramentasLocais"],
        "frontend/src/modules/configuracoes.js": ["Configuracoes", "abrirModalSyncWifi", "aplicarPreferenciasIniciais"],
        "frontend/src/modules/calculos-amostra.js": ["CalculosAmostra", "calcularEstimativaConsumoFio", "calcularDistribuicaoUniforme"],
        "frontend/src/modules/amostra-exportacao.js": ["AmostraExportacao", "gerarTextoResumoResultado", "copiarTextoParaClipboard"],
        "frontend/src/modules/amostra-ui.js": ["CalculadoraAmostra", "calcularTensaodoPonto", "obterDadosAmostraAtual"],
    }
    for rel, tokens in obrigatorios.items():
        p = ROOT / rel
        assert p.exists(), f"Módulo ausente: {rel}"
        conteudo = p.read_text(encoding="utf-8")
        for tok in tokens:
            assert tok in conteudo, f"Token '{tok}' ausente em {rel}"


def verificar_encoding_mojibake() -> None:
    padrao = re.compile(r"ð[\x9fŸ]|[\x80-\x9f]|Ã§|Ã£|Ã©|Ã¡|Ã³|Ãº|Ãª|Ã´|Ã¢|Ãµ|â€”|â€“|âœ|Â\xa0|\ufffd")
    exts = {".md", ".py", ".js", ".css", ".html", ".json", ".sh", ".xml", ".sql"}
    ignorar = {".git", ".app-webview-data", "__pycache__", "dist"}
    for p in sorted(ROOT.rglob("*")):
        if any(part in ignorar for part in p.parts):
            continue
        if "mobile/android/assets/frontend" in p.as_posix():
            continue
        if p.name == "verificar-integridade.py":
            continue
        if p.is_file() and p.suffix in exts:
            raw = p.read_bytes()
            assert not raw.startswith(b"\xef\xbb\xbf"), f"BOM UTF-8 detectado em {p.relative_to(ROOT)}"
            txt = raw.decode("utf-8")
            m = padrao.search(txt)
            assert m is None, f"Mojibake '{m.group(0)}' detectado em {p.relative_to(ROOT)}"


def verificar_versao_unica() -> None:
    version_file = ROOT / "VERSION"
    assert version_file.exists(), "Arquivo VERSION ausente na raiz do projeto"
    versao = version_file.read_text(encoding="utf-8").strip()
    assert re.fullmatch(r"\d+\.\d+\.\d+", versao), f"Formato inválido em VERSION: {versao}"

    sw = (FRONTEND / "sw.js").read_text(encoding="utf-8")
    assert f'APP_VERSAO = "{versao}"' in sw, f"Divergência de versão em frontend/sw.js (esperado {versao})"

    manifest = (ROOT / "mobile/android/AndroidManifest.xml").read_text(encoding="utf-8")
    assert f'android:versionName="{versao}"' in manifest, f"Divergência de versão em AndroidManifest.xml (esperado {versao})"

    html = (FRONTEND / "index.html").read_text(encoding="utf-8")
    assert f'<strong id="cfg-versao-app">{versao}</strong>' in html, f"Divergência de versão em frontend/index.html (esperado {versao})"

    readme = (ROOT / "README.md").read_text(encoding="utf-8")
    assert f"ponto-e-trama_{versao}_all.deb" in readme and f"v{versao}" in readme, f"Divergência de versão em README.md (esperado {versao})"

    mobile_readme = (ROOT / "mobile/README.md").read_text(encoding="utf-8")
    assert versao in mobile_readme and "1.0.4" not in mobile_readme, f"Divergência de versão em mobile/README.md (esperado {versao})"


def verificar_higiene_empacotamento() -> None:
    areas = [FRONTEND, ROOT / "mobile/android/assets/frontend"]
    for area in areas:
        if not area.exists():
            continue
        for p in area.rglob("*"):
            if p.name == "__pycache__" or "__pycache__" in p.parts:
                raise AssertionError(f"Diretório __pycache__ encontrado na área empacotada: {p.relative_to(ROOT)}")
            if p.is_file() and (
                p.suffix in (".db", ".keystore", ".db-wal", ".db-shm", ".pyc")
                or p.name.startswith("backup_pre_sync")
                or p.name == "sync_pair_config.json"
            ):
                raise AssertionError(f"Arquivo sensível encontrado na área empacotada: {p.relative_to(ROOT)}")


def verificar_contraste_wcag_temas() -> None:
    def hex_rgb(h: str) -> tuple[int, int, int]:
        h = h.lstrip("#")
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)

    def luminancia(rgb: tuple[int, int, int]) -> float:
        def ch(v: int) -> float:
            c = v / 255.0
            return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4
        return 0.2126 * ch(rgb[0]) + 0.7152 * ch(rgb[1]) + 0.0722 * ch(rgb[2])

    def razao(h1: str, h2: str) -> float:
        l1, l2 = sorted((luminancia(hex_rgb(h1)), luminancia(hex_rgb(h2))), reverse=True)
        return (l1 + 0.05) / (l2 + 0.05)

    css = (FRONTEND / "styles/base/temas.css").read_text(encoding="utf-8")
    blocos_validados = 0
    for m in re.finditer(r'(:root\[data-tema="[^"]+"\][^{]*)\{([^}]+)\}', css):
        sel, body = m.group(1).strip(), m.group(2)
        vars_ = dict(re.findall(r"(--cor-[a-z-]+)\s*:\s*(#[0-9a-fA-F]{3,6})", body))
        if "--cor-texto-principal" in vars_ and "--cor-fundo-principal" in vars_:
            blocos_validados += 1
            r = razao(vars_["--cor-texto-principal"], vars_["--cor-fundo-principal"])
            assert r >= 4.5, f"Contraste WCAG AA reprovado ({r:.2f}:1 < 4.5:1) em {sel}"
    assert blocos_validados > 0, "Nenhum bloco de tema encontrado em frontend/styles/base/temas.css"


def verificar_sintaxe_js() -> None:
    node_bin = shutil.which("node")
    if not node_bin and Path("/snap/bin/node").exists():
        node_bin = "/snap/bin/node"
    if not node_bin:
        return
    try:
        probe = subprocess.run([node_bin, "-v"], capture_output=True, text=True, timeout=5)
        if probe.returncode != 0:
            return
    except OSError:
        return
    alvos = [FRONTEND / "sw.js", *sorted((FRONTEND / "src").rglob("*.js"))]
    for js_file in alvos:
        if not js_file.is_file():
            continue
        res = subprocess.run(
            [node_bin, "--check", str(js_file)],
            capture_output=True,
            text=True,
        )
        if res.returncode != 0:
            detalhe = (res.stderr or res.stdout).strip()
            raise AssertionError(f"Erro de sintaxe JS em {js_file.relative_to(ROOT)}:\n{detalhe}")


def main() -> int:
    verificar_python()
    verificar_sintaxe_js()
    verificar_referencias_html_sw()
    verificar_modulos()
    verificar_encoding_mojibake()
    verificar_versao_unica()
    verificar_higiene_empacotamento()
    verificar_contraste_wcag_temas()
    print("✅ Verificação automatizada de integridade (Python + JS + HTML + SW + Módulos + UTF-8 + VERSION + Higiene + WCAG AA) aprovada!")
    return 0


if __name__ == "__main__":
    sys.exit(main())
