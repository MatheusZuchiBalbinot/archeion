# 009. CSS Modules, com as folhas globais carregando antes

- **Situação:** aceita.
- **Contexto:** o build ordena o CSS por chunk e o dev pela ordem dos módulos; folhas de componente globais dependiam de uma ordem calculada no `global.css`, frágil a cada folha nova.
- **Decisão:** estilo de componente em CSS Module ao lado dele. Um padrão compartilhado também é módulo, pelo assunto (na pasta que junta quem o usa, ou em `styles/<assunto>.module.css`). Só ficam globais os tokens, os controles, os primitivos de `components/ui`, a base do item que as telas ajustam e as regras de elemento ou atributo, no chunk do React, que todo chunk importa, e carregam antes. Empate entre folhas se decide por especificidade, nunca pela ordem, que entre módulos muda com a rota. Sem `@layer`: camadas vencem a especificidade e quebrariam os estados dos primitivos.
- **Consequências:** folha nova sem posição a escolher; as classes dos primitivos seguem sendo a API de estilo, como `.button`; `pnpm test:visual` confere as telas antes e depois de mexer no CSS.
