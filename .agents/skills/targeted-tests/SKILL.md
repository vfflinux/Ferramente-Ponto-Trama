---
name: targeted-tests
description: >-
  Criação e execução de matriz enxuta de testes (3 a 5 casos) usando node --test (JS Vanilla, zero dependência) ou python3 -m unittest (Python).
  Use após implementar ou corrigir lógica pura (precificação, amostra, conversões, sync-reativo, utilitários de backend/server.py ou sync_wifi.py).
  Não use para alterações puramente visuais/CSS sem lógica (use responsive-audit) ou documentação.
---

# Skill: targeted-tests (Ponto & Trama)

## Fluxo Operacional

1. **Mapear alvo**: localizar ou criar arquivo de teste específico em `tests/` usando `node:test` + `node:assert/strict` (JS Vanilla) ou `unittest` (Python).
2. **Definir matriz estrita de 3 a 5 casos**:
   - 1 Caminho Feliz (Happy Path)
   - 2 Casos de Borda (nulos, vazios, zero, limites numéricos ou arredondamentos)
   - 1 Cenário de Erro Esperado
   - *(Opcional)* 1 Caso de Regressão
3. **Implementar casos isolados**: usar mocks mínimos apenas para I/O externo.
4. **Executar comando filtrado**:
   - JS: `node --test tests/<arquivo>.test.js`
   - Python: `python3 -m unittest tests/test_<arquivo>.py -q`
5. **Tratar falhas com foco**: se falhar, inspecionar estritamente a asserção divergente, corrigir e reexecutar o mesmo comando.

## Restrições

- Proibido instalar Jest, Vitest, Mocha ou dependências externas — manter 100% nativo (`node --test` / `unittest`).
- Não rodar suíte completa de testes durante desenvolvimento iterativo.
- Teto de 5 testes por unidade lógica simples.
- Testar comportamento externo observável, nunca detalhes internos de implementação.
- Omitir saídas verbose de terminal em caso de sucesso.

## Saída Obrigatória

- **Arquivo:** `tests/caminho/do/teste`
- **Casos cobertos:** [lista sintética dos 3 a 5 cenários]
- **Execução:** `Passou (N/N)` | `Falhou (1/N): [teste] — Esperado [A], obtido [B]`
