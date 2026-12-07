---
name: bug-triage
description: >-
  Diagnóstico de causa raiz e aplicação de correção mínima com leitura estrita no Ponto & Trama.
  Use em erros de runtime, compilação/build, testes quebrados, bugs reproduzíveis ou JSON exportado pelo Modo Diagnóstico do app.
  Não use para criar novas funcionalidades, melhorias de arquitetura, otimizações sem bug definido ou revisões de código.
---

# Skill: bug-triage (Ponto & Trama)

## Fluxo Operacional

1. **Isolar sinal**: ler exclusivamente o erro (ou JSON do Modo Diagnóstico) e as top-5 linhas úteis da stack. Consultar a seção **Contratos** em `PROJECT_MAP.md` antes de procurar rotas, eventos ou tabelas em outros arquivos.
2. **Leitura cirúrgica**: abrir apenas o arquivo apontado, estritamente numa janela de ±30 linhas em torno do erro. Só expandir para outro arquivo se a causa raiz depender diretamente de uma função chamada naquele trecho.
3. **Hipótese única**: declarar exatamente 1 causa raiz provável em no máximo 2 frases. Se houver ambiguidade real entre duas hipóteses, executar 1 único comando de verificação leve antes de editar.
4. **Correção pontual**: editar apenas as linhas estritamente necessárias via `diff`/`replace`.
5. **Validação isolada**: rodar apenas o comando de reprodução específico (ex.: `node --test` ou `python3 scripts/verificar-integridade.py`).

## Restrições

- Não ler arquivos inteiros se o stack trace ou Modo Diagnóstico já aponta o arquivo/linha exata.
- Não refatorar código vizinho nem ajustar estilo.
- Proibido testes especulativos sucessivos sem reanálise.
- Proibido colar stack traces completos ou logs longos na saída.
- Máximo de 2 arquivos alterados por intervenção (se exigir mais, pausar e propor plano curto).

## Saída Obrigatória

- **Causa raiz:** [1 a 2 frases diretas]
- **Alteração:** `[arquivo:linha]` — [resumo do ajuste]
- **Validação:** `[comando]` -> [Passou / Falhou + resumo curto]
