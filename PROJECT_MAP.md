# PROJECT_MAP — Ponto & Trama (v1.1.0)

## Stack Real (Zero Dependências Externas)
- **Frontend Web/PWA:** HTML5 + CSS3 + JavaScript ES6+ Vanilla (`frontend/`).
- **Desktop Ubuntu (`.deb`):** Python 3 (stdlib) + GTK 3 + WebKit2GTK + SQLite (`desktop/`, `backend/`).
- **Mobile Android (`.apk`):** WebView nativo em Java (API 24–35) + IndexedDB v4 (`mobile/android/`).

## Comandos Essenciais
- Executar Desktop: `./PontoETrama`
- Validação pré-build: `python3 scripts/verificar-integridade.py`
- Testes JS / Python: `node --test tests/*.test.js` | `python3 -m unittest discover -s tests`
- Builds sincronizados: `./desktop/build-deb.sh` | `./mobile/build-apk.sh`

## Estrutura (Nível 1–2) e Pontos de Entrada
- `VERSION` — Fonte única de versão (`1.1.0`) sincronizada em Web, `.deb` e `.apk`.
- `frontend/` — SPA (`index.html`, `sw.js`, `manifest.json`), `src/` (`core/`, `modules/`, `ai/`, `world/`), `styles/` (`base/`, `layout/`, `modules/`) e `data/`.
- `backend/` — `server.py` (HTTP + API SQLite + SSE), `sync_wifi.py`, `qr_offline.py`, `sync_mobile_ui.py` e `database/schema.sql`.
- `desktop/` — `app.py` (GTK3 + WebKit2GTK + Mini-Topo `F10`), `instalador-gui.py` e `build-deb.sh`.
- `mobile/` — `build-apk.sh`, `ponto-e-trama.apk` e `android/` (`AndroidManifest.xml`, `MainActivity.java`, `res/`).
- `scripts/` — `verificar-integridade.py` e `otimizar-build.py`.
- `tests/` — Testes nativos `node --test` e `python3 -m unittest`.
- `archive/experimentos/` — Protótipos arquivados fora do empacotamento.

## Contratos
- **API Local (`backend/server.py` — Host/Origin `127.0.0.1`/`localhost`, máx. 20 MB):**
  - `GET /api/saude`, `GET /api/tudo`, `GET|POST /api/preferencias`, `POST /api/sincronizar-inicial`, `POST /api/desktop/mini-topo`.
  - CRUD: `GET|POST /api/<colecao>`, `GET|PUT|DELETE /api/<colecao>/<id>`, `DELETE /api/<colecao>` (exige `X-Confirm-Clear: true`).
  - Sync: `GET /api/sync/stream` (SSE), `POST /api/sync/delta`, `GET /api/sync/status`, `GET /api/sync/rollback-info`, `POST /api/sync/{iniciar,substituir,direcao,encerrar,rollback,live/push}`.
- **Armazenamento:** SQLite (`fios`, `itens_biblioteca`, `banco_amostras`, `projetos`, `preferencias`) e IndexedDB `PontoETramaDB` v4; fallback `ponto_trama_fallback_<store>`, preferências `ponto_trama_configuracoes_v1`, bancada `ponto_trama_projeto_ativo_v1`, sync `ponto_trama_sync_node_id` / `ponto_trama_lamport_ts`.
- **Eventos Globais DOM:** `WORKSPACE_RESET`, `pt:dados-mutados`, `pt:sync-delta`, `pt:sync-delta-aplicado`, `pt:app-pause`, `pt:app-resume`.
- **Pontes Nativas:** `window.__PONTO_TRAMA_DESKTOP__ = true` (Ubuntu) e `window.PontoETramaAndroid` (`isNativo`, `atualizarTema`, `manterTelaAcesa`, `definirCapturaVolumeContador`, `abrirUrlExterna`, `salvarArquivo`, `salvarArquivoBase64`, `temPermissaoCamera`, `solicitarPermissaoCamera`, `abrirScannerExternoSeDisponivel`, `requisitarSyncLan`).
- **Viewports Obrigatórios:** `360x800` (mobile compacto), `390x844` (mobile padrão) e `420x580` (Mini-Topo Desktop).

> Regra de delegação local: sempre rodar `python3 scripts/verificar-integridade.py` antes de qualquer empacotamento.
