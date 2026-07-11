import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router-dom";
import { z } from "zod";
import { type SearchDTO } from "@prospectflow/shared";
import { api, apiErrorMessage } from "../lib/api.js";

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
    .max(200, "Máximo 200 empresas")
});

type SearchForm = z.infer<typeof searchFormSchema>;

export function NewSearchPage() {
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<SearchForm>({
    resolver: zodResolver(searchFormSchema),
    defaultValues: {
      country: "Brasil",
      radiusKm: 10,
      maxResults: 100
    }
  });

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

  return (
    <main className="page">
      <div className="page-header">
        <div>
          <h1>Nova pesquisa</h1>
          <p>Defina onde e o que procurar. A criação consome 1 crédito.</p>
        </div>
      </div>

      {error ? <div className="alert-error">{error}</div> : null}

      <div className="card">
        <div className="card-body">
          <form onSubmit={onSubmit} className="section-stack">
            <div className="form-grid">
              <div className="field full">
                <label htmlFor="name">Nome da pesquisa</label>
                <input
                  id="name"
                  className="input"
                  placeholder="Clínicas odontológicas em Moema"
                  {...register("name")}
                />
                {errors.name ? (
                  <span className="field-error">{errors.name.message}</span>
                ) : null}
              </div>

              <div className="field">
                <label htmlFor="country">País</label>
                <input id="country" className="input" {...register("country")} />
                {errors.country ? (
                  <span className="field-error">{errors.country.message}</span>
                ) : null}
              </div>
              <div className="field">
                <label htmlFor="state">Estado</label>
                <input
                  id="state"
                  className="input"
                  placeholder="São Paulo"
                  {...register("state")}
                />
                {errors.state ? (
                  <span className="field-error">{errors.state.message}</span>
                ) : null}
              </div>

              <div className="field">
                <label htmlFor="city">Cidade</label>
                <input
                  id="city"
                  className="input"
                  placeholder="São Paulo"
                  {...register("city")}
                />
                {errors.city ? (
                  <span className="field-error">{errors.city.message}</span>
                ) : null}
              </div>
              <div className="field">
                <label htmlFor="district">Bairro ou região (opcional)</label>
                <input
                  id="district"
                  className="input"
                  placeholder="Moema"
                  {...register("district")}
                />
              </div>

              <div className="field">
                <label htmlFor="radiusKm">Raio (km)</label>
                <input
                  id="radiusKm"
                  type="number"
                  className="input"
                  min={1}
                  max={100}
                  {...register("radiusKm")}
                />
                {errors.radiusKm ? (
                  <span className="field-error">{errors.radiusKm.message}</span>
                ) : null}
              </div>
              <div className="field">
                <label htmlFor="maxResults">Quantidade máxima de empresas</label>
                <input
                  id="maxResults"
                  type="number"
                  className="input"
                  min={1}
                  max={200}
                  {...register("maxResults")}
                />
                {errors.maxResults ? (
                  <span className="field-error">{errors.maxResults.message}</span>
                ) : null}
              </div>

              <div className="field full">
                <label htmlFor="niche">Nicho</label>
                <input
                  id="niche"
                  className="input"
                  placeholder="Clínicas odontológicas"
                  {...register("niche")}
                />
                {errors.niche ? (
                  <span className="field-error">{errors.niche.message}</span>
                ) : null}
              </div>

              <div className="field full">
                <label htmlFor="keywords">Palavras-chave (separadas por vírgula)</label>
                <input
                  id="keywords"
                  className="input"
                  placeholder="dentista, odontologia, implante"
                  {...register("keywords")}
                />
              </div>
            </div>

            <div className="form-actions">
              <button
                type="button"
                className="btn"
                onClick={() => navigate("/app/searches")}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                {isSubmitting ? "Criando..." : "Criar pesquisa"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </main>
  );
}
