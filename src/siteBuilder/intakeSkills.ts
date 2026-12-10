import { z } from 'zod';
import type { BuilderSkill, SkillContext } from './types';

const optionalAnswer = (max: number) => z.string().trim().min(1).max(max).optional();

const intakeAnswers = z.object({
  legalName: optionalAnswer(200),
  displayName: optionalAnswer(200),
  tradeDescription: optionalAnswer(500),
  primaryCity: optionalAnswer(120),
  serviceAreas: z.array(z.string().trim().min(2).max(120)).max(100).optional(),
  offeredServices: z.array(z.string().trim().min(2).max(120)).max(50).optional(),
  phone: optionalAnswer(50),
  whatsapp: optionalAnswer(50),
  email: z.string().trim().email().max(254).optional(),
  hoursDescription: optionalAnswer(500),
  licenceNumber: optionalAnswer(120),
  insured: z.boolean().optional(),
  googleRating: z.number().min(0).max(5).optional(),
  googleReviewCount: z.number().int().nonnegative().optional(),
  guaranteeText: optionalAnswer(500),
}).strict();

const intakeInterviewInput = z.object({ answers: intakeAnswers }).strict();

const intakeInterviewOutput = z.object({
  draft: z.object({
    legalName: z.string().nullable(),
    displayName: z.string().nullable(),
    tradeDescription: z.string().nullable(),
    primaryCity: z.string().nullable(),
    serviceAreas: z.array(z.string()),
    offeredServices: z.array(z.string()),
    phone: z.string().nullable(),
    whatsapp: z.string().nullable(),
    email: z.string().nullable(),
    hoursDescription: z.string().nullable(),
    licenceNumber: z.string().nullable(),
    insured: z.boolean().nullable(),
    googleRating: z.number().nullable(),
    googleReviewCount: z.number().nullable(),
    guaranteeText: z.string().nullable(),
  }).strict(),
  fieldStatus: z.record(z.string(), z.enum(['not_supplied', 'owner_supplied_pending_confirmation'])),
  missingRequiredFields: z.array(z.enum([
    'legalName', 'displayName', 'tradeDescription', 'primaryCity', 'offeredServices',
  ])),
  ownerQuestions: z.array(z.object({
    field: z.string(),
    question: z.string(),
  }).strict()),
  canCreateVerifiedProfile: z.literal(false),
}).strict();

const requiredIntakeFields = [
  ['legalName', 'What is the full legal name of the business?'],
  ['displayName', 'What name should customers see on the website?'],
  ['tradeDescription', 'What type of home-service work does the business actually provide?'],
  ['primaryCity', 'Which city is the business based in?'],
  ['offeredServices', 'List the services the business currently offers.'],
] as const;

export const intakeInterviewSkill: BuilderSkill<
  typeof intakeInterviewInput,
  typeof intakeInterviewOutput
> = {
  id: 'skill.intake.interview',
  version: 1,
  purpose: 'Structure the contractor answers and ask only for required information not yet supplied.',
  inputSchema: intakeInterviewInput,
  outputSchema: intakeInterviewOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'intake-is-owner-supplied-only',
    description: 'Every populated draft field is explicitly marked pending owner confirmation and no verified profile is created.',
    check: (output) => {
      const statusesMatchAnswers = Object.entries(output.draft).every(([field, value]) => {
        const supplied = value !== null && !(Array.isArray(value) && value.length === 0);
        return output.fieldStatus[field] === (supplied
          ? 'owner_supplied_pending_confirmation'
          : 'not_supplied');
      });
      return {
        passed: output.canCreateVerifiedProfile === false && statusesMatchAnswers,
        reason: 'Intake must preserve supplied answers as unconfirmed draft data.',
      };
    },
  }],
  run: (input) => {
    const answers = input.answers;
    const values = {
      legalName: answers.legalName ?? null,
      displayName: answers.displayName ?? null,
      tradeDescription: answers.tradeDescription ?? null,
      primaryCity: answers.primaryCity ?? null,
      serviceAreas: answers.serviceAreas ?? [],
      offeredServices: answers.offeredServices ?? [],
      phone: answers.phone ?? null,
      whatsapp: answers.whatsapp ?? null,
      email: answers.email ?? null,
      hoursDescription: answers.hoursDescription ?? null,
      licenceNumber: answers.licenceNumber ?? null,
      insured: answers.insured ?? null,
      googleRating: answers.googleRating ?? null,
      googleReviewCount: answers.googleReviewCount ?? null,
      guaranteeText: answers.guaranteeText ?? null,
    };
    const fieldStatus: Record<string, 'not_supplied' | 'owner_supplied_pending_confirmation'> = {};
    for (const [field, value] of Object.entries(values)) {
      fieldStatus[field] = value === null || (Array.isArray(value) && value.length === 0)
        ? 'not_supplied'
        : 'owner_supplied_pending_confirmation';
    }
    const missingRequiredFields: Array<(typeof requiredIntakeFields)[number][0]> =
      requiredIntakeFields.flatMap(([field]) => {
        const value = answers[field as keyof typeof answers];
        return value === undefined || (Array.isArray(value) && value.length === 0) ? [field] : [];
      });
    const ownerQuestions: Array<{ field: string; question: string }> = requiredIntakeFields
      .filter(([field]) => missingRequiredFields.includes(field))
      .map(([field, question]) => ({ field, question }));

    if (answers.phone && !/^\+[1-9][0-9]{7,14}$/.test(answers.phone)) {
      ownerQuestions.push({
        field: 'phone',
        question: 'Provide the phone number in international format, for example +256700000000.',
      });
    }
    if (answers.whatsapp && !/^\+[1-9][0-9]{7,14}$/.test(answers.whatsapp)) {
      ownerQuestions.push({
        field: 'whatsapp',
        question: 'Provide the WhatsApp number in international format, or leave it blank.',
      });
    }
    if (answers.insured === true && !answers.licenceNumber) {
      ownerQuestions.push({
        field: 'insuranceEvidence',
        question: 'Upload current insurance evidence before the website can claim the business is insured.',
      });
    }
    return {
      draft: values,
      fieldStatus,
      missingRequiredFields,
      ownerQuestions,
      canCreateVerifiedProfile: false as const,
    };
  },
};

const tradeTaxonomy = [
  { id: 'plumbing', terms: ['plumb', 'drain', 'pipe', 'leak', 'water heater'] },
  { id: 'hvac', terms: ['hvac', 'air condition', 'air-condition', 'heating', 'ventilation', 'refrigerat'] },
  { id: 'roofing', terms: ['roof', 'gutter', 'shingle', 'waterproof'] },
  { id: 'electrical', terms: ['electric', 'wiring', 'circuit', 'solar installation'] },
  { id: 'cleaning', terms: ['clean', 'janitorial', 'carpet wash', 'deep clean'] },
  { id: 'landscaping', terms: ['landscap', 'lawn', 'garden', 'tree trim'] },
  { id: 'pest_control', terms: ['pest', 'termite', 'fumigat', 'rodent'] },
  { id: 'painting', terms: ['paint', 'decorat', 'wall finish'] },
  { id: 'general_contractor', terms: ['general contractor', 'renovat', 'remodel', 'building contractor'] },
  { id: 'appliance_repair', terms: ['appliance repair', 'washing machine', 'refrigerator repair', 'oven repair'] },
  { id: 'garage_door', terms: ['garage door', 'garage opener'] },
] as const;

const tradeClassifyInput = z.object({
  description: z.string().trim().min(2).max(1000),
}).strict();

const tradeClassifyOutput = z.object({
  proposedTrade: z.string().nullable(),
  matchedTerms: z.array(z.string()),
  status: z.enum(['proposed_needs_owner_confirmation', 'unclassified_needs_owner_input']),
  ownerPrompt: z.string(),
  canWriteToVerifiedProfile: z.literal(false),
}).strict();

export const tradeClassifySkill: BuilderSkill<typeof tradeClassifyInput, typeof tradeClassifyOutput> = {
  id: 'skill.intake.trade_classify',
  version: 1,
  purpose: 'Suggest a trade taxonomy from explicit contractor wording without asserting it as a verified fact.',
  inputSchema: tradeClassifyInput,
  outputSchema: tradeClassifyOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'trade-remains-a-proposal',
    description: 'Trade classification must always require owner confirmation.',
    check: (output) => ({
      passed: output.canWriteToVerifiedProfile === false &&
        (output.proposedTrade === null
          ? output.status === 'unclassified_needs_owner_input'
          : output.status === 'proposed_needs_owner_confirmation'),
      reason: 'A trade classification cannot be written to the verified profile without owner confirmation.',
    }),
  }],
  run: (input) => {
    const text = input.description.toLowerCase();
    const matches = tradeTaxonomy.map((trade) => ({
      id: trade.id,
      matched: trade.terms.filter((term) => text.includes(term)),
    })).filter((trade) => trade.matched.length > 0)
      .sort((a, b) => b.matched.length - a.matched.length);
    const winner = matches[0];
    return {
      proposedTrade: winner?.id ?? null,
      matchedTerms: winner?.matched ?? [],
      status: winner ? 'proposed_needs_owner_confirmation' : 'unclassified_needs_owner_input',
      ownerPrompt: winner
        ? `Confirm that "${winner.id.replaceAll('_', ' ')}" accurately describes the work your business offers.`
        : 'Select the main trade or describe the work more specifically.',
      canWriteToVerifiedProfile: false as const,
    };
  },
};

const serviceExtractInput = z.object({
  offeredServices: z.array(z.string().trim().min(2).max(120)).max(50),
}).strict();

const serviceExtractOutput = z.object({
  candidates: z.array(z.object({
    name: z.string(),
    slug: z.string(),
    source: z.literal('contractor_answer'),
    status: z.literal('needs_owner_confirmation'),
  }).strict()),
  ownerPrompt: z.string().nullable(),
  canWriteToVerifiedProfile: z.literal(false),
}).strict();

function slugifyCandidate(value: string): string {
  return value.toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export const serviceExtractSkill: BuilderSkill<typeof serviceExtractInput, typeof serviceExtractOutput> = {
  id: 'skill.intake.service_extract',
  version: 1,
  purpose: 'Structure only the services explicitly listed by the contractor.',
  inputSchema: serviceExtractInput,
  outputSchema: serviceExtractOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'service-candidates-originated-in-answers',
    description: 'Every candidate must be marked as an unconfirmed contractor answer.',
    check: (output) => ({
      passed: output.canWriteToVerifiedProfile === false &&
        output.candidates.every((candidate) =>
          candidate.source === 'contractor_answer' && candidate.status === 'needs_owner_confirmation'
        ),
      reason: 'Service candidates must not silently become verified business offerings.',
    }),
  }],
  run: (input) => {
    const seen = new Set<string>();
    const candidates = input.offeredServices.flatMap((name) => {
      const slug = slugifyCandidate(name);
      if (!slug || seen.has(slug)) return [];
      seen.add(slug);
      return [{
        name,
        slug,
        source: 'contractor_answer' as const,
        status: 'needs_owner_confirmation' as const,
      }];
    });
    return {
      candidates,
      ownerPrompt: candidates.length > 0
        ? 'Review this list and remove any service the business does not currently provide.'
        : 'List the services the business currently offers.',
      canWriteToVerifiedProfile: false as const,
    };
  },
};

const areaExtractInput = z.object({
  primaryCity: z.string().trim().min(2).max(120),
  serviceAreas: z.array(z.string().trim().min(2).max(120)).max(100),
}).strict();

const areaExtractOutput = z.object({
  primaryCity: z.string(),
  serviceAreas: z.array(z.object({
    name: z.string(),
    source: z.literal('contractor_answer'),
    status: z.literal('needs_owner_confirmation'),
  }).strict()),
  ownerPrompt: z.string(),
  canWriteToVerifiedProfile: z.literal(false),
}).strict();

export const areaExtractSkill: BuilderSkill<typeof areaExtractInput, typeof areaExtractOutput> = {
  id: 'skill.intake.area_extract',
  version: 1,
  purpose: 'Normalize only cities and neighbourhoods explicitly supplied by the contractor.',
  inputSchema: areaExtractInput,
  outputSchema: areaExtractOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'area-coverage-remains-unconfirmed',
    description: 'Every service area must preserve the contractor answer and remain unconfirmed.',
    check: (output) => ({
      passed: output.canWriteToVerifiedProfile === false &&
        output.serviceAreas.every((area) =>
          area.source === 'contractor_answer' && area.status === 'needs_owner_confirmation'
        ),
      reason: 'Area coverage must not be invented or added to the verified profile automatically.',
    }),
  }],
  run: (input) => {
    const seen = new Set<string>();
    const serviceAreas = input.serviceAreas.flatMap((name) => {
      const key = name.toLocaleLowerCase();
      if (seen.has(key)) return [];
      seen.add(key);
      return [{ name, source: 'contractor_answer' as const, status: 'needs_owner_confirmation' as const }];
    });
    return {
      primaryCity: input.primaryCity,
      serviceAreas,
      ownerPrompt: serviceAreas.length > 0
        ? 'Confirm that the business genuinely serves each listed area.'
        : 'List the neighbourhoods and towns the business genuinely serves.',
      canWriteToVerifiedProfile: false as const,
    };
  },
};

const proofAuditInput = z.object({}).strict();
const proofAuditOutput = z.object({
  claims: z.object({
    licence: z.enum(['verified', 'not_claimed', 'missing_verified_evidence']),
    insurance: z.enum(['verified', 'not_claimed', 'missing_verified_evidence']),
    googleRating: z.enum(['verified', 'not_claimed', 'missing_matching_google_evidence']),
    yearsInBusiness: z.enum(['not_claimed', 'requires_evidence']),
    guarantee: z.enum(['not_claimed', 'requires_owner_confirmation']),
  }).strict(),
  publishableProofAssetIds: z.array(z.string()),
  ownerPrompts: z.array(z.string()),
  allTrustClaimsCleared: z.boolean(),
}).strict();

export const proofAuditSkill: BuilderSkill<typeof proofAuditInput, typeof proofAuditOutput> = {
  id: 'skill.intake.proof_audit',
  version: 1,
  purpose: 'Audit profile trust fields against verified workspace evidence and identify gaps before content generation.',
  inputSchema: proofAuditInput,
  outputSchema: proofAuditOutput,
  mayInventCopy: false,
  mayStateFacts: false,
  requiresProfileFields: [],
  acceptance: [{
    id: 'proof-audit-only-releases-evidenced-claims',
    description: 'Only independently verified eligible proof assets may be cleared for publication.',
    check: (output, context) => {
      const verified = new Set(context.proofAssets
        .filter((asset) => asset.verified && asset.workspaceId === context.workspaceId)
        .map((asset) => asset.id));
      return {
        passed: output.publishableProofAssetIds.every((id) => verified.has(id)) &&
          (!output.allTrustClaimsCleared ||
            (
              (output.claims.licence === 'verified' || output.claims.licence === 'not_claimed') &&
              output.claims.insurance !== 'missing_verified_evidence' &&
              output.claims.googleRating !== 'missing_matching_google_evidence' &&
              output.claims.yearsInBusiness === 'not_claimed' &&
              output.claims.guarantee === 'not_claimed'
            )),
        reason: 'A trust claim lacks the verified profile field or matching proof required to publish.',
      };
    },
  }],
  run: (_input, context) => {
    const verified = context.proofAssets.filter((asset) => asset.verified);
    const hasLicenceProof = verified.some((asset) =>
      asset.kind === 'licence' && Boolean(asset.evidenceUrl?.startsWith('https://'))
    );
    const hasInsuranceProof = verified.some((asset) =>
      asset.kind === 'insurance' && Boolean(asset.evidenceUrl?.startsWith('https://'))
    );
    const hasGoogleRatingProof = verified.some((asset) =>
      asset.kind === 'review' &&
      asset.source === 'google' &&
      Boolean(asset.evidenceUrl?.startsWith('https://')) &&
      asset.valueJson?.googleRating === context.profile.googleRating &&
      asset.valueJson?.googleReviewCount === context.profile.googleReviewCount
    );
    const claims = {
      licence: context.profile.licenceNumber === null
        ? 'not_claimed' as const
        : hasLicenceProof ? 'verified' as const : 'missing_verified_evidence' as const,
      insurance: context.profile.insured !== true
        ? 'not_claimed' as const
        : hasInsuranceProof ? 'verified' as const : 'missing_verified_evidence' as const,
      googleRating: context.profile.googleRating === null || context.profile.googleReviewCount === null
        ? 'not_claimed' as const
        : hasGoogleRatingProof ? 'verified' as const : 'missing_matching_google_evidence' as const,
      yearsInBusiness: context.profile.yearsInBusiness === null
        ? 'not_claimed' as const : 'requires_evidence' as const,
      guarantee: context.profile.guaranteeText === null
        ? 'not_claimed' as const : 'requires_owner_confirmation' as const,
    };
    const ownerPrompts: string[] = [];
    if (claims.licence === 'missing_verified_evidence') ownerPrompts.push('Upload and verify the licence document before displaying it.');
    if (claims.insurance === 'missing_verified_evidence') ownerPrompts.push('Upload current insurance evidence before displaying an insured claim.');
    if (claims.googleRating === 'missing_matching_google_evidence') ownerPrompts.push('Connect or verify the Google rating and review count against matching source evidence.');
    if (claims.yearsInBusiness === 'requires_evidence') ownerPrompts.push('Provide dated evidence for years in business, or omit the claim.');
    if (claims.guarantee === 'requires_owner_confirmation') ownerPrompts.push('Confirm that this guarantee is real, current and honoured before displaying it.');
    const publishableProofAssetIds = verified
      .filter((asset) => ['licence', 'insurance', 'award', 'press', 'certification', 'case_study'].includes(asset.kind))
      .filter((asset) => asset.kind !== 'licence' || claims.licence === 'verified')
      .filter((asset) => asset.kind !== 'insurance' || claims.insurance === 'verified')
      .filter((asset) => !['award', 'press', 'certification', 'case_study'].includes(asset.kind) || Boolean(asset.evidenceUrl?.startsWith('https://')))
      .map((asset) => asset.id);
    const allTrustClaimsCleared =
      (claims.licence === 'verified' || claims.licence === 'not_claimed') &&
      claims.insurance !== 'missing_verified_evidence' &&
      claims.googleRating !== 'missing_matching_google_evidence' &&
      claims.yearsInBusiness === 'not_claimed' &&
      claims.guarantee === 'not_claimed';
    return { claims, publishableProofAssetIds, ownerPrompts, allTrustClaimsCleared };
  },
};
