import type { z } from 'zod';
import {
  BuilderSkillAcceptanceError,
  BuilderSkillContractError,
  BuilderSkillMissingProfileFieldsError,
  type BuilderSkill,
  type SkillContext,
} from './types';

function profileFieldValue(profile: SkillContext['profile'], field: string): unknown {
  const values: Record<string, unknown> = {
    legal_name: profile.legalName,
    display_name: profile.displayName,
    trade: profile.trade,
    primary_city: profile.primaryCity,
    service_areas: profile.serviceAreas,
    offered_services: profile.services,
    phone_e164: profile.phoneE164,
    whatsapp_e164: profile.whatsappE164,
    email: profile.email,
    hours: profile.hoursSummary,
    years_in_business: profile.yearsInBusiness,
    licence_number: profile.licenceNumber,
    insured: profile.insured,
    google_rating: profile.googleRating,
    google_review_count: profile.googleReviewCount,
    guarantee_text: profile.guaranteeText,
    currency: profile.currency,
    tone: profile.tone,
  };
  return values[field];
}

function isMissingProfileValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim().length === 0;
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function assertContext(skill: BuilderSkill, context: Readonly<SkillContext>): void {
  if (skill.mayStateFacts !== false) {
    throw new BuilderSkillContractError(
      'FACT_GENERATION_FORBIDDEN',
      'Skill "' + skill.id + '" must declare mayStateFacts: false.'
    );
  }
  if (!context.workspaceId || context.workspaceId !== context.profile.workspaceId) {
    throw new BuilderSkillContractError(
      'WORKSPACE_CONTEXT_MISMATCH',
      'Skill context and business profile must belong to the same workspace.'
    );
  }
  if (context.proofAssets.some((asset) => asset.workspaceId !== context.workspaceId)) {
    throw new BuilderSkillContractError(
      'CROSS_WORKSPACE_PROOF_ASSET',
      'Proof assets from another workspace cannot enter a builder skill.'
    );
  }
  const missing = skill.requiresProfileFields.filter((field) =>
    isMissingProfileValue(profileFieldValue(context.profile, field))
  );
  if (missing.length > 0) {
    throw new BuilderSkillMissingProfileFieldsError(skill.id, [...missing]);
  }
}

/** The one execution path for every registered builder skill. */
export async function executeBuilderSkill<
  TInput extends z.ZodType,
  TOutput extends z.ZodType
>(
  skill: BuilderSkill<TInput, TOutput>,
  rawInput: unknown,
  context: Readonly<SkillContext>
): Promise<z.output<TOutput>> {
  assertContext(skill, context);
  const input = await skill.inputSchema.parseAsync(rawInput);
  const rawOutput = await skill.run(input, context);
  const output = await skill.outputSchema.parseAsync(rawOutput);

  const failedChecks = skill.acceptance
    .filter((check) => !check.check(output, context).passed)
    .map((check) => check.id);

  if (failedChecks.length > 0) {
    throw new BuilderSkillAcceptanceError(skill.id, failedChecks);
  }

  return output;
}
