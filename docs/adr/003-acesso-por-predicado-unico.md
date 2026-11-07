# 003. Acesso por um predicado único

- **Situação:** aceita (02/11/2026): `infrastructure/database/access.ts`, com o teste `access.spec.ts`.
- **Contexto:** hoje "só o dono vê" está escrito em cada consulta (cerca de 80 filtros). Compartilhar com pessoas, no roadmap, muda essa regra em todas elas.
- **Decisão:** um módulo (`infrastructure/database/access.ts`) é o único lugar que diz quem vê um item; as leituras usam o predicado dele, e um teste recusa filtro de dono fora dele. Cotas e eventos continuam por `owner_id`, que diz de quem é, não quem vê.
- **Consequências:** compartilhar com pessoas passa a mudar um módulo e as escritas de editor, não todas as leituras.
