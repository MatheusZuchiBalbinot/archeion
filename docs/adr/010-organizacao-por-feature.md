# 010. O web organizado por feature

- **Situação:** aceita.
- **Contexto:** uma parte do produto se espalhava por `pages/`, `components/`, `api/` e `domain/`, e todo componente tinha uma pasta, mesmo sozinho.
- **Decisão:** `features/<feature>/` junta páginas, componentes, hooks, cliente da API e `domain/`; `app/` é a moldura; `components/ui`, os primitivos. Feature usa feature sem ciclo e nunca `app/`; nada compartilhado usa feature. Pasta só para arquivo com satélites, em camelCase, até 15 entradas (menos a raiz `features/`).
- **Consequências:** mexer numa parte do produto é mexer numa pasta; `features/items` é a base, abaixo das outras; `.oxlintrc.json` e `architecture.spec.ts` seguram as regras.
