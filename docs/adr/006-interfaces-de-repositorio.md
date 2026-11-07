# 006. Interfaces de repositório com uma implementação

- **Situação:** aceita.
- **Contexto:** cada repositório tem uma interface em `application` e uma implementação Drizzle; os testes usam o banco real, não dublês.
- **Decisão:** manter as interfaces. Elas são o que deixa `application` sem importar o Drizzle, regra conferida pelo lint. Não criar interface para o que não cruza camada.
- **Consequências:** uma assinatura a mais por mudança de repositório, conferida pelo compilador.
