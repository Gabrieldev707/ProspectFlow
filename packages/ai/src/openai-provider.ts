import { z } from "zod";
import {
  type AIProvider,
  type AIResult,
  type AIUsage,
  type CompanyAnalysisInput,
  type CompanyAnalysisOutput,
  type FollowUpInput,
  type FollowUpOutput,
  type OutreachMessageInput,
  type OutreachMessageOutput
} from "@prospectflow/shared";
import {
  DIAGNOSIS_SYSTEM_PROMPT,
  FOLLOW_UP_SYSTEM_PROMPT,
  MESSAGE_SYSTEM_PROMPT,
  buildDiagnosisUserPrompt,
  buildFollowUpUserPrompt,
  buildMessageUserPrompt
} from "./prompts.js";

const OPENAI_API_URL = "https://api.openai.com/v1/chat/completions";

/** Rough USD cost per 1M tokens for cost estimation only. */
const PRICING: Record<string, { input: number; output: number }> = {
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "gpt-4o": { input: 2.5, output: 10 }
};

const diagnosisSchema = z.object({
  companySummary: z.string(),
  commercialDiagnosis: z.string(),
  recommendedApproach: z.string(),
  salesArguments: z.array(z.string()).default([]),
  objections: z
    .array(z.object({ objection: z.string(), answer: z.string() }))
    .default([]),
  proposalSummary: z.string()
});

const messageSchema = z.object({
  subject: z.string().default(""),
  message: z.string(),
  cta: z.string().default("")
});

const followUpSchema = z.object({
  message: z.string()
});

const completionResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string() })
      })
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().default(0),
      completion_tokens: z.number().default(0)
    })
    .optional()
});

export interface OpenAIProviderOptions {
  apiKey: string;
  model?: string;
  timeoutMs?: number;
}

/**
 * OpenAI implementation of the AIProvider contract.
 * Uses the raw HTTP API (JSON mode) — no SDK dependency.
 */
export class OpenAIProvider implements AIProvider {
  readonly name = "openai";
  readonly model: string;
  private readonly apiKey: string;
  private readonly timeoutMs: number;

  constructor(options: OpenAIProviderOptions) {
    if (!options.apiKey) {
      throw new Error("OpenAIProvider requires an API key");
    }
    this.apiKey = options.apiKey;
    this.model = options.model ?? "gpt-4o-mini";
    this.timeoutMs = options.timeoutMs ?? 60_000;
  }

  async generateCompanyAnalysis(
    input: CompanyAnalysisInput
  ): Promise<AIResult<CompanyAnalysisOutput>> {
    const { content, usage } = await this.complete(
      DIAGNOSIS_SYSTEM_PROMPT,
      buildDiagnosisUserPrompt(input)
    );
    const parsed = diagnosisSchema.parse(JSON.parse(content));
    return {
      data: parsed,
      provider: this.name,
      model: this.model,
      usage
    };
  }

  async generateOutreachMessage(
    input: OutreachMessageInput
  ): Promise<AIResult<OutreachMessageOutput>> {
    const { content, usage } = await this.complete(
      MESSAGE_SYSTEM_PROMPT,
      buildMessageUserPrompt(input)
    );
    const parsed = messageSchema.parse(JSON.parse(content));
    const message =
      input.channel === "WHATSAPP" ? parsed.message.slice(0, 700) : parsed.message;

    return {
      data: {
        subject: parsed.subject,
        message,
        cta: parsed.cta,
        channel: input.channel,
        tone: input.tone
      },
      provider: this.name,
      model: this.model,
      usage
    };
  }

  async generateFollowUp(input: FollowUpInput): Promise<AIResult<FollowUpOutput>> {
    const { content, usage } = await this.complete(
      FOLLOW_UP_SYSTEM_PROMPT,
      buildFollowUpUserPrompt(input)
    );
    const parsed = followUpSchema.parse(JSON.parse(content));
    return {
      data: { message: parsed.message, channel: input.channel },
      provider: this.name,
      model: this.model,
      usage
    };
  }

  private async complete(
    systemPrompt: string,
    userPrompt: string
  ): Promise<{ content: string; usage: AIUsage }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    try {
      const response = await fetch(OPENAI_API_URL, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${this.apiKey}`
        },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.7,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userPrompt }
          ]
        })
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(
          `OpenAI request failed with status ${response.status}: ${body.slice(0, 500)}`
        );
      }

      const json = completionResponseSchema.parse(await response.json());
      const choice = json.choices[0];
      if (!choice) {
        throw new Error("OpenAI returned no choices");
      }

      const tokensInput = json.usage?.prompt_tokens ?? 0;
      const tokensOutput = json.usage?.completion_tokens ?? 0;
      const pricing = PRICING[this.model] ?? { input: 0, output: 0 };
      const costEstimate =
        (tokensInput * pricing.input + tokensOutput * pricing.output) / 1_000_000;

      return {
        content: choice.message.content,
        usage: { tokensInput, tokensOutput, costEstimate }
      };
    } finally {
      clearTimeout(timer);
    }
  }
}
