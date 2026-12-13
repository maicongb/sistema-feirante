# Telas dos guias

Gera os prints que aparecem no guia do feirante, no guia da associação e no manual da Diretoria
(`docs/imagens/guias/*.png`). Não é teste e não roda no CI.

Os dados são **fictícios** (`dados-de-exemplo.ts`): nomes, telefones `(61) 99000-01xx`, e-mails `@feira.exemplo`,
chave Pix inventada e fotos desenhadas (`imagens-de-exemplo/`). O navegador abre o sistema pelo endereço fictício
`http://feira.exemplo`, para os prints e o QR do cartaz não mostrarem `localhost`.

## Como gerar de novo

Numa stack **nova** (os dados são criados do zero e o último print cadastra um associado):

```sh
cd e2e
npm run stack:descer
npm run stack:subir
LANG=pt_BR.UTF-8 npm run telas-dos-guias
```

- `LANG=pt_BR.UTF-8` faz os campos de data e hora aparecerem como `13/12/2026` e `07:00`.
- As datas dos prints acompanham o dia em que você roda (próxima feira, mês da mensalidade).
- Para refazer só os prints do feirante e do cliente na mesma stack: `PULAR_DADOS=1 LANG=pt_BR.UTF-8 npm run telas-dos-guias -- -g "feirante|cliente"`.

Depois, confira os prints e gere os PDFs dos guias.
