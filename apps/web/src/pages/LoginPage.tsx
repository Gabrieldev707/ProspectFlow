import { zodResolver } from "@hookform/resolvers/zod";
import { Radar } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { apiErrorMessage } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";

const loginFormSchema = z.object({
  email: z.string().email("Informe um email válido"),
  password: z.string().min(1, "Informe a senha")
});

type LoginForm = z.infer<typeof loginFormSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<LoginForm>({ resolver: zodResolver(loginFormSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await login(values.email, values.password);
      navigate("/app");
    } catch (err) {
      setError(apiErrorMessage(err));
    }
  });

  return (
    <div className="auth-layout">
      <div className="auth-card">
        <div className="auth-brand">
          <Radar size={24} />
          ProspectFlow
        </div>
        <div>
          <h1>Entrar</h1>
          <p className="muted">Encontre empresas que precisam dos seus serviços.</p>
        </div>
        {error ? <div className="alert-error">{error}</div> : null}
        <form className="auth-form" onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="input"
              placeholder="voce@empresa.com"
              autoComplete="email"
              {...register("email")}
            />
            {errors.email ? (
              <span className="field-error">{errors.email.message}</span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="password">Senha</label>
            <input
              id="password"
              type="password"
              className="input"
              autoComplete="current-password"
              {...register("password")}
            />
            {errors.password ? (
              <span className="field-error">{errors.password.message}</span>
            ) : null}
          </div>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? "Entrando..." : "Entrar"}
          </button>
        </form>
        <div className="auth-footer">
          Não tem conta? <Link to="/register">Criar conta</Link>
        </div>
      </div>
    </div>
  );
}
