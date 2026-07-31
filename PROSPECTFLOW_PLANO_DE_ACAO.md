# ProspectFlow — Plano de Ação Completo

> **Data:** 2026-07-12 · **Contexto:** ferramenta de uso pessoal
> **Escopo:** #1 Fonte de dados · #2 Veracidade (dependência) · #3 Web Analyzer · #4 Precificação · #5 Aprendizado
> **Status:** aguardando decisões §9 (com defaults propostos para não travar)

---

## 0. Correção de diagnóstico (importante)

Em conversa anterior eu afirmei que o Web Analyzer "não vê mobile nem velocidade". **Estava
errado.** Ele já gera:

```ts
if (!hasViewport)          issues.push("Site sem meta viewport (não otimizado para celular)");
if (!hasResponsiveSignals) issues.push("Sem sinais de layout responsivo");
if (isVerySlow)            issues.push("Tempo de resposta muito alto");
if (isOutdated)            issues.push("Site com aparência ou tecnologia desatualizada");
if (!hasCta)               issues.push("Nenhuma chamada para ação identificada");
if (!hasSsl)               issues.push("Site sem certificado SSL");
if (!metaDescription)      issues.push("Página sem meta description");
if (!hasAnalytics)         issues.push("Sem ferramenta de analytics instalada");
```

**Mobile, performance, SSL, SEO e CTA já existem.** A Fase 3 é bem menor do que eu havia
dimensionado, e está corrigida abaixo.

---

## 1. Descoberta arquitetural que simplifica tudo

Existe o contrato de descoberta:

```ts
// packages/shared/src/types.ts
export interface PlacesProvider {
  readonly name: string;
  searchCompanies(input: SearchCompaniesInput): Promise<ExternalCompany[]>;
  getCompanyDetails(externalId: string): Promise<ExternalCompanyDetails | null>;
}
```

**A Receita implementa esse contrato**, consultando o Postgres local em vez de uma API externa.
Ela entra pelo `factory.ts` como mais um provider (`PLACES_PROVIDER=receita`).

**Consequência:** todo o pipeline existente (discovery → enrichment → website-analysis →
opportunity-scoring → Hermes) funciona **sem alteração**. Não é reescrita — é plugar uma peça
num encaixe que já existe.

Existe também `PlacesProviderCapabilities`, que o scoring usa para **não penalizar** um registro
por campos que o provider não oferece. A Receita declara: sem `ratings`, sem `reviewsCount`, mas
com **`reliableBusinessStatus: true`** (situação cadastral é oficial — melhor que qualquer fonte).

---

## 2. FASE 0 — `googleMapsUrl` *(desbloqueio imediato)*

**Objetivo:** botão "Abrir no Google Maps" em cada empresa. Sem scraping, sem custo.

### Arquivos

| Ação | Arquivo |
|---|---|
| **novo** | `apps/worker/src/providers/places/google-maps-link.ts` |
| **novo** | `apps/worker/src/providers/places/google-maps-link.test.ts` |
| modificar | `apps/worker/src/providers/places/data-engine-adapter.ts` — popular `googleMapsUrl` quando vier nulo |
| modificar | `apps/web/src/pages/RadarPage.tsx` — botão na linha da empresa |
| modificar | `apps/web/src/pages/CompanyDetailPage.tsx` — botão no detalhe |

### Implementação

```ts
export function buildGoogleMapsSearchUrl(
  name: string,
  address?: string | null
): string {
  const query = [name, address].filter(Boolean).join(" ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
```

Só preenche se `googleMapsUrl` estiver `null` (o Google Places, se um dia ligar, traz o oficial —
não sobrescrever).

### Testes
- Encoding de acentos e espaços · endereço ausente · nome com caracteres especiais.

### Aceite
- [ ] Toda empresa do Radar tem link clicável que abre a empresa certa no Maps.

---

## 3. FASE 1 — Serper robusto *(dependência obrigatória da Fase 3)*

> **Por que é obrigatório:** se o Serper elege o site errado, o Web Analyzer analisa **o site
> errado**, gera `websiteIssues[]` **falsos**, e o Hermes monta o pitch em cima de mentira. Você
> abordaria a empresa dizendo *"seu site não é responsivo"* sobre um site que **não é dela**.
> Dado falso com cara de verdade é pior que dado ausente.

### 3.1 Anti-diretório

Hoje `DIRECTORY_DOMAINS` tem **7 domínios**. Qualquer agregador fora da lista passa como site
oficial (foi assim que o "ruasdobrasil" entrou).

- **Expandir a lista:** `ruasdobrasil`, `apontador`, `econodata`, `cnpj.biz`, `hotfrog`, `cylex`,
  `kekanto`, `foursquare`, `linkedin`, `yelp`, `informecadastro`, `guiafacil`, `encontrei`, …
- **Adicionar heurística** (lista fixa nunca cobre o long tail): página que **lista várias
  empresas** ≠ site institucional. Sinais: múltiplos CNPJs/telefones distintos no snippet, padrão
  de URL `/empresa/`, `/estabelecimento/`, `/cnpj/`, título com "… em <cidade> | <diretório>".

### 3.2 Rebaixar "bairro"

Hoje bairro é **âncora forte (+35)**. Mas diretório *sempre* cita o bairro. Resultado:
diretório + telefone certo = **90 de score = ACEITO como site oficial**. É exatamente o bug.

- `district`: `strongAnchors` → `weakSignals`, peso **35 → 10**.

### 3.3 Exigir prova de posse

`ACCEPTED` passa a requerer **pelo menos uma** prova real:
- domínio compatível com o nome comercial (`textSimilarity ≥ 0.75` — já existe), **ou**
- telefone conhecido encontrado **no próprio site** (fetch), não apenas no snippet do Google.

Sem prova de posse → no máximo `REVIEW_REQUIRED`. Nunca `ACCEPTED`.

### 3.4 Instagram como saída de primeira classe

Hoje a query `"nome" "cidade" instagram` **já existe**, mas o perfil encontrado é descartado.

- **novo** `apps/worker/src/providers/fallback/instagram-candidate.ts`
  - extrair handle de `instagram.com/{handle}` (validar handle, rejeitar `/p/`, `/reel/`, `/explore/`)
  - promover a `company.instagramUrl`
  - **guardar o snippet da bio** (onde moram telefone, linktree, "agende pelo WhatsApp")
- Registrar evidência: `EvidenceSource.SERPER` + `ExtractionMethod.SEARCH_RESULT` + confiança `LOW`
- Passar a bio como contexto extra para o Hermes

**Sem scraping do Instagram.** É o índice do Google, via API já contratada.

### 3.5 Confirmar ausência de site

Se as queries rodaram e nenhum candidato passou → `WebsiteStatus.NOT_FOUND_AFTER_SEARCH`.
**Esse é o sinal que sustenta a tese de venda.**

### Arquivos

| Ação | Arquivo |
|---|---|
| modificar | `apps/worker/src/providers/fallback/serper-provider.ts` |
| **novo** | `apps/worker/src/providers/fallback/instagram-candidate.ts` (+ teste) |
| **novo** | `apps/worker/src/providers/fallback/directory-heuristic.ts` (+ teste) |
| modificar | `packages/shared` — tipo do candidato ganha `instagramUrl`, `bioSnippet` |
| modificar | `packages/ai/src/hermes/context-builder.ts` — aceitar `instagramBio` |

### Testes
- Diretório (mesmo com telefone certo) **nunca** vira `websiteUrl`
- Só bairro batendo **não** aceita
- Domínio compatível **aceita**
- Perfil de Insta vira `instagramUrl`; `/p/` e `/reel/` são rejeitados
- Nenhum candidato → `NOT_FOUND_AFTER_SEARCH`

### Aceite
- [ ] Nenhum agregador entra como site da empresa
- [ ] Empresa sem site e com Insta vira lead **abordável** (canal `INSTAGRAM` no Hermes)

---

## 4. FASE 2 — Ingestor da Receita *(#1 — o pesado; resolve contato)*

### 4.1 Modelo de dados

**Migration nova:** tabela de **referência** (fonte, não entidade de negócio).

```prisma
model ReceitaEstabelecimento {
  cnpj                  String   @id            // 14 dígitos
  cnpjBasico            String
  razaoSocial           String
  nomeFantasia          String?
  cnaePrincipal         String                  // "9602501"
  cnaeSecundarios       String[] @default([])
  situacaoCadastral     String                  // "02" = ATIVA
  dataSituacao          DateTime?
  logradouro            String?
  numero                String?
  bairro                String?
  municipio             String
  uf                    String
  cep                   String?
  ddd1                  String?
  telefone1             String?
  ddd2                  String?
  telefone2             String?
  email                 String?
  importedAt            DateTime @default(now())

  @@index([municipio, cnaePrincipal, situacaoCadastral])
  @@index([razaoSocial])
  @@index([nomeFantasia])
  @@map("receita_estabelecimentos")
}
```

### 4.2 Ingestor

| Ação | Arquivo |
|---|---|
| **novo** | `apps/worker/src/providers/receita/receita-downloader.ts` — baixa e descompacta os ZIPs de Dados Abertos |
| **novo** | `apps/worker/src/providers/receita/receita-loader.ts` — streaming CSV, **filtra por município + CNAE antes de inserir**, bulk insert |
| **novo** | `apps/worker/src/providers/receita/cnae-map.ts` — nicho → CNAE (§4.4) |
| **novo** | `apps/worker/src/providers/receita/receita-provider.ts` — `implements PlacesProvider` |
| **novo** | `apps/worker/src/providers/receita/receita-match.ts` — match reverso |
| modificar | `apps/worker/src/providers/places/factory.ts` — registrar `PLACES_PROVIDER=receita` |
| modificar | `packages/config/src/index.ts` — `PLACES_PROVIDER` aceita `receita` |
| **novo** | script CLI: `pnpm receita:load --municipio=<X> --cnaes=<a,b,c>` |

**Regra crítica de carga:** *não* inserir ~60M de linhas. O filtro (município + CNAE) roda **durante
o streaming do CSV**, antes do insert.

### 4.3 `ReceitaProvider implements PlacesProvider`

```ts
searchCompanies({ niche, city, keywords }) {
  const cnaes = mapNicheToCnae(niche, keywords);
  return prisma.receitaEstabelecimento.findMany({
    where: {
      municipio: normalize(city),
      cnaePrincipal: { in: cnaes },
      situacaoCadastral: "02"          // só ATIVA
    },
    take: maxResults
  }).map(toExternalCompany);           // já traz telefone + email
}
```

**Capabilities:** `{ ratings: false, reviewsCount: false, reliableBusinessStatus: true }`.

### 4.4 Mapa nicho → CNAE *(validar — §9.2)*

| Nicho | CNAE |
| --- | --- |
| Barbearia / cabeleireiro | 9602-5/01 |
| Estética / cuidados com a beleza | 9602-5/02 |
| Odontologia | 8630-5/04 |
| Fisioterapia | 8650-0/04 |
| Clínica médica | 8630-5/03 |
| Psicologia | 8650-0/03 |
| Nutrição | 8650-0/02 |
| Academia | 9313-1/00 |
| Restaurante | 5611-2/01 |
| Advocacia | 6911-7/01 |
| Contabilidade | 6920-6/01 |
| Imobiliária | 6821-8/01 |
| Pet shop | 4789-0/04 |
| Veterinária | 7500-1/00 |

**Isso mata o bug de categoria de vez.** CNAE é código oficial — sem substring, sem "bar".

### 4.5 Evidências

Telefone/e-mail da Receita entram como `EvidenceSource.CNPJ_REGISTRY` (**já existe no enum**,
nunca implementado) + `ExtractionMethod.API`, confiança `MEDIUM`.

### 4.6 Match reverso (empresas já no banco, vindas do Geoapify)

Cruzar **localmente** (a base está no Postgres — sem API): nome normalizado + município +
logradouro, via `levenshtein` / `textSimilarity` (já existem no `serper-provider`).

- similaridade alta + mesmo logradouro → `ACCEPTED`
- similaridade média → **`REVIEW_REQUIRED`** (nunca vira dado automaticamente)
- Gravar em `CompanyExternalMapping` (já existe)

### Testes
- Parse de CSV com encoding da Receita (latin-1) e campos vazios
- Filtro por município + CNAE + situação `02`
- `ReceitaProvider.searchCompanies` retorna telefone/e-mail
- Match reverso: alto → aceita; médio → revisão; baixo → descarta
- Capabilities não penalizam ausência de rating no scoring

### Aceite
- [ ] Buscar "barbearia" na sua cidade retorna N empresas **ativas**, com **telefone**
- [ ] Nenhum resultado com situação ≠ ATIVA
- [ ] Fase 1 do Radar roda em **SQL local, custo zero**

---

## 5. FASE 3 — Web Analyzer: o que realmente falta *(redimensionado)*

Mobile, performance, SSL, SEO, CTA e analytics **já existem** (§0). O que falta:

| Sinal novo | Argumento de venda |
|---|---|
| **Domínio parkeado / "em construção"** | lead **quentíssimo** — pagou domínio e não tem site |
| **Idade do site** (ano de copyright no rodapé) | *"seu site é de 2016"* |
| **Certificado SSL expirado** (hoje só checa se É https) | *"seu cadeado está vencido"* |
| **Facebook / LinkedIn** nos extractors | campos `facebookUrl` / `linkedinUrl` **já existem no `CompanyDTO`, hoje sempre vazios** |
| **Plataforma/CMS mais fundo** | template Wix/WP genérico → ângulo de redesign |

### Arquivos

| Ação | Arquivo |
|---|---|
| modificar | `apps/worker/src/providers/website/website-analyzer.ts` — novos `issues.push(...)` |
| **novo** | `apps/worker/src/providers/website/parked-domain.ts` (+ teste) |
| modificar | `apps/worker/src/providers/website/extractors/html-links.ts` — facebook, linkedin |
| modificar | `apps/worker/src/providers/website/extractors/regex-fallback.ts` — ano de copyright |

Cada `issue` novo entra em `websiteIssues[]`, que o **Hermes já consome** e vira o `mainArgument`.
**O loop já existe — falta munição.**

### Aceite
- [ ] Domínio parkeado é detectado e vira issue de alta prioridade
- [ ] `facebookUrl` / `linkedinUrl` param de vir sempre nulos

---

## 6. FASE 4 — Precificação viva *(#4 — "nem caro nem barato demais")*

### O problema

```ts
// packages/ai/src/hermes/decision-engine.ts — tabela fixa e cega
LANDING_PAGE:  { min: 1800, max: 3500 }
INSTITUTIONAL: { min: 3500, max: 7500 }
```

Não olha porte, segmento, nem se a empresa já tem site.

> **Verdade incômoda:** o sistema **não pode saber o que é "barato demais" sem saber o seu custo.**
> Sem esse input, qualquer número é chute — é o que ele faz hoje.

### Desenho em 4 camadas

**1. Piso (você define — obrigatório).**
`custo/hora × horas estimadas do serviço` = **preço mínimo**. O sistema **nunca** propõe abaixo.
→ *Resolve "barato demais".*

**2. Teto (mercado).** Faixa de referência por serviço. → *Resolve "caro demais".*

**3. Modulação por sinais** (só existem depois das Fases 2 e 3):

| Sinal | Efeito |
|---|---|
| **CNAE** | capacidade de pagar (clínica ≠ barbearia) |
| **`reviewsCount` / `rating`** | proxy de porte e movimento |
| **Já tem site?** | redesign ≠ zero-a-um |
| **Gravidade dos `websiteIssues`** | site pior → mais valor em trocar |

**4. Honestidade sobre incerteza.** Sinais fracos (`UNKNOWN`) → **faixa mais larga** + *"a confirmar
em diagnóstico"*, em vez de fingir precisão.

### Arquivos

| Ação | Arquivo |
|---|---|
| **novo** | `packages/shared/src/pricing/pricing-engine.ts` (+ teste) |
| **novo** | migration: config de preço por organização (custo/hora, horas por serviço, ticket mínimo) |
| modificar | `packages/ai/src/hermes/decision-engine.ts` — substituir `PRICE_RULES` estático |
| modificar | `apps/web/src/pages/SettingsPage.tsx` — aba para você informar os 3 números |

### Testes
- **Piso nunca é violado**, em nenhuma combinação de sinais
- Modulação anda na direção certa (clínica > barbearia; sem-site > redesign)
- Confiança baixa → faixa alarga e marca "a confirmar"

---

## 7. FASE 5 — Loop de aprendizado *(#5 — o ativo que hoje você joga fora)*

O CRM **já registra** `WON`/`LOST` + motivo da perda + valor da proposta. O score **não aprende nada**.

Como é ferramenta pessoal, rodada toda semana, esse é o ativo mais valioso do sistema.

### Agregar outcome por dimensão

| Dimensão | Pergunta que responde |
|---|---|
| **CNAE** | qual segmento responde e fecha |
| **Canal** (WhatsApp / Insta / e-mail) | qual converte |
| **Faixa de preço** | qual fecha |
| **Tem site / não tem** | qual tese vende mais |
| **Banda de score** | o score está calibrado? |

**Métricas:** taxa de resposta · taxa de reunião · taxa de fechamento · ticket médio fechado.

**Realimenta:** (a) score do Radar — prioriza CNAEs que respondem · (b) escolha de canal ·
(c) faixa de preço (Fase 4).

> ### ⚠️ Guarda-corpo obrigatório — não aprender ruído
> Com 5 contatos não se aprende nada. Enquanto a amostra por dimensão for menor que
> **`MIN_SAMPLE` (proposta: 20)**, o sistema exibe **"amostra insuficiente"** e **NÃO ajusta o
> score**. Aprender cedo demais é pior que não aprender — vira superstição com aparência de dado.

### Arquivos

| Ação | Arquivo |
|---|---|
| **novo** | `apps/api/src/modules/insights/outcome-stats.service.ts` (+ teste) |
| **novo** | `apps/api/src/modules/insights/insights.routes.ts` |
| modificar | `packages/shared/src/scoring/opportunity-scoring.ts` — aceitar pesos aprendidos (opcional, com guarda) |
| **novo** | `apps/web/src/pages/InsightsPage.tsx` — painel "o que está funcionando" |

### Aceite
- [ ] Com amostra < 20, o painel diz "amostra insuficiente" e o score **não** muda
- [ ] Com amostra suficiente, mostra taxa de fechamento por CNAE / canal / faixa

---

## 8. Configuração (`.env`)

```env
# Fonte de descoberta
PLACES_PROVIDER=receita          # geoapify | google | receita | mock

# OpenRouter (o qwen-adapter JÁ é um cliente OpenRouter — só dormia)
QWEN_API_KEY=sk-or-v1-...
QWEN_MODEL=<pode ser um modelo :free>
HERMES_EXTERNAL_AI_ENABLED=true
HERMES_EXTERNAL_DAILY_LIMIT=50
```

**OpenRouter = zero código.** Adapter, testes, circuit breaker e quota diária já existem.
Com modelo `:free`, redação por LLM a **custo zero**, com fallback determinístico se cair.

---

## 9. Decisões abertas *(com defaults para não travar)*

| # | Decisão | Default proposto se você não responder |
|---|---|---|
| **1** | **Município(s)** da carga da Receita | *bloqueante* — preciso da cidade |
| **2** | Mapa nicho → CNAE (§4.4) | uso a tabela como está |
| **3** | **Preço:** custo/hora · horas por serviço · ticket mínimo | *bloqueante para a Fase 4* — sem isso ela vira chute de novo |
| **4** | Ativar OpenRouter? Qual modelo? | deixo desligado (fallback determinístico segue funcionando) |
| **5** | Ordem das fases | 0 → 1 → 2 → 3 → 4 → 5 |

**Só 2 são realmente bloqueantes:** a **cidade** (Fase 2) e os **3 números de preço** (Fase 4).
As Fases 0, 1 e 3 posso tocar **agora**, sem depender de nada.

---

## 10. Sequência recomendada

```
FASE 0  googleMapsUrl        ── independente ── pode começar JÁ
FASE 1  Serper robusto       ── independente ── pode começar JÁ   ← dependência da Fase 3
FASE 3  Web Analyzer         ── depende da Fase 1
FASE 2  Receita              ── precisa da CIDADE (§9.1)
FASE 4  Precificação         ── precisa dos 3 NÚMEROS (§9.3) + Fases 2 e 3 (sinais)
FASE 5  Aprendizado          ── precisa de volume real de contatos (última)
```

---

## 11. Resumo

O sistema **não está quebrado — está sem combustível**. Hermes, evidence engine, web analyzer,
CRM, aprovação, filtros e OpenRouter já existem e funcionam.

- **Receita** → contato + segmento + empresa-viva. Grátis, legal, oficial.
- **Serper endurecido** → site + Instagram + **lacuna confirmada** (a tese de venda).
- **Web Analyzer** → só faltam parked domain, idade, cert, Facebook/LinkedIn.
- **Precificação em 4 camadas** → para de chutar, com um piso que **você** define.
- **Loop de aprendizado** → a ferramenta fica melhor a cada semana que você usa.
- **OpenRouter** → redação com LLM real, possivelmente a custo zero, **sem escrever código**.

**Nada disso exige raspar Google Maps ou Instagram.**
