# 007. Registro explícito de casos de uso e rotas

- **Situação:** aceita enquanto houver uma pessoa no projeto.
- **Contexto:** cada feature acrescenta uma linha em `composition.ts`, `AppServices`, nas rotas, em `apiPaths` e em `queryKeys`.
- **Decisão:** manter o registro explícito: tudo à vista num lugar e conferido pelo compilador.
- **Consequências:** esses arquivos mudam a cada feature. Com uma segunda pessoa, reavaliar um registro por área (`registerX`), para os conflitos de merge não virarem rotina.
