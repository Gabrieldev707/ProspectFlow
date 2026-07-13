import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  DollarSign,
  Download,
  Eye,
  FileText,
  ListChecks,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ProposalItemType,
  RecommendedService,
  type ProposalDTO,
  type ProposalItemDTO,
  type ScopeSuggestionDTO
} from "@prospectflow/shared";
import { ErrorState, LoadingState } from "../components/states.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { Modal } from "../components/Modal.js";
import { api, apiErrorMessage } from "../lib/api.js";
import {
  PROPOSAL_ITEM_TYPE_LABELS,
  PROPOSAL_STATUS_BADGE,
  PROPOSAL_STATUS_LABELS,
  SERVICE_LABELS,
  formatCurrency,
  formatDate,
  formatDateTime
} from "../lib/labels.js";

const STEPS = [
  { label: "Empresa e serviço", icon: Building2 },
  { label: "Escopo", icon: ListChecks },
  { label: "Valores", icon: DollarSign },
  { label: "Conteúdo", icon: FileText },
  { label: "Revisão", icon: Eye }
] as const;

type TransitionAction =
  | "mark-ready"
  | "mark-sent"
  | "mark-negotiating"
  | "accept"
  | "cancel";

function linesToArray(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

// ---------------------------------------------------------------------------
// Item row (inline editing)
// ---------------------------------------------------------------------------

function ItemRow({
  item,
  editable,
  onSave,
  onDelete
}: {
  item: ProposalItemDTO;
  editable: boolean;
  onSave: (itemId: string, data: Record<string, unknown>) => void;
  onDelete: (itemId: string) => void;
}) {
  const [name, setName] = useState(item.name);
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [unitPrice, setUnitPrice] = useState(String(item.unitPrice));
  const [included, setIncluded] = useState(item.included);

  useEffect(() => {
    setName(item.name);
    setQuantity(String(item.quantity));
    setUnitPrice(String(item.unitPrice));
    setIncluded(item.included);
  }, [item]);

  const dirty =
    name !== item.name ||
    Number(quantity) !== item.quantity ||
    Number(unitPrice) !== item.unitPrice ||
    included !== item.included;

  return (
    <tr>
      <td>
        <input
          className="input"
          value={name}
          disabled={!editable}
          onChange={(event) => setName(event.target.value)}
        />
        {item.description ? <div className="muted small">{item.description}</div> : null}
      </td>
      <td className="muted small">{PROPOSAL_ITEM_TYPE_LABELS[item.type]}</td>
      <td style={{ width: 90 }}>
        <input
          className="input"
          type="number"
          min={0.01}
          step={1}
          value={quantity}
          disabled={!editable}
          onChange={(event) => setQuantity(event.target.value)}
        />
      </td>
      <td style={{ width: 130 }}>
        <input
          className="input"
          type="number"
          step={50}
          value={unitPrice}
          disabled={!editable}
          onChange={(event) => setUnitPrice(event.target.value)}
        />
      </td>
      <td style={{ whiteSpace: "nowrap" }}>{formatCurrency(item.total)}</td>
      <td style={{ textAlign: "center" }}>
        <input
          type="checkbox"
          checked={included}
          disabled={!editable}
          onChange={(event) => setIncluded(event.target.checked)}
        />
      </td>
      <td style={{ whiteSpace: "nowrap" }}>
        {editable ? (
          <span className="inline-actions">
            <button
              type="button"
              className="btn btn-sm"
              disabled={!dirty}
              onClick={() =>
                onSave(item.id, {
                  name,
                  quantity: Number(quantity),
                  unitPrice: Number(unitPrice),
                  included
                })
              }
            >
              <Check size={13} />
            </button>
            <button
              type="button"
              className="btn btn-sm btn-danger"
              onClick={() => onDelete(item.id)}
            >
              <Trash2 size={13} />
            </button>
          </span>
        ) : null}
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------

export function ProposalEditorPage() {
  const { proposalId = "" } = useParams();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [step, setStep] = useState(location.pathname.endsWith("/preview") ? 4 : 0);
  const [actionError, setActionError] = useState<string | null>(null);
  const [suggestion, setSuggestion] = useState<ScopeSuggestionDTO | null>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [itemToDelete, setItemToDelete] = useState<ProposalItemDTO | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [markOpportunityLost, setMarkOpportunityLost] = useState(true);

  // Step 1 local state
  const [title, setTitle] = useState("");
  const [service, setService] = useState<RecommendedService>(
    RecommendedService.LANDING_PAGE
  );
  const [validUntil, setValidUntil] = useState("");
  const [deliveryDays, setDeliveryDays] = useState("");

  // Step 3 local state
  const [discount, setDiscount] = useState("0");
  const [upfront, setUpfront] = useState("");
  const [installments, setInstallments] = useState("");
  const [maintenance, setMaintenance] = useState("");

  // Step 4 local state
  const [summaryText, setSummaryText] = useState("");
  const [diagnosisText, setDiagnosisText] = useState("");
  const [solutionText, setSolutionText] = useState("");
  const [assumptionsText, setAssumptionsText] = useState("");
  const [exclusionsText, setExclusionsText] = useState("");
  const [nextStepsText, setNextStepsText] = useState("");
  const [termsText, setTermsText] = useState("");

  // New item form
  const [newItemName, setNewItemName] = useState("");
  const [newItemPrice, setNewItemPrice] = useState("");
  const [newItemType, setNewItemType] = useState<ProposalItemType>(
    ProposalItemType.SERVICE
  );

  const proposalQuery = useQuery({
    queryKey: ["proposal", proposalId],
    queryFn: async () =>
      (await api.get<ProposalDTO>(`/proposals/${proposalId}`)).data
  });

  const proposal = proposalQuery.data;
  const editable = proposal?.status === "DRAFT" || proposal?.status === "READY";

  useEffect(() => {
    if (!proposal) return;
    setTitle(proposal.title);
    setService(proposal.selectedService);
    setValidUntil(proposal.validUntil ? proposal.validUntil.slice(0, 10) : "");
    setDeliveryDays(proposal.deliveryDays !== null ? String(proposal.deliveryDays) : "");
    setDiscount(String(proposal.discountValue));
    setUpfront(
      proposal.upfrontPercentage !== null ? String(proposal.upfrontPercentage) : ""
    );
    setInstallments(
      proposal.installmentCount !== null ? String(proposal.installmentCount) : ""
    );
    setMaintenance(
      proposal.maintenanceValue !== null ? String(proposal.maintenanceValue) : ""
    );
    setSummaryText(proposal.executiveSummary ?? "");
    setDiagnosisText(proposal.diagnosis ?? "");
    setSolutionText(proposal.recommendedSolution ?? "");
    setAssumptionsText(proposal.assumptions.join("\n"));
    setExclusionsText(proposal.exclusions.join("\n"));
    setNextStepsText(proposal.nextSteps.join("\n"));
    setTermsText(proposal.terms ?? "");
  }, [proposal]);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["proposal", proposalId] });
    void queryClient.invalidateQueries({ queryKey: ["proposals"] });
    void queryClient.invalidateQueries({ queryKey: ["credits"] });
    setPreviewHtml(null);
  };

  const patchMutation = useMutation({
    mutationFn: async (data: Record<string, unknown>) => {
      await api.patch(`/proposals/${proposalId}`, data);
    },
    onSuccess: () => {
      setActionError(null);
      setItemToDelete(null);
      invalidate();
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const itemMutation = useMutation({
    mutationFn: async (params: {
      method: "post" | "patch" | "delete";
      path: string;
      data?: Record<string, unknown>;
    }) => {
      await api[params.method](params.path, params.data);
    },
    onSuccess: () => {
      setActionError(null);
      setRejectOpen(false);
      invalidate();
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const transitionMutation = useMutation({
    mutationFn: async (params: { action: string; body?: Record<string, unknown> }) => {
      await api.post(`/proposals/${proposalId}/${params.action}`, params.body ?? {});
    },
    onSuccess: () => {
      setActionError(null);
      invalidate();
    },
    onError: (error) => setActionError(apiErrorMessage(error))
  });

  const loadPreview = useCallback(async () => {
    try {
      const { data } = await api.get<string>(`/proposals/${proposalId}/preview`, {
        responseType: "text",
        transformResponse: [(value: string) => value]
      });
      setPreviewHtml(data);
    } catch (error) {
      setActionError(apiErrorMessage(error));
    }
  }, [proposalId]);

  useEffect(() => {
    if (step === 4 && proposal && previewHtml === null) {
      void loadPreview();
    }
  }, [step, proposal, previewHtml, loadPreview]);

  const downloadPdf = async () => {
    if (!proposal) return;
    setDownloading(true);
    setActionError(null);
    try {
      const response = await api.get<Blob>(`/proposals/${proposalId}/pdf`, {
        responseType: "blob"
      });
      const url = URL.createObjectURL(response.data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${proposal.number}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
      invalidate();
    } catch (error) {
      setActionError(apiErrorMessage(error));
    } finally {
      setDownloading(false);
    }
  };

  if (proposalQuery.isLoading) {
    return (
      <main className="page">
        <LoadingState />
      </main>
    );
  }

  if (proposalQuery.isError || !proposal) {
    return (
      <main className="page">
        <ErrorState
          message={apiErrorMessage(proposalQuery.error)}
          onRetry={() => void proposalQuery.refetch()}
        />
      </main>
    );
  }

  const statusActions: { label: string; action: TransitionAction }[] = [];
  if (proposal.status === "DRAFT") {
    statusActions.push({ label: "Marcar como pronta", action: "mark-ready" });
  }
  if (proposal.status === "DRAFT" || proposal.status === "READY") {
    statusActions.push({ label: "Marcar como enviada", action: "mark-sent" });
  }
  if (proposal.status === "SENT" || proposal.status === "VIEWED") {
    statusActions.push({ label: "Em negociação", action: "mark-negotiating" });
  }
  if (["SENT", "VIEWED", "NEGOTIATING"].includes(proposal.status)) {
    statusActions.push({ label: "Aceita", action: "accept" });
  }
  if (["DRAFT", "READY", "SENT", "VIEWED", "NEGOTIATING"].includes(proposal.status)) {
    statusActions.push({ label: "Cancelar", action: "cancel" });
  }

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <Link to="/app/proposals" className="muted small">
            <ArrowLeft size={13} style={{ verticalAlign: "-2px" }} /> Propostas
          </Link>
          <h1 style={{ marginTop: 6 }}>
            {proposal.number} · {proposal.title}
          </h1>
          <p>
            {proposal.companyName} · {SERVICE_LABELS[proposal.selectedService]} ·
            validade {formatDate(proposal.validUntil)}
          </p>
        </div>
        <div className="inline-actions">
          <span className={`badge ${PROPOSAL_STATUS_BADGE[proposal.status]}`}>
            {PROPOSAL_STATUS_LABELS[proposal.status]}
          </span>
          {statusActions.map(({ label, action }) => (
            <button
              key={action}
              type="button"
              className={action === "cancel" ? "btn btn-danger btn-sm" : "btn btn-sm"}
              onClick={() => transitionMutation.mutate({ action })}
            >
              {label}
            </button>
          ))}
          {["SENT", "VIEWED", "NEGOTIATING"].includes(proposal.status) ? (
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={() => setRejectOpen(true)}
            >
              Recusada
            </button>
          ) : null}
        </div>
      </div>

      {actionError ? <div className="alert-error">{actionError}</div> : null}

      <div
        className="inline-actions"
        style={{
          marginBottom: 20,
          flexWrap: "wrap",
          gap: 8,
          background: "#f8fafc",
          padding: "10px 14px",
          borderRadius: 8,
          border: "1px solid #e2e8f0"
        }}
      >
        {STEPS.map((stepItem, index) => {
          const Icon = stepItem.icon;
          const isActive = step === index;
          return (
            <button
              key={stepItem.label}
              type="button"
              className={isActive ? "btn btn-primary btn-sm" : "btn btn-ghost btn-sm"}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "6px 12px",
                fontWeight: isActive ? 600 : 500
              }}
              onClick={() => setStep(index)}
            >
              <Icon size={15} />
              <span>
                {index + 1}. {stepItem.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* ------------------------------------------------------------------ */}
      {step === 0 ? (
        <div className="card">
          <div className="card-header">
            <h2>Empresa e serviço</h2>
          </div>
          <div className="card-body section-stack">
            <div className="field">
              <label>Empresa</label>
              <div>
                <Link className="row-link" to={`/app/companies/${proposal.companyId}`}>
                  {proposal.companyName}
                </Link>
                <span className="muted small">
                  {" "}
                  · serviço recomendado pelo sistema:{" "}
                  {SERVICE_LABELS[proposal.recommendedService]}
                </span>
              </div>
            </div>
            <div className="field">
              <label htmlFor="edit-title">Título da proposta</label>
              <input
                id="edit-title"
                className="input"
                value={title}
                disabled={!editable}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>
            <div className="form-grid">
              <div className="field">
                <label htmlFor="edit-service">Serviço confirmado</label>
                <select
                  id="edit-service"
                  className="input"
                  value={service}
                  disabled={!editable}
                  onChange={(event) =>
                    setService(event.target.value as RecommendedService)
                  }
                >
                  {Object.values(RecommendedService).map((value) => (
                    <option key={value} value={value}>
                      {SERVICE_LABELS[value]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="edit-valid">Validade</label>
                <input
                  id="edit-valid"
                  type="date"
                  className="input"
                  value={validUntil}
                  onChange={(event) => setValidUntil(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-delivery">Prazo de entrega (dias)</label>
                <input
                  id="edit-delivery"
                  type="number"
                  className="input"
                  value={deliveryDays}
                  disabled={!editable}
                  onChange={(event) => setDeliveryDays(event.target.value)}
                />
              </div>
            </div>
            <div className="inline-actions" style={{ justifyContent: "space-between", marginTop: 12 }}>
              <button
                type="button"
                className="btn"
                disabled={patchMutation.isPending}
                onClick={() =>
                  patchMutation.mutate({
                    title,
                    selectedService: service,
                    validUntil: validUntil ? new Date(validUntil).toISOString() : null,
                    deliveryDays: deliveryDays ? Number(deliveryDays) : null
                  })
                }
              >
                Salvar alterações
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={patchMutation.isPending}
                onClick={() =>
                  patchMutation.mutate(
                    {
                      title,
                      selectedService: service,
                      validUntil: validUntil ? new Date(validUntil).toISOString() : null,
                      deliveryDays: deliveryDays ? Number(deliveryDays) : null
                    },
                    {
                      onSuccess: () => setStep(1)
                    }
                  )
                }
              >
                Salvar e Próximo Passo <ArrowRight size={15} style={{ verticalAlign: "-2px" }} />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {step === 1 ? (
        <>
          <div className="card">
            <div className="card-header">
              <h2>Escopo</h2>
              {editable ? (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    void api
                      .post<ScopeSuggestionDTO>(
                        `/proposals/${proposalId}/generate-scope`,
                        { apply: false }
                      )
                      .then((response) => setSuggestion(response.data))
                      .catch((error) => setActionError(apiErrorMessage(error)));
                  }}
                >
                  <Sparkles size={14} />
                  Sugerir escopo com Sistema
                </button>
              ) : null}
            </div>

            {suggestion ? (
              <div className="card-body section-stack" style={{ background: "#f8fafc" }}>
                <strong>Sugestão de escopo — {SERVICE_LABELS[suggestion.service]}</strong>
                {suggestion.warning ? (
                  <div className="alert-error">{suggestion.warning}</div>
                ) : null}
                <ul>
                  {suggestion.items.map((item) => (
                    <li key={item.name}>
                      <strong>{item.name}</strong>
                      {item.description ? (
                        <span className="muted small"> — {item.description}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
                <div className="muted small">
                  Cronograma sugerido:{" "}
                  {suggestion.timeline
                    .map((phase) =>
                      phase.estimatedDays
                        ? `${phase.phase} (${phase.estimatedDays}d)`
                        : phase.phase
                    )
                    .join(" → ")}
                </div>
                <div className="inline-actions">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setSuggestion(null);
                      itemMutation.mutate({
                        method: "post",
                        path: `/proposals/${proposalId}/generate-scope`,
                        data: { apply: true }
                      });
                    }}
                  >
                    Aplicar (substitui itens atuais)
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setSuggestion(null)}
                  >
                    Descartar
                  </button>
                </div>
              </div>
            ) : null}

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Tipo</th>
                    <th>Qtd</th>
                    <th>Valor unit.</th>
                    <th>Total</th>
                    <th>Incluído</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {proposal.items.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      editable={editable}
                      onSave={(itemId, data) =>
                        itemMutation.mutate({
                          method: "patch",
                          path: `/proposals/${proposalId}/items/${itemId}`,
                          data
                        })
                      }
                      onDelete={(itemId) =>
                        setItemToDelete(
                          proposal.items.find((proposalItem) => proposalItem.id === itemId) ?? null
                        )
                      }
                    />
                  ))}
                </tbody>
              </table>
            </div>

            {editable ? (
              <div className="card-body inline-actions" style={{ flexWrap: "wrap" }}>
                <input
                  className="input"
                  style={{ flex: 2, minWidth: 200 }}
                  placeholder="Novo item..."
                  value={newItemName}
                  onChange={(event) => setNewItemName(event.target.value)}
                />
                <select
                  className="input"
                  style={{ width: 140 }}
                  value={newItemType}
                  onChange={(event) =>
                    setNewItemType(event.target.value as ProposalItemType)
                  }
                >
                  {Object.values(ProposalItemType).map((value) => (
                    <option key={value} value={value}>
                      {PROPOSAL_ITEM_TYPE_LABELS[value]}
                    </option>
                  ))}
                </select>
                <input
                  className="input"
                  style={{ width: 130 }}
                  type="number"
                  placeholder="Valor (R$)"
                  value={newItemPrice}
                  onChange={(event) => setNewItemPrice(event.target.value)}
                />
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={!newItemName.trim()}
                  onClick={() => {
                    itemMutation.mutate({
                      method: "post",
                      path: `/proposals/${proposalId}/items`,
                      data: {
                        name: newItemName.trim(),
                        type: newItemType,
                        unitPrice: Number(newItemPrice) || 0,
                        quantity: 1,
                        included: newItemType !== "OPTIONAL"
                      }
                    });
                    setNewItemName("");
                    setNewItemPrice("");
                  }}
                >
                  <Plus size={14} />
                  Adicionar
                </button>
              </div>
            ) : null}
          </div>

          {proposal.timeline.length > 0 ? (
            <div className="card">
              <div className="card-header">
                <h2>Cronograma</h2>
              </div>
              <div className="table-wrap">
                <table className="table">
                  <tbody>
                    {proposal.timeline.map((phase) => (
                      <tr key={phase.id}>
                        <td>
                          <strong>{phase.phase}</strong>
                          {phase.description ? (
                            <div className="muted small">{phase.description}</div>
                          ) : null}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {phase.estimatedDays !== null
                            ? `${phase.estimatedDays} dias`
                            : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          <div className="card" style={{ marginTop: 16 }}>
            <div className="card-body inline-actions" style={{ justifyContent: "space-between" }}>
              <button
                type="button"
                className="btn"
                onClick={() => setStep(0)}
              >
                <ArrowLeft size={15} style={{ verticalAlign: "-2px" }} /> Passo Anterior
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStep(2)}
              >
                Próximo Passo <ArrowRight size={15} style={{ verticalAlign: "-2px" }} />
              </button>
            </div>
          </div>
        </>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {step === 2 ? (
        <div className="card">
          <div className="card-header">
            <h2>Valores e condições</h2>
          </div>
          <div className="card-body section-stack">
            <div className="form-grid">
              <div className="field">
                <label htmlFor="edit-discount">Desconto (R$)</label>
                <input
                  id="edit-discount"
                  type="number"
                  className="input"
                  value={discount}
                  disabled={!editable}
                  onChange={(event) => setDiscount(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-upfront">Entrada (%)</label>
                <input
                  id="edit-upfront"
                  type="number"
                  min={0}
                  max={100}
                  className="input"
                  value={upfront}
                  disabled={!editable}
                  onChange={(event) => setUpfront(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-installments">Parcelas</label>
                <input
                  id="edit-installments"
                  type="number"
                  min={1}
                  className="input"
                  value={installments}
                  disabled={!editable}
                  onChange={(event) => setInstallments(event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="edit-maintenance">Manutenção mensal (R$)</label>
                <input
                  id="edit-maintenance"
                  type="number"
                  className="input"
                  value={maintenance}
                  disabled={!editable}
                  onChange={(event) => setMaintenance(event.target.value)}
                />
              </div>
            </div>
            <div className="inline-actions" style={{ justifyContent: "space-between", marginTop: 12 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setStep(1)}
              >
                <ArrowLeft size={15} style={{ verticalAlign: "-2px" }} /> Passo Anterior
              </button>
              <div className="inline-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={patchMutation.isPending || !editable}
                  onClick={() =>
                    patchMutation.mutate({
                      discountValue: Number(discount) || 0,
                      upfrontPercentage: upfront ? Number(upfront) : null,
                      installmentCount: installments ? Number(installments) : null,
                      maintenanceValue: maintenance ? Number(maintenance) : null
                    })
                  }
                >
                  Salvar valores
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={patchMutation.isPending || !editable}
                  onClick={() =>
                    patchMutation.mutate(
                      {
                        discountValue: Number(discount) || 0,
                        upfrontPercentage: upfront ? Number(upfront) : null,
                        installmentCount: installments ? Number(installments) : null,
                        maintenanceValue: maintenance ? Number(maintenance) : null
                      },
                      {
                        onSuccess: () => setStep(3)
                      }
                    )
                  }
                >
                  Salvar e Próximo Passo <ArrowRight size={15} style={{ verticalAlign: "-2px" }} />
                </button>
              </div>
            </div>

            <div className="payment" style={{ background: "#f4f6fa", borderRadius: 8, padding: 16 }}>
              <div className="info-row">
                <span>Subtotal</span>
                <strong>{formatCurrency(proposal.subtotal)}</strong>
              </div>
              <div className="info-row">
                <span>Desconto</span>
                <strong>− {formatCurrency(proposal.discountValue)}</strong>
              </div>
              <div className="info-row" style={{ fontSize: 16 }}>
                <span>Total</span>
                <strong>{formatCurrency(proposal.total)}</strong>
              </div>
              {proposal.installmentValue !== null && proposal.installmentCount !== null ? (
                <div className="info-row muted">
                  <span>Parcelamento</span>
                  <span>
                    {proposal.installmentCount}x de{" "}
                    {formatCurrency(proposal.installmentValue)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {step === 3 ? (
        <div className="card">
          <div className="card-header">
            <h2>Conteúdo da proposta</h2>
            {editable ? (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() =>
                  itemMutation.mutate({
                    method: "post",
                    path: `/proposals/${proposalId}/generate-content`
                  })
                }
              >
                <Sparkles size={14} />
                Gerar conteúdo com Sistema
              </button>
            ) : null}
          </div>
          <div className="card-body section-stack">
            {proposal.contentGeneratedAt ? (
              <div className="muted small">
                Conteúdo gerado pelo sistema em{" "}
                {formatDateTime(proposal.contentGeneratedAt)} — revise e edite
                livremente antes de enviar.
              </div>
            ) : null}
            {(
              [
                ["Resumo executivo", summaryText, setSummaryText],
                ["Diagnóstico", diagnosisText, setDiagnosisText],
                ["Solução proposta", solutionText, setSolutionText],
                ["Condições gerais", termsText, setTermsText]
              ] as const
            ).map(([label, value, setter]) => (
              <div className="field" key={label}>
                <label>{label}</label>
                <textarea
                  className="input"
                  rows={4}
                  value={value}
                  disabled={!editable}
                  onChange={(event) => setter(event.target.value)}
                />
              </div>
            ))}
            {(
              [
                ["Premissas (uma por linha)", assumptionsText, setAssumptionsText],
                ["Não incluído (uma por linha)", exclusionsText, setExclusionsText],
                ["Próximos passos (um por linha)", nextStepsText, setNextStepsText]
              ] as const
            ).map(([label, value, setter]) => (
              <div className="field" key={label}>
                <label>{label}</label>
                <textarea
                  className="input"
                  rows={4}
                  value={value}
                  disabled={!editable}
                  onChange={(event) => setter(event.target.value)}
                />
              </div>
            ))}
            <div className="inline-actions" style={{ justifyContent: "space-between", marginTop: 12 }}>
              <button
                type="button"
                className="btn"
                onClick={() => setStep(2)}
              >
                <ArrowLeft size={15} style={{ verticalAlign: "-2px" }} /> Passo Anterior
              </button>
              <div className="inline-actions">
                <button
                  type="button"
                  className="btn"
                  disabled={patchMutation.isPending || !editable}
                  onClick={() =>
                    patchMutation.mutate({
                      executiveSummary: summaryText || null,
                      diagnosis: diagnosisText || null,
                      recommendedSolution: solutionText || null,
                      assumptions: linesToArray(assumptionsText),
                      exclusions: linesToArray(exclusionsText),
                      nextSteps: linesToArray(nextStepsText),
                      terms: termsText || null
                    })
                  }
                >
                  Salvar conteúdo
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={patchMutation.isPending || !editable}
                  onClick={() =>
                    patchMutation.mutate(
                      {
                        executiveSummary: summaryText || null,
                        diagnosis: diagnosisText || null,
                        recommendedSolution: solutionText || null,
                        assumptions: linesToArray(assumptionsText),
                        exclusions: linesToArray(exclusionsText),
                        nextSteps: linesToArray(nextStepsText),
                        terms: termsText || null
                      },
                      {
                        onSuccess: () => setStep(4)
                      }
                    )
                  }
                >
                  Salvar e Próximo Passo <ArrowRight size={15} style={{ verticalAlign: "-2px" }} />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* ------------------------------------------------------------------ */}
      {step === 4 ? (
        <>
          <div className="card">
            <div className="card-header">
              <h2>
                <FileText size={16} style={{ verticalAlign: "-3px" }} /> Revisão e
                exportação
              </h2>
              <div className="inline-actions">
                <button type="button" className="btn btn-sm" onClick={() => void loadPreview()}>
                  Atualizar preview
                </button>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={downloading}
                  onClick={() => void downloadPdf()}
                >
                  <Download size={14} />
                  {downloading ? "Gerando PDF..." : "Exportar PDF (1 crédito)"}
                </button>
              </div>
            </div>
            <div className="card-body">
              {previewHtml ? (
                <iframe
                  title="Preview da proposta"
                  srcDoc={previewHtml}
                  style={{
                    width: "100%",
                    height: 720,
                    border: "1px solid #e4e7ec",
                    borderRadius: 8,
                    background: "#fff"
                  }}
                />
              ) : (
                <LoadingState label="Carregando preview..." />
              )}
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>Histórico</h2>
            </div>
            <div className="card-body">
              {proposal.events.length === 0 ? (
                <span className="muted small">Sem eventos ainda.</span>
              ) : (
                <ul className="section-stack" style={{ listStyle: "none" }}>
                  {proposal.events.map((event) => (
                    <li key={event.id} className="info-row small">
                      <span className="muted">{formatDateTime(event.createdAt)}</span>
                      <span>
                        {event.fromStatus && event.toStatus
                          ? `${PROPOSAL_STATUS_LABELS[event.fromStatus]} → ${PROPOSAL_STATUS_LABELS[event.toStatus]}`
                          : event.description ?? event.type}
                        {event.userName ? ` · ${event.userName}` : ""}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
          <div className="card" style={{ marginTop: 16 }}>
            <div className="card-body inline-actions" style={{ justifyContent: "flex-start" }}>
              <button
                type="button"
                className="btn"
                onClick={() => setStep(3)}
              >
                <ArrowLeft size={15} style={{ verticalAlign: "-2px" }} /> Passo Anterior
              </button>
            </div>
          </div>
        </>
      ) : null}
      <ConfirmDialog
        open={itemToDelete !== null}
        title="Excluir item da proposta?"
        description={itemToDelete ? `O item “${itemToDelete.name}” será removido do escopo e dos valores da proposta.` : ""}
        confirmLabel="Excluir item"
        tone="danger"
        consequence="Os valores da proposta serão recalculados sem este item."
        loading={itemMutation.isPending && itemMutation.variables?.method === "delete"}
        onClose={() => setItemToDelete(null)}
        onConfirm={() => {
          if (itemToDelete) {
            itemMutation.mutate({
              method: "delete",
              path: `/proposals/${proposalId}/items/${itemToDelete.id}`
            });
          }
        }}
      />

      <Modal
        open={rejectOpen}
        title="Marcar proposta como recusada?"
        description="A proposta será encerrada e permanecerá disponível no histórico."
        eyebrow="Decisão comercial"
        icon={<ShieldAlert size={19} />}
        size="sm"
        closeDisabled={transitionMutation.isPending}
        onClose={() => setRejectOpen(false)}
        footer={
          <>
            <button type="button" className="btn" data-autofocus onClick={() => setRejectOpen(false)} disabled={transitionMutation.isPending}>Cancelar</button>
            <button
              type="button"
              className="btn btn-danger btn-danger-solid"
              disabled={transitionMutation.isPending}
              onClick={() =>
                transitionMutation.mutate({
                  action: "reject",
                  body: { markOpportunityLost }
                })
              }
            >
              {transitionMutation.isPending ? <span className="spinner spinner-sm" /> : null}
              {transitionMutation.isPending ? "Processando..." : "Marcar como recusada"}
            </button>
          </>
        }
      >
        <div className="proposal-reject-content">
          <p>Essa ação registra a recusa no histórico da proposta.</p>
          <label className="modal-checkbox-option">
            <input type="checkbox" checked={markOpportunityLost} onChange={(event) => setMarkOpportunityLost(event.target.checked)} />
            <span><strong>Mover oportunidade para “Perdida”</strong><small>Atualiza também a etapa correspondente no CRM.</small></span>
          </label>
        </div>
      </Modal>
    </main>
  );
}
