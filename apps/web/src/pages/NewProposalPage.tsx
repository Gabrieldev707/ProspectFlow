import { useQuery } from "@tanstack/react-query";
import { AlertCircle, ArrowLeft, Building2, FileText, Search } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  RecommendedService,
  type CompanyDTO,
  type PaginatedDTO,
  type ProposalDTO
} from "@prospectflow/shared";
import { LoadingState } from "../components/states.js";
import { api, apiErrorMessage } from "../lib/api.js";
import { SERVICE_LABELS } from "../lib/labels.js";

export function NewProposalPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();

  const [companyId, setCompanyId] = useState<string>(params.get("companyId") ?? "");
  const [companyName, setCompanyName] = useState<string>("");
  const [search, setSearch] = useState("");
  const [title, setTitle] = useState("");
  const [service, setService] = useState<RecommendedService>(
    (params.get("service") as RecommendedService) || RecommendedService.LANDING_PAGE
  );
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const companiesQuery = useQuery({
    queryKey: ["proposal-company-search", search],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<CompanyDTO>>("/companies", {
          params: { search: search || undefined, perPage: 8 }
        })
      ).data,
    enabled: !companyId
  });

  const selectedCompanyQuery = useQuery({
    queryKey: ["proposal-company", companyId],
    queryFn: async () =>
      (await api.get<{ company: CompanyDTO }>(`/companies/${companyId}`)).data,
    enabled: Boolean(companyId)
  });

  const selectedCompany = selectedCompanyQuery.data?.company ?? null;
  const effectiveCompanyName = selectedCompany?.name ?? companyName;

  const validateAndCreate = () => {
    setError(null);
    if (!companyId) {
      setError("Por favor, selecione uma empresa na lista acima antes de criar a proposta.");
      document.getElementById("company-card")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    const finalTitle =
      title.trim() ||
      `${SERVICE_LABELS[service]} para ${effectiveCompanyName || "cliente"}`;

    if (finalTitle.length < 2) {
      setError("O título da proposta deve ter pelo menos 2 caracteres.");
      return;
    }
    if (finalTitle.length > 200) {
      setError("O título da proposta não pode exceder 200 caracteres.");
      return;
    }

    void create(finalTitle);
  };

  const create = async (finalTitle: string) => {
    setError(null);
    setCreating(true);
    try {
      const { data } = await api.post<ProposalDTO>("/proposals", {
        companyId,
        title: finalTitle,
        selectedService: service
      });
      navigate(`/app/proposals/${data.id}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <button
            type="button"
            className="back-button"
            onClick={() => navigate("/app/proposals")}
            aria-label="Voltar"
          >
            <ArrowLeft size={18} />
          </button>
          <h1 style={{ marginTop: 8 }}>Nova proposta</h1>
          <p>Escolha a empresa e o serviço para começar o orçamento.</p>
        </div>
      </div>

      {error ? (
        <div className="alert-error" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="card" id="company-card">
        <div className="card-header">
          <h2>
            <Building2 size={16} style={{ verticalAlign: "-3px" }} /> 1. Selecionar Empresa
          </h2>
        </div>
        <div className="card-body section-stack">
          {companyId ? (
            <div
              className="inline-actions"
              style={{
                justifyContent: "space-between",
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                padding: "10px 14px",
                borderRadius: 8
              }}
            >
              <div>
                <strong style={{ color: "#166534" }}>✓ Empresa selecionada:</strong>{" "}
                <span>{effectiveCompanyName || companyId}</span>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setCompanyId("");
                  setCompanyName("");
                }}
              >
                Trocar empresa
              </button>
            </div>
          ) : (
            <>
              <div
                style={{
                  padding: "8px 12px",
                  background: "#fffbeb",
                  border: "1px solid #fde68a",
                  borderRadius: 6,
                  color: "#92400e",
                  fontSize: 13
                }}
              >
                ⚠️ Nenhuma empresa selecionada no momento. Digite para buscar e clique no botão <strong>Selecionar</strong> ao lado da empresa desejada.
              </div>
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Buscar empresa pelo nome..."
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    if (error) setError(null);
                  }}
                />
              </div>
              {companiesQuery.isLoading ? (
                <LoadingState />
              ) : (companiesQuery.data?.items ?? []).length === 0 ? (
                <div className="muted small" style={{ padding: "16px 0", textAlign: "center" }}>
                  Nenhuma empresa encontrada com esse termo.{" "}
                  <Link to="/app/search" style={{ color: "#2563eb", textDecoration: "underline" }}>
                    Faça uma nova busca
                  </Link>{" "}
                  para descobrir mais empresas.
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <tbody>
                      {(companiesQuery.data?.items ?? []).map((company) => (
                        <tr key={company.id}>
                          <td>
                            <strong>{company.name}</strong>
                            <div className="muted small">
                              {[company.category, company.city]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          </td>
                          <td style={{ width: 120, textAlign: "right" }}>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => {
                                setCompanyId(company.id);
                                setCompanyName(company.name);
                                setError(null);
                              }}
                            >
                              Selecionar
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>
            <FileText size={16} style={{ verticalAlign: "-3px" }} /> 2. Detalhes da Proposta
          </h2>
        </div>
        <div className="card-body section-stack">
          <div className="field">
            <label htmlFor="proposal-title">Título do Orçamento / Proposta</label>
            <input
              id="proposal-title"
              className="input"
              placeholder={`Ex.: ${SERVICE_LABELS[service]} para ${effectiveCompanyName || "..."}`}
              value={title}
              onChange={(event) => {
                setTitle(event.target.value);
                if (error) setError(null);
              }}
            />
            <span className="muted small">
              Se deixado em branco, será preenchido automaticamente com o serviço e o nome da empresa.
            </span>
          </div>
          <div className="field">
            <label htmlFor="proposal-service">Serviço Principal</label>
            <select
              id="proposal-service"
              className="input"
              value={service}
              onChange={(event) => setService(event.target.value as RecommendedService)}
            >
              {Object.values(RecommendedService).map((value) => (
                <option key={value} value={value}>
                  {SERVICE_LABELS[value]}
                </option>
              ))}
            </select>
          </div>
          <div className="inline-actions" style={{ marginTop: 8 }}>
            <button
              type="button"
              className="btn btn-primary"
              disabled={creating}
              onClick={() => validateAndCreate()}
            >
              {creating ? <span className="spinner spinner-sm" /> : null}
              {creating ? "Criando proposta..." : "Criar proposta ➔"}
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => navigate("/app/proposals")}
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
