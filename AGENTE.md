# AGENTE — como trabalhar neste repositório

> Para Claude Code, Codex ou qualquer agente que for mexer no código.
> [`OPERACAO.md`](./OPERACAO.md) é para **operar** a prospecção;
> [`HERMES.md`](./HERMES.md) é a regra do motor comercial;
> este aqui é sobre **alterar o código sem quebrar o produto**.

---

## 1. O modo de falha desta base é o SILÊNCIO

Todo bug sério encontrado aqui até hoje tinha a mesma assinatura: **nenhum erro
na tela, número mais baixo do que deveria, e uma explicação plausível à mão.**

| O que apareceu | O que era |
|---|---|
| Cidade com poucas empresas | Município com acento não casava — a Receita grava sem acento |
| "Barbearia formalizada é rara" | 71% da base sem nome; o dedupe por nome colapsava tudo num registro |
| Leads sem site subindo bonito | Recusa por falta de crédito virava "ausência verificada" |
| Score baixo em todo lead | Ausência confirmada tratada como desconhecida |
| Fila do Hermes cheia | Reanálise empilhava: 27 pendências para 14 empresas |
| "Sem site (confirmado)" | Duas buscas sem achar ≠ não ter. **45% tinham site** |
| Aprendizado com selo verde | A amostra contava leads descobertos, não abordagens |
| Pesquisa da Receita "COMPLETED, 60 empresas" | Gravada como `MOCK`: um clique em "limpar dados demo" levaria 3.229 empresas e os 203 leads máxima |
| Ranking de crescimento convincente | Media o artefato de `dataSituacao`, não o mercado — todo ramo "cresce" 6x |
| Instagram detectado no site do lead | Guardava só `hasInstagramLink: true`; a URL era descartada |
| 1.100 evidências de Instagram coletadas | Nenhuma chegou à ficha; a régua rejeitava `CROL` → `@crol.odonto` |

**A regra que vale mais que qualquer outra aqui:** quando um número parecer
baixo *mas explicável*, confira contra a fonte antes de aceitar a explicação.
Explicação plausível é exatamente o que faz o bug sobreviver.

Ao escrever código novo, prefira **erro visível a resultado vazio**. Uma busca
que devolve zero sem dizer por quê custa semanas.

---

## 2. Ambiente — leia antes de rodar

**Dois PostgreSQL disputam a porta 5432.** O nativo do Windows (v17) tem todos
os dados e os 6,6 milhões da Receita; o do Docker está vazio, e é para ele que o
`docker-compose.yml` aponta. **Suba com `pnpm dev`, nunca `docker compose up`.**

**A porta 3333 é do projeto Direito Vivo.** O ProspectFlow usa a **3334**.

**O Vite NÃO troca mais de porta em silêncio.** Antes, com 5173 ocupada, ele
andava para 5174, 5175... e o app aparecia numa porta qualquer enquanto
`localhost:5173` servia outro projeto. Agora `strictPort: true` faz falhar
alto, e a porta padrão é a **5190** (fora da faixa disputada). Se falhar: ou
sobrou instância viva, ou outro projeto tomou a porta — ajuste `WEB_PORT`.

**Encerrar processos: filtrar só por "ProspectFlow" NÃO basta.** O script `dev`
do web roda `node --env-file-if-exists=../../.env ./node_modules/vite/bin/vite.js`,
com caminho relativo — a linha de comando não contém o nome do projeto. Por
isso cada "reinício" deixava um Vite vivo, e as portas subiam a cada rodada.
Filtre também por `--env-file-if-exists=../../.env`, excluindo `Direito Vivo`.

**`prisma migrate dev` pede reset e apagaria a base.** Nunca aceite. Use
`pnpm db:deploy`.

**`apps/worker/receita-data/` tem ~21 GB.** Está no `.gitignore`; não remova
essa linha.

**Cliente psql compatível:** `C:\Program Files\PostgreSQL\17\bin\`. O 16 falha
com erro de versão no `pg_dump`.

---

## 3. Antes de commitar

```bash
pnpm typecheck && pnpm lint && pnpm test
```

Commit só com os três verdes. Push é decisão do operador — não publique sem ele
pedir.

---

## 4. Ao mexer em contagem ou métrica

Este produto vende com base em número. Um KPI errado não é cosmético: leva o
operador a abordar a empresa errada com o argumento errado.

- **`websiteUrl: null` NÃO é "sem site".** Só `NOT_FOUND_AFTER_SEARCH` é. Esse
  erro já apareceu no scoring, no dashboard e na tela de oportunidades.
- **Diga o escopo no rótulo.** "19 sem site" ao lado de "1.782 sem site" em
  outra tela destrói a confiança no painel inteiro — os dois estavam certos,
  um era da página e não dizia isso.
- **Conte contato distinto, não linha de empresa.** Existe caso real de 125
  CNPJs compartilhando um telefone: para prospecção isso é 1 contato.
- **"Verificado" precisa dizer POR QUEM.** `NOT_FOUND_AFTER_SEARCH` significa
  apenas "duas buscas do Serper não acharam" — medido em 400 empresas de score
  alto, **45% tinham site**. O Google Maps acha o que a busca não acha. Uma
  verificação e duas verificações são estados diferentes e a tela precisa
  distinguir: ver `apps/web/src/lib/website-absence.ts`.
- **Gravar que a checagem aconteceu, não só o resultado.** Enquanto o
  enriquecimento não escrevia `enrichedAt` em toda consulta, "conferido e não
  mudou nada" era indistinguível de "nunca conferido".
- **Nunca use `?? "MOCK"`, nem nada que rebaixe o desconhecido a descartável.**
  O mapa de provedor→fonte não conhecia `receita`, e o padrão silencioso marcou
  84 pesquisas reais como dado de demonstração. Ninguém viu, porque o único
  teste de integração da descoberta roda com `PLACES_PROVIDER=mock` — onde MOCK
  é o rótulo CERTO. O rótulo é lido por `insights.service` (que escondia as 84
  do Aprendizado) e por `clearMarketRadarHistory`, que APAGA o que está marcado
  como demo. Hoje `data-source.ts` é o único mapa e **lança erro** para provedor
  desconhecido.
- **Canal de contato errado é pior do que canal ausente.** Instagram na ficha
  vira um caminho que o operador usa achando que é o cliente — e a abordagem
  vai para um estranho, enquanto o lead bom fica marcado como "já abordado".
  Por isso `instagram-match.ts` descarta palavra de RAMO antes de comparar
  ("odontologia" casa com as oito clínicas de Patos) e só grava `FORTE`. E
  casar o nome **não é** confirmar que o perfil existe: `instagram-titulo.ts`
  abre a página no navegador, porque `curl` recebe só o login wall. Mesma
  distinção que separou "a busca não achou" de "não tem site".
- **Crescimento medido em `dataSituacao` precisa de linha de base.** O campo é
  atualizado em qualquer alteração cadastral, e só carregamos ATIVAS: o varejo
  inteiro "cresce" 6x de 2013 a 2025. Comparar um ramo com o próprio passado
  mede esse artefato. O que tem sinal é o ramo contra o varejo do MESMO estado —
  ver `analisar-crescimento.ts`.

---

## 5. Ao mexer em qualquer coisa que gasta dinheiro

O Serper é pago por consulta. Antes de rodar varredura:

- Confirme o limite **com o operador**, em número
- `SERPER_DAILY_LIMIT` é o teto global do dia; a chave da empresa evita repetir
- **Recusa precisa dizer o motivo.** "Já pesquisei esta empresa" e "o orçamento
  acabou" significam coisas opostas — colapsar as duas num booleano já marcou
  75 empresas como verificadas sem nenhuma busca

Descoberta pela Receita é **grátis** (SQL local). O que custa é confirmar
ausência de site e puxar nota. Base maior não custa mais para montar — custa
mais para qualificar.

> **⚠ "Descoberta é grátis" é meia verdade, e a metade que falta custa caro.**
>
> A busca no CNPJ é SQL local, sim. Mas **toda empresa descoberta entra
> automaticamente na fila de website-analysis**, e essa etapa chama o Serper com
> `maxQueries: 2`. Criar uma pesquisa de 60 empresas não custa 0 — custa até
> 120 consultas.
>
> Em 01/08/2026 rodei 16 pesquisas anunciando ao operador que era grátis. O
> contador do dia foi de 400 (autorizadas) para **2.300**. Ninguém pediu isso.
>
> Antes de criar pesquisa em lote, faça a conta: `nº de pesquisas × maxResults
> × 2`. Se passar do que o operador autorizou, pergunte de novo.
>
> O `SERPER_DAILY_LIMIT` foi o que impediu o estrago virar desastre: ao bater o
> teto, 887 empresas ficaram `UNKNOWN` em vez de virarem "sem site" sem
> ninguém ter conferido. O guarda-corpo funcionou — não conte com ele de novo.

---

## 6. Ao reverter uma decisão que já estava no código

Se um comentário ou teste diz explicitamente *"fazemos X e não Y"*, alguém
pensou nisso antes. Reverter pode estar certo — o produto aprendeu coisas desde
então — mas:

1. Diga ao operador que está revertendo, e por quê
2. Atualize o teste que documentava a decisão antiga, registrando a inversão e
   o motivo
3. Não faça em silêncio

> Exemplo real: havia um teste dizendo *"rejeita celular sem o nono dígito em
> vez de gerar um número plausível"*. A medição mostrou que isso custava 79% dos
> leads. A reversão foi certa — e está documentada no teste, não escondida.

---

## 7. Scripts de manutenção

```bash
pnpm --filter @prospectflow/worker receita:load      # carrega Dados Abertos do CNPJ
pnpm --filter @prospectflow/worker receita:razao     # preenche razão social faltante
pnpm --filter @prospectflow/worker places:enrich     # nota e avaliações (PAGO)
pnpm --filter @prospectflow/worker places:fix        # devolve diretório ao funil
pnpm --filter @prospectflow/worker fix:unverified    # desfaz ausência não verificada
pnpm --filter @prospectflow/worker fix:endereco      # preenche addressLine faltante
pnpm --filter @prospectflow/worker score:reprocessar # recalcula o score da base (grátis)
```

`score:reprocessar` é o que fecha o ciclo depois de mudar a régua: sem ele a
base fica com duas medidas convivendo, e o ranking mistura as duas.

Todo script que grava tem `--dry-run`. Use antes.

---

## 8. Trabalho longo em background

- O **JWT expira em 15 minutos** — varredura longa precisa renovar o token a
  cada alvo, ou morre no meio com 401
- **`POST /searches/:id/run` não tem corpo.** Mandar `Content-Type: application/json`
  faz o Fastify tentar parsear vazio e recusar — a pesquisa fica presa em DRAFT
- **Não edite código enquanto um script bate na API.** O `tsx watch` reinicia o
  servidor e derruba a requisição em voo
- Job "encerrado" pelo Node **pode continuar rodando dentro do Postgres**.
  Confira `pg_stat_activity` antes de concluir que parou

---

## 9. O que um agente nunca faz aqui

- Enviar mensagem, DM ou e-mail para empresa
- Aprovar item da fila
- Gastar API paga sem limite confirmado
- Aceitar `prisma migrate reset`
- Alterar preço do catálogo por conta própria
- Afirmar que algo está no ar só porque respondeu HTTP 200 — **confira o
  conteúdo**. Um domínio abandonado pode ter sido reocupado por outro projeto
