# 016. Quem tem o token pode trancar um link com senha

- **Situação:** aceito (15/11/2026), opção A.
- **Contexto:** as senhas erradas de um link público contam por IP (10 por minuto) e por link (20 por hora, `WRONG_PASSWORDS_PER_LINK` em `rateLimits.ts`), no banco (ADR 004). Passado o limite do link, nem a senha certa entra até a janela virar. A trava por link é o que segura a adivinhação distribuída: sem ela, senhas vindas de muitos IPs adivinham sem freio. O custo é que qualquer um com o token (um e-mail encaminhado) manda 20 senhas erradas de IPs variados e deixa o destinatário uma hora sem acesso. Hoje o dono não vê que o link está trancado.
- **Opções:**
  - **A. Aceitar como está.** A trava é o preço da defesa contra força bruta; quem perde o acesso pede outro link ao dono. Nada muda no código.
  - **B. Manter a trava e mostrá-la ao dono.** A listagem dos três tipos de link diz `isHeldBack` (a chave guardada é o hash de `'link-password-link:' + token_hash`, que se deriva da própria linha), e o diálogo do link mostra "Bloqueado por senhas erradas: revogue e crie outro". Um link novo tem outro token e outra contagem. Esforço pequeno, sem migração.
  - **C. Trocar o bloqueio por um atraso progressivo.** Cada senha errada aumenta a espera da próxima. Segura menos a adivinhação distribuída e não impede quem tem o token de atrasar o destinatário: só troca o bloqueio por espera.
- **Recomendação da auditoria:** registrar a decisão; B, se o atrito aparecer, porque mantém a defesa e dá ao dono a saída.
- **Consequências:** com A, o comportamento fica documentado como consciente, e o alarme de picos de `share_password_invalid` por link (na fase do CloudWatch) é o que avisa de um ataque. Com B, o teste de `rateLimits` passa a conferir que, depois de 20 erradas, a resposta é `too_many_password_tries` e a listagem do dono mostra o link trancado.
- **Decisão:** A. Não há tráfego real que mostre o atrito, e a trava é o que segura a adivinhação distribuída. Se o atrito aparecer, B entra sem migração.
