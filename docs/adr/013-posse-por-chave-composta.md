# 013. A posse vai junto em toda chave estrangeira para um item

- **Situação:** aceita (15/11/2026): o que o schema já faz, registrado antes do primeiro deploy.
- **Contexto:** cada tabela que aponta para um item do drive (`nodes`) tem o `owner_id` do dono. Uma FK só pelo id do item deixaria uma linha de um dono apontar para o item de outro, e só o código impediria. Depois do deploy, as migrações passam a ser só aditivas: trocar a forma das chaves fica caro.
- **Decisão:**
  1. Toda FK para um item leva o dono junto: `(owner_id, x) → nodes(owner_id, id)`, sobre a chave única `(owner_id, id)` de `nodes`. A própria árvore usa a mesma forma (`nodes_parent_same_owner_fk`), e uma pasta nunca guarda o item de outro dono.
  2. `ON DELETE SET NULL` fica de fora dessas chaves, porque zeraria o `owner_id` junto. A escolha é `RESTRICT` ou `CASCADE`, deliberada por tabela.
  3. Uma tabela nova que aponta para um item do dono segue a mesma forma, e entra no apagador da conta (`drizzleAccountEraser.ts`).
- **Consequências:** o banco recusa a mistura de donos, mesmo com um bug no caso de uso; o acesso (ADR 003) e o 404 (ADR 005) contam com isso. Dar acesso a outra pessoa, no roadmap, não muda de quem o item é: o estado de uma pessoa sobre um item que não é dela mora numa tabela `(user_id, node_id)` própria, não numa coluna do item.
