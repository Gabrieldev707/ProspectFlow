import { zodResolver } from "@hookform/resolvers/zod";
import { Radar } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { apiErrorMessage } from "../lib/api.js";
import { useAuth } from "../lib/auth.js";

const registerFormSchema = z.object({
  name: z.string().min(2, "Informe seu nome"),
  organizationName: z.string().min(2, "Informe o nome da sua empresa ou agência"),
  email: z.string().email("Informe um email válido"),
  password: z.string().min(8, "A senha deve ter pelo menos 8 caracteres")
});

type RegisterForm = z.infer<typeof registerFormSchema>;

export function RegisterPage() {
  const { register: registerAccount } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting }
  } = useForm<RegisterForm>({ resolver: zodResolver(registerFormSchema) });

  const onSubmit = handleSubmit(async (values) => {
    setError(null);
    try {
      await registerAccount(values);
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
          <h1>Criar conta</h1>
          <p className="muted">Comece a prospectar em poucos minutos.</p>
        </div>
        {error ? <div className="alert-error">{error}</div> : null}
        <form className="auth-form" onSubmit={onSubmit}>
          <div className="field">
            <label htmlFor="name">Seu nome</label>
            <input id="name" className="input" autoComplete="name" {...register("name")} />
            {errors.name ? (
              <span className="field-error">{errors.name.message}</span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="organizationName">Empresa / agência</label>
            <input
              id="organizationName"
              className="input"
              placeholder="Minha Agência"
              {...register("organizationName")}
            />
            {errors.organizationName ? (
              <span className="field-error">{errors.organizationName.message}</span>
            ) : null}
          </div>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              className="input"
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
              autoComplete="new-password"
              {...register("password")}
            />
            {errors.password ? (
              <span className="field-error">{errors.password.message}</span>
            ) : null}
          </div>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? "Criando conta..." : "Criar conta"}
          </button>
        </form>
        <div className="auth-footer">
          Já tem conta? <Link to="/login">Entrar</Link>
        </div>
      </div>
    </div>
  );
}
