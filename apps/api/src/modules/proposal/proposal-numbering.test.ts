import { describe, expect, it } from "vitest";
import { formatProposalNumber } from "./proposal-numbering.js";

describe("formatProposalNumber", () => {
  it("formata no padrão PF-ANO-000000", () => {
    expect(formatProposalNumber(2026, 1)).toBe("PF-2026-000001");
    expect(formatProposalNumber(2026, 42)).toBe("PF-2026-000042");
    expect(formatProposalNumber(2027, 123456)).toBe("PF-2027-123456");
  });

  it("não trunca valores acima de 6 dígitos", () => {
    expect(formatProposalNumber(2026, 1234567)).toBe("PF-2026-1234567");
  });
});
