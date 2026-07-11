# CRM intelligence em modo single-user

O ProspectFlow opera atualmente em modo single-user, mas preserva a arquitetura multi-tenant.

No cadastro, uma organização padrão é criada para o proprietário. No login e na renovação da sessão, a associação mais antiga é selecionada automaticamente. A interface não precisa exibir seletor de organização, convites, equipe ou permissões avançadas. O `organizationId` continua obrigatório em todas as consultas para garantir isolamento e permitir uma evolução futura para SaaS.

## Transições do CRM

Use `GET /api/v1/opportunities/:id/transitions` para obter apenas os próximos estados permitidos. Cada opção informa `requiresConfirmation`.

Use `POST /api/v1/opportunities/:id/status` para mover uma oportunidade:

```json
{
  "to": "LOST",
  "confirmed": true,
  "lossReason": "Sem orçamento neste trimestre",
  "note": "Retomar em outubro"
}
```

Movimentos para `WON`, `LOST` e `ARCHIVED` exigem `confirmed: true`. `LOST` também exige `lossReason`. Toda mudança cria uma atividade `STATUS_CHANGE` com status anterior, novo status, data, observação e motivo da perda. O update do status e o histórico são gravados na mesma transação.

O `PATCH /api/v1/opportunities/:id` continua aceitando `status` por compatibilidade, junto de `statusConfirmed`, `statusNote` e `lossReason`, mas novas integrações devem preferir o endpoint dedicado.

## Score e recomendação

`OpportunityDTO` agora inclui:

- `scoreBreakdown`: sinais com `code`, `label`, `category`, `value` e `reason`;
- `scorePositivePoints` e `scoreNegativePoints`;
- `scoreConfidence`, `scoreConfidenceReason` e `scoreMissingInformation`;
- `recommendationAlternatives`, `recommendationConfidence`, `recommendationReasons` e `recommendationMissingInformation`.

Score e recomendação são determinísticos e não utilizam IA. Quando os sinais não sustentam uma recomendação específica, o serviço retorna `UNKNOWN`, que deve ser apresentado como “Levantamento necessário”.

## Filtros disponíveis

Empresas aceitam nome, categoria, subcategoria, cidade, bairro, estado, telefone, WhatsApp, website, Instagram, nota mínima, avaliações mínimas, fonte, fonte da pesquisa, status do negócio, análise, período de coleta e ordenação.

Oportunidades aceitam intervalo de score, prioridade, confiança, serviço, status, saúde do site, canais de contato, favorito, cidade, bairro, categoria, avaliações mínimas, período da última atividade, dias sem contato e ordenação por score, avaliações, nota, recência ou inatividade.

Querystrings vazias são tratadas como ausentes. Todos os endpoints mantêm paginação e isolamento por organização.

## Dashboard

`GET /api/v1/dashboard/summary` retorna contagens atuais, marcos efetivamente atingidos, taxas de resposta/reunião/fechamento, valores de propostas, oportunidades sem contato e follow-ups atrasados. Taxas sem denominador são `null`; a interface deve mostrar “Ainda não há dados suficientes.”, e não `0%`.

## Instruções para integração do frontend

1. Substituir selects com todos os status pela lista retornada em `/:id/transitions`.
2. Abrir confirmação para opções com `requiresConfirmation: true`; solicitar motivo ao mover para `LOST`.
3. Exibir “Bairro não informado” quando `company.district` for `null`.
4. Renderizar o breakdown preservando o sinal de `value` e agrupar por `category`.
5. Exibir confiança e dados ausentes tanto no score quanto na recomendação.
6. Mapear `UNKNOWN` para “Levantamento necessário”.
7. Adicionar os filtros gradualmente usando os nomes documentados nos schemas compartilhados.
8. Usar as taxas retornadas pela API; quando forem `null`, mostrar “Ainda não há dados suficientes.”.

Não é necessário alterar o design geral das telas para integrar esses contratos.
