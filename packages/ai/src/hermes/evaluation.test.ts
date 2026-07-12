import { describe, expect, it } from "vitest";
import { HermesContextBuilder } from "./context-builder.js";
import { HermesDecisionEngine } from "./decision-engine.js";
import { HERMES_EVALUATION_CASES, evaluateHermesDraft } from "./evaluation.js";
import { SystemDraftProvider } from "./draft-provider.js";

describe("Hermes anonymized quality evaluation", () => {
  it("keeps every deterministic fallback grounded and policy compliant", async () => {
    for (const fixture of HERMES_EVALUATION_CASES) {
      const context = new HermesContextBuilder().build(fixture.input);
      const decision = new HermesDecisionEngine().decide(context);
      const draft = await new SystemDraftProvider().generateDrafts(context, decision);
      expect(evaluateHermesDraft(draft.messageDraft, context, decision), fixture.id).toMatchObject({ passed: true, score: 100 });
    }
  });

  it("rejects invented reputation, links and prices", () => {
    const context = new HermesContextBuilder().build(HERMES_EVALUATION_CASES[2]!.input);
    const decision = new HermesDecisionEngine().decide(context);
    const result = evaluateHermesDraft(
      "O Bistrô Central tem ótimas avaliações. Veja https://example.com por R$ 99.",
      context,
      decision
    );
    expect(result.passed).toBe(false);
    expect(result.checks).toMatchObject({ noLink: false, noPrice: false, noUnknownClaim: false });
  });
});
