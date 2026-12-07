---
name: release-sync
description: >-
  Validação pré-build e empacotamento sincronizado de .deb (Ubuntu) e .apk (Android) com saída filtrada no Ponto & Trama.
  Use ao finalizar um ciclo de correções/features ou preparar uma nova versão/release.
  Não use durante desenvolvimento iterativo de código ou ajustes intermediários.
---

# Skill: release-sync (Ponto & Trama)

## Fluxo Operacional

1. **Conferir versão única**: ler o arquivo `VERSION` na raiz do projeto.
2. **Auditoria de integridade**: executar `python3 scripts/verificar-integridade.py | tail -n 20`. Se falhar, abortar imediatamente e reportar apenas as linhas de erro.
3. **Compilar pacote Ubuntu (`.deb`)**: executar `./desktop/build-deb.sh | tail -n 20`.
4. **Compilar pacote Android (`.apk`)**: executar `./mobile/build-apk.sh | tail -n 20`.
5. **Validar artefatos gerados**: conferir existência e tamanho final (`ls -lh dist/*.deb mobile/*.apk`), garantindo que nenhum arquivo sensível (`*.keystore`, `*.db`) entrou no empacotamento.
6. **Emitir checklist final** de `PASS`/`FAIL`.

## Restrições

- Proibido imprimir logs completos de `aapt2`, `javac`, `d8`, `dpkg-deb` ou minificador — usar sempre `| tail -n 20`.
- Proibido continuar o build se `verificar-integridade.py` retornar erro.
- Proibido editar código-fonte dentro desta skill; em caso de falha, reportar erro e acionar `bug-triage`.

## Saída Obrigatória

- **Versão:** `[VERSION]`
- **Integridade:** `[PASS/FAIL]`
- **Build .deb:** `[PASS/FAIL] ([tamanho])`
- **Build .apk:** `[PASS/FAIL] ([tamanho])`
