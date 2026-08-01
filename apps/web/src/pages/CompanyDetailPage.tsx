import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Globe,
  Instagram,
  Mail,
  Map,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  Sparkles,
  Star,
  X
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  MessageChannel,
  MessageTone,
  RESPONSIBLE_USE_NOTICE,
  type GeneratedMessageDTO
} from "@prospectflow/shared";
import { ContactActionButtons } from "../components/ContactActionButtons.js";
import { OpportunityScoreBreakdown } from "../components/OpportunityScoreBreakdown.js";
import { RecommendationDetails } from "../components/RecommendationDetails.js";
import { StatusTransitionDialog } from "../components/StatusTransitionDialog.js";
import {
  OpportunityStatusBadge,
  PriorityBadge,
  ScoreBadge,
  ServiceBadge
} from "../components/badges.js";
import { ErrorState, LoadingState } from "../components/states.js";
import { queryKeys } from "../hooks/query-keys.js";
import { useActivities, useCompany } from "../hooks/use-crm-intelligence.js";
import { apiErrorMessage } from "../lib/api.js";
import {
  ACTIVITY_TYPE_LABELS,
  SERVICE_LABELS,
  formatCurrencyRange,
  formatDateTime
} from "../lib/labels.js";
import { websiteAbsence } from "../lib/website-absence.js";
import {
  createActivity,
  generateOpportunityDiagnosis,
  generateOpportunityFollowUp,
  generateOpportunityMessage,
  toggleOpportunityFavorite
} from "../services/crm-intelligence-api.js";

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={() => {
        void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        });
      }}
    >
      {copied ? <Check size={14} /> : <Copy size={14} />}
      {copied ? "Copiado" : "Copiar"}
    </button>
  );
}

function CheckItem({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className={`check-item ${ok ? "ok" : "bad"}`}>
      {ok ? <Check size={14} /> : <X size={14} />}
      {label}
    </div>
  );
}

export function CompanyDetailPage() {
  const { companyId = "" } = useParams();
  const queryClient = useQueryClient();
  const [aiError, setAiError] = useState<string | null>(null);
  const [message, setMessage] = useState<GeneratedMessageDTO | null>(null);
  const [messageText, setMessageText] = useState("");
  const [followUp, setFollowUp] = useState<string | null>(null);
  const [channel, setChannel] = useState<MessageChannel>(MessageChannel.WHATSAPP);
  const [tone, setTone] = useState<MessageTone>(MessageTone.PROFESSIONAL);
  const [noteText, setNoteText] = useState("");
  const [statusDialogOpen, setStatusDialogOpen] = useState(false);

  // Route param changes reuse this component instance — clear per-company
  // state so company A's generated message never shows on company B.
  useEffect(() => {
    setAiError(null);
    setMessage(null);
    setMessageText("");
    setFollowUp(null);
    setNoteText("");
  }, [companyId]);

  const detailQuery = useCompany(companyId);

  const opportunityId = detailQuery.data?.opportunity?.id;

  const activitiesQuery = useActivities(
    { opportunityId, perPage: 20 },
    Boolean(opportunityId)
  );

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.companies.detail(companyId) });
    void queryClient.invalidateQueries({ queryKey: queryKeys.crm.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.opportunities.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.dashboard.all });
    void queryClient.invalidateQueries({ queryKey: queryKeys.credits.all });
  };

  const diagnosisMutation = useMutation({
    mutationFn: async () => generateOpportunityDiagnosis(opportunityId ?? ""),
    onSuccess: () => {
      setAiError(null);
      invalidate();
    },
    onError: (error) => setAiError(apiErrorMessage(error))
  });

  const messageMutation = useMutation({
    mutationFn: async () => generateOpportunityMessage(opportunityId ?? "", { channel, tone }),
    onSuccess: (data) => {
      setAiError(null);
      setMessage(data);
      setMessageText(data.message);
      invalidate();
    },
    onError: (error) => setAiError(apiErrorMessage(error))
  });

  const followUpMutation = useMutation({
    mutationFn: async () => generateOpportunityFollowUp(opportunityId ?? "", channel),
    onSuccess: (data) => {
      setAiError(null);
      setFollowUp(data.message);
      invalidate();
    },
    onError: (error) => setAiError(apiErrorMessage(error))
  });

  const favoriteMutation = useMutation({
    mutationFn: async () => toggleOpportunityFavorite(opportunityId ?? ""),
    onSuccess: invalidate
  });

  const noteMutation = useMutation({
    mutationFn: async () => createActivity({
      opportunityId: opportunityId ?? "",
      type: "NOTE",
      title: noteText.slice(0, 120),
      description: noteText
    }),
    onSuccess: () => {
      setNoteText("");
      invalidate();
    },
    onError: (error) => setAiError(apiErrorMessage(error))
  });

  if (detailQuery.isLoading) {
    return (
      <main className="page">
        <LoadingState />
      </main>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <main className="page">
        <ErrorState
          message={apiErrorMessage(detailQuery.error)}
          onRetry={() => void detailQuery.refetch()}
        />
      </main>
    );
  }

  const { company, websiteAnalysis, opportunity, aiAnalyses } = detailQuery.data;
  const latestDiagnosis = aiAnalyses.find((item) => item.commercialDiagnosis);
  const absence = websiteAbsence(company);

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <Link to="/app/opportunities" className="muted small">
            <ArrowLeft size={13} style={{ verticalAlign: "-2px" }} /> Oportunidades
          </Link>
          <h1 style={{ marginTop: 6 }}>{company.name}</h1>
          <p>
            {company.category ?? "Segmento não identificado"}
            {company.city ? ` · ${company.city}` : ""}
            {company.rating
              ? ` · ★ ${company.rating.toFixed(1)} (${company.reviewsCount ?? 0} avaliações)`
              : ""}
          </p>
        </div>
        {opportunity ? (
          <div className="inline-actions">
            <ScoreBadge score={opportunity.score} />
            <PriorityBadge priority={opportunity.priority} />
            <button
              type="button"
              className="btn-icon btn"
              title="Favoritar"
              onClick={() => favoriteMutation.mutate()}
            >
              <Star
                size={17}
                fill={opportunity.favorite ? "#eda100" : "none"}
                color={opportunity.favorite ? "#eda100" : undefined}
              />
            </button>
            <button type="button" className="btn" onClick={() => setStatusDialogOpen(true)}>
              Mover etapa
            </button>
            {/* A ficha é a tela onde se decide abordar — e era a única sem saída
                para a proposta. O único link "criar proposta para este lead"
                do app inteiro vivia dentro do drawer do Radar, um caminho que
                só existe logo depois de uma varredura. Quem chegava aqui pelo
                CRM, pelas Oportunidades ou pela busca precisava ir em Propostas
                → Nova e procurar a mesma empresa de novo, pelo nome.

                O serviço já recomendado vai junto: a proposta abre no que o
                score apontou, em vez de começar no padrão. */}
            <Link
              className="btn btn-primary"
              to={`/app/proposals/new?companyId=${encodeURIComponent(company.id)}${
                opportunity.recommendedService && opportunity.recommendedService !== "UNKNOWN"
                  ? `&service=${encodeURIComponent(opportunity.recommendedService)}`
                  : ""
              }`}
            >
              Criar proposta <ArrowRight size={15} />
            </Link>
          </div>
        ) : null}
      </div>

      {aiError ? <div className="alert-error">{aiError}</div> : null}

      <div className="detail-grid">
        <div className="section-stack">
          {opportunity ? (
            <div className="card">
              <div className="card-header">
                <h2>Oportunidade</h2>
                <div className="inline-actions">
                  <ServiceBadge service={opportunity.recommendedService} />
                  <OpportunityStatusBadge status={opportunity.status} />
                </div>
              </div>
              <div className="card-body section-stack">
                <div className="stat-inline">
                  <span className="muted small">Ticket estimado:</span>
                  <strong>
                    {formatCurrencyRange(
                      opportunity.estimatedTicketMin,
                      opportunity.estimatedTicketMax
                    )}
                  </strong>
                </div>
                {opportunity.reasons.length > 0 ? (
                  <div>
                    <h3 style={{ marginBottom: 8 }}>Por que é uma oportunidade</h3>
                    <ul className="reason-list">
                      {opportunity.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                {opportunity.risks.length > 0 ? (
                  <div>
                    <h3 style={{ marginBottom: 8 }}>Pontos de atenção</h3>
                    <ul className="reason-list">
                      {opportunity.risks.map((risk) => (
                        <li key={risk}>{risk}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <OpportunityScoreBreakdown opportunity={opportunity} />
                <RecommendationDetails opportunity={opportunity} />
              </div>
            </div>
          ) : null}

          <div className="card">
            <div className="card-header">
              <h2>
                <Sparkles size={15} style={{ verticalAlign: "-2px" }} /> Diagnóstico com
                IA
              </h2>
              <button
                type="button"
                className="btn btn-sm"
                disabled={!opportunityId || diagnosisMutation.isPending}
                onClick={() => diagnosisMutation.mutate()}
              >
                {diagnosisMutation.isPending
                  ? "Gerando..."
                  : latestDiagnosis
                    ? "Gerar novamente (3 créditos)"
                    : "Gerar diagnóstico (3 créditos)"}
              </button>
            </div>
            <div className="card-body section-stack">
              {latestDiagnosis ? (
                <>
                  {latestDiagnosis.companySummary ? (
                    <p>{latestDiagnosis.companySummary}</p>
                  ) : null}
                  {latestDiagnosis.commercialDiagnosis ? (
                    <p style={{ whiteSpace: "pre-line" }}>
                      {latestDiagnosis.commercialDiagnosis}
                    </p>
                  ) : null}
                  {latestDiagnosis.recommendedApproach ? (
                    <div>
                      <h3 style={{ marginBottom: 6 }}>Como abordar</h3>
                      <p className="muted">{latestDiagnosis.recommendedApproach}</p>
                    </div>
                  ) : null}
                  {latestDiagnosis.salesArguments.length > 0 ? (
                    <div>
                      <h3 style={{ marginBottom: 6 }}>Argumentos de venda</h3>
                      <ul className="reason-list">
                        {latestDiagnosis.salesArguments.map((argument) => (
                          <li key={argument}>{argument}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="muted">
                  Gere um diagnóstico comercial para entender por que esta empresa é
                  uma oportunidade e como abordá-la.
                </p>
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>
                <MessageCircle size={15} style={{ verticalAlign: "-2px" }} /> Mensagem
                comercial
              </h2>
              <div className="inline-actions">
                <select
                  className="select"
                  style={{ width: "auto" }}
                  value={channel}
                  onChange={(event) =>
                    setChannel(event.target.value as MessageChannel)
                  }
                >
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="EMAIL">Email</option>
                  <option value="INSTAGRAM">Instagram</option>
                  <option value="LINKEDIN">LinkedIn</option>
                </select>
                <select
                  className="select"
                  style={{ width: "auto" }}
                  value={tone}
                  onChange={(event) => setTone(event.target.value as MessageTone)}
                >
                  <option value="PROFESSIONAL">Profissional</option>
                  <option value="FRIENDLY">Amigável</option>
                  <option value="DIRECT">Direto</option>
                </select>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!opportunityId || messageMutation.isPending}
                  onClick={() => messageMutation.mutate()}
                >
                  {messageMutation.isPending ? "Gerando..." : "Gerar (1 crédito)"}
                </button>
              </div>
            </div>
            <div className="card-body section-stack">
              {message || messageText ? (
                <>
                  {message?.subject ? (
                    <div className="stat-inline">
                      <span className="muted small">Assunto:</span>
                      <strong>{message.subject}</strong>
                    </div>
                  ) : null}
                  <textarea
                    className="textarea"
                    value={messageText}
                    onChange={(event) => setMessageText(event.target.value)}
                    rows={6}
                  />
                  <div className="inline-actions">
                    <CopyButton text={messageText} />
                    <span className="muted small">
                      {messageText.length} caracteres
                    </span>
                  </div>
                </>
              ) : (
                <p className="muted">
                  Gere uma primeira mensagem personalizada. Você pode editar antes de
                  copiar — o envio é sempre manual.
                </p>
              )}

              <div style={{ borderTop: "1px solid var(--border)", paddingTop: 14 }}>
                <div className="inline-actions" style={{ marginBottom: 8 }}>
                  <h3>Follow-up</h3>
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={!opportunityId || followUpMutation.isPending}
                    onClick={() => followUpMutation.mutate()}
                  >
                    {followUpMutation.isPending ? "Gerando..." : "Gerar (1 crédito)"}
                  </button>
                </div>
                {followUp ? (
                  <div className="section-stack">
                    <p style={{ whiteSpace: "pre-line" }}>{followUp}</p>
                    <div>
                      <CopyButton text={followUp} />
                    </div>
                  </div>
                ) : (
                  <p className="muted small">
                    Gere um follow-up curto para retomar a conversa dias depois.
                  </p>
                )}
              </div>

              <div className="notice">
                <ShieldAlert size={16} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{RESPONSIBLE_USE_NOTICE}</span>
              </div>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>Atividades</h2>
            </div>
            <div className="card-body section-stack">
              <div className="inline-actions" style={{ alignItems: "stretch" }}>
                <input
                  className="input"
                  placeholder="Adicionar nota..."
                  value={noteText}
                  onChange={(event) => setNoteText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && noteText.trim()) {
                      noteMutation.mutate();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn"
                  disabled={!noteText.trim() || noteMutation.isPending || !opportunityId}
                  onClick={() => noteMutation.mutate()}
                >
                  Salvar nota
                </button>
              </div>
              {(activitiesQuery.data?.items ?? []).length === 0 ? (
                <p className="muted small">Nenhuma atividade registrada ainda.</p>
              ) : (
                <div className="timeline">
                  {(activitiesQuery.data?.items ?? []).map((activity) => (
                    <div key={activity.id} className="timeline-item">
                      <div className="timeline-body">
                        <span className="timeline-title">{activity.title}</span>
                        {activity.description &&
                        activity.description !== activity.title ? (
                          <span className="muted small">{activity.description}</span>
                        ) : null}
                        <span className="timeline-meta">
                          {ACTIVITY_TYPE_LABELS[activity.type]} ·{" "}
                          {formatDateTime(activity.createdAt)}
                          {activity.userName ? ` · ${activity.userName}` : ""}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="section-stack">
          <div className="card">
            <div className="card-header">
              <h2>Contato</h2>
            </div>
            <div className="card-body info-list">
              {company.phone ? (
                <div className="info-row">
                  <Phone size={15} />
                  <span>{company.phone}</span>
                </div>
              ) : null}
              {company.whatsapp ? (
                <div className="info-row">
                  <MessageCircle size={15} />
                  <span>{company.whatsapp}</span>
                </div>
              ) : null}
              {company.email ? (
                <div className="info-row">
                  <Mail size={15} />
                  <span>{company.email}</span>
                </div>
              ) : null}
              {company.websiteUrl ? (
                <div className="info-row">
                  <Globe size={15} />
                  <a href={company.websiteUrl} target="_blank" rel="noreferrer">
                    {company.websiteUrl}
                  </a>
                </div>
              ) : (
                /* "Sem site" era uma afirmação só. Medido em 400 empresas de
                   score alto: quando apenas a busca verificou, 45% tinham site.
                   Esta é a tela onde se decide ligar — precisa dizer se o
                   argumento aguenta a primeira frase da conversa. */
                <div className="info-row">
                  <Globe size={15} />
                  <span
                    className={`badge ${absence.safeToPitch ? "badge-red" : "badge-yellow"}`}
                    title={absence.hint}
                  >
                    {absence.label}
                  </span>
                </div>
              )}
              {!absence.safeToPitch && !company.websiteUrl ? (
                <p className="website-absence-warning">
                  <ShieldAlert size={13} /> {absence.hint}
                </p>
              ) : null}
              {company.instagramUrl ? (
                <div className="info-row">
                  <Instagram size={15} />
                  <a href={company.instagramUrl} target="_blank" rel="noreferrer">
                    Instagram
                  </a>
                </div>
              ) : null}
              {company.googleMapsUrl ? (
                <div className="info-row">
                  <Map size={15} />
                  <a
                    href={company.googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    title="Conferir contatos e site na ficha do Google Maps"
                  >
                    Abrir no Google Maps
                  </a>
                </div>
              ) : null}
              {company.addressLine ? (
                <div className="info-row">
                  <MapPin size={15} />
                  <span>
                    {company.addressLine}
                    {company.district ? `, ${company.district}` : ""}
                  </span>
                </div>
              ) : null}
              {!company.phone && !company.email && !company.whatsapp ? (
                <p className="muted small">Nenhum contato disponível.</p>
              ) : null}
              {!company.district ? <p className="muted small">Bairro não informado</p> : null}
              <ContactActionButtons company={company} />
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>Saúde do site</h2>
            </div>
            <div className="card-body section-stack">
              {!company.websiteUrl ? (
                /* Este painel afirmava "não possui site" logo abaixo do aviso
                   de que a verificação pode estar errada — duas frases opostas
                   na mesma tela. Quem lê acredita na mais confiante, que é
                   justamente a que erra 45% quando só a busca conferiu. */
                <p className="muted small">
                  {absence.safeToPitch
                    ? "Nenhum site encontrado por busca nem pelo Google Maps — essa é a principal oportunidade."
                    : absence.hint}
                </p>
              ) : !websiteAnalysis || websiteAnalysis.status === "PENDING" ? (
                <p className="muted small">Análise ainda não realizada.</p>
              ) : websiteAnalysis.status === "UNREACHABLE" ||
                websiteAnalysis.status === "FAILED" ? (
                <div className="alert-error">
                  Site fora do ar ou inacessível no momento da análise.
                </div>
              ) : (
                <>
                  <div className="check-list" style={{ gridTemplateColumns: "1fr" }}>
                    <CheckItem ok={websiteAnalysis.hasSsl ?? false} label="SSL (https)" />
                    <CheckItem
                      ok={websiteAnalysis.hasResponsiveSignals ?? false}
                      label="Responsivo"
                    />
                    <CheckItem
                      ok={websiteAnalysis.hasCta ?? false}
                      label="Chamada para ação"
                    />
                    <CheckItem
                      ok={websiteAnalysis.hasWhatsapp ?? false}
                      label="WhatsApp"
                    />
                    <CheckItem
                      ok={websiteAnalysis.hasContactForm ?? false}
                      label="Formulário de contato"
                    />
                    <CheckItem
                      ok={websiteAnalysis.hasAnalytics ?? false}
                      label="Analytics"
                    />
                    <CheckItem
                      ok={!(websiteAnalysis.isOutdated ?? false)}
                      label="Aparência atual"
                    />
                  </div>
                  {websiteAnalysis.issues.length > 0 ? (
                    <div>
                      <h3 style={{ marginBottom: 6 }}>Problemas</h3>
                      <ul className="reason-list">
                        {websiteAnalysis.issues.slice(0, 6).map((issue) => (
                          <li key={issue}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </>
              )}
            </div>
          </div>

          {opportunity ? (
            <div className="card">
              <div className="card-header">
                <h2>Serviço recomendado</h2>
              </div>
              <div className="card-body section-stack">
                <ServiceBadge service={opportunity.recommendedService} />
                <p className="muted small">
                  {SERVICE_LABELS[opportunity.recommendedService]} — sugerido com base
                  no segmento e na presença digital atual.
                </p>
                {opportunity.summary ? (
                  <p className="small">{opportunity.summary}</p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <StatusTransitionDialog
        open={statusDialogOpen}
        opportunity={opportunity}
        onClose={() => setStatusDialogOpen(false)}
      />
    </main>
  );
}
