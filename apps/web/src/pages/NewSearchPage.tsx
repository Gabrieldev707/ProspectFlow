import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowLeft,
  Building2,
  CheckCircle2,
  Coins,
  Crosshair,
  Lightbulb,
  MapPin,
  Search,
  Sparkles,
  Target
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import {
  NICHE_SUGGESTIONS,
  type NicheSuggestionDTO,
  type SearchDTO
} from "@prospectflow/shared";
import { api, apiErrorMessage } from "../lib/api.js";
import { loadProspectingPreferences } from "../lib/settings.js";

const searchFormSchema = z.object({
  name: z.string().min(2, "Dê um nome à pesquisa"),
  country: z.string().min(2, "Informe o país"),
  state: z.string().min(2, "Informe o estado"),
  city: z.string().min(2, "Informe a cidade"),
  district: z.string().optional(),
  radiusKm: z.coerce.number().min(1, "Mínimo 1 km").max(100, "Máximo 100 km"),
  niche: z.string().min(2, "Informe o nicho"),
  keywords: z.string().optional(),
  maxResults: z.coerce
    .number()
    .min(1, "Mínimo 1 empresa")
    .max(60, "Máximo 60 empresas")
});

type SearchForm = z.infer<typeof searchFormSchema>;

const RESULT_OPTIONS = [20, 40, 60] as const;

export function NewSearchPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [searchDefaults] = useState(loadProspectingPreferences);

  const suggestionsQuery = useQuery({
    queryKey: ["niche-suggestions"],
    queryFn: async () =>
      (await api.get<NicheSuggestionDTO[]>("/insights/niches/suggestions")).data,
    staleTime: 5 * 60 * 1000
  });

  const suggestions: NicheSuggestionDTO[] =
    suggestionsQuery.data ??
    NICHE_SUGGESTIONS.map((niche) => ({ niche, insight: null }));

  const {
    register,
    control,
    getValues,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<SearchForm>({
    resolver: zodResolver(searchFormSchema),
    defaultValues: {
      name: "",
      country: searchDefaults.country,
      state: searchDefaults.state,
      city: searchDefaults.city,
      district: "",
      radiusKm: searchDefaults.radiusKm,
      niche: "",
      keywords: "",
      maxResults: searchDefaults.maxResults
    }
  });

  const formValues = useWatch({ control });

  const selectNiche = (niche: string) => {
    setValue("niche", niche, { shouldDirty: true, shouldValidate: true });
    if (!getValues("name")) {
      setValue("name", `${niche} em ${getValues("city") || "minha região"}`, {
        shouldDirty: true
      });
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      const payload = {
        name: values.name,
        country: values.country,
        state: values.state,
        city: values.city,
        district: values.district || null,
        radiusKm: values.radiusKm,
        niche: values.niche,
        keywords: (values.keywords ?? "")
          .split(",")
          .map((keyword) => keyword.trim())
          .filter(Boolean),
        maxResults: values.maxResults
      };
      const { data } = await api.post<SearchDTO>("/searches", payload);
      navigate(`/app/searches/${data.id}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  });

  const keywordCount = (formValues.keywords ?? "")
    .split(",")
    .map((keyword) => keyword.trim())
    .filter(Boolean).length;

  return (
    <main className="page search-builder-page">
      <div className="page-header page-header-featured">
        <div className="title-with-back">
          <button
            type="button"
            className="back-button"
            onClick={() => navigate("/app/searches")}
            aria-label="Voltar para pesquisas"
          >
            <ArrowLeft size={18} />
          </button>
          <div>
            <span className="eyebrow">Descoberta de leads</span>
            <h1>Nova pesquisa</h1>
            <p>Configure sua busca e encontre empresas com potencial comercial.</p>
          </div>
        </div>
        <div className="credit-notice"><Coins size={16} /> Esta ação utiliza 1 crédito</div>
      </div>

      {error ? <div className="alert-error" role="alert">{error}</div> : null}

      <form onSubmit={onSubmit} className="search-builder-layout">
        <div className="search-form-sections">
          <section className="form-section-card">
            <div className="form-section-heading">
              <span className="form-step">1</span>
              <div>
                <h2>Identifique sua pesquisa</h2>
                <p>Use um nome fácil de reconhecer na sua lista.</p>
              </div>
            </div>
            <div className="form-section-content">
              <div className="field">
                <label htmlFor="name">Nome da pesquisa</label>
                <div className="input-with-icon">
                  <Search size={16} aria-hidden="true" />
                  <input
                    id="name"
                    className="input input-lg"
                    placeholder="Ex.: Clínicas odontológicas em Moema"
                    aria-invalid={Boolean(errors.name)}
                    {...register("name")}
                  />
                </div>
                {errors.name ? <span className="field-error" role="alert">{errors.name.message}</span> : null}
              </div>
            </div>
          </section>

          <section className="form-section-card">
            <div className="form-section-heading">
              <span className="form-step">2</span>
              <div>
                <h2>Defina a região</h2>
                <p>Delimite onde as empresas devem ser encontradas.</p>
              </div>
            </div>
            <div className="form-section-content form-grid">
              <div className="field">
                <label htmlFor="country">País</label>
                <input id="country" className="input" aria-invalid={Boolean(errors.country)} {...register("country")} />
                {errors.country ? <span className="field-error" role="alert">{errors.country.message}</span> : null}
              </div>
              <div className="field">
                <label htmlFor="state">Estado</label>
                <input id="state" className="input" placeholder="São Paulo" aria-invalid={Boolean(errors.state)} {...register("state")} />
                {errors.state ? <span className="field-error" role="alert">{errors.state.message}</span> : null}
              </div>
              <div className="field">
                <label htmlFor="city">Cidade</label>
                <div className="input-with-icon">
                  <MapPin size={16} aria-hidden="true" />
                  <input id="city" className="input" placeholder="São Paulo" aria-invalid={Boolean(errors.city)} {...register("city")} />
                </div>
                {errors.city ? <span className="field-error" role="alert">{errors.city.message}</span> : null}
              </div>
              <div className="field">
                <label htmlFor="district">Bairro ou região <span className="optional-label">opcional</span></label>
                <input id="district" className="input" placeholder="Moema" {...register("district")} />
              </div>
              <div className="field full">
                <div className="field-label-row">
                  <label htmlFor="radiusKm">Raio de alcance</label>
                  <span className="field-value">{formValues.radiusKm ?? 10} km</span>
                </div>
                <input
                  id="radiusKm"
                  type="range"
                  className="range-input"
                  min={1}
                  max={100}
                  aria-invalid={Boolean(errors.radiusKm)}
                  {...register("radiusKm")}
                />
                <div className="range-labels"><span>1 km</span><span>100 km</span></div>
                {errors.radiusKm ? <span className="field-error" role="alert">{errors.radiusKm.message}</span> : null}
              </div>
            </div>
          </section>

          <section className="form-section-card">
            <div className="form-section-heading">
              <span className="form-step">3</span>
              <div>
                <h2>Escolha o público-alvo</h2>
                <p>Quanto mais específico, mais relevantes serão os resultados.</p>
              </div>
            </div>
            <div className="form-section-content section-stack">
              <div className="field">
                <label htmlFor="niche">Nicho ou segmento</label>
                <div className="input-with-icon">
                  <Target size={16} aria-hidden="true" />
                  <input
                    id="niche"
                    className="input input-lg"
                    placeholder="Ex.: Clínicas odontológicas"
                    aria-invalid={Boolean(errors.niche)}
                    {...register("niche")}
                  />
                </div>
                {errors.niche ? <span className="field-error" role="alert">{errors.niche.message}</span> : null}
                <span className="field-hint" style={{ marginTop: 10 }}>
                  Sugestões de segmentos
                </span>
                <div className="suggestion-list" aria-label="Sugestões de segmentos">
                  {suggestions.map(({ niche, insight }) => (
                    <button
                      key={niche}
                      type="button"
                      className={formValues.niche === niche ? "suggestion-chip active" : "suggestion-chip"}
                      onClick={() => selectNiche(niche)}
                    >
                      {niche}
                      {insight ? (
                        <span className="chip-meta">
                          {insight.smallSample
                            ? "Dados iniciais — amostra pequena"
                            : `${Math.round(insight.opportunityRate * 100)}% de oportunidade`}
                        </span>
                      ) : null}
                    </button>
                  ))}
                </div>
              </div>

              <div className="field">
                <div className="field-label-row">
                  <label htmlFor="keywords">Palavras-chave <span className="optional-label">opcional</span></label>
                  <span className="field-value">{keywordCount}/20</span>
                </div>
                <input
                  id="keywords"
                  className="input"
                  placeholder="dentista, implante, ortodontia"
                  {...register("keywords")}
                />
                <span className="field-hint"><Lightbulb size={13} /> Separe os termos por vírgulas.</span>
              </div>

              <div className="field">
                <label id="max-results-label">Quantidade máxima de empresas</label>
                <div className="segmented-options" role="group" aria-labelledby="max-results-label">
                  {RESULT_OPTIONS.map((amount) => (
                    <button
                      key={amount}
                      type="button"
                      className={Number(formValues.maxResults) === amount ? "segment-option active" : "segment-option"}
                      onClick={() => setValue("maxResults", amount, { shouldDirty: true, shouldValidate: true })}
                    >
                      {amount}
                    </button>
                  ))}
                </div>
                <input type="hidden" {...register("maxResults")} />
                {errors.maxResults ? <span className="field-error" role="alert">{errors.maxResults.message}</span> : null}
              </div>
            </div>
          </section>
        </div>

        <aside className="search-summary-card">
          <div className="summary-illustration" aria-hidden="true"><Crosshair size={25} /></div>
          <div>
            <span className="eyebrow">Resumo da busca</span>
            <h2>{formValues.niche || "Seu público-alvo"}</h2>
            <p>{formValues.city || "Cidade"}{formValues.district ? ` · ${formValues.district}` : ""}</p>
          </div>

          <div className="search-summary-list">
            <div><MapPin size={16} /><span>Área</span><strong>{formValues.radiusKm ?? 10} km</strong></div>
            <div><Building2 size={16} /><span>Limite</span><strong>até {formValues.maxResults ?? 60}</strong></div>
            <div><Sparkles size={16} /><span>Termos extras</span><strong>{keywordCount}</strong></div>
          </div>

          <div className="summary-tip">
            <CheckCircle2 size={17} />
            <p>Após criar, revise os dados e execute a pesquisa quando estiver pronto.</p>
          </div>

          <div className="summary-actions">
            <button type="submit" className="btn btn-primary btn-lg" disabled={isSubmitting}>
              {isSubmitting ? <span className="spinner spinner-sm spinner-light" /> : <Search size={16} />}
              {isSubmitting ? "Criando pesquisa..." : "Criar pesquisa"}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => navigate("/app/searches")}>
              Cancelar
            </button>
          </div>
        </aside>
      </form>
    </main>
  );
}
