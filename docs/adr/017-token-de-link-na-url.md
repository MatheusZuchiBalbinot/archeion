# 017. O token de um link público no caminho da URL

- **Situação:** aceito (15/11/2026), opção B.
- **Contexto:** os links públicos levam o token no caminho: `/s/:token` no web e `/api/public/{shares,upload-links,albums}/:token` na API. Os logs da API já gravam o template da rota, nunca a URL crua. Mas o caminho inteiro cai nos logs de acesso da borda (CloudFront e, se houver, ALB), quando ligados, além do histórico do navegador e de extensões. Quem lê esses logs colhe tokens válidos e abre o que eles guardam; com senha no link, o risco cai. O banco guarda só o hash do token.
- **Opções:**
  - **A. Tirar o token do caminho.** O web leva o token no fragmento (`/s#token`), que não vai ao servidor, e a API o recebe no corpo de um `POST` ou num cabeçalho. Muda as três páginas públicas, as rotas e o contrato (`openapi.json`); os links já enviados deixam de abrir, o que antes do primeiro deploy não pesa. Também tira o token do histórico do navegador.
  - **B. Manter as URLs e cuidar dos logs da borda.** Os logs de acesso da distribuição ficam desligados para `/s/*` e `/api/public/*`, ou sem o caminho, com retenção curta e acesso restrito ao bucket dos logs. É Terraform (**[AWS]**), sem mudança no app; o histórico do navegador continua com o token.
- **Recomendação:** B, da frente de links públicos: o risco depende de logs que ainda não existem, e B se resolve onde eles serão criados. A, se os logs da borda forem necessários com o caminho completo.
- **Consequências:** com B, um teste da IaC confere que os logs da borda não gravam o caminho dessas rotas. Com A, um teste do web confere que a página lê o token de `location.hash`, e as rotas públicas deixam de ter `:token`.
- **Decisão:** B. Os logs da borda ainda não existem; quando forem criados no Terraform, nascem sem o caminho de `/s/*` e `/api/public/*`, com retenção curta.
