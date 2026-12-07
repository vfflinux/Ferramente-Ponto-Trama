# Changelog — Ponto & Trama

Todas as mudanças relevantes deste projeto são documentadas neste arquivo.

## [1.2.0] - 2026-12-07

### Adicionado
- **UUID, Relógio de Lamport e Tombstones em Todas as Coleções**: colunas `uuid`, `lamport_ts` e `deleted_at` com migração segura SQLite (`ALTER TABLE` condicional + backfill de UUIDs legados) e IndexedDB v5 (`PontoETramaDB`, stores `sync_tombstones` e `backups_pre_sync`), garantindo merge por UUID, vitória determinística por `lamport_ts` mesmo com relógios dessincronizados e propagação de exclusões sem ressuscitar itens.
- **CRDT PNCounter na Sincronização LAN**: merge comutativo por `node_id` em contadores de carreiras (projetos e avulsos), preservando avanços simultâneos no `.apk` e edições de observações/materiais no `.deb`.
- **Compressão Gzip Bidirecional e Limite Unificado de 30 MB**: suporte a `Content-Encoding: gzip` e `Accept-Encoding: gzip` (> 512 B no servidor, > 2 KB no Android) em `SyncWifiHandler` e `MainActivity.java`, com teto unificado de 30 MB (`HTTP 413`) entre `backend/server.py` e `backend/sync_wifi.py`.
- **Backup Pré-Sync Simétrico (Rotação de 3 Pontos)**: rotação automática de até 3 snapshots pré-sync tanto no Ubuntu (`backup_pre_sync.json`, `.1.json`, `.2.json`) quanto no Android (`backups_pre_sync` no IndexedDB).
- **Deltas Ao Vivo Unificados**: buffer circular versionado por revisão (`rev`) em `GerenciadorSyncWifi`, encaminhando `/api/sync/delta` para a sessão ao vivo LAN e trafegando apenas deltas em `/sync/live/estado?rev=N` e `/sync/live/atualizar` (com fallback automático para snapshot se fora da janela).
- **Streaming em Disco na Ponte Android (`/__lan_resp/`) e Resiliência em Segundo Plano**: respostas LAN acima de 256 KB gravadas em `getCacheDir()` e entregues via `shouldInterceptRequest` com remoção imediata após leitura, `readTimeout` de 45s com retry exponencial curto, `FLAG_KEEP_SCREEN_ON` temporário preservando a preferência do usuário e reconexão silenciosa automática em `pt:app-resume`.
- **Detecção Inteligente de IP LAN, Porta Fixa e Segurança na Rede Local**: filtro de interfaces virtuais (`docker*`, `br-*`, `veth*`, `virbr*`, `tun*`, `tap*`, `wg*`, `tailscale*`) priorizando Wi-Fi (`wl*`) e Ethernet (`en*`/`eth*`), seletor rápido de IP na interface, porta preferencial fixa `18421` (`PONTO_TRAMA_SYNC_PORT`), autenticação via cabeçalho `X-Sync-Token` e vinculação da sessão ao primeiro IP cliente autenticado (`HTTP 403` para outros IPs).
- **Pareamento Persistente 1-Toque (UDP LAN) e Scanner QR Moderno**: anúncio/descoberta leve UDP na porta `18422` (sem expor segredos) + autenticação HMAC-SHA256 em `/sync/pareado/autenticar`, além de scanner integrado no WebView com foco contínuo, toque para refocar, troca de câmera, lanterna condicional e feedback visual sem depender do intent legado do ZXing.

## [1.1.0] - 2026-12-06

### Adicionado
- **Alerta Vermelho de Meta no Contador de Carreiras**: tokens semânticos independentes de tema (`--alerta-meta-bg`, `--alerta-meta-borda`, `--alerta-meta-texto`) com animação `@keyframes pulsar-meta-vermelho` e fallback estático de alto contraste compatível com `prefers-reduced-motion: reduce` e `:root[data-reduzir-animacoes="true"]`.
- **Sincronização Reativa Bidirecional (`/api/sync/stream` e `/api/sync/delta`)**: canal pub/sub SSE persistente com heartbeat a cada 15s, `PNCounter` para carreiras e `LWW` (Lamport) para estoque de fios por UUID.
- **Persistência de Preferências no SQLite (`/api/preferencias`)**: imune a mudança de porta local no Ubuntu Desktop (`18420+`), com restauração de geometria no modo Mini-Topo (`420×580`).
- **Suíte Nativa Zero-Dependência**: testes automatizados em `tests/` via `node --test` (JS) e `python3 -m unittest` (Python), além de `node --check` em `scripts/verificar-integridade.py`.
- **Hardening de Segurança Local e Android 15**: limite de payload JSON (20 MB / HTTP 413), validação `Host`/`Origin` contra DNS rebinding, cabeçalho `X-Confirm-Clear: true` para limpeza de coleção, `network_security_config.xml`, `setAllowFileAccess(false)`, `OnBackInvokedCallback` (Predictive Back API 33+), `LruCache` de 6 MB para assets e salvamento resiliente via arquivo temporário em disco (`getCacheDir()`).
- **Contraste Dinâmico nas Barras do Android**: cálculo de luminância relativa (`0.2126*R + 0.7152*G + 0.0722*B`) alternando ícones claros/escuros automaticamente nos 8 temas.

### Alterado
- **Modularização Progressiva**: separação de responsabilidades na Calculadora de Amostra, Aranhas do Ateliê, Lousa, Editor de Gráficos, Configurações, Gerenciador de Projetos, Inventário de Fios e Sincronização Wi-Fi (`qr_offline.py` e `sync_mobile_ui.py`), além de consolidação de tokens semânticos em `global.css` / `temas.css`.
- **Responsividade Mobile e Mini-Topo**: ajustes dedicados para `360×800`, `390×844` e `420×580`, respeitando `WindowInsets` e gavetas retráteis na Lousa e Editor de Gráficos.
- **Higiene de Empacotamento**: arquivamento de experimentos órfãos em `archive/experimentos/` e bloqueio estrito de `.db`, `.keystore`, `backup_pre_sync.json` e `__pycache__` nos builds `.deb` e `.apk`.

## [1.0.4] - 2026-11-28

### Adicionado
- **A Lousa (Moodboard, Diagramas & Jacquard)**: canvas infinito com suporte a Pointer Events (mesa digitalizadora), notas, símbolos CYC e matriz Jacquard.
- **Ecossistema Biomecânico de Aranhas (`<canvas>` 2D IK)**: 7 espécies e 5 presas com cinemática inversa de 2 juntas, `SpiderBrain`, `UIScanner` e `DOMPhysicsBridge`.
- **Sincronização Local por QR Code / Wi-Fi**: geração offline de QR SVG, pareamento LAN RFC1918, merge por timestamp e backup pré-sync com rollback.

## [1.0.0] - 2026-10-15

### Adicionado
- Lançamento inicial multiplataforma 100% offline (Web PWA, Ubuntu `.deb` GTK3/WebKit2GTK + SQLite e Android `.apk` WebView + IndexedDB) integrando Contador de Carreiras, Precificação, Inventário de Fios, Agulhas e Acessórios, Calculadora/Banco de Amostras, Leitor/Tradutor de Receitas, Editor de Gráficos e Tabelas de Conversão.
