import { ScopeClassifier } from "@prospectflow/ai";
import { loadEnv } from "@prospectflow/config";
import {
  quotePrice,
  SCOPE_MODIFIERS,
  SERVICE_CATALOG,
  findService,
  type CreateQuoteInput,
  type InterpretedQuoteDTO,
  type PriceQuote,
  type PricingPolicy,
  type ScopeInput
} from "@prospectflow/shared";

/**
 * Orçamento avulso — precifica QUALQUER projeto, dentro ou fora da lista de
 * prospecção.
 *
 * A confusão que este módulo desfaz: a lista de CNAE serve para DESCOBRIR
 * empresas no Radar. Ela nunca teve nada a ver com preço. Um app de estúdio de
 * tatuagem com painel admin e login custa o mesmo que um app de clínica com
 * painel admin e login — o preço vem de SERVIÇO + ESCOPO, não do ramo.
 *
 * Por isso não é preciso cadastrar 80 categorias para conseguir orçar.
 */
export class QuoteService {
  /** Serviços que o operador realmente vende (o resto nem aparece). */
  catalog() {
    return SERVICE_CATALOG.filter((service) => service.sold).map((service) => ({
      key: service.key,
      label: service.label,
      hoursMin: service.hoursMin ?? null,
      hoursMax: service.hoursMax ?? null,
      targetPrice: service.targetPrice ?? null,
      entryMinimum: service.entryMinimum ?? null,
      alwaysManualReview: service.alwaysManualReview ?? false
    }));
  }

  scopeOptions() {
    return Object.values(SCOPE_MODIFIERS).map((modifier) => ({
      id: modifier.id,
      label: modifier.label,
      pctMin: modifier.pctMin,
      pctMax: modifier.pctMax,
      note: "note" in modifier ? modifier.note : undefined
    }));
  }

  quote(input: CreateQuoteInput, policy: Partial<PricingPolicy> = {}): PriceQuote {
    return quotePrice(input.service, {
      scope: input.scope as ScopeInput,
      policy,
      // Escopo informado pelo operador ⇒ o diagnóstico já aconteceu.
      confidence: "MEDIUM"
    });
  }

  /**
   * Modo "descreva em texto livre".
   *
   * A IA faz UMA coisa: classificar o escopo. Ela NUNCA escolhe o número —
   * quem calcula é o motor determinístico, com a tabela do operador. Se a IA
   * pudesse cravar preço, ela alucinaria valores; e proposta com preço
   * alucinado é pior que proposta nenhuma.
   *
   * Sem IA configurada, devolve `aiAvailable: false` e o usuário cai no
   * formulário manual — que sempre funciona.
   */
  async interpret(description: string): Promise<InterpretedQuoteDTO> {
    const heuristic = this.heuristicScope(description);
    const classifier = this.buildClassifier();

    if (!classifier) return { ...heuristic, aiAvailable: false };

    try {
      const result = await classifier.classify(description);
      return {
        service: result.service,
        serviceLabel: findService(result.service)?.label ?? result.service,
        scope: result.scope,
        interpretation: result.interpretation,
        needsReview: result.needsReview,
        aiAvailable: true
      };
    } catch {
      // IA fora do ar não derruba o orçamento: cai na heurística, que é
      // determinística e sempre responde. O preço nunca dependeu da IA.
      return { ...heuristic, aiAvailable: false };
    }
  }

  /** Ollama local tem precedência: é grátis e não sai da máquina. */
  private buildClassifier(): ScopeClassifier | null {
    const env = loadEnv();

    if (env.OLLAMA_BASE_URL && env.OLLAMA_MODEL) {
      return new ScopeClassifier({
        baseUrl: `${env.OLLAMA_BASE_URL.replace(/\/$/, "")}/v1/chat/completions`,
        model: env.OLLAMA_MODEL,
        timeoutMs: env.OLLAMA_TIMEOUT_MS
      });
    }

    if (env.HERMES_EXTERNAL_AI_ENABLED && env.QWEN_API_KEY) {
      return new ScopeClassifier({
        baseUrl: env.QWEN_BASE_URL,
        model: env.QWEN_MODEL,
        apiKey: env.QWEN_API_KEY,
        timeoutMs: env.QWEN_TIMEOUT_MS
      });
    }

    return null;
  }

  /**
   * Classificação determinística por palavra-chave. É o piso: funciona sem IA,
   * sem rede e sem surpresa. A IA melhora isso, não substitui.
   */
  private heuristicScope(
    description: string
  ): Omit<InterpretedQuoteDTO, "aiAvailable"> {
    const text = description
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "");

    const has = (...terms: string[]) => terms.some((term) => text.includes(term));

    const scope: Record<string, boolean> = {
      adminPanel: has("painel", "admin", "dashboard", "gerenciar", "gestao"),
      authAndRoles: has("login", "autenticacao", "perfil de acesso", "perfis", "usuario", "permissao"),
      complexIntegration: has("pagamento", "gateway", "erp", "api", "webhook", "integracao critica"),
      simpleIntegration: has("whatsapp", "mapa", "formulario", "integracao"),
      contentMigration: has("migrar", "migracao", "site antigo"),
      advancedAnimations: has("animacao", "animacoes", "interativo", "3d"),
      fullyCustomDesign: has("do zero", "personalizado", "design proprio", "identidade"),
      clientHasNoContent: has("sem conteudo", "sem texto", "sem foto", "nao tenho"),
      urgentDeadline: has("urgente", "pra ontem", "com pressa", "rapido")
    };

    // Serviço: do mais complexo para o mais simples — quem pede painel + login
    // está pedindo sistema, não landing page.
    let service = "LANDING_PAGE";
    if (has("e-commerce", "ecommerce", "loja virtual", "carrinho", "checkout")) {
      service = "E_COMMERCE";
    } else if (
      scope.adminPanel ||
      scope.authAndRoles ||
      has("aplicativo", "app", "sistema", "plataforma")
    ) {
      service = "CUSTOM_SYSTEM";
    } else if (has("agendamento", "agenda", "marcar horario", "reserva")) {
      service = "BOOKING_SYSTEM";
    } else if (has("catalogo", "vitrine", "produtos")) {
      service = "CATALOG";
    } else if (has("institucional", "paginas", "sobre nos", "site completo")) {
      service = "INSTITUTIONAL_WEBSITE";
    } else if (has("redesign", "refazer", "reformular", "modernizar")) {
      service = "WEBSITE_REDESIGN";
    }

    const flagged = Object.entries(scope)
      .filter(([, value]) => value)
      .map(([key]) => SCOPE_MODIFIERS[key as keyof typeof SCOPE_MODIFIERS]?.label ?? key);

    return {
      service,
      serviceLabel: findService(service)?.label ?? service,
      scope,
      interpretation:
        flagged.length > 0
          ? `Identificado por palavras-chave: ${flagged.join(", ")}.`
          : "Nenhum item de escopo identificado no texto. Confira e marque manualmente.",
      // Texto curto ou sem sinal ⇒ o operador precisa conferir antes de aceitar.
      needsReview: flagged.length === 0 || description.trim().length < 40
    };
  }

}

export const quoteService = new QuoteService();
