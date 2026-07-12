<div align="center">
  <img src="docs/assets/prospectflow-banner.svg" alt="ProspectFlow — transforme sinais digitais em oportunidades comerciais" width="100%" />
</div>

<div align="center">

[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-18-149ECA?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Fastify](https://img.shields.io/badge/Fastify-5-111111?style=flat-square&logo=fastify&logoColor=white)](https://fastify.dev/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![Redis](https://img.shields.io/badge/Redis-7-DC382D?style=flat-square&logo=redis&logoColor=white)](https://redis.io/)
[![Docker](https://img.shields.io/badge/Docker-ready-2496ED?style=flat-square&logo=docker&logoColor=white)](https://www.docker.com/)

**Descubra empresas, identifique gaps digitais e priorize as melhores oportunidades em um único fluxo.**

</div>

## Sobre o projeto

O **ProspectFlow** é uma plataforma de inteligência comercial para freelancers, agências e equipes de vendas B2B. A aplicação encontra empresas por localização e nicho, avalia sua presença digital, calcula um **Opportunity Score** e recomenda o serviço com maior potencial de conversão.

> O projeto opera atualmente em **modo single-user**: cada usuário utiliza automaticamente sua organização padrão. Os identificadores e relacionamentos multi-tenant foram preservados para isolamento dos dados e futura expansão SaaS. Consulte [a documentação operacional](docs/crm-intelligence-single-user.md).

Do primeiro sinal até o fechamento, cada oportunidade pode ser acompanhada em um CRM visual, com diagnóstico, mensagens e propostas gerados pelo **Sistema** — um motor de regras de negócio e templates internos, sem dependência de IA (a arquitetura permanece pronta para acoplar um provider de IA no futuro).

> O envio de mensagens é sempre manual. O ProspectFlow não dispara campanhas automaticamente, não contorna CAPTCHAs e não coleta dados privados.

## Principais recursos

- Pesquisa de empresas **reais via Geoapify (OpenStreetMap)** — free tier sem cartão — com **Google Places como opção**; mocks apenas em testes;
- rastreabilidade da fonte de dados: cada pesquisa registra origem, data de coleta, requisições e custo estimado;
- enriquecimento de dados e análise técnica de websites em background;
- score de oportunidade de `0–100`, com composição rastreável, confiança e prioridade;
- recomendação automática de serviço com alternativas e nível de confiança;
- diagnóstico, mensagem comercial e follow-up gerados por regras e templates internos;
- **módulo de propostas**: escopo sugerido por serviço, precificação com Decimal, numeração `PF-ANO-000000`, editor em etapas e **exportação em PDF**;
- insights de nicho calculados somente a partir de pesquisas reais;
- funil CRM em Kanban com transições validadas e timeline de atividades;
- dashboard com métricas, taxas do funil e valores de propostas;
- arquitetura multi-tenant, créditos transacionais com idempotência e estorno;
- proteção SSRF no analisador de sites e autenticação com rotação de refresh token.

## Como funciona

```mermaid
flowchart LR
    A[Pesquisa por nicho e região] --> B[Descoberta de empresas]
    B --> C[Enriquecimento]
    C --> D[Análise do website]
    D --> E[Opportunity Score]
    E --> F[Recomendação e IA]
    F --> G[CRM e conversão]

    classDef primary fill:#e8f1fc,stroke:#2a78d6,color:#16181d,stroke-width:1.5px;
    classDef success fill:#e7f6e7,stroke:#0ca30c,color:#16181d,stroke-width:1.5px;
    class A,B,C,D,E,F primary;
    class G success;
```

O processamento assíncrono usa BullMQ e segue o pipeline:

```text
company-discovery → company-enrichment → website-analysis
                  → opportunity-scoring → search-finalization
```

## Arquitetura

| Camada | Tecnologias | Responsabilidade |
| --- | --- | --- |
| Web | React 18, Vite, TanStack Query, React Hook Form, Recharts | SPA, dashboard, pesquisa, oportunidades e CRM |
| API | Fastify 5, Zod, JWT, Swagger | autenticação, regras de negócio e endpoints REST |
| Worker | BullMQ, Redis, Pino | descoberta, enriquecimento, análise e scoring |
| Dados | PostgreSQL 16, Prisma 6 | persistência multi-tenant, créditos e histórico |
| Coleta | Geoapify (OpenStreetMap) padrão · Google Places opcional | empresas reais com controle de custo por etapa |
| Conteúdo | Sistema de regras e templates internos | diagnósticos, mensagens e propostas (sem IA) |
| PDF | playwright-core + Chrome/Edge local | exportação de propostas em A4 |
| Infra | pnpm workspaces, Docker Compose, Nginx | monorepo, build e execução local |

```text
prospectflow/
├── apps/
│   ├── web/                 # SPA React
│   ├── api/                 # API REST /api/v1
│   └── worker/              # consumidores BullMQ
├── packages/
│   ├── ai/                  # abstrações e providers de IA
│   ├── config/              # configuração validada com Zod
│   ├── database/            # Prisma, migrations e serviços de dados
│   └── shared/              # contratos, schemas e motores de scoring
├── docker/                  # imagens e configuração do Nginx
├── docs/assets/             # identidade visual do repositório
└── docker-compose.yml
```

## Início rápido

### Pré-requisitos

- Node.js `>= 20`;
- pnpm `11`;
- Docker Desktop ou Docker Engine com Compose.

### Stack completa com Docker

```bash
cp .env.example .env
docker compose up -d --build
```

| Serviço | Endereço |
| --- | --- |
| Aplicação web | http://localhost:5173 |
| API | http://localhost:3333 |
| Swagger UI | http://localhost:3333/docs |

As migrations e o seed são executados automaticamente durante a inicialização da API.

### Desenvolvimento local

```bash
cp .env.example .env
pnpm install
pnpm docker:infra
pnpm db:migrate
npm run dev
```

Para executar os serviços separadamente:

```bash
pnpm dev:web
pnpm dev:api
pnpm dev:worker
```

### Acesso de demonstração

```text
E-mail:   demo@prospectflow.dev
Senha:    demo12345
Créditos: 10.000
```

O seed também cria a pesquisa de exemplo **“Clínicas odontológicas em Moema”**, pronta para demonstrar o pipeline com providers mockados.

## Configuração

Copie `.env.example` para `.env`.

> **Dados reais são obrigatórios no fluxo normal.** Sem uma chave válida do provider ativo, a pesquisa falha com uma mensagem clara na interface — não existe fallback silencioso para mocks (permitidos apenas com `NODE_ENV=test` ou `ALLOW_MOCK_PROVIDERS=true`).

O provider padrão é a **Geoapify** (dados © OpenStreetMap contributors): crie uma chave gratuita em [myprojects.geoapify.com](https://myprojects.geoapify.com) — o free tier (~3.000 créditos/dia) não exige cartão. O **Google Places** permanece disponível como opção premium (`PLACES_PROVIDER=google`), trazendo de volta nota e quantidade de avaliações — campos que não existem em dados OSM. O scoring se adapta automaticamente às capacidades de cada provider.

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `PLACES_PROVIDER` | `geoapify` | fonte de empresas (`geoapify` ou `google`; `mock` somente em testes) |
| `GEOAPIFY_API_KEY` | — | chave Geoapify (Places + Geocoding) — nunca exposta ao frontend |
| `GOOGLE_PLACES_API_KEY` | — | chave da Places API (New), usada quando `PLACES_PROVIDER=google` |
| `ALLOW_MOCK_PROVIDERS` | `false` | libera mocks fora de `NODE_ENV=test` (não usar em produção) |
| `PLACES_REQUEST_TIMEOUT_MS` | `15000` | timeout por requisição ao provider |
| `PLACES_MAX_RETRIES` | `2` | tentativas extras em erros 429/5xx |
| `MAX_SEARCH_RESULTS` | `60` | limite por pesquisa (teto do Text Search) |
| `AI_PROVIDER` | `system` | `system` (templates internos), `openai` reservado para o futuro |
| `PROPOSAL_PDF_TIMEOUT_MS` | `30000` | timeout da renderização do PDF |
| `DATABASE_URL` | PostgreSQL local | conexão principal do Prisma |
| `REDIS_URL` | Redis local | filas e processamento assíncrono |

Em produção, substitua obrigatoriamente `JWT_SECRET` e `JWT_REFRESH_SECRET` por valores fortes e exclusivos.

### Exportação de PDF

O PDF usa `playwright-core` com um Chromium local: **Google Chrome ou Microsoft Edge** já instalados são detectados automaticamente (nenhum download é necessário no Windows). Sem nenhum navegador compatível, o endpoint responde com instrução clara de instalação. A geração custa **1 crédito por proposta** (regerar o mesmo PDF não cobra novamente; falha na geração estorna o crédito).

## Scripts disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | inicia web, API e worker juntos em modo de desenvolvimento |
| `pnpm build` | gera os builds de todos os workspaces |
| `pnpm typecheck` | valida TypeScript em todo o monorepo |
| `pnpm lint` | executa o ESLint |
| `pnpm test` | executa testes unitários e de integração |
| `pnpm db:generate` | gera o Prisma Client |
| `pnpm db:migrate` | cria/aplica migrations de desenvolvimento |
| `pnpm db:seed` | popula os dados de demonstração |
| `pnpm docker:infra` | inicia somente PostgreSQL e Redis |
| `pnpm docker:up` | constrói e inicia a stack completa |
| `pnpm docker:down` | encerra os serviços da stack |

## Segurança e privacidade

- JWT de curta duração e refresh token opaco com rotação e revogação;
- senhas protegidas com bcrypt, rate limiting, Helmet e CORS configurável;
- isolamento por `organizationId` nas consultas multi-tenant;
- validação de entrada com Zod e respostas sem stack trace em produção;
- bloqueio de localhost, redes privadas, metadata endpoints, CGNAT e IPv6 privado;
- revalidação de DNS em redirects, timeout e limite de tamanho de resposta;
- fluxo de contato manual, pensado para uso responsável e em conformidade com a LGPD.

## API

A API REST usa o prefixo `/api/v1` e expõe os módulos `auth`, `searches`, `companies`, `opportunities`, `crm`, `dashboard`, `credits`, `insights` e `proposals`.

Com a aplicação ativa, consulte contratos, schemas e respostas diretamente no [Swagger UI](http://localhost:3333/docs).

## Status

O ProspectFlow está em desenvolvimento ativo como MVP. O sistema já contém o fluxo principal, providers mock para execução local e estrutura preparada para integrações reais de dados, IA e pagamentos.

## Uso responsável

Use os dados de forma responsável, respeitando a LGPD, os termos das fontes consultadas e as regras de comunicação comercial aplicáveis.

<div align="center">
  <sub>Construído para transformar pesquisa comercial em decisões claras.</sub>
</div>
