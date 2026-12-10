import type { z } from 'zod';

export interface ProfileService {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
}

export type ProofAssetKind =
  | 'review' | 'photo' | 'licence' | 'insurance'
  | 'award' | 'press' | 'certification' | 'case_study';

export interface BuilderProfileContext {
  workspaceId: string;
  legalName: string;
  displayName: string;
  trade: string;
  primaryCity: string;
  serviceAreas: readonly string[];
  services: readonly ProfileService[];
  phoneE164: string | null;
  whatsappE164: string | null;
  email: string | null;
  hoursSummary: string | null;
  yearsInBusiness: number | null;
  licenceNumber: string | null;
  insured: boolean | null;
  googleRating: number | null;
  googleReviewCount: number | null;
  guaranteeText: string | null;
  currency: string;
  tone: string;
}

export interface BuilderProofAssetContext {
  id: string;
  workspaceId: string;
  kind: ProofAssetKind;
  statement?: string | null;
  valueJson?: Readonly<Record<string, unknown>>;
  verified: boolean;
  source: 'google' | 'contractor_upload' | 'manual_verified' | 'imported';
  evidenceUrl?: string | null;
}

export interface SkillContext {
  workspaceId: string;
  requestId: string;
  profile: Readonly<BuilderProfileContext>;
  proofAssets: readonly Readonly<BuilderProofAssetContext>[];
}

export interface AcceptanceCheck<TOutput> {
  id: string;
  description: string;
  check(output: TOutput, context: Readonly<SkillContext>): {
    passed: boolean;
    reason?: string;
  };
}

/** Skills may compose wording, but can never originate a business fact. */
export interface BuilderSkill<
  TInput extends z.ZodType = z.ZodType,
  TOutput extends z.ZodType = z.ZodType
> {
  id: string;
  version: number;
  purpose: string;
  inputSchema: TInput;
  outputSchema: TOutput;
  mayInventCopy: boolean;
  mayStateFacts: false;
  requiresProfileFields: readonly string[];
  acceptance: readonly AcceptanceCheck<z.output<TOutput>>[];
  run(
    input: z.output<TInput>,
    context: Readonly<SkillContext>
  ): Promise<z.output<TOutput>> | z.output<TOutput>;
}

export class BuilderSkillContractError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'BuilderSkillContractError';
    this.code = code;
  }
}

export class BuilderSkillMissingProfileFieldsError extends BuilderSkillContractError {
  readonly skillId: string;
  readonly missingFields: string[];

  constructor(skillId: string, missingFields: string[]) {
    super(
      'MISSING_PROFILE_FIELDS',
      'Skill "' + skillId + '" needs verified profile fields: ' + missingFields.join(', ') + '.'
    );
    this.name = 'BuilderSkillMissingProfileFieldsError';
    this.skillId = skillId;
    this.missingFields = missingFields;
  }
}

export class BuilderSkillAcceptanceError extends Error {
  readonly skillId: string;
  readonly failedChecks: string[];

  constructor(skillId: string, failedChecks: string[]) {
    super('Builder skill "' + skillId + '" failed acceptance: ' + failedChecks.join(', '));
    this.name = 'BuilderSkillAcceptanceError';
    this.skillId = skillId;
    this.failedChecks = failedChecks;
  }
}
