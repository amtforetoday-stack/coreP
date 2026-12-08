/**
 * AI comment-analyzer for Performance 360 (ported from the HR app).
 *
 * Checks whether a written justification actually supports the numeric rating across the whole
 * 1-5 scale. Advisory only — the DB trigger still governs the raw rating.
 *
 * Core P has no ANTHROPIC_API_KEY by default: aiReviewConfigured() is false, every call returns a
 * "skipped" result, and the UI hides the AI parts. Never throws.
 */

import Anthropic from "@anthropic-ai/sdk";
import type { Rating } from "./review-constants";

// Same model tier the HR app uses for this cheap per-comment check.
const MODEL = "claude-haiku-4-5";
const MAX_TOKENS = 400;
const MIN_COMMENT_LEN = 20;

let client: Anthropic | null | undefined;
function getClient(): Anthropic | null {
  if (client === undefined) {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    client = apiKey ? new Anthropic({ apiKey, maxRetries: 0 }) : null;
  }
  return client;
}

export function aiReviewConfigured(): boolean {
  return !!process.env.ANTHROPIC_API_KEY;
}

export type AiReviewAnalysis = {
  is_appropriate: boolean;
  suggested_rating: Rating;
  reasoning: string;
  skipped?: boolean;
  skipped_reason?: "no_api_key" | "comment_too_short" | "api_error" | "parse_error";
};

export type AnalyzeInput = {
  competencyName: string;
  competencyDescription?: string | null;
  jd?: string | null;
  rating: Rating;
  comment: string;
  subjectRole?: string | null;
};

export async function analyzeReviewComment(input: AnalyzeInput): Promise<AiReviewAnalysis> {
  const c = getClient();
  if (!c) {
    return { is_appropriate: true, suggested_rating: input.rating, reasoning: "AI not configured", skipped: true, skipped_reason: "no_api_key" };
  }

  const trimmed = input.comment.trim();
  if (trimmed.length < MIN_COMMENT_LEN) {
    return {
      is_appropriate: true,
      suggested_rating: input.rating,
      reasoning: "คำอธิบายสั้นเกินไปที่จะประเมิน",
      skipped: true,
      skipped_reason: "comment_too_short",
    };
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    const response = await c.messages.create(
      { model: MODEL, max_tokens: MAX_TOKENS, messages: [{ role: "user", content: buildPrompt(input, trimmed) }] },
      { signal: controller.signal },
    );
    clearTimeout(timeoutId);

    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("");
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) {
      return { is_appropriate: true, suggested_rating: input.rating, reasoning: "AI response could not be parsed", skipped: true, skipped_reason: "parse_error" };
    }
    const parsed = JSON.parse(match[0]) as { is_appropriate?: unknown; suggested_rating?: unknown; reasoning?: unknown };
    const suggested = Math.max(1, Math.min(5, Math.round(Number(parsed.suggested_rating ?? input.rating)))) as Rating;
    return {
      is_appropriate: !!parsed.is_appropriate,
      suggested_rating: suggested,
      reasoning: String(parsed.reasoning ?? "").slice(0, 500),
    };
  } catch (err) {
    console.error("[ai-review] analysis failed:", err instanceof Error ? err.message : err);
    return {
      is_appropriate: true,
      suggested_rating: input.rating,
      reasoning: "AI analysis unavailable — try again later",
      skipped: true,
      skipped_reason: "api_error",
    };
  }
}

function buildPrompt(input: AnalyzeInput, trimmedComment: string): string {
  return `You are auditing a performance-review justification for ForeToday (a Thai digital agency). Decide whether the written justification actually supports the numeric rating the reviewer gave — check the WHOLE scale, catching both inflation (4/5 for in-scope work) and unjustified low scores (1/2 with no concrete evidence).

Rating scale:
1 = ทำผิดบ่อย · ยังไม่ได้แก้ไข
2 = ทำผิดบ่อย · แก้ไขแล้ว
3 = ครบตามหน้าที่ตาม JD
4 = สร้างผลลัพธ์ระดับทีม (เกิน JD scope)
5 = สร้างผลลัพธ์ระดับองค์กร (เกิน JD scope มาก)

Subject role: ${input.subjectRole ?? "unknown"}
Competency being rated: ${input.competencyName}${input.competencyDescription ? " — " + input.competencyDescription : ""}
${input.jd ? "\nJob Description of the subject:\n" + input.jd : "\n(No JD provided — evaluate on the justification alone.)"}

Reviewer gave a rating of ${input.rating}. Their justification:
"""
${trimmedComment}
"""

Evaluate whether the evidence in the justification matches rating ${input.rating}:
- 4-5 need CONCRETE impact BEYOND the JD (4 = team-level, 5 = org-level). Vague praise ("works hard", "always on time") without outcomes is a 3, not a 4/5.
- 3 = solidly does the JD, no notable failures or standout wins.
- 1-2 need CONCRETE evidence of repeated mistakes (2 = has since fixed them). A harsh 1-2 with no specifics, or one that actually describes acceptable in-scope work, does NOT justify 1-2 — that's likely a 3.
- If the evidence is genuinely ambiguous, keep the reviewer's rating.

Return ONLY a JSON object (no prose before or after) with these keys:
{
  "is_appropriate": <boolean — true if the justification supports a rating of ${input.rating}>,
  "suggested_rating": <integer 1-5 — the rating the evidence actually supports>,
  "reasoning": "<1-2 short sentences in Thai explaining your call>"
}`;
}
