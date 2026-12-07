# STATUS

## Feito
- Fase 1 (v1.2.0): UUID, Lamport e tombstones em todas as coleções (`schema.sql`, `server.py`, `sync_wifi.py`, `database.js` v5), PNCounter comutativo na LAN (`sync-reativo.js`, `contador-carreiras.js`, `projetos-workspace.js`), Gzip bidirecional + limite unificado 30 MB e rotação de 3 backups pré-sync (PC e IndexedDB Android).
- Fase 2 (v1.2.0): buffer circular de deltas ao vivo (`/api/sync/delta` → `/sync/live/estado?rev=N`), streaming em disco `/__lan_resp/` (> 256 KB) + timeout 45s + retry no `MainActivity.java`, `FLAG_KEEP_SCREEN_ON` temporário, auto-reconexão em `pt:app-resume`, filtro físico de IP LAN + porta preferencial `18421`, `X-Sync-Token` e IP-binding `403`.
- Fase 3 (v1.2.0): descoberta UDP LAN (`18422`) + reconexão 1-toque HMAC-SHA256 (`/sync/pareado/autenticar`) e scanner QR integrado com foco contínuo, troca de câmera e lanterna sem ZXing.
- Testes e builds: `test_sync_wifi.py` + `sync-reativo.test.js` (100% verdes), `verificar-integridade.py` OK, `.deb` e `.apk` v1.2.0 sincronizados.

## Decisões
- Mantida 100% retrocompatibilidade com bancos/backups `.json` da v1.1.0 via fallback por chave natural e migração SQLite `ALTER TABLE` + backfill de UUIDs antes do `schema.sql`.
- Anúncio UDP transmite apenas `instance_id`, `nome_host` e `porta` (segredos nunca trafegam em broadcast).

## Próximo Passo
- Validar em aparelho Android físico + Ubuntu na mesma rede Wi-Fi: 1º pareamento QR, reconexão 1-toque, foco/troca de câmera e transferência com fotos > 256 KB.
