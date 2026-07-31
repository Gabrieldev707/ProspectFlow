import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Bot,
  Check,
  CircleUserRound,
  Coins,
  Database,
  Globe2,
  Eye,
  KeyRound,
  LogOut,
  MapPin,
  RefreshCw,
  RotateCcw,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserRound
} from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  RESPONSIBLE_USE_NOTICE,
  type CreditsSummaryDTO,
  type CreditTransactionDTO,
  type HermesDraftHealthDTO,
  type HermesDraftRuntimeDTO,
  type PaginatedDTO
} from "@prospectflow/shared";
import { Pagination } from "../components/Pagination.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { Modal } from "../components/Modal.js";
import { EmptyState, ErrorState, LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import { formatDateTime } from "../lib/labels.js";
import { useAuth } from "../lib/auth.js";
import {
  loadProspectingPreferences,
  resetProspectingPreferences,
  saveProspectingPreferences,
  type ProspectingPreferences
} from "../lib/settings.js";

const TX_LABELS: Record<string, string> = {
  CREDIT: "Crédito",
  DEBIT: "Consumo",
  REFUND: "Estorno"
};

type SettingsTab = "general" | "prospecting" | "integrations" | "credits" | "security";

interface RuntimeSettingsDTO {
  environment: "development" | "test" | "production";
  places: {
    provider: "geoapify" | "google" | "mock";
    configured: boolean;
    realDataOnly: boolean;
    attribution: string | null;
  };
  ai: {
    provider: "system" | "openai" | "mock";
    model: string | null;
    configured: boolean;
  };
  hermes: HermesDraftRuntimeDTO;
  limits: {
    maxSearchResults: number;
    placesTimeoutMs: number;
    websiteAnalysisTimeoutMs: number;
  };
}

const SETTINGS_TABS = [
  { id: "general", label: "Geral", description: "Perfil e organização", icon: Settings2 },
  { id: "prospecting", label: "Prospecção", description: "Padrões de pesquisa", icon: MapPin },
  { id: "integrations", label: "IA e integrações", description: "Providers e limites", icon: Sparkles },
  { id: "credits", label: "Créditos", description: "Saldo e consumo", icon: Coins },
  { id: "security", label: "Segurança", description: "Sessão e privacidade", icon: ShieldCheck }
] as const;

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Proprietário",
  MEMBER: "Membro"
};

function placesProviderLabel(provider: RuntimeSettingsDTO["places"]["provider"]): string {
  if (provider === "geoapify") return "Geoapify (OpenStreetMap)";
  if (provider === "google") return "Google Places";
  return "Provider de demonstração";
}

function placesProviderKeyHint(
  provider: RuntimeSettingsDTO["places"]["provider"]
): string {
  if (provider === "geoapify") return "Defina GEOAPIFY_API_KEY no ambiente do servidor.";
  if (provider === "google") return "Defina GOOGLE_PLACES_API_KEY no ambiente do servidor.";
  return "Habilite ALLOW_MOCK_PROVIDERS apenas em testes.";
}

function aiProviderLabel(provider: RuntimeSettingsDTO["ai"]["provider"]): string {
  if (provider === "openai") return "OpenAI";
  if (provider === "system") return "Motor interno";
  return "Provider de demonstração";
}

export function SettingsPage() {
  const { user, organization, logout } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<SettingsTab>("general");
  const [page, setPage] = useState(1);
  const [transactionType, setTransactionType] = useState("");
  const [preferences, setPreferences] = useState<ProspectingPreferences>(
    loadProspectingPreferences
  );
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"reset" | "logout" | null>(null);
  const [integrationDetail, setIntegrationDetail] = useState<"places" | "ai" | null>(null);
  const [selectedTransaction, setSelectedTransaction] =
    useState<CreditTransactionDTO | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [hermesFeedback, setHermesFeedback] = useState<HermesDraftHealthDTO | null>(null);
  const [hermesError, setHermesError] = useState<string | null>(null);

  const runtimeQuery = useQuery({
    queryKey: ["settings", "runtime"],
    queryFn: async () => (await api.get<RuntimeSettingsDTO>("/settings/runtime")).data
  });

  const creditsQuery = useQuery({
    queryKey: ["credits"],
    queryFn: async () => (await api.get<CreditsSummaryDTO>("/credits")).data,
    refetchInterval: 30_000
  });

  const transactionsQuery = useQuery({
    queryKey: ["credit-transactions", page, transactionType],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<CreditTransactionDTO>>("/credits/transactions", {
          params: { page, perPage: 15, ...(transactionType ? { type: transactionType } : {}) }
        })
      ).data,
    enabled: activeTab === "credits"
  });

  const runtime = runtimeQuery.data;
  const updateHermesProvider = useMutation({
    mutationFn: async (provider: HermesDraftRuntimeDTO["provider"]) =>
      (await api.post<HermesDraftRuntimeDTO>("/settings/hermes", { provider })).data,
    onSuccess: (hermes) => {
      setHermesError(null);
      setHermesFeedback(null);
      queryClient.setQueryData<RuntimeSettingsDTO>(["settings", "runtime"], (current) =>
        current ? { ...current, hermes } : current
      );
    },
    onError: (error) => setHermesError(apiErrorMessage(error))
  });
  const testHermesProvider = useMutation({
    mutationFn: async () =>
      (await api.post<HermesDraftHealthDTO>("/settings/hermes/test")).data,
    onSuccess: (health) => {
      setHermesError(null);
      setHermesFeedback(health);
    },
    onError: (error) => setHermesError(apiErrorMessage(error))
  });
  const creditData = transactionsQuery.data;
  const visibleTransactions = creditData?.items ?? [];
  const pageConsumption = visibleTransactions
    .filter((transaction) => transaction.type === "DEBIT")
    .reduce((sum, transaction) => sum + transaction.amount, 0);
  const credits = creditsQuery.data?.credits ?? organization?.credits ?? 0;
  const maxSearchResults = runtime?.limits.maxSearchResults ?? 60;
  const resultOptions = [20, 40, 60].filter((value) => value <= maxSearchResults);

  const updatePreference = <K extends keyof ProspectingPreferences>(
    key: K,
    value: ProspectingPreferences[K]
  ) => {
    setPreferences((current) => ({ ...current, [key]: value }));
    setSavedMessage(null);
  };

  const handleSavePreferences = () => {
    const normalized = {
      ...preferences,
      radiusKm: Math.min(100, Math.max(1, preferences.radiusKm)),
      maxResults: Math.min(maxSearchResults, Math.max(1, preferences.maxResults))
    };
    saveProspectingPreferences(normalized);
    setPreferences(normalized);
    setSavedMessage("Preferências salvas e prontas para a próxima pesquisa.");
  };

  const handleResetPreferences = () => {
    setPreferences(resetProspectingPreferences());
    setSavedMessage("Preferências restauradas para os valores padrão.");
    setConfirmAction(null);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout();
    navigate("/login");
  };

  return (
    <main className="page settings-page">
      <div className="page-header page-header-featured">
        <div>
          <span className="eyebrow">Workspace</span>
          <h1>Configurações</h1>
          <p>Gerencie seu ambiente, padrões de prospecção e consumo.</p>
        </div>
        <div className="settings-plan-summary">
          <span>{organization?.plan ?? "FREE"}</span>
          <strong>{credits.toLocaleString("pt-BR")} créditos</strong>
        </div>
      </div>

      <div className="settings-layout">
        <aside className="settings-sidebar">
          <div className="settings-profile-mini">
            <div className="settings-avatar" aria-hidden="true">
              {user?.name.slice(0, 2).toLocaleUpperCase("pt-BR") ?? "PF"}
            </div>
            <div>
              <strong>{user?.name}</strong>
              <span>{organization?.name}</span>
            </div>
          </div>

          <nav className="settings-nav" role="tablist" aria-label="Seções de configurações">
            {SETTINGS_TABS.map(({ id, label, description, icon: Icon }) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                aria-controls={`settings-panel-${id}`}
                className={activeTab === id ? "active" : ""}
                onClick={() => setActiveTab(id)}
              >
                <Icon size={17} />
                <span><strong>{label}</strong><small>{description}</small></span>
              </button>
            ))}
          </nav>

          <div className="settings-sidebar-footer">
            <ShieldCheck size={16} />
            <span>Dados protegidos por organização</span>
          </div>
        </aside>

        <div className="settings-content">
          {activeTab === "general" ? (
            <section id="settings-panel-general" role="tabpanel" className="settings-panel">
              <div className="settings-section-heading">
                <div><span className="eyebrow">Identidade</span><h2>Perfil e organização</h2><p>Informações da sua conta e do workspace ativo.</p></div>
              </div>

              <div className="settings-card-grid">
                <article className="settings-detail-card">
                  <div className="settings-detail-icon metric-icon-blue"><UserRound size={18} /></div>
                  <div className="settings-detail-heading"><h3>Perfil</h3><span>Conta pessoal</span></div>
                  <dl className="settings-detail-list">
                    <div><dt>Nome</dt><dd>{user?.name}</dd></div>
                    <div><dt>E-mail</dt><dd>{user?.email}</dd></div>
                    <div><dt>Membro desde</dt><dd>{user?.createdAt ? new Date(user.createdAt).toLocaleDateString("pt-BR") : "—"}</dd></div>
                  </dl>
                </article>

                <article className="settings-detail-card">
                  <div className="settings-detail-icon metric-icon-violet"><Building2 size={18} /></div>
                  <div className="settings-detail-heading"><h3>Organização</h3><span>Workspace atual</span></div>
                  <dl className="settings-detail-list">
                    <div><dt>Nome</dt><dd>{organization?.name}</dd></div>
                    <div><dt>Identificador</dt><dd className="settings-mono">{organization?.slug}</dd></div>
                    <div><dt>Seu acesso</dt><dd>{ROLE_LABELS[organization?.role ?? ""] ?? organization?.role}</dd></div>
                  </dl>
                </article>
              </div>

              <div className="settings-info-banner">
                <CircleUserRound size={19} />
                <div><strong>Conta conectada</strong><p>Você está usando o workspace <b>{organization?.name}</b> no plano {organization?.plan}.</p></div>
              </div>
            </section>
          ) : null}

          {activeTab === "prospecting" ? (
            <section id="settings-panel-prospecting" role="tabpanel" className="settings-panel">
              <div className="settings-section-heading">
                <div><span className="eyebrow">Produtividade</span><h2>Padrões de prospecção</h2><p>Estes valores serão preenchidos automaticamente em novas pesquisas.</p></div>
              </div>

              {savedMessage ? <div className="alert-success" role="status"><Check size={16} /> {savedMessage}</div> : null}

              <form
                className="settings-form-card"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSavePreferences();
                }}
              >
                <div className="settings-form-header"><MapPin size={18} /><div><h3>Localização padrão</h3><p>Reduza o preenchimento repetitivo ao criar pesquisas.</p></div></div>
                <div className="settings-form-body form-grid">
                  <div className="field">
                    <label htmlFor="settings-country">País</label>
                    <input id="settings-country" className="input" value={preferences.country} onChange={(event) => updatePreference("country", event.target.value)} required />
                  </div>
                  <div className="field">
                    <label htmlFor="settings-state">Estado</label>
                    <input id="settings-state" className="input" value={preferences.state} onChange={(event) => updatePreference("state", event.target.value)} required />
                  </div>
                  <div className="field full">
                    <label htmlFor="settings-city">Cidade padrão <span className="optional-label">opcional</span></label>
                    <input id="settings-city" className="input" placeholder="Ex.: São Paulo" value={preferences.city} onChange={(event) => updatePreference("city", event.target.value)} />
                  </div>
                  <div className="field">
                    <div className="field-label-row"><label htmlFor="settings-radius">Raio padrão</label><span className="field-value">{preferences.radiusKm} km</span></div>
                    <input id="settings-radius" type="range" className="range-input" min={1} max={100} value={preferences.radiusKm} onChange={(event) => updatePreference("radiusKm", Number(event.target.value))} />
                    <div className="range-labels"><span>1 km</span><span>100 km</span></div>
                  </div>
                  <div className="field">
                    <label htmlFor="settings-results">Quantidade de resultados</label>
                    <select id="settings-results" className="select" value={preferences.maxResults} onChange={(event) => updatePreference("maxResults", Number(event.target.value))}>
                      {resultOptions.map((value) => <option key={value} value={value}>{value} empresas</option>)}
                    </select>
                    <span className="field-hint">Limite atual do servidor: {maxSearchResults}</span>
                  </div>
                </div>
                <div className="settings-form-actions">
                  <button type="button" className="btn" onClick={() => setConfirmAction("reset")}><RotateCcw size={15} /> Restaurar padrões</button>
                  <button type="submit" className="btn btn-primary"><Check size={15} /> Salvar preferências</button>
                </div>
              </form>
            </section>
          ) : null}

          {activeTab === "integrations" ? (
            <section id="settings-panel-integrations" role="tabpanel" className="settings-panel">
              <div className="settings-section-heading settings-heading-row">
                <div><span className="eyebrow">Infraestrutura</span><h2>IA e integrações</h2><p>Status seguro dos serviços usados pelo ProspectFlow.</p></div>
                <button type="button" className="btn btn-sm" onClick={() => void runtimeQuery.refetch()} disabled={runtimeQuery.isFetching}><RefreshCw size={14} className={runtimeQuery.isFetching ? "spin-icon" : ""} /> Atualizar</button>
              </div>

              {runtimeQuery.isLoading ? <LoadingState label="Verificando integrações..." /> : runtimeQuery.isError ? (
                <ErrorState message={apiErrorMessage(runtimeQuery.error)} onRetry={() => void runtimeQuery.refetch()} />
              ) : runtime ? (
                <div className="integration-grid">
                  <article className="integration-card">
                    <div className="integration-logo integration-logo-google"><Globe2 size={21} /></div>
                    <div className="integration-card-heading"><div><h3>{placesProviderLabel(runtime.places.provider)}</h3><p>Descoberta de empresas e locais</p></div><span className={runtime.places.configured ? "integration-status connected" : "integration-status attention"}>{runtime.places.configured ? "Configurado" : "Atenção"}</span></div>
                    <div className="integration-meta"><span>Provider ativo</span><strong>{placesProviderLabel(runtime.places.provider)}</strong></div>
                    <div className="integration-meta"><span>Status</span><strong>{runtime.places.configured ? "Configurado" : "Não configurado"}</strong></div>
                    <div className="integration-meta"><span>Política de dados</span><strong>{runtime.places.realDataOnly ? "Somente dados reais" : "Modo demonstração permitido"}</strong></div>
                    <p className="integration-note">{runtime.places.configured ? "Pronto para executar pesquisas." : placesProviderKeyHint(runtime.places.provider)}</p>
                    {runtime.places.attribution ? (
                      <p className="integration-note">{runtime.places.attribution}</p>
                    ) : null}
                    <p className="integration-note muted">
                      Alternável via PLACES_PROVIDER (geoapify ou google) — o Google Places permanece disponível como opção.
                    </p>
                    <button type="button" className="integration-detail-button" onClick={() => setIntegrationDetail("places")}><Eye size={14} /> Ver detalhes</button>
                  </article>

                  <article className="integration-card">
                    <div className="integration-logo integration-logo-ai"><Sparkles size={21} /></div>
                    <div className="integration-card-heading"><div><h3>{aiProviderLabel(runtime.ai.provider)}</h3><p>Diagnósticos e mensagens comerciais</p></div><span className={runtime.ai.configured ? "integration-status connected" : "integration-status attention"}>{runtime.ai.configured ? "Configurado" : "Atenção"}</span></div>
                    <div className="integration-meta"><span>Provider</span><strong>{runtime.ai.provider}</strong></div>
                    <div className="integration-meta"><span>Modelo</span><strong>{runtime.ai.model ?? "Regras e templates internos"}</strong></div>
                    <p className="integration-note">{runtime.ai.configured ? "Geração de conteúdo disponível." : "Configure a credencial do provider no servidor."}</p>
                    <button type="button" className="integration-detail-button" onClick={() => setIntegrationDetail("ai")}><Eye size={14} /> Ver detalhes</button>
                  </article>

                  <article className="integration-card hermes-integration-card">
                    <div className="integration-logo integration-logo-hermes"><Bot size={21} /></div>
                    <div className="integration-card-heading"><div><h3>Redator Hermes</h3><p>Texto local com fallback determinístico</p></div><span className={runtime.hermes.configured ? "integration-status connected" : "integration-status attention"}>{runtime.hermes.configured ? "Configurado" : "Atenção"}</span></div>
                    <div className="field hermes-provider-field">
                      <label htmlFor="hermes-draft-provider">Modo de redação</label>
                      <select
                        id="hermes-draft-provider"
                        className="select"
                        value={runtime.hermes.provider}
                        disabled={updateHermesProvider.isPending}
                        onChange={(event) => updateHermesProvider.mutate(event.target.value as HermesDraftRuntimeDTO["provider"])}
                      >
                        <option value="system">Sistema determinístico</option>
                        <option value="ollama">Ollama local</option>
                        <option value="external" disabled={!runtime.hermes.externalEnabled}>API externa (opt-in)</option>
                      </select>
                    </div>
                    <div className="integration-meta"><span>Modelo</span><strong>{runtime.hermes.model ?? "Templates locais"}</strong></div>
                    <div className="integration-meta"><span>Fallback</span><strong>Sistema determinístico</strong></div>
                    <p className="integration-note">O CRM continua operacional mesmo quando o redator selecionado estiver indisponível.</p>
                    {hermesFeedback ? (
                      <div className={hermesFeedback.healthy ? "hermes-health-result healthy" : "hermes-health-result fallback"} role="status">
                        <strong>{hermesFeedback.healthy ? "Redator operacional" : "Fallback ativo"}</strong>
                        <span>{hermesFeedback.message} · {hermesFeedback.latencyMs} ms</span>
                      </div>
                    ) : null}
                    {hermesError ? <p className="field-error" role="alert">{hermesError}</p> : null}
                    <button type="button" className="integration-detail-button" disabled={testHermesProvider.isPending || updateHermesProvider.isPending} onClick={() => testHermesProvider.mutate()}>
                      <RefreshCw size={14} className={testHermesProvider.isPending ? "spin-icon" : ""} /> Testar redator local
                    </button>
                  </article>
                </div>
              ) : null}

              {runtime ? (
                <div className="settings-runtime-strip">
                  <div><Database size={16} /><span>Ambiente</span><strong>{runtime.environment}</strong></div>
                  <div><MapPin size={16} /><span>Limite por pesquisa</span><strong>{runtime.limits.maxSearchResults}</strong></div>
                  <div><Globe2 size={16} /><span>Timeout de sites</span><strong>{Math.round(runtime.limits.websiteAnalysisTimeoutMs / 1000)}s</strong></div>
                </div>
              ) : null}

              <div className="security-note"><KeyRound size={18} /><div><strong>Chaves protegidas</strong><p>Credenciais são configuradas no ambiente do servidor e nunca são enviadas ao navegador.</p></div></div>
            </section>
          ) : null}

          {activeTab === "credits" ? (
            <section id="settings-panel-credits" role="tabpanel" className="settings-panel">
              <div className="settings-section-heading">
                <div><span className="eyebrow">Consumo</span><h2>Créditos</h2><p>Acompanhe seu saldo e o histórico de operações.</p></div>
              </div>

              <div className="credits-summary-grid">
                <article className="credit-balance-card"><Coins size={22} /><span>Saldo disponível</span><strong>{credits.toLocaleString("pt-BR")}</strong><small>créditos</small></article>
                <article className="credit-summary-card"><span>Plano atual</span><strong>{creditsQuery.data?.plan ?? organization?.plan}</strong><small>Workspace {organization?.name}</small></article>
                <article className="credit-summary-card"><span>Movimentações</span><strong>{creditData?.total ?? "—"}</strong><small>transações registradas</small></article>
                <article className="credit-summary-card"><span>Consumo nesta página</span><strong>{pageConsumption}</strong><small>créditos utilizados</small></article>
              </div>

              <div className="card credit-history-card">
                <div className="card-header settings-heading-row"><div><h3>Extrato de créditos</h3><p className="muted small">Entradas, consumos e estornos</p></div><select className="select credit-type-filter" aria-label="Filtrar tipo de transação" value={transactionType} onChange={(event) => { setTransactionType(event.target.value); setPage(1); }}><option value="">Todos os tipos</option><option value="CREDIT">Créditos</option><option value="DEBIT">Consumos</option><option value="REFUND">Estornos</option></select></div>
                {transactionsQuery.isLoading ? <LoadingState /> : transactionsQuery.isError ? (
                  <ErrorState message={apiErrorMessage(transactionsQuery.error)} onRetry={() => void transactionsQuery.refetch()} />
                ) : !creditData || visibleTransactions.length === 0 ? (
                  <EmptyState title={transactionType ? "Nenhuma movimentação deste tipo" : "Nenhuma transação registrada"} />
                ) : (
                  <>
                    <div className="table-wrap"><table className="table credit-table"><thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th>Valor</th><th><span className="sr-only">Detalhes</span></th></tr></thead><tbody>{visibleTransactions.map((transaction) => <tr key={transaction.id}><td className="muted">{formatDateTime(transaction.createdAt)}</td><td><span className={`badge ${transaction.type === "DEBIT" ? "badge-red" : "badge-green"}`}>{TX_LABELS[transaction.type] ?? transaction.type}</span></td><td>{transaction.description}</td><td className={transaction.type === "DEBIT" ? "credit-value debit" : "credit-value credit"}>{transaction.type === "DEBIT" ? "−" : "+"}{transaction.amount}</td><td><button type="button" className="table-open-button" aria-label={`Ver detalhes de ${transaction.description}`} onClick={() => setSelectedTransaction(transaction)}><Eye size={15} /></button></td></tr>)}</tbody></table></div>
                    <Pagination page={creditData.page} totalPages={creditData.totalPages} total={creditData.total} onPageChange={setPage} />
                  </>
                )}
              </div>
            </section>
          ) : null}

          {activeTab === "security" ? (
            <section id="settings-panel-security" role="tabpanel" className="settings-panel">
              <div className="settings-section-heading">
                <div><span className="eyebrow">Proteção</span><h2>Segurança e privacidade</h2><p>Gerencie sua sessão e revise as práticas de uso responsável.</p></div>
              </div>

              <article className="security-session-card">
                <div className="security-session-icon"><ShieldCheck size={22} /></div>
                <div className="security-session-copy"><div><h3>Sessão atual</h3><span className="integration-status connected">Ativa</span></div><p>Conectado como <strong>{user?.email}</strong>. O acesso utiliza token de curta duração e refresh token rotativo.</p></div>
                <button type="button" className="btn btn-danger" onClick={() => setConfirmAction("logout")}><LogOut size={15} /> Encerrar sessão</button>
              </article>

              <div className="security-feature-grid">
                <div><ShieldCheck size={18} /><strong>Isolamento por organização</strong><span>Consultas e dados sempre vinculados ao workspace ativo.</span></div>
                <div><KeyRound size={18} /><strong>Credenciais protegidas</strong><span>Chaves externas permanecem somente no servidor.</span></div>
                <div><Database size={18} /><strong>Validação de entrada</strong><span>Contratos da API validados antes do processamento.</span></div>
              </div>

              <div className="responsible-use-card"><ShieldAlert size={20} /><div><strong>Uso responsável</strong><p>{RESPONSIBLE_USE_NOTICE}</p></div></div>
            </section>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={confirmAction !== null}
        title={confirmAction === "logout" ? "Encerrar esta sessão?" : "Restaurar preferências padrão?"}
        description={
          confirmAction === "logout"
            ? "Você precisará informar suas credenciais novamente para acessar o ProspectFlow."
            : "País, estado, cidade, raio e quantidade de resultados voltarão aos valores iniciais."
        }
        confirmLabel={confirmAction === "logout" ? "Encerrar sessão" : "Restaurar padrões"}
        tone={confirmAction === "logout" ? "danger" : "warning"}
        loading={loggingOut}
        onClose={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction === "logout") void handleLogout();
          else handleResetPreferences();
        }}
      />

      <Modal
        open={integrationDetail !== null && Boolean(runtime)}
        title={
          integrationDetail === "places" && runtime
            ? placesProviderLabel(runtime.places.provider)
            : "Geração de conteúdo"
        }
        description="Detalhes operacionais exibidos sem revelar credenciais."
        eyebrow="Diagnóstico de integração"
        icon={integrationDetail === "places" ? <Globe2 size={19} /> : <Sparkles size={19} />}
        onClose={() => setIntegrationDetail(null)}
        footer={<button type="button" className="btn btn-primary" data-autofocus onClick={() => setIntegrationDetail(null)}>Entendi</button>}
      >
        {runtime && integrationDetail ? (
          <div className="modal-detail-stack">
            <div className="modal-status-hero">
              <span className={integrationDetail === "places" ? "integration-logo integration-logo-google" : "integration-logo integration-logo-ai"}>
                {integrationDetail === "places" ? <Globe2 size={21} /> : <Sparkles size={21} />}
              </span>
              <div><strong>{integrationDetail === "places" ? placesProviderLabel(runtime.places.provider) : aiProviderLabel(runtime.ai.provider)}</strong><span className={(integrationDetail === "places" ? runtime.places.configured : runtime.ai.configured) ? "integration-status connected" : "integration-status attention"}>{(integrationDetail === "places" ? runtime.places.configured : runtime.ai.configured) ? "Operacional" : "Configuração necessária"}</span></div>
            </div>
            <dl className="modal-detail-list">
              {integrationDetail === "places" ? (
                <>
                  <div><dt>Provider ativo</dt><dd>{placesProviderLabel(runtime.places.provider)}</dd></div>
                  <div><dt>Status</dt><dd>{runtime.places.configured ? "Configurado" : "Não configurado"}</dd></div>
                  <div><dt>Política de dados</dt><dd>{runtime.places.realDataOnly ? "Somente dados reais" : "Demonstração permitida"}</dd></div>
                  <div><dt>Timeout de requisição</dt><dd>{Math.round(runtime.limits.placesTimeoutMs / 1000)} segundos</dd></div>
                  <div><dt>Limite por pesquisa</dt><dd>{runtime.limits.maxSearchResults} empresas</dd></div>
                  {runtime.places.attribution ? (
                    <div><dt>Atribuição</dt><dd>{runtime.places.attribution}</dd></div>
                  ) : null}
                </>
              ) : (
                <>
                  <div><dt>Provider ativo</dt><dd>{runtime.ai.provider}</dd></div>
                  <div><dt>Modelo</dt><dd>{runtime.ai.model ?? "Motor interno"}</dd></div>
                  <div><dt>Credencial</dt><dd>{runtime.ai.configured ? "Configurada no servidor" : "Não configurada"}</dd></div>
                  <div><dt>Exposição no navegador</dt><dd>Nenhuma</dd></div>
                </>
              )}
            </dl>
            <div className="modal-safe-note"><ShieldCheck size={16} /><span>Chaves e valores sensíveis nunca são retornados por este endpoint.</span></div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={selectedTransaction !== null}
        title="Detalhes da movimentação"
        description="Informações completas do lançamento de créditos."
        eyebrow="Extrato de créditos"
        icon={<Coins size={19} />}
        size="sm"
        onClose={() => setSelectedTransaction(null)}
        footer={<button type="button" className="btn btn-primary" data-autofocus onClick={() => setSelectedTransaction(null)}>Fechar</button>}
      >
        {selectedTransaction ? (
          <dl className="modal-detail-list transaction-detail-list">
            <div><dt>Identificador</dt><dd className="settings-mono">{selectedTransaction.id}</dd></div>
            <div><dt>Data e hora</dt><dd>{formatDateTime(selectedTransaction.createdAt)}</dd></div>
            <div><dt>Tipo</dt><dd>{TX_LABELS[selectedTransaction.type] ?? selectedTransaction.type}</dd></div>
            <div><dt>Descrição</dt><dd>{selectedTransaction.description}</dd></div>
            <div><dt>Valor</dt><dd className={selectedTransaction.type === "DEBIT" ? "credit-value debit" : "credit-value credit"}>{selectedTransaction.type === "DEBIT" ? "−" : "+"}{selectedTransaction.amount} créditos</dd></div>
            {selectedTransaction.referenceType ? <div><dt>Referência</dt><dd>{selectedTransaction.referenceType}{selectedTransaction.referenceId ? ` · ${selectedTransaction.referenceId}` : ""}</dd></div> : null}
          </dl>
        ) : null}
      </Modal>
    </main>
  );
}
