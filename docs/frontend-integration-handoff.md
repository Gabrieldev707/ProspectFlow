# Frontend integration handoff — CRM Intelligence

Branch: `feature/crm-intelligence-frontend-integration`.

Esta entrega prepara a integração funcional. O acabamento visual deve preservar os contratos, hooks e fluxos abaixo.

## API client

O client central está em `apps/web/src/services/crm-intelligence-api.ts` e usa a instância Axios autenticada existente.

Funções principais:

- `listOpportunities`, `getOpportunity`, `getOpportunityTransitions` e `updateOpportunityStatus`;
- `getCRMBoard`, `listActivities` e `createActivity`;
- `listCompanies` e `getCompany`;
- `getDashboardSummary`, `getDashboardFunnel`, `getDashboardServices`, `getDashboardCities` e `getRecentActivities`.

`compactQueryParams` remove valores `undefined`, `null` e strings vazias antes da requisição.

## Query keys e hooks

As chaves ficam em `apps/web/src/hooks/query-keys.ts`. Nunca use strings avulsas para os recursos integrados.

Hooks disponíveis em `apps/web/src/hooks/use-crm-intelligence.ts`:

- `useDashboardSummary`;
- `useDashboardFunnel`;
- `useDashboardServices`;
- `useDashboardCities`;
- `useRecentActivities`;
- `useOpportunities`;
- `useOpportunity`;
- `useOpportunityTransitions`;
- `useUpdateOpportunityStatus`;
- `useCRMBoard`;
- `useActivities`;
- `useCompanies`;
- `useCompany`.

Após uma mudança de status, `invalidateCRMIntelligence` invalida oportunidades, transições, CRM, atividades, dashboard e empresa. Não há atualização otimista do status: a validação depende do estado mais recente do servidor e um rollback local poderia apresentar uma transição que nunca foi aceita.

Exemplo:

```tsx
const transitions = useOpportunityTransitions(opportunity.id, dialogOpen);
const updateStatus = useUpdateOpportunityStatus();

updateStatus.mutate({
  opportunityId: opportunity.id,
  companyId: opportunity.companyId,
  input: { to: "REVIEWED", confirmed: false }
});
```

## Componentes funcionais

- `StatusTransitionDialog`: consulta as transições e coordena o fluxo.
- `LostReasonDialog`: exige motivo e confirmação.
- `ContactedDialog`: captura canal, nota e próximo follow-up.
- `MeetingDialog`: captura data, hora, local/link e nota.
- `OpportunityScoreBreakdown`: mostra sinais e somas calculadas pelo backend.
- `RecommendationDetails`: mostra recomendação, alternativas e razões.
- `ConfidenceBadge` e `MissingDataList`.
- `OpportunityFilters` e `CompanyFilters`.
- `ContactActionButtons`.
- `DataSourceBadge`: está pronto, mas `CompanyDTO` ainda não expõe o provider da empresa; usar apenas quando uma fonte estiver disponível no contrato da tela.

Os componentes utilizam `Modal`, botões e campos já existentes. As classes novas em `global.css` são somente estruturais.

## Fluxo de status

O frontend não possui matriz própria. As opções vêm de:

```text
GET /opportunities/:id/transitions
```

E a mudança usa:

```text
POST /opportunities/:id/status
```

`WON`, `LOST` e `ARCHIVED` respeitam `requiresConfirmation`. `LOST` exige motivo. Os planos complementares ficam em `crm-status-activities.ts`:

- `PHONE` é persistido como atividade `CALL`;
- `OTHER` é persistido como `NOTE`;
- `CONTACTED` pode criar contato e follow-up;
- `MEETING` cria a atividade agendada.

O status é atualizado antes das atividades complementares. Se uma atividade falhar, o hook informa que o status foi salvo e invalida todas as queries para refletir o estado real.

## Filtros e URL

`OpportunitiesPage` e `CompaniesPage` usam a URL como fonte de verdade. Isso preserva filtros ao abrir detalhes e voltar. Alterar qualquer filtro remove `page`, e busca textual usa `useDeferredValue`.

Nomes reais de saúde e atividade:

- `weakWebsite` e `websiteDown`;
- `lastActivityFrom` e `lastActivityTo`;
- `noContactDays`;
- `analyzed`;
- `sortBy` e `sortOrder`.

Não enviar strings vazias.

## Mapeadores de apresentação

`apps/web/src/lib/crm-presentation.ts` contém apenas formatação:

- localização e fallback “Bairro não informado”;
- motivo principal de score e recomendação;
- confiança e dados ausentes;
- canais disponíveis;
- última atividade;
- tempo decorrido;
- taxa anulável.

Taxa `null` deve continuar sendo exibida como “Ainda não há dados suficientes.”.

`formatTimeInStatus` recebe uma referência de data, mas o backend ainda não fornece `statusChangedAt`. Não rotule `updatedAt` como tempo exato no status sem antes adicionar esse contrato; a tela atual não faz essa associação enganosa.

## Estados esperados

- Queries: loading local, erro com retry e empty state existente.
- Transições: loading enquanto consulta opções, erro da API dentro do modal e bloqueio durante envio.
- Atividade complementar: erro parcial deixa claro que o status já foi salvo.
- Filtros: URL vazia representa o estado padrão.

## Performance

Todas as páginas passaram a usar `React.lazy` em `App.tsx`. Com isso, Dashboard e Recharts ficam fora do chunk inicial e cada rota é carregada sob demanda.

## Pendências visuais para Claude Code

- Refinar hierarquia e responsividade dos filtros avançados.
- Melhorar apresentação das categorias do breakdown sem alterar valores.
- Refinar o seletor de transições e os três diálogos especializados.
- Definir tratamento visual consistente para confiança e dados ausentes.
- Adaptar tabelas para mobile.
- Integrar `DataSourceBadge` quando o provider estiver disponível no DTO da tela.
- Não reintroduzir selects com todos os status nem regras locais de score/recomendação.
