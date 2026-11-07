# 004. Uma política para os links públicos

- **Situação:** aceita (02/11/2026).
- **Contexto:** compartilhar, envio e álbum são o mesmo conceito: token com hash, validade, revogação, senha Argon2id, o mesmo 404. As cópias divergiram no limite de tentativas de senha.
- **Decisão:** as senhas erradas de qualquer link contam num guarda só (`registerRateLimits` devolve o `LinkPasswordGuard`). A conferência da senha e o "link aberto" vão para um módulo comum de `application`.
- **Consequências:** mudar a política de link toca um lugar. Um tipo novo de link usa a política, não a copia.
- **Revisão (06/11/2026):** atrás de senha, o link não diz o que guarda antes da senha certa: o `GET` responde só `{ requiresPassword: true }`, e o nome (do arquivo, da pasta de envio, do álbum) sai de um `POST .../unlock` ou da própria abertura, sempre pelo mesmo guarda. Desbloquear não conta acesso, para um link de acesso único ainda servir ao download. As senhas erradas passam a ser contadas no banco (`failed_password_tries`, só o hash da chave), para várias instâncias da API verem a mesma contagem; os outros limitadores continuam na memória, porque seguram custo, não adivinhação.
