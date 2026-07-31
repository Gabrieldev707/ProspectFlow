import { createHash } from "node:crypto";
import {
  EvidenceField,
  toE164BR,
  type EvidenceField as EvidenceFieldType
} from "@prospectflow/shared";

export class InvalidEvidenceValueError extends Error {
  constructor(field: EvidenceFieldType, value: string) {
    super(`Valor inválido para evidência ${field}: ${value}`);
    this.name = "InvalidEvidenceValueError";
  }
}

function digitsOnly(value: string): string {
  return value.replace(/\D/g, "");
}

/**
 * Delegado ao normalizador canônico de @prospectflow/shared.
 *
 * A cópia local aplicava "11 dígitos => prefixa 55" sem validar nada: um 0800
 * virava "5508001234567" e um DDD inexistente passava batido. Pior, a mesma
 * função existia em apps/worker/extractors com o mesmo defeito.
 *
 * Devolve string vazia para número inválido — o chamador já trata vazio como
 * InvalidEvidenceValueError.
 */
export function normalizePhone(value: string): string {
  return toE164BR(value) ?? "";
}

export function normalizeUrl(value: string): string {
  const prepared = /^https?:\/\//i.test(value.trim())
    ? value.trim()
    : `https://${value.trim()}`;
  const url = new URL(prepared);
  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  const pathname = url.pathname.replace(/\/+$/, "");
  return `${hostname}${pathname === "/" ? "" : pathname}`.toLowerCase();
}

export function normalizeText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

export function isValidCnpj(value: string): boolean {
  const digits = digitsOnly(value);
  if (digits.length !== 14 || /^(\d)\1+$/.test(digits)) return false;

  const calculateDigit = (length: number): number => {
    let factor = length - 7;
    let sum = 0;
    for (let index = 0; index < length; index += 1) {
      sum += Number(digits[index]) * factor;
      factor = factor === 2 ? 9 : factor - 1;
    }
    const remainder = sum % 11;
    return remainder < 2 ? 0 : 11 - remainder;
  };

  return (
    calculateDigit(12) === Number(digits[12]) &&
    calculateDigit(13) === Number(digits[13])
  );
}

export function normalizeEvidenceValue(
  field: EvidenceFieldType,
  value: string
): string {
  const trimmed = value.trim();
  if (!trimmed) throw new InvalidEvidenceValueError(field, value);

  let normalized: string;
  switch (field) {
    case EvidenceField.PHONE:
    case EvidenceField.WHATSAPP:
      normalized = normalizePhone(trimmed);
      break;
    case EvidenceField.WEBSITE:
    case EvidenceField.INSTAGRAM:
      try {
        normalized = normalizeUrl(trimmed);
      } catch {
        throw new InvalidEvidenceValueError(field, value);
      }
      break;
    case EvidenceField.EMAIL:
      normalized = trimmed.toLowerCase();
      break;
    case EvidenceField.CNPJ:
      normalized = digitsOnly(trimmed);
      if (!isValidCnpj(normalized)) {
        throw new InvalidEvidenceValueError(field, value);
      }
      break;
    case EvidenceField.ADDRESS:
    case EvidenceField.BUSINESS_NAME:
      normalized = normalizeText(trimmed);
      break;
  }

  if (!normalized) throw new InvalidEvidenceValueError(field, value);
  return normalized;
}

export function hashEvidenceSource(sourceUrl?: string | null): string {
  return createHash("sha256")
    .update(sourceUrl?.trim() || "none")
    .digest("hex");
}
