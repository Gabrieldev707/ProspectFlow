import { describe, expect, it } from "vitest";
import { RecommendedService } from "@prospectflow/shared";
import { PRELIMINARY_SCOPE_WARNING, getScopeSuggestion } from "./scope-templates.js";

describe("scope templates", () => {
  it("possui template para todos os serviços", () => {
    for (const service of Object.values(RecommendedService)) {
      const suggestion = getScopeSuggestion(service);
      expect(suggestion.items.length).toBeGreaterThan(0);
      expect(suggestion.timeline.length).toBeGreaterThan(0);
    }
  });

  it("sistema personalizado gera escopo preliminar com aviso", () => {
    const suggestion = getScopeSuggestion(RecommendedService.CUSTOM_SYSTEM);
    expect(suggestion.preliminary).toBe(true);
    expect(suggestion.warning).toBe(PRELIMINARY_SCOPE_WARNING);
  });

  it("landing page inclui os blocos essenciais da spec", () => {
    const names = getScopeSuggestion(RecommendedService.LANDING_PAGE).items.map(
      (item) => item.name.toLowerCase()
    );
    const joined = names.join(" | ");
    for (const expected of ["hero", "whatsapp", "formulário", "seo", "analytics"]) {
      expect(joined).toContain(expected);
    }
  });

  it("templates definitivos não têm aviso de preliminar", () => {
    const suggestion = getScopeSuggestion(RecommendedService.LANDING_PAGE);
    expect(suggestion.preliminary).toBe(false);
    expect(suggestion.warning).toBeNull();
  });
});
