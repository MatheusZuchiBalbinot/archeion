# 014. As chaves no armazenamento

- **Situação:** aceita (15/11/2026): o que o adaptador do S3 já faz, registrado antes do Terraform repetir.
- **Contexto:** os prefixos do bucket são lidos em três lugares: o adaptador (`s3FileStorage.ts`), a preparação do bucket local (`prepareBucket.ts`, com a regra de ciclo de vida de `pending/`) e, na AWS, o Terraform (ciclo de vida, política do bucket, origem do CloudFront e o gatilho do leitor de conteúdo). Mudar um prefixo depois do deploy pede copiar todos os objetos.
- **Decisão:**
  1. A chave de um objeto é um UUID que a API gera (`StorageKey`), nunca o nome que a pessoa deu: o nome mora no banco e vai para o download por `Content-Disposition`.
  2. `pending/<chave>`: o envio que ainda não passou pela conferência do conteúdo. Recebe só o POST assinado; nenhum download o alcança, e o ciclo de vida apaga o que sobra ali.
  3. `objects/<chave>`: o conteúdo conferido, a versão atual ou uma versão antiga de um arquivo. É o único prefixo que a distribuição de downloads e os assinadores servem.
  4. Um tipo novo de objeto ganha o próprio prefixo, com a regra de quem o lê, antes de existir: no roadmap, `previews/` para as miniaturas e `exports/` para os zips, cada um com o seu ciclo de vida.
- **Consequências:** o Terraform cita este ADR ao repetir os prefixos, e uma mudança aqui muda os dois lados juntos. O teste de contrato do armazenamento (`s3FileStorage.contract.spec.ts`) e o do assinador conferem que um objeto em `pending/` não sai por download.
