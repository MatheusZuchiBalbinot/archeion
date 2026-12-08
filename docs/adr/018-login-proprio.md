# 018. Login próprio em vez do Cognito

- **Situação:** aceito (07/12/2026), opção A.
- **Contexto:** o login ia pelo Cognito (o Dex fazia o papel dele localmente), num fluxo OpenID Connect atrás do BFF: a pessoa saía do app para a página do provedor e voltava pelo callback. Para um drive com cadastro aberto, isso põe a entrada fora do app, com o visual e os textos do provedor, pede um serviço a mais para subir a pilha local e deixa um `GET` que muda estado (o callback). O Cognito não era o assunto central do estudo da AWS.
- **Opções:**
  - **A. Login próprio.** E-mail e senha na API, com confirmação do endereço, nova senha e troca de e-mail por links enviados por e-mail (SES em produção).
  - **B. Manter o Cognito com a página gerenciada.** Nada muda no app; a entrada continua fora dele.
  - **C. Cognito sem a página gerenciada.** A API chama a API do Cognito com a senha que o web manda. A tela fica no app, mas cada regra (senha, bloqueio, e-mails) passa a morar em dois lugares.
- **Decisão:** A.
- **Consequências:**
  - A API guarda a senha em Argon2id (parâmetros no hash, para o custo poder subir) e conta as senhas erradas no banco, por endereço, por conta e endereço e por conta, para várias instâncias verem a mesma contagem. Uma nova senha pelo link zera a contagem da conta.
  - O cadastro é aberto, mas a conta só abre com o endereço confirmado. Até lá a senha escolhida fica no link, e não na conta: um cadastro com o endereço de outra pessoa nunca vira uma conta que ela não controla. Conta não confirmada sai em 7 dias.
  - Cadastro, nova senha e troca de e-mail respondem igual com ou sem conta no endereço: um hash de isca iguala o tempo, o e-mail sai em segundo plano, e o dono do endereço recebe um aviso em vez do link.
  - Os links são de uso único, com prazo (24 horas para confirmar, 30 minutos para a nova senha, 1 hora para o novo e-mail); só o SHA-256 do token fica no banco, e o token vai no fragmento da URL, que não chega a servidor nem a log. Nenhum link faz login, e as páginas deles pedem um clique, para um leitor de e-mail que abre links não gastar o token.
  - Trocar a senha ou confirmar um e-mail novo encerra as outras sessões; a nova senha pelo link encerra todas. Ações finais pedem a senha de novo (`requireRecentSignIn`).
  - Cada endereço recebe no máximo 5 e-mails por hora, contados no banco.
  - Localmente, o Mailpit pega os e-mails. Em produção, o SES por SMTP sobre TLS (`smtps://`, porta 465); a API não sobe em produção sem isso nem com o remetente de exemplo. O Cognito sai do plano da AWS, e o SES entra.
  - Fica de fora por ora: segundo fator, login social e passkeys.
