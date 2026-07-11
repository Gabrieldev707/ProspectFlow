import { Prisma } from "@prospectflow/database";
import { ValidationError } from "../../lib/errors.js";

const Decimal = Prisma.Decimal;
type DecimalValue = Prisma.Decimal.Value;

export interface PricingItemInput {
  quantity: DecimalValue;
  unitPrice: DecimalValue;
  included: boolean;
}

export interface PricingResult {
  subtotal: Prisma.Decimal;
  total: Prisma.Decimal;
  installmentValue: Prisma.Decimal | null;
  upfrontValue: Prisma.Decimal | null;
}

/**
 * ProposalPricingService — the SYSTEM computes every official value
 * (spec section 15). The content engine never defines or alters prices.
 * All math uses Decimal; results are rounded to 2 decimal places.
 */
export class ProposalPricingService {
  itemTotal(quantity: DecimalValue, unitPrice: DecimalValue): Prisma.Decimal {
    return new Decimal(quantity).mul(new Decimal(unitPrice)).toDecimalPlaces(2);
  }

  compute(params: {
    items: PricingItemInput[];
    discountValue: DecimalValue;
    upfrontPercentage?: number | null;
    installmentCount?: number | null;
  }): PricingResult {
    const discount = new Decimal(params.discountValue ?? 0);
    if (discount.isNegative()) {
      throw new ValidationError("Desconto não pode ser negativo");
    }

    const subtotal = params.items
      .filter((item) => item.included)
      .reduce(
        (sum, item) => sum.add(this.itemTotal(item.quantity, item.unitPrice)),
        new Decimal(0)
      )
      .toDecimalPlaces(2);

    if (discount.gt(subtotal) && subtotal.gte(0)) {
      throw new ValidationError("Desconto não pode ser maior que o subtotal");
    }

    const total = subtotal.sub(discount).toDecimalPlaces(2);
    if (total.isNegative()) {
      throw new ValidationError("O total da proposta não pode ser negativo");
    }

    let upfrontValue: Prisma.Decimal | null = null;
    let installmentValue: Prisma.Decimal | null = null;

    const upfrontPercentage = params.upfrontPercentage ?? null;
    if (upfrontPercentage !== null) {
      if (upfrontPercentage < 0 || upfrontPercentage > 100) {
        throw new ValidationError("Percentual de entrada deve estar entre 0 e 100");
      }
      upfrontValue = total.mul(upfrontPercentage).div(100).toDecimalPlaces(2);
    }

    const installmentCount = params.installmentCount ?? null;
    if (installmentCount !== null) {
      if (installmentCount < 1) {
        throw new ValidationError("Número de parcelas deve ser pelo menos 1");
      }
      const financed = upfrontValue ? total.sub(upfrontValue) : total;
      installmentValue = financed.div(installmentCount).toDecimalPlaces(2);
    }

    return { subtotal, total, installmentValue, upfrontValue };
  }
}

export const proposalPricingService = new ProposalPricingService();
