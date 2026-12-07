# Ferramente-Ponto-Trama — Ponto & Trama

Aplicação multiplataforma de uso **local, sem dependência de internet** para organização profissional de artesanato em **crochê e tricô**, construída sobre uma única base compartilhada e distribuída em três versões sincronizadas: **Web (PWA)**, **App Desktop para Ubuntu (Linux)** e **App Mobile para Android**. A sincronização entre dispositivos pode usar a rede Wi-Fi local.

> **Início limpo em todas as plataformas:** ao baixar e abrir pela primeira vez (Web, Ubuntu ou Android), o **Inventário de Fios**, **Agulhas e Acessórios**, **Banco de Amostras** e **Gerenciador de Projetos** iniciam **completamente vazios (0 itens pré-cadastrados)**, prontos para você cadastrar seus próprios materiais e projetos.

---

## Downloads (Android, Linux/Ubuntu e Web)

| Plataforma | Arquivo | Tamanho | Onde baixar | Como instalar / abrir |
| :--- | :--- | :---: | :--- | :--- |
| **Android (Celular)** | `ponto-e-trama.apk` (`v1.2.0`) | `1049 KB` | [Baixar APK (`mobile/ponto-e-trama.apk`)](https://github.com/vfflinux/Ferramente-Ponto-Trama/raw/main/mobile/ponto-e-trama.apk) | Copie o `.apk` para o celular (Android 7.0 a 15+), toque no arquivo e autorize a instalação. Não depende de internet; a permissão de rede é usada para sincronização na LAN e a câmera é opcional para ler QR Codes. |
| **Linux / Ubuntu (Instalador `.deb`)** | `ponto-e-trama_1.2.0_all.deb` | `505 KB` | [Baixar `.deb` (`dist/ponto-e-trama_1.2.0_all.deb`)](https://github.com/vfflinux/Ferramente-Ponto-Trama/raw/main/dist/ponto-e-trama_1.2.0_all.deb) | Clique duas vezes no `.deb` (abre na Central de Aplicativos do Ubuntu) ou instale via `sudo apt install ./dist/ponto-e-trama_1.2.0_all.deb`. |
| **Linux / Ubuntu (Atalho gráfico)** | `Ponto & Trama.desktop` / `Instalar Ponto & Trama.desktop` | — | Pasta [`dist/`](dist/) | Clique com o botão direito → *Permitir iniciar* e dê duplo clique para abrir o app (`PontoETrama`) ou o instalador gráfico GTK (`desktop/instalador-gui.py`). |
| **Web (Navegador / PWA)** | `frontend/index.html` | — | [`frontend/index.html`](frontend/index.html) | Abra `index.html` no navegador ou sirva `frontend/` em `localhost`/HTTPS para instalar como PWA. Os dados ficam no IndexedDB e o Service Worker mantém o app disponível offline. |

---

## Histórico de Versões

Consulte [`CHANGELOG.md`](CHANGELOG.md) para a linha do tempo detalhada de novidades, correções e melhorias da versão `v1.2.0` e anteriores.

---

## Facilitadores Profissionais do Ateliê

- **Desfazer / Refazer Global (`Ctrl + Z` / `Ctrl + Y`) + Toast Interativo (`frontend/src/core/historico-acoes.js`):** qualquer contador zerado ou projeto removido exibe um toast flutuante com botão **`↩ Desfazer (Ctrl+Z)`** para reversão imediata.
- **Snapshots Automáticos Locais (Backup Rotativo — 5 Pontos de Restauração):** salva automaticamente os últimos 5 pontos de restauração locais antes de exclusões ou baixas de estoque (acessível via `Ctrl + K` → *Snapshots Automáticos* para criar pontos manuais ou restaurar em 1 clique).
- **Drag & Drop Universal na Janela:** arraste e solte qualquer arquivo diretamente sobre o aplicativo:
  - **Receitas (`.txt` / `.md`):** abrem automaticamente no **Leitor Interativo estilo Ribblr**.
  - **Fotos ou PDFs (`.png`, `.jpg`, `.webp`, `.pdf`):** abrem diretamente no **Visualizador com Régua "Onde parei"**.
  - **Backup (`.json`):** cria um snapshot de segurança e restaura os dados imediatamente.
- **Exportador de Ficha Técnica & Orçamento em PDF Limpo (`📄 Ficha PDF`):** disponível na **Home**, no **Workspace do Projeto** e na **Calculadora de Precificação**, gerando uma folha editorial pronta para imprimir ou salvar em PDF e enviar no WhatsApp para clientes.
- **Mini-Janela "Sempre no Topo" (`📌 Mini-Topo` / Atalho `F10`):** no App Desktop Ubuntu (`desktop/app.py` + `/api/desktop/mini-topo`), ativa `window.set_keep_above(True)` no GTK3, salva a geometria anterior e redimensiona para um **Mini-Contador flutuante (`420×580`)** — restaurando exatamente tamanho/estado maximizado ao desativar, ideal para tecer assistindo videoaulas ao lado.

---

## As 13 Ferramentas Integradas

> **Barra lateral enxuta, personalizável e arrastável:** em **Configurações → Aparência e Leitura**, você escolhe exatamente quais ferramentas ficam visíveis na barra lateral. As demais ficam na aba **Ferramentas**, que infla um popup conectado exibindo somente os ícones — e, com o popup aberto, basta **arrastar e soltar** ferramentas entre a barra lateral e o popup (ou reordená-las) para ativar/desativar em tempo real nas Configurações.

> **Busca Global / Paleta de Comandos (`Ctrl + K`):** disponível nas 13 ferramentas (pelo atalho `Ctrl + K` / `Cmd + K` / `/` ou pelo ícone de lupa no cabeçalho). Digite `4.5`, `Amigurumi`, `Touca bebê`, `sc2tog`, `Snapshots`, `Mini-Janela` ou o nome de um projeto/fio e salte direto para o item, dicionário, tabela de conversão ou comando rápido com 1 clique.

### 1. Início — "Bancada Aberta do Ateliê"
- **Saudação contextual** por horário (*Bom dia / Boa tarde / Boa noite*) com tipografia editorial, etiqueta de tecido costurada (*woven label*) e data formatada em `pt-BR`.
- **Hero Card "Continue de Onde Parou":** exibe automaticamente o projeto na bancada (ou o mais recente *Em andamento*), capa/ícone, tags, anel circular SVG de progresso, contador de carreiras, tempo tecido, **previsão inteligente de término (`⏳ Faltam ~...`)**, **preview clicável da linha atual da Receita (`📜 Onde parei`)** e ações diretas (**`▶ Retomar Workspace`**, **`+1 Carreira`** com sincronização imediata, **`⛶ Tela Toda`** e **`📄 Ficha PDF`**) — ou um cartão de Boas-Vindas limpo quando o ateliê inicia vazio.
- **Métricas reais, alertas discretos e atalhos:** 3 cards clicáveis (*Em andamento*, *Novelos no estoque*, *Tempo tecido*), faixa condicional de prazos próximos/fios zerados, 6 atalhos de 1 toque (incluindo *Sync QR*) e mini-cards dos projetos recentes.

### 2. Gerenciador de Projetos (Pastas / Fichários + Workspace)
- **Pastas / Fichários no Dashboard:** cards em formato de fichário com aba superior, capa ou ilustração, status colorido (*Na Fila*, *Em Andamento*, *Pausado*, *Concluído*), categorias específicas para crochê e tricô (*Amigurumi*, *Suéter / Blusa*, *Colete*, *Cachecol / Gola*, *Touca / Gorro*, *Meia*, *Manta / Xale*, *Vestuário*, *Decoração*, *Acessórios*), suporte à técnica **Crochê**, **Tricô** ou **Crochê + Tricô** (misto), menu `⋯` (*Workspace*, *Retirar*, *Editar*, *Duplicar*, *Arquivar*, *Excluir* com suporte a `Ctrl + Z`) e barra de progresso.
- **Múltiplos Fios, Múltiplos Links e Duas Agulhas:** vincule **N fios** ao projeto (do Inventário de Fios ou avulsos, em **novelos** ou **gramas**), **agulha principal e secundária** (ex.: circular 4,5 mm + 4,0 mm para barra) e **múltiplos links de tutorial** (`links_tutoriais` com rótulo opcional e abertura externa nativa no Ubuntu/Android, preservando migração automática de `link_tutorial` legado).
- **Abertura Animada + Botões `Retirar` e `Guardar Pasta`:**
  - Ao abrir uma pasta, as **7 fichas** (*Contadores*, *Receita & Notas*, *Fios & Agulha*, *Etapas*, *Amostra*, *Tempo & Preço* e *Gráfico Visual*) deslizam para formar o dossiê completo.
  - **`Retirar`** distribui todas as informações do projeto para cada ferramenta aberta (e para as demais sob demanda) e exibe a barra global **"📂 Na bancada"** no topo — qualquer alteração feita em qualquer aba é salva automaticamente na pasta ativa.
  - **`Guardar Pasta`** (na barra global, no Workspace ou no menu da pasta) consolida um **snapshot atômico** de todas as ferramentas (contadores, Lousa, Editor Gráfico, precificação, receita, amostra e UUIDs dos fios), grava no banco, libera a agulha marcada como *Em uso*, limpa as ferramentas para a bancada livre e despacha o evento `WORKSPACE_RESET`.
- **Workspace do Projeto (2 Colunas no Desktop / 3 Abas fixas no Mobile):**
  - **Execução:** múltiplos contadores integrados (`+1` / `-1`, atalhos `Espaço`, `↑`, `↓`, vibração e alarme sonoro ao atingir a meta), cronômetro de trabalho (**Play / Pause** + envio direto das horas para a Precificação), leitor/editor de receitas e botão **`📄 Ficha PDF`** no topo.
  - **Metadados:** checklist de etapas com progresso automático ou manual (`0–100%`), celebração discreta (*confetes* + badge **`🎉 Peça Finalizada!`**), ficha técnica vinculada aos inventários de fios/agulhas (com adição/remoção de múltiplos fios e links de tutorial) e galeria de progresso com lightbox.
- **Baixa Automática no Estoque ao Concluir Projeto:** ao finalizar o projeto (`100%` ou status *Concluído*), grava um snapshot automático de segurança e exibe confirmação em 1 clique para descontar do estoque os novelos/gramas de fios e aviamentos utilizados.

### 3. Receitas e Anotações (Leitor Interativo estilo Ribblr + Conferência de Estoque + Tradutor)
- **Leitor Interativo estilo *Ribblr* (Checklist + Popover de Ponto):** ao colar, digitar ou arrastar um arquivo `.txt`/`.md`, cada carreira vira uma linha interativa com **checkbox para riscar** (somando **`+1` automaticamente no Contador Principal**), barra de progresso (`%`), destaque automático do total de pontos esperados (`[24]`, `(18)`) e **siglas clicáveis de Crochê e Tricô** (`pb`, `mpa`, `pa`, `aum`, `dim`, `sc2tog`, `2jm`/`k2tog`, `2jt`/`p2tog`, `ms`/`ssk`, `md`/`sk2p`, `kfb`, `m1l`, `m1r`, `laç`/`yo`, `p.borda`...) que abrem um mini-balão explicativo na hora sem sair da receita.
- **Conferência Automática de Estoque (`🧶 Conferir Estoque`):** analisa o texto da receita em busca de gramas, metragem, TEX e nomes/cores de fios e compara instantaneamente com os novelos disponíveis no seu **Inventário de Fios**.
- **Modo PDF / Foto:** carregamento ou drag-and-drop de PDFs/imagens de gráficos com **régua móvel "Onde parei"** e zoom por pinça/duplo toque.
- **Dicionário de Abreviações (`frontend/data/dicionario-pontos.json`) & Tradutor Automático (100% Offline):** catálogo multilíngue (**PT-BR**, **US**, **UK**, **ES**) e tradutor que preserva números/repetições (`*2 sc, inc* x6 → *2 pb, aum* x6`), destaca termos traduzidos e alerta sobre ambiguidades **US vs. UK**.

### 4. Contador de Carreiras + Modo Mãos-Livres, Ritmo/ETA & "Tela Toda"
- Múltiplos contadores simultâneos (de carreiras e de pontos) com números tabulares (`tabular-nums`), cálculo automático do total de pontos, **alerta visual vermelho pulsante (`@keyframes pulsar-meta-vermelho`)** independente de tema ao atingir a meta nos modos normal, Workspace, Tela Toda e Mini-Topo (com destaque estático sob `prefers-reduced-motion: reduce` e limpeza imediata ao reduzir ou zerar), alarme sonoro offline (Web Audio API), vibração tátil no celular, reversão via **`Ctrl + Z`** ao zerar e sincronização bidirecional com o projeto na bancada, o **Leitor Interativo de Receitas** e o **Editor de Gráficos**. Ao adicionar vários contadores lado a lado no desktop, rolar o scroll do mouse para baixo desliza para a direita e rolar para cima desliza para a esquerda.
- **Modo Mãos-Livres + Previsão Inteligente de Tempo (Ritmo & ETA):**
  - Pressione **`Espaço`** ou **`Seta ↑`** (ou pedal USB/Bluetooth) para somar `+1 carreira` e **`Seta ↓`** para diminuir `-1` sem tirar as mãos da agulha.
  - Calcula automaticamente o ritmo médio da sessão e a previsão de término (`⏱️ Ritmo: 45s/carr • Previsão: ~22 min`).
  - Botão **`📌 Mini-Topo (F10)`** para destacar o contador em janela compacta sempre no topo no Ubuntu Desktop.
- **Contadores Vinculados com Lembrete de Motivo (*estilo KnitCompanion*):** configure regras como *"Avisar a cada `4` carreiras: `Fazer aumento!`"* e/ou *"Ciclo de motivo de `8` carreiras"* (`Motivo 3/8`).
- **Modo "Toque na Tela Toda":** qualquer toque na tela soma `+1` (deslizar para baixo/esquerda subtrai `−1`) com cadeado de segurança contra toque acidental no botão zerar.

### 5. Calculadora de Precificação + Exportação em PDF
- Cálculo em tempo real de linhas (em **unidades/novelos** ou **gramas**), mão de obra (com importação das horas do cronômetro do projeto), acessórios/extras e margem de lucro com controle deslizante.
- **Integração com Estoque & Orçamento PDF:** botão **Estoque** (autocomplete, cálculo de sobras e gaveta lateral de fios), botão **`🎀 Aviamentos`** e botão **`📄 Gerar PDF`** para exportar a ficha de orçamento pronta para clientes.

### 6. Inventário de Fios — Prateleira de Cores / Pantone & Planejador de Manta *(inicia vazio)*
- **Visualização em Amostras de Cor (Swatches Pantone & Cinta de Meada):** cards com faixa ampla da cor real (`cor_hex`, inferida pelo nome ou extraída da foto), acabamento estilo **cinta de meada (*yarn band*)**, alternador **`🎨 Prateleira`** / **`▦ Compacto`**, indicações separadas de **Agulha sugerida — Crochê** (`agulha_croche`) e **Agulha sugerida — Tricô** (`agulha_trico`) com preservação do campo legado `agulha`, e indicador visual de saldo (*Cheio*, *Médio*, *Acabando*, *Zerado*).
- **Upsert Estrito por UUID & Sincronização Reativa (`sync-reativo.js`):** cada fio possui `uuid TEXT UNIQUE` imutável e `lamport_ts` no SQLite/IndexedDB (evitando clonagem em edições), com propagação de deltas via SSE/BroadcastChannel, `PNCounter` (CRDT) para contadores de carreiras e resolução `LWW` (Lamport) para escalares de estoque sem reload visual.
- **Simulador de Combinação de Cores (2 a 5 fios):** teste harmonias ao vivo em **Listras**, **Granny Square (SVG concêntrico)** ou **Colunas Pantone**, com sugestão **`✨ Harmonia`**, aviso de TEX e exportação em **PNG**.
- **Gerador de Listras & Planejador de Manta (`🧣 Manta & Listras`):** escolha 2 a 6 fios, nº de carreiras e estilo (**Listras Harmônicas**, **Degradê**, **Padrão Escocês** ou **Manta da Temperatura** em `°C`), visualize em Canvas, confira o consumo estimado em gramas/novelos e envie a sequência de carreiras direto para **Receitas**.

### 7. Agulhas e Acessórios *(inicia vazio)*
- Organização em **3 zonas** (*Todas*, *Agulhas*, *Ferramentas* e *Aviamentos* + subfiltros *Crochê*, *Tricô Reto*, *Tricô Circular*, *Tapeçaria*), calculadora de custo unitário a partir do pacote, toggle **`Em Uso / Livre`** sincronizado com o projeto ativo e **auto-naming sanitizado** para agulhas quando o nome é omitido (ex.: `Agulha Crochê Alumínio 3.5mm`).

### 8. Calculadora de Amostra + Esfera & Círculo Perfeito + Aumentos/Dim.
- Modos *Por Medida Desejada* e *Adaptar Receita*, conversão **`cm ↔ pol`**, visualização proporcional da trama, fita métrica elástica, **Modo Avançado (`⚡ On/Off`)** e salvamento no Banco de Amostras (código modularizado em `calculos-amostra.js`, `amostra-ui.js` e `amostra-exportacao.js`).
- **Gerador de Esfera (Amigurumi) & Círculo Plano Perfeito (`⚪ Esfera & Círculo`):** gera a receita carreira por carreira por nº de carreiras ou diâmetro em `cm` com **aumentos escalonados** (sem quinas hexagonais no amigurumi e sem embabadar no sousplat), diagrama SVG ao vivo e envio em 1 clique para **Receitas** ou **Projeto Ativo**.
- **Calculadora de Aumentos & Diminuições Uniformes:** calcula a sequência exata da carreira para crochê ou tricô, circular ou plano.

### 9. Banco de Amostras *(inicia vazio)*
- Galeria de pontos com busca instantânea, filtros por categoria e favoritos, categorias dedicadas de **Tricô** (*Ponto Meia / Malha*, *Cordões de Tricô*, *Barra 1×1 / 2×2*, *Trança / Cabo*, *Rendido / Rendado*, *Jacquard / Fair Isle*) e **Crochê**, visualização detalhada, duplicação e botão **`Usar na Calculadora`**.

### 10. Editor de Gráficos (Pixel Art / Tapestry / C2C + Símbolos de Crochê & Tricô)
- **Editor de Grade Manual em HTML5 Canvas (60 fps):** pincel, borracha, balde de tinta, conta-gotas, linha, retângulo, elipse, seleção, espelhamento, simetria em tempo real, Undo/Redo, zoom/pan, importação de imagens com calibração de grade, modo execução sincronizado com o Contador e **gavetas retráteis no mobile** para maximizar a área do canvas.
- **Editor de Gráfico com Símbolos (`✿ Símbolos` — Fileiras & Circular):** modo vetorial SVG com seletor de técnica (**Crochê** | **Tricô**), **14 símbolos padrão CYC de Crochê** (anel mágico, correntinha, pbx, pb, mpa, pa, pad, aumento, diminuição, leque 3pa, pipoca, picô, relevo frente/trás) e **símbolos padronizados de Tricô** (`m`, `t`, `laç`, `2jm`, `ssk`, `psf`, `p.b.`), simetria radial (`1×/4×/6×/8×/12×`), 3 modelos prontos (*Sousplat*, *Flor 6 Pétalas* e *Barrado*), legenda automática e exportação **SVG** e **PNG**.

### 11. A Lousa — Moodboard, Diagramas de Crochê/Tricô & Jacquard
- **Área de trabalho visual infinita em Canvas 2D (60 FPS):** reúna referências, imagens, notas adesivas, formas, setas e paletas de fios em uma mesma lousa, com zoom, navegação, mini-mapa e **painéis secundários recolhíveis em gaveta no mobile** para priorizar a área de desenho.
- **Precisão 1:1 entre Cursor e Traço (`screenToWorld` + `input-cursor.js`):** conversão centralizada considerando `getBoundingClientRect()`, `devicePixelRatio`, escala CSS (inclusive modos de fonte *Compacto*/*Grande*) e câmera (Pan/Zoom), com sincronização automática entre o canvas principal e a camada de traço ativo (`#lousa-canvas-ativo`), recálculo em redimensionamento/tela cheia/troca de monitor e cursor de software GPU (`translate3d` + `translate(-50%, -50%)`) sem atraso visual.
- **6 Tipos de Canetas & Sistema de Texturas Pré-Geradas (`lousa-pinceis.js`):** **Caneta Técnica (Fineliner)**, **Lápis Grafite** (granulação + espessura e opacidade sensíveis à pressão), **Marca-Texto** (ponta chanfrada semitransparente com `multiply` no tema claro), **Caneta Caligráfica / Pena** (largura variável conforme direção e pressão), **Pincel / Aquarela Suave** e **Giz / Carvão** — combináveis com texturas de traço (*Liso*, *Grafite*, *Papel Rugoso*, *Carvão*) e texturas de fundo da Lousa (*Fundo Liso*, *Papel Algodão*, *Papel Kraft*, *Trama Linho*) pré-geradas em *offscreen canvases* determinísticos sem causar lag.
- **Ferramentas de criação & grade técnica:** formas, símbolos gráficos de **Crochê** e **Tricô**, matriz para Jacquard/tapeçaria, texto e notas, importação de imagens, paleta integrada ao inventário, grade pontilhada/quadriculada/gauge, encaixe magnético, guias horizontal/vertical e desfazer/refazer.
- **Mesa Digitalizadora, Salvamento & Exportação (`mesa-digitalizadora.js`, `mesa-config-modal.js`):** estabilizador adaptativo de traço, curvas de pressão (*suave*, *linear*, *firme*), rejeição de palma, `getCoalescedEvents()`, mapeamento de botões da caneta e *Express Keys*, salvamento automático na lousa avulsa ou no projeto ativo, botão **"Limpar Tudo"** com confirmação síncrona e exportação em **PNG**, PNG transparente, **JPG**, **SVG**, **PDF** e **JSON** (com importação JSON).

### 12. Tabelas de Conversão e Medidas (`frontend/data/tabelas-conversao.json`)
- **3 Abas com Indicador Deslizante:** *Agulhas* (com seletor dedicado entre **Agulhas de Crochê** e **Agulhas de Tricô** para `mm`, `US`, `UK/Canadá` e `Letra`), *Espessura de Fios* (`CYC 0–7`, `TEX`, exemplos brasileiros) e *Medidas Padrão* (8 subcategorias de peças com dicas técnicas), conversor rápido com badge de estoque e toggle global `cm ↔ pol`.

### 13. Configurações, 8 Temas e Ecossistema Biomecânico de Aranhas (`<canvas>` 2D IK)
- **8 temas visuais harmonizados** com contraste WCAG AA/AAA: **Azul Marinho Clássico**, **Noite Profunda**, **Ateliê Claro**, **Linho & Terracota**, **Sálvia & Algodão**, **Ameixa & Veludo**, **Mel & Cacau** e **Floresta & Âmbar**.
- **Atalhos Remapeáveis (`frontend/src/modules/settings/shortcuts/shortcuts.js`):** submódulo `AtalhosConfig` para remapeamento global e contextual de teclas com detecção de conflitos, persistência JSON local e reset de fábrica.
- **Ecossistema Vivo de Aranhas do Ateliê (`frontend/src/core/aranhas-atelie.js`):**
  - **Motor Biomecânico Híbrido `<canvas>` 2D HiDPI + Cinemática Inversa (IK) de 2 Juntas:** cada uma das 8 patas realiza *foot-planting* tetrapodal real no pixel exato da tela (fêmur + tíbia/tarso articulados), com **sombra de contato física 3D** que desloca e encolhe conforme a altura real `z`, micro-física de inércia (*follow-through* elástico no abdômen), *head-tracking* em micro-trancos (*saccades*) na Papa-Moscas, oclusão de fresta nas bordas dos cards e **modo adaptativo mobile** (`<= 2` aranhas, `devicePixelRatio <= 1.5` e pausa automática ao abrir a Lousa/Editor de Gráficos ou em segundo plano).
  - **7 Espécies & 5 Presas com Locomoção Biológica Real:** *Ñanduobyeté*, *Papa-Moscas*, *Tecelã-de-Renda*, *Aranha-Caranguejo*, *Filhote Tecelão*, *Aranha Tecelã de Canto* e a lendária *Tarântula Golias (146 px)*; moscas com *saccades* de voo e caminhada após o pouso, mosquitos com voo senoidal duplo e *hovering*, baratas com rajadas curvas, lagartinhos com corrida *stop-and-go* e lagartas com ondas peristálticas.
  - **IA comportamental e interação com a interface:** `SpiderBrain` decide ações e reações; `MicroActionController` coordena gestos e deslocamentos; `UIScanner` identifica obstáculos e pontos de fuga; `DOMPhysicsBridge` conecta as interações físicas aos elementos da página.
  - **Comportamentos Etológicos Reais:** ritual completo de cortejo *Salticidae* em 5 fases e 3 desfechos reais; **disputa agonística por presa em 5 estágios** (*Modelo de Avaliação Sequencial*: convergência, avaliação em círculo, esgrima de patas dianteiras, clímax por bote de intimidação ou engalfinhamento giratório, vigilância da vencedora e fuga específica da espécie — exceto Golias); encontros interespecíficos reais (fugas distintas por espécie diante da Golias e intimidação/avaliação entre as demais); e **Tarântula Golias devorando lagarta e lagartinho pedaço por pedaço** com mastigação das quelíceras e descarte do *bolus*.
- **Sincronização entre Web, Ubuntu e Android por QR Code/Wi-Fi (`frontend/src/core/qr-sync.js`, `backend/sync_wifi.py`):**
  - Gere um QR Code no PC/Site e leia pelo scanner integrado no WebView (foco contínuo, troca de câmera, lanterna condicional e leitura de imagem, sem depender de apps externos); após o primeiro pareamento, reconecte em **1 toque** via descoberta UDP (`18422`) + autenticação HMAC-SHA256.
  - Pela rede Wi-Fi local (porta preferencial fixa `18421` para facilitar regra no UFW, filtro automático contra interfaces virtuais `docker*`/`tun*` e seletor manual de IP), transfira em qualquer direção (**PC → Celular**, **Celular → PC**) ou escolha **Mesclar** com modo **Ao Vivo** baseado em deltas incrementais (`rev`), compressão **Gzip bidirecional** e teto unificado de **30 MB**.
  - A sincronização cobre projetos, fios, agulhas/acessórios, amostras, preferências e extras das ferramentas, casando registros por **`uuid`** + relógio de **Lamport** (`lamport_ts`), propagando exclusões via **tombstones** (`deleted_at`) e somando contadores de carreira comutativamente via **`PNCounter`** (CRDT).
  - Token de sessão via cabeçalho `X-Sync-Token` com vinculação ao primeiro IP cliente autenticado (`HTTP 403` para outros IPs), rotação automática de até **3 backups pré-sincronização** tanto no Ubuntu (`backup_pre_sync*.json`) quanto no Android (IndexedDB `backups_pre_sync`) com rollback em 1 clique.

---

## Arquitetura, Performance e Verificação Automatizada

- **Persistência dual com auto-reparo (`frontend/src/core/database.js`):**
  - **App Desktop Ubuntu (`./PontoETrama` / `.deb`):** banco **SQLite** local (incluindo tabela `preferencias` e endpoint `/api/preferencias` imunes à troca de porta) servido por [`backend/server.py`](backend/server.py) + interface nativa GTK3/WebKit2GTK ([`desktop/app.py`](desktop/app.py)) com `CacheModel.WEB_BROWSER`, aceleração 2D/WebGL, downloads incrementais seguros, confirmação de câmera para QR Sync, tamanho inicial limitado a `90%` da área útil do monitor e suporte a Mini-Janela Sempre no Topo (`F10`).
  - **Versão Web (PWA) e App Android:** **IndexedDB (`v5`, com stores `sync_tombstones` e `backups_pre_sync`)** + Service Worker offline-first ([`frontend/sw.js`](frontend/sw.js)) + `MainActivity.java` com cache de assets em memória (`LruCache` 6 MB), streaming em disco (`/__lan_resp/`) para respostas LAN acima de 256 KB, Gzip + retry exponencial, `FLAG_KEEP_SCREEN_ON` temporário durante transferências/sessão ao vivo, `network_security_config.xml`, Predictive Back (API 33+), `LAYER_TYPE_HARDWARE`, `RENDERER_PRIORITY_IMPORTANT` e gerenciamento de ciclo de vida `onPause`/`onResume`, além de layout responsivo validado em `360×800`, `390×844` e `420×580`. No Android, a permissão de rede habilita somente a ponte de sincronização com a LAN; a câmera é solicitada apenas quando o leitor de QR é usado.
- **Otimização de Renderização (60+ FPS):**
  - Promoção de camada GPU restrita aos containers principais (`will-change: transform` + `contain: style`), `content-visibility: auto` nas grades/listas de cards (incluindo pastas de projeto), atualização preguiçosa (*lazy*) do Gerenciador de Projetos quando oculto, cache `public, max-age=86400` para assets estáticos no servidor local, dirty-checking nas escritas DOM/SVG, FLIP em lote sem layout thrashing ([`frontend/src/core/animations.js`](frontend/src/core/animations.js)), modo adaptativo das aranhas no mobile (`<= 2` instâncias, `dpr <= 1.5`) e pausa real do `requestAnimationFrame` em Lousa, Editor de Gráficos e background.
- **Verificação e Build Automatizados:**
  - [`scripts/verificar-integridade.py`](scripts/verificar-integridade.py): valida compilação Python, referências de assets do `index.html` / `sw.js`, integridade dos módulos JS/CSS, ausência de mojibake/BOM UTF-8, paridade com [`VERSION`](VERSION), ausência de `.db`/`.keystore` na área empacotada e contraste WCAG 2.1 AA (`>= 4.5:1`) em `temas.css` antes do empacotamento.
  - [`scripts/otimizar-build.py`](scripts/otimizar-build.py): minifica automaticamente HTML/CSS/JS (cerca de `-22%` no build validado) durante a geração do `.deb` e do `.apk`.

---

## Estrutura do Projeto

```text
Ponto&Trama/
├── VERSION                                  # Fonte única de versão (1.2.0) para Web, .deb e .apk
├── PontoETrama                              # Executável direto do App Desktop Ubuntu
├── AGENTS.md                                # Diretriz de sincronização Web <-> Ubuntu (.deb) <-> Android (.apk)
├── README.md
├── scripts/
│   ├── verificar-integridade.py             # Auditoria pré-build (Python, HTML, SW, JS/CSS, UTF-8, VERSION, Higiene, WCAG AA)
│   └── otimizar-build.py                    # Minificador de HTML/CSS/JS usado nos builds .deb e .apk
├── backend/
│   ├── server.py                            # Servidor HTTP local (gzip/ETag + SSE) + API REST SQLite endurecida
│   ├── sync_wifi.py                         # Sincronização Wi-Fi local (sessão, merge e rollback)
│   ├── qr_offline.py                        # Gerador SVG offline de QR Code (Reed-Solomon)
│   ├── sync_mobile_ui.py                    # Interface web responsiva servida no celular via LAN
│   └── database/
│       └── schema.sql                       # Esquema SQL (fios, itens_biblioteca, banco_amostras, projetos, preferencias)
├── desktop/
│   ├── app.py                               # App nativo Ubuntu (GTK 3 + WebKit2GTK + SQLite + Mini-Topo F10)
│   ├── instalador-gui.py                    # Instalador gráfico GTK para Ubuntu
│   └── build-deb.sh                         # Gera dist/ponto-e-trama_1.2.0_all.deb e lançadores .desktop
├── dist/
│   ├── ponto-e-trama_1.2.0_all.deb          # Instalador oficial Ubuntu (.deb)
│   ├── Ponto & Trama.desktop                # Lançador clicável do app
│   └── Instalar Ponto & Trama.desktop       # Lançador clicável do instalador gráfico
├── mobile/
│   ├── ponto-e-trama.apk                    # Aplicativo Android v1.2.0 (.apk)
│   ├── build-apk.sh                         # Compila (aapt2/javac/d8), alinha e assina o APK
│   ├── README.md
│   └── android/
│       ├── AndroidManifest.xml              # Câmera opcional e rede para sincronização local
│       ├── java/com/pontoetrama/app/
│       │   └── MainActivity.java            # Cache RAM de assets, Hardware Layer, WindowInsets Android 15
│       └── res/                             # Ícones adaptativos escuros (mdpi-xxxhdpi + anydpi-v26)
└── frontend/
    ├── index.html                           # SPA compartilhada entre Web, Ubuntu e Android
    ├── manifest.json                        # Manifesto PWA instalável offline
    ├── sw.js                                # Service Worker offline-first (cache v1.2.0)
    ├── assets/images/logo.png               # Logo oficial otimizada (15 KB)
    ├── data/
    │   ├── dicionario-pontos.json           # Catálogo multilíngue de pontos (PT-BR, US, UK, ES)
    │   └── tabelas-conversao.json           # Banco de agulhas, fios (CYC/TEX) e medidas padrão
    ├── styles/
    │   ├── base/                            # global.css (tabular-nums/content-visibility), mobile.css, temas.css
    │   ├── layout/                          # barra-lateral.css, busca-global.css, identidade-artesanal.css, aranhas-atelie.css
    │   └── modules/                         # CSS modularizado das 13 ferramentas + ferramentas-atelie-pro.css
    └── src/
        ├── main.js                          # Bootstrap com lazy init por ferramenta + gavetas mobile + registro SW
        ├── ai/                               # MicroActionController.js e SpiderBrain.js (IA comportamental)
        ├── core/                            # database.js, sync-reativo.js, qr-sync.js, projeto-contexto.js, historico-acoes.js, mesa-digitalizadora.js, input-cursor.js, sidebar.js, busca-global.js, aranhas-cinematica-ik.js, aranhas-render.js, aranhas-presas.js, aranhas-atelie.js, animations.js
        ├── modules/                         # JS modularizado das 13 ferramentas (lousa-pinceis/canvas/historico, mesa-config-modal, editor-graficos-canvas/paleta, projetos-workspace, fios-cores-simulador, configuracoes-sync-backup, calculos-amostra, etc.)
        └── world/                           # UIScanner.js e DOMPhysicsBridge.js (percepção e física na interface)
```

---

## Como Verificar e Recompilar os Instaladores após Alterações

```bash
# 1. Executar auditoria automatizada de integridade
python3 scripts/verificar-integridade.py

# 2. Regerar o instalador Ubuntu (.deb) e lançadores em dist/
./desktop/build-deb.sh

# 3. Regerar o APK Android em mobile/ponto-e-trama.apk
./mobile/build-apk.sh
```

Os artefatos versionados são atualizados por esses scripts. Na última geração, a verificação de integridade passou, o `.deb` teve seu conteúdo conferido e o APK teve assinatura, alinhamento e arquivos internos validados.
