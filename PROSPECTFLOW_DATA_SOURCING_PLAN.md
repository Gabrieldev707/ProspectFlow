# ProspectFlow — Plano de Implementação

> **Status:** proposta fechada, aguardando decisões abertas (§8)
> **Data:** 2026-07-12
> **Contexto:** ferramenta de **uso pessoal** (não comercializada)
> **Escopo aprovado:** #1 Fonte de dados · #3 Web Analyzer · #4 Precificação · #5 Loop de aprendizado
> **Embutido por dependência:** #2 Veracidade do Serper (ver §3)

---

## 1. Diagnóstico

O sistema **não está quebrado — está sem combustível.**

Auditoria completa (typecheck, lint, 232 testes, build, smoke de runtime) passou verde. Hermes,
evidence engine, web analyzer, CRM e workflow de aprovação estão construídos e corretos. A
entrada é que chega vazia.

**Sintoma medido:** ~5 empresas com contato a cada 60 encontradas.

**Causa raiz:** `PLACES_PROVIDER=geoapify` → Geoapify é OpenStreetMap. Ele lê contato das tags
`contact:phone` / `website`, que **para PME brasileira quase nunca existem**. OSM tem o ponto no
mapa, não a ficha comercial.

**Consequência grave:** a tese do produto é *achar empresa sem site para vender presença digital*.
Com OSM, ausência de `website` significa "ninguém preencheu", não "não tem site". O sistema
(corretamente) marca `UNKNOWN` e **se recusa a chamar isso de lacuna**. O Radar quase nunca
confirma gap → o score é inútil.

### Já corrigido nesta frente

- **`barbearia` → `catering.bar`**: match de categoria era substring pura
  (`"barbearia".includes("bar")`). Reescrito para matching consciente de palavra. Bombas-relógio
  idênticas encontradas e travadas com teste: `spa` em "e**spa**ço", `pub` em "**pub**licidade",
  `moda` em "aco**moda**ção".
- **Filtro de qualidade de lead** no Radar (Fase 3) + **selo de veracidade** de website.

---

## 2. Arquitetura: uma função por fonte

Hoje o Geoapify tenta ser descobridor **e** fonte de contato, e falha nos dois.

| Fonte | Função única | Entrega |
|---|---|---|
| **Receita Federal (CNPJ aberto)** | **Censo / espinha dorsal** | CNPJ, razão social, endereço, **CNAE**, **telefone**, **e-mail**, **situação cadastral** |
| **Geoapify** | **Geo + prova de existência física** | lat/lng (raio), corrobora o ponto |
| **Serper (índice do Google)** | **Presença digital** | `websiteUrl`, `instagramUrl`, bio via snippet — e **confirma AUSÊNCIA de site** |
| **Web Analyzer** | **Enriquecimento + argumento de venda** | Qualidade do site + extrai contatos de dentro dele |
| **OpenRouter** | **Redação (LLM)** | Mensagem de abordagem. *Não é fonte de dado.* |
| **Google Maps URL** | **Verificação humana** | Deep-link montado (sem scraping) |

### Por que o CNPJ deixa de ser problema

O erro é pensar `nome → descobrir CNPJ → consultar`. Não existe API grátis confiável que busque
CNPJ por nome.

A base da Receita **não é API de consulta — é a base inteira**, baixada e carregada no Postgres.
Você não *procura* o CNPJ: você **consulta a tabela**, e ele vem na linha, com telefone e e-mail.

```sql
SELECT razao_social, nome_fantasia, cnpj,
       ddd_1, telefone_1, correio_eletronico,
       logradouro, bairro, municipio
FROM receita_estabelecimentos
WHERE municipio             = :municipio
  AND cnae_fiscal_principal = :cnae      -- 9602501 = barbearia
  AND situacao_cadastral    = '02';      -- ATIVA
```

**Bônus:** o CNAE mata o bug de categoria de vez. `9602-5/01` é código oficial — sem substring,
sem palpite, sem "bar".

---

## 3. Política de scraping (decisão explícita)

**Não vamos raspar Google Maps nem Instagram.** O motivo principal não é jurídico — é que **não
funciona de forma sustentável**:

- **Instagram:** `instagram.com/{perfil}` bate em **login wall**. Raspar exigiria sessão logada
  com a **conta pessoal** — a mesma usada para mandar DM nos leads. O ban cairia na própria
  ferramenta de trabalho.
- **Google Maps:** bloqueio ativo (IP ban, captcha), layout muda, quebra toda semana.

**O que fazemos:** o Serper devolve o **link do perfil** + o **snippet da bio** (onde moram
telefone, linktree, "agende pelo WhatsApp"). O usuário chega no perfil manualmente e aborda.
Isso entrega o valor sem o passivo.

---

## 4. Fluxo final

```
Receita        →  CNPJ, telefone, e-mail, CNAE, ativa/baixada
       ↓
Geoapify       →  lat/lng + corrobora existência física
       ↓
Serper         →  websiteUrl, instagramUrl, bio-snippet
                  ─ ou NOT_FOUND_AFTER_SEARCH (lacuna confirmada)
       ↓
Web Analyzer   →  (só se tem site) qualidade → websiteIssues[]
                  extrai WhatsApp / e-mail / Insta de dentro do site
       ↓
Hermes decide  →  canal (WhatsApp / Insta DM / e-mail), serviço, prioridade, PREÇO
       ↓
Hermes redige  →  mensagem (OpenRouter, com fallback determinístico)
       ↓
Você aprova    →  human-in-the-loop (já existe)
       ↓
CRM registra   →  WON / LOST + motivo + valor
       ↓
       └──────→  LOOP DE APRENDIZADO realimenta score, canal e preço
```

### Encaixe nas 2 fases do Radar

- **Fase 1 (varredura leve) → só Receita.** SQL local: **custo zero, instantâneo**. Já entrega por
  categoria: nº de empresas **ativas**, % com telefone, % com e-mail. A comparação de segmentos
  passa a ter dado real (hoje é chute).
- **Fase 2 (enriquecimento) → só nos vencedores.** Geoapify + Serper + Web Analyzer.
  O gasto de Serper fica contido (já existe `serper-budget.ts`).

### Hierarquia de confiança (alimenta o `EvidenceEngine`, que já existe)

```
Telefone extraído do site da própria empresa   → HIGH
Telefone da Receita                            → MEDIUM   (oficial, mas pode ser do contador/velho)
Telefone do Geoapify (OSM)                     → MEDIUM
Telefone de snippet do Google                  → LOW  → REVIEW_REQUIRED
Qualquer coisa afirmada por LLM                → LOW  → REVIEW_REQUIRED (nunca ACCEPTED)
```

---

## 5. OpenRouter — análise

**Descoberta:** o `qwen-adapter.ts` **já é um cliente OpenRouter**, apenas dormente.

```ts
QWEN_BASE_URL → "https://openrouter.ai/api/v1/chat/completions"   // OpenAI-compatible
QWEN_MODEL    → "qwen/qwen3-32b"
Authorization: `Bearer ${apiKey}`
```

Adapter, testes, circuit breaker e quota diária: **tudo pronto**. Falta só configurar.

| | Veredicto |
|---|---|
| **Redação do Hermes** | ✅ **Plug direto, zero código.** OpenRouter tem **modelos gratuitos** (`:free`) → redação com LLM real a **custo zero**, e muito melhor em pt-BR que o 7B local |
| **Achar site/Insta com modelo web-grounded** (ex.: Perplexity Sonar) | ⚠️ **Não como fonte de verdade.** LLM devolve *afirmação*, não *evidência auditável* — pode alucinar telefone. Serper devolve o **link real**, é mais barato e verificável. Se usar, entra como `LOW` → `REVIEW_REQUIRED` |
| **Resolver o problema de dado** | ❌ **Não.** É inferência de LLM. Não tem base de empresas |

**Ação:** ativar por `.env`, sem código.

```env
QWEN_API_KEY=sk-or-v1-...
HERMES_EXTERNAL_AI_ENABLED=true
HERMES_EXTERNAL_DAILY_LIMIT=50
QWEN_MODEL=<modelo escolhido, pode ser :free>
```

---

## 6. Fases de implementação

### Fase 0 — `googleMapsUrl` *(rápido, desbloqueio imediato)*

- Deep-link `https://www.google.com/maps/search/?api=1&query=<nome>+<endereço>`.
- Popular `CompanyDTO.googleMapsUrl` (**campo já existe, hoje vazio**).
- Botão "Abrir no Google Maps" na lista do Radar.
- Captura manual vira `EvidenceSource.MANUAL` (já existe).

**Custo:** zero. **Risco:** zero.

---

### Fase 1 — Serper robusto *(dependência do #3 — sem isso o analyzer mente)*

> **Por que é obrigatório:** se o Serper escolhe o site errado, o Web Analyzer analisa **o site
> errado**, gera `websiteIssues[]` **falsos**, e o Hermes monta o pitch em cima de mentira.
> Você abordaria dizendo "seu site não é responsivo" sobre um site que **não é dela**.

1. **Anti-diretório.** Blocklist atual tem só 7 domínios. Expandir (`ruasdobrasil`, `apontador`,
   `econodata`, `cnpj.biz`, `hotfrog`, `cylex`, `kekanto`, `foursquare`…) **e** adicionar
   heurística: página que lista várias empresas ≠ site institucional.
2. **Rebaixar "bairro"** de âncora forte (+35) para sinal fraco. Diretório *sempre* cita o bairro
   → hoje diretório + telefone certo = 90 = **ACEITO como site oficial**. É o bug do "ruasdobrasil".
3. **Exigir prova de posse:** domínio compatível com o nome, ou telefone batendo **no próprio site**
   (não no snippet).
4. **Instagram de primeira classe:** promover o perfil a `instagramUrl` com evidência própria +
   **guardar o snippet da bio** como contexto do Hermes.
5. **Confirmar ausência** → `NOT_FOUND_AFTER_SEARCH` (o sinal que sustenta a tese de venda).

---

### Fase 2 — Ingestor da Receita *(#1 — o pesado; resolve contato de vez)*

1. **Download** dos ZIPs de Dados Abertos CNPJ (Empresas, Estabelecimentos, CNAEs).
2. **Recorte na carga** — não jogar ~60M de linhas no banco. Filtrar por **município + CNAEs**
   antes de inserir.
3. **Tabela de referência** `receita_estabelecimentos` (separada de `Company` — é fonte, não entidade).
4. **Mapa nicho → CNAE** *(validar antes de carregar — ver §8)*:

   | Nicho | CNAE |
   |---|---|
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
   | Pet shop / veterinária | 9609-2/07 · 7500-1/00 |

5. **Plugar como `EvidenceSource.CNPJ_REGISTRY`** — **já existe no enum**, nunca implementado.
6. **Match reverso** (empresas já no banco vindas do Geoapify): cruzar **localmente** por nome
   normalizado + município + logradouro usando `levenshtein`/`textSimilarity` (já existem no
   `serper-provider`). Match fraco **não vira dado** — vira `REVIEW_REQUIRED`.
7. **Refresh:** base publicada mensalmente. Prever recarga.

**Limitações honestas:** não traz website; telefone é o declarado à Receita (às vezes do contador,
às vezes velho). Mas comparado com OSM (55/60 vazias), não há competição.

---

### Fase 3 — Web Analyzer mais fundo *(#3 — vira o argumento de venda)*

Hoje só vê: `hasSsl`, `hasContactForm`, `seo`, `technologies`, `title`, `meta`.

Cada item novo vira um `websiteIssue[]` — que o Hermes **já consome** e transforma no
`mainArgument` da abordagem. Loop já existe; falta munição.

- **Mobile-friendly / responsivo** → *"seu site não funciona no celular"* (argumento matador)
- **Performance / tempo de carga** → *"seu site demora 8s pra abrir"*
- **Idade do site** (ano no rodapé, meta) → *"seu site é de 2016"*
- **Domínio parkeado / "em construção"** → lead quentíssimo
- **Plataforma detectada** (template Wix/WP genérico) → ângulo de redesign
- **Certificado expirado / HTTPS quebrado**
- **Todos os links sociais** (Instagram, Facebook, `wa.me`) → mais canais de contato

---

### Fase 4 — Precificação viva *(#4 — "nem caro nem barato demais")*

**Problema:** `PRICE_RULES` no `decision-engine.ts` é tabela fixa e cega.

```ts
LANDING_PAGE:  { min: 1800, max: 3500 }   // chutado uma vez, nunca revisado
INSTITUTIONAL: { min: 3500, max: 7500 }
```

Não olha porte, segmento, nem se a empresa já tem site.

> **Verdade incômoda:** o sistema **não pode saber o que é "barato demais" sem saber o seu custo.**
> Sem isso, qualquer número é chute. Por isso a Fase 4 **exige um input seu** (§8.3).

**Desenho em 4 camadas:**

1. **Piso (você define — obrigatório).** Seu custo/hora × horas estimadas por tipo de serviço =
   **preço mínimo aceitável**. O sistema **nunca** propõe abaixo disso. *Resolve "barato demais".*
2. **Teto (mercado).** Faixa de referência por serviço. *Resolve "caro demais".*
3. **Modulação por sinais** (que só existem depois das Fases 2 e 3):
   - **CNAE** → capacidade de pagar (clínica ≠ barbearia)
   - **`reviewsCount` / `rating`** → proxy de porte e movimento
   - **Já tem site?** → redesign ≠ zero-a-um
   - **Gravidade dos `websiteIssues`** → quanto pior o site atual, maior o valor de trocar
4. **Honestidade sobre incerteza.** Se os sinais são fracos (`UNKNOWN`), apresentar **faixa mais
   larga** e marcar *"a confirmar em diagnóstico"* — em vez de fingir precisão.

**Calibração final vem da Fase 5:** preço sem feedback é adivinhação.

---

### Fase 5 — Loop de aprendizado *(#5 — o ativo que você joga fora hoje)*

O CRM **já registra** `WON` / `LOST` + motivo da perda + valor da proposta. E o score **não aprende
nada** com isso.

Como é ferramenta **pessoal**, rodada toda semana, esse é o ativo mais valioso do sistema.

**Agregar outcome por dimensão:**
- **CNAE** → qual segmento responde e fecha
- **Canal** (WhatsApp / Insta / e-mail) → qual converte
- **Faixa de preço** → qual fecha
- **Tem site / não tem site** → qual tese vende mais
- **Banda de score** → o score está calibrado?

**Métricas:** taxa de resposta · taxa de reunião · taxa de fechamento · ticket médio fechado.

**Realimenta:** (a) score do Radar — prioriza CNAEs que respondem; (b) escolha de canal;
(c) faixa de preço (Fase 4).

> **Guarda-corpo obrigatório — não aprender ruído.** Com 5 contatos não se aprende nada. Enquanto
> a amostra por dimensão for menor que um mínimo (sugestão: **15–20**), o sistema deve exibir
> **"amostra insuficiente"** e **não** ajustar o score. Aprender cedo demais é pior que não aprender.

---

## 7. O que NÃO vamos fazer

- Raspar Google Maps ou Instagram (§3).
- Reescrever Hermes, evidence engine ou web analyzer — **estão corretos**; só recebem entrada vazia.
- Carregar a base completa da Receita sem recorte.
- Tratar `UNKNOWN` como lacuna digital. **Ausência não confirmada nunca é prova de falha.**
- Deixar LLM afirmar dado de contato como verdade (sempre `LOW` → revisão).
- Ajustar score com amostra estatisticamente irrelevante (§ Fase 5).

---

## 8. Decisões abertas (bloqueiam o início)

1. **Municípios** — só a sua cidade (qual?) ou uma região/estado? Define o tamanho da carga da Receita.
2. **CNAEs** — validar/ajustar o mapa da Fase 2 antes de carregar.
3. **Calibração de preço (Fase 4)** — preciso de três números seus:
   - seu **custo/hora** (ou quanto quer ganhar por hora)
   - **horas estimadas** por tipo de serviço (landing, institucional, redesign, sistema)
   - **ticket mínimo** que você aceita, abaixo do qual não vale a pena
4. **OpenRouter** — quer ativar já? Qual modelo (tem opções `:free`)?
5. **Ordem** — proposta: Fase 0 → 1 → 2 → 3 → 4 → 5. Confirmar ou repriorizar.

---

## 9. Resumo executivo

O sistema não está quebrado — está **sem combustível**. Toda a engenharia (Hermes, evidências, CRM,
aprovação, filtros, OpenRouter) já existe e funciona.

- A **Receita** resolve contato + segmento + empresa-viva, de graça e legal.
- O **Serper endurecido** resolve site + Instagram + **lacuna confirmada** (a tese de venda).
- O **Web Analyzer aprofundado** vira o **argumento** da abordagem.
- A **precificação em 4 camadas** para de chutar — com um piso que você define.
- O **loop de aprendizado** transforma a ferramenta em algo que **fica melhor a cada semana**.
- O **OpenRouter** liga a redação com LLM real, possivelmente a custo zero, sem escrever código.
