# PROJECT_MAP — Ponto & Trama (v1.2.0)

## Stack Real (Zero Dependências Externas)
- **Frontend Web/PWA:** HTML5 + CSS3 + JavaScript ES6+ Vanilla (`frontend/`).
- **Desktop Ubuntu (`.deb`):** Python 3 (stdlib) + GTK 3 + WebKit2GTK + SQLite (`desktop/`, `backend/`).
- **Mobile Android (`.apk`):** WebView nativo em Java (API 24–35) + IndexedDB v5 (`mobile/android/`).

## Comandos Essenciais
- Executar Desktop: `./PontoETrama`
- Validação pré-build: `python3 scripts/verificar-integridade.py`
- Testes JS / Python: `node --test tests/*.test.js` | `python3 -m unittest discover -s tests`
- Builds sincronizados: `./desktop/build-deb.sh` | `./mobile/build-apk.sh`

## Estrutura (Nível 1–2) e Pontos de Entrada
- `VERSION` — Fonte única de versão (`1.2.0`) sincronizada em Web, `.deb` e `.apk`.
- `frontend/` — SPA (`index.html`, `sw.js`, `manifest.json`), `src/` (`core/`, `modules/`, `ai/`, `world/`), `styles/` (`base/`, `layout/`, `modules/`) e `data/`.
- `backend/` — `server.py` (HTTP + API SQLite + SSE), `sync_wifi.py`, `qr_offline.py`, `sync_mobile_ui.py` e `database/schema.sql`.
- `desktop/` — `app.py` (GTK3 + WebKit2GTK + Mini-Topo `F10`), `instalador-gui.py` e `build-deb.sh`.
- `mobile/` — `build-apk.sh`, `ponto-e-trama.apk` e `android/` (`AndroidManifest.xml`, `MainActivity.java`, `res/`).
- `scripts/` — `verificar-integridade.py` e `otimizar-build.py`.
- `tests/` — Testes nativos `node --test` e `python3 -m unittest`.
- `archive/experimentos/` — Protótipos arquivados fora do empacotamento.

## Contratos
- **API Local (`backend/server.py` — Host/Origin `127.0.0.1`/`localhost`, máx. 30 MB):**
  - `GET /api/saude`, `GET /api/tudo`, `GET|POST /api/preferencias`, `POST /api/sincronizar-inicial`, `POST /api/desktop/mini-topo`.
  - CRUD: `GET|POST /api/<colecao>`, `GET|PUT|DELETE /api/<colecao>/<id>` (soft-delete tombstone), `DELETE /api/<colecao>` (exige `X-Confirm-Clear: true`).
  - Sync: `GET /api/sync/stream` (SSE), `POST /api/sync/delta`, `GET /api/sync/status`, `GET /api/sync/rollback-info`, `POST /api/sync/{iniciar,ip,substituir,direcao,encerrar,rollback,live/push}`.
  - Sync LAN (`backend/sync_wifi.py` — porta preferencial `18421`, UDP discovery `18422`, Gzip bidirecional, `X-Sync-Token`, IP-binding `403`): `/sync/info`, `/sync/download`, `/sync/upload`, `/sync/live/{estado,atualizar,encerrar}`, `/sync/pareado/autenticar`.
- **Armazenamento:** SQLite (`fios`, `itens_biblioteca`, `banco_amostras`, `projetos` com `uuid`/`lamport_ts`/`deleted_at`; `preferencias`) e IndexedDB `PontoETramaDB` v5 (inclui `sync_tombstones` e `backups_pre_sync` com rotação de 3 pontos); fallback `ponto_trama_fallback_<store>`, preferências `ponto_trama_configuracoes_v1`, bancada `ponto_trama_projeto_ativo_v1`, sync `ponto_trama_sync_node_id` / `ponto_trama_lamport_ts` / `ponto_trama_pareamentos_lan_v1`.
- **Eventos Globais DOM:** `WORKSPACE_RESET`, `pt:dados-mutados`, `pt:sync-delta`, `pt:sync-delta-aplicado`, `pt:app-pause`, `pt:app-resume`.
- **Pontes Nativas:** `window.__PONTO_TRAMA_DESKTOP__ = true` (Ubuntu) e `window.PontoETramaAndroid` (`isNativo`, `atualizarTema`, `manterTelaAcesa`, `definirSyncAtivo`, `definirCapturaVolumeContador`, `abrirUrlExterna`, `salvarArquivo`, `salvarArquivoBase64`, `temPermissaoCamera`, `solicitarPermissaoCamera`, `abrirScannerExternoSeDisponivel`, `requisitarSyncLan`, `requisitarSyncLanComHeaders`, `descobrirHostsLanUdp`, rota streaming `/__lan_resp/<reqId>`).
- **Viewports Obrigatórios:** `360x800` (mobile compacto), `390x844` (mobile padrão) e `420x580` (Mini-Topo Desktop).

> Regra de delegação local: sempre rodar `python3 scripts/verificar-integridade.py` antes de qualquer empacotamento.
