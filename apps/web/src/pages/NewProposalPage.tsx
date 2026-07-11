import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Building2, FileText, Search } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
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

  const create = async () => {
    setError(null);
    setCreating(true);
    try {
      const { data } = await api.post<ProposalDTO>("/proposals", {
        companyId,
        title:
          title.trim() ||
          `${SERVICE_LABELS[service]} para ${effectiveCompanyName || "cliente"}`,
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

      {error ? <div className="alert-error">{error}</div> : null}

      <div className="card">
        <div className="card-header">
          <h2>
            <Building2 size={16} style={{ verticalAlign: "-3px" }} /> Empresa
          </h2>
        </div>
        <div className="card-body section-stack">
          {companyId ? (
            <div className="inline-actions" style={{ justifyContent: "space-between" }}>
              <strong>{effectiveCompanyName || companyId}</strong>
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
              <div className="input-with-icon">
                <Search size={16} aria-hidden="true" />
                <input
                  className="input"
                  placeholder="Buscar empresa pelo nome..."
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                />
              </div>
              {companiesQuery.isLoading ? (
                <LoadingState />
              ) : (
                <div className="table-wrap">
                  <table className="table">
                    <tbody>
                      {(companiesQuery.data?.items ?? []).map((company) => (
                        <tr key={company.id}>
                          <td>
                            {company.name}
                            <div className="muted small">
                              {[company.category, company.city]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          </td>
                          <td style={{ width: 120, textAlign: "right" }}>
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => {
                                setCompanyId(company.id);
                                setCompanyName(company.name);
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
            <FileText size={16} style={{ verticalAlign: "-3px" }} /> Proposta
          </h2>
        </div>
        <div className="card-body section-stack">
          <div className="field">
            <label htmlFor="proposal-title">Título</label>
            <input
              id="proposal-title"
              className="input"
              placeholder={`Ex.: ${SERVICE_LABELS[service]} para ${effectiveCompanyName || "..."}`}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="proposal-service">Serviço</label>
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
          <div className="inline-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={!companyId || creating}
              onClick={() => void create()}
            >
              {creating ? "Criando..." : "Criar proposta"}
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
