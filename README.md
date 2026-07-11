# ProspectFlow

Plataforma de prospecção comercial para freelancers, agências e desenvolvedores: descubra empresas por cidade/nicho, analise a presença digital, calcule a chance comercial (Opportunity Score), receba a recomendação de serviço, gere diagnóstico e mensagem com IA e acompanhe tudo em um CRM.

> Encontre empresas que precisam de um site ou sistema, entenda o motivo e gere uma abordagem personalizada em poucos minutos.

## Stack

| Camada | Tecnologias |
|---|---|
| Frontend | React 18, TypeScript, Vite, React Router, TanStack Query, React Hook Form, Zod, Axios, CSS tradicional, Recharts, Lucide |
| Backend | Node.js, TypeScript, Fastify 5, Prisma 6, PostgreSQL 16, Redis 7, BullMQ, Zod, JWT, bcryptjs, Pino, Swagger |
| Infra | pnpm workspaces, Docker Compose, worker separado |

## Estrutura do monorepo

```
prospectflow/
├── apps/
│   ├── web/        # SPA React (Vite)
│   ├── api/        # API Fastify (/api/v1)
│   └── worker/     # Consumidores BullMQ (pipeline de coleta/análise)
├── packages/
│   ├── shared/     # Enums, DTOs, schemas Zod, OpportunityScoringService, ServiceRecommendationEngine
│   ├── database/   # Prisma schema, client, seed, CreditService, JobRecords
│   ├── config/     # Carregamento/validação de env (Zod)
│   └── ai/         # AIProvider abstrato + MockAIProvider + OpenAIProvider
├── docker/         # Dockerfiles (api, worker, web/nginx)
├── docker-compose.yml
└── .env.example
```

## Como executar

### Pré-requisitos

- Node.js >= 20 (recomendado 22+)
- pnpm 11 (`corepack enable pnpm`)
- Docker Desktop

### Opção A — Tudo com Docker

```bash
cp .env.example .env
docker compose up -d --build
```

- Web: http://localhost:5173
- API: http://localhost:3333 (docs em http://localhost:3333/docs)

As migrations e o seed rodam automaticamente na subida da API.

### Opção B — Desenvolvimento local (infra no Docker, apps com hot reload)

```bash
cp .env.example .env
pnpm install
pnpm docker:infra          # sobe apenas Postgres + Redis
pnpm db:migrate            # cria/aplica migrations (roda o seed)
pnpm dev                   # api + worker + web em paralelo
```

Ou individualmente: `pnpm dev:api`, `pnpm dev:worker`, `pnpm dev:web`.

### Login de demonstração (seed)

```
email:    demo@prospectflow.dev
senha:    demo12345
créditos: 10.000
```

O seed também cria uma pesquisa de exemplo em rascunho ("Clínicas odontológicas em Moema"). Basta abrir **Pesquisas → Executar** para ver o pipeline completo rodando com o provider mockado.

## Fluxo principal

1. **Nova pesquisa** — cidade, bairro/região, raio, nicho, palavras-chave, quantidade máxima (1 crédito).
2. **Pipeline em background** (BullMQ): `company-discovery` → `company-enrichment` (1 crédito/empresa) → `website-analysis` (1 crédito/site) → `opportunity-scoring` → `search-finalization`.
3. **Oportunidades** — lista priorizada por score (0–100) com filtros por status, prioridade, serviço, site, favoritos.
4. **Detalhe da empresa** — contatos, saúde do site, motivos do score, serviço recomendado, diagnóstico com IA (3 créditos), mensagem comercial (1 crédito), follow-up (1 crédito), notas e timeline.
5. **CRM** — kanban com o funil: Novas → Analisadas → Prontas para contato → Contatadas → Responderam → Reunião → Proposta → Ganhas/Perdidas.

O envio de mensagens é sempre **manual** (copiar e colar) — o MVP não dispara mensagens automaticamente.

## Providers externos (abstratos e trocáveis)

| Provider | Env | Implementações |
|---|---|---|
| Lugares | `PLACES_PROVIDER=mock\|google` | `MockPlacesProvider` (padrão, dados realistas), `GooglePlacesProvider` (requer `GOOGLE_PLACES_API_KEY`) |
| IA | `AI_PROVIDER=mock\|openai` | `MockAIProvider` (padrão, determinístico), `OpenAIProvider` (requer `OPENAI_API_KEY`) |

O sistema funciona integralmente sem nenhuma chave externa.

## Segurança

- JWT curto (15 min) + refresh token opaco com rotação e revogação;
- bcrypt para senhas; rate limit; Helmet; CORS configurável;
- isolamento multi-tenant por `organizationId` em todas as queries;
- validação Zod em todas as rotas; erros sem stack trace em produção;
- **Proteção SSRF** no analisador de sites: bloqueio de localhost, IPs privados (10/8, 172.16/12, 192.168/16), link-local/metadata (169.254.169.254), IPv6 privado, CGNAT, validação de DNS a cada redirect, limite de redirects, timeout e tamanho máximo de resposta.

## Scripts

| Comando | Descrição |
|---|---|
| `pnpm dev` | api + worker + web em modo watch |
| `pnpm typecheck` | TypeScript estrito em todos os pacotes |
| `pnpm lint` | ESLint (flat config, sem `any`) |
| `pnpm test` | Vitest (unitários + integração de auth) |
| `pnpm db:migrate` / `db:deploy` / `db:seed` / `db:generate` | Prisma |
| `pnpm docker:infra` | Sobe só Postgres + Redis |
| `pnpm docker:up` / `docker:down` | Stack completa |

## Testes

- `packages/shared` — OpportunityScoringService (regras da spec, incl. o exemplo central de ~90 pontos e faixas de prioridade) e ServiceRecommendationEngine (verticais com acentos, landing vs institucional, redesign, SEO);
- `apps/worker` — sanitização de URL e proteção SSRF (IPv4/IPv6, ranges privados, metadata, protocolos);
- `apps/api` — JWT (duração, assinatura, adulteração) e integração completa de auth (registro, login, refresh com rotação, logout, validação Zod) contra o Postgres do Docker.

## API

Documentação interativa (Swagger UI): `http://localhost:3333/docs`.

Base: `/api/v1` — módulos: `auth`, `searches`, `companies`, `opportunities`, `crm`, `dashboard`, `credits`.

## Créditos (desenvolvimento)

| Operação | Custo |
|---|---|
| Criar pesquisa | 1 |
| Enriquecimento por empresa | 1 |
| Análise de site | 1 |
| Diagnóstico com IA | 3 |
| Mensagem com IA | 1 |
| Follow-up com IA | 1 |

Sem cobrança real no MVP; o `CreditService` está preparado para integração futura (Stripe/Mercado Pago).

## Uso responsável

> Use os dados de forma responsável, respeitando a LGPD, os termos das plataformas e as regras de comunicação comercial aplicáveis.

A plataforma não envia mensagens automaticamente, não burla CAPTCHAs nem coleta dados privados.
