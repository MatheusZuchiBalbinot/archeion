# 002. O banco arbitra a concorrência

- **Situação:** aceita.
- **Contexto:** movimentos cruzados de pasta, limites de itens e bytes, cotas de IA e contagem de acessos podem correr em paralelo.
- **Decisão:** nada é lido para depois ser gravado em outra ida. Mudanças que podem colidir seguram a linha do dono (`runExclusive`, `for update`), ou conferem o limite no mesmo `UPDATE`/`insert ... on conflict` que reserva, ou contam com uma constraint única.
- **Consequências:** as regras de limite vivem no SQL dos repositórios, cobertas pelos testes HTTP contra o Postgres real. O domínio fica com funções puras; um modelo rico em memória não protegeria contra duas requisições.
