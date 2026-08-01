import { useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  CheckCircle2,
  FileText,
  MapPin,
  Search
} from "lucide-react";
import { useDeferredValue, useState, type FormEvent } from "react";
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
import "../styles/polish.css";

/**
 * O `?service=` da URL vem de fora — do Orçamento, de um link salvo, de um
 * histórico antigo. O catálogo de preços tem chaves que NÃO existem aqui
 * (`LANDING_PAGE_CUSTOM`, `INSTITUTIONAL_WEBSITE_5`, `E_COMMERCE_CUSTOM`), e um
 * `as RecommendedService` aceitaria qualquer uma delas em silêncio: o `<select>`
 * ficaria sem opção correspondente e a proposta nasceria com serviço inválido.
 *
 * Valor desconhecido cai no padrão em vez de virar estado impossível.
 */
function parseServiceParam(raw: string | null): RecommendedService {
  if (raw && raw in RecommendedService) return raw as RecommendedService;
  return RecommendedService.LANDING_PAGE;
}

export function NewProposalPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [companyId, setCompanyId] = useState(params.get("companyId") ?? "");
  const [companyName, setCompanyName] = useState("");
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search.trim());
  const [title, setTitle] = useState("");
  const [service, setService] = useState<RecommendedService>(() =>
    parseServiceParam(params.get("service"))
  );
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const companiesQuery = useQuery({
    queryKey: ["proposal-company-search", deferredSearch],
    queryFn: async () =>
      (
        await api.get<PaginatedDTO<CompanyDTO>>("/companies", {
          params: { search: deferredSearch || undefined, perPage: 8 }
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
  const automaticTitle = `${SERVICE_LABELS[service]} para ${effectiveCompanyName || "cliente"}`;
  const ready = Boolean(companyId && service);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!companyId) {
      setError("Selecione uma empresa antes de criar a proposta.");
      document.getElementById("company-card")?.scrollIntoView({ behavior: "smooth" });
      return;
    }

    const finalTitle = title.trim() || automaticTitle;
    if (finalTitle.length < 2 || finalTitle.length > 200) {
      setError("O título deve ter entre 2 e 200 caracteres.");
      return;
    }

    setCreating(true);
    try {
      const { data } = await api.post<ProposalDTO>("/proposals", {
        companyId,
        title: finalTitle,
        selectedService: service
      });
      navigate(`/app/proposals/${data.id}`);
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
    } finally {
      setCreating(false);
    }
  };

  const clearCompany = () => {
    setCompanyId("");
    setCompanyName("");
    setSearch("");
    setError(null);
  };

  return (
    <main className="page new-proposal-page">
      <div className="page-header page-header-featured">
        <div className="title-with-back">
          <button
            type="button"
            className="back-button"
            onClick={() => navigate("/app/proposals")}
            aria-label="Voltar para propostas"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <span className="eyebrow">Novo documento comercial</span>
            <h1>Nova proposta</h1>
            <p>Defina o cliente e o serviço; o editor completo será aberto em seguida.</p>
          </div>
        </div>
      </div>

      {error ? (
        <div className="alert-error proposal-create-error" role="alert">
          <AlertCircle size={18} />
          <span>{error}</span>
        </div>
      ) : null}

      <form className="proposal-create-layout" onSubmit={(event) => void submit(event)}>
        <div className="proposal-create-main">
          <section className="card proposal-create-section" id="company-card">
            <header className="proposal-create-section-header">
              <span className="proposal-step-number">1</span>
              <div><h2>Escolha a empresa</h2><p>A proposta ficará vinculada ao histórico desse cliente.</p></div>
              {companyId ? <CheckCircle2 size={19} className="proposal-step-complete" /> : null}
            </header>
            <div className="proposal-create-section-body">
              {companyId ? (
                <div className="proposal-selected-company">
                  <span className="company-avatar" aria-hidden="true">
                    {(effectiveCompanyName || "CL").slice(0, 2).toLocaleUpperCase("pt-BR")}
                  </span>
                  <div>
                    <span>Empresa selecionada</span>
                    <strong>{selectedCompanyQuery.isLoading ? "Carregando empresa..." : effectiveCompanyName || companyId}</strong>
                    {selectedCompany ? <small>{[selectedCompany.category, selectedCompany.city].filter(Boolean).join(" · ")}</small> : null}
                  </div>
                  <button type="button" className="btn btn-sm" onClick={clearCompany}>Trocar empresa</button>
                </div>
              ) : (
                <>
                  <div className="field">
                    <label htmlFor="proposal-company-search">Buscar na sua base</label>
                    <div className="input-with-icon proposal-company-search">
                      <Search size={16} aria-hidden="true" />
                      <input
                        id="proposal-company-search"
                        className="input"
                        type="search"
                        placeholder="Digite o nome, segmento ou cidade"
                        value={search}
                        onChange={(event) => {
                          setSearch(event.target.value);
                          setError(null);
                        }}
                      />
                    </div>
                  </div>

                  {companiesQuery.isLoading ? (
                    <LoadingState label="Consultando empresas..." />
                  ) : (companiesQuery.data?.items ?? []).length === 0 ? (
                    <div className="proposal-company-empty">
                      <Building2 size={22} />
                      <div><strong>Nenhuma empresa encontrada</strong><p>Amplie o termo ou adicione novos negócios à sua base.</p></div>
                      <Link className="btn btn-sm" to="/app/searches/new">Buscar empresas</Link>
                    </div>
                  ) : (
                    <div className="proposal-company-options" role="listbox" aria-label="Empresas encontradas">
                      {(companiesQuery.data?.items ?? []).map((company) => (
                        <button
                          key={company.id}
                          type="button"
                          role="option"
                          aria-selected="false"
                          onClick={() => {
                            setCompanyId(company.id);
                            setCompanyName(company.name);
                            setError(null);
                          }}
                        >
                          <span className="company-avatar" aria-hidden="true">{company.name.slice(0, 2).toLocaleUpperCase("pt-BR")}</span>
                          <span><strong>{company.name}</strong><small><MapPin size={12} /> {[company.category, company.city].filter(Boolean).join(" · ") || "Contexto não informado"}</small></span>
                          <ArrowRight size={16} />
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </section>

          <section className="card proposal-create-section">
            <header className="proposal-create-section-header">
              <span className="proposal-step-number">2</span>
              <div><h2>Defina o ponto de partida</h2><p>O escopo, valores e conteúdo serão ajustados no editor.</p></div>
              {service ? <CheckCircle2 size={19} className="proposal-step-complete" /> : null}
            </header>
            <div className="proposal-create-section-body proposal-details-grid">
              <div className="field">
                <label htmlFor="proposal-service">Serviço principal</label>
                <select id="proposal-service" className="select" value={service} onChange={(event) => setService(event.target.value as RecommendedService)}>
                  {Object.values(RecommendedService).map((value) => <option key={value} value={value}>{SERVICE_LABELS[value]}</option>)}
                </select>
              </div>
              <div className="field">
                <label htmlFor="proposal-title">Título <span className="field-optional">opcional</span></label>
                <input id="proposal-title" className="input" maxLength={200} placeholder={automaticTitle} value={title} onChange={(event) => setTitle(event.target.value)} />
                <small>Se ficar vazio, usaremos “{automaticTitle}”.</small>
              </div>
            </div>
          </section>
        </div>

        <aside className="proposal-create-summary">
          <div className="proposal-summary-icon"><FileText size={20} /></div>
          <span className="eyebrow">Resumo inicial</span>
          <h2>{title.trim() || automaticTitle}</h2>
          <dl>
            <div><dt>Empresa</dt><dd>{effectiveCompanyName || "Selecione uma empresa"}</dd></div>
            <div><dt>Serviço</dt><dd>{SERVICE_LABELS[service]}</dd></div>
            <div><dt>Próxima etapa</dt><dd>Montar escopo e valores</dd></div>
          </dl>
          <div className={`proposal-ready-state ${ready ? "is-ready" : ""}`}>
            {ready ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{ready ? "Pronta para criar" : "Escolha uma empresa para continuar"}</span>
          </div>
          <button type="submit" className="btn btn-primary btn-lg" disabled={creating}>
            {creating ? <span className="spinner spinner-sm spinner-light" /> : <ArrowRight size={16} />}
            {creating ? "Criando proposta..." : "Criar e abrir editor"}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => navigate("/app/proposals")} disabled={creating}>Cancelar</button>
        </aside>
      </form>
    </main>
  );
}
