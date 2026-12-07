---
name: surgical-coder
description: >-
  Edição e criação modular de código via substituições parciais estritas, guiada pelos Contratos do PROJECT_MAP.md no Ponto & Trama.
  Use para demandas de escrita, novas features, ajustes de regra de negócio ou refatorações pontuais.
  Não use para diagnóstico de erro desconhecido (use bug-triage), revisão de código (use diff-review) ou auditoria de CSS (use responsive-audit).
---

# Skill: surgical-coder (Ponto & Trama)

## Fluxo Operacional

1. **Consultar Contratos primeiro**: ler a mini-seção **Contratos** em `PROJECT_MAP.md` para confirmar eventos (`WORKSPACE_RESET`), rotas (`/api/*`) e tabelas SQLite antes de abrir arquivos extras.
2. **Micro-plano prévio**: publicar plano de no máximo 3 bullets antes de qualquer mutação.
3. **Leitura sob demanda**: ler apenas assinaturas, seletores e trechos diretos do arquivo alvo.
4. **Edição parcial obrigatória**: aplicar mutações via `search/replace` ou bloco de patch (sem reescrever arquivos inteiros).
5. **Modularidade preventiva**: escrever funções novas curtas (até 30–40 linhas) em JS Vanilla / Python / Java.
6. **Verificação rápida**: validar via `python3 scripts/verificar-integridade.py | tail -n 20` ou `node --test` isolado.
7. **Entrega seca**: resumo de conclusão em 2 a 4 linhas.

## Restrições

- Proibido imprimir arquivos inteiros no chat ou repetir código já existente.
- Proibido refatorar escopos externos à demanda (não mexer em outras ferramentas já funcionais).
- Proibido adicionar dependências ou frameworks externos (manter HTML5/CSS3/JS Vanilla, Python/GTK3 e Java).
- Não inserir comentários redundantes no código (comentar apenas o *porquê*).

## Saída Obrigatória

- **Plano executado:** [1 a 3 bullets]
- **Arquivos alterados:** `[arquivo: escopo modificado]`
- **Verificação:** [Status do check estático/build/teste]
