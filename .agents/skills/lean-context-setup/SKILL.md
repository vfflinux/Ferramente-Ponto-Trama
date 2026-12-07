---
name: lean-context-setup
description: >-
  Configura mapa enxuto com contratos (PROJECT_MAP.md), bloqueio de arquivos ruidosos/sensíveis (.antigravityignore) e delegação de checagens locais no Ponto & Trama.
  Use no início de projeto, primeiro acesso ao repositório ou mudança estrutural de pastas/stack/contratos.
  Não use durante correção de bugs pontuais, escrita cotidiana de features ou revisões de código.
---

# Skill: lean-context-setup (Ponto & Trama)

## Fluxo Operacional

1. **Reconhecimento leve**: listar diretórios até nível 2 (ignorando `.git`, `dist`, caches e assets gerados).
2. **Bloqueio de ruído**: auditar/criar `.antigravityignore` (e revisar `.gitignore`) garantindo exclusão sem apagar regras existentes:
   - **Específicos Ponto & Trama**: `backend/database/.app-webview-data/`, `mobile/android/assets/frontend/`, `mobile/android/build/`, `*.apk`, `*.apk.idsig`, `*.deb`, `*.db`, `*.db-shm`, `*.db-wal`, `*.keystore`, `*.jks`, `dist/`
   - **Gerais**: `node_modules/`, `.venv/`, `vendor/`, `build/`, `coverage/`, `*.log`, `*.png`, `*.jpg`, `*.jpeg`, `*.webp`, `*.gif`, `*.pdf`, `*.zip`, `*.min.js`, `*.min.css`
3. **Delegação local**: definir `python3 scripts/verificar-integridade.py` como comando único de pré-checagem local.
4. **Criar/Atualizar `PROJECT_MAP.md`** na raiz (teto rígido de 60 linhas) contendo:
   - Stack e versões principais (HTML5/CSS3/JS ES6+ Vanilla, Python 3/GTK 3/WebKit2GTK/SQLite, Android WebView Java/IndexedDB v4)
   - Comandos (`./PontoETrama`, `python3 scripts/verificar-integridade.py`, `node --test`, `./desktop/build-deb.sh`, `./mobile/build-apk.sh`)
   - Estrutura de pastas (máx. 2 níveis, 1 linha por pasta)
   - Pontos de entrada (`frontend/index.html`, `desktop/app.py`, `MainActivity.java`, `VERSION`)
   - **Contratos** (máx. 10 linhas: eventos globais como `WORKSPACE_RESET`, rotas de `backend/server.py`, tabelas SQLite, IndexedDB v4 e viewports obrigatórios `360x800`, `390x844`, `420x580`)
   - Regra de delegação local no rodapé
5. **Validar setup**: testar `python3 scripts/verificar-integridade.py | tail -n 30`.

## Restrições

- `PROJECT_MAP.md` NÃO pode ultrapassar 60 linhas.
- Proibido ler código-fonte interno completo, caches WebView, cópias minificadas ou binários.
- Proibido instalar pacotes sem aprovação explícita.
- Sem texto introdutório ou explicações didáticas na resposta final.

## Saída Obrigatória

- **Arquivos:** `PROJECT_MAP.md` ([N] linhas), `.antigravityignore` ([status])
- **Check local:** `python3 scripts/verificar-integridade.py` -> [OK | Requer configuração]
- **Ações pendentes:** [lista curta ou "Nenhuma"]
