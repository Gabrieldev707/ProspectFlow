import { describe, expect, it } from "vitest";
import { ValidationError } from "../../lib/errors.js";
import { ProposalPricingService } from "./proposal-pricing.service.js";

const pricing = new ProposalPricingService();

describe("ProposalPricingService", () => {
  it("calcula total do item como quantidade × valor unitário", () => {
    expect(pricing.itemTotal(2, 1500).toNumber()).toBe(3000);
    expect(pricing.itemTotal(1.5, 999.99).toNumber()).toBe(1499.99);
  });

  it("soma apenas itens incluídos no subtotal", () => {
    const result = pricing.compute({
      items: [
        { quantity: 1, unitPrice: 5000, included: true },
        { quantity: 2, unitPrice: 500, included: true },
        { quantity: 1, unitPrice: 9999, included: false }
      ],
      discountValue: 0
    });
    expect(result.subtotal.toNumber()).toBe(6000);
    expect(result.total.toNumber()).toBe(6000);
  });

  it("aplica desconto sobre o subtotal", () => {
    const result = pricing.compute({
      items: [{ quantity: 1, unitPrice: 10000, included: true }],
      discountValue: 1500
    });
    expect(result.total.toNumber()).toBe(8500);
  });

  it("rejeita desconto maior que o subtotal", () => {
    expect(() =>
      pricing.compute({
        items: [{ quantity: 1, unitPrice: 1000, included: true }],
        discountValue: 2000
      })
    ).toThrow(ValidationError);
  });

  it("rejeita desconto negativo", () => {
    expect(() =>
      pricing.compute({
        items: [{ quantity: 1, unitPrice: 1000, included: true }],
        discountValue: -10
      })
    ).toThrow(ValidationError);
  });

  it("calcula entrada e parcelas sobre o valor financiado", () => {
    const result = pricing.compute({
      items: [{ quantity: 1, unitPrice: 10000, included: true }],
      discountValue: 0,
      upfrontPercentage: 40,
      installmentCount: 6
    });
    expect(result.upfrontValue?.toNumber()).toBe(4000);
    expect(result.installmentValue?.toNumber()).toBe(1000);
  });

  it("parcela o total inteiro quando não há entrada", () => {
    const result = pricing.compute({
      items: [{ quantity: 1, unitPrice: 9000, included: true }],
      discountValue: 0,
      installmentCount: 3
    });
    expect(result.installmentValue?.toNumber()).toBe(3000);
  });

  it("arredonda para 2 casas decimais", () => {
    const result = pricing.compute({
      items: [{ quantity: 1, unitPrice: 1000, included: true }],
      discountValue: 0,
      installmentCount: 3
    });
    expect(result.installmentValue?.toNumber()).toBe(333.33);
  });

  it("aceita item de desconto com valor negativo no subtotal", () => {
    const result = pricing.compute({
      items: [
        { quantity: 1, unitPrice: 5000, included: true },
        { quantity: 1, unitPrice: -500, included: true }
      ],
      discountValue: 0
    });
    expect(result.subtotal.toNumber()).toBe(4500);
  });

  it("rejeita percentual de entrada inválido", () => {
    expect(() =>
      pricing.compute({
        items: [{ quantity: 1, unitPrice: 1000, included: true }],
        discountValue: 0,
        upfrontPercentage: 150
      })
    ).toThrow(ValidationError);
  });
});
