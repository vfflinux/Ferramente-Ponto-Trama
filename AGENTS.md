# Diretrizes Obrigatórias — Ponto & Trama

## Diretriz Obrigatória: Sincronização Web ↔ Ubuntu (.deb) ↔ Android (.apk)
**PARA TODA MUDANÇA FEITA NO WEB, DEVE-SE ADICIONAR E GARANTIR NO APP UBUNTU (.deb) E NO ANDROID (.apk) TAMBÉM.**

- A versão Desktop Ubuntu (`desktop/app.py`, executável `./PontoETrama`, instalador gráfico `desktop/instalador-gui.py` e pacote `dist/ponto-e-trama_<VERSION>_all.deb`) e o app Android (`mobile/android/`, `mobile/ponto-e-trama.apk`) compartilham a mesma base (`frontend/` e `backend/`) como fonte única de verdade, com versão unificada no arquivo `VERSION`.
- Sempre que uma nova funcionalidade, permissão de navegador, download/exportação, upload de arquivo, atalho de teclado, tabela SQL, ícone ou recurso visual for adicionado na versão Web:
  1. Verificar se o `WebKit2GTK` em `desktop/app.py` e o `WebView` em `mobile/android/java/com/pontoetrama/app/MainActivity.java` suportam o recurso nativamente (ex.: clipboard, downloads, diálogos de arquivo, notificações, novos endpoints no `backend/server.py`, WindowInsets).
  2. Atualizar `desktop/app.py`, `desktop/instalador-gui.py` ou `MainActivity.java` caso qualquer ajuste específico de plataforma seja necessário.
  3. Validar responsividade e ausência de overflow/cortes nos viewports obrigatórios **`360x800`** (mobile compacto), **`390x844`** (mobile padrão) e **`420x580`** (Mini-Topo Desktop) antes de cada build.
  4. Executar `python3 scripts/verificar-integridade.py` e regerar o pacote `.deb` (`./desktop/build-deb.sh`) e o APK Android (`./mobile/build-apk.sh`) sempre que mudanças forem feitas, mantendo `dist/ponto-e-trama_<VERSION>_all.deb` e `mobile/ponto-e-trama.apk` sincronizados.
  5. Manter a logo oficial (`frontend/assets/images/logo.png`) como ícone do aplicativo Ubuntu/Android e validar o carregamento após alterações.
