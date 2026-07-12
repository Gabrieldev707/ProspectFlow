# feat(core): integrate ProspectFlow Data Engine (PRs 1-9) & CRM Intelligence Frontend

Integração da branch `feature/crm-intelligence-frontend-integration` → `main`.

Consolida duas frentes: o **ProspectFlow Data Engine** (motor de dados determinístico e provider-agnostic, com pipeline de duas fases do Radar de Oportunidades Locais) e a **refatoração de UX/validações** no frontend e no pacote `shared`.

## Gate de qualidade (zero regressão)

| Verificação | Comando | Resultado |
| --- | --- | --- |
| TypeScript (8 workspaces) | `pnpm -r typecheck` | ✅ 0 erros (`tsc --noEmit`) |
| Testes | `pnpm -r test` | ✅ **203 testes** (shared 38 · web 13 · database 11 · worker 78 · api 63) |
| Migrations | `prisma migrate status` | ✅ `Database schema is up to date` (aplicadas via `migrate deploy`) |

> `packages/ai` e `packages/config` compilam sem suíte de testes própria; a lógica de config é coberta indiretamente pelos testes de `factory` no worker.

## Commits incluídos (15)

```text
3cc64eb feat(web,shared): comprehensive form validation and visual feedback when creating proposals
fbffc17 test(data-engine): align company DTO fixture
dcce97f feat(data-engine): selective deep radar enrichment
9d27829 feat(data-engine): superficial market radar
02ce179 feat(data-engine): expose authenticated data API
4b18182 feat(data-engine): guarded Serper website fallback
f22b04c feat(data-engine): integrate evidence enrichment pipeline
338d1ba feat(web): ProposalEditorPage navigation with SVG stepper and next/previous buttons
1ad379d feat(data-engine): extract website contact evidence
81a3c3d feat(data-engine): evidence sidecar and promotion engine
dc3d57a feat(data-engine): harden Geoapify rate limiting
f7ec238 feat(data-engine): CompanyExternalMapping and PR 1 interfaces with Prisma adapter
149d316 feat: Geoapify (OpenStreetMap) como provider padrão de empresas
0ed9124 feat: Google Places real, insights de nicho e módulo de propostas
6cb90dd fix: corrige achados da revisão de código multi-agente
```

---

## Especificação por pacote

### `packages/database`

Novos modelos e enums de rastreamento, todos com migrations aplicadas via `migrate deploy`:

- **`CompanyExternalMapping`** — mapa `empresa ↔ (provider, externalId)`, base do dedupe provider-agnostic e da resolução de capabilities por provedor no scoring.
- **`CompanyEvidence`** — *sidecar* transacional de evidências auditáveis (telefone, e-mail, site) com origem, confiança e ciclo de promoção/rejeição; nenhum dado é sobrescrito sem trilha.
- **`MarketOpportunity`** — resultado agregado do Radar de Oportunidades Locais, recalculado na finalização da busca.

Migrations relevantes:

```text
20260712010000_geoapify_data_source           # enum SearchDataSource += GEOAPIFY
20260712023000_add_company_external_mappings
20260712030000_add_company_evidences
20260712040000_add_enrichment_lifecycle
20260712050000_create_market_opportunities
```

### `apps/worker`

- **`GeoapifyPlacesProvider`** (`providers/places/`) — provider padrão OSM-based com **circuit breaker em HTTP 429** (`GeoapifyRateLimitError`, cooldown configurável), geocoding sem Nominatim, filtro circular, retry/timeout, cache e API key sanitizada de qualquer mensagem de erro.
- **`SerperProvider`** (`providers/fallback/`) — fallback **guardado** de descoberta de site, com **controle de créditos em Redis** (`serper-budget.ts`) para orçamento atômico e prevenção de estouro.
- **`WebsiteAnalyzer`** — análise técnica *zero-browser headless* (fetch + heurísticas), sem Chromium, com proteção SSRF.
- **Processadores** `radar-scan.ts` (varredura superficial) e `radar-recalculation.ts` (recálculo seletivo profundo), acionados pela nova fila `MARKET_RADAR_SCAN`.
- **Evidence Engine** — extração de contato do site e motor de promoção de evidências no pipeline de enriquecimento.

### `apps/api`

Novo módulo `data` (`/api/v1/data`) — todas as rotas com `authenticate` (Bearer JWT), rate limit por rota e controle transacional:

| Método | Rota | Descrição |
| --- | --- | --- |
| `POST` | `/data/discover` | descoberta assíncrona de empresas (`202 Accepted`) |
| `POST` | `/data/enrich` | enfileira enriquecimento de uma empresa (`202`) |
| `GET` | `/data/evidence/:companyId` | lista evidências auditáveis da empresa |
| `POST` | `/data/evidence/:evidenceId/reject` | rejeita evidência e restaura o melhor fallback |
| `POST` | `/data/market-radar/scan` | enfileira varredura superficial do radar (`202`) |
| `GET` | `/data/market-radar/results` | resultados mais recentes do radar local |

> Nota de fidelidade: os parâmetros reais são `:companyId` (GET evidence) e `:evidenceId` (POST reject) — não um `:id` genérico.

### `apps/web`

- **`ProposalEditorPage.tsx`** — stepper com ícones SVG (`lucide-react`) e barra de navegação rápida entre passos (anterior/próximo).
- **`NewProposalPage.tsx`** — fluxo blindado: validação de empresa selecionada, título (2–200 chars) e feedback visual com `AlertCircle` antes do `POST /proposals`.
- Nova entrada de navegação **Radar local** no `AppShell`.
- Nova tipagem de propostas alinhada aos DTOs do `shared`.

### `packages/shared`

- DTOs de prospecção do Data Engine e enums de rastreamento (`SearchDataSource += GEOAPIFY`).
- `WebsitePresence` (`PRESENT | UNKNOWN | VERIFIED_ABSENT`) e `PlacesProviderCapabilities` — o scoring nunca penaliza um registro por um campo que o provedor não oferece.
- Schemas Zod de propostas com **mensagens em português** (`createProposalSchema`).

---

## Riscos e notas de rollout

- **Sem breaking change de contrato**: endpoints e DTOs existentes preservados; o módulo `data` é aditivo.
- **Migrations aditivas**: enums e tabelas novas; `ADD VALUE IF NOT EXISTS` no enum evita conflito. Rodar `prisma migrate deploy` no release.
- **Configuração**: `PLACES_PROVIDER=geoapify` é o padrão; ausência de `GEOAPIFY_API_KEY` falha apenas na coleta (`PLACES_NOT_CONFIGURED`), sem derrubar o restante do sistema. `SERPER_API_KEY` é opcional (fallback).

## Checklist de revisão

- [x] `pnpm -r typecheck` sem erros
- [x] `pnpm -r test` — 203 testes verdes
- [x] `prisma migrate status` up to date
- [ ] Revisar variáveis de ambiente novas no ambiente de produção (`GEOAPIFY_API_KEY`, `SERPER_API_KEY`)
- [ ] `prisma migrate deploy` executado no release

🤖 Generated with [Claude Code](https://claude.com/claude-code)
