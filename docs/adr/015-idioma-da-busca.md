# 015. A busca no texto é em português, sem acentos

- **Situação:** aceita (15/11/2026): o que a migração de `file_contents` já faz.
- **Contexto:** a busca no texto dos arquivos usa a configuração `archeion_search`, uma cópia da `portuguese` do Postgres com o `unaccent` antes do radical. A coluna `search` de `file_contents` é gerada com ela, e as consultas (`websearch_to_tsquery`, `ts_headline`) a citam pelo nome. O idioma decide o que casa ("contratos" acha "contrato", "caucao" acha "caução") para todo o acervo de uma vez.
- **Decisão:** uma configuração só, em português e sem acentos, para todos os donos e todos os arquivos. A busca por nome não depende do idioma: ignora acentos e caixa (`archeion_unaccent`) e acha nomes próximos por trigramas (`pg_trgm`).
- **Consequências:** um texto em outra língua casa só pela palavra exata (sem radical). Trocar o idioma, ou ter um por dono, pede recriar a coluna gerada, que recalcula o vetor de todo o texto já lido, e passar o idioma às consultas: uma migração cara depois do deploy, e por isso uma decisão a tomar antes.
