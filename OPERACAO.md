# OPERAÇÃO — comandos de prospecção

> Playbook operacional do ProspectFlow. Escrito para ser lido por um agente
> (Claude Code, Codex) **e** por você. Quando disser **"hora de captar"**, o
> agente lê este arquivo e executa o bloco correspondente.
>
> **Regra que não se quebra:** nenhuma mensagem é enviada por agente. O agente
> prepara e deixa PENDENTE; quem aprova e envia é o operador.

---

## Ambiente

| Item | Valor |
|---|---|
| Web | <http://localhost:5173> |
| API | <http://localhost:3334> · Swagger em `/docs` |
| Subir tudo | `pnpm dev` na raiz — **nunca `docker compose up`** (ver §Armadilhas) |
| Conta | `gabrielazevedoxx+prospect@gmail.com` |
| Banco | PostgreSQL 17 **nativo** do Windows, porta 5432 |
| Redis | container `prospectflow-redis` |
| Redator | Ollama local, `qwen2.5:7b-instruct` — custo zero por mensagem |

---

## `hora de captar` — varredura de uma cidade

Quando o operador disser **"hora de captar"** seguido de uma cidade (ou pedir
"capta em X"), executar nesta ordem:

### 1. Dimensionar antes de gastar

```sql
SELECT COUNT(DISTINCT telefone1) AS contatos,
       COUNT(DISTINCT telefone1) FILTER (WHERE "dataSituacao" >= CURRENT_DATE - INTERVAL '24 months') AS novos_24m
FROM receita_estabelecimentos
WHERE municipio = '<CIDADE SEM ACENTO E EM CAIXA ALTA>'
  AND uf = '<UF>' AND "situacaoCadastral" = '02'
  AND telefone1 IS NOT NULL AND telefone1 <> '';
```

Contar **telefone distinto**, nunca linha de empresa: existe caso real de 125
CNPJs dividindo um telefone só (grupo ou contador). Isso é 1 contato.

### 2. Criar e rodar a pesquisa

Uma por nicho. Nichos que valem em cidade do interior: `hotel`, `restaurante`,
`odontologia`, `clinica`, `advocacia`, `contabilidade`, `estetica`.

```
POST /api/v1/searches   {"name":"<nicho> - <Cidade>","niche":"<nicho>","city":"<Cidade>","state":"<UF>"}
POST /api/v1/searches/{id}/run     ← SEM header Content-Type (a rota não tem corpo)
```

Acompanhar até `COMPLETED`. O JWT expira em **15 minutos** — varredura longa
precisa renovar pelo `/auth/refresh`.

### 3. Enriquecer (custa dinheiro — confirmar o limite antes)

```bash
pnpm --filter @prospectflow/worker places:enrich -- --limit=<N> --city=<Cidade>
```

Uma consulta paga do Serper por empresa. Traz nota, avaliações e serve de
**contraprova de site**: ~30% dos leads marcados "sem site" têm site, e abordar
assim queima o lead na primeira frase.

Depois, sempre:

```bash
pnpm --filter @prospectflow/worker places:fix
```

Devolve ao funil quem foi marcado com "site" que era diretório ou plataforma
(JusBrasil, iMedicina, odontologia.net.br). Quem depende de plataforma alheia é
o **melhor** lead, não o pior.

### 4. Ranquear o que sobrou

```sql
SELECT c.name, c.city, c.phone, c.rating, c."reviewsCount"
FROM companies c JOIN organizations o ON o.id = c."organizationId"
WHERE o.name = 'Gabriel Azevedo'
  AND c."websiteStatus" = 'NOT_FOUND_AFTER_SEARCH'
  AND c."reviewsCount" >= 25
ORDER BY c."reviewsCount" DESC;
```

**Lead quente = três coisas juntas:** ausência de site *verificada* + reputação
comprovada por avaliações + canal de contato. Faltando uma, não é quente.

### 5. Encher a fila de aprovação

```
POST /api/v1/hermes/analyze/{opportunityId}
```

~88 s por lead (Ollama local). Gera decisão, preço e rascunho, e deixa
**PENDENTE**. O agente **para aqui**.

---

## `revisar fila` — o que o operador faz

1. Abrir **Aprovações** na web
2. Conferir a mensagem: ela vai sair com o **seu** nome — assine antes de enviar
3. Conferir o canal: WhatsApp é o principal; Instagram é reforço
4. Aprovar → o Click-to-Chat abre o canal → **você** envia

---

## `status` — saúde da operação

```sql
SELECT COUNT(*) AS leads,
       COUNT(*) FILTER (WHERE rating IS NOT NULL) AS com_nota,
       COUNT(*) FILTER (WHERE "websiteStatus" = 'NOT_FOUND_AFTER_SEARCH'
                          AND "reviewsCount" >= 25) AS quentes
FROM companies c JOIN organizations o ON o.id = c."organizationId"
WHERE o.name = 'Gabriel Azevedo';
```

---

## `proposta` — do lead ao PDF

```
POST /api/v1/proposals                         {"opportunityId","companyId","selectedService","title"}
POST /api/v1/proposals/{id}/generate-scope     {"apply": true}    ← sem apply nada é gravado
POST /api/v1/proposals/{id}/generate-content
GET  /api/v1/proposals/{id}/pdf
```

O escopo já vem precificado pela âncora do catálogo e com os entregáveis do
nicho (pousada ganha reserva direta; clínica ganha convênios). Serviço que exige
revisão manual **não** recebe preço automático.

---

## Armadilhas conhecidas — ler antes de mexer

**Dois PostgreSQL disputam a 5432.** O nativo do Windows tem TODOS os dados +
6,6 milhões de linhas da Receita. O do Docker está **vazio** e o
`docker-compose.yml` aponta os containers para ele. Subir por Docker faz os
dados sumirem da tela. Use `pnpm dev`.

**`prisma migrate dev` pede reset e apagaria a base.** Nunca aceitar. As
migrations já estão aplicadas; se precisar, `pnpm db:deploy`.

**A porta 3333 é do projeto Direito Vivo.** O ProspectFlow usa a **3334**.

**Município na Receita não tem acento.** A busca já normaliza, mas em SQL cru
escreva `SOLANEA`, `MOSSORO`, `SAO BENTO`.

**`apps/worker/receita-data/` tem ~21 GB.** Está no `.gitignore` — não remover
essa linha.

---

## O que um agente NUNCA faz aqui

- Enviar mensagem, DM ou e-mail para empresa
- Aprovar item da fila
- Rodar enriquecimento pago sem limite confirmado pelo operador
- Aceitar `prisma migrate reset`
- Alterar preço do catálogo sem o operador pedir
- Assinar mensagem com nome inventado (há guarda no código, mas a regra é esta)

---

## Backups

`C:\Dev\Backups-Importantes\prospectflow-db\` — `pg_dump` do PostgreSQL **17**
(o cliente 16 dá erro de versão).
