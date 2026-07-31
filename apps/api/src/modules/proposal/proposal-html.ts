import { DEFAULT_PRICING_POLICY, type ProposalDTO } from "@prospectflow/shared";

/**
 * Print-optimized (A4) HTML for the proposal preview and PDF.
 * Self-contained: inline CSS only, no scripts, no external resources —
 * every dynamic value is HTML-escaped (spec section 21).
 */

function esc(value: string | null | undefined): string {
  if (!value) return "";
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function brl(value: number | null): string {
  if (value === null) return "—";
  return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR");
}

function multiline(value: string | null): string {
  return esc(value).replaceAll("\n", "<br />");
}

function listItems(values: string[]): string {
  return values.map((value) => `<li>${esc(value)}</li>`).join("");
}

const SERVICE_LABELS: Record<string, string> = {
  LANDING_PAGE: "Landing page",
  INSTITUTIONAL_WEBSITE: "Site institucional",
  E_COMMERCE: "E-commerce",
  CATALOG: "Catálogo digital",
  BOOKING_SYSTEM: "Sistema de agendamento",
  CRM: "CRM",
  CUSTOM_SYSTEM: "Sistema sob medida",
  REAL_ESTATE_SYSTEM: "Sistema imobiliário",
  CLINIC_SYSTEM: "Sistema para clínicas",
  AUTOMATION: "Automação",
  SEO: "SEO",
  WEBSITE_REDESIGN: "Redesign de site",
  SOCIAL_MEDIA_PAGE: "Presença digital",
  UNKNOWN: "Solução digital"
};

export function renderProposalHtml(
  proposal: ProposalDTO,
  organizationName: string
): string {
  const includedItems = proposal.items.filter((item) => item.included);
  const optionalItems = proposal.items.filter((item) => !item.included);

  // Entregável sem valor próprio faz parte do pacote — escrever "R$ 0,00" na
  // frente dele passa a impressão de item sem valor, e convida o cliente a
  // pedir a remoção. "Incluído" diz a mesma coisa sem depreciar o escopo.
  const money = (value: number | null): string =>
    value === null || value === 0 ? '<span class="muted">Incluído</span>' : brl(value);

  const itemRows = includedItems
    .map(
      (item) => `
      <tr>
        <td>
          <strong>${esc(item.name)}</strong>
          ${item.description ? `<div class="muted">${esc(item.description)}</div>` : ""}
        </td>
        <td class="num">${item.quantity}</td>
        <td class="num">${money(item.unitPrice)}</td>
        <td class="num">${money(item.total)}</td>
      </tr>`
    )
    .join("");

  const optionalRows = optionalItems
    .map(
      (item) => `
      <tr>
        <td>
          <strong>${esc(item.name)}</strong>
          ${item.description ? `<div class="muted">${esc(item.description)}</div>` : ""}
        </td>
        <td class="num">${brl(item.unitPrice)}</td>
      </tr>`
    )
    .join("");

  const timelineRows = proposal.timeline
    .map(
      (phase) => `
      <tr>
        <td><strong>${esc(phase.phase)}</strong>
          ${phase.description ? `<div class="muted">${esc(phase.description)}</div>` : ""}
        </td>
        <td class="num">${phase.estimatedDays !== null ? `${phase.estimatedDays} dias` : "—"}</td>
      </tr>`
    )
    .join("");

  const paymentLines: string[] = [];
  if (proposal.upfrontPercentage !== null) {
    // O valor em reais evita a conta de cabeca do cliente — quem precisa
    // calcular a entrada adia a decisao.
    const entrada = (proposal.total * proposal.upfrontPercentage) / 100;
    paymentLines.push(
      `Entrada de ${proposal.upfrontPercentage}% na aprovação: ${brl(entrada)}`
    );
  }
  if (proposal.installmentCount !== null && proposal.installmentValue !== null) {
    paymentLines.push(
      `Saldo em ${proposal.installmentCount}x de ${brl(proposal.installmentValue)}`
    );
  }
  if (DEFAULT_PRICING_POLICY.cashDiscount > 0 && proposal.total > 0) {
    const pct = Math.round(DEFAULT_PRICING_POLICY.cashDiscount * 100);
    const aVista = proposal.total * (1 - DEFAULT_PRICING_POLICY.cashDiscount);
    paymentLines.push(`À vista: ${brl(aVista)} (${pct}% de desconto)`);
  }
  if (proposal.maintenanceValue !== null) {
    // O campo guarda manutencao + hospedagem somadas (o banco tem uma coluna
    // so). O rotulo precisa dizer as duas coisas, senao o cliente entende que
    // a hospedagem vem de graca e cobra isso depois.
    paymentLines.push(
      `Manutenção e hospedagem: ${brl(proposal.maintenanceValue)}/mês (opcional)`
    );
  }

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8" />
<title>${esc(proposal.number)} — ${esc(proposal.title)}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: "Segoe UI", Arial, sans-serif;
    color: #1f2430;
    font-size: 12px;
    line-height: 1.55;
  }
  .page { padding: 34px 42px; }
  .cover {
    min-height: 260px;
    border-bottom: 3px solid #2a4d8f;
    padding-bottom: 26px;
    margin-bottom: 26px;
  }
  .cover .org { font-size: 13px; color: #2a4d8f; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; }
  .cover h1 { font-size: 26px; margin: 14px 0 6px; }
  .cover .meta { margin-top: 18px; display: flex; gap: 34px; flex-wrap: wrap; }
  .cover .meta div span { display: block; font-size: 10px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.05em; }
  .cover .meta div strong { font-size: 13px; }
  h2 {
    font-size: 14px; color: #2a4d8f; margin: 24px 0 8px;
    padding-bottom: 4px; border-bottom: 1px solid #e2e6ee;
    page-break-after: avoid;
  }
  p, li { font-size: 12px; }
  ul { padding-left: 18px; margin: 6px 0; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; page-break-inside: auto; }
  th { text-align: left; font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.04em; color: #6b7280; padding: 6px 8px; border-bottom: 1px solid #d7dce5; }
  td { padding: 7px 8px; border-bottom: 1px solid #edf0f4; vertical-align: top; }
  td.num, th.num { text-align: right; white-space: nowrap; }
  .muted { color: #6b7280; font-size: 11px; }
  .totals { margin-top: 10px; margin-left: auto; width: 260px; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 8px; }
  .totals .grand { border-top: 2px solid #2a4d8f; font-size: 14px; font-weight: 700; color: #2a4d8f; margin-top: 4px; padding-top: 8px; }
  .payment { margin-top: 10px; background: #f4f6fa; border-radius: 6px; padding: 12px 14px; }
  .section { page-break-inside: avoid; }
</style>
</head>
<body>
<div class="page">
  <div class="cover">
    <div class="org">${esc(organizationName)}</div>
    <h1>${esc(proposal.title)}</h1>
    <div class="muted">Proposta comercial preparada para <strong>${esc(proposal.companyName)}</strong></div>
    <div class="meta">
      <div><span>Número</span><strong>${esc(proposal.number)}</strong></div>
      <div><span>Data</span><strong>${formatDate(proposal.createdAt)}</strong></div>
      <div><span>Validade</span><strong>${formatDate(proposal.validUntil)}</strong></div>
      <div><span>Serviço</span><strong>${esc(SERVICE_LABELS[proposal.selectedService] ?? proposal.selectedService)}</strong></div>
      ${proposal.deliveryDays !== null ? `<div><span>Prazo estimado</span><strong>${proposal.deliveryDays} dias</strong></div>` : ""}
    </div>
  </div>

  ${proposal.executiveSummary ? `<div class="section"><h2>Resumo executivo</h2><p>${multiline(proposal.executiveSummary)}</p></div>` : ""}
  ${proposal.diagnosis ? `<div class="section"><h2>Diagnóstico</h2><p>${multiline(proposal.diagnosis)}</p></div>` : ""}
  ${proposal.recommendedSolution ? `<div class="section"><h2>Solução proposta</h2><p>${multiline(proposal.recommendedSolution)}</p></div>` : ""}

  ${
    includedItems.length > 0
      ? `<h2>Escopo e investimento</h2>
  <table>
    <thead><tr><th>Item</th><th class="num">Qtd</th><th class="num">Valor unitário</th><th class="num">Total</th></tr></thead>
    <tbody>${itemRows}</tbody>
  </table>
  <div class="totals">
    <div><span>Subtotal</span><span>${brl(proposal.subtotal)}</span></div>
    ${proposal.discountValue > 0 ? `<div><span>Desconto</span><span>− ${brl(proposal.discountValue)}</span></div>` : ""}
    <div class="grand"><span>Investimento total</span><span>${brl(proposal.total)}</span></div>
  </div>`
      : ""
  }

  ${
    paymentLines.length > 0
      ? `<div class="payment"><strong>Condições de pagamento</strong><ul>${listItems(paymentLines)}</ul></div>`
      : ""
  }

  ${
    optionalItems.length > 0
      ? `<h2>Itens opcionais</h2>
  <table>
    <thead><tr><th>Item</th><th class="num">Valor</th></tr></thead>
    <tbody>${optionalRows}</tbody>
  </table>`
      : ""
  }

  ${
    proposal.timeline.length > 0
      ? `<h2>Cronograma</h2>
  <table>
    <thead><tr><th>Fase</th><th class="num">Duração estimada</th></tr></thead>
    <tbody>${timelineRows}</tbody>
  </table>`
      : ""
  }

  ${proposal.assumptions.length > 0 ? `<div class="section"><h2>Premissas</h2><ul>${listItems(proposal.assumptions)}</ul></div>` : ""}
  ${proposal.exclusions.length > 0 ? `<div class="section"><h2>Não incluído</h2><ul>${listItems(proposal.exclusions)}</ul></div>` : ""}
  ${proposal.terms ? `<div class="section"><h2>Condições gerais</h2><p>${multiline(proposal.terms)}</p></div>` : ""}
  ${proposal.nextSteps.length > 0 ? `<div class="section"><h2>Próximos passos</h2><ul>${listItems(proposal.nextSteps)}</ul></div>` : ""}
</div>
</body>
</html>`;
}
