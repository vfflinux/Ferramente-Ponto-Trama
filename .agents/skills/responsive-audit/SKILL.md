---
name: responsive-audit
description: >-
  Auditoria cirúrgica de responsividade CSS nos 3 viewports críticos do Ponto & Trama (360x800, 390x844 no .apk e 420x580 no Mini-Topo .deb).
  Use sempre que alterar HTML/CSS de qualquer uma das 13 ferramentas, frontend/styles/base/mobile.css ou modais/barras de ferramentas.
  Não use para alterações exclusivas de backend Python, banco de dados ou lógica JS pura sem impacto de layout.
---

# Skill: responsive-audit (Ponto & Trama)

## Fluxo Operacional

1. **Leitura restrita**: abrir exclusivamente `frontend/styles/modules/<modulo>.css` e os trechos pertinentes de `frontend/styles/base/mobile.css`.
2. **Aplicar checklist de 5 pontos** para `360x800`, `390x844` (.apk) e `420x580` (.deb Mini-Topo):
   - **Larguras fixas**: nenhuma largura fixa em `px` sem `max-width: 100%` ou `min(100%, ...)`.
   - **Overflow horizontal**: zero vazamento horizontal (`overflow-x: hidden` controlado no container raiz e grids colapsando para 1 coluna abaixo de `768px`).
   - **Alvos de toque (Android)**: botões, abas, seletores e controles de contador com área mínima de `44x44px`.
   - **Áreas seguras (WindowInsets)**: respeito a `env(safe-area-inset-top)` e `env(safe-area-inset-bottom)` sem sobreposição de barras inferiores ou teclado virtual.
   - **Área útil em Canvas (Lousa / Editor de Gráficos)**: barras secundárias recolhidas em gavetas/popovers retráteis no mobile.
3. **Correção mínima** (se autorizada): aplicar via patch/diff sem tocar no layout desktop largo (`>= 1024px`).
4. **Emitir parecer enxuto**: listar apenas falhas (`arquivo:linha` + correção curta) ou confirmar `PASS`.

## Restrições

- Proibido ler CSS das outras 12 ferramentas não relacionadas à tarefa.
- Proibido alterar regras de desktop largo (`>= 1024px`) ou os 8 temas de `temas.css`.

## Saída Obrigatória

- **Viewports:** `360x800 [PASS/FAIL] | 390x844 [PASS/FAIL] | 420x580 [PASS/FAIL]`
- **Ajustes necessários:** [lista seca com `arquivo:linha` ou "Nenhum"]
