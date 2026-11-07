# 001. Monólito em camadas

- **Situação:** aceita (01/11/2026).
- **Contexto:** uma pessoa, um deploy, domínio de média complexidade; o roadmap troca provedores (Cognito, S3, CloudFront), não divide o sistema.
- **Decisão:** a API é um processo só, em camadas (`interfaces/http` → `application` → `domain` ← `infrastructure`). Só tarefas saem do processo quando o roadmap pedir (indexador numa Lambda, purgas num agendador).
- **Consequências:** um deploy, uma transação por caso de uso, testes de integração completos. A direção das camadas é garantida pelo `no-restricted-imports` do `.oxlintrc.json`, e os ciclos entre pastas pelos `architecture.spec.ts`.
