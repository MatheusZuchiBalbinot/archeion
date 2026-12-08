# 011. Um fluxo transacional só: a unidade de trabalho do dono

- **Situação:** aceita (05/11/2026). Complementa o 002 (o banco arbitra a concorrência).
- **Contexto:** dois desenhos conviviam para um fluxo com transação: `runExclusive` com a decisão no caso
  de uso (nós, lixeira, links de compartilhamento e de envio) e o fluxo inteiro num método do repositório
  (upload, versões, regras, coleções, álbum, notas). Os repositórios avisavam falha de cinco jeitos
  (`null`, `boolean`, string, `{ status }` e erro de domínio lançado), travavam quatro coisas diferentes
  (dono, coleção, nó, nada) e a linha de auditoria saía depois do commit, fora da transação.
- **Decisão:**
  1. Um fluxo com mais de uma escrita, ou que confere um limite, roda em `runExclusive(ownerId, work)` do
     repositório da área. A transação trava a linha do dono (`lockOwner`) antes de qualquer outra.
  2. A porta transacional expõe leituras e escritas pequenas; achar, conferir, escolher o nome e recusar
     são do caso de uso.
  3. Um limite se confere no mesmo comando que grava quando dá (`UPDATE` condicional,
     `insert ... select`); senão, por contagem sob a trava do dono. Nunca contagem sem trava.
  4. O repositório não lança erro de domínio: devolve uma união discriminada (`{ status: 'limitReached' }`),
     e o caso de uso a traduz. `null` só para a leitura simples que não achou.
  5. A linha de auditoria entra pela porta transacional (`audit`), na mesma transação da mudança. O
     histórico (`node_events`) e os eventos de produto saem depois do commit, em melhor esforço.
     Substituído pelo 019: o histórico sai do evento de domínio na mesma transação, e os eventos de
     produto viram entregas do worker.
- **Consequências:** uma regra nova tem lugar certo; a trilha de segurança nunca fica sem a linha de uma
  mudança feita. A migração vai por área; o SQL que reserva e confere continua no adaptador, como o 002
  pede.
- **Revisão (15/11/2026):** o item 4 vale para todo adaptador novo: `infrastructure/database/domainErrors.spec.ts` recusa um adaptador que importe `domain/errors` fora da linha de base. A linha de base lista os que ainda lançam (`accountUsage.ts`, `drizzleCollectionRepository.ts`, `drizzleRuleRepository.ts`, `drizzleUploadRepository.ts`, `nodeRows.ts`; a cópia saiu dela ao virar casos de uso sobre portas estreitas) e só diminui: uma feature numa dessas áreas leva a decisão para o caso de uso e tira o arquivo da lista. O pool (`database.ts`) fica de fora, porque traduz uma conexão que não veio em `ServerBusyError`, sem regra do drive. Se os limites de `accountUsage.ts` ficarem no SQL por arbitragem (ADR 002), a exceção entra aqui.
