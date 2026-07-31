# ProspectFlow — Relatório da sessão de 31/07/2026

> Objetivo: sair de "ferramenta construída mas parada" para "ferramenta rodando,
> testada e com leads abordáveis na tela". Tudo abaixo foi executado e medido —
> não há estimativa neste documento.

---

## 1. O resultado que importa

| Métrica (Campina Grande) | Antes (Geoapify) | Depois (Receita Federal) |
|---|---|---|
| Empresas na base | 37 | 45 (odonto) + 26 (advocacia) |
| **Com telefone** | **7 (19%)** | **43 de 45 (96%)** |
| Com e-mail | — | 34 de 45 (76%) |
| Sem site **confirmado** | 33 | 41 de 45 |
| Leads realmente abordáveis | **3** (um era UPA pública) | **43** |

**Base disponível para prospecção:** 6.635.903 estabelecimentos da Receita já
carregados; **14.860 empresas ativas com telefone** só em Campina Grande.

---

## 2. Bugs encontrados e corrigidos

### 2.1 Score tratava ausência confirmada como desconhecida (o mais caro)

`apps/worker/src/processors/opportunity-scoring.ts`

O mapeamento ignorava `websiteStatus` e devolvia `UNKNOWN` para toda empresa sem
URL. O comentário dizia que a verificação ativa era "futura" — **mas ela já
existe**: o Serper roda as queries e grava `NOT_FOUND_AFTER_SEARCH` quando
nenhum candidato passa nas provas de posse.

Como `UNKNOWN` vale 12 e `VERIFIED_ABSENT` vale 30, **os melhores leads da base —
justamente a tese de venda — apareciam como LOW**, no mesmo nível de quem nunca
foi verificado. O Radar perdia a função de priorizar.

- Extraído `resolveWebsitePresence()` como função pura e testável
- Criado `opportunity-scoring.test.ts` com 4 casos de regressão, incluindo a
  distinção entre "não tem site" e "site inacessível / exige JS" (chamar o
  segundo de ausência produziria argumento de venda falso)

**Efeito medido:** score dos leads sem site subiu de **23–27 (LOW)** para
**41–45 (MEDIUM)**.

### 2.2 Build do Docker quebrado — não existia `.dockerignore`

Cada workspace tem `node_modules` instalado no Windows. O `COPY packages ./packages`
copiava esses módulos por cima dos que o pnpm instalou no Linux dentro do
container, quebrando os symlinks → `MODULE_NOT_FOUND` em `prisma generate` e
`vite build`. **O `docker compose up` nunca funcionaria nesta máquina.**
Criado `.dockerignore`.

### 2.3 Porta 3333 ocupada pelo projeto Direito Vivo

A API do ProspectFlow não subia. A porta é usada pelo `C:\Dev\Direito Vivo`,
que estava rodando. **O processo não foi encerrado.** O ProspectFlow foi movido
para a **porta 3334**, e o proxy do Vite passou a ler `API_PORT` do ambiente em
vez de ter `3333` fixo no código.

---

## 3. Armadilha de infraestrutura (ler antes de mexer)

**Existem dois PostgreSQL disputando a porta 5432:**

| Instância | Conteúdo |
|---|---|
| **PostgreSQL 17 nativo** (serviço do Windows) | **Todos os dados reais** + os 6,6 M da Receita |
| Postgres do Docker (`postgres:16-alpine`) | **Vazio** |

O `docker-compose.yml` aponta os containers para `postgres:5432` (o vazio),
enquanto `pnpm dev` usa `localhost:5432` (o cheio). **Subir por Docker faz os
dados sumirem da tela.** O container foi desligado; só o Redis segue no Docker.

> ⚠️ O Prisma pediu `migrate reset` ("All data will be lost") por causa de um
> checksum de migration divergente. **Não foi executado.** O reset teria apagado
> os 97 leads e a base da Receita. Se ele pedir de novo, **não aceite** — o banco
> nativo está íntegro e as migrations já estão aplicadas.

**Backup criado antes de qualquer escrita:**
`C:\Dev\Backups-Importantes\prospectflow-db\prospectflow_20260731.dump` (455 MB)

---

## 4. Qualidade: testes e verificações

| Verificação | Resultado |
|---|---|
| `pnpm typecheck` | ✅ 7 workspaces limpos |
| `pnpm lint` | ✅ sem erros |
| `pnpm test` | ✅ **431 testes / 69 arquivos / 0 falhas** |
| Pipeline ponta a ponta | ✅ `COMPLETED 45/45` e `COMPLETED 26/26` |

As 6 falhas iniciais eram Postgres/Redis fora do ar — não código.

---

## 5. Redator local (Ollama) — avaliação feita

Comparação com o **prompt real do Hermes** e as guardas de `parseSafeDraft`:

| Modelo | Passa nas guardas | Latência | Observação |
|---|---|---|---|
| **qwen2.5:7b-instruct** | ✅ | 101 s | Melhor dos três — **configurado no `.env`** |
| qwen2.5-coder:7b-instruct | ✅ | 106 s | Genérico, sem argumento real |
| llama3.2:3b | ❌ schema inválido | 44 s | Inutilizável |

**Ponto em aberto (decisão comercial):** o texto sai corporativo —
*"Nosso time identificou…"*, *"Aguardamos sua resposta"*. Você é **um dev sozinho
de Campina Grande**; esse tom reduz resposta no WhatsApp do interior. Ajustar o
`HERMES_DRAFT_SYSTEM_PROMPT` para "profissional autônomo, local, informal" tende
a subir a taxa de resposta — mas muda o que sai para o cliente, então fica para
sua aprovação.

---

## 6. Precificação — conflito não resolvido (decisão sua)

`packages/shared/src/pricing/pricing-catalog.ts` **já está preenchido** por você,
com critério bom (exclusões de escopo, gatilho de revisão manual em vez de teto).
**Nada foi sobrescrito.**

| Item | Sua tabela | Sugestão para outbound |
|---|---|---|
| Hora | R$ 40 | R$ 80 |
| Ticket mínimo | R$ 700 | R$ 1.200 |
| Landing page (alvo) | R$ 1.100 | R$ 2.500 |
| Site institucional 7 pág (alvo) | R$ 2.800 | R$ 4.500 |

Racional: R$ 40/h é piso de plataforma, onde 30 freelas disputam a mesma vaga.
**Você faz outbound** — acha a empresa e liga. Não há leilão nem três orçamentos
na mesa. Ancorar no piso de plataforma joga fora o poder de precificação que o
outbound dá de graça. O próprio `PRECOS_PREENCHER.md` já alertava para isso.

---

## 7. As 17 cidades, com leads reais de alto ticket (com telefone)

| Cidade | Saúde | Advocacia | Contábil | Imobiliária | Arq/Eng | **Total** |
|---|---|---|---|---|---|---|
| Campina Grande | 1431 | 359 | 213 | 251 | 410 | **2664** |
| Patos | 326 | 78 | 55 | 21 | 41 | **521** |
| Sousa | 171 | 44 | 35 | 9 | 35 | **294** |
| Cajazeiras | 156 | 40 | 22 | 6 | 32 | **256** |
| Guarabira | 139 | 37 | 29 | 4 | 22 | **231** |
| Cabedelo | 37 | 39 | 12 | 29 | 19 | **136** |
| Santa Rita | 84 | 17 | 11 | 9 | 11 | **132** |
| Solânea | 52 | 15 | 5 | 7 | 8 | **87** |
| Mamanguape | 37 | 13 | 19 | 2 | 12 | **83** |
| Esperança | 36 | 13 | 9 | 4 | 19 | **81** |
| Pombal | 44 | 12 | 10 | 3 | 11 | **80** |
| Monteiro | 35 | 14 | 10 | 1 | 12 | **72** |
| Bayeux | 36 | 11 | 8 | 5 | 3 | **63** |
| Sapé | 42 | 12 | 2 | 1 | 5 | **62** |
| São Bento | 31 | 9 | 8 | 4 | 9 | **61** |
| Queimadas | 22 | 7 | 5 | 0 | 12 | **46** |
| Bananeiras | 10 | 5 | 1 | 9 | 6 | **31** |

**Total: 4.900 leads de alto ticket com telefone.** João Pessoa ficou de fora
de propósito (33 mil empresas, mercado saturado e caro — o oposto da tese que
você já validou em Bananeiras).

---

## 8. O que fazer ao acordar

1. **Confirme que está no ar** — a stack já foi deixada rodando:
   - Web: <http://localhost:5173>
   - API: <http://localhost:3334/docs>
   - Login: `demo@prospectflow.dev` / `demo12345`
   - Se precisar subir de novo: `pnpm dev` (**não use `docker compose up`** — §3)

2. **Abra o Radar.** Já existem duas pesquisas novas de Campina Grande
   (Odontologia e Advocacia) com leads pontuados e telefone.

3. **Comece pela advocacia.** Os 10 primeiros do ranking têm score 41–45, sem
   site confirmado e telefone fixo — perfil de escritório estabelecido:
   TEJO E TORRES, ALMEIDA ADVOGADOS, LINHARES & ADVOGADOS, DALONIO ADVOCACIA,
   MEDEIROS & GUIMARÃES, TN-TAVARES & NUNES.

4. **Revise cada mensagem antes de enviar.** Nenhuma abordagem foi disparada —
   isso é decisão sua, sai com o seu nome. O fluxo de aprovação existe para isso.

5. **Decida os dois pontos em aberto:** o preço (§6) e o tom do redator (§5).

---

## 9. Pendências conhecidas

- **CNPJ não é populado** nas empresas vindas da Receita (0 de 45). O dado existe
  na origem — é falha de mapeamento no adapter. Perde-se o cruzamento por CNPJ.
- **E-mail da Receita é o declarado**, às vezes do contador ou antigo. Um lead de
  odontologia veio com `financeiro@jferreiracolchoes`. Tratar como sinal fraco.
- **Score máximo hoje é MEDIUM**: a Receita não fornece `rating`/`reviewsCount`,
  e o scoring reserva as faixas altas para quem tem esses sinais. Vale revisar se
  as capabilities deveriam redistribuir esse peso em vez de deixá-lo vago.
- **Latência do Ollama (~100 s por lead)** inviabiliza geração em lote grande.
  Para 50 leads são ~85 minutos.
- **Build do Docker** foi corrigido mas **não foi concluído** — o caminho testado
  e recomendado é `pnpm dev` (§3).
