# ProspectFlow

Plataforma de inteligência comercial B2B para prospecção. Descobre empresas por
nicho e região, mede presença digital, pontua a oportunidade e prepara a
abordagem — que **o operador** revisa e envia.

## Antes de operar, leia OPERACAO.md

[`OPERACAO.md`](./OPERACAO.md) é o playbook. Quando o operador disser
**"hora de captar"**, **"capta em <cidade>"**, **"revisar fila"**, **"status"**
ou **"proposta"**, siga o bloco correspondente daquele arquivo — ele tem os
comandos exatos, a ordem e as armadilhas de infraestrutura.

## Regra inegociável

**Nenhum agente envia mensagem para empresa.** O pipeline termina no
`ApprovalRequest` com status `PENDING`. A abordagem sai com o nome e o número do
operador; a decisão de enviar é dele, sempre.

Também não cabe a um agente: aprovar item da fila, rodar enriquecimento pago sem
limite confirmado, aceitar `prisma migrate reset`, ou mudar preço do catálogo por
conta própria.

## Como rodar

```bash
pnpm dev          # web (5173) + API (3334) + worker
```

**Não use `docker compose up`.** Existem dois PostgreSQL na porta 5432: o nativo
do Windows tem todos os dados e os 6,6 milhões de registros da Receita; o do
Docker está vazio, e é para ele que o compose aponta.

## Verificação antes de commitar

```bash
pnpm typecheck && pnpm lint && pnpm test
```

## Princípios que o código já carrega — não os reverta sem motivo forte

**Ausência não confirmada nunca é prova de falha.** Provider não devolver site é
`UNKNOWN` (sinal fraco). Só vira `VERIFIED_ABSENT` — a tese de venda — quando
uma busca ativa confirmou. Confundir os dois já quebrou o ranking uma vez.

**Dado falso com cara de verdade é pior que dado ausente.** Diretório e perfil em
plataforma de terceiro não contam como site: quem depende de plataforma alheia é
o melhor lead, não o pior. Abordar dizendo "vocês não têm site" para quem tem
queima o lead na primeira frase.

**LLM não é fonte de dado.** O Hermes decide canal, serviço, preço e prioridade
por regras auditáveis. O modelo só redige, e o rascunho é descartado se citar
link, preço, resultado não comprovado, contato fora do contexto ou identidade
inventada.

**Preço tem piso que o operador define.** O motor nunca propõe abaixo do que
paga o tempo dele, e projeto complexo não recebe preço automático — chutar valor
em sistema sob medida é pior que não sugerir.

**Falha silenciosa é o pior defeito.** Busca que devolve zero sem erro parece
mercado inexistente. Já aconteceu com acento em município e custou cidades
inteiras. Prefira erro visível a resultado vazio.
