# 008. Assinadores público e interno

- **Situação:** aceita.
- **Contexto:** os downloads vão passar a ser assinados pelo CloudFront; o indexador lê os arquivos por uma URL assinada.
- **Decisão:** dois assinadores na composição: o dos downloads (`signer`) e o do indexador (`contentSigner`), que continua lendo o armazenamento direto.
- **Consequências:** a troca dos downloads para o CloudFront não leva junto a leitura do indexador, que não passa pela distribuição pública nem conta como download.
