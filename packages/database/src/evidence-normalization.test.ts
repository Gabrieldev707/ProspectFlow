import { describe, expect, it } from "vitest";
import { EvidenceField } from "@prospectflow/shared";
import {
  InvalidEvidenceValueError,
  hashEvidenceSource,
  isValidCnpj,
  normalizeEvidenceValue
} from "./evidence-normalization.js";

describe("evidence normalization", () => {
  it("normalizes Brazilian phones and URLs deterministically", () => {
    expect(
      normalizeEvidenceValue(EvidenceField.PHONE, "(11) 99999-8888")
    ).toBe("5511999998888");
    expect(
      normalizeEvidenceValue(EvidenceField.WEBSITE, "https://www.Example.com/")
    ).toBe("example.com");
  });

  it("validates CNPJ check digits", () => {
    expect(isValidCnpj("04.252.011/0001-10")).toBe(true);
    expect(isValidCnpj("11.111.111/1111-11")).toBe(false);
    expect(() =>
      normalizeEvidenceValue(EvidenceField.CNPJ, "11.111.111/1111-11")
    ).toThrow(InvalidEvidenceValueError);
  });

  it("hashes a missing source with a stable value", () => {
    expect(hashEvidenceSource(null)).toBe(hashEvidenceSource(undefined));
    expect(hashEvidenceSource("https://example.com")).not.toBe(
      hashEvidenceSource(null)
    );
  });
});
