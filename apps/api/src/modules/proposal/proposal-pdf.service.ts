import type * as PlaywrightCore from "playwright-core";
import { loadEnv } from "@prospectflow/config";
import { CreditService, getPrisma } from "@prospectflow/database";
import { InsufficientCreditsDbError } from "@prospectflow/database";
import { AppError, InsufficientCreditsError } from "../../lib/errors.js";
import { proposalService } from "./proposal.service.js";
import { renderProposalHtml } from "./proposal-html.js";

const PDF_CREDIT_COST = 1;

/**
 * PDF generation via headless Chromium (spec section 21).
 *
 * playwright-core is loaded lazily and tries locally installed browsers
 * first (Chrome, then Edge — present on Windows by default), so no browser
 * download is required in most environments. The HTML is fully generated
 * server-side, escaped, script-free and rendered with JavaScript disabled —
 * no SSRF surface and no arbitrary script execution.
 */
export class ProposalPdfService {
  private get prisma() {
    return getPrisma();
  }

  async renderPreviewHtml(organizationId: string, proposalId: string): Promise<string> {
    const proposal = await proposalService.getById(organizationId, proposalId);
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { name: true }
    });
    return renderProposalHtml(proposal, organization.name);
  }

  async renderPdf(organizationId: string, proposalId: string): Promise<Buffer> {
    const env = loadEnv();
    const html = await this.renderPreviewHtml(organizationId, proposalId);

    // 1 credit per proposal (idempotent): regenerating the same proposal's
    // PDF does not charge again.
    const idempotencyKey = `pdf_${proposalId}`;
    const credits = new CreditService(this.prisma);
    try {
      await credits.consume({
        organizationId,
        amount: PDF_CREDIT_COST,
        description: "Geração de PDF de proposta",
        referenceType: "PROPOSAL",
        referenceId: proposalId,
        idempotencyKey
      });
    } catch (error) {
      if (error instanceof InsufficientCreditsDbError) {
        throw new InsufficientCreditsError(error.required, error.available);
      }
      throw error;
    }

    try {
      const pdf = await this.htmlToPdf(html, env.PROPOSAL_PDF_TIMEOUT_MS);

      await this.prisma.proposalEvent.create({
        data: { proposalId, type: "PDF_GENERATED", description: "PDF exportado" }
      });

      return pdf;
    } catch (error) {
      // No result delivered: give the credit back and free the idempotency
      // key so the next attempt is charged (and refunded) correctly.
      await this.prisma.creditTransaction
        .updateMany({
          where: { idempotencyKey },
          data: { idempotencyKey: null }
        })
        .catch(() => undefined);
      await credits
        .add({
          organizationId,
          amount: PDF_CREDIT_COST,
          description: "Estorno — geração de PDF falhou",
          type: "REFUND",
          referenceType: "PROPOSAL",
          referenceId: proposalId
        })
        .catch(() => undefined);
      throw error;
    }
  }

  private async htmlToPdf(html: string, timeoutMs: number): Promise<Buffer> {
    let playwright: typeof PlaywrightCore;
    try {
      playwright = await import("playwright-core");
    } catch {
      throw new AppError(
        501,
        "PDF_UNAVAILABLE",
        "Geração de PDF indisponível: dependência playwright-core não instalada."
      );
    }

    const browser = await this.launchBrowser(playwright);

    try {
      const context = await browser.newContext({ javaScriptEnabled: false });
      const page = await context.newPage();
      await page.setContent(html, { waitUntil: "load", timeout: timeoutMs });

      const pdf = await page.pdf({
        format: "A4",
        printBackground: true,
        displayHeaderFooter: true,
        headerTemplate: "<span></span>",
        footerTemplate: `
          <div style="width:100%;font-size:8px;color:#9aa1ac;padding:0 42px;display:flex;justify-content:space-between;">
            <span>ProspectFlow</span>
            <span>Página <span class="pageNumber"></span> de <span class="totalPages"></span></span>
          </div>`,
        margin: { top: "14mm", bottom: "16mm", left: "0", right: "0" }
      });

      return Buffer.from(pdf);
    } finally {
      await browser.close();
    }
  }

  private async launchBrowser(playwright: typeof PlaywrightCore) {
    // Locally installed browsers first — zero downloads on dev machines.
    const channels = ["chrome", "msedge", undefined] as const;
    let lastError: unknown = null;

    for (const channel of channels) {
      try {
        return await playwright.chromium.launch({
          headless: true,
          ...(channel ? { channel } : {})
        });
      } catch (error) {
        lastError = error;
      }
    }

    throw new AppError(
      501,
      "PDF_UNAVAILABLE",
      "Geração de PDF indisponível: nenhum navegador Chromium encontrado. " +
        "Instale o Google Chrome/Microsoft Edge ou rode " +
        '"pnpm --filter @prospectflow/api exec playwright-core install chromium". ' +
        `Detalhe: ${lastError instanceof Error ? lastError.message.slice(0, 200) : "desconhecido"}`
    );
  }
}

export const proposalPdfService = new ProposalPdfService();
