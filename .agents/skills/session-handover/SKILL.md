---
name: session-handover
description: >-
  Consolidação do estado operacional em STATUS.md (teto de 25 linhas) para descarte de histórico longo e retomada limpa em novo chat.
  Use ao concluir marco/etapa, quando o chat ultrapassar 10-15 interações, ao perder contexto ou ao encerrar o expediente.
  Não use para tarefas triviais resolvidas em 1 ou 2 mensagens.
---

# Skill: session-handover (Ponto & Trama)

## Fluxo Operacional

1. **Auditar estado real**: executar `git status --short` para reconciliação física dos arquivos.
2. **Reescrever `STATUS.md`** na raiz contendo exatamente 3 seções: `Feito`, `Decisões` e `Próximo Passo`.
3. **Manter teto rígido**: manter o arquivo inteiro rigidamente abaixo de 25 linhas (substituindo informações obsoletas).
4. **Gerar prompt de retomada**: fornecer comando em 1 linha para reinicialização em nova thread limpa.

## Formato do `STATUS.md`

```markdown
# STATUS
## Feito
- [Item 1 — arquivo(s)]
## Decisões
- [Decisão técnica e motivo curto]
## Próximo Passo
- [Ação exata, arquivo alvo e validação esperada]
```

## Restrições

- Teto absoluto de 25 linhas no arquivo `STATUS.md`.
- Proibido migrar código, diffs, stack traces ou logs para dentro da memória condensada.
- Descartar logs de sessões passadas e detalhes especulativos não validados.

## Saída Obrigatória

- Confirmação de escrita do `STATUS.md`.
- **Prompt de Retomada:** `"Leia STATUS.md e execute o Próximo Passo usando a skill [NOME-DA-SKILL]."`
