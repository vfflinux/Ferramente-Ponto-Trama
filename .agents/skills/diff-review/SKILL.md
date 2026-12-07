---
name: diff-review
description: >-
  Auditoria cirúrgica de diff focada exclusivamente em riscos reais e defeitos no Ponto & Trama (lógica, casos de borda UTF-8, segurança e performance/mobile).
  Use antes de commit, PR, merge ou ao encerrar codificação com surgical-coder.
  Não use para auditoria arquitetural do repositório inteiro ou explicação didática de código antigo.
---

# Skill: diff-review (Ponto & Trama)

## Fluxo Operacional

1. **Ler diff pontual**: executar `git diff --staged` (ou `git diff` / `git diff main..HEAD`) ignorando artefatos gerados, cópias minificadas em `mobile/android/assets/frontend/`, `dist/` e binários.
2. **Contextualização sob demanda**: abrir arquivos originais apenas se contexto de símbolos for opaco (janela máxima de ±20 linhas).
3. **Avaliar checklist fixo de 4 pilares**:
   - **Bugs lógicos**: condições invertidas, loops infinitos, estados inconsistentes, valores assíncronos não aguardados.
   - **Casos de borda**: `null`, `undefined`, listas/strings vazias, divisão por zero, limites numéricos, encoding UTF-8 (mojibake).
   - **Segurança**: exposição de `*.keystore`/`*.db`, injeção de HTML/SQL, falta de validação de entrada, permissões quebradas.
   - **Performance e recursos**: operações pesadas dentro de loops/`requestAnimationFrame`, vazamento de listeners, re-renderizações desnecessárias no Android.
4. **Triagem de severidade**: filtrar apenas itens **CRÍTICO** ou **IMPORTANTE**. Descartar estilo.
5. **Emissão do parecer**: listar apontamentos ou emitir aprovação padrão de 1 linha.

## Restrições

- Proibido tecer elogios, contextualizar intenções ou resumir arquivos.
- Proibido apontamentos de formatação/estilo.
- Apresentar correções em blocos de no máximo 5 linhas.
- Se não houver falhas críticas/importantes, responder apenas a linha de aprovação.

## Saída Obrigatória

Para cada achado:
- `[CRÍTICO | IMPORTANTE]` `arquivo:linha` — **Problema:** [frase direta] — **Correção:** [snippet/ação]

Caso não haja pendências:
- `Aprovado: nenhum risco crítico ou importante encontrado no diff.`
