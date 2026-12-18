# 020. Uma máquina só, com o banco nela

- **Situação:** aceito (18/12/2026).
- **Contexto:** o Archeion roda em produção para mostrar a AWS feita à mão, com pouca gente usando e o custo pago do próprio bolso. A arquitetura de livro para uma API com banco é um balanceador, duas ou mais instâncias em zonas diferentes e um RDS Multi-AZ. Na `us-east-2`, só o RDS Multi-AZ e o balanceador já custam várias vezes o resto da conta, sem que ninguém perceba a diferença com o tráfego de hoje.
- **Opções:**
  - **A. Uma EC2 com a API, o worker, o Postgres e o Caddy em containers,** o banco num disco próprio que sobrevive à máquina.
  - **B. EC2 para a aplicação e RDS para o banco,** numa zona só.
  - **C. ECS no Fargate atrás de um ALB, com RDS Multi-AZ.**
- **Decisão:** A, com o que reduz o risco de ter um ponto único de falha: recuperação automática da máquina pelos alarmes, disco de dados separado, backup noturno com object lock, teste semanal de restauração e runbooks para cada alarme.
- **Consequências:**
  - Uma falha da máquina ou da zona derruba o app até ela voltar. Os alarmes recuperam a máquina sozinhos na maior parte dos casos; o pior caso, restaurar o banco de um dump, leva cerca de uma hora e perde até 24 horas de dados (RPO e RTO em `docs/runbooks`).
  - Os arquivos nunca moram na máquina: vão direto do navegador ao S3, então perder a máquina não perde nenhum arquivo.
  - Um release troca o container da API no lugar, com alguns segundos sem resposta, e volta sozinho para a versão anterior se a nova não passar no health check.
  - A VPC já tem duas sub-redes em zonas diferentes, porque o RDS pede duas: sair desta decisão não muda a rede.
- **Quando revisar:** quando aparecer qualquer um destes sinais.
  - Gente usando de verdade, que sentiria uma hora fora do ar ou um dia de dados perdidos.
  - O banco passar de uns 5 GB, ou a máquina ficar acima de 70% de CPU na média de uma semana.
  - Um segundo processo que precise escalar separado da API (o worker, por exemplo).
  - O primeiro passo é o B (o Postgres para o RDS, com o mesmo dump), e só depois o C.
